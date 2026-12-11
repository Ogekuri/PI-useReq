import test from "node:test";
import assert from "node:assert/strict";
import {
  parsePromptFrontMatter,
  readPromptBodyHeading,
  readPromptFrontMatterScalar,
  resolvePromptDescription,
  stripPromptFrontMatter,
} from "../src/core/prompt-front-matter.js";
import { listBundledPromptNames, readBundledPrompt } from "../src/core/resources.js";

/**
 * @brief Builds the synthetic front-matter prompt fixture shared by the pure parser tests.
 * @details Joins one leading `---` block containing double-quoted, single-quoted, comment-terminated, duplicate, nested-mapping, and block-scalar lines with a two-line body headed by one level-one heading. Runtime is O(1). No external state is mutated.
 * @return {string} Synthetic prompt markdown with LF line terminators.
 */
function buildFrontMatterFixture(): string {
  return [
    "---",
    "description: \"Analyze a request against \\\"requirements\\\" and evidence.\"",
    "argument-hint: 'Describe the question'",
    "version: 0.13.0 # inline comment",
    "compatibility:",
    "  cli-usereq: \"%%PIUSEREQVERSION%%\"",
    "usage: >",
    "  Folded usage line.",
    "duplicate: first",
    "duplicate: second",
    "---",
    "",
    "# Produce an analysis report",
    "",
    "Body text.",
  ].join("\n");
}

/**
 * @brief Builds the exact scalar map expected from the synthetic fixture.
 * @details Returns a fresh object literal for deep-equality comparison so assertion failures report every differing key. Runtime is O(1). No external state is mutated.
 * @return {Record<string, string>} Expected top-level scalar map.
 */
function buildExpectedScalars(): Record<string, string> {
  return {
    description: "Analyze a request against \"requirements\" and evidence.",
    "argument-hint": "Describe the question",
    version: "0.13.0",
    duplicate: "first",
  };
}

test("parsePromptFrontMatter extracts top-level scalars, strips surrounding quotes, and ignores nested mappings and block scalars", () => {
  const fixture = buildFrontMatterFixture();

  const parsed = parsePromptFrontMatter(fixture);

  assert.equal(parsed.present, true);
  assert.equal(parsed.raw, fixture.split("\n").slice(1, 10).join("\n"));
  assert.deepEqual({ ...parsed.scalars }, buildExpectedScalars());
  assert.equal(readPromptFrontMatterScalar(fixture, "description"), buildExpectedScalars().description);
  assert.equal(readPromptFrontMatterScalar(fixture, "missing"), "");
  const stripped = stripPromptFrontMatter(fixture);
  assert.equal(stripped, "\n# Produce an analysis report\n\nBody text.");
  assert.equal(stripped.startsWith("---"), false);
});

test("parsePromptFrontMatter handles CRLF delimiters and reports absent blocks without mutation", () => {
  const lfFixture = buildFrontMatterFixture();
  const crlfFixture = lfFixture.replace(/\n/g, "\r\n");

  const crlfParsed = parsePromptFrontMatter(crlfFixture);
  const absentParsed = parsePromptFrontMatter("# Heading only\n");
  const unterminatedParsed = parsePromptFrontMatter("---\ndescription: \"Dangling\"\n");
  const eofParsed = parsePromptFrontMatter("---\ndescription: \"At EOF\"\n---");

  assert.equal(crlfParsed.present, true);
  assert.deepEqual({ ...crlfParsed.scalars }, { ...parsePromptFrontMatter(lfFixture).scalars });
  assert.equal(stripPromptFrontMatter(crlfFixture).replace(/\r\n/g, "\n"), stripPromptFrontMatter(lfFixture));
  assert.deepEqual(absentParsed, { present: false, raw: "", scalars: {} });
  assert.equal(stripPromptFrontMatter("# Heading only\n"), "# Heading only\n");
  assert.deepEqual(unterminatedParsed, { present: false, raw: "", scalars: {} });
  assert.deepEqual(parsePromptFrontMatter("\n---\ndescription: \"Indented opener\"\n---\n"), {
    present: false,
    raw: "",
    scalars: {},
  });
  assert.equal(eofParsed.present, true);
  assert.equal(eofParsed.scalars.description, "At EOF");
});

test("readPromptBodyHeading ignores front-matter comment lines and returns the first body heading", () => {
  const commentedFixture = [
    "---",
    "# YAML comment that looks like a heading",
    "description: \"Described\"",
    "---",
    "# Body heading with trailing spaces   ",
    "## Deeper heading",
  ].join("\n");

  const heading = readPromptBodyHeading(commentedFixture);
  const plainHeading = readPromptBodyHeading("# Only heading\n\n## Deeper\n");
  const missingHeading = readPromptBodyHeading("---\ndescription: \"Described\"\n---\nNo heading here.\n");

  assert.equal(heading, "Body heading with trailing spaces");
  assert.equal(plainHeading, "Only heading");
  assert.equal(missingHeading, "");
});

test("resolvePromptDescription applies the front-matter, heading, and generated-label fallback chain", () => {
  const frontMatterDescription = resolvePromptDescription(
    "---\ndescription: \"Front description\"\n---\n# Heading description\n",
    "analyze",
  );
  const singleQuotedDescription = resolvePromptDescription(
    "---\ndescription: 'Single quoted'\n---\n# Heading description\n",
    "analyze",
  );
  const emptyDescription = resolvePromptDescription(
    "---\ndescription: \"\"\n---\n# Heading description\n",
    "analyze",
  );
  const headingOnly = resolvePromptDescription("# Heading description\n", "analyze");
  const generatedLabel = resolvePromptDescription("---\nversion: \"1.0.0\"\n---\nNo heading.\n", "analyze");

  assert.equal(frontMatterDescription, "Front description");
  assert.equal(singleQuotedDescription, "Single quoted");
  assert.equal(emptyDescription, "Heading description");
  assert.equal(headingOnly, "Heading description");
  assert.equal(generatedLabel, "Run pi-usereq prompt analyze");
});

test("bundled prompt description resolution prefers the front-matter description scalar over the body heading", () => {
  const bundledPromptNames = listBundledPromptNames();

  for (const promptName of bundledPromptNames) {
    const promptText = readBundledPrompt(promptName);
    const frontMatterDescription = promptText.match(/^description:[ \t]+"(.*)"[ \t]*\r?$/m)?.[1] ?? "";
    assert.notEqual(frontMatterDescription, "", `bundled prompt ${promptName} lacks a double-quoted description scalar`);
    assert.equal(resolvePromptDescription(promptText, promptName), frontMatterDescription);
  }

  const analyzeText = readBundledPrompt("analyze");
  assert.notEqual(resolvePromptDescription(analyzeText, "analyze"), readPromptBodyHeading(analyzeText));
});
