/**
 * @file
 * @brief Verifies the `--write-config` default-materialization and `--set`/`--unset` absence-preservation contracts.
 * @details Covers absent-default materialization into the single global scope, persisted-value and unknown-key preservation, idempotent skipping of a complete file, operand rejection, the absence of any project-local configuration file, and sparse `--set` plus `--unset` persistence that keeps absent parameter chains absent while preserving effective reads. Runtime is dominated by subprocess CLI invocations over isolated temporary project and global configuration files. Side effects are limited to temporary project, home, and configuration files.
 * @satisfies TST-227, TST-228, TST-296
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getGlobalConfigPath } from "../src/core/config.js";
import { createTempDir, readGlobalConfigJson, runNodeCli } from "./helpers.js";

/**
 * @brief Runs the configuration CLI in one temporary project and asserts a zero exit status.
 * @details Fails with captured stderr on a non-zero exit and returns stdout verbatim otherwise. Runtime is dominated by subprocess execution. Side effects are limited to subprocess creation.
 * @param[in] projectBase {string} Project working directory.
 * @param[in] args {string[]} Configuration CLI arguments.
 * @return {string} Captured stdout.
 */
function runSuccessful(projectBase: string, args: string[]): string {
  const result = runNodeCli(args, projectBase);
  assert.equal(result.status, 0, `CLI ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

/**
 * @brief Writes one partial global configuration payload over the isolated test global file.
 * @details Serializes the supplied payload with two-space indentation and one trailing newline so later raw-byte and key assertions observe the exact persisted shape. Runtime is O(n) in payload size. Side effects include one global-config file overwrite under the isolated test home.
 * @param[in] payload {Record<string, unknown>} Partial global payload.
 * @return {void} No return value.
 */
function writePartialGlobalConfig(payload: Record<string, unknown>): void {
  fs.writeFileSync(getGlobalConfigPath(), `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

/**
 * @brief Verifies absent-default materialization into the global file with persisted-value preservation.
 * @details Overwrites the global file with one partial payload carrying a custom value and an unknown key, runs `--write-config`, and asserts the global file gains only absent defaults while the custom value and the unknown key stay verbatim and no project-local configuration file is ever created. Runtime is dominated by subprocess execution. Side effects are limited to temporary configuration files.
 * @return {void} No return value.
 * @satisfies TST-227
 */
test("write-config materializes only absent defaults and preserves persisted values", () => {
  const projectBase = createTempDir("pi-usereq-write-config-materialize-");
  writePartialGlobalConfig({
    GIT_WORKTREE_PREFIX: "CUSTOM-",
    "unknown-key": { nested: true },
  });

  const result = runNodeCli(["--write-config"], projectBase);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
  const globalPayload = readGlobalConfigJson();
  assert.equal(globalPayload.GIT_WORKTREE_PREFIX, "CUSTOM-");
  assert.deepEqual(globalPayload["unknown-key"], { nested: true });
  assert.equal(globalPayload.AUTO_GIT_COMMIT, "enable");
  assert.equal(globalPayload["notify-enabled"], false);
  assert.equal(globalPayload["notify-sound"], "none");
  assert.equal(globalPayload["docs-dir"], "usereq/docs");
  assert.equal(globalPayload["tests-dir"], "tests");
  assert.deepEqual(globalPayload["src-dir"], ["src"]);
  assert.equal(globalPayload["context-files-requirements"], true);
  assert.equal(globalPayload.DEBUG_ENABLED, "disable");
  assert.equal(Object.hasOwn(globalPayload, "DEBUG_LOG_FILE"), false);
  const staticCheck = globalPayload["static-check"] as Record<string, Record<string, unknown>>;
  assert.equal(staticCheck.C.enabled, "enable");
  assert.equal(staticCheck.Lua.enabled, "disable");
  assert.ok(Array.isArray(staticCheck.C.checkers));
  assert.equal(fs.existsSync(path.join(projectBase, ".pi-usereq.json")), false);
});

/**
 * @brief Verifies idempotent skipping of an already complete configuration file.
 * @details Runs `--write-config` twice and asserts the second run leaves the persisted global file byte-identical while emitting no stdout. Runtime is dominated by subprocess execution. Side effects are limited to temporary configuration files.
 * @return {void} No return value.
 * @satisfies TST-227
 */
test("write-config leaves a complete configuration file untouched", () => {
  const projectBase = createTempDir("pi-usereq-write-config-idempotent-");
  const globalBytes = fs.readFileSync(getGlobalConfigPath(), "utf8");

  assert.equal(runSuccessful(projectBase, ["--write-config"]), "");

  assert.equal(fs.readFileSync(getGlobalConfigPath(), "utf8"), globalBytes);
});

/**
 * @brief Verifies operand rejection for the zero-argument `--write-config` command.
 * @details Asserts exit code 1 plus one English stderr diagnostic when an operand is supplied. Runtime is dominated by subprocess execution. Side effects are limited to subprocess creation.
 * @return {void} No return value.
 * @satisfies TST-227
 */
test("write-config rejects operands with one stderr diagnostic", () => {
  const projectBase = createTempDir("pi-usereq-write-config-reject-");
  const result = runNodeCli(["--write-config", "extra"], projectBase);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--write-config requires no arguments/);
});

/**
 * @brief Verifies sparse `--set` and `--unset` persistence over a partial global file.
 * @details Overwrites the global file with one single-key payload, then asserts the first mutation adds only the mutated key, effective reads keep returning documented defaults for absent keys, subsequent mutations extend the payload without materializing other defaults, and unset operations restore persisted values or keep absent keys absent. Runtime is dominated by subprocess execution. Side effects are limited to temporary configuration files.
 * @return {void} No return value.
 * @satisfies TST-228
 */
test("set persists requested mutations while keeping absent global parameters absent", () => {
  const projectBase = createTempDir("pi-usereq-write-config-set-sparse-");
  writePartialGlobalConfig({ GIT_WORKTREE_PREFIX: "CUSTOM-" });

  assert.equal(runSuccessful(projectBase, ["--set", "Global:docs-dir", "documentation"]), "");
  let globalPayload = readGlobalConfigJson();
  assert.deepEqual(Object.keys(globalPayload), ["GIT_WORKTREE_PREFIX", "docs-dir"]);
  assert.equal(globalPayload["docs-dir"], "documentation");
  assert.equal(runSuccessful(projectBase, ["--get", "Global:tests-dir"]), "\"tests\"\n");

  assert.equal(runSuccessful(projectBase, ["--set", "Global:context-files-workflow", "false"]), "");
  globalPayload = readGlobalConfigJson();
  assert.deepEqual(Object.keys(globalPayload), ["GIT_WORKTREE_PREFIX", "docs-dir", "context-files-workflow"]);
  assert.equal(globalPayload["context-files-workflow"], false);
  assert.equal(Object.hasOwn(globalPayload, "DEBUG_LOG_FILE"), false);

  assert.equal(runSuccessful(projectBase, ["--unset", "Global:docs-dir"]), "");
  globalPayload = readGlobalConfigJson();
  assert.deepEqual(Object.keys(globalPayload), ["GIT_WORKTREE_PREFIX", "docs-dir", "context-files-workflow"]);
  assert.equal(globalPayload["docs-dir"], "usereq/docs");

  assert.equal(runSuccessful(projectBase, ["--unset", "Global:src-dir"]), "");
  globalPayload = readGlobalConfigJson();
  assert.deepEqual(Object.keys(globalPayload), ["GIT_WORKTREE_PREFIX", "docs-dir", "context-files-workflow"]);
  assert.equal(runSuccessful(projectBase, ["--get", "Global:src-dir"]), "[\"src\"]\n");
  assert.equal(fs.existsSync(path.join(projectBase, ".pi-usereq.json")), false);
});
