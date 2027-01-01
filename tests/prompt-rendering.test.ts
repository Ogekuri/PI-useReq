import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildPromptReplacementPaths, getDefaultConfig } from "../src/core/config.js";
import { buildRuntimePathContext, buildRuntimePathFacts } from "../src/core/path-context.js";
import { applyReplacements, normalizeInlinePromptPlaceholders, renderPrompt } from "../src/core/prompts.js";
import { ensureBundledResourcesAccessible, listBundledPromptNames, readBundledInstruction, readBundledPrompt } from "../src/core/resources.js";

/**
 * @brief Escapes regular-expression metacharacters for literal-path assertions.
 * @details Replaces every regex-significant character with an escaped fragment so tests can assert exact rendered path strings without interpreting path punctuation as pattern syntax. Runtime is O(n) in input length. No external state is mutated.
 * @param[in] value {string} Literal string to escape.
 * @return {string} Regex-safe literal fragment.
 */
function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("installed bundled resources remain readable from the installation path", () => {
  const resourceRoot = ensureBundledResourcesAccessible();
  assert.ok(fs.existsSync(path.join(resourceRoot, "prompts", "analyze.md")));
  assert.ok(fs.existsSync(path.join(resourceRoot, "instructions", "git_commit.md")));
  assert.ok(fs.existsSync(path.join(resourceRoot, "instructions", "git_read-only.md")));
  assert.ok(fs.existsSync(path.join(resourceRoot, "templates", "Requirements_Template.md")));
  assert.ok(fs.existsSync(path.join(resourceRoot, "guidelines", "Google_Python_Style_Guide.md")));
  assert.ok(fs.existsSync(path.join(resourceRoot, "guidelines", "Google_Rust_Style_Guide.md")));
  assert.ok(fs.existsSync(path.join(resourceRoot, "guidelines", "lowRISC_Verilog_Coding_Style_Guide.md")));
  assert.ok(fs.existsSync(path.join(resourceRoot, "guidelines", "lowRISC_SystemVerilog_DV_Coding_Style_Guide.md")));
  assert.ok(fs.existsSync(path.join(resourceRoot, "guidelines", "VHDL_Style_Guide.md")));
});

test("prompt guideline replacement filters guidelines to active source languages and falls back when empty", () => {
  ensureBundledResourcesAccessible();
  const projectBase = process.cwd();
  const config = getDefaultConfig(projectBase);
  const replacements = buildPromptReplacementPaths(projectBase, projectBase, config);
  const guidelinesFiles = replacements["%%GUIDELINES_FILES%%"] ?? "";
  // Active TS repo includes RFC2119 + TypeScript guideline and omits unused Rust and lowRISC guidelines (REQ-967).
  assert.match(guidelinesFiles, /RFC2119\.md/);
  assert.match(guidelinesFiles, /Google_TypeScript_Style_Guide\.md/);
  assert.doesNotMatch(guidelinesFiles, /Google_Rust_Style_Guide\.md/);
  assert.doesNotMatch(guidelinesFiles, /lowRISC_Verilog_Coding_Style_Guide\.md/);
  assert.doesNotMatch(guidelinesFiles, /lowRISC_SystemVerilog_DV_Coding_Style_Guide\.md/);
  assert.doesNotMatch(guidelinesFiles, /VHDL_Style_Guide\.md/);

  // Empty repo falls back to enabled language guidelines including Rust, lowRISC, and VHDL guides (TST-308 / TST-325).
  const emptyRepo = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-empty-guidelines-"));
  const verilogRepo = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-verilog-guidelines-"));
  const svRepo = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-sv-guidelines-"));
  const vhdlRepo = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-vhdl-guidelines-"));
  try {
    const emptyConfig = getDefaultConfig(emptyRepo);
    const emptyReplacements = buildPromptReplacementPaths(emptyRepo, emptyRepo, emptyConfig);
    assert.match(emptyReplacements["%%GUIDELINES_FILES%%"] ?? "", /Google_Rust_Style_Guide\.md/);
    assert.match(emptyReplacements["%%GUIDELINES_FILES%%"] ?? "", /lowRISC_Verilog_Coding_Style_Guide\.md/);
    assert.match(emptyReplacements["%%GUIDELINES_FILES%%"] ?? "", /lowRISC_SystemVerilog_DV_Coding_Style_Guide\.md/);
    assert.match(emptyReplacements["%%GUIDELINES_FILES%%"] ?? "", /VHDL_Style_Guide\.md/);

    fs.mkdirSync(path.join(verilogRepo, "src"), { recursive: true });
    fs.writeFileSync(path.join(verilogRepo, "src", "top.vh"), "`define WIDTH 8\n", "utf8");
    const verilogGuidelines = buildPromptReplacementPaths(verilogRepo, verilogRepo, getDefaultConfig(verilogRepo))["%%GUIDELINES_FILES%%"] ?? "";
    assert.match(verilogGuidelines, /lowRISC_Verilog_Coding_Style_Guide\.md/);
    assert.doesNotMatch(verilogGuidelines, /lowRISC_SystemVerilog_DV_Coding_Style_Guide\.md/);
    assert.doesNotMatch(verilogGuidelines, /VHDL_Style_Guide\.md/);

    fs.mkdirSync(path.join(svRepo, "src"), { recursive: true });
    fs.writeFileSync(path.join(svRepo, "src", "pkg.svh"), "parameter int Width = 8;\n", "utf8");
    const svGuidelines = buildPromptReplacementPaths(svRepo, svRepo, getDefaultConfig(svRepo))["%%GUIDELINES_FILES%%"] ?? "";
    assert.match(svGuidelines, /lowRISC_Verilog_Coding_Style_Guide\.md/);
    assert.match(svGuidelines, /lowRISC_SystemVerilog_DV_Coding_Style_Guide\.md/);
    assert.doesNotMatch(svGuidelines, /VHDL_Style_Guide\.md/);

    fs.mkdirSync(path.join(vhdlRepo, "src"), { recursive: true });
    fs.writeFileSync(path.join(vhdlRepo, "src", "top.vhd"), "entity top is end entity;\n", "utf8");
    const vhdlGuidelines = buildPromptReplacementPaths(vhdlRepo, vhdlRepo, getDefaultConfig(vhdlRepo))["%%GUIDELINES_FILES%%"] ?? "";
    assert.match(vhdlGuidelines, /VHDL_Style_Guide\.md/);
    assert.doesNotMatch(vhdlGuidelines, /lowRISC_Verilog_Coding_Style_Guide\.md/);
  } finally {
    fs.rmSync(emptyRepo, { recursive: true, force: true });
    fs.rmSync(verilogRepo, { recursive: true, force: true });
    fs.rmSync(svRepo, { recursive: true, force: true });
    fs.rmSync(vhdlRepo, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-002
 */
test("removed directory placeholders are absent from replacement paths, left unexpanded, and not unwrapped", () => {
  ensureBundledResourcesAccessible();
  const projectBase = process.cwd();
  const config = getDefaultConfig(projectBase);
  const replacements = buildPromptReplacementPaths(projectBase, projectBase, config);

  for (const removedToken of ["%%DOC_PATH%%", "%%TEST_PATH%%", "%%SRC_PATHS%%", "%%SRC_PATH%%"] as const) {
    assert.equal(Object.hasOwn(replacements, removedToken), false, `${removedToken} must not be emitted by buildPromptReplacementPaths`);
  }
  for (const activeToken of [
    "%%GUIDELINES_FILES%%",
    "%%GUIDELINES_PATH%%",
    "%%TEMPLATE_PATH%%",
    "%%PROJECT_BASE%%",
    "%%CONTEXT_PATH%%",
    "%%INSTALLATION_PATH%%",
    "%%CONFIG_PATH%%",
  ] as const) {
    assert.equal(Object.hasOwn(replacements, activeToken), true, `${activeToken} must remain in buildPromptReplacementPaths`);
  }

  const probe = "Removed: %%DOC_PATH%% %%TEST_PATH%% %%SRC_PATHS%% %%SRC_PATH%% | Active: %%TEMPLATE_PATH%%";
  const expanded = applyReplacements(probe, replacements);
  assert.ok(expanded.includes("%%DOC_PATH%%"), "%%DOC_PATH%% must remain unexpanded");
  assert.ok(expanded.includes("%%TEST_PATH%%"), "%%TEST_PATH%% must remain unexpanded");
  assert.ok(expanded.includes("%%SRC_PATHS%%"), "%%SRC_PATHS%% must remain unexpanded");
  assert.ok(expanded.includes("%%SRC_PATH%%"), "%%SRC_PATH%% must remain unexpanded");
  assert.ok(!expanded.includes("%%TEMPLATE_PATH%%"), "active %%TEMPLATE_PATH%% must still expand");

  const inlineTemplate = "Guides: `%%GUIDELINES_FILES%%`, Src: `%%SRC_PATHS%%`, Tests: `%%TEST_PATH%%`, Docs: `%%DOC_PATH%%`, Single: `%%SRC_PATH%%`.";
  const normalized = normalizeInlinePromptPlaceholders(inlineTemplate, {
    ...replacements,
    "%%SRC_PATHS%%": "`src/`",
    "%%TEST_PATH%%": "`tests/`",
    "%%DOC_PATH%%": "`usereq/docs`",
    "%%SRC_PATH%%": "`src/`",
  });
  assert.ok(normalized.includes("Guides: %%GUIDELINES_FILES%%,"), "active backticked %%GUIDELINES_FILES%% must be unwrapped");
  assert.ok(normalized.includes("Src: `%%SRC_PATHS%%`,"), "removed `%%SRC_PATHS%%` must retain enclosing backticks");
  assert.ok(normalized.includes("Tests: `%%TEST_PATH%%`,"), "removed `%%TEST_PATH%%` must retain enclosing backticks");
  assert.ok(normalized.includes("Docs: `%%DOC_PATH%%`,"), "removed `%%DOC_PATH%%` must retain enclosing backticks");
  assert.ok(normalized.includes("Single: `%%SRC_PATH%%`."), "removed `%%SRC_PATH%%` must retain enclosing backticks");
});

test("prompt rendering replaces dynamic placeholders, expands commit instructions, and adapts req tool references", () => {
  ensureBundledResourcesAccessible();
  const projectBase = process.cwd();
  const config = getDefaultConfig(projectBase);
  config["context-files-requirements"] = false;
  config["context-files-references"] = false;
  config["context-files-workflow"] = false;
  const runtimePathFacts = buildRuntimePathFacts(
    buildRuntimePathContext(projectBase, projectBase, config),
  );
  const rendered = renderPrompt("write", "Build a CLI parser", projectBase, config);
  assert.match(rendered, /Build a CLI parser/);
  assert.match(rendered, /usereq\/docs/);
  assert.match(rendered, new RegExp(escapeRegExp(runtimePathFacts.template_path)));
  assert.match(rendered, /`src\/`/);
  const commitInstruction = readBundledInstruction("git_commit");
  const promptTokenLine = firstLineContaining(commitInstruction, "%%PROMPT%%");
  assert.notEqual(promptTokenLine, "", "bundled git_commit instruction lacks a %%PROMPT%% token");
  assert.match(rendered, new RegExp(escapeRegExp(promptTokenLine.split("%%PROMPT%%").join("write"))));
  assert.doesNotMatch(rendered, /%%ARGS%%|%%DOC_PATH%%|%%GUIDELINES_FILES%%|%%TEMPLATE_PATH%%|%%SRC_PATHS%%|%%TEST_PATH%%|%%CONTEXT_PATH%%|%%INSTALLATION_PATH%%|%%CONFIG_PATH%%|%%PROMPT%%|%%COMMIT%%|%%PIUSEREQVERSION%%/);
});

/**
 * @brief Reads one repository marker file as a trimmed string.
 * @details Returns the trimmed UTF-8 content of the supplied repository-relative marker path, or the empty string when the file is absent, so negative assertions never fail on optional reference trees. Runtime is O(n) in file size. Side effects are limited to one filesystem read.
 * @param[in] projectBase {string} Absolute repository root.
 * @param[in] relativePath {string} Repository-relative marker file path.
 * @return {string} Trimmed marker content or the empty string.
 */
function readOptionalMarker(projectBase: string, relativePath: string): string {
  const filePath = path.join(projectBase, relativePath);
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8").trim() : "";
}

/**
 * @brief Extracts the first non-empty line of one bundled instruction as its distinctive marker.
 * @details Derives the comparison literal from the bundled resource itself so instruction rewording never invalidates selection assertions per TST-315. Runtime is O(n) in instruction length. No external state is mutated.
 * @param[in] instructionText {string} Raw bundled instruction content.
 * @return {string} Trimmed first non-empty line, or the empty string when the instruction is blank.
 */
function firstNonEmptyLine(instructionText: string): string {
  return (instructionText.split("\n").find((line) => line.trim() !== "") ?? "").trim();
}

/**
 * @brief Extracts the first non-empty line of one text payload carrying the requested literal.
 * @details Derives the expected substitution line from the bundled resource itself so the `%%PROMPT%%` expansion assertion stays independent from brittle instruction prose per TST-315. Runtime is O(n) in text length. No external state is mutated.
 * @param[in] text {string} Raw payload scanned line by line.
 * @param[in] needle {string} Literal the selected line must contain.
 * @return {string} Trimmed first matching non-empty line, or the empty string when no line matches.
 */
function firstLineContaining(text: string, needle: string): string {
  return (text.split("\n").find((line) => line.includes(needle) && line.trim() !== "") ?? "").trim();
}

/**
 * @brief Verifies rendered prompts preserve YAML front matter matching package.json dynamically with zero unresolved version tokens.
 * @satisfies TST-309, REQ-947
 */
test("prompt rendering preserves the YAML front matter matching the running installation version", () => {
  ensureBundledResourcesAccessible();
  const projectBase = process.cwd();
  const packageJson = JSON.parse(fs.readFileSync(path.join(projectBase, "package.json"), "utf8")) as { version?: unknown };
  assert.equal(typeof packageJson.version, "string");
  const packageVersion = packageJson.version as string;
  const piHostVersion = readOptionalMarker(projectBase, "docs/pi.dev/pi-cli-version.txt");
  const config = getDefaultConfig(projectBase);
  config["context-files-requirements"] = false;
  config["context-files-references"] = false;
  config["context-files-workflow"] = false;

  for (const promptName of listBundledPromptNames()) {
    const rawTemplate = readBundledPrompt(promptName);
    const rawHeader = rawTemplate.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0] ?? "";
    assert.notEqual(rawHeader, "", `bundled prompt ${promptName} lacks a YAML front-matter block`);
    assert.equal(rawHeader.includes("%%PIUSEREQVERSION%%"), false, `bundled prompt ${promptName} must not contain removed version token`);
    assert.ok(rawHeader.includes(packageVersion), `bundled prompt ${promptName} front matter must carry the running installation version`);

    const rendered = renderPrompt(promptName, "Sample request", projectBase, config);
    const renderedHeader = rendered.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0] ?? "";

    assert.ok(rendered.startsWith(rawHeader), `rendered ${promptName} does not preserve its front matter`);
    assert.notEqual(renderedHeader, "", `rendered ${promptName} lost its YAML front-matter block`);
    assert.ok(renderedHeader.includes(packageVersion), `rendered ${promptName} does not carry the running installation version`);
    assert.doesNotMatch(rendered, /%%PIUSEREQVERSION%%/);
    if (piHostVersion !== "" && piHostVersion !== packageVersion) {
      assert.equal(renderedHeader.includes(piHostVersion), false);
    }
  }
});

test("prompt rendering injects the bundled read-only git instruction when auto git commit is disabled", () => {
  ensureBundledResourcesAccessible();
  const projectBase = process.cwd();
  const config = getDefaultConfig(projectBase);
  config.AUTO_GIT_COMMIT = "disable";
  config["context-files-requirements"] = false;
  config["context-files-references"] = false;
  config["context-files-workflow"] = false;
  const rendered = renderPrompt("write", "Build a CLI parser", projectBase, config);
  const readOnlyMarker = firstNonEmptyLine(readBundledInstruction("git_read-only"));
  const commitMarker = firstNonEmptyLine(readBundledInstruction("git_commit"));
  assert.notEqual(readOnlyMarker, "", "bundled git_read-only instruction is empty");
  assert.notEqual(commitMarker, "", "bundled git_commit instruction is empty");
  assert.notEqual(readOnlyMarker, commitMarker, "bundled git instructions share the same first line");
  assert.match(rendered, new RegExp(escapeRegExp(readOnlyMarker)));
  assert.doesNotMatch(rendered, new RegExp(escapeRegExp(commitMarker)));
  assert.doesNotMatch(rendered, /%%COMMIT%%/);
});

test("pi.dev-aware prompts inject read-only governance and interface-contract mandates when the coding-agent-docs tree exists", () => {
  ensureBundledResourcesAccessible();
  const projectBase = process.cwd();
  const config = getDefaultConfig(projectBase);
  const rendered = renderPrompt("new", "Add pi integration guidance", projectBase, config);
  assert.match(rendered, /Treat every path under `docs\/pi\.dev\/` as read-only/);
  assert.match(rendered, /do NOT modify any documentation file under `docs\/pi\.dev\/`\./);
  assert.match(rendered, /Treat every path under `pi\.dev-src\/` as read-only/);
  assert.match(rendered, /do NOT modify `pi\.dev-src\/(?:pi|pi-mono)` or any other pi client source\./);
  assert.match(rendered, /review `docs\/pi\.dev\/coding-agent-docs\/` before analysis, implementation, verification, or bug fixing\./);
  assert.match(rendered, /`docs\/pi\.dev\/coding-agent-docs\/` as the authoritative read-only interface contract/);
  assert.match(rendered, /new or modified pi\.dev CLI integrations MUST comply with the APIs they describe\./);
});

test("pi.dev-aware prompts treat the optional manifest as part of the read-only interface contract when present", () => {
  ensureBundledResourcesAccessible();
  const projectBase = process.cwd();
  const config = getDefaultConfig(projectBase);
  const rendered = renderPrompt("new", "Add pi integration guidance", projectBase, config);
  assert.match(rendered, /If `docs\/pi\.dev\/agent-document-manifest\.json` exists under `docs\/pi\.dev\/`, treat every document path it references as part of the read-only interface contract\./);
});

test("pi.dev-aware prompts require pi client source validation for ambiguous or bug-fix interface work", () => {
  ensureBundledResourcesAccessible();
  const projectBase = process.cwd();
  const config = getDefaultConfig(projectBase);
  const rendered = renderPrompt("new", "Add pi integration guidance", projectBase, config);
  assert.match(rendered, /If `docs\/pi\.dev\/coding-agent-docs\/` guidance is ambiguous for extension-to-pi-client interface behavior, validate the produced source code by analyzing `pi\.dev-src\/(?:pi|pi-mono)`\./);
  assert.match(rendered, /For bug fixes or problem resolution influenced by extension-to-pi-client interface implementations, validate the produced source code by analyzing `pi\.dev-src\/(?:pi|pi-mono)`\./);
});

test("prompt rendering injects context files only for the new agentic flow and omits REFERENCES/WORKFLOW for write", () => {
  ensureBundledResourcesAccessible();
  const projectBase = process.cwd();
  const config = getDefaultConfig(projectBase);
  const renderedWriteNew = renderPrompt("write", "Build a CLI parser", projectBase, config, undefined, "new");
  assert.match(renderedWriteNew, /### REQUIREMENTS\.md/);
  assert.doesNotMatch(renderedWriteNew, /### REFERENCES\.md/);
  assert.doesNotMatch(renderedWriteNew, /### WORKFLOW\.md/);
  assert.match(renderedWriteNew, /<file name="usereq\/docs\/REQUIREMENTS\.md">/);
  assert.match(renderedWriteNew, /<\/file>/);

  const renderedAnalyzeNew = renderPrompt("analyze", "Inspect architecture", projectBase, config, undefined, "new");
  assert.match(renderedAnalyzeNew, /### REQUIREMENTS\.md/);
  assert.match(renderedAnalyzeNew, /### REFERENCES\.md/);
  assert.match(renderedAnalyzeNew, /### WORKFLOW\.md/);

  const renderedContinue = renderPrompt("write", "Build a CLI parser", projectBase, config, undefined, "continue");
  assert.doesNotMatch(renderedContinue, /### REQUIREMENTS\.md/);
  assert.doesNotMatch(renderedContinue, /### REFERENCES\.md/);
  assert.doesNotMatch(renderedContinue, /### WORKFLOW\.md/);
  assert.doesNotMatch(renderedContinue, /%%CONTEXT_FILES%%/);
});

test("pi.dev-aware prompts stay unchanged when the coding-agent-docs tree is absent", () => {
  ensureBundledResourcesAccessible();
  const projectBase = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-prompts-"));
  try {
    const config = getDefaultConfig(projectBase);
    const rendered = renderPrompt("new", "Add pi integration guidance", projectBase, config);
    assert.doesNotMatch(rendered, /docs\/pi\.dev\/coding-agent-docs/);
    assert.doesNotMatch(rendered, /authoritative read-only interface contract/);
    assert.doesNotMatch(rendered, /Treat every path under `docs\/` as read-only/);
    assert.doesNotMatch(rendered, /pi\.dev-src\/pi-mono/);
    assert.doesNotMatch(rendered, /agent-document-manifest\.json/);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});
