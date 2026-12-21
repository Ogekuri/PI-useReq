/**
 * @file
 * @brief Verifies `scripts/prompts-update.sh` in isolated offline temporary git fixtures.
 * @details Tests strict stable `releases/latest` JSON parsing (rejecting drafts, prereleases, non-canonical tags, off-branch tags, and manifest `promptVersion` mismatches without master fallback), strict 3-component numeric semver comparison with local-drift warnings on no-op, offline contract verification gating before swapping `src/resources/`, atomic lock and leftover transaction-marker fail-closed handling, scoped commit including `src/resources/pi-prompts-contract.json`, empty staged diff skip, and full rollback of targets and index on commit failure.
 * @satisfies DES-022, REQ-379, REQ-380, REQ-396, REQ-398, REQ-399, REQ-751, REQ-753, REQ-754, REQ-755, REQ-756, CTN-031, CTN-033, TST-313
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

function createFakeCurlBin(payload: string | undefined): string {
  const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-fake-curl-"));
  const curlPath = path.join(binDir, "curl");
  const script = payload !== undefined
    ? `#!/usr/bin/env bash\ncat <<'EOF'\n${payload}\nEOF\n`
    : "#!/usr/bin/env bash\nexit 22\n";
  fs.writeFileSync(curlPath, script, { mode: 0o755 });
  return binDir;
}

function createTargetRepoFixture(storedVersion: string, options?: { verifierExitCode?: number }): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-updater-target-"));
  initGitRepo(dir);
  fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src", "resources", "instructions"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src", "resources", "prompts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "src", "resources", "templates"), { recursive: true });
  fs.copyFileSync(SOURCE_UPDATER_SCRIPT, path.join(dir, "scripts", "prompts-update.sh"));
  fs.chmodSync(path.join(dir, "scripts", "prompts-update.sh"), 0o755);
  const verifierExit = options?.verifierExitCode ?? 0;
  fs.writeFileSync(
    path.join(dir, "scripts", "verify-prompts-contract.mjs"),
    `#!/usr/bin/env node\nconsole.log(JSON.stringify({ ok: ${verifierExit === 0} }));\nprocess.exit(${verifierExit});\n`,
    { mode: 0o755 },
  );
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
  manifestPromptVersion?: string;
  omitManifest?: boolean;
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
  if (!options.omitManifest) {
    const pv = options.manifestPromptVersion ?? (options.masterTag ? options.masterTag.replace(/^v/, "") : "0.2.0");
    fs.writeFileSync(
      path.join(dir, "pi-prompts-contract.json"),
      JSON.stringify({ schemaVersion: 1, promptVersion: pv, minPiUseReq: "0.113.0", capabilities: ["core@1"], files: [], workflows: [] }, null, 2) + "\n",
      "utf8",
    );
  }
  runGit(["add", "-A"], dir);
  runGit(["commit", "-q", "-m", "upstream master commit"], dir);
  if (options.masterTag) {
    runGit(["tag", options.masterTag], dir);
  }
  if (options.offBranchTag) {
    runGit(["checkout", "-q", "-b", "side-branch"], dir);
    fs.writeFileSync(path.join(dir, "src", "prompts", "prompt.md"), "off-branch content\n", "utf8");
    const pv = options.offBranchTag.replace(/^v/, "");
    fs.writeFileSync(
      path.join(dir, "pi-prompts-contract.json"),
      JSON.stringify({ schemaVersion: 1, promptVersion: pv, minPiUseReq: "0.113.0", capabilities: ["core@1"], files: [], workflows: [] }, null, 2) + "\n",
      "utf8",
    );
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

function stableReleaseJson(tagName: string, extra?: Record<string, unknown>): string {
  return JSON.stringify({ tag_name: tagName, draft: false, prerelease: false, ...extra });
}

/**
 * @satisfies REQ-753, REQ-754
 */
test("prompts-update.sh rejects pre-populated unrelated staged index changes before modifying repository", () => {
  const targetRepo = createTargetRepoFixture("v0.1.0");
  const upstreamRepo = createUpstreamRepoFixture({ masterTag: "v0.2.0" });
  const fakeCurlBin = createFakeCurlBin(stableReleaseJson("v0.2.0"));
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
 * @satisfies REQ-379, REQ-380, REQ-398, REQ-399, REQ-753, REQ-754
 */
test("prompts-update.sh retries fallback URL, verifies contract, stages contract + resources, and commits scoped paths", () => {
  const targetRepo = createTargetRepoFixture("v0.1.0");
  const upstreamRepo = createUpstreamRepoFixture({
    masterContent: "master v0.2.0 content\n",
    masterTag: "v0.2.0",
  });
  const fakeCurlBin = createFakeCurlBin(stableReleaseJson("v0.2.0"));
  try {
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
    assert.match(res.stdout, /Verified upstream contract manifest for v0\.2\.0/);
    assert.match(res.stdout, /Synchronizing from ref: refs\/tags\/v0\.2\.0/);
    assert.equal(fs.readFileSync(path.join(targetRepo, "src", "resources", "prompts", "prompt.md"), "utf8"), "master v0.2.0 content\n");
    assert.equal(fs.readFileSync(path.join(targetRepo, "src", "resources", "pi-prompts-version.txt"), "utf8").trim(), "v0.2.0");
    assert.ok(fs.existsSync(path.join(targetRepo, "src", "resources", "pi-prompts-contract.json")));

    const subject = runGit(["log", "-1", "--pretty=%s"], targetRepo).stdout.trim();
    assert.equal(subject, "change(prompts): Update bundled prompts from v0.1.0 to v0.2.0 [useReq]");
    const committedFiles = runGit(["show", "--name-only", "--pretty=format:", "HEAD"], targetRepo).stdout
      .split(/\r?\n/)
      .filter(Boolean);
    assert.equal(committedFiles.includes("README.md"), false);
    assert.ok(committedFiles.includes("src/resources/pi-prompts-version.txt"));
    assert.ok(committedFiles.includes("src/resources/pi-prompts-contract.json"));
    assert.equal(fs.existsSync(path.join(targetRepo, ".git", "prompts-update.lock")), false);
    assert.equal(fs.existsSync(path.join(targetRepo, ".git", "prompts-update.tx-in-progress")), false);
  } finally {
    fs.rmSync(fakeCurlBin, { recursive: true, force: true });
    fs.rmSync(upstreamRepo, { recursive: true, force: true });
    fs.rmSync(targetRepo, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-380
 */
test("prompts-update.sh strictly rejects drafts, prereleases, off-branch tags, missing API, and manifest mismatches without falling back to master", () => {
  const upstreamRepo = createUpstreamRepoFixture({
    masterTag: "v0.2.0",
    offBranchTag: "v9.9.9",
  });
  try {
    const cases: Array<{ name: string; payload: string | undefined; pattern: RegExp }> = [
      { name: "draft", payload: stableReleaseJson("v0.2.0", { draft: true }), pattern: /draft/i },
      { name: "prerelease", payload: stableReleaseJson("v0.2.0", { prerelease: true }), pattern: /prerelease/i },
      { name: "non-canonical", payload: stableReleaseJson("v0.2.0-rc.1"), pattern: /non-canonical/i },
      { name: "off-branch", payload: stableReleaseJson("v9.9.9"), pattern: /not an ancestor of origin\/master/i },
      { name: "api-unreachable", payload: undefined, pattern: /Unable to fetch latest published GitHub release/i },
    ];
    for (const testCase of cases) {
      const targetRepo = createTargetRepoFixture("v0.1.0");
      const fakeCurlBin = createFakeCurlBin(testCase.payload);
      try {
        const res = runUpdater(
          targetRepo,
          { PROMPTS_REPO_URL_PRIMARY: upstreamRepo, PROMPTS_REPO_URL_FALLBACK: upstreamRepo },
          fakeCurlBin,
        );
        assert.notEqual(res.status, 0, `case ${testCase.name} must fail`);
        assert.match(res.stderr, testCase.pattern, `case ${testCase.name} diagnostic`);
        assert.equal(fs.readFileSync(path.join(targetRepo, "src", "resources", "pi-prompts-version.txt"), "utf8").trim(), "v0.1.0");
      } finally {
        fs.rmSync(fakeCurlBin, { recursive: true, force: true });
        fs.rmSync(targetRepo, { recursive: true, force: true });
      }
    }

    // Manifest promptVersion mismatch
    const mismatchedUpstream = createUpstreamRepoFixture({ masterTag: "v0.2.0", manifestPromptVersion: "0.1.9" });
    const targetRepo = createTargetRepoFixture("v0.1.0");
    const fakeCurlBin = createFakeCurlBin(stableReleaseJson("v0.2.0"));
    try {
      const res = runUpdater(
        targetRepo,
        { PROMPTS_REPO_URL_PRIMARY: mismatchedUpstream, PROMPTS_REPO_URL_FALLBACK: mismatchedUpstream },
        fakeCurlBin,
      );
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /promptVersion/i);
    } finally {
      fs.rmSync(fakeCurlBin, { recursive: true, force: true });
      fs.rmSync(targetRepo, { recursive: true, force: true });
      fs.rmSync(mismatchedUpstream, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(upstreamRepo, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-398, REQ-751, REQ-399
 */
test("prompts-update.sh performs strict semver no-op with drift warning and blocks on failing contract verifier, lock, or leftover tx marker", () => {
  const upstreamRepo = createUpstreamRepoFixture({ masterContent: "v0.2.0 content\n", masterTag: "v0.2.0" });
  const fakeCurlBin = createFakeCurlBin(stableReleaseJson("v0.2.0"));
  try {
    // Equal version with local drift -> exit 0 + drift warning + no file modification
    const driftRepo = createTargetRepoFixture("v0.2.0");
    try {
      const headBefore = runGit(["rev-parse", "HEAD"], driftRepo).stdout.trim();
      const res = runUpdater(
        driftRepo,
        { PROMPTS_REPO_URL_PRIMARY: upstreamRepo, PROMPTS_REPO_URL_FALLBACK: upstreamRepo },
        fakeCurlBin,
      );
      assert.equal(res.status, 0, res.stderr);
      assert.match(res.stderr, /WARNING: Local bundled-resource drift detected/);
      assert.equal(runGit(["rev-parse", "HEAD"], driftRepo).stdout.trim(), headBefore);
    } finally {
      fs.rmSync(driftRepo, { recursive: true, force: true });
    }

    // Failing contract verifier -> abort BEFORE swapping src/resources/
    const verifyFailRepo = createTargetRepoFixture("v0.1.0", { verifierExitCode: 1 });
    try {
      const res = runUpdater(
        verifyFailRepo,
        { PROMPTS_REPO_URL_PRIMARY: upstreamRepo, PROMPTS_REPO_URL_FALLBACK: upstreamRepo },
        fakeCurlBin,
      );
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /Offline contract verification failed/);
      assert.equal(fs.readFileSync(path.join(verifyFailRepo, "src", "resources", "prompts", "prompt.md"), "utf8"), "old prompt\n");
      assert.equal(fs.readFileSync(path.join(verifyFailRepo, "src", "resources", "pi-prompts-version.txt"), "utf8").trim(), "v0.1.0");
    } finally {
      fs.rmSync(verifyFailRepo, { recursive: true, force: true });
    }

    // Leftover tx marker -> fail closed immediately
    const txMarkerRepo = createTargetRepoFixture("v0.1.0");
    try {
      fs.writeFileSync(path.join(txMarkerRepo, ".git", "prompts-update.tx-in-progress"), "started=now\n", "utf8");
      const res = runUpdater(
        txMarkerRepo,
        { PROMPTS_REPO_URL_PRIMARY: upstreamRepo, PROMPTS_REPO_URL_FALLBACK: upstreamRepo },
        fakeCurlBin,
      );
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /Incomplete previous prompts-update transaction detected/);
    } finally {
      fs.rmSync(txMarkerRepo, { recursive: true, force: true });
    }

    // Active lock dir -> fail immediately
    const lockRepo = createTargetRepoFixture("v0.1.0");
    try {
      fs.mkdirSync(path.join(lockRepo, ".git", "prompts-update.lock"));
      const res = runUpdater(
        lockRepo,
        { PROMPTS_REPO_URL_PRIMARY: upstreamRepo, PROMPTS_REPO_URL_FALLBACK: upstreamRepo },
        fakeCurlBin,
      );
      assert.notEqual(res.status, 0);
      assert.match(res.stderr, /holds the lock/);
    } finally {
      fs.rmSync(lockRepo, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(fakeCurlBin, { recursive: true, force: true });
    fs.rmSync(upstreamRepo, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-399, REQ-755, REQ-756
 */
test("prompts-update.sh rolls back swapped targets and index cleanly on commit failure and skips empty diff", () => {
  const targetRepo = createTargetRepoFixture("v0.1.0");
  const upstreamRepo = createUpstreamRepoFixture({ masterContent: "v0.2.0 new content\n", masterTag: "v0.2.0" });
  const fakeCurlBin = createFakeCurlBin(stableReleaseJson("v0.2.0"));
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
    // Rollback restored original files, removed newly created contract file, reset index, and cleared tx marker
    assert.equal(fs.readFileSync(path.join(targetRepo, "src", "resources", "prompts", "prompt.md"), "utf8"), "old prompt\n");
    assert.equal(fs.readFileSync(path.join(targetRepo, "src", "resources", "pi-prompts-version.txt"), "utf8").trim(), "v0.1.0");
    assert.equal(fs.existsSync(path.join(targetRepo, "src", "resources", "pi-prompts-contract.json")), false);
    assert.equal(runGit(["diff", "--cached", "--name-only"], targetRepo).stdout.trim(), "");
    assert.equal(fs.existsSync(path.join(targetRepo, ".git", "prompts-update.tx-in-progress")), false);

    // Empty diff skip when marker removed unstaged while HEAD already matches upstream v0.2.0
    fs.rmSync(hookPath);
    const emptyDiffRepo = createTargetRepoFixture("v0.2.0");
    try {
      fs.writeFileSync(path.join(emptyDiffRepo, "src", "resources", "instructions", "inst.md"), "v0.2.0 new content\n", "utf8");
      fs.writeFileSync(path.join(emptyDiffRepo, "src", "resources", "prompts", "prompt.md"), "v0.2.0 new content\n", "utf8");
      fs.writeFileSync(path.join(emptyDiffRepo, "src", "resources", "templates", "tmpl.md"), "v0.2.0 new content\n", "utf8");
      fs.copyFileSync(
        path.join(upstreamRepo, "pi-prompts-contract.json"),
        path.join(emptyDiffRepo, "src", "resources", "pi-prompts-contract.json"),
      );
      runGit(["add", "-A"], emptyDiffRepo);
      runGit(["commit", "-q", "-m", "match upstream exactly"], emptyDiffRepo);
      fs.rmSync(path.join(emptyDiffRepo, "src", "resources", "pi-prompts-version.txt"));
      const headBefore = runGit(["rev-parse", "HEAD"], emptyDiffRepo).stdout.trim();

      const res2 = runUpdater(
        emptyDiffRepo,
        { PROMPTS_REPO_URL_PRIMARY: upstreamRepo, PROMPTS_REPO_URL_FALLBACK: upstreamRepo },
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
