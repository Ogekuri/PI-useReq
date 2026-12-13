/**
 * @file
 * @brief Verifies the externally maintained bundled-resource trees stay read-only and their updater stays manual-only.
 * @details Static Level 0 suite over the repository tree: asserts that `src/resources/prompts`, `src/resources/instructions`, and `src/resources/templates` exist as non-empty directory trees at their documented location, that `scripts/prompts-update.sh` exists as a regular file, and that no runtime surface (`src/`, `scripts/` except the updater itself, `.github/`, and `package.json`) references the updater filename, so no extension command, agent tool, workflow, or script can invoke the updater automatically during an agentic flow. Runtime is O(n) in scanned file count and size. Side effects are limited to filesystem reads.
 * @satisfies TST-313, TST-314, CTN-031, CTN-033, CTN-011
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UPDATER_RELATIVE_PATH = path.join("scripts", "prompts-update.sh");
const UPDATER_REFERENCE_PATTERN = /prompts-update\.sh/u;
const READ_ONLY_RESOURCE_TREES: readonly string[] = [
  path.join("src", "resources", "prompts"),
  path.join("src", "resources", "instructions"),
  path.join("src", "resources", "templates"),
];
const UNDOCUMENTED_RESOURCE_TREES: readonly string[] = [
  path.join("src", "prompts"),
  path.join("src", "instructions"),
  path.join("src", "templates"),
];
const SCANNED_RUNTIME_SURFACES: readonly string[] = ["src", "scripts", ".github", "package.json"];

/**
 * @brief Compares two repository-relative paths by code-unit order.
 * @details Yields a deterministic lexical ordering that is independent from the host locale so scan results stay reproducible across environments. Runtime is O(n) in path length. No external state is mutated.
 * @param[in] left {string} Left repository-relative path.
 * @param[in] right {string} Right repository-relative path.
 * @return {number} Negative when `left` sorts first, positive when `right` sorts first, `0` when equal.
 */
function comparePathStrings(left: string, right: string): number {
  if (left < right) {
    return -1;
  }
  if (left > right) {
    return 1;
  }
  return 0;
}

/**
 * @brief Lists every regular file below one repository-relative surface.
 * @details Returns the single path when the surface names a regular file, walks it recursively when it names a directory, and yields an empty list when the surface is absent, so the scan stays deterministic across checkouts with optional trees. The updater itself is excluded from every scan result because it legitimately carries its own filename. Runtime is O(n) in descendant count. Side effects are limited to filesystem reads.
 * @param[in] surfaceRelativePath {string} Repository-relative surface path.
 * @return {string[]} Repository-relative regular-file paths in deterministic lexical order.
 */
function listSurfaceFiles(surfaceRelativePath: string): string[] {
  const absolutePath = path.join(ROOT, surfaceRelativePath);
  if (!fs.existsSync(absolutePath)) {
    return [];
  }
  if (fs.statSync(absolutePath).isFile()) {
    return surfaceRelativePath === UPDATER_RELATIVE_PATH ? [] : [surfaceRelativePath];
  }
  const files: string[] = [];
  const visit = (directoryRelativePath: string): void => {
    for (const entry of fs.readdirSync(path.join(ROOT, directoryRelativePath), { withFileTypes: true })) {
      const entryRelativePath = path.join(directoryRelativePath, entry.name);
      if (entry.isDirectory()) {
        visit(entryRelativePath);
        continue;
      }
      if (entry.isFile() && entryRelativePath !== UPDATER_RELATIVE_PATH) {
        files.push(entryRelativePath);
      }
    }
  };
  visit(surfaceRelativePath);
  return files.sort(comparePathStrings);
}

/**
 * @brief Counts the regular files below one repository-relative directory tree.
 * @details Performs one recursive walk collecting regular files and ignoring symbolic links and special entries, so the existence check depends only on persisted file content. Runtime is O(n) in descendant count. Side effects are limited to filesystem reads.
 * @param[in] directoryRelativePath {string} Repository-relative directory path.
 * @return {number} Number of regular files below the directory; `0` when the directory is absent.
 */
function countRegularFiles(directoryRelativePath: string): number {
  const absolutePath = path.join(ROOT, directoryRelativePath);
  if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isDirectory()) {
    return 0;
  }
  let count = 0;
  const visit = (currentRelativePath: string): void => {
    for (const entry of fs.readdirSync(path.join(ROOT, currentRelativePath), { withFileTypes: true })) {
      if (entry.isDirectory()) {
        visit(path.join(currentRelativePath, entry.name));
        continue;
      }
      if (entry.isFile()) {
        count += 1;
      }
    }
  };
  visit(directoryRelativePath);
  return count;
}

/**
 * @brief Verifies the externally maintained bundled-resource trees exist at their documented read-only location.
 * @details Asserts that each of `src/resources/prompts`, `src/resources/instructions`, and `src/resources/templates` holds at least one regular file and that no undocumented `src/prompts`, `src/instructions`, or `src/templates` directory exists, so the read-only contract addresses one unambiguous location. Runtime is O(n) in descendant count. Side effects are limited to filesystem reads.
 * @return {void} No return value.
 * @satisfies TST-314, CTN-031, CTN-011
 */
test("externally maintained bundled resource trees exist only under src/resources", () => {
  // Act
  const fileCounts = READ_ONLY_RESOURCE_TREES.map((tree) => ({ tree, files: countRegularFiles(tree) }));
  const undocumentedTrees = UNDOCUMENTED_RESOURCE_TREES.filter((tree) => fs.existsSync(path.join(ROOT, tree)));

  // Assert
  for (const { tree, files } of fileCounts) {
    assert.ok(files > 0, `expected at least one file inside ${tree}`);
  }
  assert.deepEqual(undocumentedTrees, [], "read-only resource trees must not exist outside src/resources");
});

/**
 * @brief Verifies the bundled-resource updater exists and stays unreferenced by every runtime surface.
 * @details Scans `src/`, `scripts/` except the updater itself, `.github/`, and `package.json` for the updater filename and asserts the referencing-file list is empty while the updater remains a regular file, so no extension command, agent tool, workflow, or script can invoke the manual-only updater automatically. Runtime is O(n) in scanned file count and size. Side effects are limited to filesystem reads.
 * @return {void} No return value.
 * @satisfies TST-313, CTN-033
 */
test("bundled-resource updater exists and stays unreferenced by every runtime surface", () => {
  // Arrange
  const updaterPath = path.join(ROOT, UPDATER_RELATIVE_PATH);
  const scannedFiles = SCANNED_RUNTIME_SURFACES.flatMap((surface) => listSurfaceFiles(surface));

  // Act
  const referencingFiles = scannedFiles.filter((relativePath) =>
    UPDATER_REFERENCE_PATTERN.test(fs.readFileSync(path.join(ROOT, relativePath), "utf8")));

  // Assert
  assert.equal(fs.statSync(updaterPath).isFile(), true, "scripts/prompts-update.sh must exist as a regular file");
  assert.ok(scannedFiles.length > 0, "the runtime scan surface must not be empty");
  assert.deepEqual(referencingFiles, [], "no runtime surface may reference the manual-only updater");
});
