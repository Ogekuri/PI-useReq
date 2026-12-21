/**
 * @file
 * @brief Verifies `scripts/prompts-update.sh` in isolated offline temporary git fixtures.
 * @details Tests pre-populated unrelated staged index rejection, off-branch GitHub API tag rejection, clean stdout capture on clone fallback and branch-head fallback, empty staged diff skip, scoped commit subject formatting, and commit failure handling without touching the real repository or network.
 * @satisfies REQ-380, REQ-753, REQ-754, REQ-755, REQ-756, CTN-031, CTN-033, TST-313
 */

import assert from "node:assert/strict";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_UPDATER_SCRIPT = path.join(REPO_ROOT, "scripts", "prompts-update.sh");

function runGit(args: string[], cwd: string): SpawnSyncReturns<string> {
  const res = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.equal(res.status, 0, `git ${args.join(" ")} failed: ${res.stderr}`);
  return res;
}

function initGitRepo(dir: string): void {
  runGit(["init", "-q", "-b", "master"], dir);
  runGit(["config", "user.name", "Fixture User"], dir);
  runGit(["config", "user.email", "fixture@example.com"], dir);
}

function createFakeCurlBin(tagName: string | undefined): string {
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-fake-curl-"));
  const curlPath = path.join(binDir, "curl");
  const script = tagName !== undefined
    ? `#!/usr/bin/env bash\nprintf '{"tag_name":"%s"}\n' '${tagName}'\n`
    : "#!/usr/bin/env bash\nexit 22\n";
  fs.writeFileSync(curlPath, script, { mode: 0o755 });
  return binDir;
}

function createTargetRepoFixture(storedVersion: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-updater-target-"));
  initGitRepo(dir);
  fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src", "resources", "instructions"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src", "resources", "prompts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src", "resources", "templates"), { recursive: true });
  fs.copyFileSync(SOURCE_UPDATER_SCRIPT, path.join(dir, "scripts", "prompts-update.sh"));
  fs.chmodSync(path.join(dir, "scripts", "prompts-update.sh"), 0o755);
  fs.writeFileSync(path.join(dir, "src", "resources", "instructions", "inst.md"), "old inst\n", "utf8");
  fs.writeFileSync(path.join(dir, "src", "resources", "prompts", "prompt.md"), "old prompt\n", "utf8");
  fs.writeFileSync(path.join(dir, "src", "resources", "templates", "tmpl.md"), "old tmpl\n", "utf8");
  fs.writeFileSync(path.join(dir, "src", "resources", "pi-prompts-version.txt"), `${storedVersion}\n`, "utf8");
  fs.writeFileSync(path.join(dir, "README.md"), "initial\n", "utf8");
  runGit(["add", "-A"], dir);
  runGit(["commit", "-q", "-m", "initial target fixture"], dir);
  return dir;
}

function createUpstreamRepoFixture(options: {
  masterContent?: string;
  masterTag?: string;
  offBranchTag?: string;
}): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-updater-upstream-"));
  initGitRepo(dir);
  fs.mkdirSync(path.join(dir, "src", "instructions"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src", "prompts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src", "templates"), { recursive: true });
  const content = options.masterContent ?? "new content\n";
  fs.writeFileSync(path.join(dir, "src", "instructions", "inst.md"), content, "utf8");
  fs.writeFileSync(path.join(dir, "src", "prompts", "prompt.md"), content, "utf8");
  fs.writeFileSync(path.join(dir, "src", "templates", "tmpl.md"), content, "utf8");
  runGit(["add", "-A"], dir);
  runGit(["commit", "-q", "-m", "upstream master commit"], dir);
  if (options.masterTag) {
    runGit(["tag", options.masterTag], dir);
  }
  if (options.offBranchTag) {
    runGit(["checkout", "-q", "-b", "side-branch"], dir);
    fs.writeFileSync(path.join(dir, "src", "prompts", "prompt.md"), "off-branch content\n", "utf8");
    runGit(["add", "-A"], dir);
    runGit(["commit", "-q", "-m", "off-branch commit"], dir);
    runGit(["tag", options.offBranchTag], dir);
    runGit(["checkout", "-q", "master"], dir);
  }
  return dir;
}

function runUpdater(
  targetRepo: string,
  envOverrides: Record<string, string>,
  fakeCurlBin?: string,
): SpawnSyncReturns<string> {
  const basePathEnv = process.env.PATH ?? "";
  return spawnSync("bash", [path.join(targetRepo, "scripts", "prompts-update.sh")], {
    cwd: targetRepo,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: fakeCurlBin ? `${fakeCurlBin}:${basePathEnv}` : basePathEnv,
      ...envOverrides,
    },
  });
}

/**
 * @satisfies REQ-753, REQ-754
 */
test("prompts-update.sh rejects pre-populated unrelated staged index changes before modifying repository", () => {
  const targetRepo = createTargetRepoFixture("v0.1.0");
  const upstreamRepo = createUpstreamRepoFixture({ masterTag: "v0.2.0" });
  const fakeCurlBin = createFakeCurlBin("v0.2.0");
  try {
    fs.writeFileSync(path.join(targetRepo, "README.md"), "unrelated staged change\n", "utf8");
    runGit(["add", "README.md"], targetRepo);
    const headBefore = runGit(["rev-parse", "HEAD"], targetRepo).stdout.trim();

    const res = runUpdater(
      targetRepo,
      {
        PROMPTS_REPO_URL_PRIMARY: upstreamRepo,
        PROMPTS_REPO_URL_FALLBACK: upstreamRepo,
      },
      fakeCurlBin,
    );
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /unrelated staged changes/);
    assert.equal(runGit(["rev-parse", "HEAD"], targetRepo).stdout.trim(), headBefore);
    assert.equal(fs.readFileSync(path.join(targetRepo, "src", "resources", "pi-prompts-version.txt"), "utf8").trim(), "v0.1.0");
    assert.equal(runGit(["diff", "--cached", "--name-only"], targetRepo).stdout.trim(), "README.md");
  } finally {
    fs.rmSync(fakeCurlBin, { recursive: true, force: true });
    fs.rmSync(upstreamRepo, { recursive: true, force: true });
    fs.rmSync(targetRepo, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-380, REQ-753, REQ-754
 */
test("prompts-update.sh rejects off-branch GitHub API tag, captures clean stdout on fallback clone, and commits scoped paths", () => {
  const targetRepo = createTargetRepoFixture("v0.1.0");
  const upstreamRepo = createUpstreamRepoFixture({
    masterContent: "master v0.2.0 content\n",
    masterTag: "v0.2.0",
    offBranchTag: "v9.9.9",
  });
  const fakeCurlBin = createFakeCurlBin("v9.9.9");
  try {
    // Also leave an unrelated UNSTAGED edit to verify strict scoping
    fs.writeFileSync(path.join(targetRepo, "README.md"), "unrelated unstaged edit\n", "utf8");

    const res = runUpdater(
      targetRepo,
      {
        PROMPTS_REPO_URL_PRIMARY: path.join(os.tmpdir(), "nonexistent-primary-repo.git"),
        PROMPTS_REPO_URL_FALLBACK: upstreamRepo,
      },
      fakeCurlBin,
    );
    assert.equal(res.status, 0, res.stderr);
    assert.match(res.stderr, /Primary clone failed, retrying/);
    assert.match(res.stderr, /Ignoring GitHub release tag v9\.9\.9 not reachable from origin\/master/);
    assert.match(res.stdout, new RegExp(`Upstream repository: ${upstreamRepo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
    assert.match(res.stdout, /Synchronizing from ref: refs\/tags\/v0\.2\.0/);
    assert.equal(fs.readFileSync(path.join(targetRepo, "src", "resources", "prompts", "prompt.md"), "utf8"), "master v0.2.0 content\n");
    assert.equal(fs.readFileSync(path.join(targetRepo, "src", "resources", "pi-prompts-version.txt"), "utf8").trim(), "v0.2.0");

    const subject = runGit(["log", "-1", "--pretty=%s"], targetRepo).stdout.trim();
    assert.equal(subject, "change(prompts): Update bundled prompts from v0.1.0 to v0.2.0 [useReq]");
    const committedFiles = runGit(["show", "--name-only", "--pretty=format:", "HEAD"], targetRepo).stdout
      .split(/\r?\n/)
      .filter(Boolean);
    assert.equal(committedFiles.includes("README.md"), false);
    assert.ok(committedFiles.includes("src/resources/pi-prompts-version.txt"));
  } finally {
    fs.rmSync(fakeCurlBin, { recursive: true, force: true });
    fs.rmSync(upstreamRepo, { recursive: true, force: true });
    fs.rmSync(targetRepo, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-380, REQ-755
 */
test("prompts-update.sh keeps clean stdout on master-head fallback and skips commit on empty staged diff", () => {
  const targetRepo = createTargetRepoFixture("unknown");
  const upstreamRepo = createUpstreamRepoFixture({ masterContent: "master head content\n" });
  const fakeCurlBin = createFakeCurlBin(undefined);
  try {
    // First run falls back cleanly to refs/heads/master without stdout log contamination
    const res1 = runUpdater(
      targetRepo,
      {
        PROMPTS_REPO_URL_PRIMARY: upstreamRepo,
        PROMPTS_REPO_URL_FALLBACK: upstreamRepo,
      },
      fakeCurlBin,
    );
    assert.equal(res1.status, 0, res1.stderr);
    assert.match(res1.stderr, /No PI-Prompts release resolvable, falling back to the master head/);
    assert.match(res1.stdout, /Synchronizing from ref: refs\/heads\/master/);
    assert.equal(fs.readFileSync(path.join(targetRepo, "src", "resources", "pi-prompts-version.txt"), "utf8").trim(), "master");

    // Reset marker file to empty (unknown) in working tree while keeping identical synced content & marker at HEAD -> wait:
    // Make HEAD already contain exact upstream content + version marker = "v0.1.0" while upstream tag = "v0.1.0" isn't eligible;
    // instead test empty staged diff by synchronizing identical content when stored version is "unknown" and HEAD already has "master" content + marker "master"
    const emptyDiffRepo = createTargetRepoFixture("master");
    try {
      fs.writeFileSync(path.join(emptyDiffRepo, "src", "resources", "instructions", "inst.md"), "master head content\n", "utf8");
      fs.writeFileSync(path.join(emptyDiffRepo, "src", "resources", "prompts", "prompt.md"), "master head content\n", "utf8");
      fs.writeFileSync(path.join(emptyDiffRepo, "src", "resources", "templates", "tmpl.md"), "master head content\n", "utf8");
      runGit(["add", "-A"], emptyDiffRepo);
      runGit(["commit", "-q", "-m", "match upstream exactly"], emptyDiffRepo);
      // Remove version file in working tree only (unstaged) so read_version_file sees "unknown" while HEAD already has "master"
      fs.rmSync(path.join(emptyDiffRepo, "src", "resources", "pi-prompts-version.txt"));
      const headBefore = runGit(["rev-parse", "HEAD"], emptyDiffRepo).stdout.trim();

      const res2 = runUpdater(
        emptyDiffRepo,
        {
          PROMPTS_REPO_URL_PRIMARY: upstreamRepo,
          PROMPTS_REPO_URL_FALLBACK: upstreamRepo,
        },
        fakeCurlBin,
      );
      assert.equal(res2.status, 0, res2.stderr);
      assert.match(res2.stdout, /No synchronized content changed; skipping the prompt-resource commit/);
      assert.equal(runGit(["rev-parse", "HEAD"], emptyDiffRepo).stdout.trim(), headBefore);
    } finally {
      fs.rmSync(emptyDiffRepo, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(fakeCurlBin, { recursive: true, force: true });
    fs.rmSync(upstreamRepo, { recursive: true, force: true });
    fs.rmSync(targetRepo, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-756
 */
test("prompts-update.sh aborts with non-zero exit code and diagnostic when commit fails", () => {
  const targetRepo = createTargetRepoFixture("v0.1.0");
  const upstreamRepo = createUpstreamRepoFixture({ masterTag: "v0.2.0" });
  const fakeCurlBin = createFakeCurlBin("v0.2.0");
  try {
    const hookPath = path.join(targetRepo, ".git", "hooks", "pre-commit");
    fs.writeFileSync(hookPath, "#!/usr/bin/env bash\nexit 1\n", { mode: 0o755 });

    const res = runUpdater(
      targetRepo,
      {
        PROMPTS_REPO_URL_PRIMARY: upstreamRepo,
        PROMPTS_REPO_URL_FALLBACK: upstreamRepo,
      },
      fakeCurlBin,
    );
    assert.notEqual(res.status, 0);
    assert.match(res.stderr, /Unable to commit the synchronized prompt resources/);
  } finally {
    fs.rmSync(fakeCurlBin, { recursive: true, force: true });
    fs.rmSync(upstreamRepo, { recursive: true, force: true });
    fs.rmSync(targetRepo, { recursive: true, force: true });
  }
});
