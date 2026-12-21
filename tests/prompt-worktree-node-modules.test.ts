import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  abortPromptCommandExecution,
  establishPromptRunIdentity,
  preparePromptCommandExecution,
  setPromptCommandPostCreateHookForTests,
  type PromptCommandExecutionPlan,
} from "../src/core/prompt-command-runtime.js";
import { initFixtureRepo } from "./helpers.js";

/**
 * @brief Prepares one clean fixture repository that ignores `node_modules`.
 * @details Creates one fixture repository, adds a committed `.gitignore` entry for `node_modules/` so the base dependency tree never dirties the slash-command git validation, and returns the repository base plus effective configuration. Runtime is dominated by temporary git setup. Side effects include temporary repository mutation.
 * @param[in] withNodeModules {boolean} When true, materializes one nested `node_modules` tree at the repository base before returning.
 * @return {{ projectBase: string; config: ReturnType<typeof initFixtureRepo>["config"] }} Fixture repository base and effective configuration.
 */
function initNodeModulesFixtureRepo(withNodeModules: boolean): {
  projectBase: string;
  config: ReturnType<typeof initFixtureRepo>["config"];
} {
  const { projectBase, config } = initFixtureRepo({ fixtures: [] });
  fs.writeFileSync(path.join(projectBase, ".gitignore"), "node_modules/\n", "utf8");
  const add = spawnSync("git", ["add", ".gitignore"], { cwd: projectBase, encoding: "utf8" });
  assert.equal(add.status, 0, add.stderr);
  const commit = spawnSync("git", ["commit", "-m", "ignore node_modules"], { cwd: projectBase, encoding: "utf8" });
  assert.equal(commit.status, 0, commit.stderr);
  if (withNodeModules) {
    const packageDirectory = path.join(projectBase, "node_modules", "@scope", "pkg");
    fs.mkdirSync(packageDirectory, { recursive: true });
    fs.writeFileSync(path.join(packageDirectory, "index.js"), "export const PKG = 1;\n", "utf8");
    fs.writeFileSync(path.join(projectBase, "node_modules", "direct.js"), "export const DIRECT = 2;\n", "utf8");
  }
  return { projectBase, config };
}

/**
 * @brief Verifies new worktree creation copies the base `node_modules` tree into the worktree.
 * @details Prepares one fixture repository with a nested `node_modules` tree, runs `preparePromptCommandExecution(...)` for a worktree-enabled `change` run, and verifies the created worktree base contains the copied tree including nested scoped packages with identical file content. Runtime is dominated by temporary git worktree setup plus tree copying. Side effects are limited to temporary repository mutation.
 * @return {Promise<void>} Promise resolved after copy assertions and cleanup complete.
 * @throws {AssertionError} Throws when the worktree misses the copied `node_modules` tree or any copied file content diverges.
 * @satisfies REQ-877, TST-283
 */
test("preparePromptCommandExecution copies node_modules into the created worktree", async () => {
  const { projectBase, config } = initNodeModulesFixtureRepo(true);
  const previousCwd = process.cwd();
  let executionPlan: PromptCommandExecutionPlan | undefined;
  try {
    executionPlan = preparePromptCommandExecution(
      "change",
      "",
      projectBase,
      config,
      undefined,
      undefined,
      undefined,
    );
    const worktreeNodeModulesPath = path.join(executionPlan.worktreePath ?? "", "node_modules");
    assert.equal(fs.statSync(worktreeNodeModulesPath).isDirectory(), true);
    assert.equal(
      fs.readFileSync(path.join(worktreeNodeModulesPath, "@scope", "pkg", "index.js"), "utf8"),
      "export const PKG = 1;\n",
    );
    assert.equal(
      fs.readFileSync(path.join(worktreeNodeModulesPath, "direct.js"), "utf8"),
      "export const DIRECT = 2;\n",
    );
  } finally {
    if (executionPlan) {
      await abortPromptCommandExecution(executionPlan);
    }
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree creation completes without a `node_modules` copy when the base source is absent.
 * @details Prepares one fixture repository without any `node_modules` directory, runs `preparePromptCommandExecution(...)`, and verifies the orchestration still succeeds while the created worktree base contains no `node_modules` directory. Runtime is dominated by temporary git worktree setup. Side effects are limited to temporary repository mutation.
 * @return {Promise<void>} Promise resolved after skip assertions and cleanup complete.
 * @throws {AssertionError} Throws when worktree preparation fails or the worktree contains a `node_modules` directory.
 * @satisfies REQ-878, TST-283
 */
test("preparePromptCommandExecution skips node_modules copying when the source directory is absent", async () => {
  const { projectBase, config } = initNodeModulesFixtureRepo(false);
  const previousCwd = process.cwd();
  let executionPlan: PromptCommandExecutionPlan | undefined;
  try {
    executionPlan = preparePromptCommandExecution(
      "change",
      "",
      projectBase,
      config,
      undefined,
      undefined,
      undefined,
    );
    assert.ok(executionPlan.worktreePath);
    assert.equal(fs.existsSync(path.join(executionPlan.worktreePath ?? "", "node_modules")), false);
  } finally {
    if (executionPlan) {
      await abortPromptCommandExecution(executionPlan);
    }
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `node_modules` copy failure rolls back the whole worktree creation.
 * @details Plants one regular `node_modules` file inside the freshly created worktree through the post-create test hook so the recursive directory copy hits `ERR_FS_CP_DIR_TO_NON_DIR`, then verifies `preparePromptCommandExecution(...)` throws the canonical copy diagnostic, removes the worktree path, and deletes the generated branch. Runtime is dominated by temporary git worktree setup plus rollback execution. Side effects are limited to temporary repository mutation.
 * @return {Promise<void>} Promise resolved after rollback assertions and cleanup complete.
 * @throws {AssertionError} Throws when preparation succeeds, the diagnostic diverges, or any worktree artifact survives the rollback.
 * @satisfies REQ-879, TST-283
 */
test("preparePromptCommandExecution rolls back worktree creation when node_modules copying fails", async () => {
  const { projectBase, config } = initNodeModulesFixtureRepo(true);
  const previousCwd = process.cwd();
  const parentPath = path.dirname(projectBase);
  let worktreeDir = "";
  try {
    setPromptCommandPostCreateHookForTests((hookContext) => {
      fs.writeFileSync(path.join(hookContext.worktreePath, "node_modules"), "blocked", "utf8");
    });
    assert.throws(
      () => preparePromptCommandExecution("change", "", projectBase, config, undefined, undefined, undefined),
      (error: unknown) => {
        assert.ok(error instanceof Error);
        assert.match(error.message, /^ERROR: Unable to copy node_modules into worktree PI-useReq-.*\. /u);
        worktreeDir = error.message.replace(/^ERROR: Unable to copy node_modules into worktree (PI-useReq-[^ ]+)\..*$/u, "$1");
        return true;
      },
    );
    assert.notEqual(worktreeDir, "");
    assert.equal(fs.existsSync(path.join(parentPath, worktreeDir)), false);
    const branchList = spawnSync("git", ["branch", "--list", worktreeDir], { cwd: projectBase, encoding: "utf8" });
    assert.equal(branchList.status, 0, branchList.stderr);
    assert.equal(branchList.stdout.trim(), "");
  } finally {
    setPromptCommandPostCreateHookForTests(undefined);
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies reused-worktree preparation performs no `node_modules` copy into the retained worktree.
 * @details Creates one retained generated worktree named per the REQ-206 components, establishes the run identity from the retained worktree path, runs `preparePromptCommandExecution(...)` from it so the reuse branch applies, and verifies the plan reports `reusedWorktree` while the retained worktree gains no `node_modules` directory even though the base repository owns one. Runtime is dominated by temporary git worktree setup. Side effects are limited to temporary repository mutation and process-scoped run-identity state.
 * @return {Promise<void>} Promise resolved after reuse assertions and cleanup complete.
 * @throws {AssertionError} Throws when preparation creates instead of reuses, or the retained worktree receives a `node_modules` copy.
 * @satisfies REQ-880, TST-284
 */
test("preparePromptCommandExecution performs no node_modules copy for reused worktrees", async () => {
  const { projectBase, config } = initNodeModulesFixtureRepo(true);
  const previousCwd = process.cwd();
  const parentPath = path.dirname(projectBase);
  const projectName = path.basename(projectBase);
  const worktreeName = `PI-useReq-${projectName}-work-20261124173401`;
  const worktreeRoot = path.join(parentPath, worktreeName);
  try {
    const worktreeAdd = spawnSync(
      "git",
      ["worktree", "add", worktreeRoot, "-b", worktreeName],
      { cwd: projectBase, encoding: "utf8" },
    );
    assert.equal(worktreeAdd.status, 0, worktreeAdd.stderr);
    establishPromptRunIdentity(worktreeRoot, config, "change");
    const executionPlan = preparePromptCommandExecution(
      "change",
      "",
      worktreeRoot,
      config,
      undefined,
      undefined,
      undefined,
    );
    assert.equal(executionPlan.reusedWorktree, true);
    assert.equal(executionPlan.worktreeDir, worktreeName);
    assert.equal(fs.existsSync(path.join(worktreeRoot, "node_modules")), false);
    assert.equal(fs.existsSync(path.join(projectBase, "node_modules")), true);
  } finally {
    spawnSync("git", ["worktree", "remove", "--force", worktreeRoot], { cwd: projectBase, encoding: "utf8" });
    spawnSync("git", ["branch", "-D", worktreeName], { cwd: projectBase, encoding: "utf8" });
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies startup rollback preserves a locked worktree instead of falling back to fs.rmSync when git refuses removal.
 * @satisfies REQ-309, REQ-879, TST-260
 */
test("copy failure rollback does not force-delete a locked worktree via fs.rmSync", () => {
  const { projectBase, config } = initNodeModulesFixtureRepo(true);
  const previousCwd = process.cwd();
  let createdWorktreeRoot = "";
  let createdWorktreeDir = "";
  try {
    setPromptCommandPostCreateHookForTests((hookContext) => {
      createdWorktreeRoot = hookContext.worktreeRootPath;
      createdWorktreeDir = hookContext.worktreeDir;
      assert.equal(
        spawnSync("git", ["worktree", "lock", hookContext.worktreeRootPath], { cwd: projectBase, encoding: "utf8" }).status,
        0,
      );
      fs.writeFileSync(path.join(hookContext.worktreePath, "node_modules"), "blocked", "utf8");
    });
    assert.throws(
      () => preparePromptCommandExecution("change", "", projectBase, config, undefined, undefined, undefined),
      /ERROR: Unable to copy node_modules into worktree/,
    );
    assert.notEqual(createdWorktreeRoot, "");
    // Locked worktree and branch MUST be preserved when git refuses worktree removal.
    assert.equal(fs.existsSync(createdWorktreeRoot), true);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${createdWorktreeDir}`], { cwd: projectBase }).status,
      0,
    );
  } finally {
    setPromptCommandPostCreateHookForTests(undefined);
    if (createdWorktreeRoot) {
      spawnSync("git", ["worktree", "unlock", createdWorktreeRoot], { cwd: projectBase, encoding: "utf8" });
      spawnSync("git", ["worktree", "remove", "--force", createdWorktreeRoot], { cwd: projectBase, encoding: "utf8" });
      spawnSync("git", ["branch", "-D", createdWorktreeDir], { cwd: projectBase, encoding: "utf8" });
    }
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies session-file creation failure rolls back a newly created worktree while never deleting a reused worktree.
 * @satisfies REQ-206, REQ-209, REQ-825, REQ-826, REQ-828
 */
test("preparePromptCommandExecution rolls back newly created worktree when session creation fails and preserves reused worktree", () => {
  const { projectBase, config } = initNodeModulesFixtureRepo(false);
  const previousCwd = process.cwd();
  const parentPath = path.dirname(projectBase);
  const projectName = path.basename(projectBase);
  const blockingFile = path.join(os.tmpdir(), `pi-usereq-session-blocker-${Date.now()}`);
  const reusedName = `PI-useReq-${projectName}-master-20261124173409`;
  const reusedRoot = path.join(parentPath, reusedName);
  try {
    // 1. Newly created worktree: supply a valid origin session file whose sessionDir is a regular file so snapshot mkdir/write fails
    const validSessionDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-orig-sess-"));
    const originSessionFile = path.join(validSessionDir, "orig.jsonl");
    fs.writeFileSync(
      originSessionFile,
      `${JSON.stringify({ type: "session", version: 3, id: "orig", timestamp: new Date(0).toISOString(), cwd: projectBase })}\n`,
      "utf8",
    );
    fs.writeFileSync(blockingFile, "not-a-directory", "utf8");
    const beforeWorktrees = spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: projectBase, encoding: "utf8" }).stdout;
    const beforeBranches = spawnSync("git", ["branch", "--list"], { cwd: projectBase, encoding: "utf8" }).stdout;
    try {
      assert.throws(
        () => preparePromptCommandExecution(
          "change",
          "",
          projectBase,
          config,
          originSessionFile,
          path.join(blockingFile, "cannot-create"),
          [],
        ),
      );
      // Newly created worktree and branch MUST have been rolled back!
      const afterWorktrees = spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: projectBase, encoding: "utf8" }).stdout;
      const afterBranches = spawnSync("git", ["branch", "--list"], { cwd: projectBase, encoding: "utf8" }).stdout;
      assert.equal(afterWorktrees, beforeWorktrees);
      assert.equal(afterBranches, beforeBranches);
    } finally {
      fs.rmSync(validSessionDir, { recursive: true, force: true });
    }

    // 2. Reused worktree: even if session creation/preparation fails, the reused worktree MUST NEVER be deleted
    assert.equal(
      spawnSync("git", ["worktree", "add", reusedRoot, "-b", reusedName], { cwd: projectBase, encoding: "utf8" }).status,
      0,
    );
    fs.writeFileSync(path.join(reusedRoot, "retained.txt"), "keep\n", "utf8");
    // Delete REQUIREMENTS.md inside reused worktree to trigger preparation failure after reuse detection
    const reusedReqPath = path.join(reusedRoot, config["docs-dir"], "REQUIREMENTS.md");
    if (fs.existsSync(reusedReqPath)) {
      fs.rmSync(reusedReqPath);
    }
    assert.throws(
      () => preparePromptCommandExecution("change", "", reusedRoot, config, undefined, undefined, undefined),
      /REQUIREMENTS\.md/,
    );
    assert.equal(fs.existsSync(reusedRoot), true);
    assert.equal(fs.readFileSync(path.join(reusedRoot, "retained.txt"), "utf8"), "keep\n");
  } finally {
    spawnSync("git", ["worktree", "remove", "--force", reusedRoot], { cwd: projectBase, encoding: "utf8" });
    spawnSync("git", ["branch", "-D", reusedName], { cwd: projectBase, encoding: "utf8" });
    fs.rmSync(blockingFile, { force: true });
    fs.rmSync(reusedRoot, { recursive: true, force: true });
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});
