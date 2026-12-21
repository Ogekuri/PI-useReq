/**
 * @file
 * @brief Verifies P0/P1 SRS workflow tools, deterministic `/req-renumber`, parser/compressor fixes, and final-output resilience.
 * @details Covers TST-317 through TST-328 against the updated requirements in `usereq/docs/REQUIREMENTS.md`.
 * @satisfies TST-317, TST-318, TST-319, TST-320, TST-321, TST-322, TST-323, TST-324, TST-325, TST-326, TST-327, TST-328
 */

import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseAgentFinalOutput } from "../src/core/agent-final-output.js";
import { compressSource } from "../src/core/compress.js";
import { buildPromptReplacementPaths, getDefaultConfig } from "../src/core/config.js";
import { enforceContextOccupancyLimit } from "../src/core/context-file-size.js";
import { extractSatisfiedRequirementIds, parseDoxygenComment, structureDoxygenFields } from "../src/core/doxygen-parser.js";
import { formatNextWorkflowContinueCommandTable, NEXT_WORKFLOW_COMMAND_NAMES } from "../src/core/next-workflow.js";
import {
  runPiNotifyEffectsForOutcome,
  setPiNotifyHttpsRequestForTests,
  setPiNotifySpawnForTests,
} from "../src/core/pi-notify.js";
import { PI_USEREQ_CUSTOM_TOOL_NAMES } from "../src/core/pi-usereq-tools.js";
import { PROMPT_COMMAND_FILE_REQUEST_NAMES } from "../src/core/prompt-command-args.js";
import { PROMPT_COMMAND_NAMES } from "../src/core/prompt-command-catalog.js";
import { preparePromptCommandExecution, resolvePromptCommandMergeGate } from "../src/core/prompt-command-runtime.js";
import { renderPrompt } from "../src/core/prompts.js";
import {
  executeReqRenumberCommandExecution,
  prepareReqRenumberCommandExecution,
  renumberSrsContent,
  rewriteSatisfiesTagsInBuffer,
} from "../src/core/req-renumber-command.js";
import { runResultJsonValidator } from "../src/core/result-json-validator.js";
import { invalidateRuntimeGitBranchCache, resolveRuntimeGitBranchName } from "../src/core/runtime-project-paths.js";
import { SourceAnalyzer } from "../src/core/source-analyzer.js";
import { NO_SOURCE_STATIC_CHECK_RESULT, NO_SOURCE_WORKFLOW_PLACEHOLDER } from "../src/core/source-presence.js";
import { runProjectTests, runSrsLint, runSrsLookup, runSrsTrace } from "../src/core/srs-tools.js";
import { collectSourceFiles, runReferences, SUPPORTED_EXTENSIONS } from "../src/core/tool-runner.js";
import piUsereqExtension from "../src/index.js";

let originalHome: string | undefined;
let isolatedTestHome: string | undefined;
let capturedHttpsRequests = 0;

before(() => {
  originalHome = process.env.HOME;
  isolatedTestHome = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-srs-tools-home-"));
  process.env.HOME = isolatedTestHome;
  capturedHttpsRequests = 0;
  setPiNotifyHttpsRequestForTests((() => {
    capturedHttpsRequests += 1;
    return {
      on() {
        return this;
      },
      write() {},
      end() {},
    } as never;
  }) as never);
  setPiNotifySpawnForTests((() => ({ once() {}, unref() {} }) as never) as never);
});

after(() => {
  setPiNotifyHttpsRequestForTests(undefined);
  setPiNotifySpawnForTests(undefined);
  if (originalHome === undefined) {
    delete process.env.HOME;
  } else {
    process.env.HOME = originalHome;
  }
  if (isolatedTestHome !== undefined) {
    fs.rmSync(isolatedTestHome, { recursive: true, force: true });
    isolatedTestHome = undefined;
  }
});

function createTempGitRepo(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: dir }).status, 0);
  assert.equal(spawnSync("git", ["config", "user.name", "Test User"], { cwd: dir }).status, 0);
  assert.equal(spawnSync("git", ["config", "user.email", "test@example.com"], { cwd: dir }).status, 0);
  return dir;
}

function commitAll(dir: string, message: string): void {
  assert.equal(spawnSync("git", ["add", "-A"], { cwd: dir }).status, 0);
  const res = spawnSync("git", ["commit", "-q", "-m", message], { cwd: dir, encoding: "utf8" });
  assert.equal(res.status, 0, res.stderr);
}

/**
 * @satisfies TST-317, REQ-589
 */
test("merge gate rejects empty or whitespace-only final output instead of bypassing JSON validation", () => {
  const emptyParse = parseAgentFinalOutput("");
  assert.equal(emptyParse.ok, false);
  assert.equal(resolvePromptCommandMergeGate("", emptyParse), "invalid");
  assert.equal(resolvePromptCommandMergeGate("   \n\t  ", emptyParse), "invalid");

  const okJson = JSON.stringify({ result: "ok", summary: "Done.", next_commands: [] });
  const okParse = parseAgentFinalOutput(okJson);
  assert.equal(resolvePromptCommandMergeGate(okJson, okParse), "ok");
});

/**
 * @satisfies TST-318, REQ-961
 */
test("resolveRuntimeGitBranchName caches per cwd and reflects branch switches after invalidation", () => {
  const repo = createTempGitRepo("pi-usereq-branch-cache-");
  try {
    fs.writeFileSync(path.join(repo, "README.md"), "# test\n", "utf8");
    commitAll(repo, "init");
    invalidateRuntimeGitBranchCache();
    const initial = resolveRuntimeGitBranchName(repo);
    assert.notEqual(initial, "");

    assert.equal(spawnSync("git", ["checkout", "-q", "-b", "feature-cached-check"], { cwd: repo }).status, 0);
    // Within TTL window, cached branch name is still returned without respawning git.
    assert.equal(resolveRuntimeGitBranchName(repo), initial);

    invalidateRuntimeGitBranchCache(repo);
    assert.equal(resolveRuntimeGitBranchName(repo), "feature-cached-check");
  } finally {
    invalidateRuntimeGitBranchCache();
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

/**
 * @satisfies TST-319, REQ-012
 */
test("compressSource preserves code after JS/TS regex literals with /* or // and multi-line template literals", () => {
  const sample = [
    "// leading comment",
    "export const REGEX_A = /\\/\\*not a comment\\*\\//g;",
    "export const REGEX_B = /https?:\\/\\/example\\.com/;",
    "export const AFTER_REGEX = 42;",
    "export const TEMPLATE = `line one",
    "/* not a block comment inside template */",
    "// not a line comment inside template",
    "line four`;",
    "export const AFTER_TEMPLATE = 99;",
  ].join("\n");

  const compressed = compressSource(sample, ".ts");
  assert.ok(compressed.includes("REGEX_A"), "REGEX_A should be preserved");
  assert.ok(compressed.includes("AFTER_REGEX = 42"), "code after regex containing /* must survive");
  assert.ok(compressed.includes("/* not a block comment inside template */"), "template literal contents must survive");
  assert.ok(compressed.includes("AFTER_TEMPLATE = 99"), "code after multi-line template must survive");
  assert.ok(!compressed.includes("leading comment"), "real line comment should be stripped");
});

/**
 * @satisfies TST-320, REQ-329, REQ-330, REQ-962, REQ-963
 */
test("renderPrompt uses single-pass replacement, dynamic backtick fences, closing </file>, and reads from contextPath", () => {
  const baseRepo = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-prompt-safe-base-"));
  const wtRepo = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-prompt-safe-wt-"));
  try {
    for (const dir of [baseRepo, wtRepo]) {
      fs.mkdirSync(path.join(dir, "req", "docs"), { recursive: true });
      fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    }
    fs.writeFileSync(path.join(baseRepo, "req", "docs", "REQUIREMENTS.md"), "# Base SRS\n", "utf8");
    fs.writeFileSync(
      path.join(wtRepo, "req", "docs", "REQUIREMENTS.md"),
      "# Worktree SRS\n```md\nexample fence\n```\n",
      "utf8",
    );
    const config = getDefaultConfig(baseRepo);
    config["docs-dir"] = "req/docs";
    config["context-files-requirements"] = true;
    config["context-files-references"] = false;
    config["context-files-workflow"] = false;

    const userArgsWithPlaceholder = "Explain %%COMMIT%% and %%DOC_PATH%% literally";
    const rendered = renderPrompt(
      "analyze",
      userArgsWithPlaceholder,
      baseRepo,
      config,
      { contextPath: wtRepo } as never,
      "new",
    );

    assert.ok(rendered.includes("Explain %%COMMIT%% and %%DOC_PATH%% literally"), "user %%ARGS%% must not be re-expanded");
    assert.ok(rendered.includes("# Worktree SRS"), "context files must be read from executionPlan.contextPath");
    assert.ok(!rendered.includes("# Base SRS"), "stale basePath docs must not be read when contextPath differs");
    assert.ok(rendered.includes("````markdown\n# Worktree SRS"), "outer fence must expand past inner triple backticks");
    assert.ok(rendered.includes("</file>"), "context file block must include closing </file> tag");
  } finally {
    fs.rmSync(baseRepo, { recursive: true, force: true });
    fs.rmSync(wtRepo, { recursive: true, force: true });
  }
});

/**
 * @satisfies TST-321, REQ-293, REQ-964, REQ-965, REQ-966
 */
test("compact REFERENCES.md, TypeScript methods/constants/visibility, Doxygen parsing, and extended extensions work", () => {
  // Extended SUPPORTED_EXTENSIONS check
  for (const ext of [".h", ".hpp", ".tsx", ".jsx", ".cjs", ".mts", ".cts", ".cc", ".cxx", ".exs", ".bash", ".zsh"]) {
    assert.ok(SUPPORTED_EXTENSIONS.has(ext), `expected ${ext} in SUPPORTED_EXTENSIONS`);
  }

  // Doxygen backtick safety, nested brace @param, custom prefixes in @satisfies
  const dox = parseDoxygenComment([
    "/**",
    " * @brief Handles `@param` and `@return` literals safely.",
    " * @param[in] opts {Record<string, { nested: number }>} Options map.",
    " * @satisfies REQ-001, SEC-042, ARCH-007",
    " */",
  ].join("\n"));
  assert.equal(dox.brief?.[0], "Handles `@param` and `@return` literals safely.");
  assert.equal(dox.return, undefined, "backtick-quoted @return must not create a tag");
  const structured = structureDoxygenFields(dox);
  assert.equal(structured.params?.[0]?.parameter_name, "opts");
  assert.equal(structured.params?.[0]?.value_type, "Record<string, { nested: number }>");
  assert.deepEqual(structured.satisfies_requirement_ids, ["REQ-001", "SEC-042", "ARCH-007"]);
  assert.deepEqual(extractSatisfiedRequirementIds(["REQ-001, PERF-12"]), ["REQ-001", "PERF-12"]);

  // SourceAnalyzer TS METHOD + CONSTANT + visibility + compact REFERENCES.md + Traceability Index
  const repo = createTempGitRepo("pi-usereq-compact-ref-");
  try {
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "req", "docs"), { recursive: true });
    const sampleTs = [
      "/**",
      " * @brief Public constant.",
      " * @details Long internal detail that compact REFERENCES omits.",
      " * @satisfies REQ-001, SEC-002",
      " */",
      "export const PUBLIC_LIMIT = 10;",
      "",
      "export class Service {",
      "  /**",
      "   * @brief Compute result.",
      "   * @satisfies REQ-001",
      "   */",
      "  public compute(",
      "    a: number,",
      "    b: number,",
      "  ): number {",
      "    return a + b;",
      "  }",
      "}",
    ].join("\n");
    const tsPath = path.join(repo, "src", "service.ts");
    fs.writeFileSync(tsPath, sampleTs, "utf8");

    const analyzer = new SourceAnalyzer();
    const elements = analyzer.analyze(tsPath, "typescript");
    analyzer.enrich(elements, "typescript", tsPath);
    const constEl = elements.find((e) => e.name === "PUBLIC_LIMIT");
    const methodEl = elements.find((e) => e.name === "compute");
    assert.ok(constEl, "expected PUBLIC_LIMIT constant");
    assert.equal(constEl.visibility, "pub");
    assert.ok(methodEl, "expected compute method");
    assert.equal(methodEl.elementType, "METHOD");
    assert.equal(methodEl.visibility, "pub");

    const config = getDefaultConfig(repo);
    config["docs-dir"] = "req/docs";
    config["src-dir"] = ["src"];
    const refRes = runReferences(repo, config);
    assert.equal(refRes.code, 0);
    const refMd = fs.readFileSync(path.join(repo, "req", "docs", "REFERENCES.md"), "utf8");
    assert.ok(refMd.includes("## `src/service.ts`"), "compact file section heading missing");
    assert.ok(refMd.includes("| Symbol | Kind | Vis | Lines | Brief | Satisfies |"), "compact table missing");
    assert.ok(!refMd.includes("Long internal detail that compact REFERENCES omits."), "@details must be omitted from compact REFERENCES.md");
    assert.ok(!refMd.includes("## Symbol Index"), "duplicate Symbol Index table must be omitted");
    assert.ok(refMd.includes("## Requirement Traceability Index"), "Requirement Traceability Index missing");
    assert.ok(refMd.includes("`REQ-001`"), "REQ-001 missing from traceability index");
    assert.ok(refMd.includes("`SEC-002`"), "SEC-002 missing from traceability index");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

/**
 * @satisfies TST-322, DES-051, REQ-736, REQ-968, REQ-969, REQ-970, REQ-971
 */
test("SRS-native tools (req-srs-lookup, req-trace, req-srs-lint, req-test) operate deterministically", () => {
  for (const name of ["req-srs-lookup", "req-trace", "req-srs-lint", "req-test"] as const) {
    assert.ok(PI_USEREQ_CUSTOM_TOOL_NAMES.includes(name), `missing ${name} in PI_USEREQ_CUSTOM_TOOL_NAMES`);
  }

  const repo = createTempGitRepo("pi-usereq-srs-tools-");
  try {
    fs.mkdirSync(path.join(repo, "req", "docs"), { recursive: true });
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "tests"), { recursive: true });

    fs.writeFileSync(
      path.join(repo, "req", "docs", "REQUIREMENTS.md"),
      [
        "# SRS",
        "## Core",
        "- **REQ-001**: System MUST validate input.",
        "- **REQ-002**: System MUST handle errors per REQ-001.",
        "- **SEC-001**: System MUST reject unauthorized tokens.",
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(repo, "src", "app.ts"),
      [
        "/**",
        " * @brief Validates input.",
        " * @satisfies REQ-001, REQ-999",
        " */",
        "export function validate(): boolean { return true; }",
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(repo, "tests", "app.test.ts"),
      "// covers REQ-001 and SEC-001\n",
      "utf8",
    );

    const config = getDefaultConfig(repo);
    config["docs-dir"] = "req/docs";
    config["src-dir"] = ["src"];
    config["tests-dir"] = "tests";

    // req-srs-lookup
    const lookup = runSrsLookup(repo, { ids: ["REQ-001..REQ-002"] }, config);
    assert.equal(lookup.code, 0);
    assert.match(lookup.stdout, /REQ-001/);
    assert.match(lookup.stdout, /REQ-002/);
    assert.doesNotMatch(lookup.stdout, /SEC-001\*\*/);
    assert.match(lookup.stdout, /REQ: `REQ-003`/);

    // req-trace
    const trace = runSrsTrace(repo, { mode: "summary" }, config);
    assert.equal(trace.code, 0);
    assert.match(trace.stdout, /Total SRS requirements: 3/);
    assert.match(trace.stdout, /Orphan `@satisfies` IDs in `src\/`: 1/);
    assert.match(trace.stdout, /`REQ-999`/);
    assert.match(trace.stdout, /`REQ-002`/);

    // req-srs-lint (clean)
    const lintClean = runSrsLint(repo, config);
    assert.equal(lintClean.code, 0);
    assert.match(lintClean.stdout, /# SRS Lint Verdict: OK/);

    // req-srs-lint (dirty: duplicate, shall, broken ref)
    fs.writeFileSync(
      path.join(repo, "req", "docs", "REQUIREMENTS.md"),
      [
        "# SRS",
        "- **REQ-001**: System shall validate input.",
        "- **REQ-001**: Duplicate bullet referencing REQ-404.",
      ].join("\n") + "\n",
      "utf8",
    );
    const lintDirty = runSrsLint(repo, config);
    assert.match(lintDirty.stdout, /# SRS Lint Verdict: FAIL/);
    assert.match(lintDirty.stdout, /Duplicate requirement ID `REQ-001`/);
    assert.match(lintDirty.stdout, /forbidden RFC 2119 term "shall"/);
    assert.match(lintDirty.stdout, /Broken internal cross-reference to `REQ-404`/);

    // req-test (explicit command)
    const testPass = runProjectTests(repo, { command: "node -e console.log('ok')" });
    assert.equal(testPass.code, 0);
    assert.match(testPass.stdout, /# Test Execution: PASS/);
    const testFail = runProjectTests(repo, { command: "node -e process.exit(1)" });
    assert.equal(testFail.code, 1);
    assert.match(testFail.stdout, /# Test Execution: FAIL/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

/**
 * @satisfies TST-323, DES-052, REQ-002, REQ-972, REQ-973
 */
test("dedicated non-agentic /req-renumber renumbers prefixes, syncs @satisfies, commits cleanly, and is eligible in Next-Workflow", () => {
  assert.equal((PROMPT_COMMAND_NAMES as readonly string[]).includes("renumber"), false);
  assert.equal(NEXT_WORKFLOW_COMMAND_NAMES.includes("req-renumber"), true);

  // Pure single-pass collision-free swap test (REQ-010 -> REQ-001, REQ-005 -> REQ-002)
  const pure = renumberSrsContent([
    "# SRS",
    "- **REQ-010**: First requirement referencing REQ-005.",
    "- **REQ-005**: Second requirement referencing REQ-010.",
    "- **DES-009**: Design decision for REQ-010.",
  ].join("\n"));
  assert.equal(pure.changedCount, 3);
  assert.match(pure.updatedContent, /\*\*REQ-001\*\*: First requirement referencing REQ-002\./);
  assert.match(pure.updatedContent, /\*\*REQ-002\*\*: Second requirement referencing REQ-001\./);
  assert.match(pure.updatedContent, /\*\*DES-001\*\*: Design decision for REQ-001\./);

  // End-to-end repo test with @satisfies sync + REFERENCES.md refresh + guarded commit
  const repo = createTempGitRepo("pi-usereq-renumber-");
  try {
    fs.mkdirSync(path.join(repo, "req", "docs"), { recursive: true });
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "tests"), { recursive: true });

    fs.writeFileSync(
      path.join(repo, "req", "docs", "REQUIREMENTS.md"),
      [
        "# SRS",
        "- **REQ-010**: System MUST start cleanly.",
        "- **REQ-020**: System MUST log per REQ-010.",
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(path.join(repo, "req", "docs", "WORKFLOW.md"), "# Workflow\n", "utf8");
    fs.writeFileSync(path.join(repo, "req", "docs", "REFERENCES.md"), "# References\n", "utf8");
    fs.writeFileSync(
      path.join(repo, "src", "main.ts"),
      "/**\n * @brief Main entry.\n * @satisfies REQ-010, REQ-020\n */\nexport function main(): void {}\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(repo, "tests", "main.test.ts"),
      "/**\n * @satisfies REQ-020\n */\n// test\n",
      "utf8",
    );
    commitAll(repo, "initial");

    const config = getDefaultConfig(repo);
    config["docs-dir"] = "req/docs";
    config["src-dir"] = ["src"];
    config["tests-dir"] = "tests";
    config.AUTO_GIT_COMMIT = "enable";

    const plan = prepareReqRenumberCommandExecution(repo, config);
    const result = executeReqRenumberCommandExecution(plan, config);
    assert.equal(result.changedRequirementsCount, 2);
    assert.equal(result.commitCreated, true);
    assert.equal(result.updatedTraceabilityFiles.length, 2);

    const updatedSrc = fs.readFileSync(path.join(repo, "src", "main.ts"), "utf8");
    const updatedTest = fs.readFileSync(path.join(repo, "tests", "main.test.ts"), "utf8");
    assert.match(updatedSrc, /@satisfies REQ-001, REQ-002/);
    assert.match(updatedTest, /@satisfies REQ-002/);
    assert.equal(spawnSync("git", ["status", "--porcelain"], { cwd: repo, encoding: "utf8" }).stdout.trim(), "");
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

/**
 * @satisfies TST-324, REQ-408, REQ-409
 */
test("context-occupancy check accounts for extraTokens on new flows and skips check on continue flows", () => {
  const config = {
    "context-files-requirements": true,
    "context-files-references": false,
    "context-files-workflow": false,
  };
  const sizes = {
    "REQUIREMENTS.md": { exists: true, chars: 2000, tokens: 500 },
    "REFERENCES.md": { exists: false, chars: 0, tokens: 0 },
    "WORKFLOW.md": { exists: false, chars: 0, tokens: 0 },
  };
  // 500 <= 1000 passes without extraTokens, but 500 + 600 = 1100 > 1000 throws
  assert.doesNotThrow(() => enforceContextOccupancyLimit(config, sizes, 1000, 0));
  assert.throws(() => enforceContextOccupancyLimit(config, sizes, 1000, 600), /prompt\/args\/headroom 600t/);

  // Continue flow skips occupancy check even if docs exceed tiny context window
  const repo = createTempGitRepo("pi-usereq-continue-occupancy-");
  try {
    fs.mkdirSync(path.join(repo, "req", "docs"), { recursive: true });
    fs.writeFileSync(path.join(repo, "req", "docs", "REQUIREMENTS.md"), "word ".repeat(500), "utf8");
    fs.writeFileSync(path.join(repo, "req", "docs", "WORKFLOW.md"), "# Workflow\n", "utf8");
    fs.writeFileSync(path.join(repo, "req", "docs", "REFERENCES.md"), "# References\n", "utf8");
    commitAll(repo, "init");
    const fullConfig = getDefaultConfig(repo);
    fullConfig["docs-dir"] = "req/docs";
    fullConfig.AUTO_GIT_COMMIT = "disable";
    fullConfig.GIT_WORKTREE_ENABLED = "disable";

    assert.throws(
      () => preparePromptCommandExecution("analyze", "test", repo, fullConfig, undefined, undefined, undefined, undefined, undefined, undefined, 100, "new", 50),
      /Context occupancy early check failed/,
    );
    assert.doesNotThrow(
      () => preparePromptCommandExecution("analyze", "test", repo, fullConfig, undefined, undefined, undefined, undefined, undefined, undefined, 100, "continue", 50),
    );
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

/**
 * @satisfies TST-325, REQ-967
 */
test("buildPromptReplacementPaths injects only active-language guidelines and falls back on empty src-dir", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-guideline-filter-"));
  try {
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.writeFileSync(path.join(repo, "src", "main.py"), "print('hi')\n", "utf8");
    const config = getDefaultConfig(repo);
    const replacements = buildPromptReplacementPaths(repo, repo, config);
    const guidelines = replacements["%%GUIDELINES_FILES%%"] ?? "";
    assert.match(guidelines, /RFC2119\.md/);
    assert.match(guidelines, /Google_Python_Style_Guide\.md/);
    assert.doesNotMatch(guidelines, /Google_Rust_Style_Guide\.md/);
    assert.doesNotMatch(guidelines, /Google_TypeScript_Style_Guide\.md/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

/**
 * @satisfies TST-326, REQ-710, REQ-711, REQ-726
 */
test("extractFinalOutputJsonObject handles prose quotes/snippets and req-result-json-validator enforces summary length and next_commands schema", () => {
  const payload = JSON.stringify({
    result: "ok",
    summary: "Implemented fixes.",
    next_commands: [{ command: "req-check", text: "Run full audit" }],
  });
  const proseWithQuotesAndSnippet = `He said "check {\\"a\\": 1}" before emitting:\n\`\`\`json\n{"debug": true}\n\`\`\`\n${payload}`;
  const parsedProse = parseAgentFinalOutput(proseWithQuotesAndSnippet);
  assert.equal(parsedProse.ok, true);
  if (parsedProse.ok) {
    assert.equal(parsedProse.report.summary, "Implemented fixes.");
    assert.deepEqual(parsedProse.report.next_commands, [{ command: "req-check", text: "Run full audit" }]);
  }

  // Validator rejects >1010 Unicode code points in summary
  const overSummary = JSON.stringify({
    result: "ok",
    summary: "a".repeat(1011),
    next_commands: [],
  });
  const overRes = runResultJsonValidator({ content: overSummary });
  assert.match(overRes.stdout, /> Final-output contract: invalid/);
  assert.match(overRes.stdout, /maximum 1010 Unicode/);

  // Validator rejects disallowed next_commands command
  const badCommand = JSON.stringify({
    result: "ok",
    summary: "Short.",
    next_commands: [{ command: "req-unknown", text: "nope" }],
  });
  const badCmdRes = runResultJsonValidator({ content: badCommand });
  assert.match(badCmdRes.stdout, /> Final-output contract: invalid/);
  assert.match(badCmdRes.stdout, /unsupported command "req-unknown"/);

  // Validator accepts valid req-renumber in next_commands
  const validRenumber = JSON.stringify({
    result: "ok",
    summary: "Short.",
    next_commands: [{ command: "req-renumber", text: "" }],
  });
  const validRes = runResultJsonValidator({ content: validRenumber });
  assert.match(validRes.stdout, /> Result: valid/);
  assert.match(validRes.stdout, /> Final-output contract: valid/);
});

/**
 * @satisfies TST-327, REQ-974
 */
test("extension dispatches at most one bounded JSON-repair followUp turn before parking invalid output in error", async () => {
  const repo = createTempGitRepo("pi-usereq-json-repair-");
  const previousCwd = process.cwd();
  try {
    fs.mkdirSync(path.join(repo, "req", "docs"), { recursive: true });
    fs.writeFileSync(path.join(repo, "req", "docs", "REQUIREMENTS.md"), "# SRS\n- **REQ-001**: System MUST work.\n", "utf8");
    fs.writeFileSync(path.join(repo, "req", "docs", "WORKFLOW.md"), "# Workflow\n", "utf8");
    fs.writeFileSync(path.join(repo, "req", "docs", "REFERENCES.md"), "# References\n", "utf8");
    fs.writeFileSync(
      path.join(repo, ".usereq.conf"),
      JSON.stringify({ "docs-dir": "req/docs", AUTO_GIT_COMMIT: "disable", GIT_WORKTREE_ENABLED: "disable" }),
      "utf8",
    );
    commitAll(repo, "init");

    const commands = new Map<string, { handler: (args: string, ctx: unknown) => Promise<void> }>();
    const hooks = new Map<string, Array<(event: unknown, ctx: unknown) => Promise<void> | void>>();
    const sentMessages: Array<{ content: unknown; options: unknown }> = [];
    const fakePi = {
      registerCommand: (name: string, def: { handler: (args: string, ctx: unknown) => Promise<void> }) => commands.set(name, def),
      registerTool: () => {},
      registerShortcut: () => {},
      registerMessageRenderer: () => {},
      registerEntryRenderer: () => {},
      appendEntry: () => {},
      getAllTools: () => [],
      getActiveTools: () => [],
      setActiveTools: () => {},
      getThinkingLevel: () => undefined,
      setThinkingLevel: () => {},
      setModel: async () => true,
      sendUserMessage: (content: unknown, options?: unknown) => {
        sentMessages.push({ content, options });
      },
      sendMessage: () => {},
      on: (name: string, fn: (event: unknown, ctx: unknown) => Promise<void> | void) => {
        const list = hooks.get(name) ?? [];
        list.push(fn);
        hooks.set(name, list);
      },
      events: { emit: () => {}, on: () => {} },
    };
    piUsereqExtension(fakePi as never);

    const sessionDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-json-repair-sess-"));
    try {
      const sessionFile = path.join(sessionDir, ".fake-session.jsonl");
      fs.writeFileSync(sessionFile, JSON.stringify({ type: "session", version: 3, id: "s1", timestamp: "2026-01-01T00:00:00Z", cwd: repo }) + "\n", "utf8");
      const notifications: Array<{ msg: string; level: string }> = [];
      const ctx = {
        cwd: repo,
        hasUI: true,
        ui: {
          notify: (msg: string, level: string) => notifications.push({ msg, level }),
          setStatus: () => {},
          theme: { fg: (_t: string, s: string) => s, bold: (s: string) => s },
        },
        switchSession: async () => ({ cancelled: false }),
        sessionManager: {
          getSessionFile: () => sessionFile,
          getSessionDir: () => sessionDir,
          getBranch: () => [],
          getCwd: () => repo,
        },
        getContextUsage: () => undefined,
      };

      const emit = async (name: string, event: unknown) => {
        for (const fn of hooks.get(name) ?? []) {
          await fn(event, ctx);
        }
      };

      await emit("session_start", { reason: "startup" });
      await commands.get("req-analyze")!.handler("Inspect repo", ctx);
      assert.equal(sentMessages.length, 0);

      await emit("agent_start", {});
      // First agent_end with invalid prose -> triggers exactly 1 followUp repair turn
      await emit("agent_end", {
        messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: "Forgot JSON!" }] }],
      });
      assert.equal(sentMessages.length, 1, "expected 1 automatic JSON-repair followUp message");
      assert.deepEqual(sentMessages[0]?.options, { deliverAs: "followUp" });

      // Second agent_end also invalid -> MUST NOT dispatch a second repair turn
      await emit("agent_end", {
        messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: "Still no JSON!" }] }],
      });
      assert.equal(sentMessages.length, 1, "repair follow-up must be bounded to 1 attempt");
      await emit("agent_settled", {});
      assert.ok(notifications.some((n) => n.msg.includes("not exactly one valid JSON object")));
      assert.equal(capturedHttpsRequests, 0, "isolated tests must never emit real Pushover HTTPS requests");
    } finally {
      fs.rmSync(sessionDir, { recursive: true, force: true });
    }
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

/**
 * @satisfies TST-328, REQ-733, REQ-781, REQ-975, REQ-976, REQ-977
 */
test("contract fixes cover implement file-request, Continue command header, %%PROMPT%% alias, and NO_SOURCE_STATIC_CHECK_RESULT", () => {
  assert.ok(PROMPT_COMMAND_FILE_REQUEST_NAMES.includes("implement"));

  const table = formatNextWorkflowContinueCommandTable([{ command: "req-check", inputText: "" }]);
  assert.match(table, /Continue command/);
  assert.doesNotMatch(table, /Continue comand/);

  const capturedNotifyCommands: string[] = [];
  setPiNotifySpawnForTests(((_bin: string, args: string[]) => {
    capturedNotifyCommands.push(args[args.length - 1] ?? "");
    return { once() {}, unref() {} } as never;
  }) as never);
  try {
    const notifyConfig = {
      ...getDefaultConfig("/tmp/repo"),
      "notify-enabled": true,
      "notify-on-completed": true,
      "notify-sound": "none" as const,
      PI_NOTIFY_CMD: "echo %%PROMPT%%|%%PROMT%%",
    };
    runPiNotifyEffectsForOutcome(notifyConfig, "completed", {
      promptName: "change",
      promptArgs: "",
      basePath: "/tmp/repo",
      completionTimeMs: 1000,
      agentOutput: "ok",
    });
    assert.equal(capturedNotifyCommands[0], "echo change|change");
  } finally {
    setPiNotifySpawnForTests((() => ({ once() {}, unref() {} }) as never) as never);
  }

  assert.match(NO_SOURCE_STATIC_CHECK_RESULT, /returns SUCCESS/);
  assert.doesNotMatch(NO_SOURCE_STATIC_CHECK_RESULT, /returns `SUCCESS`/);
  assert.match(NO_SOURCE_STATIC_CHECK_RESULT, /static analysis on source code/i);
});

/**
 * @satisfies REQ-002, REQ-213, REQ-214, REQ-622, REQ-964, REQ-966, REQ-968, REQ-969, REQ-970, REQ-971, REQ-972
 */
test("PI-Prompts v0.16.0 compatibility: single %%COMMIT%% expansion, no double-backticks, plain-markdown workflow placeholder, compound SRS IDs, and plain node --test pattern", () => {
  const projectBase = process.cwd();
  const cfgEnable = getDefaultConfig(projectBase);
  cfgEnable["context-files-requirements"] = false;
  cfgEnable["context-files-references"] = false;
  cfgEnable["context-files-workflow"] = false;
  cfgEnable.AUTO_GIT_COMMIT = "enable";
  const cfgDisable = { ...cfgEnable, AUTO_GIT_COMMIT: "disable" as const };

  for (const promptName of ["change", "cover", "create", "fix", "implement", "new", "recreate", "refactor", "write"] as const) {
    const renderedEnable = renderPrompt(promptName, "Check `%%COMMIT%%` verbatim", projectBase, cfgEnable);
    const renderedDisable = renderPrompt(promptName, "Check `%%COMMIT%%` verbatim", projectBase, cfgDisable);
    assert.equal(
      (renderedEnable.match(/\*\*CRITICAL\*\*: Stage & commit/g) ?? []).length,
      1,
      `${promptName} must expand git_commit instruction exactly once`,
    );
    assert.equal(
      (renderedDisable.match(/\*\*CRITICAL\*\*: Git Read-Only Restriction/g) ?? []).length,
      1,
      `${promptName} must expand git_read-only instruction exactly once`,
    );
    assert.ok(!renderedEnable.includes("``/"), `${promptName} must not double-backtick rendered paths`);
    if (["change", "cover", "fix", "implement", "new", "refactor", "write"].includes(promptName)) {
      assert.ok(renderedEnable.includes("Check `%%COMMIT%%` verbatim"), `${promptName} must preserve literal %%COMMIT%% in user args`);
    }
  }
  const analyzeRendered = renderPrompt("analyze", "Inspect", projectBase, cfgEnable);
  assert.ok(!analyzeRendered.includes("``/"), "analyze must not double-backtick %%GUIDELINES_FILES%%");

  // Workflow no-source placeholder must match bundled workflow.md plain Markdown (WP-14)
  assert.doesNotMatch(NO_SOURCE_WORKFLOW_PLACEHOLDER, /<system_directive>/);
  assert.match(NO_SOURCE_WORKFLOW_PLACEHOLDER, /^# WORKFLOW\.md\n\n> Status: NO_SOURCE_CODE_DETECTED \(EMPTY_WORKFLOW\)/);
  assert.match(NO_SOURCE_WORKFLOW_PLACEHOLDER, /Regenerate `WORKFLOW\.md` after source code is added\./);

  // Compound multi-segment requirement IDs (e.g., ANZ-CTX-001, WFL-STP-010)
  assert.deepEqual(
    extractSatisfiedRequirementIds(["RNB-CTX-001, WFL-STP-010, REQ-001"]),
    ["RNB-CTX-001", "WFL-STP-010", "REQ-001"],
  );
  const compoundRepo = createTempGitRepo("pi-usereq-compound-ids-");
  try {
    fs.mkdirSync(path.join(compoundRepo, "req", "docs"), { recursive: true });
    fs.mkdirSync(path.join(compoundRepo, "src"), { recursive: true });
    fs.mkdirSync(path.join(compoundRepo, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(compoundRepo, "req", "docs", "REQUIREMENTS.md"),
      [
        "# Compound SRS",
        "## Analyze",
        "- **ANZ-CTX-005**: System MUST load context before ANZ-STP-002.",
        "- **ANZ-STP-002**: System MUST verify inputs.",
        "- **REQ-001**: System MUST emit JSON.",
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(compoundRepo, "src", "mod.ts"),
      [
        "/**",
        " * @brief Runs context analysis.",
        " * @satisfies ANZ-CTX-005, REQ-001",
        " */",
        "export function runAnalysis(): boolean { return true; }",
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(compoundRepo, "tests", "mod.test.mjs"),
      [
        "// covers ANZ-CTX-005 and ANZ-STP-002",
        "import test from 'node:test';",
        "import assert from 'node:assert/strict';",
        "test('plain node test passes', () => { assert.equal(1 + 1, 2); });",
      ].join("\n") + "\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(compoundRepo, "package.json"),
      JSON.stringify({ name: "plain-node-test", scripts: { test: "node --test" } }),
      "utf8",
    );
    commitAll(compoundRepo, "init compound repo");

    const compoundConfig = getDefaultConfig(compoundRepo);
    compoundConfig["docs-dir"] = "req/docs";
    compoundConfig["src-dir"] = ["src"];
    compoundConfig["tests-dir"] = "tests";

    const lintRes = runSrsLint(compoundRepo, compoundConfig);
    assert.match(lintRes.stdout, /# SRS Lint Verdict: OK/);
    assert.match(lintRes.stdout, /Requirements parsed: 3/);

    const lookupRes = runSrsLookup(compoundRepo, { ids: ["ANZ-CTX-005"] }, compoundConfig);
    assert.match(lookupRes.stdout, /ANZ-CTX-005/);
    assert.match(lookupRes.stdout, /ANZ-CTX: `ANZ-CTX-006`/);

    const traceRes = runSrsTrace(compoundRepo, { mode: "summary" }, compoundConfig);
    assert.match(traceRes.stdout, /Total SRS requirements: 3/);
    assert.match(traceRes.stdout, /Orphan `@satisfies` IDs in `src\/`: 0/);

    const refRes = runReferences(compoundRepo, compoundConfig);
    assert.equal(refRes.code, 0);
    const refMd = fs.readFileSync(path.join(compoundRepo, "req", "docs", "REFERENCES.md"), "utf8");
    assert.ok(refMd.includes("`ANZ-CTX-005`"), "REFERENCES.md traceability must preserve compound IDs");

    const renumbered = renumberSrsContent(fs.readFileSync(path.join(compoundRepo, "req", "docs", "REQUIREMENTS.md"), "utf8"));
    assert.equal(renumbered.changedCount, 2);
    assert.match(renumbered.updatedContent, /\*\*ANZ-CTX-001\*\*: System MUST load context before ANZ-STP-001\./);
    assert.match(renumbered.updatedContent, /\*\*ANZ-STP-001\*\*/);

    // Plain Node --test project without tsx must not inject --import tsx when pattern is provided
    const plainNodeTestRes = runProjectTests(compoundRepo, { pattern: "tests/mod.test.mjs" });
    assert.equal(plainNodeTestRes.code, 0, plainNodeTestRes.stdout);
    assert.match(plainNodeTestRes.stdout, /# Test Execution: PASS/);
    assert.doesNotMatch(plainNodeTestRes.stdout, /--import tsx/);
  } finally {
    fs.rmSync(compoundRepo, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-201, REQ-357, REQ-972, TST-324
 */
test("req-renumber enforces REQ-201 all three docs, preserves fences/frontmatter/literals/binaries, rolls back on failures, and is idempotent", () => {
  // 1. Fenced code blocks (``` and ~~~) and YAML front matter preserved verbatim; cyclic swaps + compound prefixes
  const fencedSrs = [
    "---",
    "title: \"Spec referencing REQ-002 and ANZ-CTX-010\"",
    "---",
    "# SRS",
    "```md",
    "- **REQ-002**: Example inside backtick fence referencing REQ-001.",
    "```",
    "~~~markdown",
    "- **ANZ-CTX-010**: Example inside tilde fence referencing REQ-002.",
    "~~~",
    "- **REQ-002**: System MUST run before REQ-001.",
    "- **REQ-001**: System MUST run after REQ-002.",
    "- **ANZ-CTX-010**: System MUST verify ANZ-STP-005.",
    "- **ANZ-STP-005**: System MUST complete ANZ-CTX-010.",
  ].join("\n") + "\n";
  const fencedResult = renumberSrsContent(fencedSrs);
  assert.equal(fencedResult.changedCount, 4);
  assert.match(fencedResult.updatedContent, /title: "Spec referencing REQ-002 and ANZ-CTX-010"/);
  assert.match(fencedResult.updatedContent, /```md\n- \*\*REQ-002\*\*: Example inside backtick fence referencing REQ-001\.\n```/);
  assert.match(fencedResult.updatedContent, /~~~markdown\n- \*\*ANZ-CTX-010\*\*: Example inside tilde fence referencing REQ-002\.\n~~~/);
  assert.match(fencedResult.updatedContent, /- \*\*REQ-001\*\*: System MUST run before REQ-002\./);
  assert.match(fencedResult.updatedContent, /- \*\*REQ-002\*\*: System MUST run after REQ-001\./);
  assert.match(fencedResult.updatedContent, /- \*\*ANZ-CTX-001\*\*: System MUST verify ANZ-STP-001\./);
  assert.match(fencedResult.updatedContent, /- \*\*ANZ-STP-001\*\*: System MUST complete ANZ-CTX-001\./);

  // 2. Comment-only @satisfies rewrite preserves string literals, regex literals, fixtures (like L408-440), and binary files
  const idMap = new Map<string, string>([
    ["REQ-010", "REQ-001"],
    ["REQ-020", "REQ-002"],
  ]);
  const fixtureTs = [
    "/**",
    " * @brief Real JSDoc comment.",
    " * @satisfies REQ-010, REQ-020",
    " */",
    "// @satisfies REQ-020",
    "const literal = \"/**\\n * @satisfies REQ-010, REQ-020\\n */\";",
    "const tmpl = `@satisfies REQ-010`;",
    "const re = /@satisfies REQ-010, REQ-020/;",
    "/* inline block @satisfies REQ-010 */ const x = 1;",
  ].join("\n") + "\n";
  const rewrittenTs = rewriteSatisfiesTagsInBuffer(Buffer.from(fixtureTs, "utf8"), "/tmp/fixture.test.ts", idMap);
  assert.ok(rewrittenTs !== undefined);
  assert.match(rewrittenTs, /\* @satisfies REQ-001, REQ-002/);
  assert.match(rewrittenTs, /\/\/ @satisfies REQ-002/);
  assert.match(rewrittenTs, /\/\* inline block @satisfies REQ-001 \*\//);
  assert.ok(rewrittenTs.includes('const literal = "/**\\n * @satisfies REQ-010, REQ-020\\n */";'));
  assert.ok(rewrittenTs.includes("const tmpl = `@satisfies REQ-010`;"));
  assert.ok(rewrittenTs.includes("const re = /@satisfies REQ-010, REQ-020/;"));

  const hashPy = [
    "# @satisfies REQ-010",
    'msg = "# @satisfies REQ-010"',
    'doc = """# @satisfies REQ-020"""',
  ].join("\n") + "\n";
  const rewrittenPy = rewriteSatisfiesTagsInBuffer(Buffer.from(hashPy, "utf8"), "/tmp/sample.py", idMap);
  assert.ok(rewrittenPy !== undefined);
  assert.match(rewrittenPy, /^# @satisfies REQ-001$/m);
  assert.ok(rewrittenPy.includes('msg = "# @satisfies REQ-010"'));
  assert.ok(rewrittenPy.includes('doc = """# @satisfies REQ-020"""'));

  const binaryBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, ...Buffer.from("@satisfies REQ-010")]);
  assert.equal(rewriteSatisfiesTagsInBuffer(binaryBuf, "/tmp/data.ts", idMap), undefined);

  // 3. REQ-201 missing-doc enforcement for each of REQUIREMENTS.md, WORKFLOW.md, REFERENCES.md
  for (const missingDoc of ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"] as const) {
    const missingRepo = createTempGitRepo(`pi-usereq-renumber-missing-${missingDoc}-`);
    try {
      fs.mkdirSync(path.join(missingRepo, "req", "docs"), { recursive: true });
      for (const docName of ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"] as const) {
        if (docName !== missingDoc) {
          fs.writeFileSync(path.join(missingRepo, "req", "docs", docName), `# ${docName}\n`, "utf8");
        }
      }
      commitAll(missingRepo, "init");
      const cfg = getDefaultConfig(missingRepo);
      cfg["docs-dir"] = "req/docs";
      assert.throws(
        () => prepareReqRenumberCommandExecution(missingRepo, cfg),
        new RegExp(missingDoc.replace(".", "\\.")),
      );
    } finally {
      fs.rmSync(missingRepo, { recursive: true, force: true });
    }
  }

  // 4. Transactional rollback on unreadable file, references write failure, and git commit failure + idempotency
  const repo = createTempGitRepo("pi-usereq-renumber-rollback-");
  try {
    fs.mkdirSync(path.join(repo, "req", "docs"), { recursive: true });
    fs.mkdirSync(path.join(repo, "src"), { recursive: true });
    fs.mkdirSync(path.join(repo, "tests"), { recursive: true });
    const srsInitial = "# SRS\n- **REQ-010**: System MUST start cleanly.\n- **REQ-020**: System MUST log per REQ-010.\n";
    const srcInitial = "/**\n * @brief Start.\n * @satisfies REQ-010\n */\nexport function start(): void {}\n";
    const testInitial = "/**\n * @satisfies REQ-020\n */\nconst fixture = \"@satisfies REQ-010\";\n";
    const refInitial = "# References\n";
    fs.writeFileSync(path.join(repo, "req", "docs", "REQUIREMENTS.md"), srsInitial, "utf8");
    fs.writeFileSync(path.join(repo, "req", "docs", "WORKFLOW.md"), "# Workflow\n", "utf8");
    fs.writeFileSync(path.join(repo, "req", "docs", "REFERENCES.md"), refInitial, "utf8");
    fs.writeFileSync(path.join(repo, "src", "app.ts"), srcInitial, "utf8");
    fs.writeFileSync(path.join(repo, "tests", "app.test.ts"), testInitial, "utf8");
    fs.writeFileSync(path.join(repo, "README.md"), "original readme\n", "utf8");
    commitAll(repo, "initial");

    const cfg = getDefaultConfig(repo);
    cfg["docs-dir"] = "req/docs";
    cfg["src-dir"] = ["src"];
    cfg["tests-dir"] = "tests";
    cfg.AUTO_GIT_COMMIT = "enable";

    // 4a. Unreadable file fails BEFORE writing any byte to disk
    const plan = prepareReqRenumberCommandExecution(repo, cfg);
    if (process.getuid?.() !== 0) {
      fs.chmodSync(path.join(repo, "src", "app.ts"), 0o000);
      try {
        assert.throws(() => executeReqRenumberCommandExecution(plan, cfg), /Unable to read file/);
        assert.equal(fs.readFileSync(path.join(repo, "req", "docs", "REQUIREMENTS.md"), "utf8"), srsInitial);
      } finally {
        fs.chmodSync(path.join(repo, "src", "app.ts"), 0o644);
      }
    }

    // 4b. REFERENCES.md write failure rolls back SRS and source/test files while preserving concurrent unrelated edits
    fs.writeFileSync(path.join(repo, "README.md"), "concurrent unrelated edit\n", "utf8");
    if (process.getuid?.() !== 0) {
      fs.chmodSync(path.join(repo, "req", "docs", "REFERENCES.md"), 0o444);
      try {
        assert.throws(() => executeReqRenumberCommandExecution(plan, cfg));
        assert.equal(fs.readFileSync(path.join(repo, "req", "docs", "REQUIREMENTS.md"), "utf8"), srsInitial);
        assert.equal(fs.readFileSync(path.join(repo, "src", "app.ts"), "utf8"), srcInitial);
        assert.equal(fs.readFileSync(path.join(repo, "tests", "app.test.ts"), "utf8"), testInitial);
        assert.equal(fs.readFileSync(path.join(repo, "README.md"), "utf8"), "concurrent unrelated edit\n");
      } finally {
        fs.chmodSync(path.join(repo, "req", "docs", "REFERENCES.md"), 0o644);
      }
    }

    // 4c. git commit failure (failing pre-commit hook) rolls back ONLY touched files and index entries while preserving unrelated edits
    const hookPath = path.join(repo, ".git", "hooks", "pre-commit");
    fs.writeFileSync(hookPath, "#!/usr/bin/env bash\nexit 1\n", { mode: 0o755 });
    try {
      assert.throws(() => executeReqRenumberCommandExecution(plan, cfg), /git commit failed/);
      assert.equal(fs.readFileSync(path.join(repo, "req", "docs", "REQUIREMENTS.md"), "utf8"), srsInitial);
      assert.equal(fs.readFileSync(path.join(repo, "src", "app.ts"), "utf8"), srcInitial);
      assert.equal(fs.readFileSync(path.join(repo, "tests", "app.test.ts"), "utf8"), testInitial);
      assert.equal(fs.readFileSync(path.join(repo, "req", "docs", "REFERENCES.md"), "utf8"), refInitial);
      assert.equal(fs.readFileSync(path.join(repo, "README.md"), "utf8"), "concurrent unrelated edit\n");
      assert.equal(spawnSync("git", ["diff", "--cached", "--name-only"], { cwd: repo, encoding: "utf8" }).stdout.trim(), "");
    } finally {
      fs.rmSync(hookPath, { force: true });
    }

    // 4d. Clean execution + idempotency on second run
    fs.writeFileSync(path.join(repo, "README.md"), "original readme\n", "utf8");
    const firstRun = executeReqRenumberCommandExecution(prepareReqRenumberCommandExecution(repo, cfg), cfg);
    assert.equal(firstRun.changedRequirementsCount, 2);
    assert.equal(firstRun.commitCreated, true);
    assert.ok(fs.readFileSync(path.join(repo, "tests", "app.test.ts"), "utf8").includes('const fixture = "@satisfies REQ-010";'));
    assert.match(fs.readFileSync(path.join(repo, "tests", "app.test.ts"), "utf8"), /\* @satisfies REQ-002/);

    const secondRun = executeReqRenumberCommandExecution(prepareReqRenumberCommandExecution(repo, cfg), cfg);
    assert.equal(secondRun.changedRequirementsCount, 0);
    assert.equal(secondRun.commitCreated, false);
    assert.deepEqual(secondRun.updatedTraceabilityFiles, []);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-969, TST-323
 */
test("req-trace lists all untested IDs without 200-item truncation, surfaces scan errors, and handles spaces/Unicode paths", () => {
  // 1. Empty SRS (0 active requirements) is rejected per REQ-970; non-empty untested counts 200, 201, 250 pass without truncation
  {
    const emptyRepo = createTempGitRepo("pi-usereq-trace-count-0-");
    try {
      fs.mkdirSync(path.join(emptyRepo, "req", "docs"), { recursive: true });
      fs.mkdirSync(path.join(emptyRepo, "src"), { recursive: true });
      fs.writeFileSync(path.join(emptyRepo, "req", "docs", "REQUIREMENTS.md"), "# SRS\n", "utf8");
      const cfg = getDefaultConfig(emptyRepo);
      cfg["docs-dir"] = "req/docs";
      cfg["src-dir"] = ["src"];
      cfg["tests-dir"] = "tests";
      assert.throws(() => runSrsTrace(emptyRepo, { mode: "uncovered" }, cfg), /0 active requirements/);
      const lintEmpty = runSrsLint(emptyRepo, cfg);
      assert.match(lintEmpty.stdout, /# SRS Lint Verdict: FAIL/);
      assert.match(lintEmpty.stdout, /Empty SRS: 0 active requirements/);
    } finally {
      fs.rmSync(emptyRepo, { recursive: true, force: true });
    }
  }
  for (const total of [200, 201, 250]) {
    const repo = createTempGitRepo(`pi-usereq-trace-count-${total}-`);
    try {
      fs.mkdirSync(path.join(repo, "req", "docs"), { recursive: true });
      fs.mkdirSync(path.join(repo, "src"), { recursive: true });
      const srsLines = ["# SRS"];
      for (let i = 1; i <= total; i += 1) {
        srsLines.push(`- **REQ-${String(i).padStart(3, "0")}**: System MUST satisfy item ${i}.`);
      }
      fs.writeFileSync(path.join(repo, "req", "docs", "REQUIREMENTS.md"), `${srsLines.join("\n")}\n`, "utf8");
      const cfg = getDefaultConfig(repo);
      cfg["docs-dir"] = "req/docs";
      cfg["src-dir"] = ["src"];
      cfg["tests-dir"] = "tests"; // intentionally absent optional tests-dir

      const res = runSrsTrace(repo, { mode: "uncovered" }, cfg);
      assert.equal(res.code, 0);
      assert.match(res.stdout, new RegExp(`## Untested Requirements \\(${total}\\)`));
      const untestedSection = res.stdout.split(`## Untested Requirements (${total})\n`)[1] ?? "";
      const renderedIds = [...untestedSection.matchAll(/`(REQ-\d+)`/g)].map((m) => m[1]!);
      assert.equal(renderedIds.length, total);
      assert.equal(new Set(renderedIds).size, total);
      if (total > 200) {
        assert.ok(renderedIds.includes(`REQ-${String(total).padStart(3, "0")}`));
      }

      // summary mode retains explicit 50-item sample cap
      const summaryRes = runSrsTrace(repo, { mode: "summary" }, cfg);
      assert.match(summaryRes.stdout, new RegExp(`## Uncovered Sample \\(${Math.min(total, 50)} / ${total}\\)`));
    } finally {
      fs.rmSync(repo, { recursive: true, force: true });
    }
  }

  // 2. Non-git directory surfaces git ls-files error instead of empty array
  const nonGitDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-trace-nongit-"));
  try {
    fs.mkdirSync(path.join(nonGitDir, "req", "docs"), { recursive: true });
    fs.writeFileSync(path.join(nonGitDir, "req", "docs", "REQUIREMENTS.md"), "# SRS\n- **REQ-001**: System MUST work.\n", "utf8");
    const cfg = getDefaultConfig(nonGitDir);
    cfg["docs-dir"] = "req/docs";
    assert.throws(() => runSrsTrace(nonGitDir, { mode: "summary" }, cfg), /git ls-files/);
  } finally {
    fs.rmSync(nonGitDir, { recursive: true, force: true });
  }

  // 3. Spaces and Unicode filenames collected cleanly via git ls-files -z, and unreadable files surface errors
  const uniRepo = createTempGitRepo("pi-usereq-trace-unicode-");
  try {
    fs.mkdirSync(path.join(uniRepo, "req", "docs"), { recursive: true });
    fs.mkdirSync(path.join(uniRepo, "src"), { recursive: true });
    fs.mkdirSync(path.join(uniRepo, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(uniRepo, "req", "docs", "REQUIREMENTS.md"),
      "# SRS\n- **REQ-001**: System MUST handle spaces.\n- **REQ-002**: System MUST handle Unicode.\n",
      "utf8",
    );
    const spaceFile = path.join(uniRepo, "src", "my module.ts");
    const unicodeFile = path.join(uniRepo, "src", "café_日本語.ts");
    fs.writeFileSync(spaceFile, "/**\n * @brief Space file.\n * @satisfies REQ-001\n */\nexport function f1(): void {}\n", "utf8");
    fs.writeFileSync(unicodeFile, "/**\n * @brief Unicode file.\n * @satisfies REQ-002\n */\nexport function f2(): void {}\n", "utf8");
    const testFile = path.join(uniRepo, "tests", "uni.test.ts");
    fs.writeFileSync(testFile, "// covers REQ-001 and REQ-002\n", "utf8");

    const collected = collectSourceFiles(["src"], uniRepo);
    assert.ok(collected.includes(spaceFile));
    assert.ok(collected.includes(unicodeFile));

    const cfg = getDefaultConfig(uniRepo);
    cfg["docs-dir"] = "req/docs";
    cfg["src-dir"] = ["src"];
    cfg["tests-dir"] = "tests";

    const traceRes = runSrsTrace(uniRepo, { mode: "summary" }, cfg);
    assert.match(traceRes.stdout, /Mapped in `src\/`: 2/);
    assert.match(traceRes.stdout, /Referenced in `tests\/`: 2/);

    if (process.getuid?.() !== 0) {
      fs.chmodSync(testFile, 0o000);
      try {
        assert.throws(() => runSrsTrace(uniRepo, { mode: "summary" }, cfg), /failed to read test file/);
      } finally {
        fs.chmodSync(testFile, 0o644);
      }

      fs.chmodSync(spaceFile, 0o000);
      try {
        assert.throws(() => runSrsTrace(uniRepo, { mode: "summary" }, cfg), /failed to scan source file/);
      } finally {
        fs.chmodSync(spaceFile, 0o644);
      }
    }
  } finally {
    fs.rmSync(uniRepo, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies Python unittest auto-detection without pyproject.toml, shell-safe quoted command tokenization, req-verification registration/legacy adoption, and neutral no-source placeholders.
 * @satisfies REQ-622, REQ-736, REQ-971, REQ-978, REQ-979
 */
test("Wave 4 U-C5 + U-NEW-5: Python unittest detection, quoted arg tokenization, req-verification tool & neutral placeholders", async () => {
  const { tokenizeCommandArgs } = await import("../src/core/srs-tools.js");
  const { normalizeEnabledPiUsereqTools, PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES } = await import("../src/core/pi-usereq-tools.js");
  const { NO_SOURCE_REFERENCES_PLACEHOLDER } = await import("../src/core/source-presence.js");

  // 1. Quoted argument tokenizer (single quotes, double quotes, escapes, unterminated quote)
  assert.deepEqual(tokenizeCommandArgs(`node -e "console.log('hello world')"`), ["node", "-e", "console.log('hello world')"]);
  assert.deepEqual(tokenizeCommandArgs(`pytest -k 'alpha or beta'`), ["pytest", "-k", "alpha or beta"]);
  assert.deepEqual(tokenizeCommandArgs(`cmd --flag="a b" plain\\ arg`), ["cmd", "--flag=a b", "plain arg"]);
  assert.throws(() => tokenizeCommandArgs(`node -e "unterminated`), /unterminated double quote/);

  // 2. Python unittest auto-detection without pyproject.toml/pytest.ini (PI-Prompts layout)
  const pyRepo = createTempGitRepo("pi-usereq-py-unittest-");
  try {
    fs.mkdirSync(path.join(pyRepo, "tests"), { recursive: true });
    fs.writeFileSync(
      path.join(pyRepo, "tests", "test_sample.py"),
      "import unittest\nclass SampleTest(unittest.TestCase):\n    def test_ok(self):\n        self.assertEqual(1 + 1, 2)\n",
      "utf8",
    );
    const pyRes = runProjectTests(pyRepo, {});
    assert.equal(pyRes.code, 0, pyRes.stdout);
    assert.match(pyRes.stdout, /# Test Execution: PASS/);
    assert.match(pyRes.stdout, /-m unittest discover/);
  } finally {
    fs.rmSync(pyRepo, { recursive: true, force: true });
  }

  // 3. req-verification tool in default inventory + legacy 16-custom-tool default upgrade adoption
  assert.ok(PI_USEREQ_CUSTOM_TOOL_NAMES.includes("req-verification"));
  const legacy16Defaults = [
    "req-files-tokens", "req-files-summarize", "req-files-compress", "req-files-search",
    "req-summarize", "req-references", "req-compress", "req-result-json-validator",
    "req-search", "req-tokens", "req-files-static-check", "req-static-check",
    "req-srs-lookup", "req-trace", "req-srs-lint", "req-test",
    "read", "bash", "powershell", "edit", "write", "grep", "find", "ls", "codemode",
  ];
  assert.deepEqual(normalizeEnabledPiUsereqTools(legacy16Defaults), [...PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES]);
  // Custom user exclusion stays preserved verbatim (REQ-979)
  assert.deepEqual(normalizeEnabledPiUsereqTools(["req-trace", "read"]), ["req-trace", "read"]);

  // 4. Neutral no-source placeholders contain NO <system_directive> or DEPRECATED markers
  assert.equal(NO_SOURCE_REFERENCES_PLACEHOLDER.includes("<system_directive>"), false);
  assert.equal(NO_SOURCE_REFERENCES_PLACEHOLDER.includes("DEPRECATED"), false);
  assert.equal(NO_SOURCE_STATIC_CHECK_RESULT.includes("<system_directive>"), false);
  assert.equal(NO_SOURCE_STATIC_CHECK_RESULT.includes("DEPRECATED"), false);
  assert.equal(NO_SOURCE_WORKFLOW_PLACEHOLDER.includes("<system_directive>"), false);
});
