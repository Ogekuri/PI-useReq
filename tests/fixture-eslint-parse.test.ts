/**
 * @file
 * @brief Verifies that the JavaScript static-check fixture parses cleanly under ESLint.
 * @details Reproduces the pre-release static-check gate failure caused by `tests/fixtures/fixture_javascript.js` declaring two `fs` bindings in the same module scope (`const fs = require('fs')` plus `import fs from 'fs'`), which makes every ESLint pass reaching the fixture fail at parse time and breaks the `cli-usereq static-check --prj-base <repository root>` gate mandated for releases. Executes the repository-pinned ESLint binary over the fixture with the repository flat config and asserts a clean exit with no findings. Runtime is dominated by one ESLint subprocess. Side effects are limited to read-only fixture and configuration access.
 * @satisfies REQ-937, REQ-491, REQ-492
 */

import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ESLINT_ENTRY = path.join(REPO_ROOT, "node_modules", "eslint", "bin", "eslint.js");
const FIXTURE_RELATIVE_PATH = "tests/fixtures/fixture_javascript.js";

test("test fixture_javascript lints without parse errors", () => {
  // Arrange: repository-pinned ESLint plus the repository flat config.
  const args = [ESLINT_ENTRY, "--no-color", FIXTURE_RELATIVE_PATH];

  // Act: lint the fixture exactly as any ESLint pass scanning the fixture inventory would.
  const result = spawnSync(process.execPath, args, {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });

  // Assert: clean parse with zero findings.
  assert.equal(
    result.status,
    0,
    `ESLint failed on ${FIXTURE_RELATIVE_PATH}:\n${result.stdout ?? ""}${result.stderr ?? ""}`,
  );
  assert.equal(result.stdout ?? "", "", `ESLint must report no findings for ${FIXTURE_RELATIVE_PATH}`);
});
