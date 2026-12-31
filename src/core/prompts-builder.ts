/**
 * @file
 * @brief Deterministic prompt composer, drift verifier, and v1 contract manifest generator.
 * @details Composes self-contained bundled prompts under `src/resources/prompts/*.md` from blueprints under `scripts/prompts_src/*.md` and reusable partials under `scripts/prompts_partials/*.md`, validates formatting, placeholder, and tool-whitelist invariants, generates deterministic `src/resources/pi-prompts-contract.json` manifests, and verifies contract compliance offline by reusing `src/core/prompts-contract-verifier.ts`. Runtime is O(N * M) over N blueprints and M partial directives. Side effects are limited to filesystem reads and optional writes under `--build` / `--contract` modes.
 * @satisfies DES-076, DES-077, DES-078, DES-079, REQ-1011, REQ-1112, REQ-1113, REQ-1115, REQ-1121, REQ-1122, REQ-1123, REQ-1124, REQ-1125
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SUPPORTED_CONTRACT_CAPABILITIES,
  SUPPORTED_CONTRACT_SCHEMA_VERSION,
  verifyPromptsContract,
  type ContractFileEntry,
  type ContractFileRole,
  type ContractPlaceholderRule,
  type ContractWorkflowEntry,
  type PromptsContractV1,
  type SupportedContractCapability,
} from "./prompts-contract-verifier.js";

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(MODULE_DIR, "..", "..");

/**
 * @brief Default minimum compatible `pi-usereq` SemVer emitted in v1 contract manifests.
 * @details Matches the `minPiUseReq` baseline for `core@1`, `result@1`, `verification@1`, and `host-commit@1`. Access complexity is O(1).
 * @satisfies DES-079, REQ-1122
 */
export const CONTRACT_MIN_PI_USEREQ = "0.113.0" as const;

/**
 * @brief Maximum allowed character length for any single rendered bundled prompt.
 * @details Enforces the 40,000-character per-prompt size budget for small-parameter LLMs. Access complexity is O(1).
 * @satisfies DES-078
 */
export const MAX_PROMPT_CHARS = 40_000;

/**
 * @brief Canonical list of the 7 reusable authoring partial filenames under `scripts/prompts_partials/`.
 * @details Maintained outside `src/` so npm tarballs and asset verification never expose build-time partials. Access complexity is O(1).
 * @satisfies DES-076
 */
export const EXPECTED_PARTIAL_NAMES: readonly string[] = [
  "analysis_toolkit.md",
  "conflict_table.md",
  "execution_directives.md",
  "iteration_economy.md",
  "json_output_contract.md",
  "static_check_and_test_loop.md",
  "workflow_dag_update.md",
];

/**
 * @brief Exact allowlist of installation-time `%%...%%` placeholder tokens permitted in bundled prompts.
 * @details Any other `%%...%%` token fails rendered-prompt validation. Access complexity is O(1).
 * @satisfies REQ-1011
 */
export const ALLOWED_PLACEHOLDERS: ReadonlySet<string> = new Set([
  "%%ARGS%%",
  "%%COMMIT%%",
  "%%CONTEXT_FILES%%",
  "%%GUIDELINES_FILES%%",
  "%%PIUSEREQVERSION%%",
  "%%PROMPT%%",
  "%%TEMPLATE_PATH%%",
]);

/**
 * @brief Exact allowlist of verified `pi-usereq` agentic tool identifiers.
 * @details Rejects hallucinated or unverified `req-*` tool names in prompt bodies and manifests. Access complexity is O(1).
 * @satisfies REQ-1113
 */
export const ALLOWED_TOOLS: ReadonlySet<string> = new Set([
  "req-search",
  "req-files-search",
  "req-summarize",
  "req-files-summarize",
  "req-compress",
  "req-files-compress",
  "req-tokens",
  "req-files-tokens",
  "req-references",
  "req-static-check",
  "req-files-static-check",
  "req-result-json-validator",
  "req-srs-lookup",
  "req-trace",
  "req-srs-lint",
  "req-test",
  "req-verification",
  "req-release",
]);

const SLASH_COMMANDS: ReadonlySet<string> = new Set([
  "req-analyze",
  "req-change",
  "req-check",
  "req-cover",
  "req-create",
  "req-fix",
  "req-flowchart",
  "req-implement",
  "req-new",
  "req-readme",
  "req-recreate",
  "req-refactor",
  "req-references",
  "req-renumber",
  "req-workflow",
  "req-write",
]);

const FORBIDDEN_BACKTICKED_PLACEHOLDERS: readonly string[] = [
  "%%COMMIT%%",
  "%%GUIDELINES_FILES%%",
];

const PUBLISHED_ASSET_DIRS: readonly (readonly ["instructions" | "prompts" | "templates", ContractFileRole])[] = [
  ["instructions", "instruction"],
  ["prompts", "prompt"],
  ["templates", "template"],
];

const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const FRONTMATTER_VERSION_RE = /^---\n(?:[^\n]*\n)*?version:\s*"(\d+\.\d+\.\d+)"\n/;
const INCLUDE_RE = /^\{\{INCLUDE:\s*([a-z0-9_]+)(?:\s+(.*))?\}\}$/;
const UNRESOLVED_VAR_RE = /\{\{[^{}\r\n]+\}\}/g;
const PLACEHOLDER_RE = /%%[^%\r\n\s]+%%/g;
const TOOL_TOKEN_RE = /`(req-[a-z0-9-]+)`/g;
const TOOL_CALL_RE = /(?<![/a-zA-Z0-9_-])(req-[a-z0-9-]+)\s*\(/g;
const PRE_EXEC_LINE_RE =
  /Before any workflow activity, verify from the session's declared tool list \(without invoking mutating tools\) that (?<tools>.+) are registered and accessible\./;

const BASE_READONLY_RESULT_FIELDS: readonly string[] = [
  "result",
  "summary",
  "outcome",
  "evidence",
  "assumptions",
  "next_workflow",
  "next_commands",
];

const BASE_MUTATING_RESULT_FIELDS: readonly string[] = [
  "result",
  "summary",
  "outcome",
  "evidence",
  "assumptions",
  "next_workflow",
  "next_commands",
  "commit_message",
];

const CODE_RESULT_FIELDS: readonly string[] = [
  "result",
  "summary",
  "outcome",
  "requirement_delta",
  "design_delta",
  "implementation_delta",
  "verification_delta",
  "evidence",
  "assumptions",
  "next_workflow",
  "next_commands",
  "commit_message",
];

const CHECK_RESULT_FIELDS: readonly string[] = [
  "result",
  "summary",
  "outcome",
  "implementation_delta",
  "evidence",
  "assumptions",
  "next_workflow",
  "next_commands",
];

/**
 * @brief Declarative workflow specification for one bundled prompt.
 * @details Centralizes workflow metadata, declared tools, placeholder cardinality, write scope, JSON schema fields, and follow-up commands so composition, drift checks, and manifest generation share one source of truth. Compile-time interface only.
 * @satisfies DES-077, DES-079, REQ-1115, REQ-1124
 */
export interface WorkflowProfile {
  readonly name: string;
  readonly kind: "prompt" | "legacy";
  readonly inputMode: "required" | "optional" | "none";
  readonly requiredDocs: readonly string[];
  readonly tools: readonly string[];
  readonly argsCount: number;
  readonly commitCount: number;
  readonly writes: string;
  readonly resultFields: readonly string[];
  readonly allowedNext: readonly string[];
  readonly stepCount: number;
  readonly lookupRules: string;
  readonly toolkitSrsTrace: string | null;
  readonly auditLedger: boolean;
  readonly responseLang: "user" | "english";
  readonly resultDesc: "standard" | "check" | "cover";
  readonly deltaFields: string;
}

/**
 * @brief Options controlling filesystem paths for prompt composition and contract generation.
 * @details Defaults to repository-relative paths under `scripts/prompts_src`, `scripts/prompts_partials`, and `src/resources`. Compile-time interface only.
 * @satisfies DES-076, DES-077, DES-079, REQ-1121
 */
export interface PromptsBuilderPaths {
  blueprintsDir?: string;
  partialsDir?: string;
  resourcesDir?: string;
  promptsDir?: string;
  contractPath?: string;
}

const WORKFLOW_PROFILE_LIST: readonly WorkflowProfile[] = [
  {
    name: "analyze",
    kind: "prompt",
    inputMode: "required",
    requiredDocs: ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-trace",
      "req-srs-lint",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 0,
    writes: "none",
    resultFields: BASE_READONLY_RESULT_FIELDS,
    allowedNext: [
      "/req-fix",
      "/req-new",
      "/req-change",
      "/req-implement",
      "/req-cover",
      "/req-refactor",
      "/req-readme",
      "/req-workflow",
      "/req-flowchart",
      "/req-recreate",
      "/req-renumber",
      "/req-write",
      "/req-create",
      "/req-check",
      "/req-references",
    ],
    stepCount: 3,
    lookupRules: "srs_code_trace",
    toolkitSrsTrace: "with_srs_trace",
    auditLedger: false,
    responseLang: "user",
    resultDesc: "standard",
    deltaFields: "none",
  },
  {
    name: "change",
    kind: "prompt",
    inputMode: "required",
    requiredDocs: ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-trace",
      "req-srs-lint",
      "req-static-check",
      "req-test",
      "req-references",
      "req-verification",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 1,
    writes: "srs-code-and-docs",
    resultFields: CODE_RESULT_FIELDS,
    allowedNext: ["/req-cover", "/req-fix", "/req-readme", "/req-flowchart"],
    stepCount: 7,
    lookupRules: "srs_code_trace",
    toolkitSrsTrace: "with_srs_trace",
    auditLedger: true,
    responseLang: "user",
    resultDesc: "standard",
    deltaFields: "change_new",
  },
  {
    name: "check",
    kind: "prompt",
    inputMode: "optional",
    requiredDocs: ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-trace",
      "req-srs-lint",
      "req-static-check",
      "req-verification",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 0,
    writes: "none",
    resultFields: CHECK_RESULT_FIELDS,
    allowedNext: ["/req-cover", "/req-fix", "/req-change"],
    stepCount: 2,
    lookupRules: "srs_code_trace",
    toolkitSrsTrace: "with_srs_trace",
    auditLedger: true,
    responseLang: "user",
    resultDesc: "check",
    deltaFields: "check",
  },
  {
    name: "cover",
    kind: "prompt",
    inputMode: "optional",
    requiredDocs: ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-trace",
      "req-static-check",
      "req-test",
      "req-references",
      "req-verification",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 1,
    writes: "code-and-docs",
    resultFields: CODE_RESULT_FIELDS,
    allowedNext: ["/req-change", "/req-cover", "/req-fix"],
    stepCount: 6,
    lookupRules: "srs_code_trace",
    toolkitSrsTrace: "with_srs_trace",
    auditLedger: true,
    responseLang: "user",
    resultDesc: "cover",
    deltaFields: "fix_cover_implement_refactor",
  },
  {
    name: "create",
    kind: "prompt",
    inputMode: "none",
    requiredDocs: [],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-srs-lint",
      "req-result-json-validator",
    ],
    argsCount: 0,
    commitCount: 1,
    writes: "srs-only",
    resultFields: BASE_MUTATING_RESULT_FIELDS,
    allowedNext: [],
    stepCount: 4,
    lookupRules: "srs_code",
    toolkitSrsTrace: "with_srs_only",
    auditLedger: false,
    responseLang: "english",
    resultDesc: "standard",
    deltaFields: "none",
  },
  {
    name: "fix",
    kind: "prompt",
    inputMode: "required",
    requiredDocs: ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-trace",
      "req-static-check",
      "req-test",
      "req-references",
      "req-verification",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 1,
    writes: "code-and-docs",
    resultFields: CODE_RESULT_FIELDS,
    allowedNext: ["/req-change", "/req-fix", "/req-cover"],
    stepCount: 6,
    lookupRules: "srs_code_trace",
    toolkitSrsTrace: "with_srs_trace",
    auditLedger: true,
    responseLang: "user",
    resultDesc: "standard",
    deltaFields: "fix_cover_implement_refactor",
  },
  {
    name: "flowchart",
    kind: "prompt",
    inputMode: "none",
    requiredDocs: ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-result-json-validator",
    ],
    argsCount: 0,
    commitCount: 1,
    writes: "flowchart-only",
    resultFields: BASE_MUTATING_RESULT_FIELDS,
    allowedNext: [],
    stepCount: 4,
    lookupRules: "code_only",
    toolkitSrsTrace: "none",
    auditLedger: false,
    responseLang: "english",
    resultDesc: "standard",
    deltaFields: "none",
  },
  {
    name: "implement",
    kind: "prompt",
    inputMode: "optional",
    requiredDocs: ["REQUIREMENTS.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-trace",
      "req-static-check",
      "req-test",
      "req-references",
      "req-verification",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 1,
    writes: "code-and-docs",
    resultFields: CODE_RESULT_FIELDS,
    allowedNext: ["/req-change", "/req-cover", "/req-fix", "/req-readme", "/req-flowchart"],
    stepCount: 7,
    lookupRules: "srs_code_trace",
    toolkitSrsTrace: "with_srs_trace",
    auditLedger: true,
    responseLang: "user",
    resultDesc: "standard",
    deltaFields: "fix_cover_implement_refactor",
  },
  {
    name: "new",
    kind: "prompt",
    inputMode: "required",
    requiredDocs: ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-trace",
      "req-srs-lint",
      "req-static-check",
      "req-test",
      "req-references",
      "req-verification",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 1,
    writes: "srs-code-and-docs",
    resultFields: CODE_RESULT_FIELDS,
    allowedNext: ["/req-change", "/req-cover", "/req-fix", "/req-readme", "/req-flowchart"],
    stepCount: 7,
    lookupRules: "srs_code_trace",
    toolkitSrsTrace: "with_srs_trace",
    auditLedger: true,
    responseLang: "user",
    resultDesc: "standard",
    deltaFields: "change_new",
  },
  {
    name: "readme",
    kind: "prompt",
    inputMode: "optional",
    requiredDocs: ["WORKFLOW.md", "REFERENCES.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 1,
    writes: "readme-only",
    resultFields: BASE_MUTATING_RESULT_FIELDS,
    allowedNext: [],
    stepCount: 4,
    lookupRules: "code_only",
    toolkitSrsTrace: "none",
    auditLedger: false,
    responseLang: "user",
    resultDesc: "standard",
    deltaFields: "none",
  },
  {
    name: "recreate",
    kind: "prompt",
    inputMode: "none",
    requiredDocs: ["REQUIREMENTS.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-srs-lint",
      "req-result-json-validator",
    ],
    argsCount: 0,
    commitCount: 1,
    writes: "srs-only",
    resultFields: BASE_MUTATING_RESULT_FIELDS,
    allowedNext: [],
    stepCount: 4,
    lookupRules: "srs_code",
    toolkitSrsTrace: "with_srs_only",
    auditLedger: false,
    responseLang: "english",
    resultDesc: "standard",
    deltaFields: "none",
  },
  {
    name: "refactor",
    kind: "prompt",
    inputMode: "required",
    requiredDocs: ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"],
    tools: [
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-trace",
      "req-static-check",
      "req-test",
      "req-references",
      "req-verification",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 1,
    writes: "code-and-docs",
    resultFields: CODE_RESULT_FIELDS,
    allowedNext: ["/req-change", "/req-fix", "/req-cover"],
    stepCount: 6,
    lookupRules: "srs_code_trace",
    toolkitSrsTrace: "with_srs_trace",
    auditLedger: true,
    responseLang: "user",
    resultDesc: "standard",
    deltaFields: "fix_cover_implement_refactor",
  },
  {
    name: "renumber",
    kind: "legacy",
    inputMode: "none",
    requiredDocs: ["REQUIREMENTS.md"],
    tools: [
      "req-srs-lookup",
      "req-srs-lint",
      "req-result-json-validator",
    ],
    argsCount: 0,
    commitCount: 1,
    writes: "srs-only",
    resultFields: BASE_MUTATING_RESULT_FIELDS,
    allowedNext: ["/req-refactor", "/req-cover"],
    stepCount: 4,
    lookupRules: "srs_only_renumber",
    toolkitSrsTrace: null,
    auditLedger: false,
    responseLang: "english",
    resultDesc: "standard",
    deltaFields: "none",
  },
  {
    name: "workflow",
    kind: "prompt",
    inputMode: "none",
    requiredDocs: [],
    tools: [
      "req-search",
      "req-files-search",
      "req-result-json-validator",
    ],
    argsCount: 0,
    commitCount: 1,
    writes: "workflow-only",
    resultFields: BASE_MUTATING_RESULT_FIELDS,
    allowedNext: [],
    stepCount: 4,
    lookupRules: "code_only",
    toolkitSrsTrace: "none",
    auditLedger: false,
    responseLang: "english",
    resultDesc: "standard",
    deltaFields: "none",
  },
  {
    name: "write",
    kind: "prompt",
    inputMode: "required",
    requiredDocs: [],
    tools: [
      "req-srs-lookup",
      "req-srs-lint",
      "req-result-json-validator",
    ],
    argsCount: 1,
    commitCount: 1,
    writes: "srs-only",
    resultFields: BASE_MUTATING_RESULT_FIELDS,
    allowedNext: [],
    stepCount: 3,
    lookupRules: "srs_only_write",
    toolkitSrsTrace: null,
    auditLedger: false,
    responseLang: "user",
    resultDesc: "standard",
    deltaFields: "none",
  },
];

/**
 * @brief Authoritative declarative registry of all 15 bundled workflow profiles keyed by `<name>.md`.
 * @details Drives prompt validation, inventory enforcement, and deterministic contract manifest generation. Access complexity is O(1).
 * @satisfies DES-077, DES-079, REQ-1115, REQ-1124
 */
export const WORKFLOW_PROFILES: ReadonlyMap<string, WorkflowProfile> = new Map(
  WORKFLOW_PROFILE_LIST.map((profile) => [`${profile.name}.md`, profile]),
);

/**
 * @brief Canonical set of all 15 bundled prompt filenames derived from `WORKFLOW_PROFILES`.
 * @details Used to enforce exact blueprint and output prompt inventory parity. Access complexity is O(1).
 * @satisfies DES-077, REQ-1124
 */
export const EXPECTED_PROMPT_NAMES: ReadonlySet<string> = new Set(WORKFLOW_PROFILES.keys());

const PRESETS: Record<string, Record<string, string>> = {
  LOOKUP_RULES: {
    srs_code_trace:
      "- **CRITICAL**: Before any source search, analyze available context from `REQUIREMENTS.md`, `REFERENCES.md`, and `WORKFLOW.md`. Query `usereq/docs/REQUIREMENTS.md` via `req-srs-lookup` first (IDs, ranges, prefix, section, regex, `include_next_ids: true`) before `ls` → `find` → `grep` → `read` → `bash`.\n"
      + "- **CRITICAL**: For requirement-to-source-to-test traceability (coverage, `mode: \"uncovered\"`, `mode: \"orphans\"`, or `file` impact), run `req-trace` first; for other in-scope source searches use `req-search` → `ls` → `find` → `req-files-search` → `grep` → `read` → `bash`, stopping once evidence suffices.",
    srs_code:
      "- **CRITICAL**: Before any source search, analyze available context from `REQUIREMENTS.md`, `REFERENCES.md`, and `WORKFLOW.md`. Query `usereq/docs/REQUIREMENTS.md` via `req-srs-lookup` first before `ls` → `find` → `grep` → `read` → `bash`.\n"
      + "- **CRITICAL**: For in-scope source searches, use `req-search` → `ls` → `find` → `req-files-search` → `grep` → `read` → `bash`, stopping once evidence suffices.",
    code_only:
      "- **CRITICAL**: Before any source search, analyze available context from `REQUIREMENTS.md`, `REFERENCES.md`, and `WORKFLOW.md`. Limit disk lookups in those docs to missing info (`ls` → `find` → `grep` → `read` → `bash`).\n"
      + "- **CRITICAL**: For in-scope source searches, use `req-search` → `ls` → `find` → `req-files-search` → `grep` → `read` → `bash`, stopping once evidence suffices.",
    srs_only_write:
      "- **CRITICAL**: Query `usereq/docs/REQUIREMENTS.md` via `req-srs-lookup` first (before `ls` → `find` → `grep` → `read` → `bash`) only for missing context; do NOT inspect repository source code, `WORKFLOW.md`, or `REFERENCES.md` in this source-free workflow.",
    srs_only_renumber:
      "- **CRITICAL**: Query `usereq/docs/REQUIREMENTS.md` via `req-srs-lookup` first when inspecting prefixes/IDs before `ls` → `find` → `grep` → `read` → `bash`; scan `src/` and `tests/` only for post-commit `@satisfies` traceability impact.",
  },
  TOOLKIT_SRS_TRACE: {
    with_srs_trace:
      "\n- **SRS & Traceability First:** Use `req-srs-lookup` for targeted `REQUIREMENTS.md` queries (`ids`, `prefix`, `section`, `query`, `include_next_ids`) and `req-trace` (`mode: \"summary\" | \"full\" | \"uncovered\" | \"orphans\"`, `ids`, `file`) for live `REQUIREMENTS.md` ↔ `@satisfies` ↔ tests traceability before reading files.\n",
    with_srs_only:
      "\n- **SRS Lookup First:** Use `req-srs-lookup` (`ids`, `prefix`, `section`, `query`, `include_next_ids`) for targeted `REQUIREMENTS.md` queries before falling back to `grep`/`read`.\n",
    none: "\n",
  },
  AUDIT_LEDGER_BLOCK: {
    enabled:
      "- **CRITICAL**: Use session-scoped `req-verification` (`verification@1`, 2 actions only, no manual `auditId` or `revision` parameters) for every requirement audit: call `req-verification({ \"action\": \"status\" })` to auto-initialize/resume the in-scope ID list and auto-invalidate stale verdicts after edits, inspect `next_pending_ids`, `stale_ids`, `tool_gates`, and `blockers`, then record verified batches via `req-verification({ \"action\": \"record\", \"items\": [{ \"id\": \"<ID>\", \"status\": \"OK\" | \"FAIL\", \"evidence\": \"<pointer-or-proof>\" }] })`. `PENDING` means unexamined; never mark `OK` without evidence. Continue autonomously in bounded batches until `pending_count == 0`; context economy never reduces scope. Do not advance, update docs, or deliver while any ID is `PENDING` or `FAIL` or tool gates fail.\n"
      + "- **CRITICAL**: If a limit/error interrupts auditing (or if durable storage is unavailable), emit JSON with `result: \"error\"`, `\"ERROR: Requirement audit interrupted!\"`, concrete blocker, partial ledger counts (`ok_count`, `fail_count`, `pending_count`), remaining IDs, and a self-contained resume instruction. On resume, validate completed steps and their effects, call `req-verification({ \"action\": \"status\" })` (which auto-invalidates stale verdicts), re-verify all `PENDING` or `stale_ids`, and finish all remaining IDs; without usable state, audit from the beginning.\n",
    none: "",
  },
  DELTA_FIELDS: {
    change_new:
      "  - `requirement_delta`: Patch-style requirement changes (`Before → After`) or required conflict table.\n"
      + "  - `design_delta`: Impacted modules, interfaces, contracts, and data flows traced to `DES-*`/`REQ-*`, or `\"N/A — no architectural or interface change\"`.\n"
      + "  - `implementation_delta`: Patch-oriented source/test changes traced to requirement IDs.\n"
      + "  - `verification_delta`: Audited IDs (`req-verification` counts), `req-static-check` summary, `req-test` verdict/command/failed counts and names (or N/A reason).\n",
    fix_cover_implement_refactor:
      "  - `requirement_delta`: Incompatible-requirements conflict table when applicable, or `\"N/A — requirements unchanged\"`.\n"
      + "  - `design_delta`: Impacted modules, interfaces, contracts, and data flows traced to `DES-*`/`REQ-*`, or `\"N/A — no architectural or interface change\"`.\n"
      + "  - `implementation_delta`: Patch-oriented source/test changes traced to requirement IDs.\n"
      + "  - `verification_delta`: Audited IDs (`req-verification` counts), `req-static-check` summary, `req-test` verdict/command/failed counts and names (or N/A reason).\n",
    check:
      "  - `implementation_delta`: Patch-oriented plan for `FAIL` requirements traced to IDs, or N/A when all pass.\n",
    none: "",
  },
  RESULT_DESC: {
    check:
      "Set to `\"ok\"` ONLY when 100% of audited requirements are `OK`, `req-srs-lint` passes, and `req-static-check` passes (or is `N/A` on `NO_SOURCE_CODE_DETECTED`); set to `\"error\"` on any violation, lint `FAIL`, `INCOMPLETE` static-check, or blockage.",
    cover:
      "Set to `\"ok\"` on successful coverage delivery OR when full `req-verification` evidence confirms all requirements are already covered (`\"All requirements are already covered. No changes needed.\"` with `next_commands: []`); set to `\"error\"` on failure, blockage, or unverified empty diff.",
    standard:
      "Set to `\"ok\"` on success or `\"error\"` on failure, blockage, or unverified no-change termination.",
  },
  COMMIT_FIELD: {
    mutating:
      "  - `commit_message` (optional; required when delivering verified changes under `host-commit@1`): Single-line `\"<TYPE>(<COMPONENT>)<BREAKING>: <DESCRIPTION> [useReq]\"` string (optional body `<= 10` lines, no AI attribution); omit when no changes are delivered.\n",
    readonly: "",
  },
  JSON_EXAMPLES: {
    base_readonly:
      "```json\n"
      + "{\"result\":\"ok\",\"summary\":\"Completed read-only analysis.\",\"outcome\":\"Identified 1 defect in src/app.py.\",\"evidence\":\"src/app.py#run (L10-L24)\",\"assumptions\":\"None.\",\"next_workflow\":\"Run /req-fix to resolve the defect.\",\"next_commands\":[{\"command\":\"/req-fix\",\"text\":\"Fix defect in src/app.py#run (L10-L24) violating REQ-001.\"}]}\n"
      + "```\n"
      + "```json\n"
      + "{\"result\":\"error\",\"summary\":\"Blocked due to missing required tool.\",\"outcome\":\"ERROR: Required tools are not registered or accessible!\",\"evidence\":\"Declared tool list missing req-trace.\",\"assumptions\":\"None.\",\"next_workflow\":\"No next action required until tools are registered.\",\"next_commands\":[]}\n"
      + "```",
    base_mutating:
      "```json\n"
      + "{\"result\":\"ok\",\"summary\":\"Updated target document cleanly.\",\"outcome\":\"Document validated and ready for host delivery.\",\"evidence\":\"usereq/docs/REQUIREMENTS.md (L1-L40)\",\"assumptions\":\"None.\",\"next_workflow\":\"No next action required.\",\"next_commands\":[],\"commit_message\":\"docs(srs): update specification document [useReq]\"}\n"
      + "```\n"
      + "```json\n"
      + "{\"result\":\"error\",\"summary\":\"Blocked by validation failure.\",\"outcome\":\"ERROR: Required tools are not registered or accessible!\",\"evidence\":\"Validation error details.\",\"assumptions\":\"None.\",\"next_workflow\":\"No next action required.\",\"next_commands\":[]}\n"
      + "```",
    check:
      "```json\n"
      + "{\"result\":\"ok\",\"summary\":\"All requirements verified OK.\",\"outcome\":\"All requirements are already covered. No changes needed.\",\"implementation_delta\":\"N/A — all requirements pass.\",\"evidence\":\"req-verification: 10/10 OK; req-srs-lint: OK; req-static-check: PASS.\",\"assumptions\":\"None.\",\"next_workflow\":\"No next action required.\",\"next_commands\":[]}\n"
      + "```\n"
      + "```json\n"
      + "{\"result\":\"error\",\"summary\":\"Compliance check found 1 FAIL requirement.\",\"outcome\":\"REQ-002 failed compliance audit.\",\"implementation_delta\":\"Update src/app.py#check (L12-L20) to satisfy REQ-002.\",\"evidence\":\"req-verification: 9/10 OK, 1 FAIL (REQ-002).\",\"assumptions\":\"None.\",\"next_workflow\":\"Run /req-fix for REQ-002.\",\"next_commands\":[{\"command\":\"/req-fix\",\"text\":\"Fix REQ-002 violation in src/app.py#check (L12-L20).\"}]}\n"
      + "```",
    code_mutating:
      "```json\n"
      + "{\"result\":\"ok\",\"summary\":\"Implemented and verified scoped changes.\",\"outcome\":\"All in-scope requirements verified OK and ready for host delivery.\",\"requirement_delta\":\"N/A — requirements unchanged\",\"design_delta\":\"N/A — no architectural or interface change\",\"implementation_delta\":\"Updated src/app.py#run (REQ-001) and tests/test_app.py.\",\"verification_delta\":\"req-verification: 2/2 OK; req-static-check: PASS; req-test: PASS.\",\"evidence\":\"src/app.py#run (L10-L24); tests/test_app.py (L5-L18)\",\"assumptions\":\"None.\",\"next_workflow\":\"No next action required.\",\"next_commands\":[],\"commit_message\":\"fix(app): restore REQ-001 behavior [useReq]\"}\n"
      + "```\n"
      + "```json\n"
      + "{\"result\":\"error\",\"summary\":\"Blocked by static-check INCOMPLETE.\",\"outcome\":\"ERROR: Request failed due to inability to complete static analysis!\",\"requirement_delta\":\"N/A\",\"design_delta\":\"N/A\",\"implementation_delta\":\"No changes delivered.\",\"verification_delta\":\"req-static-check: INCOMPLETE (missing checker).\",\"evidence\":\"req-static-check output: INCOMPLETE.\",\"assumptions\":\"None.\",\"next_workflow\":\"No next action required until static-check completes.\",\"next_commands\":[]}\n"
      + "```",
  },
  RESPONSE_LANG: {
    user: "the user request language",
    english: "English",
  },
  RESUME_CLAUSE: {
    auditing: ", except when resuming an audit via `req-verification`",
    none: "",
  },
  RESUME_START: {
    auditing: " (or the recorded audit step when resuming)",
    none: "",
  },
};

/**
 * @brief Compares two strings strictly by UTF-16 code-unit order.
 * @param[in] left {string} Left string.
 * @param[in] right {string} Right string.
 * @return {number} Negative, zero, or positive ordering result.
 */
function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * @brief Resolves builder directory and file paths with defaults anchored to the repository root.
 * @param[in] options {PromptsBuilderPaths} Optional path overrides.
 * @return {{ blueprintsDir: string; partialsDir: string; resourcesDir: string; promptsDir: string; contractPath: string }} Complete resolved path set.
 */
function resolveBuilderPaths(options: PromptsBuilderPaths = {}): {
  blueprintsDir: string;
  partialsDir: string;
  resourcesDir: string;
  promptsDir: string;
  contractPath: string;
} {
  const resourcesDir = options.resourcesDir ?? path.join(DEFAULT_REPO_ROOT, "src", "resources");
  return {
    blueprintsDir: options.blueprintsDir ?? path.join(DEFAULT_REPO_ROOT, "scripts", "prompts_src"),
    partialsDir: options.partialsDir ?? path.join(DEFAULT_REPO_ROOT, "scripts", "prompts_partials"),
    resourcesDir,
    promptsDir: options.promptsDir ?? path.join(resourcesDir, "prompts"),
    contractPath: options.contractPath ?? path.join(resourcesDir, "pi-prompts-contract.json"),
  };
}

/**
 * @brief Builds the canonical placeholder-rule object for one workflow profile.
 * @param[in] profile {WorkflowProfile} Workflow profile entry.
 * @return {{ ARGS: ContractPlaceholderRule; COMMIT: ContractPlaceholderRule; CONTEXT_FILES: ContractPlaceholderRule }} Placeholder cardinality specification.
 * @satisfies REQ-1124
 */
export function buildProfilePlaceholders(profile: WorkflowProfile): {
  ARGS: ContractPlaceholderRule;
  COMMIT: ContractPlaceholderRule;
  CONTEXT_FILES: ContractPlaceholderRule;
} {
  return {
    ARGS: { min: profile.argsCount, max: profile.argsCount },
    COMMIT: { min: profile.commitCount, max: profile.commitCount },
    CONTEXT_FILES: { min: 1, max: 1, section: "terminal" },
  };
}

/**
 * @brief Validates internal self-consistency of the declarative workflow profile registry.
 * @details Ensures every profile uses verified tools, deduplicated tool lists, valid kinds, and valid `allowedNext` slash commands. Runtime is O(W * T). Side effects: none.
 * @param[in] profiles {ReadonlyMap<string, WorkflowProfile>} Profile map keyed by `<name>.md`.
 * @return {void} No return value.
 * @throws {Error} Throws when any profile violates registry invariants.
 * @satisfies DES-077, REQ-1113, REQ-1115
 */
export function validateProfileRegistry(
  profiles: ReadonlyMap<string, WorkflowProfile> = WORKFLOW_PROFILES,
): void {
  for (const [filename, profile] of profiles.entries()) {
    const expectedFilename = `${profile.name}.md`;
    if (filename !== expectedFilename) {
      throw new Error(`Profile key mismatch: key='${filename}', expected='${expectedFilename}'`);
    }
    if (profile.kind !== "prompt" && profile.kind !== "legacy") {
      throw new Error(`${filename}: unsupported workflow kind '${String(profile.kind)}'`);
    }
    const unknownTools = [...new Set(profile.tools)].filter((tool) => !ALLOWED_TOOLS.has(tool)).sort(compareCodeUnits);
    if (unknownTools.length > 0) {
      throw new Error(`${filename}: unknown tools in profile [${unknownTools.join(", ")}]`);
    }
    if (profile.tools.length !== new Set(profile.tools).size) {
      throw new Error(`${filename}: duplicate tool entries in profile`);
    }
    for (const cmd of profile.allowedNext) {
      if (!cmd.startsWith("/") || !SLASH_COMMANDS.has(cmd.slice(1))) {
        throw new Error(`${filename}: unknown allowedNext slash command '${cmd}'`);
      }
    }
  }
}

/**
 * @brief Splits a shell-style argument tail supporting single quotes, double quotes, and backslash escapes.
 * @details Mirrors `shlex.split` without invoking any shell process. Runtime is O(N) in input length. Side effects: none.
 * @param[in] rawArgs {string} Raw argument tail after the partial name.
 * @return {string[]} Parsed argument tokens.
 * @throws {Error} Throws on unterminated quotes or trailing escapes.
 */
function splitDirectiveTokens(rawArgs: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let inToken = false;
  let quote: "'" | '"' | null = null;

  for (let i = 0; i < rawArgs.length; i += 1) {
    const ch = rawArgs[i]!;
    if (quote === "'") {
      if (ch === "'") {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === '"') {
        quote = null;
      } else if (ch === "\\" && i + 1 < rawArgs.length) {
        const next = rawArgs[i + 1]!;
        if (next === '"' || next === "\\" || next === "$" || next === "`") {
          current += next;
          i += 1;
        } else {
          current += ch;
        }
      } else {
        current += ch;
      }
      continue;
    }
    if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(current);
        current = "";
        inToken = false;
      }
      continue;
    }
    inToken = true;
    if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (ch === "\\" && i + 1 < rawArgs.length) {
      current += rawArgs[i + 1]!;
      i += 1;
    } else {
      current += ch;
    }
  }

  if (quote !== null) {
    throw new Error(`Unterminated quote in directive arguments: ${rawArgs}`);
  }
  if (inToken) {
    tokens.push(current);
  }
  return tokens;
}

/**
 * @brief Parses `KEY="VALUE"` tokens from an include directive and expands named presets.
 * @param[in] rawArgs {string} Raw argument tail after the partial name.
 * @return {Map<string, string>} Uppercase variable names mapped to substituted values.
 * @throws {Error} Throws on malformed tokens or unknown preset values.
 */
function parseDirectiveArgs(rawArgs: string): Map<string, string> {
  const params = new Map<string, string>();
  if (rawArgs.trim() === "") {
    return params;
  }
  for (const token of splitDirectiveTokens(rawArgs)) {
    const eqIndex = token.indexOf("=");
    if (eqIndex === -1) {
      throw new Error(`Malformed directive argument: '${token}'`);
    }
    const upperKey = token.slice(0, eqIndex).toUpperCase();
    const rawValue = token.slice(eqIndex + 1);
    const presetTable = PRESETS[upperKey];
    if (presetTable !== undefined) {
      if (!Object.prototype.hasOwnProperty.call(presetTable, rawValue)) {
        const valid = Object.keys(presetTable).sort(compareCodeUnits).join(", ");
        throw new Error(`Unknown preset '${rawValue}' for ${upperKey}; expected one of [${valid}]`);
      }
      params.set(upperKey, presetTable[rawValue]!);
    } else {
      params.set(upperKey, rawValue);
    }
  }
  return params;
}

/**
 * @brief Checks whether a line is the canonical `REQ-1088`/`REQ-1089` configuration-protection prohibition clause.
 * @param[in] line {string} Single rendered prompt line.
 * @return {boolean} `true` when the line is the canonical prohibition clause.
 */
function isForbiddenConfigProhibitionLine(line: string): boolean {
  return (
    line.includes("~/.config/pi-usereq")
    && line.includes("NEVER modify")
    && line.includes("`req-static-check`")
  );
}

/**
 * @brief Checks whether a line is the canonical `REQ-1146` explicit-request-only release-tool prohibition clause.
 * @param[in] line {string} Single rendered prompt line.
 * @return {boolean} `true` when the line is the canonical explicit-request-only `req-release` clause.
 * @satisfies REQ-1146
 */
function isExplicitRequestOnlyReleaseToolLine(line: string): boolean {
  return (
    line.includes("Explicit-Request-Only Release Tool")
    && line.includes("Never invoke `req-release`")
    && line.includes("NOT required by the Pre-Execution Tool Availability Check")
  );
}

/**
 * @brief Validates declarative workflow-profile constraints against rendered Markdown content.
 * @param[in] profile {WorkflowProfile} Canonical workflow profile.
 * @param[in] content {string} Rendered Markdown prompt content.
 * @return {void} No return value.
 * @throws {Error} Throws when placeholder cardinality, terminal section, or tool declarations mismatch.
 * @satisfies DES-077, REQ-1011, REQ-1028, REQ-1029, REQ-1033, REQ-1115
 */
function validateProfileConstraints(profile: WorkflowProfile, content: string): void {
  const promptName = `${profile.name}.md`;
  const argsCount = content.split("%%ARGS%%").length - 1;
  const commitCount = content.split("%%COMMIT%%").length - 1;
  const contextCount = content.split("%%CONTEXT_FILES%%").length - 1;

  if (argsCount !== profile.argsCount) {
    throw new Error(`${promptName}: expected %%ARGS%% count ${profile.argsCount}, found ${argsCount}`);
  }
  if (commitCount !== profile.commitCount) {
    throw new Error(`${promptName}: expected %%COMMIT%% count ${profile.commitCount}, found ${commitCount}`);
  }
  if (contextCount !== 1) {
    throw new Error(`${promptName}: expected %%CONTEXT_FILES%% count 1, found ${contextCount}`);
  }

  const ctxHeading = "\n## Context Files\n";
  const ctxIdx = content.lastIndexOf(ctxHeading);
  if (ctxIdx === -1) {
    throw new Error(`${promptName}: missing terminal '## Context Files' section`);
  }
  const beforeCtx = content.slice(0, ctxIdx);
  const afterCtx = content.slice(ctxIdx + ctxHeading.length);
  if (beforeCtx.includes("%%CONTEXT_FILES%%")) {
    throw new Error(`${promptName}: %%CONTEXT_FILES%% appears outside terminal '## Context Files' section`);
  }
  if (/^##\s+/m.test(afterCtx)) {
    throw new Error(`${promptName}: '## Context Files' section is not terminal`);
  }
  if (!content.replace(/\n+$/, "").endsWith("%%CONTEXT_FILES%%")) {
    throw new Error(`${promptName}: must end with %%CONTEXT_FILES%% in terminal '## Context Files' section`);
  }

  const preExecMatch = content.match(PRE_EXEC_LINE_RE);
  if (!preExecMatch || !preExecMatch.groups?.tools) {
    throw new Error(`${promptName}: missing Pre-Execution Tool Availability Check declaration`);
  }
  const declaredOrder = [...preExecMatch.groups.tools.matchAll(TOOL_TOKEN_RE)].map((m) => m[1]!);
  if (
    declaredOrder.length !== profile.tools.length
    || declaredOrder.some((tool, index) => tool !== profile.tools[index])
  ) {
    throw new Error(
      `${promptName}: declared tools [${declaredOrder.join(", ")}] do not match profile tools [${profile.tools.join(", ")}]`,
    );
  }

  const declaredTools = new Set(declaredOrder);
  for (const line of content.split("\n")) {
    if (isForbiddenConfigProhibitionLine(line) || isExplicitRequestOnlyReleaseToolLine(line)) {
      continue;
    }
    const lineTools = new Set<string>();
    for (const match of line.matchAll(TOOL_TOKEN_RE)) {
      lineTools.add(match[1]!);
    }
    for (const match of line.matchAll(TOOL_CALL_RE)) {
      lineTools.add(match[1]!);
    }
    const undeclared = [...lineTools].filter((tool) => !declaredTools.has(tool)).sort(compareCodeUnits);
    if (undeclared.length > 0) {
      throw new Error(
        `${promptName}: tool(s) [${undeclared.join(", ")}] used in prompt body but not declared in Pre-Execution Tool Availability Check`,
      );
    }
  }
}

/**
 * @brief Validates formatting, placeholder, placement, and tool invariants on rendered prompt Markdown.
 * @details Enforces LF line endings, 40,000-character budget, zero leftover `{{...}}` directives, zero TABs, placeholder allowlist and cardinality, unbackticked `%%COMMIT%%`/`%%GUIDELINES_FILES%%`, verified tool allowlist, and full `WORKFLOW_PROFILES` constraints for canonical filenames. Runtime is O(N) in content length. Side effects: none.
 * @param[in] promptName {string} Prompt filename used in diagnostics and profile lookup.
 * @param[in] content {string} Rendered UTF-8 Markdown content.
 * @return {void} No return value.
 * @throws {Error} Throws on any formatting, placeholder, budget, or tool-whitelist violation.
 * @satisfies DES-058, DES-078, REQ-1011, REQ-1026, REQ-1028, REQ-1029, REQ-1033, REQ-1112, REQ-1113, REQ-1115
 */
export function validateRenderedPrompt(promptName: string, content: string): void {
  if (content.includes("\r")) {
    throw new Error(`${promptName}: contains forbidden CR/CRLF line ending`);
  }
  if (content.length > MAX_PROMPT_CHARS) {
    throw new Error(
      `${promptName}: rendered length ${content.length} exceeds per-prompt budget ${MAX_PROMPT_CHARS}`,
    );
  }
  const unresolved = content.match(UNRESOLVED_VAR_RE);
  if (unresolved && unresolved.length > 0) {
    throw new Error(`${promptName}: unresolved or leftover template directive [${unresolved.join(", ")}]`);
  }
  if (content.includes("\t")) {
    throw new Error(`${promptName}: contains forbidden TAB character`);
  }
  const placeholders = new Set(content.match(PLACEHOLDER_RE) ?? []);
  const unknownPlaceholders = [...placeholders]
    .filter((token) => !ALLOWED_PLACEHOLDERS.has(token))
    .sort(compareCodeUnits);
  if (unknownPlaceholders.length > 0) {
    throw new Error(`${promptName}: malformed or unknown placeholders [${unknownPlaceholders.join(", ")}]`);
  }
  if (content.split("%%ARGS%%").length - 1 > 1) {
    throw new Error(`${promptName}: contains more than one %%ARGS%% placeholder`);
  }
  if (content.split("%%COMMIT%%").length - 1 > 1) {
    throw new Error(`${promptName}: contains more than one %%COMMIT%% placeholder`);
  }
  if (content.split("%%CONTEXT_FILES%%").length - 1 > 1) {
    throw new Error(`${promptName}: contains more than one %%CONTEXT_FILES%% placeholder`);
  }
  for (const token of FORBIDDEN_BACKTICKED_PLACEHOLDERS) {
    if (content.includes(`\`${token}\``)) {
      throw new Error(`${promptName}: forbidden inline backticked placeholder \`${token}\``);
    }
  }
  if (content.includes("git-status")) {
    throw new Error(`${promptName}: forbidden reference to nonexistent tool git-status`);
  }
  if (/\breq\s+--[a-z]/.test(content)) {
    throw new Error(`${promptName}: forbidden legacy CLI parameter 'req --...'`);
  }

  for (const match of content.matchAll(TOOL_TOKEN_RE)) {
    const token = match[1]!;
    if (!ALLOWED_TOOLS.has(token)) {
      throw new Error(
        `${promptName}: unverified tool token \`${token}\` (workflow slash commands must use \`/req-...\`)`,
      );
    }
  }
  for (const match of content.matchAll(TOOL_CALL_RE)) {
    const token = match[1]!;
    if (!ALLOWED_TOOLS.has(token)) {
      throw new Error(`${promptName}: unverified tool invocation \`${token}(...)\``);
    }
  }

  const profile = WORKFLOW_PROFILES.get(promptName);
  if (profile !== undefined) {
    validateProfileConstraints(profile, content);
  }
}

/**
 * @brief Renders one prompt blueprint into a self-contained validated Markdown string.
 * @details Expands `{{INCLUDE: <partial> ...}}` lines from `partialsDir`, substitutes directive parameters, normalizes the single trailing LF, and validates the rendered output. Runtime is O(L + P) over blueprint and included partial lengths. Side effects are limited to filesystem reads.
 * @param[in] blueprintPath {string} Absolute or relative path to the blueprint Markdown file.
 * @param[in] partialsDir {string} Directory containing reusable partial Markdown files.
 * @return {string} Deterministic rendered prompt Markdown text.
 * @throws {Error} Throws on missing partial, unresolved variable, or validation failure.
 * @satisfies DES-076, DES-077, REQ-1011, REQ-1112, REQ-1113
 */
export function renderBlueprint(
  blueprintPath: string,
  partialsDir: string = path.join(DEFAULT_REPO_ROOT, "scripts", "prompts_partials"),
): string {
  const blueprintName = path.basename(blueprintPath);
  const sourceText = fs.readFileSync(blueprintPath, "utf8");
  const sourceLines = sourceText.split(/\r?\n/);
  if (sourceLines.length > 0 && sourceLines[sourceLines.length - 1] === "") {
    sourceLines.pop();
  }

  const renderedLines: string[] = [];
  for (const line of sourceLines) {
    const match = line.match(INCLUDE_RE);
    if (!match) {
      renderedLines.push(line);
      continue;
    }
    const partialName = match[1]!;
    const rawArgs = match[2] ?? "";
    const partialPath = path.join(partialsDir, `${partialName}.md`);
    if (!fs.existsSync(partialPath) || !fs.statSync(partialPath).isFile()) {
      throw new Error(`Missing partial ${partialPath} referenced by ${blueprintName}`);
    }
    const params = parseDirectiveArgs(rawArgs);
    let partialText = fs.readFileSync(partialPath, "utf8");
    for (const [key, value] of params.entries()) {
      partialText = partialText.split(`{{${key}}}`).join(value);
    }
    const unresolved = partialText.match(UNRESOLVED_VAR_RE);
    if (unresolved && unresolved.length > 0) {
      throw new Error(
        `Unresolved template variables [${unresolved.join(", ")}] in ${partialName}.md for ${blueprintName}`,
      );
    }
    renderedLines.push(partialText.replace(/\n+$/, ""));
  }

  const rendered = `${renderedLines.join("\n").replace(/\n+$/, "")}\n`;
  validateRenderedPrompt(blueprintName, rendered);
  return rendered;
}

/**
 * @brief Lists all `.md` prompt blueprint files in deterministic lexicographic order.
 * @param[in] blueprintsDir {string} Blueprint source directory.
 * @return {string[]} Sorted absolute file paths to blueprint `.md` files.
 * @satisfies DES-077
 */
export function collectBlueprints(
  blueprintsDir: string = path.join(DEFAULT_REPO_ROOT, "scripts", "prompts_src"),
): string[] {
  if (!fs.existsSync(blueprintsDir) || !fs.statSync(blueprintsDir).isDirectory()) {
    return [];
  }
  return fs
    .readdirSync(blueprintsDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => entry.name)
    .sort(compareCodeUnits)
    .map((name) => path.join(blueprintsDir, name));
}

/**
 * @brief Resolves whether canonical 15-prompt inventory enforcement applies for the target blueprint directory.
 * @param[in] blueprintsDir {string} Blueprint directory under inspection.
 * @param[in] expectedPrompts {ReadonlySet<string> | undefined} Explicit override inventory.
 * @return {ReadonlySet<string> | null} Inventory set when enforced, or `null` for isolated custom fixtures.
 */
function resolveExpectedPrompts(
  blueprintsDir: string,
  expectedPrompts?: ReadonlySet<string>,
): ReadonlySet<string> | null {
  if (expectedPrompts !== undefined) {
    return expectedPrompts;
  }
  const defaultBlueprintsDir = path.resolve(DEFAULT_REPO_ROOT, "scripts", "prompts_src");
  if (path.resolve(blueprintsDir) === defaultBlueprintsDir) {
    return EXPECTED_PROMPT_NAMES;
  }
  return null;
}

/**
 * @brief Renders and writes every bundled prompt file deterministically to disk.
 * @details Validates the profile registry, enforces canonical inventory parity when applicable, renders every blueprint against `partialsDir`, and writes UTF-8 LF files into `promptsDir`. Runtime is O(N * M). Side effects: creates `promptsDir` if absent and writes `.md` files.
 * @param[in] options {PromptsBuilderPaths & { expectedPrompts?: ReadonlySet<string> }} Optional path and inventory overrides.
 * @return {string[]} Absolute paths of written prompt files.
 * @throws {Error} Throws when no blueprints exist, inventory mismatches, or validation fails.
 * @satisfies DES-077, REQ-1121
 */
export function buildAllPrompts(
  options: PromptsBuilderPaths & { expectedPrompts?: ReadonlySet<string> } = {},
): string[] {
  validateProfileRegistry();
  const resolved = resolveBuilderPaths(options);
  const blueprints = collectBlueprints(resolved.blueprintsDir);
  if (blueprints.length === 0) {
    throw new Error(`No prompt blueprints found in ${resolved.blueprintsDir}`);
  }
  const inventory = resolveExpectedPrompts(resolved.blueprintsDir, options.expectedPrompts);
  if (inventory !== null) {
    const blueprintNames = new Set(blueprints.map((bp) => path.basename(bp)));
    const missing = [...inventory].filter((name) => !blueprintNames.has(name)).sort(compareCodeUnits);
    const unexpected = [...blueprintNames].filter((name) => !inventory.has(name)).sort(compareCodeUnits);
    if (missing.length > 0) {
      throw new Error(`Missing expected prompt blueprint(s): [${missing.join(", ")}]`);
    }
    if (unexpected.length > 0) {
      throw new Error(`Unexpected prompt blueprint(s): [${unexpected.join(", ")}]`);
    }
  }

  fs.mkdirSync(resolved.promptsDir, { recursive: true });
  const written: string[] = [];
  for (const blueprint of blueprints) {
    const rendered = renderBlueprint(blueprint, resolved.partialsDir);
    const target = path.join(resolved.promptsDir, path.basename(blueprint));
    fs.writeFileSync(target, Buffer.from(rendered, "utf8"));
    written.push(target);
  }
  return written;
}

/**
 * @brief Verifies every generated prompt matches its blueprint and partials byte-for-byte.
 * @details Detects missing blueprints, unexpected blueprints, orphan prompts without blueprints, missing generated prompts, CRLF drift, and content drift without modifying any file. Runtime is O(N * M). Side effects are limited to filesystem reads.
 * @param[in] options {PromptsBuilderPaths & { expectedPrompts?: ReadonlySet<string> }} Optional path and inventory overrides.
 * @return {string[]} List of drift diagnostic messages (empty when clean).
 * @satisfies DES-077, REQ-1121
 */
export function checkAllPrompts(
  options: PromptsBuilderPaths & { expectedPrompts?: ReadonlySet<string> } = {},
): string[] {
  validateProfileRegistry();
  const resolved = resolveBuilderPaths(options);
  const blueprints = collectBlueprints(resolved.blueprintsDir);
  if (blueprints.length === 0) {
    return [`No prompt blueprints found in ${resolved.blueprintsDir}`];
  }

  const blueprintNames = new Set(blueprints.map((bp) => path.basename(bp)));
  const existingNames = new Set(
    fs.existsSync(resolved.promptsDir) && fs.statSync(resolved.promptsDir).isDirectory()
      ? fs
          .readdirSync(resolved.promptsDir, { withFileTypes: true })
          .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
          .map((entry) => entry.name)
      : [],
  );

  const drifts: string[] = [];
  const inventory = resolveExpectedPrompts(resolved.blueprintsDir, options.expectedPrompts);
  if (inventory !== null) {
    for (const missingBp of [...inventory].filter((n) => !blueprintNames.has(n)).sort(compareCodeUnits)) {
      drifts.push(`Missing expected prompt blueprint: ${path.join(resolved.blueprintsDir, missingBp)}`);
    }
    for (const unexpectedBp of [...blueprintNames].filter((n) => !inventory.has(n)).sort(compareCodeUnits)) {
      drifts.push(`Unexpected prompt blueprint outside inventory: ${path.join(resolved.blueprintsDir, unexpectedBp)}`);
    }
  }
  for (const extra of [...existingNames].filter((n) => !blueprintNames.has(n)).sort(compareCodeUnits)) {
    drifts.push(`Orphan prompt without blueprint: ${path.join(resolved.promptsDir, extra)}`);
  }

  for (const blueprint of blueprints) {
    const expected = renderBlueprint(blueprint, resolved.partialsDir);
    const target = path.join(resolved.promptsDir, path.basename(blueprint));
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
      drifts.push(`Missing generated prompt: ${target}`);
      continue;
    }
    const actualBytes = fs.readFileSync(target);
    const expectedBytes = Buffer.from(expected, "utf8");
    if (!actualBytes.equals(expectedBytes)) {
      const normalized = Buffer.from(actualBytes.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
      if (normalized.equals(expectedBytes)) {
        drifts.push(`CRLF line-ending drift detected in ${target}; run node scripts/build-prompts.mjs --build`);
      } else {
        drifts.push(`Drift detected in ${target}; run node scripts/build-prompts.mjs --build`);
      }
    }
  }

  return drifts;
}

/**
 * @brief Extracts and verifies the single uniform SemVer declared in all bundled prompt front-matter blocks.
 * @param[in] promptsDir {string} Directory containing bundled `*.md` prompt files.
 * @return {string} Uniform stable `X.Y.Z` SemVer string.
 * @throws {Error} Throws when no prompt files exist, a version header is missing, or versions diverge.
 * @satisfies DES-079, REQ-1122
 */
function extractUniformPromptVersion(promptsDir: string): string {
  const promptFiles = collectBlueprints(promptsDir);
  if (promptFiles.length === 0) {
    throw new Error(`No prompt files found in ${promptsDir}`);
  }
  const versions = new Set<string>();
  for (const filePath of promptFiles) {
    const text = fs.readFileSync(filePath, "utf8");
    const match = text.match(FRONTMATTER_VERSION_RE);
    if (!match || !match[1]) {
      throw new Error(`${path.basename(filePath)}: missing valid SemVer front-matter version`);
    }
    versions.add(match[1]);
  }
  if (versions.size !== 1) {
    throw new Error(`Inconsistent prompt front-matter versions: [${[...versions].sort(compareCodeUnits).join(", ")}]`);
  }
  return [...versions][0]!;
}

/**
 * @brief Computes lowercase 64-character hex SHA-256 digest of a file's raw bytes.
 * @param[in] filePath {string} Regular file path.
 * @return {string} Lowercase SHA-256 hex digest.
 * @satisfies REQ-1123
 */
function sha256FileHex(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

/**
 * @brief Scans published `instructions/`, `prompts/`, and `templates/` directories under `resourcesDir` without following symlinks.
 * @param[in] resourcesDir {string} Directory containing `instructions/`, `prompts/`, and `templates/`.
 * @return {ContractFileEntry[]} Lexicographically sorted asset entries with POSIX relative paths and SHA-256 digests.
 * @throws {Error} Throws on missing asset directories, symlinks, non-regular entries, or path escapes.
 * @satisfies DES-079, REQ-1123, REQ-1125
 */
function collectPublishedAssets(resourcesDir: string): ContractFileEntry[] {
  const resolvedRoot = path.resolve(resourcesDir);
  const entries: ContractFileEntry[] = [];

  for (const [subdirName, role] of PUBLISHED_ASSET_DIRS) {
    const subdir = path.join(resourcesDir, subdirName);
    let subdirStat: fs.Stats;
    try {
      subdirStat = fs.lstatSync(subdir);
    } catch {
      throw new Error(`Missing published asset directory: ${subdir}`);
    }
    if (subdirStat.isSymbolicLink()) {
      throw new Error(`Symlink asset directory forbidden: ${subdir}`);
    }
    if (!subdirStat.isDirectory()) {
      throw new Error(`Published asset path is not a directory: ${subdir}`);
    }

    const visit = (currentDir: string): void => {
      const names = fs.readdirSync(currentDir).sort(compareCodeUnits);
      for (const name of names) {
        const itemPath = path.join(currentDir, name);
        const itemStat = fs.lstatSync(itemPath);
        if (itemStat.isSymbolicLink()) {
          throw new Error(`Symlink asset forbidden: ${itemPath}`);
        }
        if (itemStat.isDirectory()) {
          visit(itemPath);
          continue;
        }
        if (!itemStat.isFile()) {
          throw new Error(`Non-regular asset file forbidden: ${itemPath}`);
        }
        const resolvedItem = path.resolve(itemPath);
        if (!resolvedItem.startsWith(`${resolvedRoot}${path.sep}`)) {
          throw new Error(`Asset escapes source directory: ${itemPath}`);
        }
        const relPosix = path.relative(resourcesDir, itemPath).split(path.sep).join("/");
        entries.push({
          path: relPosix,
          role,
          sha256: sha256FileHex(itemPath),
        });
      }
    };
    visit(subdir);
  }

  entries.sort((left, right) => compareCodeUnits(left.path, right.path));
  return entries;
}

/**
 * @brief Builds the deterministic v1 `pi-prompts-contract.json` manifest object.
 * @details Derives `promptVersion` from bundled prompt front matter, hashes all published `prompts/`, `instructions/`, and `templates/` regular files, and serializes all 15 centralized `WORKFLOW_PROFILES` in deterministic lexicographic order. Runtime is O(B) in total asset byte size. Side effects are limited to filesystem reads.
 * @param[in] resourcesDir {string} Directory containing `prompts/`, `instructions/`, and `templates/`.
 * @param[in] minPiUseReq {string} Minimum compatible `pi-usereq` SemVer (`X.Y.Z`).
 * @param[in] capabilities {readonly SupportedContractCapability[]} Declared capability tokens.
 * @return {PromptsContractV1} Complete deterministic v1 contract manifest object.
 * @throws {Error} Throws when registry, SemVer, or asset invariants fail.
 * @satisfies DES-079, REQ-1121, REQ-1122, REQ-1123, REQ-1124
 */
export function buildContractManifest(
  resourcesDir: string = path.join(DEFAULT_REPO_ROOT, "src", "resources"),
  minPiUseReq: string = CONTRACT_MIN_PI_USEREQ,
  capabilities: readonly SupportedContractCapability[] = SUPPORTED_CONTRACT_CAPABILITIES,
): PromptsContractV1 {
  validateProfileRegistry();
  if (!SEMVER_RE.test(minPiUseReq)) {
    throw new Error(`Invalid minPiUseReq SemVer: '${minPiUseReq}'`);
  }
  const promptVersion = extractUniformPromptVersion(path.join(resourcesDir, "prompts"));
  const files = collectPublishedAssets(resourcesDir);
  const workflows: ContractWorkflowEntry[] = [...WORKFLOW_PROFILES.values()]
    .sort((left, right) => compareCodeUnits(left.name, right.name))
    .map((profile) => ({
      name: profile.name,
      kind: profile.kind,
      file: `prompts/${profile.name}.md`,
      input: profile.inputMode,
      requiredDocs: [...profile.requiredDocs],
      tools: [...profile.tools],
      placeholders: buildProfilePlaceholders(profile),
      writes: profile.writes,
      resultFields: [...profile.resultFields],
      allowedNext: [...profile.allowedNext],
    }));

  return {
    schemaVersion: SUPPORTED_CONTRACT_SCHEMA_VERSION,
    promptVersion,
    minPiUseReq,
    capabilities: [...capabilities],
    files,
    workflows,
  };
}

/**
 * @brief Writes the deterministic formatted `pi-prompts-contract.json` manifest to disk.
 * @details Serializes `buildContractManifest(...)` with 2-space indentation and a single trailing LF. Runtime is O(B) in asset byte size. Side effects: writes `manifestPath`.
 * @param[in] manifestPath {string} Target output path for `pi-prompts-contract.json`.
 * @param[in] resourcesDir {string} Directory containing published `prompts/`, `instructions/`, and `templates/`.
 * @param[in] minPiUseReq {string} Minimum compatible `pi-usereq` SemVer.
 * @param[in] capabilities {readonly SupportedContractCapability[]} Declared capability tokens.
 * @return {string} Written manifest file path.
 * @satisfies DES-079, REQ-1121, REQ-1122
 */
export function writeContractManifest(
  manifestPath: string = path.join(DEFAULT_REPO_ROOT, "src", "resources", "pi-prompts-contract.json"),
  resourcesDir: string = path.join(DEFAULT_REPO_ROOT, "src", "resources"),
  minPiUseReq: string = CONTRACT_MIN_PI_USEREQ,
  capabilities: readonly SupportedContractCapability[] = SUPPORTED_CONTRACT_CAPABILITIES,
): string {
  const manifest = buildContractManifest(resourcesDir, minPiUseReq, capabilities);
  const serialized = `${JSON.stringify(manifest, null, 2)}\n`;
  fs.writeFileSync(manifestPath, Buffer.from(serialized, "utf8"));
  return manifestPath;
}

/**
 * @brief Checks array equality for ordered string lists.
 * @param[in] actual {readonly string[]} Observed string array.
 * @param[in] expected {readonly string[]} Expected string array.
 * @return {boolean} `true` when lengths and every element match in order.
 */
function stringArraysEqual(actual: readonly string[], expected: readonly string[]): boolean {
  return actual.length === expected.length && actual.every((item, idx) => item === expected[idx]);
}

/**
 * @brief Validates a `pi-prompts-contract.json` manifest offline against disk assets and canonical workflow profiles.
 * @details Delegates core schema, SemVer, capability, symlink, traversal, regular-file SHA-256, tool allowlist, and dry-render validation to `verifyPromptsContract` from `src/core/prompts-contract-verifier.ts`, then additionally verifies exact profile parity (`kind`, `input`, `requiredDocs`, `tools`, `placeholders`, `writes`, `resultFields`, `allowedNext`) and lexicographic workflow ordering without performing static version alignment checks, network calls, or disk writes. Runtime is O(B) in asset byte size. Side effects are limited to read-only filesystem inspection.
 * @param[in] manifestPath {string} Path to `pi-prompts-contract.json`.
 * @param[in] resourcesDir {string} Path to directory containing `prompts/`, `instructions/`, and `templates/`.
 * @return {string[]} List of validation diagnostic strings (empty when valid).
 * @satisfies DES-053, DES-079, REQ-1121, REQ-1122, REQ-1123, REQ-1124, REQ-1125
 */
export function validateContract(
  manifestPath: string = path.join(DEFAULT_REPO_ROOT, "src", "resources", "pi-prompts-contract.json"),
  resourcesDir: string = path.join(DEFAULT_REPO_ROOT, "src", "resources"),
): string[] {
  const result = verifyPromptsContract({
    sourceDir: resourcesDir,
    manifestPath,
  });
  const errors = result.errors.map((issue) => `${issue.code}: ${issue.message}`);

  if (result.contract !== undefined) {
    const workflowNamesOrder = result.contract.workflows.map((wf) => wf.name);
    const sortedNames = [...workflowNamesOrder].sort(compareCodeUnits);
    if (!stringArraysEqual(workflowNamesOrder, sortedNames)) {
      errors.push(`${manifestPath}: workflows[] must be sorted lexicographically by name`);
    }
    const profilesByName = new Map([...WORKFLOW_PROFILES.values()].map((p) => [p.name, p]));
    for (const wf of result.contract.workflows) {
      const profile = profilesByName.get(wf.name);
      if (!profile) {
        errors.push(`${manifestPath}: unknown workflow profile '${wf.name}'`);
        continue;
      }
      if (wf.kind !== profile.kind) {
        errors.push(`${manifestPath}: workflow '${wf.name}' kind '${wf.kind}' != '${profile.kind}'`);
      }
      if (wf.input !== profile.inputMode) {
        errors.push(`${manifestPath}: workflow '${wf.name}' input '${wf.input}' != '${profile.inputMode}'`);
      }
      if (!stringArraysEqual(wf.requiredDocs, profile.requiredDocs)) {
        errors.push(`${manifestPath}: workflow '${wf.name}' requiredDocs mismatch`);
      }
      if (!stringArraysEqual(wf.tools, profile.tools)) {
        errors.push(`${manifestPath}: workflow '${wf.name}' tools mismatch`);
      }
      const expectedPlaceholders = buildProfilePlaceholders(profile);
      if (JSON.stringify(wf.placeholders) !== JSON.stringify(expectedPlaceholders)) {
        errors.push(`${manifestPath}: workflow '${wf.name}' placeholders mismatch`);
      }
      if (wf.writes !== profile.writes) {
        errors.push(`${manifestPath}: workflow '${wf.name}' writes '${wf.writes}' != '${profile.writes}'`);
      }
      if (!stringArraysEqual(wf.resultFields, profile.resultFields)) {
        errors.push(`${manifestPath}: workflow '${wf.name}' resultFields mismatch`);
      }
      if (!stringArraysEqual(wf.allowedNext, profile.allowedNext)) {
        errors.push(`${manifestPath}: workflow '${wf.name}' allowedNext mismatch`);
      }
    }
  }

  return errors;
}

/**
 * @brief Executes the `scripts/build-prompts.mjs` CLI supporting `--build`, `--check`, `--contract`, and `--check-contract`.
 * @details Parses flags, rejects mutually exclusive flag combinations (`--build` + `--check`, `--contract` + `--check-contract`), runs the requested build/check/contract operations, and prints status lines to `stdout` or diagnostics to `stderr`. Runtime is O(N * M + B). Side effects: writes to stdout/stderr and, under `--build` / `--contract`, updates target files.
 * @param[in] argv {readonly string[]} CLI arguments excluding `node` and script path.
 * @param[in] options {PromptsBuilderPaths} Optional path overrides for testing.
 * @return {number} Exit code `0` on success, `1` on drift, flag error, or validation failure.
 * @satisfies DES-077, DES-079, REQ-1121
 */
export function runBuildPromptsCli(
  argv: readonly string[],
  options: PromptsBuilderPaths = {},
): number {
  let flagBuild = false;
  let flagCheck = false;
  let flagContract = false;
  let flagCheckContract = false;

  for (const arg of argv) {
    if (arg === "--build") {
      flagBuild = true;
    } else if (arg === "--check") {
      flagCheck = true;
    } else if (arg === "--contract") {
      flagContract = true;
    } else if (arg === "--check-contract") {
      flagCheckContract = true;
    } else if (arg === "-h" || arg === "--help") {
      process.stdout.write(
        "Usage: node scripts/build-prompts.mjs [--build | --check] [--contract | --check-contract]\n",
      );
      return 0;
    } else {
      process.stderr.write(`ERROR: Unknown option '${arg}'.\n`);
      return 1;
    }
  }

  if (flagBuild && flagCheck) {
    process.stderr.write("ERROR: --build and --check cannot be combined.\n");
    return 1;
  }
  if (flagContract && flagCheckContract) {
    process.stderr.write("ERROR: --contract and --check-contract cannot be combined.\n");
    return 1;
  }

  const runBuild = flagBuild || !(flagCheck || flagContract || flagCheckContract);
  const resolved = resolveBuilderPaths(options);

  try {
    if (runBuild) {
      const written = buildAllPrompts(resolved);
      process.stdout.write(`OK: built ${written.length} prompts into ${resolved.promptsDir}.\n`);
    }
    if (flagCheck) {
      const drifts = checkAllPrompts(resolved);
      if (drifts.length > 0) {
        for (const message of drifts) {
          process.stderr.write(`ERROR: ${message}\n`);
        }
        return 1;
      }
      process.stdout.write(
        `OK: ${collectBlueprints(resolved.blueprintsDir).length} prompts verified with zero drift.\n`,
      );
    }
    if (flagContract) {
      const writtenManifest = writeContractManifest(resolved.contractPath, resolved.resourcesDir);
      process.stdout.write(`OK: wrote contract manifest to ${writtenManifest}.\n`);
    }
    if (flagCheckContract) {
      const contractErrors = validateContract(resolved.contractPath, resolved.resourcesDir);
      if (contractErrors.length > 0) {
        for (const message of contractErrors) {
          process.stderr.write(`ERROR: ${message}\n`);
        }
        return 1;
      }
      process.stdout.write(`OK: contract manifest ${resolved.contractPath} verified with zero errors.\n`);
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`ERROR: ${message}\n`);
    return 1;
  }
}
