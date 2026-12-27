import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

/**
 * @brief Resolves one repository-relative path against the repository root.
 * @details Joins the supplied relative path with `process.cwd()` so assertions address the same tree the test runner was launched from. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] relativePath {string} Repository-relative path.
 * @return {string} Absolute path anchored at the repository root.
 */
function repoPath(relativePath: string): string {
  return path.join(process.cwd(), relativePath);
}

/**
 * @brief Runs one git query against one working directory with UTF-8 decoding.
 * @details Delegates to `spawnSync` so assertions observe the index and ignore rules of the supplied directory without further transformation. Runtime is dominated by one subprocess. Side effects are limited to process spawning plus whatever the argument vector performs.
 * @param[in] cwd {string} Absolute working directory for the git subprocess.
 * @param[in] args {readonly string[]} Git argument vector.
 * @return {{ status: number | null; stdout: string; stderr: string }} Captured subprocess result.
 */
function runGit(cwd: string, args: readonly string[]): { status: number | null; stdout: string; stderr: string } {
  return spawnSync("git", args, { cwd, encoding: "utf8" });
}

/**
 * @brief Collects every git-add command line of one shell script.
 * @details Filters the script to lines invoking `git ... add` so each staging command can be inspected for the non-forcing `add --` form. Runtime is O(n) in script length. No external state is mutated.
 * @param[in] script {string} Raw shell script content.
 * @return {string[]} Lines containing a git add invocation, in source order.
 */
function collectGitAddLines(script: string): string[] {
  return script.split("\n").filter((line) => /\bgit\b.*\badd\b/u.test(line));
}

/**
 * @brief Lists every bundled pi CLI path that embeds the upstream Google OAuth client identity.
 * @details Enumerates the credential-bearing paths excluded by REQ-957 so every exclusion assertion iterates the same set instead of a single hard-coded path. Runtime is O(1). No external state is mutated.
 */
const EXCLUDED_CLIENT_IDENTITY_PATHS: readonly string[] = [
  "pi.dev-src/pi/packages/coding-agent/src/core/client-identity.ts",
  "pi.dev-src/pi/apps/roam/src/api/v1/shared/providers.ts",
];

/**
 * @brief Verifies the repository `.gitignore` excludes every upstream client identity path from git tracking.
 * @details Reads the committed `.gitignore`, asks `git check-ignore -v` which rule matches each credential-bearing path, and confirms `git ls-files` reports the path absent from the index, so GitHub push protection never sees that credential in a pushed commit. Runtime is dominated by two read-only git subprocesses per path. Side effects include process spawning.
 * @return {void} No return value.
 * @satisfies TST-316, REQ-957
 */
for (const excludedPath of EXCLUDED_CLIENT_IDENTITY_PATHS) {
  test(`.gitignore excludes the upstream client identity path from git tracking: ${excludedPath}`, () => {
    // Arrange
    const gitignore = fs.readFileSync(repoPath(".gitignore"), "utf8");

    // Act
    const checkIgnore = runGit(process.cwd(), ["check-ignore", "-v", "--", excludedPath]);
    const lsFiles = runGit(process.cwd(), ["ls-files", "--", excludedPath]);

    // Assert
    assert.equal(
      gitignore.split("\n").filter((line) => line.trim() === excludedPath).length,
      1,
      ".gitignore must declare the exclusion rule exactly once as a whole line",
    );
    assert.equal(checkIgnore.status, 0, `git check-ignore must report the path ignored: ${checkIgnore.stderr}`);
    assert.match(checkIgnore.stdout, /^\.gitignore:\d+:/u, "the exclusion must originate from the repository .gitignore");
    assert.equal(lsFiles.status, 0, lsFiles.stderr);
    assert.equal(lsFiles.stdout.trim(), "", "the excluded path must not be tracked");
  });
}

/**
 * @brief Verifies the pi CLI reference updater stages synchronized targets without force-adding ignored paths.
 * @details Runs `bash -n` against `scripts/pi-cli-update-src-docs.sh`, then inspects every git add line of the script to require the non-forcing `add --` form and reject `-f`, `--force`, `-A`, `--all`, and `--no-ignore`, so the REQ-957 ignored path can never be staged by the synchronization commit. Runtime is dominated by one bash subprocess plus one file read. Side effects include process spawning.
 * @return {void} No return value.
 * @satisfies TST-316, REQ-958, REQ-759
 */
test("pi CLI reference updater stages synchronized targets without force-adding ignored paths", () => {
  // Arrange
  const scriptRelativePath = "scripts/pi-cli-update-src-docs.sh";
  const script = fs.readFileSync(repoPath(scriptRelativePath), "utf8");

  // Act
  const syntax = spawnSync("bash", ["-n", scriptRelativePath], { cwd: process.cwd(), encoding: "utf8" });
  const addLines = collectGitAddLines(script);

  // Assert
  assert.equal(syntax.status, 0, syntax.stderr);
  assert.ok(addLines.length > 0, "the updater must stage its synchronized targets through git add");
  for (const line of addLines) {
    assert.ok(line.includes("add --"), `git add must use the non-forcing "--" form: ${line.trim()}`);
    assert.equal(
      /(?:\s-f|\s--force|\s-A|\s--all|\s--no-ignore)(?:\s|$)/u.test(line),
      false,
      `git add must never force ignored paths into the index: ${line.trim()}`,
    );
  }
});

/**
 * @brief Verifies `git add` of the synchronized source target skips every ignored client identity path.
 * @details Materializes the repository `.gitignore` into a temporary git repository holding a regular file and every excluded path below `pi.dev-src`, stages the whole `pi.dev-src` directory the way `commit_update(...)` does, and asserts the index contains the regular file but never an excluded path. Runtime is dominated by git subprocesses inside the temporary repository. Side effects include temporary-directory creation and removal.
 * @return {void} No return value.
 * @satisfies TST-316, REQ-958, REQ-759
 */
test("git add of the synchronized source target skips the ignored client identity paths", () => {
  // Arrange
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-client-identity-"));
  const trackedRelativePath = "pi.dev-src/pi/packages/coding-agent/src/core/VERSION.ts";
  try {
    fs.writeFileSync(path.join(sandbox, ".gitignore"), fs.readFileSync(repoPath(".gitignore"), "utf8"));
    for (const relativePath of [...EXCLUDED_CLIENT_IDENTITY_PATHS, trackedRelativePath]) {
      const target = path.join(sandbox, relativePath);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, "export const SAMPLE = 1;\n");
    }
    const init = runGit(sandbox, ["init", "--quiet"]);
    assert.equal(init.status, 0, init.stderr);

    // Act
    const add = runGit(sandbox, ["add", "--", "pi.dev-src"]);
    const staged = runGit(sandbox, ["ls-files", "--", "pi.dev-src"]);

    // Assert
    assert.equal(add.status, 0, add.stderr);
    const stagedPaths = staged.stdout.trim().split("\n").filter((line) => line !== "");
    assert.deepEqual(stagedPaths, [trackedRelativePath], "only the non-ignored synchronized file must be staged");
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
});
