/**
 * @file
 * @brief Implements bundled prompt-command preflight and worktree orchestration.
 * @details Centralizes prompt-template-backed `req-<prompt>` repository validation, prompt-specific required-document checks, slash-command-owned worktree naming and lifecycle handling, reusable transcript-preservation plus session-restoration helpers, persisted replacement-session context reuse for non-command lifecycle handlers, matched-success stash-assisted fast-forward merge finalization, and command-side abort cleanup. Runtime is dominated by git subprocess execution plus bounded filesystem and session-file metadata checks. Side effects include active-session replacement, worktree creation and deletion, branch merges, stash-stack mutation, and filesystem reads and writes.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { ReqError } from "./errors.js";
import { enforceContextOccupancyLimit, measureContextFileSizes } from "./context-file-size.js";
import {
  parseAgentFinalOutput,
  type AgentFinalOutputParse,
  type AgentFinalOutputReport,
} from "./agent-final-output.js";
import { classifyPiNotifyOutcome, type PiNotifyOutcome } from "./pi-notify.js";
import {
  DOCS_DIR,
  normalizeGitWorktreePrefix,
  resolveEffectiveGitWorktreeEnabled,
  type UseReqConfig,
} from "./config.js";
import {
  logDebugPromptEvent,
  logDebugPromptWorkflowEvent,
  setActivePromptDebugRunIdentity,
  type DebugWorkflowState,
} from "./debug-runtime.js";
import { type PromptCommandName } from "./prompt-command-catalog.js";
export { type PromptCommandName } from "./prompt-command-catalog.js";
import {
  isSameOrAncestorPath,
  normalizeRelativeDirContract,
  setRuntimeContextPath,
  setRuntimeGitPath,
  setRuntimeWorktreePathState,
} from "./path-context.js";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { resolveRuntimeGitPath } from "./runtime-project-paths.js";
import {
  clearPersistedPromptCommandSessionContext,
  readPersistedPromptCommandSessionContext,
  writePersistedPromptCommandSessionContext,
} from "./prompt-command-state.js";

/**
 * @brief Describes one canonical required-document probe.
 * @details Binds a canonical doc filename to the remediation prompt command surfaced on failure so prompt-specific doc validation can stay deterministic. The interface is compile-time only and introduces no runtime cost.
 */
export interface PromptRequiredDocSpec {
  fileName: "REQUIREMENTS.md" | "WORKFLOW.md" | "REFERENCES.md";
  promptCommand: "/req-write" | "/req-workflow" | "/req-references";
}

/**
 * @brief Describes one prompt-command execution plan tracked across lifecycle hooks.
 * @details Stores the prompt identity, runtime git root, associated branch name, original project base, execution context path, persisted origin and execution session files, and optional worktree metadata so the extension can switch all cwd surfaces before prompt dispatch and finalize worktree lifecycle after agent end. The `reusedWorktree` flag marks plans that continue a previously generated worktree instead of creating a new one. The interface is compile-time only and introduces no runtime cost.
 */
export interface PromptCommandExecutionPlan {
  runId?: string;
  promptName: PromptCommandName;
  promptArgs: string;
  gitPath: string;
  branchName: string;
  baseBranch?: string;
  baseCommit?: string;
  basePath: string;
  contextPath: string;
  parentPath: string;
  baseDir: string;
  originalSessionFile: string;
  executionSessionFile: string;
  worktreeDir?: string;
  worktreePath?: string;
  worktreeRootPath?: string;
  reusedWorktree?: boolean;
  hostCommitEnabled?: boolean;
  originalModel?: PromptCommandModelSelection;
  originalThinkingLevel?: string;
}

/**
 * @brief Describes one serializable model-selection fact captured at prompt-command preflight.
 * @details Stores the active model provider and identifier as plain strings so the selection can travel inside the prompt execution plan and process-scoped persistence across session replacement without retaining live SDK model objects, and MUST NOT be persisted into pi-usereq configuration files per CTN-022. The interface is compile-time only and introduces no runtime cost.
 * @satisfies REQ-366, CTN-022
 */
export interface PromptCommandModelSelection {
  provider: string;
  modelId: string;
}

/**
 * @brief Describes the loosely-typed runtime surface required to re-apply one captured selection.
 * @details Narrows the pi runtime to the model registry lookup, the active model plus thinking-level probes used by the duplicate-skip guard, and the session-scoped `setModel`/`setThinkingLevel` appliers that leave the configured default model untouched. All members stay optional so legacy hosts and offline replays degrade to a documented warning instead of aborting orchestration. The interface is compile-time only and introduces no runtime cost.
 * @satisfies REQ-367, REQ-370, REQ-371
 */
export interface PromptCommandModelSelectionSurface {
  modelRegistry?: { find?: (provider: unknown, modelId: unknown) => unknown };
  model?: unknown;
  thinkingLevel?: unknown;
  setModel?: (model: unknown) => Promise<boolean>;
  setThinkingLevel?: (level: unknown) => void;
}

/**
 * @brief Describes the re-apply request consumed by `reapplyPromptCommandSessionSelection`.
 * @details Carries the captured selection plus thinking level, the runtime surface, and the optional stale-context-safe warning callback so callers keep notification ownership inside `src/index.ts` while the helper stays independent from extension UI types per DES-012. The interface is compile-time only and introduces no runtime cost.
 */
export interface PromptCommandModelSelectionReapplyOptions {
  selection: PromptCommandModelSelection | undefined;
  thinkingLevel: string | undefined;
  surface: PromptCommandModelSelectionSurface | undefined;
  notifyWarning?: (message: string) => void;
}

/**
 * @brief Describes the deterministic outcome facts of one guarded selection re-application.
 * @details Distinguishes not-attempted skips (missing selection, missing surface, or post-switch state already matching the captured selection) from attempted applications, and carries the normalized warning message emitted when resolution, authentication, or the runtime applier fails. The interface is compile-time only and introduces no runtime cost.
 * @satisfies REQ-370, REQ-372
 */
export interface PromptCommandModelSelectionReapplyResult {
  attempted: boolean;
  applied: boolean;
  skipped: boolean;
  warningMessage?: string;
}

/**
 * @brief Re-applies one captured model selection onto the active post-switch session.
 * @details Resolves the captured provider plus identifier through the surface model registry, skips the whole operation when the selection or surface is unavailable and when the active model and thinking level already match the captured selection so no duplicate `model_change` session entry is emitted, otherwise awaits the session-scoped `setModel` applier, then re-applies the captured thinking level when the active level differs. Every resolution, authentication, and applier failure degrades into one warning notification through the supplied callback without throwing, so prompt orchestration and worktree closure continue unchanged. Runtime is O(1) plus one awaited model mutation. No external state is mutated beyond the applied session selection.
 * @param[in] options {PromptCommandModelSelectionReapplyOptions} Captured selection, runtime surface, and warning callback.
 * @return {Promise<PromptCommandModelSelectionReapplyResult>} Attempted, applied, skipped, and warning facts for the re-application.
 * @satisfies REQ-366, REQ-367, REQ-368, REQ-369, REQ-370, REQ-371, REQ-372, DES-021
 */
export async function reapplyPromptCommandSessionSelection(
  options: PromptCommandModelSelectionReapplyOptions,
): Promise<PromptCommandModelSelectionReapplyResult> {
  const selection = options.selection;
  const surface = options.surface;
  if (!selection || !surface) {
    return { attempted: false, applied: false, skipped: true };
  }
  const notifyWarning = options.notifyWarning;
  const registryFind = surface.modelRegistry?.find;
  const resolvedCandidate = typeof registryFind === "function"
    ? registryFind.call(surface.modelRegistry, selection.provider, selection.modelId)
    : undefined;
  const resolved = resolvedCandidate as { provider?: unknown; id?: unknown } | null | undefined;
  if (!resolved || typeof resolved.provider !== "string" || typeof resolved.id !== "string") {
    const message = `WARNING: Could not re-apply model ${selection.provider}/${selection.modelId}: model is not available in the active model registry.`;
    notifyWarning?.(message);
    return { attempted: true, applied: false, skipped: false, warningMessage: message };
  }
  const currentModel = surface.model as { provider?: unknown; id?: unknown } | null | undefined;
  const modelMatches = currentModel !== null
    && currentModel !== undefined
    && currentModel.provider === selection.provider
    && currentModel.id === selection.modelId;
  const levelMatches = typeof options.thinkingLevel !== "string"
    || surface.thinkingLevel === options.thinkingLevel;
  if (modelMatches && levelMatches) {
    return { attempted: false, applied: false, skipped: true };
  }
  if (!modelMatches) {
    const setModelFn = surface.setModel;
    if (typeof setModelFn !== "function") {
      const message = `WARNING: Could not re-apply model ${selection.provider}/${selection.modelId}: the runtime does not expose setModel.`;
      notifyWarning?.(message);
      return { attempted: true, applied: false, skipped: false, warningMessage: message };
    }
    let setModelResult: unknown;
    try {
      setModelResult = await setModelFn.call(surface, resolved);
    } catch (error) {
      const message = `WARNING: Could not re-apply model ${selection.provider}/${selection.modelId}: ${error instanceof Error ? error.message : String(error)}.`;
      notifyWarning?.(message);
      return { attempted: true, applied: false, skipped: false, warningMessage: message };
    }
    if (setModelResult === false) {
      const message = `WARNING: Could not re-apply model ${selection.provider}/${selection.modelId}: no API key configured for ${selection.provider}.`;
      notifyWarning?.(message);
      return { attempted: true, applied: false, skipped: false, warningMessage: message };
    }
  }
  const setThinkingLevelFn = surface.setThinkingLevel;
  if (
    typeof options.thinkingLevel === "string"
    && surface.thinkingLevel !== options.thinkingLevel
    && typeof setThinkingLevelFn === "function"
  ) {
    try {
      setThinkingLevelFn.call(surface, options.thinkingLevel);
    } catch {
      // REQ-372: thinking-level failures are advisory-only and MUST NOT abort orchestration.
    }
  }
  return { attempted: true, applied: true, skipped: false };
}

/**
 * @brief Describes one post-create test hook payload for prompt-command worktrees.
 * @details Exposes the git root, generated worktree name, sibling worktree path, and effective execution base so tests can simulate post-create verification failures deterministically. The interface is compile-time only and introduces no runtime cost.
 */
interface PromptCommandPostCreateHookContext {
  gitPath: string;
  worktreeDir: string;
  worktreeRootPath: string;
  worktreePath: string;
}

/**
 * @brief Represents one synchronous test hook invoked after prompt worktree creation.
 * @details Allows tests to mutate or remove newly created worktree artifacts before verification executes. The alias is compile-time only and introduces no runtime cost.
 */
type PromptCommandPostCreateHook = (context: PromptCommandPostCreateHookContext) => void;

/**
 * @brief Describes optional debug logging context for prompt orchestration helpers.
 * @details Carries the effective project configuration and current workflow state so prompt-runtime helpers can append selected debug entries without depending on extension UI types. The interface is compile-time only and introduces no runtime cost.
 */
interface PromptCommandDebugOptions {
  config: UseReqConfig;
  workflowState: DebugWorkflowState;
}

/**
 * @brief Describes prompt-delivery options supported by replacement-session callbacks.
 * @details Mirrors the documented pi 1.5.2 `sendUserMessage(...)` delivery modes needed when prompt orchestration targets a replacement session after a slash-command-owned session switch; pi 1.5.2 sessions count as busy while a run starts and reject `sendUserMessage(...)` without `deliverAs` while streaming. The interface is compile-time only and introduces no runtime cost.
 */
interface PromptCommandSessionMessageOptions {
  deliverAs?: "steer" | "followUp";
}

/**
 * @brief Describes the replacement-session callback options accepted by session switching.
 * @details Mirrors the documented pi runtime `withSession(...)` hook so prompt-command orchestration can continue work against the replacement session after the old command context becomes stale. The interface is compile-time only and introduces no runtime cost.
 */
interface PromptCommandSessionSwitchOptions {
  withSession?: (ctx: PromptCommandActiveContext) => Promise<void>;
}

/**
 * @brief Describes the minimal session-bound surface available after session replacement.
 * @details Extends the shared prompt-command context with a string-only `sendUserMessage(...)` probe so prompt dispatch can target the replacement session without reusing stale pre-switch runtime objects. The string content parameter mirrors the prompt-delivery contract consumed by `deliverPromptCommand(...)` while remaining structurally compatible with the pi 1.5.2 replacement-session delivery signatures. The interface is compile-time only and introduces no runtime cost.
 */
interface PromptCommandActiveContext extends PromptCommandSessionContext {
  sendUserMessage?: (
    content: string,
    options?: PromptCommandSessionMessageOptions,
  ) => Promise<void> | void;
}

/**
 * @brief Describes one serializable session entry copied into a materialized execution-session file.
 * @details Captures the stable tree-entry fields needed to write a JSONL session snapshot for cross-cwd session replacement when the origin session file has not been flushed yet. Mirrors the SDK `SessionEntryBase` shape without an index signature so the SDK `SessionEntry` union remains structurally assignable for passthrough serialization. The interface is compile-time only and introduces no runtime cost.
 */
interface PromptCommandSessionEntry {
  type: string;
  id: string;
  parentId: string | null;
  timestamp: string;
}

/**
 * @brief Describes the minimal command-context session surface used by prompt orchestration.
 * @details Narrows extension command contexts to the `switchSession(...)` hook, the mutable `cwd` mirror, and the session metadata probes required for cwd verification and session snapshot materialization. The interface is compile-time only and introduces no runtime cost.
 */
interface PromptCommandSessionContext {
  cwd?: string;
  switchSession?: (
    sessionPath: string,
    options?: PromptCommandSessionSwitchOptions,
  ) => Promise<{ cancelled?: boolean } | void> | { cancelled?: boolean } | void;
  sessionManager?: {
    getBranch?: () => PromptCommandSessionEntry[];
    getCwd?: () => string;
    getSessionDir?: () => string | undefined;
    getSessionFile?: () => string | undefined;
  };
}

/**
 * @brief Describes one error object enriched with a replacement-session context.
 * @details Allows prompt orchestration helpers to preserve the last valid session-bound context across replacement boundaries so callers can continue notifications and status updates after switch-triggered failures. The interface is compile-time only and introduces no runtime cost.
 */
interface PromptCommandContextError extends Error {
  promptContext?: PromptCommandSessionContext;
}

/**
 * @brief Stores the optional prompt-command post-create test hook.
 * @details The hook is undefined in production and is invoked only by tests that need deterministic post-create verification failures. Access complexity is O(1).
 */
let promptCommandPostCreateHook: PromptCommandPostCreateHook | undefined;

/**
 * @brief Tests whether the current session file remains reusable for prompt-command bootstrap.
 * @details Accepts only persisted session files whose header cwd is readable, still exists on disk, and remains inside the active project base. This rejects stale execution-session files that still point at deleted or sibling worktrees from earlier prompt runs. Runtime is O(p) plus one session-header read. No external state is mutated.
 * @param[in] sessionFile {string | undefined} Candidate current session file.
 * @param[in] projectBase {string} Active project base path.
 * @return {sessionFile is string} `true` when the session file remains reusable for prompt bootstrap.
 */
function isUsablePromptSessionFile(
  sessionFile: string | undefined,
  projectBase: string,
): sessionFile is string {
  if (typeof sessionFile !== "string" || sessionFile === "") {
    return false;
  }
  const normalizedSessionFile = path.resolve(sessionFile);
  if (!fs.existsSync(normalizedSessionFile) || !fs.statSync(normalizedSessionFile).isFile()) {
    return false;
  }
  const persistedSessionCwd = readPromptSessionFileCwd(normalizedSessionFile);
  if (typeof persistedSessionCwd !== "string") {
    return false;
  }
  const normalizedSessionCwd = path.resolve(persistedSessionCwd);
  return fs.existsSync(normalizedSessionCwd)
    && isSameOrAncestorPath(path.resolve(projectBase), normalizedSessionCwd);
}

/**
 * @brief Resolves the session file path used as the origin for prompt-command session switching.
 * @details Reuses the current session file only when its persisted header cwd is still readable, exists on disk, and remains inside the active project base. Otherwise allocates a fresh session file path rooted at the supplied cwd so later worktree switching and restoration never inherit stale deleted-worktree session metadata. Runtime is dominated by one optional session-header read plus optional session-file allocation. Side effects include session-file path allocation when the active session metadata is stale or ephemeral.
 * @param[in] sessionFile {string | undefined} Current active session file when available.
 * @param[in] cwd {string} Working directory that should own the resolved session file.
 * @return {string} Session file path reserved for prompt orchestration.
 * @throws {ReqError} Throws when a session file path cannot be resolved.
 */
function resolvePromptSessionFile(sessionFile: string | undefined, cwd: string): string {
  if (isUsablePromptSessionFile(sessionFile, cwd)) {
    return path.resolve(sessionFile);
  }
  const sessionManager = SessionManager.create(cwd);
  const createdSessionFile = sessionManager.getSessionFile();
  if (typeof createdSessionFile !== "string" || createdSessionFile === "") {
    throw new ReqError(`ERROR: Unable to prepare persisted session for ${cwd}.`, 1);
  }
  return path.resolve(createdSessionFile);
}

/**
 * @brief Writes one execution-session snapshot file with the target worktree cwd.
 * @details Persists a version-3 JSONL session header whose `cwd` equals the supplied target worktree path, then appends the supplied current-session branch entries unchanged so pi can reopen the replacement session in the correct cwd even when the origin session file has not been flushed yet. Runtime is O(n) in branch-entry count plus serialized byte size. Side effects include directory creation and file overwrite.
 * @param[in] sessionFile {string} Target execution-session file path.
 * @param[in] sessionId {string} Generated execution-session identifier.
 * @param[in] targetCwd {string} Worktree path stored in the session header.
 * @param[in] parentSessionFile {string | undefined} Optional origin session path recorded as `parentSession`.
 * @param[in] branchEntries {PromptCommandSessionEntry[]} Current session branch entries copied into the new session file.
 * @return {void} No return value.
 * @throws {ReqError} Throws when the execution-session snapshot cannot be written.
 * @note pi CLI 1.8.0 creates session directories lazily on first flush, so this writer owns parent-directory creation and MUST NOT rely on `SessionManager.create(...)` eager directory creation (REQ-940).
 * @satisfies REQ-271, REQ-940
 */
function writePromptExecutionSessionSnapshot(
  sessionFile: string,
  sessionId: string,
  targetCwd: string,
  parentSessionFile: string | undefined,
  branchEntries: PromptCommandSessionEntry[],
): void {
  const sessionHeader = {
    type: "session",
    version: 3,
    id: sessionId,
    timestamp: new Date().toISOString(),
    cwd: targetCwd,
    parentSession: parentSessionFile,
  };
  const serializedLines = [
    JSON.stringify(sessionHeader),
    ...branchEntries.map((entry) => JSON.stringify(entry)),
  ];
  try {
    fs.mkdirSync(path.dirname(sessionFile), { recursive: true });
    fs.writeFileSync(sessionFile, `${serializedLines.join("\n")}\n`, "utf8");
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new ReqError(`ERROR: Unable to materialize execution session for ${targetCwd}: ${errorMessage}.`, 1);
  }
}

/**
 * @brief Creates the persisted session file used for worktree-backed prompt execution.
 * @details Forks the resolved origin session into the target cwd when the origin session file is already persisted. Otherwise allocates a new execution-session path, materializes a JSONL header whose `cwd` equals the target worktree path, and copies the current in-memory session branch so pi can switch into the worktree session with the correct runtime cwd. Runtime is dominated by session-file copy or snapshot-write cost. Side effects include session-file creation under the target cwd session directory.
 * @param[in] sourceSessionFile {string} Origin session file path.
 * @param[in] targetCwd {string} Target working directory stored in the execution-session header.
 * @param[in] sessionDir {string | undefined} Active session directory reused for the forked execution session when available.
 * @param[in] sourceSessionBranch {PromptCommandSessionEntry[] | undefined} Current in-memory session branch copied when the origin session file has not been flushed yet.
 * @return {string} Persisted execution-session file path.
 * @throws {ReqError} Throws when the execution-session file cannot be created.
 * @satisfies REQ-271
 */
function createPromptExecutionSessionFile(
  sourceSessionFile: string,
  targetCwd: string,
  sessionDir: string | undefined,
  sourceSessionBranch?: PromptCommandSessionEntry[],
): string {
  const sessionManager = fs.existsSync(sourceSessionFile)
    ? SessionManager.forkFrom(sourceSessionFile, targetCwd, sessionDir)
    : SessionManager.create(targetCwd, sessionDir);
  const executionSessionFile = sessionManager.getSessionFile();
  if (typeof executionSessionFile !== "string" || executionSessionFile === "") {
    throw new ReqError(`ERROR: Unable to prepare execution session for ${targetCwd}.`, 1);
  }
  if (!fs.existsSync(executionSessionFile)) {
    writePromptExecutionSessionSnapshot(
      executionSessionFile,
      sessionManager.getSessionId(),
      targetCwd,
      sourceSessionFile,
      sourceSessionBranch ?? [],
    );
  }
  return path.resolve(executionSessionFile);
}

/**
 * @brief Reads the current active session cwd from a prompt-command context.
 * @details Returns the session-manager cwd only when the supplied context exposes the documented `getCwd()` probe and the probe remains valid after any prior session replacement. Stale or missing probes degrade to `undefined` so verification paths never reuse invalidated pre-switch session objects. Runtime is O(1). No external state is mutated.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Candidate prompt-command context.
 * @return {string | undefined} Active session cwd when available.
 */
function getPromptSessionCwd(ctx?: PromptCommandSessionContext): string | undefined {
  try {
    return typeof ctx?.sessionManager?.getCwd === "function"
      ? ctx.sessionManager.getCwd()
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * @brief Reads the current active session file from a prompt-command context.
 * @details Returns the session-manager file path only when the supplied context exposes the documented `getSessionFile()` probe and the probe remains valid after any prior session replacement. Stale or missing probes degrade to `undefined` so verification paths never reuse invalidated pre-switch session objects. Runtime is O(1). No external state is mutated.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Candidate prompt-command context.
 * @return {string | undefined} Active session file when available.
 */
function getPromptSessionFile(ctx?: PromptCommandSessionContext): string | undefined {
  try {
    return typeof ctx?.sessionManager?.getSessionFile === "function"
      ? ctx.sessionManager.getSessionFile()
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * @brief Reads the current context cwd from a prompt-command context.
 * @details Returns the context `cwd` only when the supplied getter remains valid after any prior session replacement. Stale getters degrade to `undefined` so verification paths never depend on invalidated pre-switch command objects. Runtime is O(1). No external state is mutated.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Candidate prompt-command context.
 * @return {string | undefined} Context cwd when available.
 */
function getPromptContextCwd(ctx?: PromptCommandSessionContext): string | undefined {
  try {
    return ctx?.cwd;
  } catch {
    return undefined;
  }
}

/**
 * @brief Resolves the best available command-capable context for prompt session switching.
 * @details Prefers the caller-supplied context when it still exposes `switchSession(...)`, otherwise falls back to the persisted replacement-session context associated with the execution-session file so lifecycle handlers can complete closure when pi emits non-command event contexts. Runtime is O(1). No external state is mutated.
 * @param[in] plan {PromptCommandExecutionPlan} Prompt execution plan whose execution-session file keys the persisted context.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Caller-supplied prompt-command context.
 * @return {{ context: PromptCommandSessionContext | undefined; source: "provided" | "persisted" | "missing" }} Preferred switch context plus its provenance.
 * @satisfies REQ-272, REQ-276
 */
function resolvePromptCommandSwitchContext(
  plan: PromptCommandExecutionPlan,
  ctx?: PromptCommandSessionContext,
): {
  context: PromptCommandSessionContext | undefined;
  source: "provided" | "persisted" | "missing";
} {
  if (typeof ctx?.switchSession === "function") {
    return { context: ctx, source: "provided" };
  }
  const persistedContext = readPersistedPromptCommandSessionContext(plan.executionSessionFile) as PromptCommandSessionContext | undefined;
  if (persistedContext !== undefined) {
    return { context: persistedContext, source: "persisted" };
  }
  return { context: ctx, source: "missing" };
}

/**
 * @brief Aligns the host process cwd to one expected prompt-orchestration path.
 * @details Applies `process.chdir(...)` only when the host process is still anchored to a different directory than the active prompt session, then re-reads `process.cwd()` and throws a deterministic error when the mutation fails or does not take effect. Runtime is O(p) in path length plus one optional cwd mutation. Side effect: mutates the host process cwd.
 * @param[in] expectedPath {string} Path that `process.cwd()` must match.
 * @param[in] stageLabel {string} Human-readable verification stage label.
 * @return {void} No return value.
 * @throws {ReqError} Throws when `process.chdir(...)` fails or leaves `process.cwd()` misaligned.
 * @satisfies REQ-257, REQ-272
 */
function syncPromptCommandProcessCwd(expectedPath: string, stageLabel: string): void {
  const normalizedExpectedPath = path.resolve(expectedPath);
  const observedProcessCwd = path.resolve(process.cwd());
  if (observedProcessCwd !== normalizedExpectedPath) {
    try {
      process.chdir(normalizedExpectedPath);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new ReqError(
        `ERROR: ${stageLabel} unable to change process.cwd() to ${normalizedExpectedPath}: ${errorMessage}.`,
        1,
      );
    }
  }
  if (path.resolve(process.cwd()) !== normalizedExpectedPath) {
    throw new ReqError(
      `ERROR: ${stageLabel} expected ${normalizedExpectedPath} but observed process.cwd()=${path.resolve(process.cwd())}.`,
      1,
    );
  }
}

/**
 * @brief Parses the persisted header record of one session file.
 * @details Reads the first non-empty JSONL line and returns it as one plain JSON object so session-cwd, parent-session, and future header consumers share one deterministic header parser. Runtime is O(n) in header size. No external state is mutated.
 * @param[in] sessionFile {string} Absolute session-file path.
 * @return {Record<string, unknown> | undefined} Parsed header object, or `undefined` when unreadable or malformed.
 */
function readPromptSessionFileHeader(sessionFile: string): Record<string, unknown> | undefined {
  let raw: string;
  try {
    raw = fs.readFileSync(sessionFile, "utf8");
  } catch {
    return undefined;
  }
  const newlineIndex = raw.indexOf("\n");
  const firstLine = newlineIndex >= 0 ? raw.slice(0, newlineIndex) : raw;
  const trimmed = firstLine.trim();
  if (trimmed === "") {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed === "object" && parsed !== null) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * @brief Reads the persisted working directory recorded in one prompt-command session file header.
 * @details Returns the `cwd` field of the shared header parser as a string so session-target verification can rely on live on-disk session state instead of stale handler-scoped `ctx` references. Runtime is O(n) in header size. No external state is mutated.
 * @param[in] sessionFile {string} Absolute session-file path.
 * @return {string | undefined} Persisted session cwd when readable; otherwise undefined.
 */
function readPromptSessionFileCwd(sessionFile: string): string | undefined {
  const headerCwd = readPromptSessionFileHeader(sessionFile)?.cwd;
  return typeof headerCwd === "string" ? headerCwd : undefined;
}

/**
 * @brief Reads the persisted `parentSession` link from one session file header.
 * @details Parses the first non-empty JSONL header line and returns the `parentSession` field when present as a non-empty string so reused-worktree preparation can recover the original base-path session from the retained execution session without live runtime state. Runtime is O(n) in header size. No external state is mutated.
 * @param[in] sessionFile {string} Absolute session-file path.
 * @return {string | undefined} Persisted parent-session path when readable; otherwise undefined.
 * @satisfies REQ-829
 */
function readPromptSessionParentSessionFile(sessionFile: string): string | undefined {
  const parentSession = readPromptSessionFileHeader(sessionFile)?.parentSession;
  return typeof parentSession === "string" && parentSession !== "" ? parentSession : undefined;
}

/**
 * @brief Reads one persisted session file as ordered parsed JSONL records.
 * @details Loads the raw session file, preserves every non-empty serialized line verbatim, parses each line as one JSON object, and rejects unreadable or structurally invalid files so prompt-closure helpers can replay exact execution-session transcript records into the restored base session without reserialization drift. Runtime is O(n) in session-file size. No external state is mutated.
 * @param[in] sessionFile {string} Absolute session-file path.
 * @return {Array<{ rawLine: string; parsed: Record<string, unknown> }>} Parsed non-empty JSONL lines in file order.
 * @throws {ReqError} Throws when the file cannot be read, when it contains no JSONL records, when any record is not a JSON object, or when the header record is missing.
 */
function readPromptSessionJsonLines(
  sessionFile: string,
): Array<{ rawLine: string; parsed: Record<string, unknown> }> {
  const normalizedSessionFile = path.resolve(sessionFile);
  let raw: string;
  try {
    raw = fs.readFileSync(normalizedSessionFile, "utf8");
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new ReqError(
      `ERROR: Unable to read session file ${normalizedSessionFile}: ${errorMessage}.`,
      1,
    );
  }
  const parsedLines: Array<{ rawLine: string; parsed: Record<string, unknown> }> = [];
  for (const [index, rawLine] of raw.split(/\r?\n/u).entries()) {
    if (rawLine.trim() === "") {
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawLine);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new ReqError(
        `ERROR: Unable to parse session file ${normalizedSessionFile} line ${index + 1}: ${errorMessage}.`,
        1,
      );
    }
    if (typeof parsed !== "object" || parsed === null) {
      throw new ReqError(
        `ERROR: Session file ${normalizedSessionFile} line ${index + 1} is not a JSON object.`,
        1,
      );
    }
    parsedLines.push({ rawLine, parsed: parsed as Record<string, unknown> });
  }
  if (parsedLines.length === 0) {
    throw new ReqError(`ERROR: Session file ${normalizedSessionFile} is empty.`, 1);
  }
  if (parsedLines[0]?.parsed.type !== "session") {
    throw new ReqError(
      `ERROR: Session file ${normalizedSessionFile} is missing a valid session header.`,
      1,
    );
  }
  return parsedLines;
}

/**
 * @brief Copies successful execution-session transcript records into the restored base session file.
 * @details Reads the execution session JSONL file, preserves the original base-session header when it already exists, materializes a restored base-session header when the reserved original session file is still pending persistence, appends any execution-session records missing from the original session in original execution order, and re-reads the restored file to verify both `base-path` cwd and copied entry identifiers. Runtime is O(n) in combined session-file size. Side effects include session-file creation or append operations for the restored base session.
 * @param[in] plan {PromptCommandExecutionPlan} Prompt execution plan whose original and execution session files must be synchronized.
 * @return {void} No return value.
 * @throws {ReqError} Throws when either session file is unreadable or when appended execution records are not persisted to the original session file.
 * @note pi CLI 1.8.0 creates session directories lazily on first flush, so the materialized base-session header write owns parent-directory creation and MUST NOT rely on `SessionManager.create(...)` eager directory creation (REQ-940).
 * @satisfies REQ-208, REQ-940
 */
export function preservePromptCommandExecutionTranscript(plan: PromptCommandExecutionPlan): void {
  const normalizedOriginalSessionFile = path.resolve(plan.originalSessionFile);
  const normalizedExecutionSessionFile = path.resolve(plan.executionSessionFile);
  if (normalizedOriginalSessionFile === normalizedExecutionSessionFile) {
    return;
  }
  const executionLines = readPromptSessionJsonLines(normalizedExecutionSessionFile);
  const executionEntryIds = executionLines
    .slice(1)
    .map((line) => line.parsed.id)
    .filter((entryId): entryId is string => typeof entryId === "string" && entryId !== "");
  if (!fs.existsSync(normalizedOriginalSessionFile)) {
    const rewrittenHeader: Record<string, unknown> = {
      ...executionLines[0]!.parsed,
      cwd: plan.basePath,
    };
    if (
      typeof rewrittenHeader.parentSession === "string"
      && path.resolve(rewrittenHeader.parentSession) === normalizedOriginalSessionFile
    ) {
      delete rewrittenHeader.parentSession;
    }
    try {
      fs.mkdirSync(path.dirname(normalizedOriginalSessionFile), { recursive: true });
      const serializedLines = [
        JSON.stringify(rewrittenHeader),
        ...executionLines.slice(1).map((line) => line.rawLine),
      ];
      fs.writeFileSync(
        normalizedOriginalSessionFile,
        `${serializedLines.join("\n")}\n`,
        "utf8",
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new ReqError(
        `ERROR: Unable to materialize restored session transcript in ${normalizedOriginalSessionFile}: ${errorMessage}.`,
        1,
      );
    }
  } else {
    const originalLines = readPromptSessionJsonLines(normalizedOriginalSessionFile);
    const existingEntryIds = new Set<string>();
    for (const line of originalLines.slice(1)) {
      const entryId = line.parsed.id;
      if (typeof entryId === "string" && entryId !== "") {
        existingEntryIds.add(entryId);
      }
    }
    const missingExecutionLines = executionLines.slice(1).filter((line) => {
      const entryId = line.parsed.id;
      return typeof entryId === "string"
        && entryId !== ""
        && !existingEntryIds.has(entryId);
    });
    if (missingExecutionLines.length > 0) {
      const originalRaw = fs.readFileSync(normalizedOriginalSessionFile, "utf8");
      const leadingSeparator = originalRaw === "" || originalRaw.endsWith("\n") ? "" : "\n";
      try {
        fs.appendFileSync(
          normalizedOriginalSessionFile,
          `${leadingSeparator}${missingExecutionLines.map((line) => line.rawLine).join("\n")}\n`,
          "utf8",
        );
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new ReqError(
          `ERROR: Unable to preserve execution transcript in ${normalizedOriginalSessionFile}: ${errorMessage}.`,
          1,
        );
      }
    }
  }
  const synchronizedSessionCwd = readPromptSessionFileCwd(normalizedOriginalSessionFile);
  if (
    typeof synchronizedSessionCwd !== "string"
    || path.resolve(synchronizedSessionCwd) !== path.resolve(plan.basePath)
  ) {
    throw new ReqError(
      `ERROR: Restored session transcript expected cwd ${path.resolve(plan.basePath)} but observed ${synchronizedSessionCwd ?? "missing"}.`,
      1,
    );
  }
  const synchronizedEntryIds = new Set<string>();
  for (const line of readPromptSessionJsonLines(normalizedOriginalSessionFile).slice(1)) {
    const entryId = line.parsed.id;
    if (typeof entryId === "string" && entryId !== "") {
      synchronizedEntryIds.add(entryId);
    }
  }
  const missingSynchronizedIds = executionEntryIds.filter((entryId) => !synchronizedEntryIds.has(entryId));
  if (missingSynchronizedIds.length > 0) {
    throw new ReqError(
      `ERROR: Unable to verify execution transcript preservation for ${normalizedOriginalSessionFile}: missing entries ${missingSynchronizedIds.join(", ")}.`,
      1,
    );
  }
}

/**
 * @brief Verifies that the active session file and cwd surfaces match one expected prompt-orchestration target.
 * @details Re-reads the persisted session-file header when present plus the host `process.cwd()` and throws on the first mismatch so prompt commands abort before prompt dispatch or prompt-end handling whenever session switching leaves execution attached to the wrong cwd. A missing persisted session file is treated as a non-fatal lazy-persistence state because pi's `SessionManager` writes session files on first assistant flush rather than eagerly during `ctx.switchSession(sessionPath)`; when the file is absent, pi aligns its internal session cwd to the live `process.cwd()`, so verifying `process.cwd()` alone is authoritative in that state. Reads of `ctx.cwd`, `ctx.sessionManager.getCwd()`, and `ctx.sessionManager.getSessionFile()` are advisory only because the pi `ctx.switchSession(sessionPath)` SDK contract does not mutate the handler-scoped `ctx` object, so those probes stay bound to the pre-switch session and a divergent value alone never triggers abort; they only surface a mismatch when they disagree with both the persisted header cwd and the live `process.cwd()`. Runtime is O(p) in aggregate path length plus one session-file header read. No external state is mutated.
 * @param[in] expectedSessionFile {string} Session file that must remain active.
 * @param[in] expectedPath {string} Path that every live cwd surface must match.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Candidate prompt-command context retained for advisory reads.
 * @param[in] stageLabel {string} Human-readable verification stage label.
 * @return {void} No return value.
 * @throws {ReqError} Throws when the persisted session-file header cwd diverges from the expected target or when `process.cwd()` diverges from the expected target.
 * @satisfies REQ-257, REQ-272
 */
function verifyPromptCommandSessionTarget(
  expectedSessionFile: string,
  expectedPath: string,
  ctx: PromptCommandSessionContext | undefined,
  stageLabel: string,
): void {
  const normalizedExpectedSessionFile = path.resolve(expectedSessionFile);
  const normalizedExpectedPath = path.resolve(expectedPath);
  const observedProcessCwd = process.cwd();
  const mismatchLines: string[] = [];
  const sessionFileExists = fs.existsSync(normalizedExpectedSessionFile);
  if (sessionFileExists) {
    const persistedHeaderCwd = readPromptSessionFileCwd(normalizedExpectedSessionFile);
    if (typeof persistedHeaderCwd !== "string") {
      mismatchLines.push(`active session file=header-unreadable(${normalizedExpectedSessionFile})`);
    } else if (path.resolve(persistedHeaderCwd) !== normalizedExpectedPath) {
      mismatchLines.push(`active-session cwd=${path.resolve(persistedHeaderCwd)}`);
    }
  }
  if (path.resolve(observedProcessCwd) !== normalizedExpectedPath) {
    mismatchLines.push(`process.cwd()=${path.resolve(observedProcessCwd)}`);
  }
  if (mismatchLines.length === 0) {
    return;
  }
  const advisorySessionFile = getPromptSessionFile(ctx);
  const advisorySessionCwd = getPromptSessionCwd(ctx);
  const advisoryContextCwd = getPromptContextCwd(ctx);
  if (typeof advisorySessionFile === "string" && path.resolve(advisorySessionFile) !== normalizedExpectedSessionFile) {
    mismatchLines.push(`ctx.sessionManager.getSessionFile()=${path.resolve(advisorySessionFile)}`);
  }
  if (typeof advisorySessionCwd === "string" && path.resolve(advisorySessionCwd) !== normalizedExpectedPath) {
    mismatchLines.push(`ctx.sessionManager.getCwd()=${path.resolve(advisorySessionCwd)}`);
  }
  if (typeof advisoryContextCwd === "string" && path.resolve(advisoryContextCwd) !== normalizedExpectedPath) {
    mismatchLines.push(`ctx.cwd=${path.resolve(advisoryContextCwd)}`);
  }
  if (!sessionFileExists) {
    mismatchLines.push(`active session file=pending-persistence(${normalizedExpectedSessionFile})`);
  }
  throw new ReqError(
    `ERROR: ${stageLabel} expected session ${normalizedExpectedSessionFile} at ${normalizedExpectedPath} but observed ${mismatchLines.join(", ")}.`,
    1,
  );
}

/**
 * @brief Verifies persisted prompt execution artifacts before successful closure merge.
 * @details Re-reads the persisted execution-session header, verifies both the worktree root and effective execution project path still exist, confirms the sibling worktree root remains registered, confirms the linked branch is still present, and inspects `git status --porcelain` across the entire `worktreeRootPath` (so dirty files outside nested project subdirectories are never missed) before prompt-end closure attempts to restore `base-path` and merge from the original repository. Unlike prompt-start activation checks, this helper intentionally does not require the live process cwd or current session-bound context to remain on `worktree-path`, because pi CLI may already have started end-of-session session replacement or other post-run housekeeping before the extension finishes closure handling. Runtime is dominated by one session-file read, three git subprocess checks, and bounded filesystem probes. No external state is mutated.
 * @param[in] plan {PromptCommandExecutionPlan} Prompt execution plan.
 * @param[in] config {UseReqConfig | undefined} Optional effective project configuration used to ignore extension-owned debug logs.
 * @return {void} No return value.
 * @throws {ReqError} Throws when persisted execution-session metadata or worktree artifacts no longer match the expected worktree target or when residual uncommitted changes remain.
 * @satisfies REQ-208, REQ-219, REQ-258, REQ-282, REQ-959
 */
function verifyPromptCommandClosureArtifacts(
  plan: PromptCommandExecutionPlan,
  config?: UseReqConfig,
): void {
  if (!plan.worktreePath || !plan.worktreeDir || !plan.worktreeRootPath) {
    return;
  }
  const normalizedExecutionSessionFile = path.resolve(plan.executionSessionFile);
  const normalizedWorktreeRootPath = path.resolve(plan.worktreeRootPath);
  const normalizedWorktreePath = path.resolve(plan.worktreePath);
  const mismatchLines: string[] = [];
  if (!fs.existsSync(normalizedExecutionSessionFile)) {
    mismatchLines.push(`execution session file=missing(${normalizedExecutionSessionFile})`);
  } else {
    const persistedHeaderCwd = readPromptSessionFileCwd(normalizedExecutionSessionFile);
    if (typeof persistedHeaderCwd !== "string") {
      mismatchLines.push(`execution session file=header-unreadable(${normalizedExecutionSessionFile})`);
    } else if (path.resolve(persistedHeaderCwd) !== normalizedWorktreePath) {
      mismatchLines.push(`execution-session cwd=${path.resolve(persistedHeaderCwd)}`);
    }
  }
  if (!fs.existsSync(normalizedWorktreeRootPath)) {
    mismatchLines.push(`worktree-root-path=missing(${normalizedWorktreeRootPath})`);
  }
  if (!fs.existsSync(normalizedWorktreePath)) {
    mismatchLines.push(`worktree-path=missing(${normalizedWorktreePath})`);
  }
  if (!promptWorktreeRegistered(plan.gitPath, normalizedWorktreeRootPath)) {
    mismatchLines.push(`worktree=unregistered(${normalizedWorktreeRootPath})`);
  }
  if (!promptWorktreeBranchExists(plan.gitPath, plan.branchName)) {
    mismatchLines.push(`branch=missing(${plan.branchName})`);
  }
  if (mismatchLines.length === 0) {
    const worktreeStatus = runCapture(["git", "status", "--porcelain"], normalizedWorktreeRootPath);
    if (worktreeStatus.error || worktreeStatus.status !== 0) {
      throw new ReqError(
        `ERROR: Unable to inspect worktree cleanliness at ${normalizedWorktreeRootPath} before merge.`,
        1,
      );
    }
    const ignoredPrefixes = new Set<string>();
    if (config) {
      const configuredLogPath = path.isAbsolute(config.DEBUG_PROMPTS_LOG_PATH)
        ? path.normalize(config.DEBUG_PROMPTS_LOG_PATH)
        : path.resolve(plan.basePath, config.DEBUG_PROMPTS_LOG_PATH);
      const relativeLogPath = path.relative(normalizedWorktreeRootPath, configuredLogPath);
      if (relativeLogPath !== "" && !relativeLogPath.startsWith("..") && !path.isAbsolute(relativeLogPath)) {
        ignoredPrefixes.add(relativeLogPath.split(path.sep).join("/"));
      }
    }
    const dirtyLines = worktreeStatus.stdout
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter((line) => line !== "")
      .filter((line) => {
        const statusPath = (line.slice(3).split(" -> ").at(-1)?.split(path.sep).join("/") ?? "").replace(/\/+$/u, "");
        return ![...ignoredPrefixes].some(
          (prefix) => statusPath === prefix || statusPath.startsWith(`${prefix}/`),
        );
      });
    if (dirtyLines.length > 0) {
      throw new ReqError(
        `ERROR: Execution worktree ${plan.worktreeDir} contains uncommitted changes; retaining worktree to prevent data loss.`,
        1,
      );
    }
    return;
  }
  throw new ReqError(
    `ERROR: Prompt execution finalization expected session ${normalizedExecutionSessionFile} at ${normalizedWorktreePath} but observed ${mismatchLines.join(", ")}.`,
    1,
  );
}

/**
 * @brief Switches the active prompt session to one persisted session file when required.
 * @details Calls `ctx.switchSession(sessionPath, { withSession })` so current pi runtimes can expose a fresh replacement-session context for every post-switch session-bound operation. When a runtime ignores the callback, the helper falls back to the caller-supplied context and downstream verification continues to rely on the persisted session-file header plus `process.cwd()`. If pi surfaces only the documented stale-extension-context error while invalidating the old execution-session closure, the helper treats that side effect as non-fatal and lets downstream verification confirm whether the target session actually became active. Runtime is dominated by the session switch. Side effects include active-session replacement and cwd mutation by the host runtime.
 * @param[in] sessionFile {string} Target persisted session file.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Candidate prompt-command context.
 * @return {Promise<PromptCommandSessionContext | undefined>} Replacement-session context when the runtime provides one; otherwise the caller-supplied context.
 * @throws {ReqError} Throws when the context cannot switch sessions, when the host cancels the switch, or when later verification proves the target session never became active.
 * @satisfies REQ-068, REQ-271, REQ-272
 */
export async function switchPromptCommandSession(
  sessionFile: string,
  ctx?: PromptCommandSessionContext,
): Promise<PromptCommandSessionContext | undefined> {
  const normalizedSessionFile = path.resolve(sessionFile);
  const currentSessionFile = getPromptSessionFile(ctx);
  if (typeof currentSessionFile === "string" && path.resolve(currentSessionFile) === normalizedSessionFile) {
    return ctx;
  }
  if (typeof ctx?.switchSession !== "function") {
    throw new ReqError(`ERROR: Prompt orchestration requires ctx.switchSession() for ${sessionFile}.`, 1);
  }
  let replacementContext: PromptCommandActiveContext | undefined;
  let switchResult: { cancelled?: boolean } | void = undefined;
  try {
    switchResult = await ctx.switchSession(sessionFile, {
      withSession: async (activeContext) => {
        replacementContext = activeContext;
      },
    });
  } catch (error) {
    if (!isPromptCommandStaleContextError(error)) {
      throw error;
    }
  }
  if ((switchResult as { cancelled?: boolean } | undefined)?.cancelled === true) {
    throw new ReqError(`ERROR: Session switch cancelled for ${sessionFile}.`, 1);
  }
  return replacementContext ?? ctx;
}

/**
 * @brief Detects the documented stale-extension-context runtime error during prompt-command session switching.
 * @details Matches the guarded pi runtime error emitted when the old execution-session closure is invalidated during a session replacement or reload. Prompt-command session-switch helpers use this detector to distinguish a late stale-context side effect from genuine switch failures, then rely on post-switch verification to confirm whether the target session actually became active. Runtime is O(n) in message length only when an error is supplied. No external state is mutated.
 * @param[in] error {unknown} Candidate thrown value.
 * @return {boolean} `true` when the value matches the stale-extension-context runtime error.
 * @satisfies REQ-280
 */
function isPromptCommandStaleContextError(error: unknown): boolean {
  return error instanceof Error
    && /stale after session replacement or reload/i.test(error.message);
}

/**
 * @brief Attaches the last valid prompt-command context to one thrown error.
 * @details Preserves the replacement-session context discovered after `ctx.switchSession(...)` so outer callers can continue UI notifications and cleanup without reusing stale pre-switch command objects. Runtime is O(1). Side effect: mutates the error object when it is an `Error` instance.
 * @param[in] error {unknown} Thrown value.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Last valid prompt-command context.
 * @return {unknown} Original thrown value with optional attached prompt context.
 */
function attachPromptCommandErrorContext(
  error: unknown,
  ctx: PromptCommandSessionContext | undefined,
): unknown {
  if (error instanceof Error && ctx !== undefined) {
    (error as PromptCommandContextError).promptContext = ctx;
  }
  return error;
}

/**
 * @brief Reads an attached prompt-command context from one thrown error.
 * @details Returns the replacement-session context captured by prompt orchestration helpers when a switch-triggered failure occurs after the original command context became stale. Runtime is O(1). No external state is mutated.
 * @param[in] error {unknown} Thrown value.
 * @return {PromptCommandSessionContext | undefined} Attached prompt-command context when available.
 */
export function getPromptCommandErrorContext(
  error: unknown,
): PromptCommandSessionContext | undefined {
  return error instanceof Error
    ? (error as PromptCommandContextError).promptContext
    : undefined;
}

/**
 * @brief Defines the canonical doc-validation matrix for bundled prompt commands.
 * @details Maps each prompt command to the exact canonical doc files that must exist before prompt delivery. Access complexity is O(1).
 * @satisfies REQ-201, REQ-202
 */
const PROMPT_REQUIRED_DOCS: Record<PromptCommandName, readonly PromptRequiredDocSpec[]> = {
  analyze: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  change: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  check: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  cover: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  create: [],
  fix: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  flowchart: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  implement: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
  ],
  new: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  readme: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  recreate: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  refactor: [
    { fileName: "REQUIREMENTS.md", promptCommand: "/req-write" },
    { fileName: "WORKFLOW.md", promptCommand: "/req-workflow" },
    { fileName: "REFERENCES.md", promptCommand: "/req-references" },
  ],
  workflow: [],
  write: [],
};

/**
 * @brief Executes one git subprocess synchronously and captures UTF-8 output.
 * @details Delegates to `spawnSync`, preserves the supplied working directory, and returns the raw subprocess result used by prompt-command orchestration. Runtime is dominated by external process execution. Side effects include process spawning.
 * @param[in] command {string[]} Executable plus argument vector.
 * @param[in] cwd {string} Working directory for the subprocess.
 * @return {SpawnSyncReturns<string>} Captured subprocess result with UTF-8 decoded stdout and stderr.
 */
function runCapture(command: string[], cwd: string): SpawnSyncReturns<string> {
  return spawnSync(command[0]!, command.slice(1), {
    cwd,
    encoding: "utf8",
  });
}

/**
 * @brief Lists tracked `base-path` status rows that require stash-assisted merge handling.
 * @details Executes `git status --porcelain`, retains only tracked rows whose index or worktree slot reports a change, and excludes untracked or ignored rows because the required `git stash` command does not preserve them. Runtime is dominated by one git subprocess plus O(n) parsing in status-line count. Side effects include process spawning.
 * @param[in] basePath {string} Restored project base path.
 * @return {string[]} Tracked status rows requiring stash-assisted merge handling.
 * @throws {ReqError} Throws when git status cannot be read from `basePath`.
 * @satisfies REQ-291
 */
function listPromptTrackedBasePathChanges(basePath: string): string[] {
  const statusResult = runCapture(["git", "status", "--porcelain"], basePath);
  if (statusResult.error || statusResult.status !== 0) {
    throw new ReqError("ERROR: Unable to inspect base-path changes before merge.", 1);
  }
  return statusResult.stdout
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line !== "")
    .filter((line) => {
      const statusCode = line.slice(0, 2);
      if (statusCode === "??" || statusCode === "!!") {
        return false;
      }
      const indexStatus = statusCode[0] ?? " ";
      const worktreeStatus = statusCode[1] ?? " ";
      return indexStatus !== " " || worktreeStatus !== " ";
    });
}

/**
 * @brief Stores the hardcoded uniform fast-forward merge-failure error message.
 * @details Every worktree-backed orchestration surfaces this exact message as the last line of its merge-failure closure output so the user-facing diagnostic stays uniform across orchestrations; the message warns that the fast-forward merge failed and that the retained worktree changes require a manual merge. Access complexity is O(1) per exported constant access.
 * @satisfies REQ-667
 */
export const PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE =
  "ERROR: Fast-forward merge failed. The worktree was retained. Merge the worktree changes manually to recover the executed work.";

/**
 * @brief Executes the successful-closure merge sequence from restored `base-path`.
 * @details Detects tracked staged or unstaged `base-path` changes, wraps the existing fast-forward merge in `git stash` and `git stash pop` when required, preserves the direct merge path when no tracked changes exist, emits a warning-only result after successful local-change restoration, and writes one merge-finalization debug entry when enabled. `errorMessage` omits the `ERROR: ` severity prefix because the pi CLI renders error-level notifications as `Error: <message>`, so a prefixed message would print the redundant `Error: ERROR: ` marker; the uniform `PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE` last line keeps its `ERROR: ` prefix per REQ-667. Runtime is dominated by up to four git subprocesses plus O(n) status parsing. Side effects include stash-stack mutation, branch merge attempts, and optional debug-log writes.
 * @param[in] plan {PromptCommandExecutionPlan} Prompt execution plan whose branch should be merged.
 * @param[in] debugOptions {PromptCommandDebugOptions | undefined} Optional prompt debug logging context.
 * @return {{ mergeAttempted: boolean; mergeSucceeded: boolean; errorMessage?: string; warningMessage?: string }} Merge-attempt facts plus optional warning text.
 * @satisfies REQ-208, REQ-245, REQ-291, REQ-292
 */
function resolveCurrentGitBranchName(cwd: string): string | undefined {
  const sym = runCapture(["git", "symbolic-ref", "--short", "HEAD"], cwd);
  if (!sym.error && sym.status === 0) {
    const name = sym.stdout.trim();
    return name.length > 0 ? name : undefined;
  }
  const head = runCapture(["git", "rev-parse", "--verify", "HEAD"], cwd);
  return !head.error && head.status === 0 ? "HEAD" : undefined;
}

function resolveCurrentGitHeadOid(cwd: string): string | undefined {
  const head = runCapture(["git", "rev-parse", "--verify", "HEAD"], cwd);
  if (head.error || head.status !== 0) {
    return undefined;
  }
  const oid = head.stdout.trim();
  return oid.length > 0 ? oid : undefined;
}

function dropSpecificStashByOid(cwd: string, stashOid: string): boolean {
  const listResult = runCapture(["git", "stash", "list", "--format=%gd:%H"], cwd);
  if (listResult.error || listResult.status !== 0) {
    return false;
  }
  for (const line of listResult.stdout.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const sepIndex = trimmed.indexOf(":");
    if (sepIndex <= 0) continue;
    const ref = trimmed.slice(0, sepIndex);
    const oid = trimmed.slice(sepIndex + 1);
    if (oid === stashOid) {
      const dropResult = runCapture(["git", "stash", "drop", ref], cwd);
      return !dropResult.error && dropResult.status === 0;
    }
  }
  return false;
}

function restoreTrackedStashByOid(
  cwd: string,
  stashOid: string,
): { ok: boolean; detail?: string } {
  const applyResult = runCapture(["git", "stash", "apply", "--index", stashOid], cwd);
  if (applyResult.error || applyResult.status !== 0) {
    const detail = applyResult.stderr.trim() || applyResult.stdout.trim() || "conflict restoring stashed changes";
    return { ok: false, detail };
  }
  dropSpecificStashByOid(cwd, stashOid);
  return { ok: true };
}

/**
 * @brief Verifies read-only workflows (`analyze`, `check`) made zero repository modifications or commits.
 * @param[in] plan {PromptCommandExecutionPlan} Active execution plan.
 * @param[in] config {UseReqConfig | undefined} Optional config for ignored debug paths.
 * @return {string | undefined} Violation diagnostic when unexpected writes/commits occurred; `undefined` when clean.
 * @satisfies REQ-209, REQ-959
 */
export function verifyReadOnlyWorkflowIntegrity(
  plan: PromptCommandExecutionPlan,
  config?: UseReqConfig,
): string | undefined {
  if (plan.promptName !== "analyze" && plan.promptName !== "check") {
    return undefined;
  }
  const targetDir = plan.worktreeRootPath ?? plan.basePath;
  const statusResult = runCapture(["git", "status", "--porcelain"], targetDir);
  if (!statusResult.error && statusResult.status === 0) {
    const ignoredPrefixes: string[] = [];
    if (config) {
      const configuredLogPath = path.isAbsolute(config.DEBUG_PROMPTS_LOG_PATH)
        ? path.normalize(config.DEBUG_PROMPTS_LOG_PATH)
        : path.resolve(plan.basePath, config.DEBUG_PROMPTS_LOG_PATH);
      const rel = path.relative(targetDir, configuredLogPath);
      if (rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)) {
        ignoredPrefixes.push(rel.split(path.sep).join("/"));
      }
    }
    const dirtyLines = statusResult.stdout
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l !== "")
      .filter((l) => {
        const p = (l.slice(3).split(" -> ").at(-1) ?? "").replace(/\/+$/u, "");
        return !ignoredPrefixes.some((prefix) => p === prefix || p.startsWith(`${prefix}/`));
      });
    if (dirtyLines.length > 0) {
      return `ERROR: Read-only workflow /req-${plan.promptName} modified repository files (${dirtyLines.length} dirty path(s)); retaining workspace without merge.`;
    }
  }
  if (plan.baseCommit) {
    const currentHead = resolveCurrentGitHeadOid(targetDir);
    if (currentHead && currentHead !== plan.baseCommit) {
      return `ERROR: Read-only workflow /req-${plan.promptName} created unexpected git commit(s) (${plan.baseCommit.slice(0, 8)} -> ${currentHead.slice(0, 8)}); retaining workspace without merge.`;
    }
  }
  return undefined;
}

/**
 * @brief Executes host-owned staging and single commit under `host-commit@1` when active.
 * @details Respects `AUTO_GIT_COMMIT=disable` (leaves changes unstaged and index clean), skips host commit when `report.commit_message` is empty or absent so `verifyPromptCommandClosureArtifacts` enforces worktree cleanliness (`REQ-959`), handles zero-diff `ok` runs cleanly without empty commits, isolates nested subproject dirty paths (deferring atomic failure to closure verification when a worktree has out-of-project dirty paths, or scoping non-worktree staging strictly to in-project paths), and creates one verified commit using `report.commit_message` (enforcing `[useReq]` suffix) when dirty in-project changes exist.
 * @param[in] plan {PromptCommandExecutionPlan} Active execution plan.
 * @param[in] report {AgentFinalOutputReport | undefined} Validated final-output JSON report.
 * @param[in] config {UseReqConfig} Effective configuration.
 * @return {{ ok: boolean; committed: boolean; errorMessage?: string }} Commit execution outcome.
 * @satisfies REQ-213, REQ-357, REQ-959
 */
export function executeHostCommitForClosure(
  plan: PromptCommandExecutionPlan,
  report: AgentFinalOutputReport | undefined,
  config: UseReqConfig,
): { ok: boolean; committed: boolean; errorMessage?: string } {
  if (!plan.hostCommitEnabled || plan.promptName === "analyze" || plan.promptName === "check") {
    return { ok: true, committed: false };
  }
  if (config.AUTO_GIT_COMMIT === "disable") {
    return { ok: true, committed: false };
  }
  const rawMessage = report?.commit_message?.trim() ?? "";
  if (rawMessage === "") {
    return { ok: true, committed: false };
  }
  const targetDir = plan.worktreeRootPath ?? plan.gitPath ?? plan.basePath;
  const statusResult = runCapture(["git", "status", "--porcelain"], targetDir);
  if (statusResult.error || statusResult.status !== 0) {
    return { ok: false, committed: false, errorMessage: "ERROR: Unable to inspect git status before host commit." };
  }
  const configuredLogPath = path.isAbsolute(config.DEBUG_PROMPTS_LOG_PATH)
    ? path.normalize(config.DEBUG_PROMPTS_LOG_PATH)
    : path.resolve(plan.basePath, config.DEBUG_PROMPTS_LOG_PATH);
  const relLog = path.relative(targetDir, configuredLogPath);
  const ignoredLogPrefix = relLog !== "" && !relLog.startsWith("..") && !path.isAbsolute(relLog)
    ? relLog.split(path.sep).join("/")
    : undefined;

  const dirtyPaths = statusResult.stdout
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line !== "")
    .map((line) => (line.slice(3).split(" -> ").at(-1) ?? "").replace(/^"|"$/g, ""))
    .filter((filePath) => filePath !== "")
    .filter((filePath) =>
      ignoredLogPrefix === undefined
      || (filePath !== ignoredLogPrefix && !filePath.startsWith(`${ignoredLogPrefix}/`)),
    );

  if (dirtyPaths.length === 0) {
    return { ok: true, committed: false };
  }

  let pathsToStage = dirtyPaths;
  const effectiveProjectDir = plan.worktreePath ?? plan.basePath;
  const relProjectPrefix = path.relative(targetDir, effectiveProjectDir).split(path.sep).join("/");
  const isNestedProject =
    relProjectPrefix !== ""
    && !relProjectPrefix.startsWith("..")
    && !path.isAbsolute(relProjectPrefix);
  if (isNestedProject) {
    const inProjectDirtyPaths = dirtyPaths.filter(
      (filePath) => filePath === relProjectPrefix || filePath.startsWith(`${relProjectPrefix}/`),
    );
    const outOfProjectDirtyPaths = dirtyPaths.filter(
      (filePath) => filePath !== relProjectPrefix && !filePath.startsWith(`${relProjectPrefix}/`),
    );
    if (plan.worktreeRootPath !== undefined && outOfProjectDirtyPaths.length > 0) {
      return { ok: true, committed: false };
    }
    if (plan.worktreeRootPath === undefined) {
      if (inProjectDirtyPaths.length === 0) {
        return { ok: true, committed: false };
      }
      pathsToStage = inProjectDirtyPaths;
    }
  }

  const commitMessage = rawMessage.endsWith("[useReq]") ? rawMessage : `${rawMessage} [useReq]`;

  const addResult = runCapture(["git", "add", "--", ...pathsToStage], targetDir);
  if (addResult.error || addResult.status !== 0) {
    return {
      ok: false,
      committed: false,
      errorMessage: `ERROR: Host commit staging failed: ${addResult.stderr.trim() || "unknown error"}`,
    };
  }
  const diffResult = runCapture(["git", "diff", "--cached", "--quiet"], targetDir);
  if (diffResult.status === 0) {
    return { ok: true, committed: false };
  }
  const commitResult = runCapture(["git", "commit", "-m", commitMessage], targetDir);
  if (commitResult.error || commitResult.status !== 0) {
    runCapture(["git", "reset", "--quiet", "--", ...pathsToStage], targetDir);
    return {
      ok: false,
      committed: false,
      errorMessage: `ERROR: Host commit failed: ${commitResult.stderr.trim() || commitResult.stdout.trim() || "unknown error"}`,
    };
  }
  return { ok: true, committed: true };
}

function finalizePromptCommandMerge(
  plan: PromptCommandExecutionPlan,
  debugOptions?: PromptCommandDebugOptions,
): {
  mergeAttempted: boolean;
  mergeSucceeded: boolean;
  stashRestoreFailed?: boolean;
  preservedStashOid?: string;
  errorMessage?: string;
  warningMessage?: string;
} {
  const worktreeDir = plan.worktreeDir ?? plan.branchName;
  const mergeLogInput = {
    worktree_dir: worktreeDir,
    branch_name: plan.branchName,
  };
  if (plan.baseBranch) {
    const currentBaseBranch = resolveCurrentGitBranchName(plan.basePath);
    if (currentBaseBranch !== undefined && currentBaseBranch !== plan.baseBranch) {
      const errorMessage = `Base branch changed from ${plan.baseBranch} to ${currentBaseBranch} before merge for worktree ${worktreeDir}.`;
      return {
        mergeAttempted: true,
        mergeSucceeded: false,
        errorMessage,
      };
    }
  }

  let trackedStatusLines: string[];
  try {
    trackedStatusLines = listPromptTrackedBasePathChanges(plan.basePath);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    if (debugOptions) {
      logDebugPromptEvent(
        plan.basePath,
        debugOptions.config,
        debugOptions.workflowState,
        plan.promptName,
        "merge",
        mergeLogInput,
        {
          success: false,
          merge_attempted: false,
          error: errorMessage,
        },
        true,
      );
    }
    return {
      mergeAttempted: false,
      mergeSucceeded: false,
      errorMessage,
    };
  }
  const usedStash = trackedStatusLines.length > 0;
  let stashOid: string | undefined;
  let stashStatus: number | null | undefined;
  if (usedStash) {
    const createResult = runCapture(["git", "stash", "create"], plan.basePath);
    stashStatus = createResult.status;
    const createdOid = createResult.stdout.trim();
    if (createResult.error || createResult.status !== 0 || createdOid === "") {
      const errorMessage = `ERROR: Unable to create explicit stash OID for base-path changes before merge for worktree ${worktreeDir}.`;
      return {
        mergeAttempted: false,
        mergeSucceeded: false,
        errorMessage,
      };
    }
    const storeResult = runCapture(
      ["git", "stash", "store", "-m", `pi-usereq-closure-${plan.runId ?? plan.branchName}`, createdOid],
      plan.basePath,
    );
    if (storeResult.error || storeResult.status !== 0) {
      const errorMessage = `ERROR: Unable to store explicit stash OID ${createdOid} before merge for worktree ${worktreeDir}.`;
      return {
        mergeAttempted: false,
        mergeSucceeded: false,
        errorMessage,
      };
    }
    const resetResult = runCapture(["git", "reset", "--hard", "HEAD"], plan.basePath);
    if (resetResult.error || resetResult.status !== 0) {
      const errorMessage = `ERROR: Unable to clean tracked base-path changes after storing stash OID ${createdOid} for worktree ${worktreeDir}.`;
      return {
        mergeAttempted: false,
        mergeSucceeded: false,
        preservedStashOid: createdOid,
        errorMessage,
      };
    }
    stashOid = createdOid;
  }
  const mergeResult = runCapture(
    ["git", "merge", "--ff-only", plan.branchName],
    plan.basePath,
  );
  const mergeSucceeded = !mergeResult.error && mergeResult.status === 0;
  let errorMessage = mergeSucceeded
    ? undefined
    : `Fast-forward merge failed for worktree ${worktreeDir}.`;
  let stashRestoreFailed = false;
  let preservedStashOid: string | undefined;
  let warningMessage: string | undefined;
  if (usedStash && stashOid !== undefined) {
    const restore = restoreTrackedStashByOid(plan.basePath, stashOid);
    if (!restore.ok) {
      stashRestoreFailed = true;
      preservedStashOid = stashOid;
      if (mergeSucceeded) {
        // REQ-960: Merge SUCCEEDED! Do NOT claim merge failed; report merge success + preserved stash OID!
        errorMessage = `ERROR: Fast-forward merge succeeded for worktree ${worktreeDir}, but restoring stashed base-path changes failed; preserved stash OID ${stashOid} for manual recovery (git stash apply ${stashOid}): ${restore.detail}`;
      } else {
        errorMessage = `Fast-forward merge failed for worktree ${worktreeDir}, and restoring stash OID ${stashOid} also failed: ${restore.detail}`;
      }
    } else if (mergeSucceeded) {
      warningMessage = "WARNING: Restored base-path changes after merge; base-path is not clean.";
    }
  }
  if (debugOptions) {
    logDebugPromptEvent(
      plan.basePath,
      debugOptions.config,
      debugOptions.workflowState,
      plan.promptName,
      "merge",
      {
        ...mergeLogInput,
        used_stash: usedStash,
        tracked_change_count: trackedStatusLines.length,
        stash_oid: stashOid,
      },
      {
        success: mergeSucceeded && !stashRestoreFailed,
        merge_attempted: true,
        merge_succeeded: mergeSucceeded,
        stash_restore_failed: stashRestoreFailed,
        preserved_stash_oid: preservedStashOid,
        error: errorMessage,
        warning: warningMessage,
        stash_status: stashStatus,
      },
      !mergeSucceeded || stashRestoreFailed,
    );
  }
  return {
    mergeAttempted: true,
    mergeSucceeded,
    stashRestoreFailed,
    preservedStashOid,
    errorMessage,
    warningMessage,
  };
}

/**
 * @brief Stores or clears the prompt-command post-create test hook.
 * @details Enables deterministic simulation of post-create worktree verification failures without altering production control flow. Runtime is O(1). Side effect: mutates module-local test state.
 * @param[in] hook {PromptCommandPostCreateHook | undefined} Optional replacement hook.
 * @return {void} No return value.
 */
export function setPromptCommandPostCreateHookForTests(
  hook: PromptCommandPostCreateHook | undefined,
): void {
  promptCommandPostCreateHook = hook;
}

/**
 * @brief Resolves the configured docs root for one project base.
 * @details Joins the project base with the normalized `docs-dir` value while stripping trailing separators from the persisted config field. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] projectBase {string} Absolute project root.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {string} Absolute canonical docs root path.
 */
function resolvePromptDocsRoot(projectBase: string, _config?: UseReqConfig): string {
  return path.join(projectBase, DOCS_DIR);
}

/**
 * @brief Resolves the effective worktree project base relative to the git root.
 * @details Reuses the original project-base location relative to the git root so nested repository subdirectories remain aligned inside the sibling worktree. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] projectBase {string} Original absolute project base path.
 * @param[in] gitPath {string} Absolute runtime git root path.
 * @param[in] worktreeName {string} Created worktree name.
 * @return {{ worktreePath: string; worktreeBasePath: string }} Derived worktree paths.
 */
function resolveWorktreePaths(
  projectBase: string,
  gitPath: string,
  worktreeDir: string,
): {
  parentPath: string;
  baseDir: string;
  worktreeDir: string;
  worktreeRootPath: string;
  worktreePath: string;
} {
  const normalizedGitPath = path.resolve(gitPath);
  const normalizedProjectBase = path.resolve(projectBase);
  const parentPath = path.resolve(normalizedGitPath, "..");
  const baseDir = normalizeRelativeDirContract(
    path.relative(normalizedGitPath, normalizedProjectBase),
  );
  const worktreeRootPath = path.join(parentPath, worktreeDir);
  return {
    parentPath,
    baseDir,
    worktreeDir,
    worktreeRootPath,
    worktreePath: baseDir === ""
      ? worktreeRootPath
      : path.join(worktreeRootPath, baseDir),
  };
}

/**
 * @brief Rewrites a branch name into a filesystem-safe token for prompt worktrees.
 * @details Replaces characters invalid for worktree directory and branch-name generation with `-`. Runtime is O(n). No external state is mutated.
 * @param[in] branch {string} Raw branch name.
 * @return {string} Sanitized token.
 */
function sanitizePromptWorktreeBranchName(branch: string): string {
  return branch.replace(/[<>:"/\\|?*\x00-\x1f\s~^{}\[\]]/g, "-");
}

/**
 * @brief Validates a prompt-command-generated worktree or branch name.
 * @details Rejects empty names, dot-path markers, whitespace, and filesystem-invalid characters. Runtime is O(n). No external state is mutated.
 * @param[in] wtName {string} Candidate worktree name.
 * @return {boolean} `true` when the name is acceptable for worktree creation.
 */
function validatePromptWorktreeName(wtName: string): boolean {
  if (!wtName || wtName === "." || wtName === "..") {
    return false;
  }
  return !/[<>:"/\\|?*\x00-\x1f\s]/.test(wtName);
}

/**
 * @brief Escapes one literal string for safe JavaScript regular-expression reuse.
 * @details Prefixes every regular-expression metacharacter with `\\` so generated worktree-name patterns can embed persisted prefixes and repository basenames without introducing unintended matcher semantics. Runtime is O(n) in string length. No external state is mutated.
 * @param[in] text {string} Literal text fragment.
 * @return {string} Regular-expression-safe literal fragment.
 */
function escapePromptWorktreeRegExpLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

/**
 * @brief Builds the generated-worktree name matcher used by prompt-command reuse detection.
 * @details Reuses the configured worktree prefix plus the main-repository basename, accepts any sanitized branch token between those fixed segments and the final execution identifier, and constrains the timestamp suffix to the documented `YYYYMMDDHHMMSS` shape so only worktrees generated by REQ-206 naming rules match. Runtime is O(p) in combined prefix and project-name length. No external state is mutated.
 * @param[in] mainRepositoryRootPath {string} Absolute main repository worktree root path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {RegExp} Matcher for generated prompt-command worktree and branch names.
 * @satisfies REQ-825
 */
function buildPromptWorktreeNamePattern(mainRepositoryRootPath: string, config: UseReqConfig): RegExp {
  const worktreePrefix = normalizeGitWorktreePrefix(config.GIT_WORKTREE_PREFIX);
  const projectName = path.basename(mainRepositoryRootPath);
  return new RegExp(
    `^${escapePromptWorktreeRegExpLiteral(worktreePrefix)}${escapePromptWorktreeRegExpLiteral(projectName)}-.+-\\d{14}$`,
    "u",
  );
}

/**
 * @brief Describes one previously generated worktree reused by a prompt command.
 * @details Stores the reused worktree root, directory name, project base inside the worktree, sibling parent path, base-dir offset, main-repository base path, and the branch currently checked out in the reused worktree so a reused execution plan can finalize against the original repository. The interface is compile-time only and introduces no runtime cost.
 * @satisfies REQ-825, REQ-829
 */
export interface PromptCommandReusedWorktree {
  gitRoot: string;
  mainRepositoryRootPath: string;
  worktreeDir: string;
  worktreeRootPath: string;
  worktreePath: string;
  parentPath: string;
  baseDir: string;
  basePath: string;
  branchName: string;
}

/**
 * @brief Resolves the previously generated worktree anchoring the live project base.
 * @details Detects whether the supplied project base resolves inside a linked git worktree whose directory name satisfies the generated prompt-command naming rules (REQ-311) against the main repository root, then derives the reused-worktree facts: the linked worktree root and project base inside it, the main-repository root and project base path, the sibling parent directory, the base-dir offset, and the branch currently checked out in the reused worktree. Returns `undefined` for the main worktree, symlinks, out-of-parent paths, non-generated directory names, non-standard repository layouts, or a missing main-repository base so ordinary worktree creation proceeds. Runtime is dominated by two git subprocesses. Side effects include process spawning.
 * @param[in] projectBase {string} Absolute current project base path inside the candidate worktree.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PromptCommandReusedWorktree | undefined} Reused-worktree facts, or `undefined` when no previous generated worktree anchors the project base.
 * @satisfies REQ-825, REQ-827, REQ-829
 */
export function resolveReusedPromptWorktree(
  projectBase: string,
  config: UseReqConfig,
): PromptCommandReusedWorktree | undefined {
  const gitRoot = resolveRuntimeGitPath(projectBase);
  if (!gitRoot) {
    return undefined;
  }
  const worktreeRootPath = path.resolve(gitRoot);
  if (isSymbolicLinkPath(worktreeRootPath)) {
    return undefined;
  }
  const commonDirResult = runCapture(
    ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
    worktreeRootPath,
  );
  if (commonDirResult.error || commonDirResult.status !== 0) {
    return undefined;
  }
  const commonDir = commonDirResult.stdout.trim();
  if (path.basename(commonDir) !== ".git") {
    return undefined;
  }
  const mainRepositoryRootPath = path.resolve(commonDir, "..");
  if (canonicalizeWorktreePath(mainRepositoryRootPath) === canonicalizeWorktreePath(worktreeRootPath)) {
    return undefined;
  }
  const expectedParentPath = canonicalizeWorktreePath(path.resolve(mainRepositoryRootPath, ".."));
  if (canonicalizeWorktreePath(path.dirname(worktreeRootPath)) !== expectedParentPath) {
    return undefined;
  }
  const worktreeDir = path.basename(worktreeRootPath);
  const worktreeNamePattern = buildPromptWorktreeNamePattern(mainRepositoryRootPath, config);
  if (!worktreeNamePattern.test(worktreeDir)) {
    return undefined;
  }
  const normalizedProjectBase = path.resolve(projectBase);
  const baseDir = normalizeRelativeDirContract(
    path.relative(worktreeRootPath, normalizedProjectBase),
  );
  const basePath = baseDir === ""
    ? mainRepositoryRootPath
    : path.join(mainRepositoryRootPath, baseDir);
  if (!fs.existsSync(basePath)) {
    return undefined;
  }
  const currentBranchName = resolveCurrentPromptBranchName(worktreeRootPath);
  return {
    gitRoot: worktreeRootPath,
    mainRepositoryRootPath,
    worktreeDir,
    worktreeRootPath,
    worktreePath: normalizedProjectBase,
    parentPath: path.resolve(worktreeRootPath, ".."),
    baseDir,
    basePath,
    branchName: currentBranchName !== "unknown" ? currentBranchName : worktreeDir,
  };
}

/**
 * @brief Throws the canonical prompt-command git-preflight failure.
 * @details Normalizes all repository-validation failures to the contractually stable prompt-command error string consumed by tests and downstream prompt workflows. Runtime is O(1). No external state is mutated.
 * @return {never} Always throws.
 * @throws {ReqError} Always throws with exit code `1`.
 */
function throwPromptGitStatusError(): never {
  throw new ReqError("ERROR: Git status unclear!", 1);
}

/**
 * @brief Runs slash-command-owned git validation and returns the runtime git root.
 * @details Validates work-tree membership, porcelain cleanliness, and symbolic or detached `HEAD` presence for bundled prompt commands and `req-references` without invoking extension custom-tool executors. Runtime is dominated by git subprocess execution. Side effects include process spawning.
 * @param[in] projectBase {string} Absolute current project base.
 * @param[in] config {UseReqConfig | undefined} Optional effective project configuration used to ignore extension-owned debug-log artifacts.
 * @return {string} Absolute runtime git root.
 * @throws {ReqError} Throws the canonical prompt-command git-preflight error on any validation failure.
 * @satisfies REQ-200, REQ-220
 */
export function validatePromptGitState(projectBase: string, config?: UseReqConfig): string {
  const gitPath = resolveRuntimeGitPath(projectBase);
  if (!gitPath) {
    throwPromptGitStatusError();
  }
  const gitRoot = path.resolve(gitPath);
  const insideWorkTree = runCapture(["git", "rev-parse", "--is-inside-work-tree"], gitRoot);
  if (
    insideWorkTree.error
    || insideWorkTree.status !== 0
    || insideWorkTree.stdout.trim() !== "true"
  ) {
    throwPromptGitStatusError();
  }
  const porcelainStatus = runCapture(["git", "status", "--porcelain"], gitRoot);
  const ignoredStatusPathPrefixes = new Set<string>();
  if (config) {
    const configuredLogPath = path.isAbsolute(config.DEBUG_PROMPTS_LOG_PATH)
      ? path.normalize(config.DEBUG_PROMPTS_LOG_PATH)
      : path.resolve(projectBase, config.DEBUG_PROMPTS_LOG_PATH);
    const relativeLogPath = path.relative(gitRoot, configuredLogPath);
    if (relativeLogPath !== "" && !relativeLogPath.startsWith("..") && !path.isAbsolute(relativeLogPath)) {
      ignoredStatusPathPrefixes.add(relativeLogPath.split(path.sep).join("/"));
    }
  }
  const residualStatusLines = porcelainStatus.stdout
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line !== "")
    .filter((line) => {
      const statusPath = (line.slice(3).split(" -> ").at(-1)?.split(path.sep).join("/") ?? "").replace(/\/+$/u, "");
      return ![...ignoredStatusPathPrefixes].some(
        (prefix) => statusPath === prefix || statusPath.startsWith(`${prefix}/`),
      );
    });
  if (porcelainStatus.error || porcelainStatus.status !== 0 || residualStatusLines.length > 0) {
    throwPromptGitStatusError();
  }
  const symbolicHead = runCapture(["git", "symbolic-ref", "-q", "HEAD"], gitRoot);
  if (symbolicHead.error || symbolicHead.status !== 0 || symbolicHead.stdout.trim() === "") {
    const detachedHead = runCapture(["git", "rev-parse", "--verify", "HEAD"], gitRoot);
    if (detachedHead.error || detachedHead.status !== 0 || detachedHead.stdout.trim() === "") {
      throwPromptGitStatusError();
    }
  }
  return gitRoot;
}

/**
 * @brief Resolves the current local branch name used by prompt-command orchestration.
 * @details Reads `git branch --show-current`, falls back to `unknown` when git cannot provide a branch name, and preserves the raw branch token for later worktree-name generation and state tracking. Runtime is dominated by one git subprocess. Side effects include process spawning.
 * @param[in] gitRoot {string} Absolute runtime git root.
 * @return {string} Current branch name or `unknown` when unavailable.
 */
function resolveCurrentPromptBranchName(gitRoot: string): string {
  const branchResult = runCapture(["git", "branch", "--show-current"], gitRoot);
  return branchResult.error || branchResult.status !== 0
    ? "unknown"
    : (branchResult.stdout.trim() || "unknown");
}

/**
 * @brief Defines the process-scoped prompt-worktree execution-id key.
 * @details The property stores the last emitted `YYYYMMDDHHMMSS` execution token so successive prompt commands in the same host process never reuse a sibling worktree name when they start within the same wall-clock second. Access complexity is O(1).
 */
const PI_USEREQ_PROMPT_WORKTREE_EXECUTION_ID_KEY = "__piUsereqPromptWorktreeExecutionId";

/**
 * @brief Formats one prompt-worktree execution identifier.
 * @details Serializes the supplied timestamp as `YYYYMMDDHHMMSS` with zero-padded calendar and clock fields so generated worktree names remain stable, lexicographically sortable, and requirement-compatible. Runtime is O(1). No external state is mutated.
 * @param[in] timestamp {Date} Timestamp to encode.
 * @return {string} Formatted execution identifier.
 */
function formatPromptWorktreeExecutionId(timestamp: Date): string {
  return `${timestamp.getFullYear()}${String(timestamp.getMonth() + 1).padStart(2, "0")}${String(timestamp.getDate()).padStart(2, "0")}${String(timestamp.getHours()).padStart(2, "0")}${String(timestamp.getMinutes()).padStart(2, "0")}${String(timestamp.getSeconds()).padStart(2, "0")}`;
}

/**
 * @brief Resolves the next unique prompt-worktree execution identifier.
 * @details Formats the current wall-clock second as `YYYYMMDDHHMMSS`, then monotonically advances by one-second steps until the identifier is strictly greater than the last value emitted in the current host process. This preserves the documented timestamp-only name shape while preventing immediate same-process worktree-name reuse after fast back-to-back prompt starts. Runtime is O(1) in the common case and O(k) in repeated same-second collisions. Side effect: mutates process-scoped execution-id persistence.
 * @return {string} Unique execution identifier for worktree naming.
 */
function getNextPromptWorktreeExecutionId(): string {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPromptWorktreeExecutionId?: string;
  };
  let candidateTimestamp = new Date();
  let candidateId = formatPromptWorktreeExecutionId(candidateTimestamp);
  const lastExecutionId = globalState[PI_USEREQ_PROMPT_WORKTREE_EXECUTION_ID_KEY];
  while (typeof lastExecutionId === "string" && candidateId <= lastExecutionId) {
    candidateTimestamp = new Date(candidateTimestamp.getTime() + 1000);
    candidateId = formatPromptWorktreeExecutionId(candidateTimestamp);
  }
  globalState[PI_USEREQ_PROMPT_WORKTREE_EXECUTION_ID_KEY] = candidateId;
  return candidateId;
}

/**
 * @brief Describes the shared run token consumed by worktree naming and debug filename prefixes.
 * @details Stores the repository basename, the raw and sanitized current branch, the monotonic `YYYYMMDDHHMMSS` execution identifier, and the `<project>-<sanitized-branch>-<executionId>` log prefix so worktree naming and REQ-798 debug filename prefixes derive from identical components. The interface is compile-time only and introduces no runtime cost.
 * @satisfies REQ-206, REQ-798
 */
interface PromptRunIdentity {
  projectName: string;
  branchName: string;
  sanitizedBranchName: string;
  executionId: string;
  logPrefix: string;
}

/**
 * @brief Builds the shared prompt-run identity for worktree naming and debug filename prefixes.
 * @details Combines the repository basename, the sanitized current branch, and one monotonic `YYYYMMDDHHMMSS` execution identifier into the run log prefix, and establishes the process-scoped active debug run identity so every debug artifact of the run filenames itself with the exact worktree-name components. Runtime is O(1) plus one git execution. Side effects include process spawning and process-scoped debug state mutation.
 * @param[in] gitRoot {string} Absolute runtime git root.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] promptName {PromptCommandName} Bundled prompt name of the starting run.
 * @return {PromptRunIdentity} Shared run identity for worktree naming and debug prefixes.
 * @satisfies REQ-206, REQ-798, REQ-799
 */
function buildPromptRunIdentity(
  gitRoot: string,
  config: UseReqConfig,
  promptName: PromptCommandName,
): PromptRunIdentity {
  const projectName = path.basename(gitRoot);
  const branchName = resolveCurrentPromptBranchName(gitRoot);
  const sanitizedBranchName = sanitizePromptWorktreeBranchName(branchName);
  const executionId = getNextPromptWorktreeExecutionId();
  const logPrefix = `${projectName}-${sanitizedBranchName}-${executionId}`;
  setActivePromptDebugRunIdentity(promptName, logPrefix);
  return { projectName, branchName, sanitizedBranchName, executionId, logPrefix };
}

/**
 * @brief Builds the shared prompt-run identity for one run dispatched on a retained generated worktree.
 * @details Derives every REQ-206 worktree-name component from the retained worktree directory name instead of the worktree root basename and the generated branch name, because both embed the configured worktree prefix and would nest it into the REQ-798 debug prefix. Parses the retained name as `<prefix><project>-<sanitized-branch>-<YYYYMMDDHHMMSS>` against the configured normalized prefix and the main-repository basename resolved from the reused-worktree main base path, reuses the retained execution identifier so the debug prefix equals the retained worktree name minus the configured prefix, and falls back to `buildPromptRunIdentity(...)` anchored at the main-repository base path when the retained name cannot be parsed. Publishes the identity through the process-scoped debug run-identity store. Runtime is O(p) in name length. No external state is mutated beyond the process-scoped debug identity.
 * @param[in] reusedWorktree {PromptCommandReusedWorktree} Reused-worktree facts resolved by `resolveReusedPromptWorktree`.
 * @param[in] config {UseReqConfig} Effective project configuration supplying the worktree prefix.
 * @param[in] promptName {PromptCommandName} Bundled prompt name of the starting run.
 * @return {PromptRunIdentity} Shared run identity whose log prefix equals the retained worktree name minus the configured prefix.
 * @satisfies REQ-798, REQ-799, REQ-826
 */
function buildReusedPromptRunIdentity(
  reusedWorktree: PromptCommandReusedWorktree,
  config: UseReqConfig,
  promptName: PromptCommandName,
): PromptRunIdentity {
  const projectName = path.basename(reusedWorktree.mainRepositoryRootPath);
  const worktreePrefix = normalizeGitWorktreePrefix(config.GIT_WORKTREE_PREFIX);
  const strippedWorktreeName = reusedWorktree.worktreeDir.startsWith(worktreePrefix)
    ? reusedWorktree.worktreeDir.slice(worktreePrefix.length)
    : reusedWorktree.worktreeDir;
  const executionId = strippedWorktreeName.match(/(\d{14})$/u)?.[1]
    ?? getNextPromptWorktreeExecutionId();
  const branchToken = strippedWorktreeName.endsWith(`-${executionId}`)
    ? strippedWorktreeName.slice(0, strippedWorktreeName.length - executionId.length - 1)
      .startsWith(`${projectName}-`)
      ? strippedWorktreeName.slice(0, strippedWorktreeName.length - executionId.length - 1)
        .slice(projectName.length + 1)
      : undefined
    : undefined;
  if (!branchToken) {
    return buildPromptRunIdentity(reusedWorktree.mainRepositoryRootPath, config, promptName);
  }
  const logPrefix = `${projectName}-${branchToken}-${executionId}`;
  setActivePromptDebugRunIdentity(promptName, logPrefix);
  return {
    projectName,
    branchName: reusedWorktree.branchName,
    sanitizedBranchName: branchToken,
    executionId,
    logPrefix,
  };
}

/**
 * @brief Defines the process-scoped pending prompt-run identity slot.
 * @details Holds the identity established at prompt dispatch until the matching `preparePromptCommandExecution(...)` consumes it for worktree naming, so preflight debug writes and the worktree name share identical components. Access complexity is O(1).
 * @satisfies REQ-798, REQ-799
 */
const PI_USEREQ_PENDING_PROMPT_RUN_IDENTITY_KEY = "__piUsereqPendingPromptRunIdentity";

/**
 * @brief Establishes the shared prompt-run identity at dispatch time.
 * @details Builds the run identity from the dispatch project base and immediately publishes it to the process-scoped debug run-identity store so every debug write of the run, including preflight workflow-state transitions fired before execution preparation, filenames itself with the REQ-798 prefix, and caches it for the matching `preparePromptCommandExecution(...)` so the generated worktree name reuses the identical components. When the dispatch project base anchors inside a previously generated retained worktree — detected through the same `resolveEffectiveGitWorktreeEnabled` gating and `resolveReusedPromptWorktree` detection used by `preparePromptCommandExecution(...)` (REQ-825) — the identity derives from the retained worktree name minus the configured prefix so the debug prefix never nests the worktree prefix; otherwise it derives from the runtime git root basename plus the sanitized current branch. Runtime is O(1) plus git execution. Side effects include process spawning and process-scoped state mutation.
 * @param[in] projectBase {string} Absolute dispatch project base.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] promptName {PromptCommandName} Bundled prompt name of the dispatching run.
 * @return {void} No return value.
 * @satisfies REQ-798, REQ-799, REQ-825, REQ-826
 */
export function establishPromptRunIdentity(
  projectBase: string,
  config: UseReqConfig,
  promptName: PromptCommandName,
): void {
  const gitWorktreeEnabled = resolveEffectiveGitWorktreeEnabled(
    config.AUTO_GIT_COMMIT,
    config.GIT_WORKTREE_ENABLED,
  );
  const reusedWorktree = gitWorktreeEnabled === "enable"
    ? resolveReusedPromptWorktree(projectBase, config)
    : undefined;
  const identity = reusedWorktree
    ? buildReusedPromptRunIdentity(reusedWorktree, config, promptName)
    : buildPromptRunIdentity(resolveRuntimeGitPath(projectBase) ?? projectBase, config, promptName);
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPendingPromptRunIdentity?: { promptName: PromptCommandName; identity: PromptRunIdentity };
  };
  globalState[PI_USEREQ_PENDING_PROMPT_RUN_IDENTITY_KEY] = { promptName, identity };
}

/**
 * @brief Consumes the pending prompt-run identity for one matching execution preparation.
 * @details Returns the cached identity established at dispatch when its prompt name matches and clears the slot so later preparations never reuse a stale identity, and otherwise builds one fresh identity. Runtime is O(1) plus git execution for the fresh path. Side effects include process-scoped state mutation and process spawning on the fresh path.
 * @param[in] promptName {PromptCommandName} Bundled prompt name of the preparing run.
 * @param[in] gitRoot {string} Absolute runtime git root.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PromptRunIdentity} Shared run identity for worktree naming and debug prefixes.
 * @satisfies REQ-798, REQ-799
 */
function consumePromptRunIdentity(
  promptName: PromptCommandName,
  gitRoot: string,
  config: UseReqConfig,
): PromptRunIdentity {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPendingPromptRunIdentity?: { promptName: PromptCommandName; identity: PromptRunIdentity };
  };
  const pending = globalState[PI_USEREQ_PENDING_PROMPT_RUN_IDENTITY_KEY];
  if (pending && pending.promptName === promptName) {
    globalState[PI_USEREQ_PENDING_PROMPT_RUN_IDENTITY_KEY] = undefined;
    return pending.identity;
  }
  return buildPromptRunIdentity(gitRoot, config, promptName);
}

/**
 * @brief Consumes the pending prompt-run identity for one matching reused-worktree execution preparation.
 * @details Returns the cached identity established at dispatch when its prompt name matches and clears the slot so later preparations never reuse a stale identity, and otherwise builds one reused-worktree identity from the retained worktree name so a fallback preparation without a dispatch-time identity still publishes the prefix equal to the retained worktree name minus the configured prefix. Runtime is O(1) plus git execution for the fresh path. Side effects include process-scoped state mutation and process spawning on the fresh path.
 * @param[in] promptName {PromptCommandName} Bundled prompt name of the preparing run.
 * @param[in] reusedWorktree {PromptCommandReusedWorktree} Reused-worktree facts resolved by `resolveReusedPromptWorktree`.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PromptRunIdentity} Shared run identity for debug prefixes and reused-plan metadata.
 * @satisfies REQ-798, REQ-799, REQ-826
 */
function consumeReusedPromptRunIdentity(
  promptName: PromptCommandName,
  reusedWorktree: PromptCommandReusedWorktree,
  config: UseReqConfig,
): PromptRunIdentity {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPendingPromptRunIdentity?: { promptName: PromptCommandName; identity: PromptRunIdentity };
  };
  const pending = globalState[PI_USEREQ_PENDING_PROMPT_RUN_IDENTITY_KEY];
  if (pending && pending.promptName === promptName) {
    globalState[PI_USEREQ_PENDING_PROMPT_RUN_IDENTITY_KEY] = undefined;
    return pending.identity;
  }
  return buildReusedPromptRunIdentity(reusedWorktree, config, promptName);
}

/**
 * @brief Builds the prompt-command worktree name without invoking agent-tool executors.
 * @details Combines the normalized persisted worktree prefix with the shared run-identity log prefix so the worktree name embeds exactly the components reused by REQ-798 debug filename prefixes. Runtime is O(1). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] runIdentity {PromptRunIdentity} Shared run identity built at preflight.
 * @return {string} Generated worktree and branch name.
 * @throws {ReqError} Throws when the generated name is invalid.
 * @satisfies REQ-206, REQ-220
 */
function buildPromptWorktreeName(
  config: UseReqConfig,
  runIdentity: PromptRunIdentity,
): string {
  const worktreePrefix = normalizeGitWorktreePrefix(config.GIT_WORKTREE_PREFIX);
  const worktreeName = `${worktreePrefix}${runIdentity.logPrefix}`;
  if (!validatePromptWorktreeName(worktreeName)) {
    throw new ReqError(`ERROR: Invalid worktree/branch name: ${worktreeName}.`, 1);
  }
  return worktreeName;
}

/**
 * @brief Tests whether the exact prompt-command branch is present in the local branch list.
 * @details Queries `git branch --list --format=%(refname:short)` and returns a boolean without mutating repository state. Runtime is dominated by one git subprocess plus O(n) parsing in listed branch count. Side effects include process spawning.
 * @param[in] gitRoot {string} Absolute runtime git root.
 * @param[in] branchName {string} Candidate local branch name.
 * @return {boolean} `true` when the exact local branch is listed.
 */
function promptWorktreeBranchExists(gitRoot: string, branchName: string): boolean {
  const branchResult = runCapture(["git", "branch", "--list", "--format=%(refname:short)", branchName], gitRoot);
  if (branchResult.error || branchResult.status !== 0) {
    return false;
  }
  return branchResult.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .includes(branchName);
}

/**
 * @brief Represents one registered Git worktree parsed from `git worktree list --porcelain`.
 * @details Captures the raw path, canonical realpath, checked-out local branch name (when not detached), and detached/locked/prunable flags so worktree verification and disposal never rely on bare basename matching. The interface is compile-time only and introduces no runtime cost.
 * @satisfies REQ-309, REQ-310, REQ-311, REQ-822
 */
export interface RegisteredGitWorktree {
  worktreePath: string;
  canonicalPath: string;
  branchName?: string;
  detached: boolean;
  locked: boolean;
  prunable: boolean;
}

/**
 * @brief Resolves one path to its canonical realpath, falling back to canonicalized parent plus basename when the leaf is absent.
 * @details Uses `fs.realpathSync.native` on existing paths so symlinked temp or parent directories compare deterministically with Git porcelain output. Runtime is O(p). Side effects are limited to filesystem stat/readlink calls.
 * @param[in] targetPath {string} Candidate filesystem path.
 * @return {string} Canonical absolute path.
 */
export function canonicalizeWorktreePath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  try {
    return fs.realpathSync.native(resolved);
  } catch {
    const parentDir = path.dirname(resolved);
    if (parentDir !== resolved) {
      try {
        return path.join(fs.realpathSync.native(parentDir), path.basename(resolved));
      } catch {
        return resolved;
      }
    }
    return resolved;
  }
}

/**
 * @brief Tests whether a filesystem path itself is a symbolic link without following it.
 * @details Uses `fs.lstatSync` and degrades `ENOENT` or inaccessible paths to `false` so callers can reject symlinks before any destructive worktree operation. Runtime is O(1). Side effects are limited to one `lstat`.
 * @param[in] targetPath {string} Candidate filesystem path.
 * @return {boolean} `true` when `targetPath` is a symbolic link.
 */
export function isSymbolicLinkPath(targetPath: string): boolean {
  try {
    return fs.lstatSync(path.resolve(targetPath)).isSymbolicLink();
  } catch {
    return false;
  }
}

/**
 * @brief Resolves the canonical `--git-common-dir` of one Git worktree or repository directory.
 * @details Executes `git rev-parse --path-format=absolute --git-common-dir` inside `dirPath` and canonicalizes the returned path so worktree ownership can be proven across symlinks. Runtime is dominated by one git subprocess. Side effects include process spawning.
 * @param[in] dirPath {string} Candidate repository or worktree directory.
 * @return {string | undefined} Canonical git common-dir path, or `undefined` when probing fails.
 */
export function resolveGitCommonDir(dirPath: string): string | undefined {
  const result = runCapture(
    ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
    path.resolve(dirPath),
  );
  if (result.error || result.status !== 0) {
    return undefined;
  }
  const raw = result.stdout.trim();
  return raw === "" ? undefined : canonicalizeWorktreePath(raw);
}

/**
 * @brief Lists every registered Git worktree with branch, detached, locked, and prunable metadata.
 * @details Parses `git worktree list --porcelain` stanzas strictly and fails closed with `ReqError` whenever Git enumeration fails so callers never proceed with an incomplete worktree inventory. Runtime is dominated by one git subprocess plus O(n) line parsing. Side effects include process spawning.
 * @param[in] gitRoot {string} Absolute runtime git root.
 * @return {RegisteredGitWorktree[]} Structured registered worktree entries.
 * @throws {ReqError} Throws when `git worktree list --porcelain` fails.
 * @satisfies REQ-309, REQ-310, REQ-822
 */
export function listRegisteredGitWorktrees(gitRoot: string): RegisteredGitWorktree[] {
  const listResult = runCapture(["git", "worktree", "list", "--porcelain"], gitRoot);
  if (listResult.error || listResult.status !== 0) {
    const diagnostic = (listResult.stderr ?? "").trim()
      || (listResult.stdout ?? "").trim()
      || listResult.error?.message
      || "unknown git error";
    throw new ReqError(`ERROR: Unable to enumerate git worktrees: ${diagnostic}`, 1);
  }
  const entries: RegisteredGitWorktree[] = [];
  let current: RegisteredGitWorktree | undefined;
  for (const rawLine of listResult.stdout.split(/\r?\n/u)) {
    const line = rawLine.trimEnd();
    if (line === "") {
      if (current !== undefined) {
        entries.push(current);
        current = undefined;
      }
      continue;
    }
    if (line.startsWith("worktree ")) {
      if (current !== undefined) {
        entries.push(current);
      }
      const wtPath = path.resolve(line.slice("worktree ".length));
      current = {
        worktreePath: wtPath,
        canonicalPath: canonicalizeWorktreePath(wtPath),
        detached: false,
        locked: false,
        prunable: false,
      };
    } else if (current !== undefined) {
      if (line.startsWith("branch refs/heads/")) {
        current.branchName = line.slice("branch refs/heads/".length);
      } else if (line === "detached") {
        current.detached = true;
      } else if (line === "locked" || line.startsWith("locked ")) {
        current.locked = true;
      } else if (line === "prunable" || line.startsWith("prunable ")) {
        current.prunable = true;
      }
    }
  }
  if (current !== undefined) {
    entries.push(current);
  }
  return entries;
}

/**
 * @brief Tests whether the exact prompt-command worktree is registered.
 * @details Scans `git worktree list --porcelain` for the canonical resolved target path so cleanup and verification can distinguish registered worktrees from unrelated sibling directories. Runtime is dominated by one git subprocess plus O(n) parsing in listed worktree count. Side effects include process spawning.
 * @param[in] gitRoot {string} Absolute runtime git root.
 * @param[in] worktreePath {string} Absolute sibling worktree root path.
 * @return {boolean} `true` when the exact canonical path is registered as a git worktree.
 */
function promptWorktreeRegistered(gitRoot: string, worktreePath: string): boolean {
  try {
    const canonicalTarget = canonicalizeWorktreePath(worktreePath);
    return listRegisteredGitWorktrees(gitRoot).some((entry) => entry.canonicalPath === canonicalTarget);
  } catch {
    return false;
  }
}

/**
 * @brief Rolls back newly created prompt-command worktree resources after a startup failure.
 * @details Strictly scoped to startup rollback of a worktree created in the current `preparePromptCommandExecution` call (never used for explicit `/req-wtd` disposal or reused worktrees). Refuses symlinks, out-of-parent paths, and main-repository roots; removes registered worktrees exclusively via `git worktree remove --force` without an indiscriminate `fs.rmSync` fallback on Git refusal; only removes an unregistered partial directory when Git never registered it; and deletes the newly created local branch only after the worktree is confirmed gone. Runtime is dominated by git subprocess execution. Side effects include worktree rollback and branch deletion.
 * @param[in] gitRoot {string} Absolute runtime git root.
 * @param[in] worktreeRootPath {string} Absolute newly created sibling worktree root path.
 * @param[in] worktreeName {string} Exact newly created worktree and branch name.
 * @return {void} No return value.
 */
function rollbackCreatedPromptWorktree(
  gitRoot: string,
  worktreeRootPath: string,
  worktreeName: string,
): void {
  const canonicalGitRoot = canonicalizeWorktreePath(gitRoot);
  const expectedParent = canonicalizeWorktreePath(path.resolve(canonicalGitRoot, ".."));
  const resolvedTarget = path.resolve(worktreeRootPath);
  if (isSymbolicLinkPath(resolvedTarget)) {
    return;
  }
  const canonicalTarget = canonicalizeWorktreePath(resolvedTarget);
  if (
    canonicalTarget === canonicalGitRoot
    || canonicalizeWorktreePath(path.dirname(resolvedTarget)) !== expectedParent
    || path.basename(resolvedTarget) !== worktreeName
  ) {
    return;
  }
  let registeredEntry: RegisteredGitWorktree | undefined;
  try {
    registeredEntry = listRegisteredGitWorktrees(gitRoot).find(
      (entry) => entry.canonicalPath === canonicalTarget && entry.canonicalPath !== canonicalGitRoot,
    );
  } catch {
    return;
  }
  if (registeredEntry !== undefined) {
    if (registeredEntry.locked) {
      return;
    }
    const removeResult = runCapture(
      ["git", "worktree", "remove", "--force", registeredEntry.worktreePath],
      gitRoot,
    );
    if (removeResult.error || removeResult.status !== 0) {
      // Never fall back to fs.rmSync when git worktree remove refuses deletion.
      return;
    }
  } else if (fs.existsSync(resolvedTarget) && !isSymbolicLinkPath(resolvedTarget)) {
    // Only remove a partial unregistered directory created during a failed startup.
    fs.rmSync(resolvedTarget, { recursive: true, force: true });
  }
  if (!promptWorktreeRegistered(gitRoot, resolvedTarget) && !fs.existsSync(resolvedTarget)) {
    if (promptWorktreeBranchExists(gitRoot, worktreeName)) {
      runCapture(["git", "branch", "-D", worktreeName], gitRoot);
    }
  }
}

/**
 * @brief Copies the original project `node_modules` directory into the created worktree base.
 * @details Resolves `<projectBase>/node_modules` and returns without filesystem writes when that source directory is absent (REQ-878). Otherwise recursively copies the full source tree into `<worktreePath>/node_modules` via `fs.cpSync(source, destination, { recursive: true, force: true, errorOnExist: false })` so the worktree executes with the base project's installed dependencies (REQ-877). Runtime is O(n) in copied tree size and dominated by filesystem I/O. Side effects include directory-tree creation under the worktree base.
 * @param[in] projectBase {string} Absolute original project base owning the source `node_modules` directory.
 * @param[in] worktreePath {string} Absolute created worktree base receiving the copied directory.
 * @param[in] worktreeDir {string} Exact worktree and branch name used inside the failure diagnostic.
 * @return {void} No return value.
 * @throws {ReqError} Throws `ERROR: Unable to copy node_modules into worktree <worktreeDir>.` when the recursive copy fails (REQ-879); the caller rolls back worktree creation.
 * @satisfies REQ-877, REQ-878, REQ-879
 */
function copyPromptWorktreeNodeModules(
  projectBase: string,
  worktreePath: string,
  worktreeDir: string,
): void {
  const sourceNodeModulesPath = path.join(projectBase, "node_modules");
  if (!fs.existsSync(sourceNodeModulesPath)
    || !fs.statSync(sourceNodeModulesPath).isDirectory()) {
    return;
  }
  try {
    fs.cpSync(sourceNodeModulesPath, path.join(worktreePath, "node_modules"), {
      recursive: true,
      force: true,
      errorOnExist: false,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new ReqError(
      `ERROR: Unable to copy node_modules into worktree ${worktreeDir}. ${reason}`,
      1,
    );
  }
}

/**
 * @brief Creates and verifies the prompt-command worktree and branch.
 * @details Creates the sibling worktree, runs the optional post-create test hook, recursively copies `<base-path>/node_modules` into the created worktree when present (REQ-877, REQ-878), verifies git worktree registration, verifies git branch listing, verifies filesystem paths before prompt dispatch, and appends selected debug entries for worktree creation. Failed copy or verification triggers immediate full rollback (REQ-879). Runtime is dominated by git subprocess execution, `node_modules` tree copying, and filesystem metadata checks. Side effects include worktree creation, branch creation, directory creation, file copying, optional debug-log writes, and rollback on failure.
 * @param[in] projectBase {string} Absolute original project base.
 * @param[in] gitRoot {string} Absolute runtime git root.
 * @param[in] worktreeName {string} Exact worktree and branch name.
 * @param[in] promptName {PromptCommandName} Bundled prompt identifier.
 * @param[in] debugOptions {PromptCommandDebugOptions | undefined} Optional prompt debug logging context.
 * @return {{ worktreePath: string; worktreeBasePath: string }} Verified worktree paths.
 * @throws {ReqError} Throws when worktree creation, `node_modules` copy, verification, or rollback finalization fails.
 * @satisfies REQ-206, REQ-219, REQ-220, REQ-245, REQ-877, REQ-878, REQ-879
 */
function createPromptWorktree(
  projectBase: string,
  gitRoot: string,
  worktreeDir: string,
  promptName: PromptCommandName,
  debugOptions?: PromptCommandDebugOptions,
): {
  parentPath: string;
  baseDir: string;
  worktreeDir: string;
  worktreeRootPath: string;
  worktreePath: string;
} {
  const logWorktreeCreate = (
    input: unknown,
    result: unknown,
    isError = false,
  ) => {
    if (!debugOptions) {
      return;
    }
    logDebugPromptEvent(
      projectBase,
      debugOptions.config,
      debugOptions.workflowState,
      promptName,
      "worktree_create",
      input,
      result,
      isError,
    );
  };
  logWorktreeCreate(
    { worktree_dir: worktreeDir },
    { success: false, stage: "start" },
  );
  if (!validatePromptWorktreeName(worktreeDir)) {
    logWorktreeCreate(
      { worktree_dir: worktreeDir },
      { success: false, error: `ERROR: Invalid worktree/branch name: ${worktreeDir}.` },
      true,
    );
    throw new ReqError(`ERROR: Invalid worktree/branch name: ${worktreeDir}.`, 1);
  }
  const resolvedWorktreePaths = resolveWorktreePaths(projectBase, gitRoot, worktreeDir);
  const addResult = runCapture(
    ["git", "worktree", "add", resolvedWorktreePaths.worktreeRootPath, "-b", worktreeDir],
    gitRoot,
  );
  if (addResult.error || addResult.status !== 0) {
    logWorktreeCreate(
      {
        worktree_dir: worktreeDir,
        worktree_root_path: resolvedWorktreePaths.worktreeRootPath,
      },
      { success: false, error: addResult.stderr.trim() },
      true,
    );
    throw new ReqError(`Error: git worktree add failed: ${addResult.stderr.trim()}`, 1);
  }
  try {
    promptCommandPostCreateHook?.({
      gitPath: gitRoot,
      worktreeDir,
      worktreeRootPath: resolvedWorktreePaths.worktreeRootPath,
      worktreePath: resolvedWorktreePaths.worktreePath,
    });
    copyPromptWorktreeNodeModules(projectBase, resolvedWorktreePaths.worktreePath, worktreeDir);
    const worktreeRegistered = promptWorktreeRegistered(
      gitRoot,
      resolvedWorktreePaths.worktreeRootPath,
    );
    const worktreeRootReady = fs.existsSync(resolvedWorktreePaths.worktreeRootPath)
      && fs.statSync(resolvedWorktreePaths.worktreeRootPath).isDirectory();
    const worktreePathReady = fs.existsSync(resolvedWorktreePaths.worktreePath)
      && fs.statSync(resolvedWorktreePaths.worktreePath).isDirectory();
    const branchReady = promptWorktreeBranchExists(gitRoot, worktreeDir);
    if (!worktreeRegistered || !worktreeRootReady || !worktreePathReady || !branchReady) {
      throw new ReqError(`ERROR: Worktree verification failed for ${worktreeDir}.`, 1);
    }
    logWorktreeCreate(
      {
        worktree_dir: worktreeDir,
        worktree_root_path: resolvedWorktreePaths.worktreeRootPath,
      },
      {
        success: true,
        worktree_dir: worktreeDir,
        branch_name: worktreeDir,
        parent_path: resolvedWorktreePaths.parentPath,
        base_dir: resolvedWorktreePaths.baseDir,
        worktree_root_path: resolvedWorktreePaths.worktreeRootPath,
        worktree_path: resolvedWorktreePaths.worktreePath,
      },
    );
    return resolvedWorktreePaths;
  } catch (error) {
    rollbackCreatedPromptWorktree(
      gitRoot,
      resolvedWorktreePaths.worktreeRootPath,
      worktreeDir,
    );
    const errorMessage = error instanceof ReqError
      ? error.message
      : `ERROR: Unable to finalize worktree creation for ${worktreeDir}.`;
    logWorktreeCreate(
      {
        worktree_dir: worktreeDir,
        worktree_root_path: resolvedWorktreePaths.worktreeRootPath,
      },
      { success: false, error: errorMessage },
      true,
    );
    if (error instanceof ReqError) {
      throw error;
    }
    throw new ReqError(
      `ERROR: Unable to finalize worktree creation for ${worktreeDir}.`,
      1,
    );
  }
}

/**
 * @brief Deletes one verified registered prompt-command worktree and its associated branch without invoking custom-tool executors.
 * @details Strictly re-verifies every safety invariant before deletion: rejects symlinks, rejects paths outside the expected sibling parent directory or equal to the main repository root, requires an exact canonical-path match in `git worktree list --porcelain` with matching `--git-common-dir`, rejects locked worktrees and mismatched branches, removes the worktree exclusively via `git worktree remove --force` with ZERO `fs.rmSync` fallback on Git refusal, and deletes the associated local branch only after the worktree is confirmed unregistered and absent on disk and only when the branch is not checked out elsewhere. Runtime is dominated by git subprocess execution plus filesystem probes. Side effects include worktree deletion, branch deletion, and optional debug-log writes.
 * @param[in] basePath {string} Absolute original project base.
 * @param[in] worktreeDir {string} Exact worktree directory basename.
 * @param[in] worktreeRootPath {string} Exact absolute sibling worktree root path.
 * @param[in] promptName {PromptCommandName | undefined} Optional bundled prompt identifier for debug logging.
 * @param[in] debugOptions {PromptCommandDebugOptions | undefined} Optional prompt debug logging context.
 * @param[in] options {{ expectedBranchName?: string } | undefined} Optional expected associated branch name enforced before deletion.
 * @return {void} No return value.
 * @throws {ReqError} Throws when target invariants fail or Git refuses to remove the worktree or branch, preserving data and branch.
 * @satisfies REQ-208, REQ-220, REQ-245, REQ-309, REQ-310
 */
export function deletePromptWorktree(
  basePath: string,
  worktreeDir: string,
  worktreeRootPath: string,
  promptName?: PromptCommandName,
  debugOptions?: PromptCommandDebugOptions,
  options?: { expectedBranchName?: string },
): void {
  const logWorktreeDelete = (
    input: unknown,
    result: unknown,
    isError = false,
  ) => {
    if (!debugOptions || promptName === undefined) {
      return;
    }
    logDebugPromptEvent(
      basePath,
      debugOptions.config,
      debugOptions.workflowState,
      promptName,
      "worktree_delete",
      input,
      result,
      isError,
    );
  };
  const failDelete = (message: string): never => {
    logWorktreeDelete(
      { worktree_dir: worktreeDir, worktree_root_path: worktreeRootPath },
      { success: false, error: message },
      true,
    );
    throw new ReqError(message, 1);
  };
  logWorktreeDelete(
    { worktree_dir: worktreeDir, worktree_root_path: worktreeRootPath },
    { success: false, stage: "start" },
  );
  const gitPath = resolveRuntimeGitPath(basePath);
  if (!gitPath) {
    failDelete(`ERROR: Unable to resolve git repository while removing worktree ${worktreeDir}.`);
  }
  const gitRoot = path.resolve(gitPath!);
  const canonicalGitRoot = canonicalizeWorktreePath(gitRoot);
  const expectedParent = canonicalizeWorktreePath(path.resolve(canonicalGitRoot, ".."));
  const resolvedTarget = path.resolve(worktreeRootPath);

  if (isSymbolicLinkPath(resolvedTarget)) {
    failDelete(`ERROR: Refusing to delete symbolic link worktree path ${resolvedTarget}.`);
  }
  if (path.basename(resolvedTarget) !== worktreeDir) {
    failDelete(`ERROR: Worktree path ${resolvedTarget} does not match expected directory name ${worktreeDir}.`);
  }
  if (canonicalizeWorktreePath(path.dirname(resolvedTarget)) !== expectedParent) {
    failDelete(`ERROR: Worktree path ${resolvedTarget} is outside expected parent directory ${expectedParent}.`);
  }
  const canonicalTarget = canonicalizeWorktreePath(resolvedTarget);
  if (canonicalTarget === canonicalGitRoot) {
    failDelete(`ERROR: Refusing to delete main repository root ${resolvedTarget}.`);
  }

  let registeredWorktrees: RegisteredGitWorktree[];
  try {
    registeredWorktrees = listRegisteredGitWorktrees(gitRoot);
  } catch (error) {
    failDelete(error instanceof Error ? error.message : String(error));
  }
  const matchedEntry = registeredWorktrees!.find(
    (entry) => entry.canonicalPath === canonicalTarget && entry.canonicalPath !== canonicalGitRoot,
  );
  if (!matchedEntry) {
    failDelete(`ERROR: Target path ${resolvedTarget} is not a registered git worktree for ${gitRoot}; preserving path and branch.`);
  }
  if (matchedEntry!.locked) {
    failDelete(`ERROR: Worktree ${worktreeDir} at ${resolvedTarget} is locked; preserving worktree and branch.`);
  }
  const mainCommonDir = resolveGitCommonDir(gitRoot);
  if (!mainCommonDir) {
    failDelete(`ERROR: Unable to resolve git common-dir for ${gitRoot}.`);
  }
  if (fs.existsSync(matchedEntry!.worktreePath)) {
    const targetCommonDir = resolveGitCommonDir(matchedEntry!.worktreePath);
    if (!targetCommonDir || targetCommonDir !== mainCommonDir) {
      failDelete(`ERROR: Worktree ${resolvedTarget} does not share git common-dir with ${gitRoot}; preserving path and branch.`);
    }
  }
  const expectedBranchName = options?.expectedBranchName;
  if (
    expectedBranchName !== undefined
    && matchedEntry!.branchName !== undefined
    && matchedEntry!.branchName !== expectedBranchName
  ) {
    failDelete(
      `ERROR: Worktree ${worktreeDir} is checked out on branch ${matchedEntry!.branchName} instead of expected branch ${expectedBranchName}; preserving worktree and branch.`,
    );
  }

  const removeResult = runCapture(
    ["git", "worktree", "remove", "--force", matchedEntry!.worktreePath],
    gitRoot,
  );
  if (removeResult.error || removeResult.status !== 0) {
    const diagnostic = (removeResult.stderr ?? "").trim()
      || (removeResult.stdout ?? "").trim()
      || removeResult.error?.message
      || `git worktree remove refused deletion of ${worktreeDir}`;
    failDelete(`ERROR: git worktree remove failed for ${worktreeDir}: ${diagnostic}`);
  }
  const worktreeStillPresent = promptWorktreeRegistered(gitRoot, resolvedTarget)
    || fs.existsSync(resolvedTarget);
  if (worktreeStillPresent) {
    failDelete(`ERROR: Unable to remove worktree ${worktreeDir}; preserving branch.`);
  }

  const branchToDelete = matchedEntry!.branchName ?? expectedBranchName ?? worktreeDir;
  if (promptWorktreeBranchExists(gitRoot, branchToDelete)) {
    const remainingWorktrees = listRegisteredGitWorktrees(gitRoot);
    const branchCheckedOutElsewhere = remainingWorktrees.some(
      (entry) => entry.branchName === branchToDelete,
    );
    if (branchCheckedOutElsewhere) {
      failDelete(`ERROR: Branch ${branchToDelete} is checked out in another worktree; preserving branch.`);
    }
    const branchDeleteResult = runCapture(["git", "branch", "-D", branchToDelete], gitRoot);
    if (branchDeleteResult.error || branchDeleteResult.status !== 0) {
      const diagnostic = (branchDeleteResult.stderr ?? "").trim()
        || (branchDeleteResult.stdout ?? "").trim()
        || branchDeleteResult.error?.message
        || `Unable to remove branch ${branchToDelete}`;
      failDelete(`ERROR: git branch -D failed for ${branchToDelete}: ${diagnostic}`);
    }
  }
  if (promptWorktreeBranchExists(gitRoot, branchToDelete)) {
    failDelete(`ERROR: Unable to remove worktree or branch ${worktreeDir}.`);
  }
  logWorktreeDelete(
    { worktree_dir: worktreeDir, worktree_root_path: worktreeRootPath },
    {
      success: true,
      worktree_dir: worktreeDir,
      worktree_root_path: worktreeRootPath,
    },
  );
}

/**
 * @brief Returns the canonical required-document probes for one prompt command.
 * @details Performs a constant-time lookup in the prompt-doc matrix used by command preflight validation. No filesystem access occurs.
 * @param[in] promptName {PromptCommandName} Bundled prompt identifier.
 * @return {readonly PromptRequiredDocSpec[]} Required-doc definitions in probe order.
 * @satisfies REQ-201, REQ-202
 */
export function getPromptRequiredDocs(promptName: PromptCommandName): readonly PromptRequiredDocSpec[] {
  return PROMPT_REQUIRED_DOCS[promptName];
}

/**
 * @brief Runs prompt-specific required-document validation.
 * @details Resolves the configured docs root, verifies the prompt-mapped canonical docs exist as files, throws a deterministic remediation error for the first missing document, and appends selected debug entries for required-doc checks. Runtime is O(d) in required-doc count plus filesystem metadata cost. Side effects are limited to filesystem reads and optional debug-log writes.
 * @param[in] promptName {PromptCommandName} Bundled prompt identifier.
 * @param[in] projectBase {string} Absolute project root.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] debugOptions {PromptCommandDebugOptions | undefined} Optional prompt debug logging context.
 * @return {void} No return value.
 * @throws {ReqError} Throws when a required canonical doc is missing.
 * @satisfies REQ-201, REQ-202, REQ-203, REQ-245
 */
export function validatePromptRequiredDocs(
  promptName: PromptCommandName,
  projectBase: string,
  config: UseReqConfig,
  debugOptions?: PromptCommandDebugOptions,
): void {
  const docsRoot = resolvePromptDocsRoot(projectBase, config);
  const requirements = getPromptRequiredDocs(promptName);
  for (const requirement of requirements) {
    const canonicalPath = path.join(docsRoot, requirement.fileName);
    if (!fs.existsSync(canonicalPath) || !fs.statSync(canonicalPath).isFile()) {
      logDebugPromptEvent(
        projectBase,
        debugOptions?.config ?? config,
        debugOptions?.workflowState ?? "unknown",
        promptName,
        "required_docs_check",
        {
          required_docs: requirements.map((entry) => ({
            file_name: entry.fileName,
            prompt_command: entry.promptCommand,
          })),
        },
        {
          success: false,
          missing_file: requirement.fileName,
          missing_path: canonicalPath,
          prompt_command: requirement.promptCommand,
        },
        true,
      );
      throw new ReqError(
        `ERROR: File ${canonicalPath} does not exist, generate it with the ${requirement.promptCommand} prompt!`,
        1,
      );
    }
  }
  logDebugPromptEvent(
    projectBase,
    debugOptions?.config ?? config,
    debugOptions?.workflowState ?? "unknown",
    promptName,
    "required_docs_check",
    {
      required_docs: requirements.map((entry) => ({
        file_name: entry.fileName,
        prompt_command: entry.promptCommand,
      })),
    },
    { success: true },
  );
}

/**
 * @brief Prepares prompt-command execution for one bundled prompt.
 * @details Runs slash-command-owned git validation — targeting the main repository instead of the reused worktree when one is detected (REQ-827) — enforces the context-occupancy early check against the selected model max input context, enforces the prompt-specific required-doc matrix, resolves persisted origin and execution session files, establishes the shared run identity consumed by worktree naming and REQ-798 debug filename prefixes, applies the effective worktree policy, reuses the previously generated worktree anchoring the live session without creating a new worktree or forking a new execution session when one is detected (REQ-825, REQ-826, REQ-829), otherwise generates and verifies a dedicated worktree when enabled, and returns the execution plan consumed by prompt rendering plus lifecycle hooks. Worktree-backed execution reuses the active session directory for the forked session file. Runtime is dominated by git subprocesses, worktree creation, and optional session-file cloning. Side effects include worktree creation, session-file creation, filesystem reads, and optional prompt debug-log writes.
 * @param[in] promptName {PromptCommandName} Bundled prompt identifier.
 * @param[in] promptArgs {string} Raw prompt argument string.
 * @param[in] projectBase {string} Absolute current project base path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] currentSessionFile {string | undefined} Active session file used as the switch origin when available.
 * @param[in] currentSessionDir {string | undefined} Active session directory reused when the execution session is forked.
 * @param[in] currentSessionBranch {PromptCommandSessionEntry[] | undefined} Active in-memory session branch copied when the origin session file is not flushed yet.
 * @param[in] debugOptions {PromptCommandDebugOptions | undefined} Optional prompt debug logging context.
 * @param[in] originalModel {PromptCommandModelSelection | undefined} Active model provider plus identifier captured by the command handler for later re-application.
 * @param[in] originalThinkingLevel {string | undefined} Active thinking level captured by the command handler for later re-application.
 * @param[in] maxContextTokens {number | undefined} Selected model max input context tokens consumed by the early occupancy check; undefined selects the documented 1,000,000-token fallback.
 * @return {PromptCommandExecutionPlan} Prepared execution plan.
 * @throws {ReqError} Throws when repository validation, the context-occupancy early check, required-doc validation, worktree creation, or session preparation fails.
 * @satisfies REQ-200, REQ-203, REQ-206, REQ-207, REQ-215, REQ-219, REQ-220, REQ-245, REQ-256, REQ-271, REQ-366, REQ-408, REQ-409, REQ-410, REQ-411, REQ-798, REQ-799, REQ-825, REQ-826, REQ-827, REQ-829
 */
export function preparePromptCommandExecution(
  promptName: PromptCommandName,
  promptArgs: string,
  projectBase: string,
  config: UseReqConfig,
  currentSessionFile: string | undefined,
  currentSessionDir: string | undefined,
  currentSessionBranch: PromptCommandSessionEntry[] | undefined,
  debugOptions?: PromptCommandDebugOptions,
  originalModel?: PromptCommandModelSelection,
  originalThinkingLevel?: string,
  maxContextTokens?: number | undefined,
  flowKind: "new" | "continue" = "new",
  extraContextTokens = 0,
  injectDocFileNames?: readonly string[],
): PromptCommandExecutionPlan {
  const gitWorktreeEnabled = resolveEffectiveGitWorktreeEnabled(
    config.AUTO_GIT_COMMIT,
    config.GIT_WORKTREE_ENABLED,
  );
  const reusedWorktree = gitWorktreeEnabled === "enable"
    ? resolveReusedPromptWorktree(projectBase, config)
    : undefined;
  const gitPath = validatePromptGitState(
    reusedWorktree ? reusedWorktree.basePath : projectBase,
    config,
  );
  const injectSet = injectDocFileNames !== undefined
    ? new Set<string>(injectDocFileNames)
    : flowKind === "new"
      ? undefined
      : new Set<string>();
  const effectiveConfigForOccupancy = {
    ...config,
    "context-files-requirements": config["context-files-requirements"]
      && (injectSet === undefined || injectSet.has("REQUIREMENTS.md")),
    "context-files-references": promptName !== "write"
      && config["context-files-references"]
      && (injectSet === undefined || injectSet.has("REFERENCES.md")),
    "context-files-workflow": promptName !== "write"
      && config["context-files-workflow"]
      && (injectSet === undefined || injectSet.has("WORKFLOW.md")),
  };
  enforceContextOccupancyLimit(
    effectiveConfigForOccupancy,
    measureContextFileSizes(projectBase, config),
    maxContextTokens,
    extraContextTokens,
  );
  const reuseCurrentSessionFile = isUsablePromptSessionFile(currentSessionFile, projectBase);
  setRuntimeGitPath(reusedWorktree ? reusedWorktree.gitRoot : gitPath);
  const runIdentity = reusedWorktree
    ? consumeReusedPromptRunIdentity(promptName, reusedWorktree, config)
    : consumePromptRunIdentity(promptName, gitPath, config);
  validatePromptRequiredDocs(promptName, projectBase, config, debugOptions);
  const effectiveBaseRoot = reusedWorktree ? reusedWorktree.basePath : projectBase;
  const recordedRunId = crypto.randomUUID();
  const recordedBaseBranch = resolveCurrentGitBranchName(effectiveBaseRoot);
  const recordedBaseCommit = resolveCurrentGitHeadOid(effectiveBaseRoot);
  if (gitWorktreeEnabled === "disable") {
    const staticWorktreePaths = resolveWorktreePaths(projectBase, gitPath, "");
    const originalSessionFile = resolvePromptSessionFile(
      reuseCurrentSessionFile ? currentSessionFile : undefined,
      projectBase,
    );
    setRuntimeWorktreePathState({});
    return {
      runId: recordedRunId,
      promptName,
      promptArgs,
      gitPath,
      branchName: runIdentity.branchName,
      baseBranch: recordedBaseBranch,
      baseCommit: recordedBaseCommit,
      basePath: projectBase,
      contextPath: projectBase,
      parentPath: staticWorktreePaths.parentPath,
      baseDir: staticWorktreePaths.baseDir,
      originalSessionFile,
      executionSessionFile: originalSessionFile,
      originalModel,
      originalThinkingLevel,
    };
  }
  if (reusedWorktree) {
    // REQ-826/REQ-829: the live session already anchors on the retained generated
    // worktree, so continue on the current session without creating a new worktree or
    // forking a new execution session; the original base-path session recovers through
    // the retained execution session's `parentSession` header link.
    const executionSessionFile = reuseCurrentSessionFile
      ? path.resolve(currentSessionFile)
      : resolvePromptSessionFile(undefined, projectBase);
    const parentSessionFile = reuseCurrentSessionFile
      ? readPromptSessionParentSessionFile(executionSessionFile)
      : undefined;
    const originalSessionFile = parentSessionFile !== undefined
      && isUsablePromptSessionFile(parentSessionFile, reusedWorktree.basePath)
      ? path.resolve(parentSessionFile)
      : resolvePromptSessionFile(undefined, reusedWorktree.basePath);
    setRuntimeWorktreePathState({
      worktreeDir: reusedWorktree.worktreeDir,
      worktreePath: reusedWorktree.worktreePath,
    });
    return {
      runId: recordedRunId,
      promptName,
      promptArgs,
      gitPath,
      branchName: reusedWorktree.branchName,
      baseBranch: recordedBaseBranch,
      baseCommit: recordedBaseCommit,
      basePath: reusedWorktree.basePath,
      contextPath: reusedWorktree.worktreePath,
      parentPath: reusedWorktree.parentPath,
      baseDir: reusedWorktree.baseDir,
      originalSessionFile,
      executionSessionFile,
      worktreeDir: reusedWorktree.worktreeDir,
      worktreePath: reusedWorktree.worktreePath,
      worktreeRootPath: reusedWorktree.worktreeRootPath,
      reusedWorktree: true,
      originalModel,
      originalThinkingLevel,
    };
  }
  const originalSessionFile = resolvePromptSessionFile(
    reuseCurrentSessionFile ? currentSessionFile : undefined,
    projectBase,
  );
  const worktreeDir = buildPromptWorktreeName(config, runIdentity);
  const worktreePaths = createPromptWorktree(
    projectBase,
    gitPath,
    worktreeDir,
    promptName,
    debugOptions,
  );
  const effectiveSessionDir = reuseCurrentSessionFile
    && typeof currentSessionDir === "string"
    && currentSessionDir !== ""
      ? currentSessionDir
      : path.dirname(originalSessionFile);
  let executionSessionFile: string;
  try {
    executionSessionFile = createPromptExecutionSessionFile(
      originalSessionFile,
      worktreePaths.worktreePath,
      effectiveSessionDir,
      reuseCurrentSessionFile ? currentSessionBranch : undefined,
    );
  } catch (error) {
    rollbackCreatedPromptWorktree(gitPath, worktreePaths.worktreeRootPath, worktreeDir);
    throw error;
  }
  setRuntimeWorktreePathState({
    worktreeDir: worktreePaths.worktreeDir,
    worktreePath: worktreePaths.worktreePath,
  });
  return {
    runId: recordedRunId,
    promptName,
    promptArgs,
    gitPath,
    branchName: worktreeDir,
    baseBranch: recordedBaseBranch,
    baseCommit: recordedBaseCommit,
    basePath: projectBase,
    contextPath: worktreePaths.worktreePath,
    parentPath: worktreePaths.parentPath,
    baseDir: worktreePaths.baseDir,
    originalSessionFile,
    executionSessionFile,
    worktreeDir: worktreePaths.worktreeDir,
    worktreePath: worktreePaths.worktreePath,
    worktreeRootPath: worktreePaths.worktreeRootPath,
    originalModel,
    originalThinkingLevel,
  };
}

/**
 * @brief Activates the prepared prompt execution path before prompt dispatch or agent start.
 * @details For a reused-worktree plan (REQ-826), keeps the live session anchored on the reused worktree and only re-aligns `process.cwd()` plus verifies the session target without switching sessions or forking a new execution session; the reusable session context is replaced only by a command-capable context exposing `switchSession()`, so a lifecycle event context arriving from the `before_agent_start` re-verification can never overwrite the command context captured at dispatch (REQ-276, REQ-279). Otherwise switches the active session to the execution-session file when worktree routing changed the cwd, re-aligns `process.cwd()` to the execution path, verifies active-session cwd plus cwd mirrors after the switch completes, and stores the verified command-capable replacement-session context for later closure handling. Runtime is dominated by the optional session switch and one optional cwd mutation. Side effects include active-session replacement, host-process cwd mutation, runtime-path state mutation, and process-scoped command-context persistence.
 * @param[in] plan {PromptCommandExecutionPlan} Prepared prompt execution plan.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Optional prompt-command context.
 * @return {Promise<PromptCommandSessionContext | undefined>} Active prompt-command context after any required session switch.
 * @throws {ReqError} Throws when the session switch or cwd verification fails.
 * @satisfies REQ-206, REQ-207, REQ-257, REQ-272, REQ-276, REQ-826
 */
export async function activatePromptCommandExecution(
  plan: PromptCommandExecutionPlan,
  ctx?: PromptCommandSessionContext,
): Promise<PromptCommandSessionContext | undefined> {
  const nextContextPath = plan.worktreePath ?? plan.basePath;
  let activeContext = ctx;
  if (plan.worktreePath) {
    if (plan.reusedWorktree) {
      // REQ-826: the live session already anchors on the reused worktree, so activation
      // only aligns and verifies the execution cwd without switching sessions.
      try {
        syncPromptCommandProcessCwd(nextContextPath, "Prompt execution activation");
        verifyPromptCommandSessionTarget(
          plan.executionSessionFile,
          nextContextPath,
          ctx,
          "Prompt execution activation",
        );
      } catch (error) {
        throw attachPromptCommandErrorContext(error, ctx);
      }
      // REQ-276: lifecycle event contexts omit `switchSession()`, so only a
      // command-capable context may replace the persisted one; the command context
      // captured at dispatch stays authoritative for later closure restoration
      // (REQ-272, REQ-279).
      if (ctx !== undefined && typeof ctx.switchSession === "function") {
        writePersistedPromptCommandSessionContext(plan.executionSessionFile, ctx);
      }
    } else {
      const switchContext = resolvePromptCommandSwitchContext(plan, ctx);
      activeContext = switchContext.context ?? activeContext;
      activeContext = await switchPromptCommandSession(plan.executionSessionFile, switchContext.context);
      try {
        syncPromptCommandProcessCwd(nextContextPath, "Prompt execution activation");
        verifyPromptCommandSessionTarget(
          plan.executionSessionFile,
          nextContextPath,
          activeContext,
          "Prompt execution activation",
        );
      } catch (error) {
        throw attachPromptCommandErrorContext(error, activeContext);
      }
      if (activeContext !== undefined && typeof activeContext.switchSession === "function") {
        writePersistedPromptCommandSessionContext(plan.executionSessionFile, activeContext);
      }
    }
  } else {
    clearPersistedPromptCommandSessionContext();
  }
  setRuntimeContextPath(nextContextPath);
  setRuntimeWorktreePathState({
    worktreeDir: plan.worktreeDir,
    worktreePath: plan.worktreePath,
  });
  return activeContext;
}

/**
 * @brief Restores the original project base path before merge or session-closure return.
 * @details Switches the active session back to the original session file when worktree routing changed the cwd, re-aligns `process.cwd()` to `base-path`, verifies the restored session target, reuses the persisted replacement-session context when lifecycle handlers receive non-command contexts, tolerates the documented stale-extension-context error when the old replacement-session closure becomes invalid immediately after a successful restore, emits optional workflow restoration debug entries, and clears active worktree path facts before session closure continues. Runtime is dominated by the optional session switch and one optional cwd mutation. Side effects include active-session replacement, host-process cwd mutation, runtime-path state mutation, and optional workflow-debug writes.
 * @param[in] plan {PromptCommandExecutionPlan} Prompt execution plan whose original base should be restored.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Optional prompt-command context.
 * @param[in] debugOptions {PromptCommandDebugOptions | undefined} Optional prompt debug logging context.
 * @return {Promise<PromptCommandSessionContext | undefined>} Active prompt-command context after any required restoration switch.
 * @throws {ReqError} Throws when the session switch or cwd verification fails.
 * @satisfies REQ-208, REQ-209, REQ-245, REQ-257, REQ-272, REQ-276
 */
export async function restorePromptCommandExecution(
  plan: PromptCommandExecutionPlan,
  ctx?: PromptCommandSessionContext,
  debugOptions?: PromptCommandDebugOptions,
): Promise<PromptCommandSessionContext | undefined> {
  let activeContext = ctx;
  if (plan.worktreePath) {
    const switchContext = resolvePromptCommandSwitchContext(plan, ctx);
    activeContext = switchContext.context ?? activeContext;
    const workflowInput = {
      execution_session_file: plan.executionSessionFile,
      original_session_file: plan.originalSessionFile,
      base_path: plan.basePath,
      context_source: switchContext.source,
    };
    try {
      activeContext = await switchPromptCommandSession(plan.originalSessionFile, switchContext.context);
      syncPromptCommandProcessCwd(plan.basePath, "Prompt execution restoration");
      verifyPromptCommandSessionTarget(
        plan.originalSessionFile,
        plan.basePath,
        activeContext,
        "Prompt execution restoration",
      );
      if (debugOptions) {
        logDebugPromptWorkflowEvent(
          plan.basePath,
          debugOptions.config,
          debugOptions.workflowState,
          plan.promptName,
          "workflow_restore",
          workflowInput,
          { success: true, base_path: plan.basePath, context_source: switchContext.source },
        );
      }
    } catch (error) {
      if (debugOptions) {
        logDebugPromptWorkflowEvent(
          plan.basePath,
          debugOptions.config,
          debugOptions.workflowState,
          plan.promptName,
          "workflow_restore",
          workflowInput,
          { success: false, error: error instanceof Error ? error.message : String(error), context_source: switchContext.source },
          true,
        );
      }
      throw attachPromptCommandErrorContext(error, activeContext);
    }
  }
  if (activeContext !== undefined) {
    try {
      Reflect.set(activeContext, "cwd", plan.basePath);
    } catch (error) {
      if (!isPromptCommandStaleContextError(error)) {
        throw attachPromptCommandErrorContext(error, activeContext);
      }
    }
  }
  setRuntimeContextPath(plan.basePath);
  setRuntimeWorktreePathState({});
  clearPersistedPromptCommandSessionContext();
  return activeContext;
}

/**
 * @brief Re-points the pi CLI execution surfaces to the retained worktree after one fast-forward merge failure.
 * @details Switches the active session back to the retained execution-session file, re-aligns `process.cwd()` to the execution context path, verifies the restored session target, best-effort realigns the context `cwd` mirror while tolerating the documented stale-extension-context error, and restores the runtime context-path plus worktree facts so the user keeps working inside the retained worktree that still holds the unmerged branch. Every failure degrades into the returned diagnostic without throwing so the original fast-forward merge error stays the surfaced closure diagnostic. Runtime is dominated by one optional session switch plus one optional cwd mutation. Side effects include active-session replacement, host-process cwd mutation, runtime-path state mutation, and optional context-mirror mutation.
 * @param[in] plan {PromptCommandExecutionPlan} Prompt execution plan whose retained worktree receives the pi CLI execution surfaces.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Optional session-bound command context used for the worktree session switch.
 * @return {Promise<{ redirected: boolean; errorMessage?: string; activeContext?: PromptCommandSessionContext }>} Redirect outcome facts plus the last valid active prompt-command context; never throws.
 * @satisfies REQ-209, REQ-665
 * @note Complexity: dominated by one optional session switch.
 */
export async function redirectPromptCommandExecutionToRetainedWorktree(
  plan: PromptCommandExecutionPlan,
  ctx?: PromptCommandSessionContext,
): Promise<{
  redirected: boolean;
  errorMessage?: string;
  activeContext?: PromptCommandSessionContext;
}> {
  if (!plan.worktreePath || !plan.executionSessionFile) {
    return { redirected: false, activeContext: ctx };
  }
  try {
    const activeContext = await switchPromptCommandSession(plan.executionSessionFile, ctx);
    syncPromptCommandProcessCwd(plan.contextPath, "Merge-failure worktree redirect");
    verifyPromptCommandSessionTarget(
      plan.executionSessionFile,
      plan.contextPath,
      activeContext,
      "Merge-failure worktree redirect",
    );
    if (activeContext !== undefined) {
      try {
        Reflect.set(activeContext, "cwd", plan.contextPath);
      } catch (error) {
        if (!isPromptCommandStaleContextError(error)) {
          throw error;
        }
      }
    }
    setRuntimeContextPath(plan.contextPath);
    setRuntimeWorktreePathState({
      worktreeDir: plan.worktreeDir,
      worktreePath: plan.worktreePath,
    });
    return { redirected: true, activeContext };
  } catch (error) {
    return {
      redirected: false,
      errorMessage: error instanceof Error ? error.message : String(error),
      activeContext: (getPromptCommandErrorContext(error) ?? ctx) as PromptCommandSessionContext | undefined,
    };
  }
}

/**
 * @brief Aborts one prepared prompt-command execution before pi CLI takes ownership.
 * @details For a reused-worktree plan (REQ-828), keeps the current session anchored on the reused worktree without restoring the base session and without deleting the reused worktree because the worktree predates the aborted command. Otherwise restores the original session-backed cwd and deletes any created worktree plus branch when command-side preflight, prompt rendering, or prompt handoff fails before agent completion. Restoration failures are returned as structured cleanup errors so the original preflight failure is not masked. Runtime is dominated by the optional session switch plus git subprocess execution. Side effects include active-session replacement, optional worktree deletion, and optional debug-log writes.
 * @param[in] plan {PromptCommandExecutionPlan} Prepared prompt execution plan.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Optional prompt-command context.
 * @param[in] debugOptions {PromptCommandDebugOptions | undefined} Optional prompt debug logging context.
 * @return {Promise<{ cleanupSucceeded: boolean; errorMessage?: string; activeContext?: PromptCommandSessionContext }>} Abort-cleanup facts plus the last valid active prompt-command context.
 * @satisfies REQ-226, REQ-220, REQ-245, REQ-828
 */
export async function abortPromptCommandExecution(
  plan: PromptCommandExecutionPlan,
  ctx?: PromptCommandSessionContext,
  debugOptions?: PromptCommandDebugOptions,
): Promise<{
  cleanupSucceeded: boolean;
  errorMessage?: string;
  activeContext?: PromptCommandSessionContext;
}> {
  let activeContext = ctx;
  if (plan.reusedWorktree) {
    // REQ-828: the reused worktree predates this command; command-side failures keep
    // the current session anchored on it without restore or deletion.
    setRuntimeWorktreePathState({
      worktreeDir: plan.worktreeDir,
      worktreePath: plan.worktreePath,
    });
    return {
      cleanupSucceeded: true,
      activeContext,
    };
  }
  try {
    activeContext = await restorePromptCommandExecution(plan, ctx, debugOptions);
  } catch (error) {
    return {
      cleanupSucceeded: false,
      errorMessage: error instanceof Error ? error.message : String(error),
      activeContext: (getPromptCommandErrorContext(error) ?? activeContext) as PromptCommandSessionContext | undefined,
    };
  }
  if (!plan.worktreeDir || !plan.worktreeRootPath) {
    setRuntimeWorktreePathState({});
    return {
      cleanupSucceeded: true,
      activeContext,
    };
  }
  try {
    deletePromptWorktree(
      plan.basePath,
      plan.worktreeDir,
      plan.worktreeRootPath,
      plan.promptName,
      debugOptions,
      { expectedBranchName: plan.branchName },
    );
    setRuntimeWorktreePathState({});
    return {
      cleanupSucceeded: true,
      activeContext,
    };
  } catch (error) {
    return {
      cleanupSucceeded: false,
      errorMessage: error instanceof Error ? error.message : `ERROR: Unable to remove worktree or branch ${plan.worktreeDir}.`,
      activeContext,
    };
  }
}

/**
 * @brief Finalizes one matched successful worktree-backed prompt execution.
 * @details Re-verifies persisted execution-session metadata plus worktree artifacts, copies any execution-session transcript records missing from the original session file, restores the original session-backed `base-path`, executes the stash-assisted fast-forward merge sequence from `base-path`, deletes the worktree after merge success, re-points the pi CLI execution surfaces back to the retained worktree before returning when the fast-forward merge fails, and preserves the restored base session across closure failures. Closure intentionally treats `base-path` restoration as authoritative even when pi CLI has already started end-of-session session replacement or other housekeeping that moved the live runtime away from `worktree-path`. Runtime is dominated by session switching plus git subprocess execution. Side effects include session-file appends, active-session replacement, branch merges, stash-stack mutation, worktree deletion, and optional debug-log writes.
 * @param[in] plan {PromptCommandExecutionPlan} Prompt execution plan.
 * @param[in] ctx {PromptCommandSessionContext | undefined} Optional prompt-command context.
 * @param[in] debugOptions {PromptCommandDebugOptions | undefined} Optional prompt debug logging context.
 * @return {Promise<{ mergeAttempted: boolean; mergeSucceeded: boolean; cleanupSucceeded: boolean; errorMessage?: string; warningMessage?: string; redirectedToWorktree?: boolean; activeContext?: PromptCommandSessionContext }>} Finalization facts plus the last valid active prompt-command context.
 * @satisfies REQ-208, REQ-209, REQ-220, REQ-245, REQ-282, REQ-291, REQ-292, REQ-665
 */
export async function finalizePromptCommandExecution(
  plan: PromptCommandExecutionPlan,
  ctx?: PromptCommandSessionContext,
  debugOptions?: PromptCommandDebugOptions,
): Promise<{
  mergeAttempted: boolean;
  mergeSucceeded: boolean;
  cleanupSucceeded: boolean;
  stashRestoreFailed?: boolean;
  preservedStashOid?: string;
  errorMessage?: string;
  warningMessage?: string;
  redirectedToWorktree?: boolean;
  activeContext?: PromptCommandSessionContext;
}> {
  let activeContext = ctx;
  let verificationErrorMessage: string | undefined;
  try {
    const readOnlyViolation = verifyReadOnlyWorkflowIntegrity(plan, debugOptions?.config);
    if (readOnlyViolation !== undefined) {
      throw new ReqError(readOnlyViolation, 1);
    }
    verifyPromptCommandClosureArtifacts(plan, debugOptions?.config);
    if (plan.worktreePath && plan.worktreeDir && plan.worktreeRootPath) {
      preservePromptCommandExecutionTranscript(plan);
    }
  } catch (error) {
    verificationErrorMessage = error instanceof Error ? error.message : String(error);
  }
  if (!plan.worktreeDir || !plan.worktreeRootPath) {
    setRuntimeWorktreePathState({});
    if (verificationErrorMessage !== undefined) {
      return {
        mergeAttempted: false,
        mergeSucceeded: false,
        cleanupSucceeded: false,
        errorMessage: verificationErrorMessage,
        activeContext,
      };
    }
    return {
      mergeAttempted: false,
      mergeSucceeded: false,
      cleanupSucceeded: true,
      activeContext,
    };
  }
  if (verificationErrorMessage !== undefined) {
    return {
      mergeAttempted: false,
      mergeSucceeded: false,
      cleanupSucceeded: false,
      errorMessage: verificationErrorMessage,
      activeContext,
    };
  }
  try {
    activeContext = await restorePromptCommandExecution(plan, activeContext, debugOptions);
  } catch (error) {
    activeContext = (getPromptCommandErrorContext(error) ?? activeContext) as PromptCommandSessionContext | undefined;
    return {
      mergeAttempted: false,
      mergeSucceeded: false,
      cleanupSucceeded: false,
      errorMessage: error instanceof Error ? error.message : String(error),
      activeContext,
    };
  }
  const mergeFinalization = finalizePromptCommandMerge(plan, debugOptions);
  if (!mergeFinalization.mergeSucceeded) {
    let redirectedToWorktree = false;
    if (mergeFinalization.mergeAttempted) {
      const redirect = await redirectPromptCommandExecutionToRetainedWorktree(plan, activeContext);
      redirectedToWorktree = redirect.redirected;
      activeContext = redirect.activeContext ?? activeContext;
    }
    return {
      mergeAttempted: mergeFinalization.mergeAttempted,
      mergeSucceeded: false,
      cleanupSucceeded: true,
      stashRestoreFailed: mergeFinalization.stashRestoreFailed,
      preservedStashOid: mergeFinalization.preservedStashOid,
      errorMessage: mergeFinalization.errorMessage,
      warningMessage: mergeFinalization.warningMessage,
      redirectedToWorktree,
      activeContext,
    };
  }
  if (mergeFinalization.stashRestoreFailed) {
    // Merge SUCCEEDED, stash restore failed: report mergeSucceeded: true + preservedStashOid clearly!
    return {
      mergeAttempted: mergeFinalization.mergeAttempted,
      mergeSucceeded: true,
      cleanupSucceeded: true,
      stashRestoreFailed: true,
      preservedStashOid: mergeFinalization.preservedStashOid,
      errorMessage: mergeFinalization.errorMessage,
      warningMessage: mergeFinalization.warningMessage,
      activeContext,
    };
  }
  try {
    deletePromptWorktree(
      plan.basePath,
      plan.worktreeDir,
      plan.worktreeRootPath,
      plan.promptName,
      debugOptions,
      { expectedBranchName: plan.branchName },
    );
  } catch (error) {
    return {
      mergeAttempted: mergeFinalization.mergeAttempted,
      mergeSucceeded: true,
      cleanupSucceeded: false,
      errorMessage: error instanceof Error ? error.message : `ERROR: Unable to remove worktree or branch ${plan.worktreeDir}.`,
      warningMessage: mergeFinalization.warningMessage,
      activeContext,
    };
  }
  return {
    mergeAttempted: mergeFinalization.mergeAttempted,
    mergeSucceeded: true,
    cleanupSucceeded: true,
    warningMessage: mergeFinalization.warningMessage,
    activeContext,
  };
}

/**
 * @brief Maps one `agent_end` payload into the canonical prompt-worktree finalization outcome.
 * @details Delegates to the shared notification outcome classifier so worktree merge and fork-session retention decisions stay aligned with prompt-end notification routing. Runtime is O(m) in assistant message count. No external state is mutated.
 * @param[in] event {Pick<import("@earendil-works/pi-coding-agent").AgentEndEvent, "messages">} Agent-end payload subset.
 * @return {PiNotifyOutcome} Canonical prompt-end outcome.
 */
export function classifyPromptCommandOutcome(
  event: Pick<import("@earendil-works/pi-coding-agent").AgentEndEvent, "messages">,
): PiNotifyOutcome {
  return classifyPiNotifyOutcome(event);
}

/**
 * @brief Represents one inspected final-output gate of a terminal prompt-orchestration run.
 * @details Discriminates the merge-gating facts recovered from the final agent output: `ok` for one valid final-output JSON carrying `result` `ok`, `error` for one valid final-output JSON carrying `result` `error`, and `invalid` for empty output or any output violating the final-output JSON contract. The alias is compile-time only and introduces no runtime cost.
 * @satisfies REQ-584, REQ-585, REQ-586, REQ-587, REQ-588, REQ-589
 */
export type PromptCommandStatusMarker = "ok" | "error" | "invalid";

/**
 * @brief Resolves the merge gate for one terminal prompt-orchestration run.
 * @details Classifies empty or whitespace-only inspected assistant output as `invalid` (never merge-eligible), and otherwise consumes the supplied final-output parse, mapping `result` `ok` to the merge-eligible `ok` gate, `result` `error` to the `error` gate, and every invalid parse to the `invalid` gate. Runtime is O(n) in output length when the parse is supplied lazily. No external state is mutated.
 * @param[in] agentOutputText {string} Concatenated text content blocks of the final assistant message.
 * @param[in] finalOutput {AgentFinalOutputParse} Precomputed parse of `agentOutputText`; defaults to one fresh `parseAgentFinalOutput(...)` call so single-argument callers parse on demand.
 * @return {PromptCommandStatusMarker} Merge gate marker; only `ok` permits merge and worktree deletion.
 * @satisfies REQ-584, REQ-585, REQ-586, REQ-587, REQ-588, REQ-589
 */
export function resolvePromptCommandMergeGate(
  agentOutputText: string,
  finalOutput: AgentFinalOutputParse = parseAgentFinalOutput(agentOutputText),
): PromptCommandStatusMarker {
  if (agentOutputText.trim().length === 0) {
    return "invalid";
  }
  if (!finalOutput.ok) {
    return "invalid";
  }
  return finalOutput.report.result;
}
