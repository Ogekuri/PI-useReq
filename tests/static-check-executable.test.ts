/**
 * @file
 * @brief Verifies PATH-only static-checker executable resolution, the `%%INSTALLATION_PATH%%` keyword contract, and the checker-free package manifest.
 * @details HDT Generator-mode suite. UUT list: `resolveCheckerExecutable` (Level 0, pure aside from filesystem metadata reads), `checkDefaultCheckersAvailability` (Level 1, composed over the effective default configuration), and the repository `package.json` manifest (Level 0 artifact). Call graph: `checkDefaultCheckersAvailability` -> `resolveCheckerExecutable` -> `findExecutable` -> `isExecutableFile`. External dependencies are isolated through a temporary PATH directory, a temporary fake executable placed inside the installation-owned `node_modules/.bin` directory with cleanup, and direct manifest reads; no real checker, network, subprocess, or clock dependence. Runtime is dominated by filesystem metadata checks. Side effects are limited to temporary `process.env.PATH` mutation and bounded writes under the installation-owned `node_modules/.bin` with cleanup.
 * @satisfies TST-123, TST-129, TST-125, TST-290
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import {
  checkDefaultCheckersAvailability,
  resolveCheckerExecutable,
} from "../src/core/static-check.js";
import { getInstallationPath } from "../src/core/path-context.js";
import { getDefaultConfig } from "../src/core/config.js";
import { writeExecutableScript } from "./helpers.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

/**
 * @brief Resolves the installation-owned `node_modules/.bin` directory that MUST NOT be probed any more.
 * @details Computes the first former bundled-bin candidate directory derived from the runtime installation path so tests can place and clean up a temporary fake executable at the exact location that resolution MUST ignore. Runtime is O(1). No side effects occur.
 * @return {string} Absolute installation-owned `node_modules/.bin` directory path.
 */
function getInstallationOwnedBinDir(): string {
  return path.join(getInstallationPath(), "..", "node_modules", ".bin");
}

test("resolveCheckerExecutable resolves bare command names through the PATH scan", () => {
  // Arrange: one fake checker reachable only through a temporary PATH entry.
  const pathDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-checker-path-"));
  const fakeName = "pi-usereq-path-checker";
  const fakePath = writeExecutableScript(path.join(pathDir, fakeName), "#!/bin/sh\nexit 0\n");
  const previousPath = process.env.PATH;
  process.env.PATH = `${pathDir}${path.delimiter}${previousPath ?? ""}`;
  try {
    // Act: resolve the bare name and one name that exists nowhere.
    const resolved = resolveCheckerExecutable(fakeName);
    const missing = resolveCheckerExecutable("pi-usereq-definitely-not-a-real-binary-xyz");

    // Assert: the PATH entry resolves and the absent name stays unresolved.
    assert.equal(resolved, fakePath);
    assert.equal(missing, undefined);
  } finally {
    process.env.PATH = previousPath;
    fs.rmSync(pathDir, { recursive: true, force: true });
  }
});

test("resolveCheckerExecutable ignores installation-owned node_modules/.bin candidates", () => {
  // Arrange: one fake checker present only inside the installation-owned bin directory, and a PATH that
  // excludes that directory so an npm-prepended node_modules/.bin entry cannot make the name resolvable.
  const binDir = getInstallationOwnedBinDir();
  const dirExisted = fs.existsSync(binDir);
  const fakeName = "pi-usereq-bundled-only-checker";
  const fakePath = writeExecutableScript(path.join(binDir, fakeName), "#!/bin/sh\nexit 0\n");
  const previousPath = process.env.PATH;
  process.env.PATH = (previousPath ?? "")
    .split(path.delimiter)
    .filter((entry) => entry !== "" && path.resolve(entry) !== path.resolve(binDir))
    .join(path.delimiter);
  try {
    // Act: resolve the bare name, the explicit path, and the installation-keyword spelling.
    const bare = resolveCheckerExecutable(fakeName);
    const explicit = resolveCheckerExecutable(fakePath);
    const keyword = resolveCheckerExecutable(
      `%%INSTALLATION_PATH%%/../node_modules/.bin/${fakeName}`,
    );

    // Assert: only explicit-path and keyword spellings resolve; the bare name never probes node_modules/.bin.
    assert.equal(bare, undefined);
    assert.equal(explicit, fakePath);
    assert.equal(keyword, fakePath);
    assert.equal(
      resolveCheckerExecutable(path.join(binDir, "pi-usereq-missing-explicit-checker")),
      undefined,
    );
  } finally {
    process.env.PATH = previousPath;
    fs.rmSync(fakePath, { force: true });
    if (!dirExisted && fs.existsSync(binDir)) {
      fs.rmSync(binDir, { recursive: true, force: true });
    }
  }
});

test("checkDefaultCheckersAvailability returns missing enabled checkers for default config", () => {
  // Arrange: the shipped default configuration.
  const config = getDefaultConfig(process.cwd());

  // Act: enumerate the enabled checkers that do not resolve on this system.
  const missing = checkDefaultCheckersAvailability(config);

  // Assert: every probed unresolvable default checker is reported.
  assert.ok(Array.isArray(missing), "expected an array of missing checker names");
  for (const checker of ["cppcheck", "clang-format"]) {
    if (!resolveCheckerExecutable(checker)) {
      assert.ok(missing.includes(checker), `expected missing checker '${checker}' to be reported`);
    }
  }
});

test("checkDefaultCheckersAvailability returns empty array when all checkers are disabled", () => {
  // Arrange: every static-check language disabled.
  const config = getDefaultConfig(process.cwd());
  for (const languageConfig of Object.values(config["static-check"])) {
    languageConfig.enabled = "disable";
  }

  // Act: enumerate missing enabled checkers.
  const missing = checkDefaultCheckersAvailability(config);

  // Assert: no enabled checker exists, so nothing is reported.
  assert.equal(missing.length, 0);
});

test("package.json declares eslint and typescript only as dev dependencies and omits the checker installer", () => {
  // Arrange: the repository manifest and the removed installer paths.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
    scripts?: Record<string, string>;
    files?: string[];
  };

  // Act + Assert: the compile and lint toolchain stays a dev dependency while runtime dependencies carry no checker.
  assert.equal(typeof manifest.devDependencies?.eslint, "string");
  assert.equal(typeof manifest.devDependencies?.typescript, "string");
  for (const checker of ["pyright", "ruff", "eslint", "typescript"]) {
    assert.equal(checker in (manifest.dependencies ?? {}), false, `${checker} must not be a runtime dependency`);
  }
  // Assert: no checker lifecycle script and no shipped installer remain.
  assert.equal("postinstall" in (manifest.scripts ?? {}), false);
  for (const installer of ["scripts/install-static-checkers.ts", "scripts/install-static-checkers.js"]) {
    assert.equal((manifest.files ?? []).includes(installer), false);
    assert.equal(fs.existsSync(path.join(ROOT, installer)), false, `${installer} must be removed`);
  }
});
