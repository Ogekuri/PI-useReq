/**
 * @file
 * @brief Verifies the one-time migration of a legacy project-local configuration file into the global configuration.
 * @details Covers the merge-persist-delete migration performed by `loadConfig(...)`, the absence of any project-local read after the migration, and the deterministic `ReqError` surfaced for a malformed legacy file while both configuration files stay unchanged. Runtime is dominated by configuration file I/O over isolated temporary directories. Side effects are limited to temporary project and home configuration files.
 * @satisfies TST-293, TST-294, REQ-889, REQ-890, REQ-104, REQ-249, REQ-328
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  getDefaultConfig,
  getGlobalConfigPath,
  getProjectConfigPath,
  loadConfig,
} from "../src/core/config.js";
import { ReqError } from "../src/core/errors.js";
import { createTempDir, readGlobalConfigJson, writeLegacyProjectConfigJson } from "./helpers.js";

/**
 * @brief Verifies the merge-persist-delete migration of one legacy project-local file.
 * @details Writes a legacy `.pi-usereq.json` carrying directory, context-file, and per-language enable overrides, loads the configuration, and asserts the effective configuration carries the migrated values over the untouched global defaults, the global file receives the merged payload, the legacy file is deleted, and a second load resolves the same values from the global file alone. Runtime is dominated by configuration I/O. Side effects are limited to temporary configuration files.
 * @return {void} No return value.
 * @satisfies TST-293, REQ-889
 */
test("loadConfig migrates a legacy project-local file into the global configuration and deletes it", () => {
  const projectBase = createTempDir("pi-usereq-config-migrate-");
  const legacyConfigPath = writeLegacyProjectConfigJson(projectBase, {
    "docs-dir": "docs/legacy/",
    "tests-dir": "spec",
    "src-dir": ["lib", "app"],
    "context-files-workflow": false,
    "static-check": {
      Python: { enabled: "disable" },
      Ruby: { enabled: "enable" },
      "unknown-lang": { enabled: "enable" },
    },
  });
  const globalBefore = readGlobalConfigJson();
  assert.equal(globalBefore["docs-dir"], "usereq/docs");
  assert.equal((globalBefore["static-check"] as Record<string, { enabled: string }>).Python.enabled, "enable");

  const config = loadConfig(projectBase);

  assert.equal(config["docs-dir"], "docs/legacy");
  assert.equal(config["tests-dir"], "spec");
  assert.deepEqual(config["src-dir"], ["lib", "app"]);
  assert.equal(config["context-files-workflow"], false);
  assert.equal(config["context-files-requirements"], true);
  assert.equal(config["static-check"].Python.enabled, "disable");
  assert.deepEqual(
    config["static-check"].Python.checkers,
    getDefaultConfig(projectBase)["static-check"].Python.checkers,
  );
  assert.equal(config["static-check"].Ruby.enabled, "enable");
  assert.equal(config["static-check"]["unknown-lang"].enabled, "enable");
  assert.deepEqual(config["static-check"]["unknown-lang"].checkers, []);
  assert.equal(config.AUTO_GIT_COMMIT, "enable");
  assert.equal(fs.existsSync(legacyConfigPath), false);

  const persisted = readGlobalConfigJson();
  assert.equal(persisted["docs-dir"], "docs/legacy");
  assert.equal(persisted["tests-dir"], "spec");
  assert.deepEqual(persisted["src-dir"], ["lib", "app"]);
  assert.equal(persisted["context-files-workflow"], false);
  assert.equal(persisted.AUTO_GIT_COMMIT, "enable");
  assert.equal((persisted["static-check"] as Record<string, { enabled: string }>).Python.enabled, "disable");
  assert.equal((persisted["static-check"] as Record<string, { enabled: string }>).Ruby.enabled, "enable");

  const reloaded = loadConfig(projectBase);
  assert.equal(reloaded["docs-dir"], "docs/legacy");
  assert.equal(reloaded["static-check"].Python.enabled, "disable");
  assert.equal(fs.existsSync(getProjectConfigPath(projectBase)), false);
});

/**
 * @brief Verifies the deterministic failure for a malformed legacy project-local file.
 * @details Writes invalid JSON and then a non-object payload into `.pi-usereq.json`, asserts each load surfaces one `ReqError` with exit code `11` naming the legacy path, and asserts the legacy bytes and the global file stay byte-identical so no partial migration occurs. Runtime is dominated by configuration I/O. Side effects are limited to temporary configuration files.
 * @return {void} No return value.
 * @satisfies TST-294, REQ-890
 */
test("loadConfig surfaces one ReqError and leaves both configuration files unchanged for an invalid legacy project-local file", () => {
  const projectBase = createTempDir("pi-usereq-config-migrate-invalid-");
  const legacyConfigPath = getProjectConfigPath(projectBase);
  const globalConfigPath = getGlobalConfigPath();
  const globalBytesBefore = fs.readFileSync(globalConfigPath, "utf8");
  fs.mkdirSync(path.dirname(legacyConfigPath), { recursive: true });

  fs.writeFileSync(legacyConfigPath, "{ not json", "utf8");
  assert.throws(
    () => loadConfig(projectBase),
    (error: unknown) => error instanceof ReqError
      && error.code === 11
      && error.message === `Error: invalid ${legacyConfigPath}`,
  );
  assert.equal(fs.readFileSync(legacyConfigPath, "utf8"), "{ not json");
  assert.equal(fs.readFileSync(globalConfigPath, "utf8"), globalBytesBefore);

  fs.writeFileSync(legacyConfigPath, "[1,2]", "utf8");
  assert.throws(
    () => loadConfig(projectBase),
    (error: unknown) => error instanceof ReqError
      && error.code === 11
      && error.message === `Error: invalid ${legacyConfigPath}`,
  );
  assert.equal(fs.readFileSync(legacyConfigPath, "utf8"), "[1,2]");
  assert.equal(fs.readFileSync(globalConfigPath, "utf8"), globalBytesBefore);
});
