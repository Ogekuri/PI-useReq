import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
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
