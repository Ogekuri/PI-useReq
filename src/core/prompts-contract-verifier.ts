/**
 * @file
 * @brief Implements offline verification of `pi-prompts-contract.json` candidate bundles.
 * @details Validates contract schema version, semver compatibility, capability allowlist, regular non-symlink asset inventory and SHA-256 hashes, canonical workflow definitions, security allowlist intersections, and isolated in-memory dry-rendering without network calls or mutations to installed resources. Runtime is linear in candidate asset byte size. Side effects are limited to read-only filesystem inspection and CLI stdout/stderr reporting.
 * @satisfies DES-053, REQ-980, REQ-981, REQ-982, REQ-983, REQ-984, REQ-985, REQ-986
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getInstallationPackageMetadata } from "./path-context.js";
import { PI_USEREQ_STARTUP_TOOL_SET } from "./pi-usereq-tools.js";
import { PROMPT_COMMAND_NAMES } from "./prompt-command-catalog.js";
import { applyReplacements } from "./prompts.js";

/**
 * @brief Declares the frozen contract schema version supported by this verifier.
 * @details Only integer schema version `1` is accepted; any other value fails closed. Access complexity is O(1).
 * @satisfies REQ-980
 */
export const SUPPORTED_CONTRACT_SCHEMA_VERSION = 1 as const;

/**
 * @brief Lists capabilities locally supported by `pi-usereq`.
 * @details Manifest `capabilities` must be a non-empty deduplicated subset of this tuple. Access complexity is O(1).
 * @satisfies REQ-981
 */
export const SUPPORTED_CONTRACT_CAPABILITIES = [
  "core@1",
  "result@1",
  "verification@1",
  "host-commit@1",
] as const;

/**
 * @brief Represents one locally supported contract capability string.
 * @details Compile-time union derived from `SUPPORTED_CONTRACT_CAPABILITIES`. Introduces no runtime cost.
 * @satisfies REQ-981
 */
export type SupportedContractCapability = (typeof SUPPORTED_CONTRACT_CAPABILITIES)[number];

/**
 * @brief Enumerates asset roles recognized in `pi-prompts-contract.json`.
 * @details Maps each top-level candidate asset directory to its canonical manifest role. Access complexity is O(1).
 * @satisfies REQ-982
 */
export type ContractFileRole = "prompt" | "instruction" | "template";

/**
 * @brief Represents one declared asset file entry inside `pi-prompts-contract.json`.
 * @details Captures the POSIX relative path, manifest role, and lowercase 64-hex SHA-256 digest. Compile-time only.
 * @satisfies REQ-982
 */
export interface ContractFileEntry {
  path: string;
  role: ContractFileRole;
  sha256: string;
}

/**
 * @brief Represents placeholder cardinality and section bounds for one workflow prompt.
 * @details Enforces inclusive `min`/`max` occurrence counts and optional `"terminal"` placement. Compile-time only.
 * @satisfies REQ-984
 */
export interface ContractPlaceholderRule {
  min: number;
  max: number;
  section?: "terminal";
}

/**
 * @brief Represents one workflow declaration inside `pi-prompts-contract.json`.
 * @details Encodes workflow kind, prompt asset path, input mode, required docs, declared tools, placeholders, write class, result fields, and follow-up commands. Compile-time only.
 * @satisfies REQ-984
 */
export interface ContractWorkflowEntry {
  name: string;
  kind: "prompt" | "legacy";
  file: string;
  input: "required" | "optional" | "none";
  requiredDocs: string[];
  tools: string[];
  placeholders: {
    ARGS: ContractPlaceholderRule;
    COMMIT: ContractPlaceholderRule;
    CONTEXT_FILES: ContractPlaceholderRule;
  };
  writes: string;
  resultFields: string[];
  allowedNext: string[];
}

/**
 * @brief Represents a validated `pi-prompts-contract.json` v1 manifest object.
 * @details Captures top-level metadata, capabilities, sorted asset file descriptors, and canonical workflow descriptors. Compile-time only.
 * @satisfies REQ-980, REQ-981, REQ-982, REQ-984
 */
export interface PromptsContractV1 {
  schemaVersion: 1;
  promptVersion: string;
  minPiUseReq: string;
  capabilities: SupportedContractCapability[];
  files: ContractFileEntry[];
  workflows: ContractWorkflowEntry[];
}

/**
 * @brief Describes one structured verification error finding.
 * @details Binds a stable machine-readable code, human-readable diagnostic message, and optional subject path or workflow identifier. Compile-time only.
 * @satisfies REQ-980, REQ-986
 */
export interface ContractVerificationIssue {
  code: string;
  message: string;
  subject?: string;
}

/**
 * @brief Describes options accepted by `verifyPromptsContract`.
 * @details Selects candidate source directory, optional explicit manifest file path, and optional target `pi-usereq` semver override. Compile-time only.
 * @satisfies REQ-980, REQ-986
 */
export interface VerifyPromptsContractOptions {
  sourceDir: string;
  manifestPath?: string;
  targetVersion?: string;
}

/**
 * @brief Represents the structured result returned by `verifyPromptsContract`.
 * @details Summarizes verification pass/fail status, resolved metadata, detected layout, checked counts, and all recorded error findings. Compile-time only.
 * @satisfies DES-053, REQ-980, REQ-985, REQ-986
 */
export interface PromptsContractVerificationResult {
  ok: boolean;
  sourceDir: string;
  manifestPath: string;
  assetLayout: "src-tree" | "flat" | "unknown";
  targetVersion: string;
  promptVersion: string | null;
  minPiUseReq: string | null;
  capabilities: string[];
  filesChecked: number;
  workflowsChecked: number;
  dryRenderedPrompts: number;
  errors: ContractVerificationIssue[];
  contract?: PromptsContractV1;
}

const SEMVER_3_PATTERN = /^\d+\.\d+\.\d+$/;
const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;
const ASSET_RELATIVE_PATH_PATTERN = /^(prompts|instructions|templates)\/[^/\\]+\.md$/;
const STATIC_PLACEHOLDER_PATTERN = /%%[A-Z0-9_]+%%/g;
const TEMPLATE_REFERENCE_PATTERN = /%%TEMPLATE_PATH%%\/([A-Za-z0-9_.-]+)/g;

const SUPPORTED_CAPABILITY_SET = new Set<string>(SUPPORTED_CONTRACT_CAPABILITIES);
const CANONICAL_ACTIVE_WORKFLOW_SET = new Set<string>(PROMPT_COMMAND_NAMES);
const CANONICAL_LEGACY_WORKFLOW_SET = new Set<string>(["renumber"]);
const CANONICAL_ALL_WORKFLOW_SET = new Set<string>([
  ...PROMPT_COMMAND_NAMES,
  "renumber",
]);

const ASSET_DIR_TO_ROLE: Record<"prompts" | "instructions" | "templates", ContractFileRole> = {
  prompts: "prompt",
  instructions: "instruction",
  templates: "template",
};

const CANONICAL_REQUIRED_DOC_SET = new Set<string>([
  "REQUIREMENTS.md",
  "WORKFLOW.md",
  "REFERENCES.md",
  "FLOWCHART.md",
]);

const ALLOWED_INPUT_SET = new Set<string>(["required", "optional", "none"]);

const ALLOWED_WRITES_SET = new Set<string>([
  "none",
  "srs-only",
  "docs-only",
  "code-and-docs",
  "srs-code-and-docs",
  "readme-only",
  "flowchart-only",
  "workflow-only",
]);

const CORE_RESULT_FIELDS = [
  "result",
  "summary",
  "outcome",
  "evidence",
  "assumptions",
  "next_workflow",
  "next_commands",
] as const;

const ALL_VALID_RESULT_FIELD_SET = new Set<string>([
  ...CORE_RESULT_FIELDS,
  "requirement_delta",
  "design_delta",
  "implementation_delta",
  "verification_delta",
  "commit_message",
]);

const FORBIDDEN_ALLOWED_NEXT_SET = new Set<string>([
  "/req-continue",
  "/req-wtd",
  "/req-audit",
  "/req-print-result",
]);

const LOCAL_ALLOWED_NEXT_SET = new Set<string>([
  ...PROMPT_COMMAND_NAMES.map((name) => `/req-${name}`),
  "/req-renumber",
  "/req-references",
]);

const REQUIRED_PLACEHOLDER_KEYS = ["ARGS", "COMMIT", "CONTEXT_FILES"] as const;

/**
 * @brief Checks whether a runtime value is a non-null non-array plain object.
 * @param[in] value {unknown} Candidate value.
 * @return {value is Record<string, unknown>} `true` when `value` is a record object.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * @brief Parses a strict 3-component `X.Y.Z` semver string into integer components.
 * @details Rejects prerelease suffixes, `v` prefixes, extra segments, and non-numeric strings. Time complexity is O(1). Side effects: none.
 * @param[in] value {string} Candidate semver string.
 * @return {[number, number, number] | null} Parsed `[major, minor, patch]` tuple or `null` when invalid.
 * @satisfies REQ-980
 */
export function parseStrictSemver(value: string): [number, number, number] | null {
  if (!SEMVER_3_PATTERN.test(value)) {
    return null;
  }
  const parts = value.split(".").map((segment) => Number.parseInt(segment, 10));
  if (parts.length !== 3 || parts.some((num) => !Number.isSafeInteger(num) || num < 0)) {
    return null;
  }
  return [parts[0]!, parts[1]!, parts[2]!];
}

/**
 * @brief Compares two strict 3-component `X.Y.Z` semver strings numerically.
 * @details Returns `-1` when `left < right`, `0` when equal, and `1` when `left > right`. Time complexity is O(1). Side effects: none.
 * @param[in] left {string} Left strict `X.Y.Z` semver string.
 * @param[in] right {string} Right strict `X.Y.Z` semver string.
 * @return {-1 | 0 | 1} Ordering comparison result.
 * @throws {Error} Throws when either input fails strict `X.Y.Z` validation.
 * @satisfies REQ-980
 */
export function compareSemver(left: string, right: string): -1 | 0 | 1 {
  const parsedLeft = parseStrictSemver(left);
  const parsedRight = parseStrictSemver(right);
  if (!parsedLeft || !parsedRight) {
    throw new Error(`Invalid strict semver comparison: '${left}' vs '${right}'.`);
  }
  for (let index = 0; index < 3; index += 1) {
    if (parsedLeft[index]! < parsedRight[index]!) {
      return -1;
    }
    if (parsedLeft[index]! > parsedRight[index]!) {
      return 1;
    }
  }
  return 0;
}

/**
 * @brief Compares two strings strictly by UTF-16 code-unit lexicographic order.
 * @param[in] left {string} Left string.
 * @param[in] right {string} Right string.
 * @return {number} Negative, zero, or positive ordering value.
 */
function compareCodeUnitOrder(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * @brief Computes the lowercase hex SHA-256 digest of a raw byte buffer.
 * @param[in] data {Buffer} Raw file bytes.
 * @return {string} Lowercase 64-character hex digest.
 * @satisfies REQ-982
 */
function sha256Hex(data: Buffer): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/**
 * @brief Safely invokes `fs.lstatSync` returning `null` on missing path.
 * @param[in] targetPath {string} Filesystem path to inspect.
 * @return {fs.Stats | null} Lstat metadata or `null` when missing/unreadable.
 */
function safeLstat(targetPath: string): fs.Stats | null {
  try {
    return fs.lstatSync(targetPath);
  } catch {
    return null;
  }
}

/**
 * @brief Resolves whether a candidate source directory uses the `src/` layout or flat resource layout.
 * @details Inspects `<sourceDir>/src` first without following symlinks; if present as a directory containing any of `prompts`, `instructions`, or `templates`, selects `src-tree`; otherwise selects `flat`. Rejects symlinked `src` directories.
 * @param[in] sourceDir {string} Canonicalized candidate source root.
 * @param[in,out] errors {ContractVerificationIssue[]} Accumulator for verification errors.
 * @return {{ assetRoot: string; layout: "src-tree" | "flat" | "unknown" }} Resolved asset root and layout classification.
 * @satisfies REQ-982, REQ-983
 */
function resolveAssetRootLayout(
  sourceDir: string,
  errors: ContractVerificationIssue[],
): { assetRoot: string; layout: "src-tree" | "flat" | "unknown" } {
  const srcCandidate = path.join(sourceDir, "src");
  const srcStat = safeLstat(srcCandidate);
  if (srcStat) {
    if (srcStat.isSymbolicLink()) {
      errors.push({
        code: "SYMLINK_REJECTED",
        message: "Candidate 'src' directory MUST NOT be a symlink.",
        subject: "src",
      });
      return { assetRoot: sourceDir, layout: "unknown" };
    }
    if (
      srcStat.isDirectory()
      && (safeLstat(path.join(srcCandidate, "prompts"))
        || safeLstat(path.join(srcCandidate, "instructions"))
        || safeLstat(path.join(srcCandidate, "templates")))
    ) {
      return { assetRoot: srcCandidate, layout: "src-tree" };
    }
  }
  if (
    safeLstat(path.join(sourceDir, "prompts"))
    || safeLstat(path.join(sourceDir, "instructions"))
    || safeLstat(path.join(sourceDir, "templates"))
  ) {
    return { assetRoot: sourceDir, layout: "flat" };
  }
  errors.push({
    code: "ASSET_LAYOUT_INVALID",
    message: "Candidate directory lacks '{prompts,instructions,templates}' or 'src/{prompts,instructions,templates}' layout.",
    subject: sourceDir,
  });
  return { assetRoot: sourceDir, layout: "unknown" };
}

/**
 * @brief Scans candidate `prompts`, `instructions`, and `templates` directories without following symlinks.
 * @details Rejects missing asset directories, symlink directories, symlink files, nested subdirectories such as `partials` or `guidelines`, and non-regular filesystem entries.
 * @param[in] assetRoot {string} Resolved asset root containing `prompts`, `instructions`, and `templates`.
 * @param[in,out] errors {ContractVerificationIssue[]} Accumulator for verification errors.
 * @return {Map<string, Buffer>} Map from POSIX relative asset path to exact raw file bytes.
 * @satisfies REQ-982, REQ-983
 */
function scanCandidateAssetDirectories(
  assetRoot: string,
  errors: ContractVerificationIssue[],
): Map<string, Buffer> {
  const actualFiles = new Map<string, Buffer>();
  for (const dirName of ["instructions", "prompts", "templates"] as const) {
    const absDir = path.join(assetRoot, dirName);
    const dirStat = safeLstat(absDir);
    if (!dirStat) {
      errors.push({
        code: "ASSET_DIR_MISSING",
        message: `Required asset directory '${dirName}' is missing.`,
        subject: dirName,
      });
      continue;
    }
    if (dirStat.isSymbolicLink()) {
      errors.push({
        code: "SYMLINK_REJECTED",
        message: `Asset directory '${dirName}' MUST NOT be a symlink.`,
        subject: dirName,
      });
      continue;
    }
    if (!dirStat.isDirectory()) {
      errors.push({
        code: "ASSET_DIR_INVALID",
        message: `Asset path '${dirName}' is not a directory.`,
        subject: dirName,
      });
      continue;
    }
    let entryNames: string[];
    try {
      entryNames = fs.readdirSync(absDir).sort(compareCodeUnitOrder);
    } catch (error) {
      errors.push({
        code: "ASSET_DIR_UNREADABLE",
        message: `Unable to read asset directory '${dirName}': ${error instanceof Error ? error.message : String(error)}.`,
        subject: dirName,
      });
      continue;
    }
    for (const entryName of entryNames) {
      const relPath = `${dirName}/${entryName}`;
      const absEntry = path.join(absDir, entryName);
      const entryStat = safeLstat(absEntry);
      if (!entryStat) {
        errors.push({
          code: "ASSET_ENTRY_UNREADABLE",
          message: `Unable to stat asset entry '${relPath}'.`,
          subject: relPath,
        });
        continue;
      }
      if (entryStat.isSymbolicLink()) {
        errors.push({
          code: "SYMLINK_REJECTED",
          message: `Asset entry '${relPath}' MUST NOT be a symlink.`,
          subject: relPath,
        });
        continue;
      }
      if (entryStat.isDirectory()) {
        errors.push({
          code: "SUBDIRECTORY_FORBIDDEN",
          message: `Nested subdirectory '${relPath}' is forbidden inside candidate asset directories.`,
          subject: relPath,
        });
        continue;
      }
      if (!entryStat.isFile()) {
        errors.push({
          code: "NON_REGULAR_FILE",
          message: `Asset entry '${relPath}' must be a regular file.`,
          subject: relPath,
        });
        continue;
      }
      try {
        actualFiles.set(relPath, fs.readFileSync(absEntry));
      } catch (error) {
        errors.push({
          code: "ASSET_READ_FAILED",
          message: `Unable to read asset file '${relPath}': ${error instanceof Error ? error.message : String(error)}.`,
          subject: relPath,
        });
      }
    }
  }
  return actualFiles;
}

/**
 * @brief Validates manifest `files[]` entries against the scanned regular-file inventory and SHA-256 digests.
 * @details Enforces strict lexicographic ordering, POSIX non-traversal paths, role-directory alignment, exact SHA-256 match, and zero missing or undeclared files.
 * @param[in] rawFiles {unknown} Raw `files` field from parsed JSON manifest.
 * @param[in] assetRoot {string} Resolved asset root directory.
 * @param[in] actualFiles {Map<string, Buffer>} Scanned regular files from candidate asset directories.
 * @param[in,out] errors {ContractVerificationIssue[]} Accumulator for verification errors.
 * @return {{ entries: ContractFileEntry[]; byPath: Map<string, ContractFileEntry> }} Validated file entries and path index.
 * @satisfies REQ-982, REQ-983
 */
function validateManifestFiles(
  rawFiles: unknown,
  assetRoot: string,
  actualFiles: Map<string, Buffer>,
  errors: ContractVerificationIssue[],
): { entries: ContractFileEntry[]; byPath: Map<string, ContractFileEntry> } {
  const entries: ContractFileEntry[] = [];
  const byPath = new Map<string, ContractFileEntry>();

  if (!Array.isArray(rawFiles) || rawFiles.length === 0) {
    errors.push({
      code: "FILES_INVALID",
      message: "Manifest 'files' must be a non-empty array.",
      subject: "files",
    });
    return { entries, byPath };
  }

  const resolvedAssetRoot = path.resolve(assetRoot);
  let previousPath: string | null = null;

  for (let index = 0; index < rawFiles.length; index += 1) {
    const rawItem = rawFiles[index];
    if (!isPlainObject(rawItem)) {
      errors.push({
        code: "FILE_ENTRY_INVALID",
        message: `Manifest files[${index}] must be an object.`,
        subject: `files[${index}]`,
      });
      continue;
    }

    const filePath = rawItem.path;
    const role = rawItem.role;
    const sha256 = rawItem.sha256;

    if (typeof filePath !== "string" || filePath.trim() === "") {
      errors.push({
        code: "FILE_PATH_INVALID",
        message: `Manifest files[${index}].path must be a non-empty string.`,
        subject: `files[${index}]`,
      });
      continue;
    }

    if (filePath === "pi-prompts-contract.json" || filePath.endsWith("/pi-prompts-contract.json")) {
      errors.push({
        code: "MANIFEST_SELF_INCLUDED",
        message: `Manifest 'files' MUST NOT include '${filePath}'.`,
        subject: filePath,
      });
      continue;
    }

    if (
      filePath.includes("..")
      || filePath.startsWith("/")
      || filePath.includes("\\")
      || !ASSET_RELATIVE_PATH_PATTERN.test(filePath)
    ) {
      errors.push({
        code: "FILE_PATH_FORBIDDEN",
        message: `Manifest file path '${filePath}' must match '^(prompts|instructions|templates)/[^/]+\\.md$' with no traversal or subdirectories.`,
        subject: filePath,
      });
      continue;
    }

    const resolvedTarget = path.resolve(resolvedAssetRoot, filePath);
    if (!resolvedTarget.startsWith(`${resolvedAssetRoot}${path.sep}`)) {
      errors.push({
        code: "FILE_PATH_TRAVERSAL",
        message: `Manifest file path '${filePath}' escapes candidate asset root.`,
        subject: filePath,
      });
      continue;
    }

    if (byPath.has(filePath)) {
      errors.push({
        code: "FILE_PATH_DUPLICATE",
        message: `Duplicate manifest file entry '${filePath}'.`,
        subject: filePath,
      });
      continue;
    }

    if (previousPath !== null && compareCodeUnitOrder(previousPath, filePath) >= 0) {
      errors.push({
        code: "FILES_NOT_SORTED",
        message: `Manifest 'files' must be strictly sorted lexicographically ('${filePath}' appeared after '${previousPath}').`,
        subject: filePath,
      });
    }
    previousPath = filePath;

    const dirPrefix = filePath.split("/")[0] as "prompts" | "instructions" | "templates";
    const expectedRole = ASSET_DIR_TO_ROLE[dirPrefix];
    if (role !== expectedRole) {
      errors.push({
        code: "FILE_ROLE_MISMATCH",
        message: `Manifest file '${filePath}' has role '${String(role)}', expected '${expectedRole}'.`,
        subject: filePath,
      });
    }

    if (typeof sha256 !== "string" || !SHA256_HEX_PATTERN.test(sha256)) {
      errors.push({
        code: "FILE_SHA256_FORMAT",
        message: `Manifest file '${filePath}' has invalid sha256 digest format.`,
        subject: filePath,
      });
    } else {
      const actualBytes = actualFiles.get(filePath);
      if (!actualBytes) {
        errors.push({
          code: "FILE_MISSING",
          message: `Declared manifest file '${filePath}' is missing from candidate directory.`,
          subject: filePath,
        });
      } else {
        const actualDigest = sha256Hex(actualBytes);
        if (actualDigest !== sha256) {
          errors.push({
            code: "FILE_SHA256_MISMATCH",
            message: `SHA-256 mismatch for '${filePath}': expected ${sha256}, observed ${actualDigest}.`,
            subject: filePath,
          });
        }
      }
    }

    const validated: ContractFileEntry = {
      path: filePath,
      role: expectedRole,
      sha256: typeof sha256 === "string" ? sha256 : "",
    };
    entries.push(validated);
    byPath.set(filePath, validated);
  }

  for (const actualPath of [...actualFiles.keys()].sort(compareCodeUnitOrder)) {
    if (!byPath.has(actualPath)) {
      errors.push({
        code: "FILE_UNDECLARED",
        message: `Candidate directory contains undeclared file '${actualPath}'.`,
        subject: actualPath,
      });
    }
  }

  return { entries, byPath };
}

/**
 * @brief Validates one placeholder cardinality/section specification and verifies actual occurrences in prompt text.
 * @param[in] workflowName {string} Owning workflow identifier.
 * @param[in] placeholderKey {"ARGS" | "COMMIT" | "CONTEXT_FILES"} Placeholder token base name.
 * @param[in] rawRule {unknown} Raw placeholder rule object from manifest.
 * @param[in] promptText {string | undefined} Raw UTF-8 prompt file content when readable.
 * @param[in,out] errors {ContractVerificationIssue[]} Accumulator for verification errors.
 * @return {ContractPlaceholderRule | null} Validated rule or `null` on schema error.
 * @satisfies REQ-984
 */
function validatePlaceholderRule(
  workflowName: string,
  placeholderKey: (typeof REQUIRED_PLACEHOLDER_KEYS)[number],
  rawRule: unknown,
  promptText: string | undefined,
  errors: ContractVerificationIssue[],
): ContractPlaceholderRule | null {
  const subject = `workflows.${workflowName}.placeholders.${placeholderKey}`;
  if (!isPlainObject(rawRule)) {
    errors.push({
      code: "PLACEHOLDER_RULE_INVALID",
      message: `Placeholder rule '${placeholderKey}' for workflow '${workflowName}' must be an object.`,
      subject,
    });
    return null;
  }

  const minVal = rawRule.min;
  const maxVal = rawRule.max;
  const sectionVal = rawRule.section;

  if (
    typeof minVal !== "number"
    || !Number.isInteger(minVal)
    || minVal < 0
    || typeof maxVal !== "number"
    || !Number.isInteger(maxVal)
    || maxVal < minVal
  ) {
    errors.push({
      code: "PLACEHOLDER_BOUNDS_INVALID",
      message: `Placeholder '${placeholderKey}' for workflow '${workflowName}' has invalid min/max bounds.`,
      subject,
    });
    return null;
  }

  if (sectionVal !== undefined && sectionVal !== "terminal") {
    errors.push({
      code: "PLACEHOLDER_SECTION_INVALID",
      message: `Placeholder '${placeholderKey}' for workflow '${workflowName}' has unsupported section '${String(sectionVal)}'.`,
      subject,
    });
    return null;
  }

  if (promptText !== undefined) {
    const token = `%%${placeholderKey}%%`;
    const normalizedForCount = placeholderKey === "COMMIT"
      ? promptText.replace(/`%%COMMIT%%`/g, "the commit step")
      : promptText;
    const matches = normalizedForCount.match(new RegExp(token, "g"));
    const observedCount = matches ? matches.length : 0;
    if (observedCount < minVal || observedCount > maxVal) {
      errors.push({
        code: "PLACEHOLDER_COUNT_MISMATCH",
        message: `Prompt '${workflowName}' contains ${observedCount} occurrence(s) of ${token}, outside declared [${minVal}, ${maxVal}].`,
        subject,
      });
    }
    if (sectionVal === "terminal" && observedCount > 0) {
      const lastIndex = normalizedForCount.lastIndexOf(token);
      const trailing = normalizedForCount.slice(lastIndex + token.length).trim();
      if (trailing.length > 0) {
        errors.push({
          code: "PLACEHOLDER_NOT_TERMINAL",
          message: `Prompt '${workflowName}' placeholder ${token} must appear in the terminal section with no trailing content.`,
          subject,
        });
      }
    }
  }

  return sectionVal === "terminal"
    ? { min: minVal, max: maxVal, section: "terminal" }
    : { min: minVal, max: maxVal };
}

/**
 * @brief Validates manifest `workflows[]` catalog completeness, tool allowlists, result fields, placeholders, and `allowedNext` rules.
 * @param[in] rawWorkflows {unknown} Raw `workflows` field from parsed JSON manifest.
 * @param[in] capabilitySet {ReadonlySet<string>} Validated contract capability set.
 * @param[in] fileByPath {ReadonlyMap<string, ContractFileEntry>} Validated manifest file index.
 * @param[in] actualFiles {ReadonlyMap<string, Buffer>} Scanned candidate file contents.
 * @param[in,out] errors {ContractVerificationIssue[]} Accumulator for verification errors.
 * @return {ContractWorkflowEntry[]} Validated workflow entries.
 * @satisfies REQ-984
 */
function validateManifestWorkflows(
  rawWorkflows: unknown,
  capabilitySet: ReadonlySet<string>,
  fileByPath: ReadonlyMap<string, ContractFileEntry>,
  actualFiles: ReadonlyMap<string, Buffer>,
  errors: ContractVerificationIssue[],
): ContractWorkflowEntry[] {
  const validatedWorkflows: ContractWorkflowEntry[] = [];
  if (!Array.isArray(rawWorkflows)) {
    errors.push({
      code: "WORKFLOWS_INVALID",
      message: "Manifest 'workflows' must be an array.",
      subject: "workflows",
    });
    return validatedWorkflows;
  }

  const seenNames = new Set<string>();
  const verificationCapEnabled = capabilitySet.has("verification@1");
  const hostCommitCapEnabled = capabilitySet.has("host-commit@1");

  for (let index = 0; index < rawWorkflows.length; index += 1) {
    const rawItem = rawWorkflows[index];
    if (!isPlainObject(rawItem)) {
      errors.push({
        code: "WORKFLOW_ENTRY_INVALID",
        message: `Manifest workflows[${index}] must be an object.`,
        subject: `workflows[${index}]`,
      });
      continue;
    }

    const name = rawItem.name;
    if (typeof name !== "string" || name.trim() === "") {
      errors.push({
        code: "WORKFLOW_NAME_INVALID",
        message: `Manifest workflows[${index}].name must be a non-empty string.`,
        subject: `workflows[${index}]`,
      });
      continue;
    }

    if (seenNames.has(name)) {
      errors.push({
        code: "WORKFLOW_DUPLICATE",
        message: `Duplicate workflow declaration '${name}'.`,
        subject: `workflows.${name}`,
      });
      continue;
    }
    seenNames.add(name);

    if (!CANONICAL_ALL_WORKFLOW_SET.has(name)) {
      errors.push({
        code: "WORKFLOW_UNKNOWN",
        message: `Unknown workflow '${name}' is outside the canonical 15-workflow catalog.`,
        subject: `workflows.${name}`,
      });
    }

    const kind = rawItem.kind;
    if (kind === "native") {
      errors.push({
        code: "WORKFLOW_KIND_NATIVE_FORBIDDEN",
        message: `Workflow '${name}' declares forbidden kind 'native'; native commands remain host-owned.`,
        subject: `workflows.${name}`,
      });
    } else if (CANONICAL_ACTIVE_WORKFLOW_SET.has(name) && kind !== "prompt") {
      errors.push({
        code: "WORKFLOW_KIND_MISMATCH",
        message: `Active workflow '${name}' must declare kind 'prompt', observed '${String(kind)}'.`,
        subject: `workflows.${name}`,
      });
    } else if (CANONICAL_LEGACY_WORKFLOW_SET.has(name) && kind !== "legacy") {
      errors.push({
        code: "WORKFLOW_KIND_MISMATCH",
        message: `Legacy workflow '${name}' must declare kind 'legacy', observed '${String(kind)}'.`,
        subject: `workflows.${name}`,
      });
    } else if (kind !== "prompt" && kind !== "legacy") {
      errors.push({
        code: "WORKFLOW_KIND_INVALID",
        message: `Workflow '${name}' declares unsupported kind '${String(kind)}'.`,
        subject: `workflows.${name}`,
      });
    }

    const file = rawItem.file;
    const expectedPromptFile = `prompts/${name}.md`;
    const fileRecord = typeof file === "string" ? fileByPath.get(file) : undefined;
    if (typeof file !== "string" || file !== expectedPromptFile || !fileRecord || fileRecord.role !== "prompt") {
      errors.push({
        code: "WORKFLOW_FILE_INVALID",
        message: `Workflow '${name}' file must reference declared prompt '${expectedPromptFile}'.`,
        subject: `workflows.${name}`,
      });
    }

    const input = rawItem.input;
    if (typeof input !== "string" || !ALLOWED_INPUT_SET.has(input)) {
      errors.push({
        code: "WORKFLOW_INPUT_INVALID",
        message: `Workflow '${name}' has invalid input mode '${String(input)}'.`,
        subject: `workflows.${name}`,
      });
    }

    const requiredDocs = rawItem.requiredDocs;
    const validRequiredDocs: string[] = [];
    if (!Array.isArray(requiredDocs)) {
      errors.push({
        code: "WORKFLOW_REQUIRED_DOCS_INVALID",
        message: `Workflow '${name}' requiredDocs must be an array.`,
        subject: `workflows.${name}`,
      });
    } else {
      const seenDocs = new Set<string>();
      for (const doc of requiredDocs) {
        if (typeof doc !== "string" || !CANONICAL_REQUIRED_DOC_SET.has(doc)) {
          errors.push({
            code: "WORKFLOW_REQUIRED_DOC_UNKNOWN",
            message: `Workflow '${name}' declares unsupported requiredDoc '${String(doc)}'.`,
            subject: `workflows.${name}`,
          });
        } else if (seenDocs.has(doc)) {
          errors.push({
            code: "WORKFLOW_REQUIRED_DOC_DUPLICATE",
            message: `Workflow '${name}' repeats requiredDoc '${doc}'.`,
            subject: `workflows.${name}`,
          });
        } else {
          seenDocs.add(doc);
          validRequiredDocs.push(doc);
        }
      }
    }

    const tools = rawItem.tools;
    const validTools: string[] = [];
    if (!Array.isArray(tools)) {
      errors.push({
        code: "WORKFLOW_TOOLS_INVALID",
        message: `Workflow '${name}' tools must be an array.`,
        subject: `workflows.${name}`,
      });
    } else {
      const seenTools = new Set<string>();
      for (const tool of tools) {
        if (typeof tool !== "string" || tool.trim() === "") {
          errors.push({
            code: "WORKFLOW_TOOL_INVALID",
            message: `Workflow '${name}' contains non-string tool entry.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        if (seenTools.has(tool)) {
          errors.push({
            code: "WORKFLOW_TOOL_DUPLICATE",
            message: `Workflow '${name}' repeats tool '${tool}'.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        seenTools.add(tool);
        if (tool === "req-verification") {
          if (!verificationCapEnabled) {
            errors.push({
              code: "WORKFLOW_TOOL_CAPABILITY_MISSING",
              message: `Workflow '${name}' declares 'req-verification' without 'verification@1' capability.`,
              subject: `workflows.${name}`,
            });
            continue;
          }
          validTools.push(tool);
          continue;
        }
        if (!PI_USEREQ_STARTUP_TOOL_SET.has(tool)) {
          errors.push({
            code: "WORKFLOW_TOOL_FORBIDDEN",
            message: `Workflow '${name}' declares tool '${tool}' outside the local security allowlist.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        validTools.push(tool);
      }
    }

    const promptBytes = typeof file === "string" ? actualFiles.get(file) : undefined;
    const promptText = promptBytes ? promptBytes.toString("utf8") : undefined;

    const rawPlaceholders = rawItem.placeholders;
    let validatedPlaceholders: ContractWorkflowEntry["placeholders"] | null = null;
    if (!isPlainObject(rawPlaceholders)) {
      errors.push({
        code: "WORKFLOW_PLACEHOLDERS_INVALID",
        message: `Workflow '${name}' placeholders must be an object.`,
        subject: `workflows.${name}`,
      });
    } else {
      const extraKeys = Object.keys(rawPlaceholders).filter(
        (key) => !(REQUIRED_PLACEHOLDER_KEYS as readonly string[]).includes(key),
      );
      for (const extraKey of extraKeys) {
        errors.push({
          code: "PLACEHOLDER_KEY_UNKNOWN",
          message: `Workflow '${name}' declares unsupported placeholder key '${extraKey}'.`,
          subject: `workflows.${name}.placeholders.${extraKey}`,
        });
      }
      const argsRule = validatePlaceholderRule(name, "ARGS", rawPlaceholders.ARGS, promptText, errors);
      const commitRule = validatePlaceholderRule(name, "COMMIT", rawPlaceholders.COMMIT, promptText, errors);
      const contextRule = validatePlaceholderRule(
        name,
        "CONTEXT_FILES",
        rawPlaceholders.CONTEXT_FILES,
        promptText,
        errors,
      );
      if (argsRule && commitRule && contextRule) {
        validatedPlaceholders = {
          ARGS: argsRule,
          COMMIT: commitRule,
          CONTEXT_FILES: contextRule,
        };
      }
    }

    const writes = rawItem.writes;
    if (typeof writes !== "string" || !ALLOWED_WRITES_SET.has(writes)) {
      errors.push({
        code: "WORKFLOW_WRITES_INVALID",
        message: `Workflow '${name}' declares unsupported writes mode '${String(writes)}'.`,
        subject: `workflows.${name}`,
      });
    }

    const resultFields = rawItem.resultFields;
    const validResultFields: string[] = [];
    if (!Array.isArray(resultFields) || resultFields.length === 0) {
      errors.push({
        code: "WORKFLOW_RESULT_FIELDS_INVALID",
        message: `Workflow '${name}' resultFields must be a non-empty array.`,
        subject: `workflows.${name}`,
      });
    } else {
      const seenFields = new Set<string>();
      for (const field of resultFields) {
        if (typeof field !== "string" || !ALL_VALID_RESULT_FIELD_SET.has(field)) {
          errors.push({
            code: "WORKFLOW_RESULT_FIELD_UNKNOWN",
            message: `Workflow '${name}' declares unsupported result field '${String(field)}'.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        if (seenFields.has(field)) {
          errors.push({
            code: "WORKFLOW_RESULT_FIELD_DUPLICATE",
            message: `Workflow '${name}' repeats result field '${field}'.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        if (field === "commit_message" && !hostCommitCapEnabled) {
          errors.push({
            code: "WORKFLOW_COMMIT_MESSAGE_CAPABILITY_MISSING",
            message: `Workflow '${name}' declares 'commit_message' without 'host-commit@1' capability.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        seenFields.add(field);
        validResultFields.push(field);
      }
      for (const requiredField of CORE_RESULT_FIELDS) {
        if (!seenFields.has(requiredField)) {
          errors.push({
            code: "WORKFLOW_RESULT_FIELD_MISSING",
            message: `Workflow '${name}' resultFields is missing required core field '${requiredField}'.`,
            subject: `workflows.${name}`,
          });
        }
      }
    }

    const allowedNext = rawItem.allowedNext;
    const validAllowedNext: string[] = [];
    if (!Array.isArray(allowedNext)) {
      errors.push({
        code: "WORKFLOW_ALLOWED_NEXT_INVALID",
        message: `Workflow '${name}' allowedNext must be an array.`,
        subject: `workflows.${name}`,
      });
    } else {
      const seenNext = new Set<string>();
      for (const nextCmd of allowedNext) {
        if (typeof nextCmd !== "string" || nextCmd.trim() === "") {
          errors.push({
            code: "WORKFLOW_ALLOWED_NEXT_ENTRY_INVALID",
            message: `Workflow '${name}' contains non-string allowedNext entry.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        if (seenNext.has(nextCmd)) {
          errors.push({
            code: "WORKFLOW_ALLOWED_NEXT_DUPLICATE",
            message: `Workflow '${name}' repeats allowedNext command '${nextCmd}'.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        seenNext.add(nextCmd);
        if (FORBIDDEN_ALLOWED_NEXT_SET.has(nextCmd)) {
          errors.push({
            code: "WORKFLOW_ALLOWED_NEXT_FORBIDDEN",
            message: `Workflow '${name}' allowedNext MUST NOT permit forbidden command '${nextCmd}'.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        if (name === "analyze" && nextCmd === "/req-analyze") {
          errors.push({
            code: "WORKFLOW_ALLOWED_NEXT_SELF_LOOP",
            message: "Workflow 'analyze' allowedNext MUST NOT permit self-loop '/req-analyze'.",
            subject: "workflows.analyze",
          });
          continue;
        }
        if (!LOCAL_ALLOWED_NEXT_SET.has(nextCmd)) {
          errors.push({
            code: "WORKFLOW_ALLOWED_NEXT_UNKNOWN",
            message: `Workflow '${name}' allowedNext command '${nextCmd}' is outside local allowlist.`,
            subject: `workflows.${name}`,
          });
          continue;
        }
        validAllowedNext.push(nextCmd);
      }
    }

    if ((kind === "prompt" || kind === "legacy") && validatedPlaceholders && typeof file === "string") {
      validatedWorkflows.push({
        name,
        kind,
        file,
        input: (ALLOWED_INPUT_SET.has(String(input)) ? input : "none") as ContractWorkflowEntry["input"],
        requiredDocs: validRequiredDocs,
        tools: validTools,
        placeholders: validatedPlaceholders,
        writes: typeof writes === "string" ? writes : "none",
        resultFields: validResultFields,
        allowedNext: validAllowedNext,
      });
    }
  }

  for (const requiredWorkflow of [...CANONICAL_ALL_WORKFLOW_SET].sort(compareCodeUnitOrder)) {
    if (!seenNames.has(requiredWorkflow)) {
      errors.push({
        code: "WORKFLOW_MISSING",
        message: `Canonical workflow '${requiredWorkflow}' is missing from manifest 'workflows'.`,
        subject: `workflows.${requiredWorkflow}`,
      });
    }
  }

  return validatedWorkflows;
}

/**
 * @brief Runs an isolated in-memory dry-render check over all 14 active prompts and both git instructions.
 * @details Uses dummy context paths and version substitutions against candidate files in memory without touching installed `src/resources/`, verifying zero leftover `%%...%%` placeholders and that every `%%TEMPLATE_PATH%%/<file>` reference exists in the candidate `templates/` inventory.
 * @param[in] workflows {readonly ContractWorkflowEntry[]} Validated workflow entries.
 * @param[in] fileByPath {ReadonlyMap<string, ContractFileEntry>} Validated manifest file index.
 * @param[in] actualFiles {ReadonlyMap<string, Buffer>} Scanned candidate file bytes.
 * @param[in] targetVersion {string} Effective target `pi-usereq` semver string.
 * @param[in,out] errors {ContractVerificationIssue[]} Accumulator for verification errors.
 * @return {number} Count of active prompts dry-rendered cleanly.
 * @satisfies REQ-985
 */
function runIsolatedDryRenderChecks(
  workflows: readonly ContractWorkflowEntry[],
  fileByPath: ReadonlyMap<string, ContractFileEntry>,
  actualFiles: ReadonlyMap<string, Buffer>,
  targetVersion: string,
  errors: ContractVerificationIssue[],
): number {
  const requiredInstructions = [
    "instructions/git_commit.md",
    "instructions/git_read-only.md",
  ] as const;

  const instructionTexts = new Map<string, string>();
  for (const instrPath of requiredInstructions) {
    const fileRecord = fileByPath.get(instrPath);
    const bytes = actualFiles.get(instrPath);
    if (!fileRecord || fileRecord.role !== "instruction" || !bytes) {
      errors.push({
        code: "DRY_RENDER_INSTRUCTION_MISSING",
        message: `Required instruction file '${instrPath}' is missing from candidate bundle.`,
        subject: instrPath,
      });
      continue;
    }
    instructionTexts.set(instrPath, bytes.toString("utf8"));
  }

  const baseDummyPaths: Record<string, string> = {
    "%%DOC_PATH%%": "usereq/docs",
    "%%GUIDELINES_FILES%%": "`/dry-run/guidelines/RFC2119.md`",
    "%%GUIDELINES_PATH%%": "/dry-run/guidelines",
    "%%TEMPLATE_PATH%%": "/dry-run/templates",
    "%%SRC_PATHS%%": "`src/`",
    "%%TEST_PATH%%": "`tests/`",
    "%%PIUSEREQVERSION%%": targetVersion,
  };

  for (const [instrPath, rawInstr] of instructionTexts.entries()) {
    const renderedInstr = applyReplacements(rawInstr, {
      ...baseDummyPaths,
      "%%PROMPT%%": "dry-run",
      "%%ARGS%%": "dry-run-args",
    });
    const leftover = [...new Set(renderedInstr.match(STATIC_PLACEHOLDER_PATTERN) ?? [])];
    if (leftover.length > 0) {
      errors.push({
        code: "DRY_RENDER_UNRESOLVED_PLACEHOLDER",
        message: `Instruction '${instrPath}' retained unresolved placeholder(s): ${leftover.join(", ")}.`,
        subject: instrPath,
      });
    }
  }

  let dryRenderedCount = 0;
  for (const workflow of workflows) {
    if (workflow.kind !== "prompt") {
      continue;
    }
    const promptBytes = actualFiles.get(workflow.file);
    if (!promptBytes) {
      continue;
    }
    const rawPrompt = promptBytes.toString("utf8");

    for (const refMatch of rawPrompt.matchAll(TEMPLATE_REFERENCE_PATTERN)) {
      const templateFilename = refMatch[1]!;
      const expectedTemplatePath = `templates/${templateFilename}`;
      const templateEntry = fileByPath.get(expectedTemplatePath);
      if (!templateEntry || templateEntry.role !== "template" || !actualFiles.has(expectedTemplatePath)) {
        errors.push({
          code: "DRY_RENDER_TEMPLATE_MISSING",
          message: `Prompt '${workflow.file}' references missing candidate template '${expectedTemplatePath}'.`,
          subject: workflow.file,
        });
      }
    }

    let promptClean = true;
    const normalizedPrompt = rawPrompt
      .replace(/`%%COMMIT%%`/g, "the commit step")
      .replaceAll("`%%GUIDELINES_FILES%%`", "%%GUIDELINES_FILES%%")
      .replaceAll("`%%SRC_PATHS%%`", "%%SRC_PATHS%%")
      .replaceAll("`%%TEST_PATH%%`", "%%TEST_PATH%%");

    for (const instrPath of requiredInstructions) {
      const rawInstr = instructionTexts.get(instrPath) ?? "";
      const renderedCommit = applyReplacements(rawInstr, {
        ...baseDummyPaths,
        "%%PROMPT%%": workflow.name,
        "%%ARGS%%": "dry-run-args",
      });
      const firstPass = applyReplacements(normalizedPrompt, {
        ...baseDummyPaths,
        "%%PROMPT%%": workflow.name,
        "%%COMMIT%%": renderedCommit,
      });
      const finalRendered = applyReplacements(firstPass, {
        "%%ARGS%%": "dry-run-args",
        "%%CONTEXT_FILES%%": "dry-run-context-files",
      });
      const leftover = [...new Set(finalRendered.match(STATIC_PLACEHOLDER_PATTERN) ?? [])];
      if (leftover.length > 0) {
        promptClean = false;
        errors.push({
          code: "DRY_RENDER_UNRESOLVED_PLACEHOLDER",
          message: `Prompt '${workflow.file}' (${instrPath}) retained unresolved placeholder(s): ${leftover.join(", ")}.`,
          subject: workflow.file,
        });
      }
    }

    if (promptClean) {
      dryRenderedCount += 1;
    }
  }

  return dryRenderedCount;
}

/**
 * @brief Verifies a candidate `pi-prompts-contract.json` bundle strictly offline.
 * @details Validates manifest JSON structure, schema version, semver compatibility against `targetVersion`, capability allowlist, non-symlink regular file inventory and SHA-256 digests, canonical 15-workflow metadata and security allowlists, and isolated in-memory dry-rendering of all 14 active prompts. Complexity is O(B) in total candidate asset bytes. Side effects: read-only filesystem inspection only.
 * @param[in] options {VerifyPromptsContractOptions} Verification source directory, optional manifest path, and optional target version.
 * @return {PromptsContractVerificationResult} Detailed pass/fail result with structured diagnostics.
 * @satisfies DES-053, REQ-980, REQ-981, REQ-982, REQ-983, REQ-984, REQ-985
 */
export function verifyPromptsContract(
  options: VerifyPromptsContractOptions,
): PromptsContractVerificationResult {
  const errors: ContractVerificationIssue[] = [];
  const sourceDir = path.resolve(options.sourceDir);
  const manifestPath = options.manifestPath
    ? path.resolve(options.manifestPath)
    : path.join(sourceDir, "pi-prompts-contract.json");
  const targetVersion = options.targetVersion ?? getInstallationPackageMetadata().version;

  const baseResult = (
    overrides: Partial<PromptsContractVerificationResult> = {},
  ): PromptsContractVerificationResult => ({
    ok: errors.length === 0,
    sourceDir,
    manifestPath,
    assetLayout: "unknown",
    targetVersion,
    promptVersion: null,
    minPiUseReq: null,
    capabilities: [],
    filesChecked: 0,
    workflowsChecked: 0,
    dryRenderedPrompts: 0,
    errors,
    ...overrides,
  });

  if (!parseStrictSemver(targetVersion)) {
    errors.push({
      code: "TARGET_VERSION_INVALID",
      message: `Target version '${targetVersion}' must match strict 3-component 'X.Y.Z' semver.`,
      subject: "targetVersion",
    });
  }

  const sourceStat = safeLstat(sourceDir);
  if (!sourceStat) {
    errors.push({
      code: "SOURCE_DIR_MISSING",
      message: `Candidate source directory '${sourceDir}' does not exist.`,
      subject: sourceDir,
    });
    return baseResult();
  }
  if (sourceStat.isSymbolicLink()) {
    errors.push({
      code: "SYMLINK_REJECTED",
      message: `Candidate source directory '${sourceDir}' MUST NOT be a symlink.`,
      subject: sourceDir,
    });
    return baseResult();
  }
  if (!sourceStat.isDirectory()) {
    errors.push({
      code: "SOURCE_DIR_INVALID",
      message: `Candidate source path '${sourceDir}' is not a directory.`,
      subject: sourceDir,
    });
    return baseResult();
  }

  const manifestStat = safeLstat(manifestPath);
  if (!manifestStat) {
    errors.push({
      code: "MANIFEST_MISSING",
      message: `Manifest file '${manifestPath}' does not exist.`,
      subject: manifestPath,
    });
    return baseResult();
  }
  if (manifestStat.isSymbolicLink()) {
    errors.push({
      code: "SYMLINK_REJECTED",
      message: `Manifest file '${manifestPath}' MUST NOT be a symlink.`,
      subject: manifestPath,
    });
    return baseResult();
  }
  if (!manifestStat.isFile()) {
    errors.push({
      code: "MANIFEST_NOT_FILE",
      message: `Manifest path '${manifestPath}' is not a regular file.`,
      subject: manifestPath,
    });
    return baseResult();
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch (error) {
    errors.push({
      code: "MANIFEST_JSON_INVALID",
      message: `Unable to parse manifest JSON: ${error instanceof Error ? error.message : String(error)}.`,
      subject: manifestPath,
    });
    return baseResult();
  }

  if (!isPlainObject(parsedRaw)) {
    errors.push({
      code: "MANIFEST_ROOT_INVALID",
      message: "Manifest root must be a JSON object.",
      subject: manifestPath,
    });
    return baseResult();
  }

  if (parsedRaw.schemaVersion !== SUPPORTED_CONTRACT_SCHEMA_VERSION) {
    errors.push({
      code: "SCHEMA_VERSION_UNSUPPORTED",
      message: `Unsupported schemaVersion '${String(parsedRaw.schemaVersion)}'; expected integer ${SUPPORTED_CONTRACT_SCHEMA_VERSION}.`,
      subject: "schemaVersion",
    });
  }

  const promptVersion = typeof parsedRaw.promptVersion === "string" ? parsedRaw.promptVersion : null;
  if (!promptVersion || !parseStrictSemver(promptVersion)) {
    errors.push({
      code: "PROMPT_VERSION_INVALID",
      message: `Manifest promptVersion '${String(parsedRaw.promptVersion)}' must match strict 'X.Y.Z' semver.`,
      subject: "promptVersion",
    });
  }

  const minPiUseReq = typeof parsedRaw.minPiUseReq === "string" ? parsedRaw.minPiUseReq : null;
  if (!minPiUseReq || !parseStrictSemver(minPiUseReq)) {
    errors.push({
      code: "MIN_PI_USEREQ_INVALID",
      message: `Manifest minPiUseReq '${String(parsedRaw.minPiUseReq)}' must match strict 'X.Y.Z' semver.`,
      subject: "minPiUseReq",
    });
  } else if (parseStrictSemver(targetVersion) && compareSemver(targetVersion, minPiUseReq) < 0) {
    errors.push({
      code: "MIN_PI_USEREQ_INCOMPATIBLE",
      message: `Target pi-usereq version '${targetVersion}' does not satisfy manifest minPiUseReq '${minPiUseReq}'.`,
      subject: "minPiUseReq",
    });
  }

  const validatedCapabilities: SupportedContractCapability[] = [];
  const capabilitySet = new Set<string>();
  if (!Array.isArray(parsedRaw.capabilities) || parsedRaw.capabilities.length === 0) {
    errors.push({
      code: "CAPABILITIES_INVALID",
      message: "Manifest 'capabilities' must be a non-empty array of supported capability strings.",
      subject: "capabilities",
    });
  } else {
    for (const cap of parsedRaw.capabilities) {
      if (typeof cap !== "string" || cap.trim() === "") {
        errors.push({
          code: "CAPABILITY_ENTRY_INVALID",
          message: "Manifest 'capabilities' entries must be non-empty strings.",
          subject: "capabilities",
        });
        continue;
      }
      if (capabilitySet.has(cap)) {
        errors.push({
          code: "CAPABILITY_DUPLICATE",
          message: `Duplicate capability '${cap}' in manifest 'capabilities'.`,
          subject: "capabilities",
        });
        continue;
      }
      if (!SUPPORTED_CAPABILITY_SET.has(cap)) {
        errors.push({
          code: "CAPABILITY_UNKNOWN",
          message: `Unsupported capability '${cap}' is not recognized by this pi-usereq version.`,
          subject: "capabilities",
        });
        continue;
      }
      capabilitySet.add(cap);
      validatedCapabilities.push(cap as SupportedContractCapability);
    }
  }

  const { assetRoot, layout } = resolveAssetRootLayout(sourceDir, errors);
  const actualFiles = layout === "unknown"
    ? new Map<string, Buffer>()
    : scanCandidateAssetDirectories(assetRoot, errors);

  const { entries: validatedFiles, byPath: fileByPath } = validateManifestFiles(
    parsedRaw.files,
    assetRoot,
    actualFiles,
    errors,
  );

  const validatedWorkflows = validateManifestWorkflows(
    parsedRaw.workflows,
    capabilitySet,
    fileByPath,
    actualFiles,
    errors,
  );

  const dryRenderedPrompts = runIsolatedDryRenderChecks(
    validatedWorkflows,
    fileByPath,
    actualFiles,
    targetVersion,
    errors,
  );

  const contract: PromptsContractV1 | undefined = errors.length === 0 && promptVersion && minPiUseReq
    ? {
      schemaVersion: 1,
      promptVersion,
      minPiUseReq,
      capabilities: validatedCapabilities,
      files: validatedFiles,
      workflows: validatedWorkflows,
    }
    : undefined;

  return baseResult({
    ok: errors.length === 0,
    assetLayout: layout,
    promptVersion,
    minPiUseReq,
    capabilities: validatedCapabilities,
    filesChecked: validatedFiles.length,
    workflowsChecked: validatedWorkflows.length,
    dryRenderedPrompts,
    contract,
  });
}

/**
 * @brief Describes parsed CLI arguments for `scripts/verify-prompts-contract.mjs`.
 * @details Carries parsed option flags plus optional help or parse-error status. Compile-time only.
 * @satisfies REQ-986
 */
export interface VerifyPromptsContractCliArgs {
  sourceDir?: string;
  manifestPath?: string;
  targetVersion?: string;
  json: boolean;
  help: boolean;
  error?: string;
}

/**
 * @brief Parses CLI argv tokens for the offline prompt-contract verifier.
 * @details Supports `--source <DIR>`, `--manifest <FILE>`, `--target-version <X.Y.Z>`, `--json`, and `--help|-h` without mutating process state. Time complexity is O(k) in argv length.
 * @param[in] argv {readonly string[]} Raw argv tokens after script path.
 * @return {VerifyPromptsContractCliArgs} Parsed argument descriptor.
 * @satisfies REQ-986
 */
export function parseVerifyPromptsContractCliArgs(
  argv: readonly string[],
): VerifyPromptsContractCliArgs {
  const parsed: VerifyPromptsContractCliArgs = {
    json: false,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]!;
    if (token === "--help" || token === "-h") {
      parsed.help = true;
      continue;
    }
    if (token === "--json") {
      parsed.json = true;
      continue;
    }
    if (token === "--source" || token === "--manifest" || token === "--target-version") {
      const next = argv[index + 1];
      if (!next || next.startsWith("--")) {
        parsed.error = `Option '${token}' requires a value.`;
        return parsed;
      }
      index += 1;
      if (token === "--source") {
        parsed.sourceDir = next;
      } else if (token === "--manifest") {
        parsed.manifestPath = next;
      } else {
        parsed.targetVersion = next;
      }
      continue;
    }
    if (token.startsWith("--source=")) {
      parsed.sourceDir = token.slice("--source=".length);
      continue;
    }
    if (token.startsWith("--manifest=")) {
      parsed.manifestPath = token.slice("--manifest=".length);
      continue;
    }
    if (token.startsWith("--target-version=")) {
      parsed.targetVersion = token.slice("--target-version=".length);
      continue;
    }
    parsed.error = `Unknown CLI argument: '${token}'.`;
    return parsed;
  }

  if (!parsed.help && (!parsed.sourceDir || parsed.sourceDir.trim() === "")) {
    parsed.error = "Missing required option '--source <DIR>'.";
  }
  return parsed;
}

/**
 * @brief Executes the standalone offline contract-verification CLI and writes formatted output.
 * @details Parses CLI arguments, runs `verifyPromptsContract`, writes JSON or human-readable output to injectable writers, and returns exit code `0` on pass or `1` on fail. Side effects are limited to stdout/stderr writes and read-only verification.
 * @param[in] argv {readonly string[]} Raw argv tokens after script path.
 * @param[in] io {{ writeStdout?: (text: string) => void; writeStderr?: (text: string) => void } | undefined} Optional output writers for testing.
 * @return {number} Process exit code (`0` on PASS or `--help`, `1` on FAIL).
 * @satisfies DES-053, REQ-986
 */
export function runVerifyPromptsContractCli(
  argv: readonly string[],
  io?: {
    writeStdout?: (text: string) => void;
    writeStderr?: (text: string) => void;
  },
): number {
  const writeStdout = io?.writeStdout ?? ((text: string) => process.stdout.write(text));
  const writeStderr = io?.writeStderr ?? ((text: string) => process.stderr.write(text));

  const parsed = parseVerifyPromptsContractCliArgs(argv);
  if (parsed.help) {
    writeStdout(
      "Usage: verify-prompts-contract.mjs --source <DIR> [--manifest <FILE>] [--target-version <X.Y.Z>] [--json]\n",
    );
    return 0;
  }
  if (parsed.error) {
    if (parsed.json) {
      writeStdout(
        `${JSON.stringify({ ok: false, errors: [{ code: "CLI_ARGS_INVALID", message: parsed.error }] }, null, 2)}\n`,
      );
    } else {
      writeStderr(`ERROR: ${parsed.error}\n`);
    }
    return 1;
  }

  const result = verifyPromptsContract({
    sourceDir: parsed.sourceDir!,
    manifestPath: parsed.manifestPath,
    targetVersion: parsed.targetVersion,
  });

  if (parsed.json) {
    const jsonPayload = {
      ok: result.ok,
      sourceDir: result.sourceDir,
      manifestPath: result.manifestPath,
      assetLayout: result.assetLayout,
      targetVersion: result.targetVersion,
      promptVersion: result.promptVersion,
      minPiUseReq: result.minPiUseReq,
      capabilities: result.capabilities,
      filesChecked: result.filesChecked,
      workflowsChecked: result.workflowsChecked,
      dryRenderedPrompts: result.dryRenderedPrompts,
      errors: result.errors,
    };
    writeStdout(`${JSON.stringify(jsonPayload, null, 2)}\n`);
  } else if (result.ok) {
    writeStdout(
      `PASS: pi-prompts-contract v${result.promptVersion} (minPiUseReq=${result.minPiUseReq}, target=${result.targetVersion}, files=${result.filesChecked}, workflows=${result.workflowsChecked}, dryRendered=${result.dryRenderedPrompts})\n`,
    );
  } else {
    writeStderr(`FAIL: pi-prompts-contract verification failed with ${result.errors.length} error(s):\n`);
    for (const issue of result.errors) {
      const subjectSuffix = issue.subject ? ` [${issue.subject}]` : "";
      writeStderr(`- ${issue.code}${subjectSuffix}: ${issue.message}\n`);
    }
  }

  return result.ok ? 0 : 1;
}
