/**
 * @file
 * @brief Verifies the `--write-config` default-materialization and `--set`/`--unset` complete-payload persistence contracts.
 * @details Covers absent-default materialization across the `Global` (`~/.config/pi-usereq/config.json`) and `Local` (`<base-path>/.usereq.conf`) scopes, persisted-value and unknown-key preservation, idempotent skipping of complete files, operand rejection, and complete-payload `--set` plus `--unset` persistence that materializes every absent parameter from documented defaults, preserves pre-existing persisted values of untouched parameters, and keeps values restored to their documented defaults persisted. Runtime is dominated by subprocess CLI invocations over isolated temporary project and global configuration files. Side effects are limited to temporary project, home, and configuration files.
 * @satisfies TST-227, TST-228, TST-296, TST-312
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { getDefaultConfig, getGlobalConfigPath, getPersistedGlobalConfigPayload, getPersistedLocalConfigPayload, getProjectConfigPath } from "../src/core/config.js";
import { createTempDir, readGlobalConfigJson, readProjectConfigJson, runNodeCli } from "./helpers.js";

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
 * @brief Verifies absent-default materialization across both `Global` and `Local` (`.usereq.conf`) scopes with persisted-value preservation.
 * @details Overwrites the global file with one partial payload carrying a custom value and an unknown key, runs `--write-config`, and asserts the global file gains only absent global defaults (without local keys) while `<base-path>/.usereq.conf` gains local directory and static-check defaults. Runtime is dominated by subprocess execution. Side effects are limited to temporary configuration files.
 * @return {void} No return value.
 * @satisfies TST-227
 */
test("write-config materializes only absent defaults across global and local scopes", () => {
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
  assert.equal(globalPayload["context-files-requirements"], true);
  assert.equal(globalPayload.DEBUG_ENABLED, "disable");
  assert.equal(Object.hasOwn(globalPayload, "DEBUG_LOG_FILE"), false);
  assert.equal(Object.hasOwn(globalPayload, "docs-dir"), false);
  assert.equal(Object.hasOwn(globalPayload, "tests-dir"), false);
  assert.equal(Object.hasOwn(globalPayload, "src-dir"), false);
  assert.equal(Object.hasOwn(globalPayload, "static-check"), false);

  const localPayload = readProjectConfigJson(projectBase);
  assert.ok(localPayload, "expected --write-config to create .usereq.conf");
  assert.equal(Object.hasOwn(localPayload, "docs-dir"), false);
  assert.equal(Object.hasOwn(localPayload, "tests-dir"), false);
  assert.equal(Object.hasOwn(localPayload, "src-dir"), false);
  const staticCheck = localPayload["static-check"] as Record<string, Record<string, unknown>>;
  assert.equal(staticCheck.C.enabled, "enable");
  assert.equal(staticCheck.Lua.enabled, "enable");
  assert.ok(Array.isArray(staticCheck.C.checkers));
  assert.equal(fs.existsSync(path.join(projectBase, ".pi-usereq.json")), false);
});

/**
 * @brief Verifies idempotent skipping of already complete configuration files.
 * @details Runs `--write-config` twice and asserts the second run leaves both persisted global and local `.usereq.conf` files byte-identical while emitting no stdout. Runtime is dominated by subprocess execution. Side effects are limited to temporary configuration files.
 * @return {void} No return value.
 * @satisfies TST-227
 */
test("write-config leaves complete global and local configuration files untouched", () => {
  const projectBase = createTempDir("pi-usereq-write-config-idempotent-");
  assert.equal(runSuccessful(projectBase, ["--write-config"]), "");
  const globalBytes = fs.readFileSync(getGlobalConfigPath(), "utf8");
  const localBytes = fs.readFileSync(getProjectConfigPath(projectBase), "utf8");

  assert.equal(runSuccessful(projectBase, ["--write-config"]), "");

  assert.equal(fs.readFileSync(getGlobalConfigPath(), "utf8"), globalBytes);
  assert.equal(fs.readFileSync(getProjectConfigPath(projectBase), "utf8"), localBytes);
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
 * @brief Verifies complete-payload `--set` and `--unset` persistence over local `.usereq.conf` and global config.
 * @details Overwrites the global file with one single-key custom payload, then asserts a local mutation writes the complete `.usereq.conf` payload with the mutated value while the untouched global file stays byte-identical, a global mutation writes the complete global payload preserving the custom pre-existing value, `--unset` keeps every parameter persisted with its documented default instead of removing it, and effective reads return the documented defaults. Runtime is dominated by subprocess execution. Side effects are limited to temporary configuration files.
 * @return {void} No return value.
 * @satisfies TST-228, TST-312, REQ-693, REQ-954, REQ-956
 */
test("set and unset persist complete payloads and keep restored defaults persisted", () => {
  const projectBase = createTempDir("pi-usereq-write-config-set-complete-");
  writePartialGlobalConfig({ GIT_WORKTREE_PREFIX: "CUSTOM-" });

  assert.equal(runSuccessful(projectBase, ["--set", "Local:static-check:Python:enabled", "disable"]), "");
  const expectedDisabled = getDefaultConfig(projectBase);
  expectedDisabled["static-check"].Python!.enabled = "disable";
  assert.deepEqual(
    readProjectConfigJson(projectBase),
    getPersistedLocalConfigPayload(expectedDisabled),
  );
  assert.deepEqual(readGlobalConfigJson(), { GIT_WORKTREE_PREFIX: "CUSTOM-" });

  assert.equal(runSuccessful(projectBase, ["--set", "Global:context-files-workflow", "false"]), "");
  let globalPayload = readGlobalConfigJson();
  assert.equal(globalPayload.GIT_WORKTREE_PREFIX, "CUSTOM-");
  assert.equal(globalPayload["context-files-workflow"], false);
  assert.deepEqual(
    globalPayload,
    getPersistedGlobalConfigPayload({ ...getDefaultConfig(projectBase), GIT_WORKTREE_PREFIX: "CUSTOM-", "context-files-workflow": false }),
  );
  assert.equal(Object.hasOwn(globalPayload, "DEBUG_LOG_FILE"), false);

  assert.equal(runSuccessful(projectBase, ["--unset", "Local:static-check:Python:enabled"]), "");
  assert.deepEqual(readProjectConfigJson(projectBase), getPersistedLocalConfigPayload(getDefaultConfig(projectBase)));
  assert.equal(runSuccessful(projectBase, ["--get", "Local:static-check:Python:enabled"]), "\"enable\"\n");

  assert.equal(runSuccessful(projectBase, ["--unset", "Global:context-files-workflow"]), "");
  globalPayload = readGlobalConfigJson();
  assert.equal(globalPayload["context-files-workflow"], true);
  assert.equal(globalPayload.GIT_WORKTREE_PREFIX, "CUSTOM-");
  assert.deepEqual(
    globalPayload,
    getPersistedGlobalConfigPayload({ ...getDefaultConfig(projectBase), GIT_WORKTREE_PREFIX: "CUSTOM-" }),
  );
  assert.equal(runSuccessful(projectBase, ["--get", "Global:context-files-workflow"]), "true\n");
  assert.equal(fs.existsSync(path.join(projectBase, ".pi-usereq.json")), false);
});

test("write-config preserves unknown third-party keys and rejects removed directory keys fail-closed", () => {
  const cleanProject = createTempDir("pi-usereq-write-config-unknown-");
  fs.writeFileSync(
    getProjectConfigPath(cleanProject),
    `${JSON.stringify({ "third-party-key": { enabled: true } }, null, 2)}\n`,
    "utf8",
  );
  assert.equal(runSuccessful(cleanProject, ["--write-config"]), "");
  const cleanLocal = readProjectConfigJson(cleanProject);
  assert.ok(cleanLocal);
  assert.deepEqual(cleanLocal["third-party-key"], { enabled: true });
  assert.ok(cleanLocal["static-check"]);

  const badProject = createTempDir("pi-usereq-write-config-removed-");
  const badPath = getProjectConfigPath(badProject);
  fs.writeFileSync(
    badPath,
    `${JSON.stringify({ "src-dir": ["src"], "docs-dir": "docs", "third-party-key": 1 }, null, 2)}\n`,
    "utf8",
  );
  const res = runNodeCli(["--write-config"], badProject);
  assert.notEqual(res.status, 0);
  assert.equal(
    res.stderr.trim(),
    `Error: removed project configuration key(s) 'docs-dir', 'src-dir' are not allowed in .usereq.conf '${badPath}'; project directories are hardcoded to docs='usereq/docs', tests='tests', and src='src'. Remove these keys from .usereq.conf.`,
  );
});
