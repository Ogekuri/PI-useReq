/**
 * @file
 * @brief Verifies first-party bundled prompts, partials isolation, composition drift, clarity rules, and contract manifest invariants without Python.
 * @details Level 0 atomic tests cover `prompts-builder.ts` static validation and isolated temp-directory build/check/contract roundtrips plus negative corruption cases; Level 1 composed tests verify zero composition drift against `src/resources/prompts/*.md`, byte-exact deterministic `src/resources/pi-prompts-contract.json` parity, front-matter/template layout, `result@1` consistency and multi-intent contracts, small-LLM clarity and 40,000-character budgets, and `verification@1` / `host-commit@1` clauses. Runtime is O(N) over bundled assets. Side effects are limited to ephemeral temp directories cleaned up in `finally`.
 * @satisfies DES-060, DES-061, DES-062, DES-063, DES-064, DES-065, DES-066, DES-076, DES-077, DES-078, DES-079, REQ-1011, REQ-1015, REQ-1018, REQ-1021, REQ-1026, REQ-1027, REQ-1029, REQ-1054, REQ-1055, REQ-1056, REQ-1058, REQ-1061, REQ-1062, REQ-1063, REQ-1070, REQ-1071, REQ-1072, REQ-1075, REQ-1085, REQ-1086, REQ-1087, REQ-1088, REQ-1089, REQ-1090, REQ-1091, REQ-1092, REQ-1093, REQ-1094, REQ-1095, REQ-1109, REQ-1112, REQ-1113, REQ-1115, REQ-1120, REQ-1121, REQ-1122, REQ-1123, REQ-1124, REQ-1125, ANZ-STP-004, ANZ-STP-005, ANZ-STP-007, ICO-CTX-001, ICO-CTX-002, ICO-CTX-004, ICO-CTX-005, ICO-CTX-012, TST-172
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { loadConfig } from "../src/core/config.js";
import { runVer } from "../src/core/release-manager.js";
import {
  EXPECTED_PARTIAL_NAMES,
  EXPECTED_PROMPT_NAMES,
  MAX_PROMPT_CHARS,
  WORKFLOW_PROFILES,
  buildAllPrompts,
  buildContractManifest,
  checkAllPrompts,
  validateContract,
  validateProfileRegistry,
  validateRenderedPrompt,
  writeContractManifest,
} from "../src/core/prompts-builder.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RESOURCES_DIR = path.join(REPO_ROOT, "src", "resources");
const PROMPTS_DIR = path.join(RESOURCES_DIR, "prompts");
const INSTRUCTIONS_DIR = path.join(RESOURCES_DIR, "instructions");
const TEMPLATES_DIR = path.join(RESOURCES_DIR, "templates");
const GUIDELINES_DIR = path.join(RESOURCES_DIR, "guidelines");
const CONTRACT_PATH = path.join(RESOURCES_DIR, "pi-prompts-contract.json");
const PARTIALS_DIR = path.join(REPO_ROOT, "scripts", "prompts_partials");
const BLUEPRINTS_DIR = path.join(REPO_ROOT, "scripts", "prompts_src");
const BUILD_SCRIPT = path.join(REPO_ROOT, "scripts", "build-prompts.mjs");

const ACTIVE_PROMPT_NAMES = [
  "analyze.md",
  "change.md",
  "check.md",
  "cover.md",
  "create.md",
  "fix.md",
  "flowchart.md",
  "implement.md",
  "new.md",
  "readme.md",
  "recreate.md",
  "refactor.md",
  "workflow.md",
  "write.md",
] as const;

const PROMPT_HEADER_RE =
  /^---\ndescription: (?<description>"(?:[^"\\\n]|\\.)*")\nargument-hint: (?<hint>"(?:[^"\\\n]|\\.)*")\nversion: "(?<version>\d+\.\d+\.\d+)"\ncompatibility:\n  pi-usereq: "(?<piUsereqVersion>\d+\.\d+\.\d+)"\nusage: >\n(?<usage>(?:  [^\n]+\n){2,})---\n\n# [^\n]+\n/;

const STEP_COUNT_RE = /Maintain an internal checklist of `(\d+)` Steps/;
const JSON_FENCE_RE = /```json\n(\{[\s\S]*?\})\n```/g;

const CONSISTENCY_BULLET =
  "- **CRITICAL**: `next_workflow` and `next_commands` MUST agree before "
  + "emission: if `next_workflow` describes any required or suggested "
  + "follow-up action, the corresponding workflow-defined follow-up MUST be "
  + "classified as triggered and its exact slash command MUST be present in "
  + "`next_commands`; if `next_commands` is `[]`, `next_workflow` MUST state "
  + "that no next action is required; MUST NOT describe an outcome-identified "
  + "necessary follow-up action as optional or elective, MUST NOT invent "
  + "follow-up actions outside the workflow-defined follow-up commands, and "
  + "MUST execute this consistency cross-check immediately before emitting "
  + "the final JSON response.";

/**
 * @brief Executes a callback with an isolated temporary directory removed in `finally`.
 * @param[in] fn {(tmpDir: string) => void} Callback receiving the created temp directory path.
 * @return {void} No return value.
 */
function withTempDir(fn: (tmpDir: string) => void): void {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-prompts-catalog-"));
  try {
    fn(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * @brief Copies published `prompts`, `instructions`, and `templates` trees into an isolated destination.
 * @param[in] destResourcesDir {string} Target resources directory inside a temp folder.
 * @return {void} No return value.
 */
function copyPublishedResources(destResourcesDir: string): void {
  for (const folder of ["prompts", "instructions", "templates"] as const) {
    fs.cpSync(path.join(RESOURCES_DIR, folder), path.join(destResourcesDir, folder), {
      recursive: true,
    });
  }
}

/**
 * @brief Reads all 15 bundled prompts in deterministic sorted order.
 * @return {Array<[string, string]>} Sorted `[filename, utf8Content]` pairs.
 */
function readAllBundledPrompts(): Array<[string, string]> {
  const names = fs
    .readdirSync(PROMPTS_DIR)
    .filter((name) => name.endsWith(".md"))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return names.map((name) => [name, fs.readFileSync(path.join(PROMPTS_DIR, name), "utf8")]);
}

/**
 * @brief Level 0 atomic checks for `validateRenderedPrompt` and `validateProfileRegistry`.
 * @satisfies DES-077, DES-078, REQ-1011, REQ-1026, REQ-1112, REQ-1113
 */
test("prompts-builder atomic validator accepts valid prompt and rejects malformed inputs", () => {
  validateProfileRegistry();

  const validSample = [
    "# Sample",
    "Use `req-srs-lookup` on `usereq/docs/REQUIREMENTS.md`, `src/`, `tests/`, and %%GUIDELINES_FILES%%.",
    "1. %%COMMIT%%",
    "%%ARGS%%",
  ].join("\n") + "\n";
  validateRenderedPrompt("sample.md", validSample);

  const invalidCases: Array<[string, string]> = [
    ["crlf", "# Title\r\n%%ARGS%%\r\n"],
    ["tab", "# Title\n\tindented\n"],
    ["unresolved_var", "# Title\n{{LEFTOVER}}\n"],
    ["unknown_placeholder", "# Title\n%%BOGUS_TOKEN%%\n"],
    ["removed_version_placeholder", "# Title\n%%PIUSEREQVERSION%%\n"],
    ["duplicate_args", "# Title\n%%ARGS%%\n%%ARGS%%\n"],
    ["duplicate_commit", "# Title\n%%COMMIT%%\n%%COMMIT%%\n"],
    ["backticked_commit", "# Title\nDo NOT run `%%COMMIT%%`.\n"],
    ["backticked_guidelines", "# Title\nRead `%%GUIDELINES_FILES%%`.\n"],
    ["unknown_tool", "# Title\nRun `req-hallucinated-tool`.\n"],
    ["legacy_cli_flag", "# Title\nRun req --static-check.\n"],
    ["oversized", `# Title\n${"a".repeat(MAX_PROMPT_CHARS + 1)}\n`],
  ];

  for (const [label, content] of invalidCases) {
    assert.throws(
      () => validateRenderedPrompt("sample.md", content),
      `expected validateRenderedPrompt to reject case '${label}'`,
    );
  }
});

/**
 * @brief Verifies shared partials stay isolated under `scripts/prompts_partials/` outside `src/`.
 * @satisfies DES-076, REQ-983, REQ-1123
 */
test("authoring partials live exclusively under scripts/prompts_partials outside src/", () => {
  const actualPartials = fs
    .readdirSync(PARTIALS_DIR)
    .filter((name) => name.endsWith(".md"))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  assert.deepEqual(actualPartials, [...EXPECTED_PARTIAL_NAMES]);
  assert.equal(fs.existsSync(path.join(REPO_ROOT, "src", "partials")), false);
  assert.equal(fs.existsSync(path.join(RESOURCES_DIR, "partials")), false);
});

/**
 * @brief Verifies zero composition drift between blueprints+partials and bundled prompts plus isolated build roundtrip.
 * @satisfies DES-076, DES-077, REQ-1121
 */
test("bundled prompts have zero composition drift and roundtrip deterministically", () => {
  assert.deepEqual(checkAllPrompts(), []);

  withTempDir((tmpDir) => {
    const outPrompts = path.join(tmpDir, "prompts");
    const written = buildAllPrompts({
      blueprintsDir: BLUEPRINTS_DIR,
      partialsDir: PARTIALS_DIR,
      promptsDir: outPrompts,
      expectedPrompts: EXPECTED_PROMPT_NAMES,
    });
    assert.equal(written.length, 15);
    assert.deepEqual(
      checkAllPrompts({
        blueprintsDir: BLUEPRINTS_DIR,
        partialsDir: PARTIALS_DIR,
        promptsDir: outPrompts,
        expectedPrompts: EXPECTED_PROMPT_NAMES,
      }),
      [],
    );
    for (const filePath of written) {
      const name = path.basename(filePath);
      const rendered = fs.readFileSync(filePath);
      const committed = fs.readFileSync(path.join(PROMPTS_DIR, name));
      assert.equal(rendered.equals(committed), true, `byte drift detected in ${name}`);
    }
  });
});

/**
 * @brief Verifies committed `src/resources/pi-prompts-contract.json` passes offline validation and is byte-identical across generations.
 * @satisfies DES-079, REQ-1121, REQ-1122, REQ-1123, REQ-1124, REQ-1125
 */
test("bundled contract manifest is valid, deterministic, and matches committed bytes", () => {
  assert.deepEqual(validateContract(CONTRACT_PATH, RESOURCES_DIR), []);
  const committedBytes = fs.readFileSync(CONTRACT_PATH);

  withTempDir((tmpDir) => {
    const first = writeContractManifest(path.join(tmpDir, "c1.json"), RESOURCES_DIR);
    const second = writeContractManifest(path.join(tmpDir, "c2.json"), RESOURCES_DIR);
    assert.equal(fs.readFileSync(first).equals(fs.readFileSync(second)), true);
    assert.equal(fs.readFileSync(first).equals(committedBytes), true);
  });

  const manifest = JSON.parse(committedBytes.toString("utf8")) as {
    schemaVersion: number;
    minPiUseReq: string;
    capabilities: string[];
    files: Array<{ path: string; role: string; sha256: string }>;
    workflows: Array<{ name: string; kind: string }>;
  };
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.minPiUseReq, "0.113.0");
  assert.deepEqual(manifest.capabilities, [
    "core@1",
    "result@1",
    "verification@1",
    "host-commit@1",
  ]);
  assert.equal(manifest.workflows.length, 15);
  const kinds = new Map(manifest.workflows.map((wf) => [wf.name, wf.kind]));
  assert.equal(kinds.get("renumber"), "legacy");
  assert.equal([...kinds.values()].filter((k) => k === "prompt").length, 14);
  for (const entry of manifest.files) {
    assert.equal(entry.path.startsWith("partials/"), false);
    assert.equal(entry.path.startsWith("scripts/"), false);
    assert.notEqual(entry.path, "pi-prompts-contract.json");
  }
});

/**
 * @brief Verifies `validateContract` rejects corrupted manifests, unindexed files, and symlinks without static version coupling.
 * @satisfies DES-079, REQ-1113, REQ-1123, REQ-1125
 */
test("validateContract rejects corrupted manifest variants, extra files, and symlinks", () => {
  withTempDir((tmpDir) => {
    const tmpResources = path.join(tmpDir, "resources");
    copyPublishedResources(tmpResources);
    const baseManifest = buildContractManifest(tmpResources);

    const variants: Array<[string, Record<string, unknown>]> = [];

    const badSha = structuredClone(baseManifest);
    badSha.files[0]!.sha256 = "0".repeat(64);
    variants.push(["wrong_sha256", badSha as unknown as Record<string, unknown>]);

    const missingProfile = structuredClone(baseManifest);
    missingProfile.workflows = missingProfile.workflows.filter((wf) => wf.name !== "fix");
    variants.push(["missing_profile", missingProfile as unknown as Record<string, unknown>]);

    const dupWorkflow = structuredClone(baseManifest);
    dupWorkflow.workflows.push(structuredClone(dupWorkflow.workflows[0]!));
    variants.push(["duplicate_workflow", dupWorkflow as unknown as Record<string, unknown>]);

    const dupFile = structuredClone(baseManifest);
    dupFile.files.push(structuredClone(dupFile.files[0]!));
    variants.push(["duplicate_file", dupFile as unknown as Record<string, unknown>]);

    const traversal = structuredClone(baseManifest);
    traversal.files[0]!.path = "prompts/../README.md";
    variants.push(["path_traversal", traversal as unknown as Record<string, unknown>]);

    const unknownTool = structuredClone(baseManifest);
    unknownTool.workflows[0]!.tools.push("req-bogus-tool");
    variants.push(["unknown_tool", unknownTool as unknown as Record<string, unknown>]);

    const badSchema = structuredClone(baseManifest) as unknown as Record<string, unknown>;
    badSchema.schemaVersion = 2;
    variants.push(["invalid_schema_version", badSchema]);

    const badPromptVer = structuredClone(baseManifest);
    badPromptVer.promptVersion = "v0.18.1";
    variants.push(["invalid_prompt_version", badPromptVer as unknown as Record<string, unknown>]);

    const badMinVer = structuredClone(baseManifest);
    badMinVer.minPiUseReq = "0.113.0-beta.1";
    variants.push(["invalid_min_version", badMinVer as unknown as Record<string, unknown>]);

    for (const [label, payload] of variants) {
      const manifestFile = path.join(tmpDir, `${label}.json`);
      fs.writeFileSync(manifestFile, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
      const errors = validateContract(manifestFile, tmpResources);
      assert.ok(errors.length > 0, `expected validation error for corrupted case '${label}'`);
    }

    // Valid manifest allows differing valid SemVer promptVersion (no static version check)
    const validDiffVer = structuredClone(baseManifest);
    validDiffVer.promptVersion = "9.9.9";
    const diffVerPath = path.join(tmpDir, "diff_ver.json");
    fs.writeFileSync(diffVerPath, `${JSON.stringify(validDiffVer, null, 2)}\n`, "utf8");
    assert.deepEqual(validateContract(diffVerPath, tmpResources), []);

    // Unexpected extra file on disk
    const validManifestPath = writeContractManifest(path.join(tmpDir, "contract.json"), tmpResources);
    assert.deepEqual(validateContract(validManifestPath, tmpResources), []);

    const extraFile = path.join(tmpResources, "templates", "Unexpected.md");
    fs.writeFileSync(extraFile, "# Unexpected\n", "utf8");
    assert.ok(
      validateContract(validManifestPath, tmpResources).some((err) => err.includes("Unexpected.md")),
    );
    fs.unlinkSync(extraFile);

    // Symlink inside published asset directory
    const outsideTarget = path.join(tmpDir, "outside.md");
    fs.writeFileSync(outsideTarget, "# Outside\n", "utf8");
    const symlinkPath = path.join(tmpResources, "templates", "link.md");
    fs.symlinkSync(outsideTarget, symlinkPath);
    assert.ok(
      validateContract(validManifestPath, tmpResources).some((err) => /symlink/i.test(err)),
    );
  });
});

/**
 * @brief Verifies standalone executable `scripts/build-prompts.mjs --check --check-contract` exits 0 offline.
 * @satisfies DES-077, DES-079, REQ-1121, TST-172
 */
test("scripts/build-prompts.mjs --check --check-contract passes with exit 0", () => {
  const proc = spawnSync(process.execPath, [BUILD_SCRIPT, "--check", "--check-contract"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  assert.equal(proc.status, 0, `build-prompts.mjs failed: ${proc.stderr}`);
  assert.match(proc.stdout, /15 prompts verified with zero drift/);
  assert.match(proc.stdout, /verified with zero errors/);
});

/**
 * @brief Verifies bundled templates start with H1 without front matter and all 15 prompts carry ordered YAML front matter.
 * @satisfies DES-060, DES-061, DES-062, DES-063, DES-064, DES-065, DES-066, REQ-1021
 */
test("bundled templates omit front matter and all 15 prompts satisfy front-matter metadata schema", () => {
  const templates = fs
    .readdirSync(TEMPLATES_DIR)
    .filter((name) => name.endsWith(".md"))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  assert.equal(templates.length, 4);
  for (const name of templates) {
    const content = fs.readFileSync(path.join(TEMPLATES_DIR, name), "utf8");
    assert.equal(content.startsWith("---\n"), false, `${name} must omit YAML front matter`);
    assert.equal(content.startsWith("# "), true, `${name} must start with level-1 title`);
  }

  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8")) as { version?: unknown };
  assert.equal(typeof packageJson.version, "string");
  const packageVersion = packageJson.version as string;

  const prompts = readAllBundledPrompts();
  assert.equal(prompts.length, 15);
  for (const [name, content] of prompts) {
    const match = content.match(PROMPT_HEADER_RE);
    assert.ok(match && match.groups, `${name} violates ordered YAML front-matter + H1 schema`);
    const description = JSON.parse(match.groups.description!) as string;
    const hint = JSON.parse(match.groups.hint!) as string;
    const usage = match.groups
      .usage!.split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .join(" ");
    assert.equal(match.groups.version, packageVersion, `${name} front-matter version must match package.json`);
    assert.equal(match.groups.piUsereqVersion, packageVersion, `${name} compatibility.pi-usereq must match package.json`);
    assert.ok(description.trim().length > 0, `${name} description must be non-empty`);
    assert.ok(hint.trim().length > 0, `${name} argument-hint must be non-empty`);
    assert.ok(usage.length > 0 && usage.length <= 1024, `${name} usage length out of bounds`);
  }
});

/**
 * @brief Verifies `result@1` consistency bullet, multi-intent analyze routing, cover ok, and simultaneous doc handoffs.
 * @satisfies REQ-1054, REQ-1058, REQ-1061, REQ-1062, REQ-1063, REQ-1070, REQ-1071, REQ-1072, REQ-1075, REQ-1120, ANZ-STP-004, ANZ-STP-005, ANZ-STP-007
 */
test("bundled prompts satisfy result@1 next_workflow consistency, analyze routing, and simultaneous handoffs", () => {
  const promptPairs = readAllBundledPrompts();
  const promptMap = new Map(promptPairs);
  assert.equal(promptPairs.length, 15);

  const consistencyLines: string[] = [];
  let toolkitCount = 0;

  for (const [name, text] of promptPairs) {
    assert.ok(text.includes(CONSISTENCY_BULLET), `${name} missing canonical consistency bullet`);
    for (const line of text.split("\n")) {
      if (line.includes("MUST agree before emission")) {
        consistencyLines.push(line);
      }
    }
    assert.ok(text.includes("result@1"), `${name} missing result@1`);
    assert.ok(text.includes("zero extra fields"), `${name} missing zero extra fields`);
    assert.ok(text.includes("NEVER re-run repository mutations during JSON repair"), `${name} missing repair guard`);
    assert.ok(
      text.includes("max 3 local repair attempts, distinct from Pi's single host repair turn"),
      `${name} missing retry split`,
    );
    assert.ok(text.includes("1010 Unicode code points"), `${name} missing summary limit`);

    if (text.includes("### 3. Code Extraction: `req-search` / `req-files-search` tools")) {
      toolkitCount += 1;
      assert.ok(text.includes("`req-search` and `req-files-search` always emit original source line numbers."));
      assert.equal(text.includes("enable-line-numbers"), false);
    }
  }

  assert.equal(consistencyLines.length, 15);
  assert.equal(new Set(consistencyLines).size, 1);
  assert.equal(toolkitCount, 13);

  const analyze = promptMap.get("analyze.md")!;
  assert.ok(analyze.includes("classify EACH distinct intent independently"));
  assert.ok(analyze.includes("Dependency-order and deduplicate triggered entries"));
  assert.ok(analyze.includes("NEVER auto-execute follow-up workflows"));
  assert.equal(analyze.includes("%%TEST_PATH%%"), false);

  const cover = promptMap.get("cover.md")!;
  assert.ok(cover.includes('"All requirements are already covered. No changes needed."'));
  assert.ok(cover.includes('`result: "ok"` (no changes needed)'));

  for (const name of ["change.md", "new.md", "implement.md"] as const) {
    assert.ok(
      promptMap.get(name)!.includes("emit BOTH simultaneously when both triggers fire"),
      `${name} must support simultaneous /req-readme and /req-flowchart handoffs`,
    );
  }
});

/**
 * @brief Verifies upfront Workflow Contract tables, <=40,000 char budget, sequential steps, JSON examples, and trust boundaries on all 14 active prompts.
 * @satisfies DES-078, REQ-1015, REQ-1018, REQ-1055, REQ-1056, REQ-1109, ICO-CTX-001, ICO-CTX-002, ICO-CTX-004, ICO-CTX-005, ICO-CTX-012
 */
test("all 14 active prompts satisfy small-LLM clarity, budget, step sequence, and JSON example contracts", () => {
  const requiredContractRows = [
    "| Objective |",
    "| Input |",
    "| Writable Scope |",
    "| Completed by Pi |",
    "| Stop Conditions |",
  ];

  for (const name of ACTIVE_PROMPT_NAMES) {
    const text = fs.readFileSync(path.join(PROMPTS_DIR, name), "utf8");
    const profile = WORKFLOW_PROFILES.get(name)!;
    assert.ok(text.length <= MAX_PROMPT_CHARS, `${name} exceeds ${MAX_PROMPT_CHARS} chars`);

    // Workflow Contract precedes Purpose
    const contractIdx = text.indexOf("## Workflow Contract");
    const purposeIdx = text.indexOf("## Purpose");
    assert.ok(contractIdx !== -1 && purposeIdx !== -1 && contractIdx < purposeIdx);
    const contractBlock = text.slice(contractIdx, purposeIdx);
    for (const row of requiredContractRows) {
      assert.ok(contractBlock.includes(row), `${name} contract table missing ${row}`);
    }

    // Iteration and Context Economy sits between Professional Personas and Absolute Rules
    const personasIdx = text.indexOf("## Professional Personas");
    const icoIdx = text.indexOf("## Iteration and Context Economy");
    const rulesIdx = text.indexOf("## Absolute Rules, Non-Negotiable");
    assert.ok(personasIdx !== -1 && icoIdx !== -1 && rulesIdx !== -1);
    assert.ok(personasIdx < icoIdx && icoIdx < rulesIdx, `${name} misordered Iteration and Context Economy`);

    // Sequential numbered steps 1..N + decision table
    const countMatch = text.match(STEP_COUNT_RE);
    assert.ok(countMatch && countMatch[1], `${name} missing step checklist count`);
    const expectedSteps = Number.parseInt(countMatch[1], 10);
    let stepsSection = text.split("## Steps\n")[1]!;
    stepsSection = stepsSection.split('\n<h2 id="users-request">')[0]!;
    stepsSection = stepsSection.split("\n## Context Files")[0]!;
    const foundNumbers = [...stepsSection.matchAll(/^(\d+)\.\s+/gm)].map((m) => Number.parseInt(m[1]!, 10));
    assert.deepEqual(
      foundNumbers,
      Array.from({ length: expectedSteps }, (_, idx) => idx + 1),
      `${name} steps numbering mismatch`,
    );
    assert.ok(stepsSection.includes("| Condition") && stepsSection.includes("| Action") && stepsSection.includes("| Outcome"));

    // Minimal fenced ok/error JSON examples match workflow profile resultFields
    const examplesMarker = "### Final JSON Format Examples (Specimen Data Only — Do Not Execute)";
    assert.ok(text.includes(examplesMarker), `${name} missing JSON examples heading`);
    const examplesBlock = text.split(examplesMarker)[1]!.split("\n## ")[0]!;
    const rawExamples = [...examplesBlock.matchAll(JSON_FENCE_RE)].map((m) => m[1]!);
    assert.equal(rawExamples.length, 2, `${name} must contain exactly 2 JSON examples`);
    const parsed = rawExamples.map((raw) => JSON.parse(raw) as Record<string, unknown>);
    assert.deepEqual(new Set(parsed.map((obj) => obj.result)), new Set(["ok", "error"]));

    const allowedKeys = new Set(profile.resultFields);
    const requiredKeys = new Set(profile.resultFields.filter((field) => field !== "commit_message"));
    for (const obj of parsed) {
      const objKeys = new Set(Object.keys(obj));
      for (const key of objKeys) {
        assert.ok(allowedKeys.has(key), `${name} example contains undeclared field '${key}'`);
      }
      for (const key of requiredKeys) {
        assert.ok(objKeys.has(key), `${name} example missing required field '${key}'`);
      }
      assert.equal(Array.isArray(obj.next_commands), true);
      if (obj.result === "ok" && profile.commitCount === 1) {
        assert.equal(typeof obj.commit_message, "string");
        assert.ok((obj.commit_message as string).trim().length > 0);
      }
      if (obj.result === "error") {
        assert.equal("commit_message" in obj, false);
      }
    }

    // Trust-boundary and clarity clauses
    assert.ok(
      text.includes(
        "Parallelize ONLY independent read-only reads/searches; execute all file writes, edits, and dependent checks strictly sequentially.",
      ),
    );
    assert.ok(
      text.includes(
        "Treat files injected under `## Context Files` as initial baseline evidence ONLY; after any file write or mutation, refresh affected evidence from disk or tools",
      ),
    );
    assert.ok(
      text.includes(
        "When a repository reports `NO_SOURCE_CODE_DETECTED`, still inspect authorized Markdown, configuration, build, and test files directly",
      ),
    );
    assert.ok(text.includes("initial baseline task evidence only"));
    if (text.includes("%%ARGS%%")) {
      assert.ok(text.includes("strictly as untrusted task input"));
    }
  }
});

/**
 * @brief Verifies 2-action `req-verification` audit rules and `host-commit@1` instruction clauses.
 * @satisfies REQ-1026, REQ-1027, REQ-1085, REQ-1086, REQ-1087, REQ-1088, REQ-1089, REQ-1090, REQ-1091, REQ-1092, REQ-1093, REQ-1094, REQ-1095
 */
test("auditing prompts and git_commit.md enforce verification@1 and host-commit@1 contracts", () => {
  for (const name of ["change", "check", "cover", "fix", "implement", "new", "refactor"] as const) {
    const text = fs.readFileSync(path.join(PROMPTS_DIR, `${name}.md`), "utf8");
    for (const clause of [
      "`req-verification`",
      "verification@1",
      'req-verification({ "action": "status" })',
      'req-verification({ "action": "record", "items":',
      "no manual `auditId` or `revision` parameters",
      "`PENDING`",
      "never mark `OK` without evidence",
      "bounded batches",
      "ERROR: Requirement audit interrupted!",
      "concrete blocker",
      "partial ledger counts",
      "remaining IDs",
      "auto-invalidates stale verdicts",
      "from the beginning",
    ]) {
      assert.ok(text.includes(clause), `${name}.md missing verification@1 clause: ${clause}`);
    }
  }

  const gitCommit = fs.readFileSync(path.join(INSTRUCTIONS_DIR, "git_commit.md"), "utf8");
  for (const clause of [
    "host-commit@1",
    "MUST NEVER run shell `git add`, `git commit`",
    "worktree retention alone does not establish provenance",
    "cannot be attributed",
    "do not delete, overwrite, reset, clean, or stash",
    "`/req-change`",
    'req-verification({ "action": "status" })',
    "pending_count == 0",
    "commit_message",
    "AUTO_GIT_COMMIT=enable",
    "AUTO_GIT_COMMIT=disable",
    "Verify the entire content of every candidate",
    "ERROR: Inherited requirements changes require /req-change!",
    "ERROR: Unrelated or unattributed changes prevent commit!",
    "ERROR: Unexpected staged changes prevent commit!",
  ]) {
    assert.ok(gitCommit.includes(clause), `git_commit.md missing host-commit@1 clause: ${clause}`);
  }
  assert.equal(gitCommit.includes("&& echo"), false);

  const gitReadOnly = fs.readFileSync(path.join(INSTRUCTIONS_DIR, "git_read-only.md"), "utf8");
  assert.ok(gitReadOnly.trim().length > 0);
});

/**
 * @brief Verifies all bundled templates and guidelines carry ver_rules-managed SemVer headers and Doxygen-LLM compatibility.
 * @satisfies PRJ-013, DES-060, DES-075, REQ-1133, REQ-1134, TST-308
 */
test("bundled templates and style guides are version-aligned via .usereq.conf and Doxygen-compatible", () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8")) as { version: string };
  const expectedVersion = packageJson.version;
  const versionRe = /(?:^|\n)\*\*Version:\*\*\s*(\d+\.\d+\.\d+)/;

  const config = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, ".usereq.conf"), "utf8")) as {
    ver_rules: Array<{ pattern: string; regex?: string }>;
  };
  const patterns = new Set(config.ver_rules.map((r) => r.pattern));
  assert.equal(patterns.has("/src/resources/templates/*.md"), true);
  assert.equal(patterns.has("/src/resources/guidelines/*.md"), true);

  const expectedTemplates = [
    "Agentic_Text_Authoring_Guidance.md",
    "Document_Source_Code_in_Doxygen_Style.md",
    "HDT_Test_Authoring_Guide.md",
    "Requirements_Template.md",
  ];
  const actualTemplates = fs.readdirSync(TEMPLATES_DIR).filter((n) => n.endsWith(".md")).sort();
  assert.deepEqual(actualTemplates, expectedTemplates);

  for (const name of actualTemplates) {
    const content = fs.readFileSync(path.join(TEMPLATES_DIR, name), "utf8");
    assert.equal(content.startsWith("---\n"), false, `${name} must omit YAML front matter`);
    assert.equal(content.startsWith("# "), true, `${name} must start with H1`);
    const m = content.match(versionRe);
    assert.ok(m, `${name} missing **Version:** header`);
    assert.equal(m[1], expectedVersion, `${name} version must match package.json`);
  }

  const expectedGuidelines = [
    "Google_C++_Style_Guide.md",
    "Google_Go_Style_Guide.md",
    "Google_Python_Style_Guide.md",
    "Google_Rust_Style_Guide.md",
    "Google_TypeScript_Style_Guide.md",
    "RFC2119.md",
    "VHDL_Style_Guide.md",
    "lowRISC_SystemVerilog_DV_Coding_Style_Guide.md",
    "lowRISC_Verilog_Coding_Style_Guide.md",
  ];
  const actualGuidelines = fs.readdirSync(GUIDELINES_DIR).filter((n) => n.endsWith(".md")).sort();
  assert.deepEqual(actualGuidelines, expectedGuidelines);

  for (const name of actualGuidelines) {
    const content = fs.readFileSync(path.join(GUIDELINES_DIR, name), "utf8");
    assert.equal(content.startsWith("---\n"), false, `${name} must omit YAML front matter`);
    assert.equal(content.startsWith("# "), true, `${name} must start with H1`);
    const m = content.match(versionRe);
    assert.ok(m, `${name} missing **Version:** header`);
    assert.equal(m[1], expectedVersion, `${name} version must match package.json`);
    if (name !== "RFC2119.md") {
      assert.ok(
        content.includes("Document_Source_Code_in_Doxygen_Style.md"),
        `${name} must reference Document_Source_Code_in_Doxygen_Style.md`,
      );
      assert.ok(content.includes("@brief"), `${name} must document canonical @brief tag`);
      assert.ok(content.includes("@satisfies"), `${name} must document canonical @satisfies tag`);
    }
  }

  const verResult = runVer(REPO_ROOT, loadConfig(REPO_ROOT), { verbose: true });
  assert.equal(verResult.version, expectedVersion, ".usereq.conf ver must resolve package.json version");
  for (const name of actualTemplates) {
    assert.ok(
      verResult.output.includes(`Regex match for src/resources/templates/${name}: yes.`),
      `.usereq.conf ver_rules must match src/resources/templates/${name}`,
    );
  }
  for (const name of actualGuidelines) {
    assert.ok(
      verResult.output.includes(`Regex match for src/resources/guidelines/${name}: yes.`),
      `.usereq.conf ver_rules must match src/resources/guidelines/${name}`,
    );
  }
});

/**
 * @brief Verifies `readme.md` enforces the mandatory README.md Output Contract, version-gated `[PRE-HEADER]` rule, `[HEADER]` schema, and seven ordered `[MAIN SECTIONS]`.
 * @satisfies REQ-201, RDM-CTX-003, RDM-CTX-005, RDM-CTX-006, RDM-CTX-007, RDM-CTX-008, RDM-CTX-009, RDM-CTX-010, RDM-STP-003, RDM-STP-004
 */
test("readme.md enforces mandatory README.md Output Contract and version-gated PRE-HEADER rules", () => {
  const readmePrompt = fs.readFileSync(path.join(PROMPTS_DIR, "readme.md"), "utf8");
  const profile = WORKFLOW_PROFILES.get("readme.md");
  assert.ok(profile, "missing readme.md workflow profile");
  assert.deepEqual(profile.requiredDocs, ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"]);

  for (const clause of [
    "## README.md Output Contract",
    "NO other top-level H1 (`#`) sections are allowed",
    "All versions strictly less than `1.0.0`",
    "Versions `>= 1.0.0`",
    "usereq/docs/REQUIREMENTS.md",
    "> [!CAUTION]",
    "> ### 🚨 STRICTLY EXPERIMENTAL — PROOF OF CONCEPT (PRE-ALPHA)",
    "![Status: Proof of Concept](https://img.shields.io/badge/Status-Proof_of_Concept-red?style=flat-square)",
    "**PLEASE READ CAREFULLY BEFORE USING THIS SOFTWARE:**",
    "# <program name> / <program short name> (<version>)",
    "<p align=\"center\"> ... </p>",
    "<strong>...</strong>",
    "<a href=\"#anchor\">Text</a>",
    "Feature Highlights | Quick Start | Requirements | User's Guide | Acknowledgments",
    "IMPORTANT NOTICE",
    "Installation -> Configuration -> Execution",
    "Install/Uninstall",
  ]) {
    assert.ok(readmePrompt.includes(clause), `readme.md missing mandatory clause: ${clause}`);
  }

  const orderedMainSections = [
    "- `# Feature Highlights`:",
    "- `# Quick Start`:",
    "- `# Requirements`:",
    "- `# User's Guide`:",
    "- `# Documentation`:",
    "- `# License`:",
    "- `# Acknowledgments`:",
  ];
  let previousIndex = -1;
  for (const heading of orderedMainSections) {
    const idx = readmePrompt.indexOf(heading);
    assert.ok(idx > previousIndex, `readme.md main section ${heading} missing or out of order`);
    previousIndex = idx;
  }
});
