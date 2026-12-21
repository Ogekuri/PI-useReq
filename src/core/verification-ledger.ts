/**
 * @file
 * @brief Implements workspace content fingerprinting, automatic host tool-gate tracking, and the 2-action session-scoped `req-verification` ledger.
 * @details Provides deterministic workspace fingerprinting over SRS and Git/workspace files, host-executed tool-gate freshness tracking, atomic out-of-repo `0600` ledger persistence isolated by canonical project path and session identity, automatic staleness invalidation (SRS edits, cited-file edits/deletions, and newly added files invalidating absence proofs), and strict `status` / `record` action dispatch. Complexity is linear in active requirement count and modified workspace files. Side effects are strictly confined to atomic ledger file writes outside the target repository.
 * @satisfies DES-054, REQ-987, REQ-988, REQ-989, REQ-990, REQ-991, REQ-992, REQ-993, REQ-994
 */

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadConfig, type UseReqConfig } from "./config.js";
import { ReqError } from "./errors.js";
import { resolveRequirementsDocPath } from "./srs-tools.js";

/**
 * @brief Enumerates host-executed verification tool gates tracked automatically by the ledger.
 * @details Covers the five deterministic verification tools whose outcomes bind to the workspace fingerprint. Access complexity is O(1).
 * @satisfies REQ-988
 */
export const TRACKED_TOOL_GATE_NAMES = [
  "req-srs-lint",
  "req-trace",
  "req-static-check",
  "req-test",
  "req-references",
] as const;

/**
 * @brief Represents one host-tracked verification tool gate identifier.
 * @details Compile-time union derived from `TRACKED_TOOL_GATE_NAMES`. Introduces no runtime cost.
 * @satisfies REQ-988
 */
export type ToolGateName = (typeof TRACKED_TOOL_GATE_NAMES)[number];

/**
 * @brief Represents one host-recorded verification tool gate outcome.
 * @details Captures pass, fail, incomplete, or explicitly non-applicable status. Compile-time only.
 * @satisfies REQ-988
 */
export type ToolGateStatus = "pass" | "fail" | "incomplete" | "na";

/**
 * @brief Enumerates workflows supported by the `req-verification` ledger.
 * @details Distinguishes read-only `check` from mutating code-delivery workflows. Access complexity is O(1).
 * @satisfies REQ-990, REQ-993
 */
export const VERIFICATION_WORKFLOW_NAMES = [
  "check",
  "implement",
  "cover",
  "new",
  "change",
  "fix",
  "refactor",
] as const;

/**
 * @brief Represents one workflow name supported by `req-verification`.
 * @details Compile-time union derived from `VERIFICATION_WORKFLOW_NAMES`. Introduces no runtime cost.
 * @satisfies REQ-990, REQ-993
 */
export type VerificationWorkflowName = (typeof VERIFICATION_WORKFLOW_NAMES)[number];

/**
 * @brief Represents one active parsed SRS requirement entry with its normalized content hash.
 * @details Excludes tombstoned `[REMOVED]` entries and entries inside YAML front matter or fenced blocks. Compile-time only.
 * @satisfies REQ-987, REQ-990
 */
export interface ActiveSrsRequirement {
  id: string;
  lifecycleMarker?: "UNIMPLEMENTED" | "DEPRECATED";
  text: string;
  line: number;
  contentHash: string;
}

/**
 * @brief Represents the deterministic workspace content fingerprint snapshot.
 * @details Captures overall workspace SHA-256 fingerprint, SRS document hash, active per-requirement hashes, and active workspace file-set inventory hash. Compile-time only.
 * @satisfies REQ-987
 */
export interface WorkspaceFingerprintSnapshot {
  workspaceFingerprint: string;
  srsHash: string;
  fileSetHash: string;
  activeFiles: string[];
  activeRequirements: ActiveSrsRequirement[];
  requirementHashById: Map<string, string>;
}

/**
 * @brief Represents the session-scoped execution context for `req-verification`.
 * @details Binds every operation to a canonical project root, session identity, and workflow name without exposing manual `auditId` or `revision` tokens. Compile-time only.
 * @satisfies REQ-989, REQ-990, REQ-994
 */
export interface VerificationSessionContext {
  projectRoot: string;
  sessionId: string;
  workflow: VerificationWorkflowName;
  explicitRequirementIds?: readonly string[];
  requiredToolGates?: readonly ToolGateName[];
  config?: UseReqConfig;
  storageDir?: string;
  nextPendingLimit?: number;
}

/**
 * @brief Represents one verdict item supplied to `action: "record"`.
 * @details Captures the active requirement ID, binary `OK` or `FAIL` verdict, and concrete evidence pointer or proof text. Compile-time only.
 * @satisfies REQ-992
 */
export interface VerificationRecordItem {
  id: string;
  status: "OK" | "FAIL";
  evidence: string;
}

/**
 * @brief Represents one tool gate status view emitted inside `VerificationStatusSummary`.
 * @details Reports current recorded status (or `"missing"`), freshness against the live workspace fingerprint, and optional short summary. Compile-time only.
 * @satisfies REQ-988
 */
export interface VerificationToolGateView {
  status: ToolGateStatus | "missing";
  fresh: boolean;
  summary?: string;
}

/**
 * @brief Represents the structured summary emitted by both `status` and `record` actions.
 * @details Surfaces workflow identity, active scope, exact verdict counts, bounded pending IDs, invalidated stale IDs, tool-gate freshness, and delivery blockers. Compile-time only.
 * @satisfies DES-054, REQ-988, REQ-989, REQ-991, REQ-993
 */
export interface VerificationStatusSummary {
  workflow: VerificationWorkflowName;
  scope: string[];
  total: number;
  ok_count: number;
  fail_count: number;
  pending_count: number;
  next_pending_ids: string[];
  stale_ids: string[];
  tool_gates: Record<string, VerificationToolGateView>;
  blockers: string[];
}

/**
 * @brief Represents one host-executed tool-gate update payload.
 * @details Supplies the executed tool name, normalized outcome status, optional short summary, and optional precomputed workspace fingerprint. Compile-time only.
 * @satisfies REQ-988
 */
export interface RecordHostToolGateInput {
  tool: ToolGateName;
  status: ToolGateStatus;
  summary?: string;
  workspaceFingerprint?: string;
}

/**
 * @brief Represents the strict 2-action input union accepted by `executeVerificationAction`.
 * @details Restricts agent-facing commands strictly to `status` and `record`. Compile-time only.
 * @satisfies REQ-989
 */
export type VerificationActionInput =
  | { action: "status" }
  | { action: "record"; items: VerificationRecordItem[] };

interface StoredVerdictEntry {
  id: string;
  status: "OK" | "FAIL";
  evidence: string;
  srsHash: string;
  citedFileHashes: Record<string, string>;
  recordedFileSetHash: string;
  recordedFileSetSize: number;
  isAbsenceProof: boolean;
  recordedAt: string;
}

interface StoredToolGateEntry {
  tool: ToolGateName;
  status: ToolGateStatus;
  workspaceFingerprint: string;
  recordedAt: string;
  summary?: string;
}

interface PersistedVerificationLedger {
  schemaVersion: 1;
  projectRoot: string;
  sessionId: string;
  workflow: VerificationWorkflowName;
  scope: string[];
  verdicts: Record<string, StoredVerdictEntry>;
  toolGates: Record<string, StoredToolGateEntry>;
  updatedAt: string;
}

const ACTIVE_REQ_BULLET_PATTERN =
  /^[ \t]*-[ \t]+\*\*([A-Z][A-Z0-9]{1,15}(?:-[A-Z][A-Z0-9]{0,15})*-\d+)\*\*(?:[ \t]+\[(UNIMPLEMENTED|DEPRECATED|REMOVED)\])?:[ \t]*(.*)$/;

const DEFAULT_NEXT_PENDING_LIMIT = 25;
const MAX_STORED_EVIDENCE_CHARS = 500;
const MAX_STORED_SUMMARY_CHARS = 240;

const VERIFICATION_WORKFLOW_SET = new Set<string>(VERIFICATION_WORKFLOW_NAMES);
const TRACKED_TOOL_GATE_SET = new Set<string>(TRACKED_TOOL_GATE_NAMES);
const DELIVERY_BLOCKING_WORKFLOW_SET = new Set<VerificationWorkflowName>([
  "implement",
  "cover",
  "new",
  "change",
  "fix",
  "refactor",
]);

const DEFAULT_REQUIRED_TOOL_GATES: Record<VerificationWorkflowName, readonly ToolGateName[]> = {
  check: ["req-srs-lint", "req-trace", "req-static-check"],
  implement: ["req-trace", "req-static-check", "req-test", "req-references"],
  cover: ["req-trace", "req-static-check", "req-test", "req-references"],
  new: ["req-srs-lint", "req-trace", "req-static-check", "req-test", "req-references"],
  change: ["req-srs-lint", "req-trace", "req-static-check", "req-test", "req-references"],
  fix: ["req-trace", "req-static-check", "req-test", "req-references"],
  refactor: ["req-trace", "req-static-check", "req-test", "req-references"],
};

const ABSENCE_PROOF_HINT_PATTERN =
  /\b(?:absent|absence|not present|no such|none found|does not exist|no file|zero occurrences|repo-wide|repository-wide|not found in repo)\b/i;

const FALLBACK_SKIP_DIRS = new Set<string>([
  ".git",
  "node_modules",
  ".venv",
  ".ruff_cache",
]);

/**
 * @brief Computes lowercase hex SHA-256 for string or byte-buffer input.
 * @param[in] input {string | Buffer} Data to hash.
 * @return {string} Lowercase 64-character hex SHA-256 digest.
 */
function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

/**
 * @brief Resolves the canonical real path of a project root directory.
 * @param[in] projectRoot {string} Candidate project root path.
 * @return {string} Canonical absolute path.
 */
function resolveCanonicalProjectRoot(projectRoot: string): string {
  const resolved = path.resolve(projectRoot);
  try {
    return fs.realpathSync(resolved);
  } catch {
    return resolved;
  }
}

/**
 * @brief Tests whether `candidatePath` is identical to or strictly inside `baseDir`.
 * @param[in] baseDir {string} Canonical parent directory path.
 * @param[in] candidatePath {string} Canonical candidate path.
 * @return {boolean} `true` when `candidatePath` lies within `baseDir`.
 */
function isPathInsideOrEqual(baseDir: string, candidatePath: string): boolean {
  const normalizedBase = path.resolve(baseDir);
  const normalizedCandidate = path.resolve(candidatePath);
  return (
    normalizedCandidate === normalizedBase
    || normalizedCandidate.startsWith(`${normalizedBase}${path.sep}`)
  );
}

/**
 * @brief Parses active SRS requirement entries from `REQUIREMENTS.md` text.
 * @details Skips YAML front matter, fenced code blocks, and tombstoned `[REMOVED]` entries while supporting compound uppercase prefixes (e.g. `REQ-001`, `API-AUTH-001`) and computing a normalized content hash per ID. Complexity is O(n) in SRS lines. Side effects: none.
 * @param[in] content {string} Raw UTF-8 text of `REQUIREMENTS.md`.
 * @return {ActiveSrsRequirement[]} Ordered active requirements with normalized content hashes.
 * @satisfies REQ-987, REQ-990
 */
export function parseActiveSrsRequirements(content: string): ActiveSrsRequirement[] {
  const lines = content.split(/\r?\n/);
  const active: ActiveSrsRequirement[] = [];
  const seenIds = new Set<string>();
  let inFrontMatter = false;
  let activeFenceChar: "`" | "~" | undefined;
  let activeFenceLen = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index] ?? "";
    const trimmed = rawLine.trim();

    if (index === 0 && trimmed === "---") {
      inFrontMatter = true;
      continue;
    }
    if (inFrontMatter) {
      if (trimmed === "---" || trimmed === "...") {
        inFrontMatter = false;
      }
      continue;
    }
    if (activeFenceChar !== undefined) {
      const closeMatch = rawLine.match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch?.[1] && closeMatch[1][0] === activeFenceChar && closeMatch[1].length >= activeFenceLen) {
        activeFenceChar = undefined;
        activeFenceLen = 0;
      }
      continue;
    }
    const openMatch = rawLine.match(/^[ \t]{0,3}(`{3,}|~{3,})(.*)$/);
    if (openMatch?.[1]) {
      const marker = openMatch[1];
      const info = openMatch[2] ?? "";
      if (marker[0] === "~" || !info.includes("`")) {
        activeFenceChar = marker[0] as "`" | "~";
        activeFenceLen = marker.length;
        continue;
      }
    }

    const match = rawLine.match(ACTIVE_REQ_BULLET_PATTERN);
    if (!match) {
      continue;
    }
    const id = match[1]!;
    const lifecycle = match[2] as "UNIMPLEMENTED" | "DEPRECATED" | "REMOVED" | undefined;
    const text = (match[3] ?? "").trim();

    if (lifecycle === "REMOVED") {
      continue;
    }
    if (seenIds.has(id)) {
      continue;
    }
    seenIds.add(id);

    const normalizedText = text.replace(/\s+/g, " ").trim();
    const contentHash = sha256Hex(`${id}|${lifecycle ?? ""}|${normalizedText}`);
    active.push({
      id,
      ...(lifecycle ? { lifecycleMarker: lifecycle } : {}),
      text,
      line: index + 1,
      contentHash,
    });
  }

  return active;
}

/**
 * @brief Recursively collects sorted POSIX relative file paths for non-git workspace directories.
 * @param[in] projectRoot {string} Canonical project root directory.
 * @return {string[]} Sorted POSIX relative file paths.
 */
function collectNonGitWorkspaceFiles(projectRoot: string): string[] {
  const results: string[] = [];
  const walk = (absDir: string, relPrefix: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const absPath = path.join(absDir, entry.name);
      if (entry.isSymbolicLink()) {
        continue;
      }
      if (entry.isDirectory()) {
        if (!FALLBACK_SKIP_DIRS.has(entry.name)) {
          walk(absPath, relPath);
        }
      } else if (entry.isFile()) {
        results.push(relPath);
      }
    }
  };
  walk(projectRoot, "");
  return results.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * @brief Computes a deterministic SHA-256 workspace content fingerprint over SRS and workspace file state.
 * @details Combines `REQUIREMENTS.md` raw and per-requirement hashes, Git `HEAD`, tracked modified/staged/unstaged/deleted files, untracked non-ignored files, and the complete active workspace file-set inventory hash so edits without `HEAD` changes and newly added files both alter the fingerprint. Falls back to a full deterministic directory walk for non-git workspaces. Complexity is O(N + M) in file inventory plus modified file bytes. Side effects: read-only filesystem and git inspection.
 * @param[in] projectRoot {string} Project root directory path.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @return {WorkspaceFingerprintSnapshot} Computed workspace fingerprint snapshot and active requirement inventory.
 * @satisfies REQ-987
 */
export function computeWorkspaceFingerprint(
  projectRoot: string,
  config?: UseReqConfig,
): WorkspaceFingerprintSnapshot {
  const canonicalRoot = resolveCanonicalProjectRoot(projectRoot);
  const effectiveConfig = config ?? loadConfig(canonicalRoot);
  const srsPath = resolveRequirementsDocPath(canonicalRoot, effectiveConfig);

  let srsRaw = "";
  let srsHash = "missing";
  if (fs.existsSync(srsPath) && fs.statSync(srsPath).isFile()) {
    const srsBytes = fs.readFileSync(srsPath);
    srsRaw = srsBytes.toString("utf8");
    srsHash = sha256Hex(srsBytes);
  }
  const activeRequirements = srsRaw ? parseActiveSrsRequirements(srsRaw) : [];
  const requirementHashById = new Map<string, string>();
  for (const req of activeRequirements) {
    requirementHashById.set(req.id, req.contentHash);
  }

  const gitTop = spawnSync("git", ["-C", canonicalRoot, "rev-parse", "--is-inside-work-tree"], {
    encoding: "utf8",
  });
  const isGitRepo = gitTop.status === 0 && gitTop.stdout.trim() === "true";

  let headCommit = "non-git";
  let activeFiles: string[] = [];
  let dirtyFilesHash = "";

  if (isGitRepo) {
    const headRes = spawnSync("git", ["-C", canonicalRoot, "rev-parse", "HEAD"], {
      encoding: "utf8",
    });
    headCommit = headRes.status === 0 ? headRes.stdout.trim() : "unborn-head";

    const lsRes = spawnSync(
      "git",
      ["-C", canonicalRoot, "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
      { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
    );
    const rawListed = lsRes.status === 0
      ? lsRes.stdout.split("\0").filter((entry) => entry.length > 0)
      : [];
    const uniqueExisting = new Set<string>();
    for (const relPath of rawListed) {
      const absPath = path.join(canonicalRoot, relPath);
      if (fs.existsSync(absPath)) {
        uniqueExisting.add(relPath);
      }
    }
    activeFiles = [...uniqueExisting].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

    const statusRes = spawnSync(
      "git",
      ["-C", canonicalRoot, "status", "--porcelain=v1", "-z", "--untracked-files=all"],
      { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
    );
    const dirtyDigest = crypto.createHash("sha256");
    if (statusRes.status === 0 && statusRes.stdout.length > 0) {
      const tokens = statusRes.stdout.split("\0");
      for (let idx = 0; idx < tokens.length; idx += 1) {
        const record = tokens[idx]!;
        if (record.length < 4) {
          continue;
        }
        const xy = record.slice(0, 2);
        const relPath = record.slice(3);
        if (xy.includes("R") || xy.includes("C")) {
          idx += 1;
        }
        const absPath = path.join(canonicalRoot, relPath);
        let contentToken = "DELETED";
        try {
          const stat = fs.lstatSync(absPath);
          if (stat.isFile()) {
            contentToken = sha256Hex(fs.readFileSync(absPath));
          } else if (stat.isSymbolicLink()) {
            contentToken = `SYMLINK:${fs.readlinkSync(absPath)}`;
          }
        } catch {
          contentToken = "DELETED";
        }
        dirtyDigest.update(`${xy}\0${relPath}\0${contentToken}\n`);
      }
    }
    dirtyFilesHash = dirtyDigest.digest("hex");
  } else {
    activeFiles = collectNonGitWorkspaceFiles(canonicalRoot);
    const allDigest = crypto.createHash("sha256");
    for (const relPath of activeFiles) {
      const absPath = path.join(canonicalRoot, relPath);
      try {
        allDigest.update(`${relPath}\0${sha256Hex(fs.readFileSync(absPath))}\n`);
      } catch {
        allDigest.update(`${relPath}\0UNREADABLE\n`);
      }
    }
    dirtyFilesHash = allDigest.digest("hex");
  }

  const fileSetHash = sha256Hex(activeFiles.join("\0"));
  const reqSummaryHash = sha256Hex(
    activeRequirements.map((req) => `${req.id}=${req.contentHash}`).join("\n"),
  );
  const workspaceFingerprint = sha256Hex(
    JSON.stringify({
      headCommit,
      srsHash,
      reqSummaryHash,
      fileSetHash,
      dirtyFilesHash,
    }),
  );

  return {
    workspaceFingerprint,
    srsHash,
    fileSetHash,
    activeFiles,
    activeRequirements,
    requirementHashById,
  };
}

/**
 * @brief Resolves and validates the out-of-repo storage directory for verification ledgers.
 * @details Rejects storage directories located inside the target project repository so ledger state never pollutes working trees or Git status.
 * @param[in] canonicalProjectRoot {string} Canonical target project root.
 * @param[in] requestedStorageDir {string | undefined} Optional caller-specified storage directory.
 * @return {string} Resolved out-of-repo storage directory path.
 * @throws {ReqError} Throws when `requestedStorageDir` resolves inside `canonicalProjectRoot`.
 * @satisfies REQ-994
 */
function resolveLedgerStorageDir(
  canonicalProjectRoot: string,
  requestedStorageDir?: string,
): string {
  const storageDir = path.resolve(
    requestedStorageDir ?? path.join(os.tmpdir(), "pi-usereq-verification"),
  );
  if (isPathInsideOrEqual(canonicalProjectRoot, storageDir)) {
    throw new ReqError(
      `ERROR: Verification ledger storage directory '${storageDir}' MUST be outside project root '${canonicalProjectRoot}'.`,
      1,
    );
  }
  return storageDir;
}

/**
 * @brief Resolves the deterministic out-of-repo ledger file path for one session context.
 * @details Keys the filename by SHA-256 of canonical project path, session ID, and workflow name to guarantee strict isolation across projects, sessions, and workflows. Time complexity is O(1). Side effects: none.
 * @param[in] context {VerificationSessionContext} Session verification context.
 * @return {string} Absolute ledger JSON file path outside the project repository.
 * @throws {ReqError} Throws when workflow, sessionId, or out-of-repo storage directory is invalid.
 * @satisfies REQ-989, REQ-994
 */
export function resolveVerificationLedgerPath(context: VerificationSessionContext): string {
  if (!VERIFICATION_WORKFLOW_SET.has(context.workflow)) {
    throw new ReqError(`ERROR: Unsupported verification workflow '${String(context.workflow)}'.`, 1);
  }
  if (typeof context.sessionId !== "string" || context.sessionId.trim() === "") {
    throw new ReqError("ERROR: Verification sessionId must be a non-empty string.", 1);
  }
  const canonicalProjectRoot = resolveCanonicalProjectRoot(context.projectRoot);
  const storageDir = resolveLedgerStorageDir(canonicalProjectRoot, context.storageDir);
  const keyHash = sha256Hex(
    JSON.stringify({
      projectRoot: canonicalProjectRoot,
      sessionId: context.sessionId,
      workflow: context.workflow,
    }),
  );
  return path.join(storageDir, `ledger-${keyHash}.json`);
}

/**
 * @brief Persists a verification ledger atomically using `0700` directory and `0600` file modes.
 * @param[in] ledgerPath {string} Target out-of-repo ledger file path.
 * @param[in] ledger {PersistedVerificationLedger} Serialized ledger state (metadata and hashes only).
 * @return {void} No return value.
 * @satisfies REQ-994
 */
function persistLedgerAtomically(
  ledgerPath: string,
  ledger: PersistedVerificationLedger,
): void {
  const storageDir = path.dirname(ledgerPath);
  fs.mkdirSync(storageDir, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(storageDir, 0o700);
  } catch {
    // Best-effort chmod on non-POSIX filesystems.
  }
  const tmpPath = `${ledgerPath}.tmp.${process.pid}.${crypto.randomBytes(6).toString("hex")}`;
  const payload = `${JSON.stringify(ledger, null, 2)}\n`;
  fs.writeFileSync(tmpPath, payload, { encoding: "utf8", mode: 0o600 });
  try {
    fs.chmodSync(tmpPath, 0o600);
  } catch {
    // Best-effort chmod on non-POSIX filesystems.
  }
  fs.renameSync(tmpPath, ledgerPath);
}

/**
 * @brief Loads an existing persisted ledger from disk if present and bound to the same context.
 * @param[in] ledgerPath {string} Target ledger file path.
 * @param[in] canonicalProjectRoot {string} Expected canonical project root.
 * @param[in] sessionId {string} Expected session identifier.
 * @param[in] workflow {VerificationWorkflowName} Expected workflow identifier.
 * @return {PersistedVerificationLedger | null} Loaded ledger or `null` when absent.
 * @throws {ReqError} Throws when the persisted file is unreadable or structurally corrupted.
 * @satisfies REQ-989, REQ-994
 */
function loadPersistedLedger(
  ledgerPath: string,
  canonicalProjectRoot: string,
  sessionId: string,
  workflow: VerificationWorkflowName,
): PersistedVerificationLedger | null {
  if (!fs.existsSync(ledgerPath)) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(ledgerPath, "utf8"));
  } catch (error) {
    throw new ReqError(
      `ERROR: Verification ledger at '${ledgerPath}' is corrupted: ${error instanceof Error ? error.message : String(error)}.`,
      1,
    );
  }
  if (
    typeof parsed !== "object"
    || parsed === null
    || (parsed as Record<string, unknown>).schemaVersion !== 1
    || (parsed as Record<string, unknown>).projectRoot !== canonicalProjectRoot
    || (parsed as Record<string, unknown>).sessionId !== sessionId
    || (parsed as Record<string, unknown>).workflow !== workflow
    || !Array.isArray((parsed as Record<string, unknown>).scope)
  ) {
    throw new ReqError(
      `ERROR: Verification ledger at '${ledgerPath}' does not match active project/session/workflow context.`,
      1,
    );
  }
  return parsed as PersistedVerificationLedger;
}

/**
 * @brief Derives initial or synchronized requirement scope for a workflow against active SRS IDs.
 * @details Uses full active SRS IDs for `check`/`implement`, full SRS unless explicit subset for `cover`, and explicit impacted IDs (unioning any already-required scope IDs that remain active) for `new`/`change`/`fix`/`refactor`.
 * @param[in] workflow {VerificationWorkflowName} Active workflow name.
 * @param[in] activeIds {readonly string[]} Ordered active SRS requirement IDs.
 * @param[in] activeIdSet {ReadonlySet<string>} Active SRS ID membership set.
 * @param[in] existingScope {readonly string[] | undefined} Previously persisted scope IDs.
 * @param[in] explicitRequirementIds {readonly string[] | undefined} Caller-provided explicit scope IDs.
 * @return {string[]} Ordered active scope requirement IDs without duplicates.
 * @satisfies REQ-990
 */
function resolveEffectiveScope(
  workflow: VerificationWorkflowName,
  activeIds: readonly string[],
  activeIdSet: ReadonlySet<string>,
  existingScope: readonly string[] | undefined,
  explicitRequirementIds: readonly string[] | undefined,
): string[] {
  if (workflow === "check" || workflow === "implement") {
    return [...activeIds];
  }

  const normalizedExplicit = (explicitRequirementIds ?? [])
    .map((id) => id.trim())
    .filter((id) => id.length > 0 && activeIdSet.has(id));

  if (workflow === "cover") {
    if (existingScope && existingScope.length > 0) {
      const merged = new Set<string>(existingScope.filter((id) => activeIdSet.has(id)));
      for (const id of normalizedExplicit) {
        merged.add(id);
      }
      return [...merged];
    }
    return normalizedExplicit.length > 0 ? [...new Set(normalizedExplicit)] : [...activeIds];
  }

  const merged = new Set<string>((existingScope ?? []).filter((id) => activeIdSet.has(id)));
  for (const id of normalizedExplicit) {
    merged.add(id);
  }
  return [...merged];
}

/**
 * @brief Extracts candidate file path references from an evidence string.
 * @details Recognizes relative paths with directory separators, dot-relative paths, parent-traversal paths, and POSIX absolute paths while stripping `#symbol`, `:line`, `(Lstart-Lend)`, and surrounding punctuation.
 * @param[in] evidence {string} Raw evidence text supplied for a verdict.
 * @return {string[]} Deduplicated candidate path strings extracted from `evidence`.
 * @satisfies REQ-992
 */
function extractEvidenceFilePaths(evidence: string): string[] {
  const candidates = new Set<string>();
  const tokenPattern = /(?:`([^`]+)`|(?<![A-Za-z0-9_/@.-])((?:\.\.?\/|\/|[A-Za-z0-9_.-]+\/)[A-Za-z0-9_./-]+(?:#[A-Za-z0-9_$.-]+)?(?::\d+(?:-\d+)?)?))/g;

  for (const match of evidence.matchAll(tokenPattern)) {
    const rawToken = (match[1] ?? match[2] ?? "").trim();
    if (!rawToken || rawToken.includes("://") || rawToken.startsWith("/req-")) {
      continue;
    }
    const baseToken = rawToken
      .split(/\s+/)[0]!
      .replace(/^[([{'"<]+/, "")
      .replace(/[)\]}'",;:.]+$/, "")
      .replace(/#.*$/, "")
      .replace(/:\d+(?:-\d+)?$/, "");
    if (!baseToken || !baseToken.includes("/")) {
      continue;
    }
    if (baseToken.startsWith("/req-")) {
      continue;
    }
    if (/^\d+\/\d+$/.test(baseToken)) {
      continue;
    }
    const hasTraversalOrAbs = baseToken.startsWith("/") || baseToken.includes("..");
    const hasFileExt = /\.[A-Za-z0-9]{1,10}$/.test(baseToken);
    if (hasTraversalOrAbs || hasFileExt) {
      candidates.add(baseToken);
    }
  }
  return [...candidates];
}

/**
 * @brief Validates all file paths cited in an evidence string against `projectRoot` and hashes their bytes.
 * @details Rejects path traversal (`..`), paths escaping `projectRoot`, symlinks resolving outside `projectRoot`, and non-existent cited files.
 * @param[in] canonicalProjectRoot {string} Canonical project root directory.
 * @param[in] evidence {string} Raw evidence text supplied by the caller.
 * @return {Record<string, string>} Map of POSIX project-relative file path to SHA-256 content hash.
 * @throws {ReqError} Throws when any cited path escapes `projectRoot` or does not exist on disk.
 * @satisfies REQ-992
 */
function validateAndHashEvidencePaths(
  canonicalProjectRoot: string,
  evidence: string,
): Record<string, string> {
  const citedPaths = extractEvidenceFilePaths(evidence);
  const hashes: Record<string, string> = {};

  for (const rawPath of citedPaths) {
    if (rawPath.includes("..")) {
      throw new ReqError(
        `ERROR: Evidence path '${rawPath}' contains forbidden path traversal.`,
        1,
      );
    }
    const resolvedPath = path.isAbsolute(rawPath)
      ? path.resolve(rawPath)
      : path.resolve(canonicalProjectRoot, rawPath);
    if (!isPathInsideOrEqual(canonicalProjectRoot, resolvedPath)) {
      throw new ReqError(
        `ERROR: Evidence path '${rawPath}' escapes project root '${canonicalProjectRoot}'.`,
        1,
      );
    }
    if (!fs.existsSync(resolvedPath)) {
      throw new ReqError(
        `ERROR: Cited evidence file '${rawPath}' does not exist inside project root.`,
        1,
      );
    }
    const realTarget = fs.realpathSync(resolvedPath);
    if (!isPathInsideOrEqual(canonicalProjectRoot, realTarget)) {
      throw new ReqError(
        `ERROR: Cited evidence file '${rawPath}' resolves outside project root.`,
        1,
      );
    }
    const stat = fs.statSync(realTarget);
    if (!stat.isFile()) {
      throw new ReqError(
        `ERROR: Cited evidence path '${rawPath}' is not a regular file.`,
        1,
      );
    }
    const relPosix = path.relative(canonicalProjectRoot, realTarget).split(path.sep).join("/");
    hashes[relPosix] = sha256Hex(fs.readFileSync(realTarget));
  }

  return hashes;
}

/**
 * @brief Determines whether a stored verdict has become stale relative to live SRS and workspace state.
 * @details Invalidates verdicts when requirement text changed or disappeared, when any cited file changed or vanished, or when an absence proof was recorded before workspace files were added.
 * @param[in] canonicalProjectRoot {string} Canonical project root directory.
 * @param[in] verdict {StoredVerdictEntry} Persisted verdict entry to check.
 * @param[in] snapshot {WorkspaceFingerprintSnapshot} Live workspace fingerprint snapshot.
 * @return {boolean} `true` when the verdict is stale and must be re-verified.
 * @satisfies REQ-991
 */
function isStoredVerdictStale(
  canonicalProjectRoot: string,
  verdict: StoredVerdictEntry,
  snapshot: WorkspaceFingerprintSnapshot,
): boolean {
  const currentSrsHash = snapshot.requirementHashById.get(verdict.id);
  if (!currentSrsHash || currentSrsHash !== verdict.srsHash) {
    return true;
  }

  for (const [relPath, recordedHash] of Object.entries(verdict.citedFileHashes)) {
    const absPath = path.resolve(canonicalProjectRoot, relPath);
    if (!isPathInsideOrEqual(canonicalProjectRoot, absPath) || !fs.existsSync(absPath)) {
      return true;
    }
    try {
      const stat = fs.statSync(absPath);
      if (!stat.isFile()) {
        return true;
      }
      const currentHash = sha256Hex(fs.readFileSync(absPath));
      if (currentHash !== recordedHash) {
        return true;
      }
    } catch {
      return true;
    }
  }

  if (verdict.isAbsenceProof && snapshot.fileSetHash !== verdict.recordedFileSetHash) {
    return true;
  }

  return false;
}

/**
 * @brief Computes the live `VerificationStatusSummary` from persisted ledger state and workspace snapshot.
 * @details Evaluates verdict staleness, counts fresh `OK`/`FAIL` verdicts vs `pending_count`, evaluates tool-gate freshness against `snapshot.workspaceFingerprint`, and constructs delivery blockers according to workflow semantics.
 * @param[in] canonicalProjectRoot {string} Canonical project root directory.
 * @param[in] ledger {PersistedVerificationLedger} Loaded or initialized verification ledger.
 * @param[in] snapshot {WorkspaceFingerprintSnapshot} Live workspace fingerprint snapshot.
 * @param[in] requiredToolGates {readonly ToolGateName[]} Tool gates required for the active workflow.
 * @param[in] nextPendingLimit {number} Maximum pending IDs emitted in `next_pending_ids`.
 * @return {VerificationStatusSummary} Computed structured status summary.
 * @satisfies REQ-988, REQ-991, REQ-993
 */
function buildStatusSummary(
  canonicalProjectRoot: string,
  ledger: PersistedVerificationLedger,
  snapshot: WorkspaceFingerprintSnapshot,
  requiredToolGates: readonly ToolGateName[],
  nextPendingLimit: number,
): VerificationStatusSummary {
  const staleIds: string[] = [];
  const pendingIds: string[] = [];
  const failedIds: string[] = [];
  let okCount = 0;
  let failCount = 0;

  for (const reqId of ledger.scope) {
    const stored = ledger.verdicts[reqId];
    if (!stored) {
      pendingIds.push(reqId);
      continue;
    }
    if (isStoredVerdictStale(canonicalProjectRoot, stored, snapshot)) {
      staleIds.push(reqId);
      pendingIds.push(reqId);
      continue;
    }
    if (stored.status === "OK") {
      okCount += 1;
    } else {
      failCount += 1;
      failedIds.push(reqId);
    }
  }

  const toolGatesView: Record<string, VerificationToolGateView> = {};
  const gateNames = new Set<string>([
    ...requiredToolGates,
    ...Object.keys(ledger.toolGates),
  ]);
  const requiredGateSet = new Set<string>(requiredToolGates);
  const blockers: string[] = [];

  if (pendingIds.length > 0) {
    blockers.push(`Pending requirement verdicts: ${pendingIds.length} remaining.`);
  }
  if (staleIds.length > 0) {
    blockers.push(`Stale requirement verdicts invalidated after edits: ${staleIds.join(", ")}.`);
  }
  if (failedIds.length > 0 && DELIVERY_BLOCKING_WORKFLOW_SET.has(ledger.workflow)) {
    blockers.push(`Failed requirements blocking code delivery: ${failedIds.join(", ")}.`);
  }

  for (const gateName of [...gateNames].sort()) {
    const recorded = ledger.toolGates[gateName];
    if (!recorded) {
      toolGatesView[gateName] = { status: "missing", fresh: false };
      if (requiredGateSet.has(gateName)) {
        blockers.push(`Required tool gate '${gateName}' has not been executed.`);
      }
      continue;
    }
    const fresh = recorded.workspaceFingerprint === snapshot.workspaceFingerprint;
    toolGatesView[gateName] = {
      status: recorded.status,
      fresh,
      ...(recorded.summary ? { summary: recorded.summary } : {}),
    };
    if (requiredGateSet.has(gateName)) {
      if (!fresh) {
        blockers.push(`Required tool gate '${gateName}' is stale after workspace changes.`);
      } else if (recorded.status === "fail" || recorded.status === "incomplete") {
        blockers.push(`Required tool gate '${gateName}' reported '${recorded.status}'.`);
      }
    }
  }

  return {
    workflow: ledger.workflow,
    scope: [...ledger.scope],
    total: ledger.scope.length,
    ok_count: okCount,
    fail_count: failCount,
    pending_count: pendingIds.length,
    next_pending_ids: pendingIds.slice(0, Math.max(1, nextPendingLimit)),
    stale_ids: staleIds,
    tool_gates: toolGatesView,
    blockers,
  };
}

/**
 * @brief Loads or auto-initializes the persisted verification ledger for one session context.
 * @param[in] context {VerificationSessionContext} Session verification context.
 * @param[in] snapshot {WorkspaceFingerprintSnapshot} Live workspace fingerprint snapshot.
 * @return {{ canonicalProjectRoot: string; ledgerPath: string; ledger: PersistedVerificationLedger; changed: boolean }} Loaded or initialized ledger bundle.
 * @satisfies REQ-989, REQ-990, REQ-994
 */
function loadOrInitLedger(
  context: VerificationSessionContext,
  snapshot: WorkspaceFingerprintSnapshot,
): {
  canonicalProjectRoot: string;
  ledgerPath: string;
  ledger: PersistedVerificationLedger;
  changed: boolean;
} {
  const canonicalProjectRoot = resolveCanonicalProjectRoot(context.projectRoot);
  const ledgerPath = resolveVerificationLedgerPath(context);
  const activeIds = snapshot.activeRequirements.map((req) => req.id);
  const activeIdSet = new Set<string>(activeIds);

  const existing = loadPersistedLedger(
    ledgerPath,
    canonicalProjectRoot,
    context.sessionId,
    context.workflow,
  );

  if (!existing) {
    const scope = resolveEffectiveScope(
      context.workflow,
      activeIds,
      activeIdSet,
      undefined,
      context.explicitRequirementIds,
    );
    const ledger: PersistedVerificationLedger = {
      schemaVersion: 1,
      projectRoot: canonicalProjectRoot,
      sessionId: context.sessionId,
      workflow: context.workflow,
      scope,
      verdicts: {},
      toolGates: {},
      updatedAt: new Date().toISOString(),
    };
    persistLedgerAtomically(ledgerPath, ledger);
    return { canonicalProjectRoot, ledgerPath, ledger, changed: true };
  }

  const nextScope = resolveEffectiveScope(
    context.workflow,
    activeIds,
    activeIdSet,
    existing.scope,
    context.explicitRequirementIds,
  );
  const scopeChanged =
    nextScope.length !== existing.scope.length
    || nextScope.some((id, index) => existing.scope[index] !== id);

  if (scopeChanged) {
    existing.scope = nextScope;
    existing.updatedAt = new Date().toISOString();
    persistLedgerAtomically(ledgerPath, existing);
  }
  return { canonicalProjectRoot, ledgerPath, ledger: existing, changed: scopeChanged };
}

/**
 * @brief Executes `req-verification` `status` action, auto-initializing or resuming the session ledger and reporting freshness and blockers.
 * @details Recomputes the workspace fingerprint and per-SRS hashes, invalidates any stale verdicts or stale tool gates, and returns the compact status summary. Complexity is O(R + F) in active requirements and modified workspace files. Side effects: initializes or updates the out-of-repo ledger file when needed.
 * @param[in] context {VerificationSessionContext} Session verification context.
 * @return {VerificationStatusSummary} Current verification status summary.
 * @throws {ReqError} Throws when session context or persisted ledger state is invalid.
 * @satisfies DES-054, REQ-988, REQ-989, REQ-990, REQ-991, REQ-993, REQ-994
 */
export function getVerificationStatus(
  context: VerificationSessionContext,
): VerificationStatusSummary {
  const snapshot = computeWorkspaceFingerprint(context.projectRoot, context.config);
  const { canonicalProjectRoot, ledger } = loadOrInitLedger(context, snapshot);
  const requiredToolGates =
    context.requiredToolGates ?? DEFAULT_REQUIRED_TOOL_GATES[context.workflow];
  return buildStatusSummary(
    canonicalProjectRoot,
    ledger,
    snapshot,
    requiredToolGates,
    context.nextPendingLimit ?? DEFAULT_NEXT_PENDING_LIMIT,
  );
}

/**
 * @brief Executes `req-verification` `record` action to upsert verified `OK` or `FAIL` verdicts atomically.
 * @details Validates non-empty items, active SRS ID membership, binary `OK`/`FAIL` status, non-empty evidence, and existence plus containment of every cited file path; extends scope cleanly for scoped workflows without dropping existing required IDs; persists atomically outside the project repository; and returns the updated `status` summary. Complexity is O(B + R) in batch size plus active scope. Side effects: atomic out-of-repo ledger write.
 * @param[in] context {VerificationSessionContext} Session verification context.
 * @param[in] items {readonly VerificationRecordItem[]} Batch of requirement verdict entries to record.
 * @return {VerificationStatusSummary} Updated verification status summary after atomic persistence.
 * @throws {ReqError} Throws on empty batch, unknown/inactive ID, invalid status, empty evidence, or non-existent/escaping cited file path.
 * @satisfies DES-054, REQ-989, REQ-991, REQ-992, REQ-993, REQ-994
 */
export function recordVerificationVerdicts(
  context: VerificationSessionContext,
  items: readonly VerificationRecordItem[],
): VerificationStatusSummary {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ReqError("ERROR: req-verification 'record' requires a non-empty 'items' array.", 1);
  }

  const snapshot = computeWorkspaceFingerprint(context.projectRoot, context.config);
  const { canonicalProjectRoot, ledgerPath, ledger } = loadOrInitLedger(context, snapshot);
  const scopeSet = new Set<string>(ledger.scope);
  const nowIso = new Date().toISOString();

  const stagedVerdicts: StoredVerdictEntry[] = [];
  const addedScopeIds: string[] = [];

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    if (!item || typeof item !== "object") {
      throw new ReqError(`ERROR: Verification record item[${index}] must be an object.`, 1);
    }
    const id = typeof item.id === "string" ? item.id.trim() : "";
    if (!id) {
      throw new ReqError(`ERROR: Verification record item[${index}] requires a non-empty 'id'.`, 1);
    }
    const srsHash = snapshot.requirementHashById.get(id);
    if (!srsHash) {
      throw new ReqError(
        `ERROR: Requirement ID '${id}' is not an active requirement in REQUIREMENTS.md.`,
        1,
      );
    }
    if (item.status !== "OK" && item.status !== "FAIL") {
      throw new ReqError(
        `ERROR: Requirement '${id}' verdict status must be strictly 'OK' or 'FAIL', received '${String(item.status)}'.`,
        1,
      );
    }
    const evidence = typeof item.evidence === "string" ? item.evidence.trim() : "";
    if (!evidence) {
      throw new ReqError(
        `ERROR: Requirement '${id}' requires non-empty 'evidence'.`,
        1,
      );
    }

    const citedFileHashes = validateAndHashEvidencePaths(canonicalProjectRoot, evidence);
    const isAbsenceProof =
      Object.keys(citedFileHashes).length === 0 || ABSENCE_PROOF_HINT_PATTERN.test(evidence);

    if (!scopeSet.has(id)) {
      if (context.workflow === "check" || context.workflow === "implement") {
        throw new ReqError(
          `ERROR: Requirement '${id}' is outside the active '${context.workflow}' verification scope.`,
          1,
        );
      }
      scopeSet.add(id);
      addedScopeIds.push(id);
    }

    stagedVerdicts.push({
      id,
      status: item.status,
      evidence: evidence.slice(0, MAX_STORED_EVIDENCE_CHARS),
      srsHash,
      citedFileHashes,
      recordedFileSetHash: snapshot.fileSetHash,
      recordedFileSetSize: snapshot.activeFiles.length,
      isAbsenceProof,
      recordedAt: nowIso,
    });
  }

  for (const newId of addedScopeIds) {
    ledger.scope.push(newId);
  }
  for (const entry of stagedVerdicts) {
    ledger.verdicts[entry.id] = entry;
  }
  ledger.updatedAt = nowIso;
  persistLedgerAtomically(ledgerPath, ledger);

  const requiredToolGates =
    context.requiredToolGates ?? DEFAULT_REQUIRED_TOOL_GATES[context.workflow];
  return buildStatusSummary(
    canonicalProjectRoot,
    ledger,
    snapshot,
    requiredToolGates,
    context.nextPendingLimit ?? DEFAULT_NEXT_PENDING_LIMIT,
  );
}

/**
 * @brief Records a host-executed tool gate outcome bound to the live workspace content fingerprint.
 * @details Validates tool-gate name and status, binds the gate to the current workspace fingerprint (or supplied snapshot hash), persists atomically outside the repository, and returns the updated verification status summary. Complexity is O(R + F). Side effects: atomic out-of-repo ledger write.
 * @param[in] context {VerificationSessionContext} Session verification context.
 * @param[in] gate {RecordHostToolGateInput} Host tool-gate outcome payload.
 * @return {VerificationStatusSummary} Updated status summary reflecting the recorded gate.
 * @throws {ReqError} Throws on unsupported tool-gate name or status.
 * @satisfies REQ-988, REQ-994
 */
export function recordHostToolGate(
  context: VerificationSessionContext,
  gate: RecordHostToolGateInput,
): VerificationStatusSummary {
  if (!TRACKED_TOOL_GATE_SET.has(gate.tool)) {
    throw new ReqError(`ERROR: Unsupported host tool gate '${String(gate.tool)}'.`, 1);
  }
  if (
    gate.status !== "pass"
    && gate.status !== "fail"
    && gate.status !== "incomplete"
    && gate.status !== "na"
  ) {
    throw new ReqError(`ERROR: Unsupported host tool gate status '${String(gate.status)}'.`, 1);
  }

  const snapshot = computeWorkspaceFingerprint(context.projectRoot, context.config);
  const { canonicalProjectRoot, ledgerPath, ledger } = loadOrInitLedger(context, snapshot);
  const nowIso = new Date().toISOString();

  ledger.toolGates[gate.tool] = {
    tool: gate.tool,
    status: gate.status,
    workspaceFingerprint: gate.workspaceFingerprint ?? snapshot.workspaceFingerprint,
    recordedAt: nowIso,
    ...(gate.summary ? { summary: gate.summary.trim().slice(0, MAX_STORED_SUMMARY_CHARS) } : {}),
  };
  ledger.updatedAt = nowIso;
  persistLedgerAtomically(ledgerPath, ledger);

  const requiredToolGates =
    context.requiredToolGates ?? DEFAULT_REQUIRED_TOOL_GATES[context.workflow];
  return buildStatusSummary(
    canonicalProjectRoot,
    ledger,
    snapshot,
    requiredToolGates,
    context.nextPendingLimit ?? DEFAULT_NEXT_PENDING_LIMIT,
  );
}

/**
 * @brief Dispatches the strict 2-action agent-facing `req-verification` contract (`status` | `record`).
 * @details Rejects unknown actions and forbidden manual `auditId` or `revision` parameters before delegating to `getVerificationStatus` or `recordVerificationVerdicts`. Complexity is delegated to the selected handler. Side effects: out-of-repo atomic ledger persistence.
 * @param[in] context {VerificationSessionContext} Session verification context.
 * @param[in] input {unknown} Raw tool invocation parameters.
 * @return {VerificationStatusSummary} Resulting verification status summary.
 * @throws {ReqError} Throws when `input` is malformed, uses an unsupported action, or supplies forbidden parameters.
 * @satisfies DES-054, REQ-989, REQ-992
 */
export function executeVerificationAction(
  context: VerificationSessionContext,
  input: unknown,
): VerificationStatusSummary {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new ReqError("ERROR: req-verification input must be a JSON object.", 1);
  }
  const raw = input as Record<string, unknown>;
  if ("auditId" in raw || "revision" in raw) {
    throw new ReqError(
      "ERROR: req-verification is session-scoped and rejects manual 'auditId' or 'revision' parameters.",
      1,
    );
  }
  if (raw.action === "status") {
    return getVerificationStatus(context);
  }
  if (raw.action === "record") {
    return recordVerificationVerdicts(context, raw.items as VerificationRecordItem[]);
  }
  throw new ReqError(
    `ERROR: Unsupported req-verification action '${String(raw.action)}'; expected 'status' or 'record'.`,
    1,
  );
}

/**
 * @brief Deletes the persisted out-of-repo ledger file and stray temporary files for one session context.
 * @details Provides deterministic cleanup when a session or test concludes. Complexity is O(d) in storage directory entries. Side effects: unlinks matching ledger files outside the repository.
 * @param[in] context {VerificationSessionContext} Session verification context to clean up.
 * @return {boolean} `true` when the primary ledger file existed and was removed.
 * @satisfies REQ-994
 */
export function cleanupVerificationLedger(context: VerificationSessionContext): boolean {
  const ledgerPath = resolveVerificationLedgerPath(context);
  let removed = false;
  if (fs.existsSync(ledgerPath)) {
    fs.unlinkSync(ledgerPath);
    removed = true;
  }
  const storageDir = path.dirname(ledgerPath);
  const basePrefix = `${path.basename(ledgerPath)}.tmp.`;
  if (fs.existsSync(storageDir)) {
    for (const entry of fs.readdirSync(storageDir)) {
      if (entry.startsWith(basePrefix)) {
        try {
          fs.unlinkSync(path.join(storageDir, entry));
        } catch {
          // Ignore races with concurrent cleanup.
        }
      }
    }
  }
  return removed;
}

/**
 * @brief Removes expired verification ledger files older than `maxAgeMs` from the out-of-repo storage directory.
 * @details Bounds long-term disk usage without touching active session ledgers. Complexity is O(d) in directory entries. Side effects: unlinks expired `ledger-*.json` files.
 * @param[in] storageDir {string | undefined} Optional storage directory override.
 * @param[in] maxAgeMs {number} Expiration threshold in milliseconds (defaults to 24 hours).
 * @return {number} Count of pruned expired ledger files.
 * @satisfies REQ-994
 */
export function pruneExpiredVerificationLedgers(
  storageDir?: string,
  maxAgeMs = 24 * 60 * 60 * 1000,
): number {
  const targetDir = path.resolve(storageDir ?? path.join(os.tmpdir(), "pi-usereq-verification"));
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    return 0;
  }
  const cutoffMs = Date.now() - Math.max(0, maxAgeMs);
  let removedCount = 0;
  for (const entry of fs.readdirSync(targetDir)) {
    if (!entry.startsWith("ledger-") || (!entry.endsWith(".json") && !entry.includes(".json.tmp."))) {
      continue;
    }
    const fullPath = path.join(targetDir, entry);
    try {
      const stat = fs.lstatSync(fullPath);
      if (stat.isFile() && stat.mtimeMs <= cutoffMs) {
        fs.unlinkSync(fullPath);
        removedCount += 1;
      }
    } catch {
      // Ignore concurrent deletion.
    }
  }
  return removedCount;
}
