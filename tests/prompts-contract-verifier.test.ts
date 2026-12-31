/**
 * @file
 * @brief Offline unit and CLI tests for `prompts-contract-verifier` and `scripts/verify-prompts-contract.mjs`.
 * @details Validates schema, semver compatibility, capability allowlists, file inventory and SHA-256 digests, symlink and traversal rejection, canonical workflow and security allowlist checks, isolated in-memory dry-rendering, and CLI exit codes using self-contained temporary fixtures.
 * @satisfies DES-053, REQ-980, REQ-981, REQ-982, REQ-983, REQ-984, REQ-985, REQ-986, TST-330
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { PROMPT_COMMAND_NAMES } from "../src/core/prompt-command-catalog.js";
import {
  compareSemver,
  parseStrictSemver,
  parseVerifyPromptsContractCliArgs,
  verifyPromptsContract,
} from "../src/core/prompts-contract-verifier.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERIFY_CLI_SCRIPT = path.join(REPO_ROOT, "scripts", "verify-prompts-contract.mjs");

const NO_ARGS_WORKFLOWS = new Set(["create", "flowchart", "recreate", "renumber", "workflow"]);
const READ_ONLY_WORKFLOWS = new Set(["analyze", "check"]);

function sha256(content: string): string {
  return crypto.createHash("sha256").update(Buffer.from(content, "utf8")).digest("hex");
}

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createPromptContent(name: string): string {
  const hasArgs = !NO_ARGS_WORKFLOWS.has(name);
  const hasCommit = !READ_ONLY_WORKFLOWS.has(name);
  const lines = [
    "---",
    `description: "Fixture prompt for ${name}"`,
    'version: "0.113.0"',
    "compatibility:",
    '  pi-usereq: "0.113.0"',
    "---",
    "",
    `# Fixture ${name}`,
    "",
    "Docs: `usereq/docs/REQUIREMENTS.md`, Source: `src/`, Tests: `tests/`.",
    "Template: `%%TEMPLATE_PATH%%/Requirements_Template.md`, Guidelines: %%GUIDELINES_FILES%%.",
  ];
  if (hasCommit) {
    lines.push("", "## Commit", "%%COMMIT%%");
  }
  if (hasArgs) {
    lines.push("", "## User's Request", "%%ARGS%%");
  }
  lines.push("", "## Context Files", "", "%%CONTEXT_FILES%%", "");
  return lines.join("\n");
}

interface CandidateFixture {
  rootDir: string;
  assetRoot: string;
  manifestPath: string;
  manifest: Record<string, unknown>;
}

function createCandidateFixture(
  layout: "src-tree" | "flat",
  mutateManifest?: (manifest: Record<string, unknown>, fixture: { rootDir: string; assetRoot: string }) => void,
): CandidateFixture {
  const rootDir = makeTempDir(`pi-prompts-fixture-${layout}-`);
  const assetRoot = layout === "src-tree" ? path.join(rootDir, "src") : rootDir;
  for (const sub of ["instructions", "prompts", "templates"]) {
    fs.mkdirSync(path.join(assetRoot, sub), { recursive: true });
  }

  const fileMap = new Map<string, { role: "instruction" | "prompt" | "template"; content: string }>();
  fileMap.set("instructions/git_commit.md", {
    role: "instruction",
    content: "Host commit for %%PROMPT%% under usereq/docs.\n",
  });
  fileMap.set("instructions/git_read-only.md", {
    role: "instruction",
    content: "Read-only git guidance for usereq/docs.\n",
  });
  for (const tpl of [
    "Agentic_Text_Authoring_Guidance.md",
    "Document_Source_Code_in_Doxygen_Style.md",
    "HDT_Test_Authoring_Guide.md",
    "Requirements_Template.md",
  ]) {
    fileMap.set(`templates/${tpl}`, {
      role: "template",
      content: `# ${tpl}\n`,
    });
  }

  const allWorkflows = [...PROMPT_COMMAND_NAMES, "renumber"].sort();
  for (const wf of allWorkflows) {
    fileMap.set(`prompts/${wf}.md`, {
      role: "prompt",
      content: createPromptContent(wf),
    });
  }

  const files: Array<{ path: string; role: string; sha256: string }> = [];
  for (const relPath of [...fileMap.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) {
    const entry = fileMap.get(relPath)!;
    const absPath = path.join(assetRoot, relPath);
    fs.writeFileSync(absPath, entry.content, "utf8");
    files.push({
      path: relPath,
      role: entry.role,
      sha256: sha256(entry.content),
    });
  }

  const workflows = allWorkflows.map((name) => {
    const hasArgs = !NO_ARGS_WORKFLOWS.has(name);
    const hasCommit = !READ_ONLY_WORKFLOWS.has(name);
    const usesVerification = ["change", "check", "cover", "fix", "implement", "new", "refactor"].includes(name);
    const tools = [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      ...(usesVerification ? ["req-verification"] : []),
      "req-result-json-validator",
    ];
    const resultFields = [
      "result",
      "summary",
      "outcome",
      "evidence",
      "assumptions",
      "next_workflow",
      "next_commands",
      ...(hasCommit ? ["commit_message"] : []),
    ];
    const allowedNext = name === "analyze"
      ? ["/req-fix", "/req-new", "/req-change", "/req-references", "/req-renumber"]
      : name === "check"
        ? ["/req-cover", "/req-fix", "/req-change"]
        : [];
    return {
      name,
      kind: name === "renumber" ? "legacy" : "prompt",
      file: `prompts/${name}.md`,
      input: hasArgs ? "required" : "none",
      requiredDocs: name === "create" || name === "workflow" || name === "write" ? [] : ["REQUIREMENTS.md"],
      tools,
      placeholders: {
        ARGS: { min: hasArgs ? 1 : 0, max: hasArgs ? 1 : 0 },
        COMMIT: { min: hasCommit ? 1 : 0, max: hasCommit ? 1 : 0 },
        CONTEXT_FILES: { min: 1, max: 1, section: "terminal" },
      },
      writes: hasCommit ? "code-and-docs" : "none",
      resultFields,
      allowedNext,
    };
  });

  const manifest: Record<string, unknown> = {
    schemaVersion: 1,
    promptVersion: "0.16.1",
    minPiUseReq: "0.113.0",
    capabilities: ["core@1", "result@1", "verification@1", "host-commit@1"],
    files,
    workflows,
  };

  if (mutateManifest) {
    mutateManifest(manifest, { rootDir, assetRoot });
  }

  const manifestPath = path.join(rootDir, "pi-prompts-contract.json");
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  return { rootDir, assetRoot, manifestPath, manifest };
}

/**
 * @satisfies REQ-980, TST-330
 */
test("parseStrictSemver and compareSemver enforce strict 3-component X.Y.Z versions", () => {
  assert.deepEqual(parseStrictSemver("0.113.0"), [0, 113, 0]);
  assert.equal(parseStrictSemver("v0.113.0"), null);
  assert.equal(parseStrictSemver("0.113.0-rc.1"), null);
  assert.equal(parseStrictSemver("0.113"), null);

  assert.equal(compareSemver("0.112.1", "0.113.0"), -1);
  assert.equal(compareSemver("0.113.0", "0.113.0"), 0);
  assert.equal(compareSemver("0.114.0", "0.113.9"), 1);
  assert.throws(() => compareSemver("bad", "0.113.0"));
});

/**
 * @satisfies DES-053, REQ-980, REQ-981, REQ-982, REQ-984, REQ-985, TST-330
 */
test("verifyPromptsContract passes for valid src-tree and flat resource layouts", () => {
  for (const layout of ["src-tree", "flat"] as const) {
    const fixture = createCandidateFixture(layout);
    try {
      const result = verifyPromptsContract({
        sourceDir: fixture.rootDir,
        targetVersion: "0.113.0",
      });
      assert.equal(result.ok, true, JSON.stringify(result.errors));
      assert.equal(result.assetLayout, layout);
      assert.equal(result.filesChecked, 21);
      assert.equal(result.workflowsChecked, 15);
      assert.equal(result.dryRenderedPrompts, 14);
      assert.equal(result.errors.length, 0);
    } finally {
      fs.rmSync(fixture.rootDir, { recursive: true, force: true });
    }
  }
});

/**
 * @satisfies REQ-980, REQ-981, TST-330
 */
test("verifyPromptsContract rejects unknown schemaVersion, unknown capability, and incompatible minPiUseReq", () => {
  const badSchema = createCandidateFixture("src-tree", (manifest) => {
    manifest.schemaVersion = 2;
  });
  const badCap = createCandidateFixture("src-tree", (manifest) => {
    manifest.capabilities = ["core@1", "result@1", "verification@1", "host-commit@1", "future-cap@2"];
  });
  const compatFixture = createCandidateFixture("src-tree");
  try {
    const r1 = verifyPromptsContract({ sourceDir: badSchema.rootDir, targetVersion: "0.113.0" });
    assert.equal(r1.ok, false);
    assert.ok(r1.errors.some((e) => e.code === "SCHEMA_VERSION_UNSUPPORTED"));

    const r2 = verifyPromptsContract({ sourceDir: badCap.rootDir, targetVersion: "0.113.0" });
    assert.equal(r2.ok, false);
    assert.ok(r2.errors.some((e) => e.code === "CAPABILITY_UNKNOWN"));

    const r3 = verifyPromptsContract({ sourceDir: compatFixture.rootDir, targetVersion: "0.112.1" });
    assert.equal(r3.ok, false);
    assert.ok(r3.errors.some((e) => e.code === "MIN_PI_USEREQ_INCOMPATIBLE"));

    const r4 = verifyPromptsContract({ sourceDir: compatFixture.rootDir, targetVersion: "0.113.0" });
    assert.equal(r4.ok, true);
  } finally {
    fs.rmSync(badSchema.rootDir, { recursive: true, force: true });
    fs.rmSync(badCap.rootDir, { recursive: true, force: true });
    fs.rmSync(compatFixture.rootDir, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-982, REQ-983, TST-330
 */
test("verifyPromptsContract rejects sha256 mismatch, path traversal, self-inclusion, missing/extra files, and partials subdirectory", () => {
  const badHash = createCandidateFixture("flat", (manifest) => {
    const files = manifest.files as Array<{ path: string; role: string; sha256: string }>;
    files[0]!.sha256 = "0".repeat(64);
  });
  const badPaths = createCandidateFixture("flat", (manifest) => {
    const files = manifest.files as Array<{ path: string; role: string; sha256: string }>;
    files.push({ path: "prompts/../escape.md", role: "prompt", sha256: "a".repeat(64) });
    files.push({ path: "pi-prompts-contract.json", role: "prompt", sha256: "b".repeat(64) });
  });
  const missingAndExtra = createCandidateFixture("src-tree", (_manifest, { assetRoot }) => {
    fs.unlinkSync(path.join(assetRoot, "templates", "Requirements_Template.md"));
    fs.writeFileSync(path.join(assetRoot, "templates", "Extra.md"), "# Extra\n", "utf8");
    fs.mkdirSync(path.join(assetRoot, "prompts", "partials"), { recursive: true });
    fs.writeFileSync(path.join(assetRoot, "prompts", "partials", "frag.md"), "# frag\n", "utf8");
  });
  try {
    const rHash = verifyPromptsContract({ sourceDir: badHash.rootDir, targetVersion: "0.113.0" });
    assert.equal(rHash.ok, false);
    assert.ok(rHash.errors.some((e) => e.code === "FILE_SHA256_MISMATCH"));

    const rPaths = verifyPromptsContract({ sourceDir: badPaths.rootDir, targetVersion: "0.113.0" });
    assert.equal(rPaths.ok, false);
    assert.ok(rPaths.errors.some((e) => e.code === "FILE_PATH_FORBIDDEN"));
    assert.ok(rPaths.errors.some((e) => e.code === "MANIFEST_SELF_INCLUDED"));

    const rInv = verifyPromptsContract({ sourceDir: missingAndExtra.rootDir, targetVersion: "0.113.0" });
    assert.equal(rInv.ok, false);
    assert.ok(rInv.errors.some((e) => e.code === "FILE_MISSING"));
    assert.ok(rInv.errors.some((e) => e.code === "FILE_UNDECLARED"));
    assert.ok(rInv.errors.some((e) => e.code === "SUBDIRECTORY_FORBIDDEN"));
  } finally {
    fs.rmSync(badHash.rootDir, { recursive: true, force: true });
    fs.rmSync(badPaths.rootDir, { recursive: true, force: true });
    fs.rmSync(missingAndExtra.rootDir, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-983, TST-330
 */
test("verifyPromptsContract rejects symlink files, symlink asset directories, and symlink manifests", () => {
  const symFile = createCandidateFixture("flat");
  const symDir = createCandidateFixture("flat");
  const symManifest = createCandidateFixture("flat");
  const outsideFile = path.join(os.tmpdir(), `pi-prompts-sym-target-${Date.now()}.md`);
  fs.writeFileSync(outsideFile, "# outside\n", "utf8");

  try {
    // Symlink asset file
    const targetPrompt = path.join(symFile.assetRoot, "prompts", "analyze.md");
    fs.unlinkSync(targetPrompt);
    fs.symlinkSync(outsideFile, targetPrompt);
    const rFile = verifyPromptsContract({ sourceDir: symFile.rootDir, targetVersion: "0.113.0" });
    assert.equal(rFile.ok, false);
    assert.ok(rFile.errors.some((e) => e.code === "SYMLINK_REJECTED"));

    // Symlink asset directory
    const movedTemplates = path.join(symDir.rootDir, "real-templates");
    fs.renameSync(path.join(symDir.assetRoot, "templates"), movedTemplates);
    fs.symlinkSync(movedTemplates, path.join(symDir.assetRoot, "templates"));
    const rDir = verifyPromptsContract({ sourceDir: symDir.rootDir, targetVersion: "0.113.0" });
    assert.equal(rDir.ok, false);
    assert.ok(rDir.errors.some((e) => e.code === "SYMLINK_REJECTED"));

    // Symlink manifest
    const realManifest = path.join(symManifest.rootDir, "real-manifest.json");
    fs.renameSync(symManifest.manifestPath, realManifest);
    fs.symlinkSync(realManifest, symManifest.manifestPath);
    const rManifest = verifyPromptsContract({ sourceDir: symManifest.rootDir, targetVersion: "0.113.0" });
    assert.equal(rManifest.ok, false);
    assert.ok(rManifest.errors.some((e) => e.code === "SYMLINK_REJECTED"));
  } finally {
    fs.rmSync(symFile.rootDir, { recursive: true, force: true });
    fs.rmSync(symDir.rootDir, { recursive: true, force: true });
    fs.rmSync(symManifest.rootDir, { recursive: true, force: true });
    fs.rmSync(outsideFile, { force: true });
  }
});

/**
 * @satisfies REQ-984, TST-330
 */
test("verifyPromptsContract rejects native kind, unknown tools, unpermitted req-verification, and forbidden allowedNext", () => {
  const badKindAndTools = createCandidateFixture("flat", (manifest) => {
    manifest.capabilities = ["core@1", "result@1", "host-commit@1"];
    const workflows = manifest.workflows as Array<Record<string, unknown>>;
    const renumber = workflows.find((w) => w.name === "renumber")!;
    renumber.kind = "native";
    const analyze = workflows.find((w) => w.name === "analyze")!;
    (analyze.tools as string[]).push("dangerous-shell-tool");
    analyze.allowedNext = [
      "/req-continue",
      "/req-wtd",
      "/req-audit",
      "/req-print-result",
      "/req-analyze",
    ];
  });
  try {
    const result = verifyPromptsContract({
      sourceDir: badKindAndTools.rootDir,
      targetVersion: "0.113.0",
    });
    assert.equal(result.ok, false);
    const codes = new Set(result.errors.map((e) => e.code));
    assert.ok(codes.has("WORKFLOW_KIND_NATIVE_FORBIDDEN"));
    assert.ok(codes.has("WORKFLOW_TOOL_FORBIDDEN"));
    assert.ok(codes.has("WORKFLOW_TOOL_CAPABILITY_MISSING"));
    assert.ok(codes.has("WORKFLOW_ALLOWED_NEXT_FORBIDDEN"));
    assert.ok(codes.has("WORKFLOW_ALLOWED_NEXT_SELF_LOOP"));
  } finally {
    fs.rmSync(badKindAndTools.rootDir, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-984, REQ-985, TST-330
 */
test("verifyPromptsContract detects catalog drift, missing template references, and leftover placeholders during dry-render", () => {
  const driftFixture = createCandidateFixture("flat", (manifest, { assetRoot }) => {
    const workflows = manifest.workflows as Array<Record<string, unknown>>;
    const idx = workflows.findIndex((w) => w.name === "write");
    workflows.splice(idx, 1);

    const analyzePath = path.join(assetRoot, "prompts", "analyze.md");
    const mutatedPrompt = `${fs.readFileSync(analyzePath, "utf8")}\nUnknown token %%UNKNOWN_PLACEHOLDER%% and %%TEMPLATE_PATH%%/Missing_Template.md\n`;
    // Keep %%CONTEXT_FILES%% at terminal position so dry-render error is clearly observed alongside drift
    const patchedPrompt = mutatedPrompt
      .replace("\n%%CONTEXT_FILES%%\n", "\n")
      .concat("\n%%CONTEXT_FILES%%\n");
    fs.writeFileSync(analyzePath, patchedPrompt, "utf8");
    const files = manifest.files as Array<{ path: string; sha256: string }>;
    const analyzeEntry = files.find((f) => f.path === "prompts/analyze.md")!;
    analyzeEntry.sha256 = sha256(patchedPrompt);
  });
  try {
    const result = verifyPromptsContract({
      sourceDir: driftFixture.rootDir,
      targetVersion: "0.113.0",
    });
    assert.equal(result.ok, false);
    const codes = new Set(result.errors.map((e) => e.code));
    assert.ok(codes.has("WORKFLOW_MISSING"));
    assert.ok(codes.has("DRY_RENDER_UNRESOLVED_PLACEHOLDER"));
    assert.ok(codes.has("DRY_RENDER_TEMPLATE_MISSING"));
  } finally {
    fs.rmSync(driftFixture.rootDir, { recursive: true, force: true });
  }
});

/**
 * @satisfies REQ-985, TST-330
 */
test("verifyPromptsContract rejects removed placeholders in prompts and instructions with DRY_RENDER_UNRESOLVED_PLACEHOLDER", () => {
  for (const removedToken of ["%%DOC_PATH%%", "%%TEST_PATH%%", "%%SRC_PATHS%%", "%%SRC_PATH%%", "%%PIUSEREQVERSION%%"] as const) {
    const promptFixture = createCandidateFixture("flat", (manifest, { assetRoot }) => {
      const analyzePath = path.join(assetRoot, "prompts", "analyze.md");
      const raw = fs.readFileSync(analyzePath, "utf8");
      const patched = raw.replace(
        "Docs: `usereq/docs/REQUIREMENTS.md`, Source: `src/`, Tests: `tests/`.",
        `Removed placeholder probe: \`${removedToken}\`.`,
      );
      fs.writeFileSync(analyzePath, patched, "utf8");
      const files = manifest.files as Array<{ path: string; sha256: string }>;
      files.find((f) => f.path === "prompts/analyze.md")!.sha256 = sha256(patched);
    });
    try {
      const result = verifyPromptsContract({
        sourceDir: promptFixture.rootDir,
        targetVersion: "0.113.0",
      });
      assert.equal(result.ok, false, `prompt containing ${removedToken} must fail verification`);
      assert.ok(
        result.errors.some(
          (e) => e.code === "DRY_RENDER_UNRESOLVED_PLACEHOLDER" && e.subject === "prompts/analyze.md" && e.message.includes(removedToken),
        ),
        `expected DRY_RENDER_UNRESOLVED_PLACEHOLDER for prompt token ${removedToken}, got ${JSON.stringify(result.errors)}`,
      );
    } finally {
      fs.rmSync(promptFixture.rootDir, { recursive: true, force: true });
    }

    const instrFixture = createCandidateFixture("flat", (manifest, { assetRoot }) => {
      const commitPath = path.join(assetRoot, "instructions", "git_commit.md");
      const patched = `Host commit for %%PROMPT%% under ${removedToken}.\n`;
      fs.writeFileSync(commitPath, patched, "utf8");
      const files = manifest.files as Array<{ path: string; sha256: string }>;
      files.find((f) => f.path === "instructions/git_commit.md")!.sha256 = sha256(patched);
    });
    try {
      const result = verifyPromptsContract({
        sourceDir: instrFixture.rootDir,
        targetVersion: "0.113.0",
      });
      assert.equal(result.ok, false, `instruction containing ${removedToken} must fail verification`);
      assert.ok(
        result.errors.some(
          (e) => e.code === "DRY_RENDER_UNRESOLVED_PLACEHOLDER" && e.subject === "instructions/git_commit.md" && e.message.includes(removedToken),
        ),
        `expected DRY_RENDER_UNRESOLVED_PLACEHOLDER for instruction token ${removedToken}, got ${JSON.stringify(result.errors)}`,
      );
    } finally {
      fs.rmSync(instrFixture.rootDir, { recursive: true, force: true });
    }
  }
});

/**
 * @satisfies DES-053, REQ-986, TST-330
 */
test("scripts/verify-prompts-contract.mjs CLI exits 0 on valid fixture and 1 on invalid fixture", () => {
  assert.equal(parseVerifyPromptsContractCliArgs(["--help"]).help, true);
  assert.ok(parseVerifyPromptsContractCliArgs([]).error);
  assert.ok(parseVerifyPromptsContractCliArgs(["--source", "/tmp/x", "--bogus"]).error);

  const validFixture = createCandidateFixture("src-tree");
  const invalidFixture = createCandidateFixture("flat", (manifest) => {
    manifest.schemaVersion = 99;
  });
  try {
    const passRun = spawnSync(
      process.execPath,
      [VERIFY_CLI_SCRIPT, "--source", validFixture.rootDir, "--target-version", "0.113.0", "--json"],
      { encoding: "utf8" },
    );
    assert.equal(passRun.status, 0, passRun.stderr);
    const passJson = JSON.parse(passRun.stdout) as { ok: boolean; filesChecked: number; dryRenderedPrompts: number };
    assert.equal(passJson.ok, true);
    assert.equal(passJson.filesChecked, 21);
    assert.equal(passJson.dryRenderedPrompts, 14);

    const failRun = spawnSync(
      process.execPath,
      [VERIFY_CLI_SCRIPT, "--source", invalidFixture.rootDir, "--target-version", "0.113.0", "--json"],
      { encoding: "utf8" },
    );
    assert.equal(failRun.status, 1);
    const failJson = JSON.parse(failRun.stdout) as { ok: boolean; errors: Array<{ code: string }> };
    assert.equal(failJson.ok, false);
    assert.ok(failJson.errors.some((e) => e.code === "SCHEMA_VERSION_UNSUPPORTED"));
  } finally {
    fs.rmSync(validFixture.rootDir, { recursive: true, force: true });
    fs.rmSync(invalidFixture.rootDir, { recursive: true, force: true });
  }
});
