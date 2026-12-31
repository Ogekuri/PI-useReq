/**
 * @file
 * @brief Verifies the bundled-resource directory layout under `src/resources`.
 * @details Static Level 0 suite over the repository tree: asserts that `src/resources/prompts`, `src/resources/instructions`, and `src/resources/templates` exist as non-empty directory trees at their documented location and that no duplicate `src/prompts`, `src/instructions`, or `src/templates` directory exists. Runtime is O(n) in descendant count. Side effects are limited to filesystem reads.
 * @satisfies TST-314, CTN-011
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUNDLED_RESOURCE_TREES: readonly string[] = [
  path.join("src", "resources", "prompts"),
  path.join("src", "resources", "instructions"),
  path.join("src", "resources", "templates"),
];
const UNDOCUMENTED_RESOURCE_TREES: readonly string[] = [
  path.join("src", "prompts"),
  path.join("src", "instructions"),
  path.join("src", "templates"),
];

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
 * @brief Verifies the bundled-resource trees exist only at their documented `src/resources` location.
 * @details Asserts that each of `src/resources/prompts`, `src/resources/instructions`, and `src/resources/templates` holds at least one regular file and that no undocumented `src/prompts`, `src/instructions`, or `src/templates` directory exists, so bundled resource resolution addresses one unambiguous location. Runtime is O(n) in descendant count. Side effects are limited to filesystem reads.
 * @return {void} No return value.
 * @satisfies TST-314, CTN-011
 */
test("bundled resource trees exist only under src/resources", () => {
  // Act
  const fileCounts = BUNDLED_RESOURCE_TREES.map((tree) => ({ tree, files: countRegularFiles(tree) }));
  const undocumentedTrees = UNDOCUMENTED_RESOURCE_TREES.filter((tree) => fs.existsSync(path.join(ROOT, tree)));

  // Assert
  for (const { tree, files } of fileCounts) {
    assert.ok(files > 0, `expected at least one file inside ${tree}`);
  }
  assert.deepEqual(undocumentedTrees, [], "bundled resource trees must not exist outside src/resources");
});
