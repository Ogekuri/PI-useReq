/**
 * @file
 * @brief Verifies brace-language block-end detection against literal contents and trailing newlines.
 * @details Creates deterministic temporary TypeScript fixtures whose regex literals, string literals, multi-line template literals, and block comments carry unbalanced brace characters, analyzes both the terminated and the unterminated fixture spelling through `SourceAnalyzer`, and asserts that every function element closes at its true closing-brace line, that no element end line exceeds the physical line count, and that results are identical with and without the trailing file terminator. Runtime is dominated by temporary fixture writes plus analyzer reads. Side effects are limited to temporary directory creation and cleanup.
 * @satisfies DES-003, REQ-013, REQ-092, TST-250
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SourceAnalyzer } from "../src/core/source-analyzer.js";

/**
 * @brief Defines the line-position-stable block-end detection fixture lines.
 * @details Line 1 opens `alpha`, lines 2-4 carry an unbalanced brace inside a regex literal, a string literal, and a block comment, line 6 closes `alpha`, line 8 opens `beta`, lines 9-10 carry a multi-line template literal containing unbalanced braces, and line 12 closes `beta` as the final physical line. Access complexity is O(1).
 */
const BRACE_BLOCK_END_FIXTURE_LINES = [
  "export function alpha(input: string): string {",
  "  const pattern = /\\s*\\{$/;",
  "  const message = \"unbalanced brace { in string\";",
  "  /* unbalanced brace { in block comment */",
  "  return input.replace(pattern, message);",
  "}",
  "",
  "export function beta(): number {",
  "  const template = `open brace { in template",
  "  still open {`;",
  "  return 1;",
  "}",
];

/**
 * @brief Defines the physical fixture line count shared by both fixture spellings.
 * @details Equals `BRACE_BLOCK_END_FIXTURE_LINES.length`; the terminated spelling appends one terminator byte without adding a physical line, so every end-line assertion binds to this fixed bound. Access complexity is O(1).
 */
const BRACE_BLOCK_END_FIXTURE_LINE_COUNT = BRACE_BLOCK_END_FIXTURE_LINES.length;

/**
 * @brief Writes one block-end detection fixture spelling and registers cleanup.
 * @details Allocates a unique directory under the system temp root, joins the fixed fixture lines with `\n`, appends the trailing terminator only for the terminated spelling, and registers recursive cleanup on the test context. Runtime is O(n) in content size. Side effects include temporary directory creation.
 * @param[in] t {import("node:test").TestContext} Active test context receiving the cleanup hook.
 * @param[in] trailingNewline {boolean} `true` writes the terminated spelling; `false` writes the unterminated spelling.
 * @return {string} Absolute fixture file path.
 */
function createBraceBlockEndFixture(t: import("node:test").TestContext, trailingNewline: boolean): string {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "usereq-block-end-"));
  t.after(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });
  const fixturePath = path.join(tempDir, "sample_block_end.ts");
  const content = BRACE_BLOCK_END_FIXTURE_LINES.join("\n") + (trailingNewline ? "\n" : "");
  fs.writeFileSync(fixturePath, content, "utf8");
  return fixturePath;
}

/**
 * @brief Analyzes one fixture spelling into the `alpha` and `beta` function elements.
 * @details Runs `SourceAnalyzer.analyze` over the fixture path with the canonical `typescript` language key and resolves the two function elements by their captured names. Runtime is dominated by analyzer execution. Side effects are limited to fixture reads.
 * @param[in] fixturePath {string} Absolute fixture file path produced by `createBraceBlockEndFixture`.
 * @return {{ alpha: { lineStart: number; lineEnd: number }; beta: { lineStart: number; lineEnd: number } }} Line ranges of the two fixture functions.
 */
function analyzeBraceBlockEndFixture(fixturePath: string): { alpha: { lineStart: number; lineEnd: number }; beta: { lineStart: number; lineEnd: number } } {
  const analyzer = new SourceAnalyzer();
  const elements = analyzer.analyze(fixturePath, "typescript");
  const alpha = elements.find((element) => element.name === "alpha");
  const beta = elements.find((element) => element.name === "beta");
  assert.ok(alpha, "alpha function element must be extracted");
  assert.ok(beta, "beta function element must be extracted");
  return {
    alpha: { lineStart: alpha.lineStart, lineEnd: alpha.lineEnd },
    beta: { lineStart: beta.lineStart, lineEnd: beta.lineEnd },
  };
}

/**
 * @brief Verifies brace-language functions close at their true brace regardless of literal contents and trailing newlines.
 * @details Asserts `alpha` spans lines 1-6 and `beta` spans lines 8-12 under both fixture spellings, and asserts no reported element end line exceeds the 12 physical fixture lines, so the unterminated and terminated spellings produce identical ranges. Runtime is dominated by two analyzer executions. Side effects are limited to temporary fixture cleanup.
 * @satisfies DES-003, REQ-013, REQ-092, TST-250
 */
test("block-end detection closes brace functions at the true brace despite literals and trailing newlines", (t) => {
  const terminatedRanges = analyzeBraceBlockEndFixture(createBraceBlockEndFixture(t, true));
  const unterminatedRanges = analyzeBraceBlockEndFixture(createBraceBlockEndFixture(t, false));

  assert.deepEqual(terminatedRanges, {
    alpha: { lineStart: 1, lineEnd: 6 },
    beta: { lineStart: 8, lineEnd: 12 },
  });
  assert.deepEqual(unterminatedRanges, terminatedRanges);
  for (const ranges of [terminatedRanges, unterminatedRanges]) {
    assert.ok(ranges.alpha.lineEnd <= BRACE_BLOCK_END_FIXTURE_LINE_COUNT, `alpha lineEnd ${ranges.alpha.lineEnd} must not exceed ${BRACE_BLOCK_END_FIXTURE_LINE_COUNT}`);
    assert.ok(ranges.beta.lineEnd <= BRACE_BLOCK_END_FIXTURE_LINE_COUNT, `beta lineEnd ${ranges.beta.lineEnd} must not exceed ${BRACE_BLOCK_END_FIXTURE_LINE_COUNT}`);
  }
});
