/**
 * @file
 * @brief Persists prompt-command runtime state across session rebinding.
 * @details Stores the current prompt-orchestration workflow state, the pending or active execution plan, and the latest reusable command-capable replacement-session context on `globalThis` so slash-command worktree handoff survives pi session replacement in the same host process. Runtime is O(1). Side effects are limited to process-scoped state mutation.
 */

import path from "node:path";
import type { AgentFinalOutputReport } from "./agent-final-output.js";
import type { PiNotifyOutcome } from "./pi-notify.js";
import type {
  PromptCommandExecutionPlan,
  PromptCommandStatusMarker,
} from "./prompt-command-runtime.js";

/**
 * @brief Represents the workflow-state domain persisted across session rebinding.
 * @details Mirrors the prompt-orchestration states used by the status controller, including the `done` and `warning` terminal states, so the process-scoped store can remain independent from module-local controller instances. The alias is compile-time only and introduces no runtime cost.
 */
export type PromptCommandRuntimeWorkflowState = "idle" | "checking" | "running" | "merging" | "done" | "warning" | "error";

/**
 * @brief Stores the prompt-command facts persisted across extension rebinding.
 * @details Tracks the current workflow state, the active orchestration request token, plus the pending or active execution plan keyed implicitly by the surviving pi host process. The interface is compile-time only and introduces no runtime cost.
 */
export interface PersistedPromptCommandRuntimeState {
  workflowState: PromptCommandRuntimeWorkflowState;
  workflowRequest: string | undefined;
  pendingPromptRequest: PromptCommandExecutionPlan | undefined;
  activePromptRequest: PromptCommandExecutionPlan | undefined;
}

/**
 * @brief Describes the reusable command-capable session context persisted for prompt closure.
 * @details Mirrors the minimal `ExtensionCommandContext` surface needed after prompt activation so lifecycle handlers can continue switching sessions, reading session facts, and delivering messages even when later pi lifecycle event contexts are non-command instances. The interface is compile-time only and introduces no runtime cost.
 */
export interface PersistedPromptCommandSessionContext {
  cwd?: string;
  switchSession?: (
    sessionPath: string,
    options?: any,
  ) => Promise<{ cancelled?: boolean } | void> | { cancelled?: boolean } | void;
  sendUserMessage?: (
    content: any,
    options?: any,
  ) => Promise<void> | void;
  sessionManager?: {
    getBranch?: () => any[];
    getCwd?: () => string;
    getSessionDir?: () => string | undefined;
    getSessionFile?: () => string | undefined;
  };
}

/**
 * @brief Defines the global property used for prompt-command runtime persistence.
 * @details The property lives on `globalThis` because pi tears down and reloads extension modules on session switches while the host process persists. Access complexity is O(1).
 */
const PI_USEREQ_PROMPT_COMMAND_STATE_KEY = "__piUsereqPromptCommandRuntimeState";

/**
 * @brief Defines the global property used for reusable prompt command-context persistence.
 * @details The property stores the latest execution-session file plus its matching command-capable context so closure handling can reuse that context after the active extension runtime is rebound. Access complexity is O(1).
 */
const PI_USEREQ_PROMPT_COMMAND_CONTEXT_KEY = "__piUsereqPromptCommandSessionContextState";

/**
 * @brief Returns the process-scoped prompt-command persistence store.
 * @details Lazily initializes one mutable record that survives extension rebinds in the same pi host process. Runtime is O(1). Side effect: initializes process-scoped state on first access.
 * @return {PersistedPromptCommandRuntimeState} Mutable persistence record.
 */
function getPersistedPromptCommandRuntimeStateStore(): PersistedPromptCommandRuntimeState {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPromptCommandRuntimeState?: PersistedPromptCommandRuntimeState;
  };
  globalState[PI_USEREQ_PROMPT_COMMAND_STATE_KEY] ??= {
    workflowState: "idle",
    workflowRequest: undefined,
    pendingPromptRequest: undefined,
    activePromptRequest: undefined,
  };
  return globalState[PI_USEREQ_PROMPT_COMMAND_STATE_KEY]!;
}

/**
 * @brief Returns the process-scoped reusable prompt command-context store.
 * @details Lazily initializes one mutable record that survives extension rebinds in the same pi host process and tracks which execution-session file owns the stored command-capable context. Runtime is O(1). Side effect: initializes process-scoped state on first access.
 * @return {{ executionSessionFile: string | undefined; sessionContext: PersistedPromptCommandSessionContext | undefined }} Mutable reusable-context record.
 */
function getPersistedPromptCommandSessionContextStore(): {
  executionSessionFile: string | undefined;
  sessionContext: PersistedPromptCommandSessionContext | undefined;
} {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPromptCommandSessionContextState?: {
      executionSessionFile: string | undefined;
      sessionContext: PersistedPromptCommandSessionContext | undefined;
    };
  };
  globalState[PI_USEREQ_PROMPT_COMMAND_CONTEXT_KEY] ??= {
    executionSessionFile: undefined,
    sessionContext: undefined,
  };
  return globalState[PI_USEREQ_PROMPT_COMMAND_CONTEXT_KEY]!;
}

/**
 * @brief Returns a snapshot of the persisted prompt-command runtime state.
 * @details Copies the process-scoped workflow state, active request token, and request references into one detached object so callers can reason about the current persistence payload without mutating it accidentally. Runtime is O(1). No external state is mutated.
 * @return {PersistedPromptCommandRuntimeState} Current persisted snapshot.
 */
export function readPersistedPromptCommandRuntimeState(): PersistedPromptCommandRuntimeState {
  const store = getPersistedPromptCommandRuntimeStateStore();
  return {
    workflowState: store.workflowState,
    workflowRequest: store.workflowRequest,
    pendingPromptRequest: store.pendingPromptRequest,
    activePromptRequest: store.activePromptRequest,
  };
}

/**
 * @brief Replaces the persisted prompt-command runtime state.
 * @details Writes the supplied workflow state, active request token, and execution-plan references into the process-scoped store so later extension instances can recover prompt orchestration after a session switch. Runtime is O(1). Side effect: mutates process-scoped state.
 * @param[in] state {PersistedPromptCommandRuntimeState} Replacement persisted state.
 * @return {void} No return value.
 */
export function writePersistedPromptCommandRuntimeState(
  state: PersistedPromptCommandRuntimeState,
): void {
  const store = getPersistedPromptCommandRuntimeStateStore();
  store.workflowState = state.workflowState;
  store.workflowRequest = state.workflowRequest;
  store.pendingPromptRequest = state.pendingPromptRequest;
  store.activePromptRequest = state.activePromptRequest;
}

/**
 * @brief Clears the persisted prompt-command runtime state.
 * @details Resets the process-scoped workflow state to `idle`, clears the active request token, and removes both request references so future extension instances do not inherit stale prompt orchestration. Runtime is O(1). Side effect: mutates process-scoped state.
 * @return {void} No return value.
 */
export function clearPersistedPromptCommandRuntimeState(): void {
  writePersistedPromptCommandRuntimeState({
    workflowState: "idle",
    workflowRequest: undefined,
    pendingPromptRequest: undefined,
    activePromptRequest: undefined,
  });
  clearPersistedPromptCommandSessionContext();
}

/**
 * @brief Replaces the reusable prompt command-capable session context.
 * @details Associates the supplied command-capable context with one execution-session file so later lifecycle handlers can recover it after pi rebinds the active extension runtime. Runtime is O(1). Side effect: mutates process-scoped state.
 * @param[in] executionSessionFile {string} Execution-session file that owns the context.
 * @param[in] sessionContext {PersistedPromptCommandSessionContext | undefined} Replacement command-capable context.
 * @return {void} No return value.
 */
export function writePersistedPromptCommandSessionContext(
  executionSessionFile: string,
  sessionContext: PersistedPromptCommandSessionContext | undefined,
): void {
  const store = getPersistedPromptCommandSessionContextStore();
  store.executionSessionFile = path.resolve(executionSessionFile);
  store.sessionContext = sessionContext;
}

/**
 * @brief Clears the reusable prompt command-capable session context.
 * @details Removes the stored execution-session file and context reference so future closure handling cannot reuse stale command objects after prompt orchestration finishes. Runtime is O(1). Side effect: mutates process-scoped state.
 * @return {void} No return value.
 */
export function clearPersistedPromptCommandSessionContext(): void {
  const store = getPersistedPromptCommandSessionContextStore();
  store.executionSessionFile = undefined;
  store.sessionContext = undefined;
}

/**
 * @brief Restores the reusable prompt command-capable session context for one execution-session file.
 * @details Returns the stored command-capable context only when the supplied execution-session file matches the latest stored execution-session file. Runtime is O(1). No external state is mutated.
 * @param[in] executionSessionFile {string | undefined} Candidate execution-session file.
 * @return {PersistedPromptCommandSessionContext | undefined} Matching stored context or `undefined` when unavailable.
 */
export function readPersistedPromptCommandSessionContext(
  executionSessionFile: string | undefined,
): PersistedPromptCommandSessionContext | undefined {
  if (typeof executionSessionFile !== "string" || executionSessionFile === "") {
    return undefined;
  }
  const store = getPersistedPromptCommandSessionContextStore();
  return typeof store.executionSessionFile === "string"
    && path.resolve(store.executionSessionFile) === path.resolve(executionSessionFile)
    ? store.sessionContext
    : undefined;
}

/**
 * @brief Restores persisted prompt-command runtime state for one active session file.
 * @details Returns the persisted workflow state plus execution-plan references only when the supplied session file matches the persisted execution-session file of the pending or active plan. Runtime is O(1). No external state is mutated.
 * @param[in] sessionFile {string | undefined} Current active session file.
 * @return {PersistedPromptCommandRuntimeState | undefined} Matching persisted state or `undefined` when no persisted plan targets the supplied session.
 */
export function restorePersistedPromptCommandRuntimeStateForSession(
  sessionFile: string | undefined,
): PersistedPromptCommandRuntimeState | undefined {
  if (typeof sessionFile !== "string" || sessionFile === "") {
    return undefined;
  }
  const normalizedSessionFile = path.resolve(sessionFile);
  const persistedState = readPersistedPromptCommandRuntimeState();
  const pendingExecutionSessionFile = persistedState.pendingPromptRequest?.executionSessionFile;
  if (typeof pendingExecutionSessionFile === "string" && path.resolve(pendingExecutionSessionFile) === normalizedSessionFile) {
    return persistedState;
  }
  const activeExecutionSessionFile = persistedState.activePromptRequest?.executionSessionFile;
  if (typeof activeExecutionSessionFile === "string" && path.resolve(activeExecutionSessionFile) === normalizedSessionFile) {
    return persistedState;
  }
  return undefined;
}

/**
 * @brief Reads the persisted terminal workflow state plus active request token across extension rebinding.
 * @details Returns the persisted workflow state and request token only when the state is one of the terminal `done`, `warning`, or `error` states, so `session_start` reasons that are not `idle` reset boundaries can keep the last orchestration outcome visible without reviving stale in-flight state. Runtime is O(1). No external state is mutated.
 * @return {{ workflowState: PromptCommandRuntimeWorkflowState; workflowRequest: string | undefined } | undefined} Terminal persisted facts, or `undefined` when the persisted state is not terminal.
 * @satisfies REQ-629, REQ-637
 */
export function readPersistedPromptCommandTerminalState():
  | { workflowState: PromptCommandRuntimeWorkflowState; workflowRequest: string | undefined }
  | undefined {
  const persistedState = readPersistedPromptCommandRuntimeState();
  if (
    persistedState.workflowState !== "done"
    && persistedState.workflowState !== "warning"
    && persistedState.workflowState !== "error"
  ) {
    return undefined;
  }
  return {
    workflowState: persistedState.workflowState,
    workflowRequest: persistedState.workflowRequest,
  };
}

/**
 * @brief Describes the terminal candidate facts recorded at one `agent_end` event.
 * @details Stores the ended run outcome, the inspected merge-gate marker, the blocked-gate diagnostic, the parsed final-output report, and the strict last-assistant-message output text feeding `%%OUTPUT%%` substitution. Every `agent_end` of one prompt orchestration overwrites the candidate; the terminal agent event (`agent_settled` on hosts emitting it) consumes exactly this record because that event carries no messages payload. Compile-time only and introduces no runtime cost.
 * @satisfies REQ-882, REQ-883
 */
export interface PromptTerminalCandidate {
  /** Terminal outcome of the recorded `agent_end` event. */
  outcome: PiNotifyOutcome;
  /** Inspected merge-gate marker of the recorded `agent_end` event. */
  statusMarker: PromptCommandStatusMarker;
  /** Blocked-gate diagnostic recorded for non-`ok` markers; `undefined` for the `ok` marker. */
  blockedMessage: string | undefined;
  /** Parsed final-output report of the recorded terminal output; `undefined` for invalid parses. */
  report: AgentFinalOutputReport | undefined;
  /** Concatenated `type === "text"` blocks of the last assistant message in the recorded `agent_end` payload. */
  outputText: string;
}

/**
 * @brief Describes the terminal candidate facts persisted across extension rebinding.
 * @details Extends the terminal candidate with the owning execution-session file so one rebound extension runtime whose in-memory controller lost the `pendingFinalization*` fields can still determine the terminal prompt-orchestration outcome and dispatch prompt-end effects at `agent_settled`. The interface is compile-time only and introduces no runtime cost.
 * @satisfies REQ-463, REQ-464, REQ-882
 */
export interface PersistedPromptCommandFinalizationSnapshot extends PromptTerminalCandidate {
  /** Execution-session file whose active prompt run owns the recorded terminal facts. */
  executionSessionFile: string;
  /** Unique run identifier binding the terminal snapshot to one specific prompt execution. */
  runId?: string;
}

/**
 * @brief Defines the global property used for deferred finalization persistence.
 * @details The property lives on `globalThis` because `agent_settled` carries no messages payload, so the terminal facts recorded at the final `agent_end` must survive an extension rebind in the same pi host process to remain consumable at settlement. Access complexity is O(1).
 */
const PI_USEREQ_PROMPT_COMMAND_FINALIZATION_KEY = "__piUsereqPromptCommandFinalizationSnapshot";

/**
 * @brief Returns the process-scoped deferred finalization snapshot store.
 * @details Lazily exposes one `globalThis` record holding at most the latest `agent_end` terminal candidate because only one prompt orchestration can be in flight per pi host process. Runtime is O(1). Side effect: initializes process-scoped state on first access.
 * @return {PersistedPromptCommandFinalizationSnapshot | undefined} Mutable snapshot record, or `undefined` when no snapshot is stored.
 */
function getPersistedPromptCommandFinalizationStore(): PersistedPromptCommandFinalizationSnapshot | undefined {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPromptCommandFinalizationSnapshot?: PersistedPromptCommandFinalizationSnapshot | undefined;
  };
  return globalState[PI_USEREQ_PROMPT_COMMAND_FINALIZATION_KEY];
}

/**
 * @brief Records the terminal candidate facts of the latest `agent_end` event.
 * @details Writes the supplied snapshot into the process-scoped store, resolving the owning execution-session file to an absolute path so one rebound runtime can match the snapshot identity against its restored active prompt request. Called on the settle-deferred path of every active prompt run where the terminal workflow-state transition belongs to `agent_settled`. Runtime is O(p) in path length. Side effect: mutates process-scoped state.
 * @param[in] snapshot {PersistedPromptCommandFinalizationSnapshot} Terminal candidate facts recorded at the latest `agent_end` of one prompt orchestration.
 * @return {void} No return value.
 * @satisfies REQ-463, REQ-464, REQ-882
 */
export function writePersistedPromptCommandFinalizationSnapshot(
  snapshot: PersistedPromptCommandFinalizationSnapshot,
): void {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPromptCommandFinalizationSnapshot?: PersistedPromptCommandFinalizationSnapshot | undefined;
  };
  globalState[PI_USEREQ_PROMPT_COMMAND_FINALIZATION_KEY] = {
    ...snapshot,
    executionSessionFile: path.resolve(snapshot.executionSessionFile),
  };
}

/**
 * @brief Reads the persisted finalization snapshot owned by one execution-session file.
 * @details Returns the stored snapshot only when the supplied execution-session file resolves to the same absolute path as the stored owner, so stale snapshots of earlier orchestrations can never leak into a later `agent_settled` handling. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] executionSessionFile {string | undefined} Candidate execution-session file of the restored active prompt request.
 * @return {PersistedPromptCommandFinalizationSnapshot | undefined} Matching snapshot, or `undefined` when none is stored or the identity does not match.
 * @satisfies REQ-463, REQ-464, REQ-882
 */
export function readPersistedPromptCommandFinalizationSnapshot(
  executionSessionFile: string | undefined,
): PersistedPromptCommandFinalizationSnapshot | undefined {
  if (typeof executionSessionFile !== "string" || executionSessionFile === "") {
    return undefined;
  }
  const snapshot = getPersistedPromptCommandFinalizationStore();
  return snapshot !== undefined
    && path.resolve(snapshot.executionSessionFile) === path.resolve(executionSessionFile)
    ? snapshot
    : undefined;
}

/**
 * @brief Clears the persisted deferred finalization snapshot.
 * @details Removes the stored terminal candidate so a later `agent_settled` event can never adopt a finalized orchestration's outcome; every path that clears the in-memory `pendingFinalization*` fields or crosses an idle-reset boundary must clear this snapshot too. Runtime is O(1). Side effect: mutates process-scoped state.
 * @return {void} No return value.
 * @satisfies REQ-882
 */
export function clearPersistedPromptCommandFinalizationSnapshot(): void {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPromptCommandFinalizationSnapshot?: PersistedPromptCommandFinalizationSnapshot | undefined;
  };
  globalState[PI_USEREQ_PROMPT_COMMAND_FINALIZATION_KEY] = undefined;
}

/**
 * @brief Describes the loosely-typed extension-api surface persisted for model re-application.
 * @details Stores only the session-scoped model appliers plus thinking-level probe needed to re-apply one captured selection after session replacement. The structural shape avoids importing concrete pi SDK types into this process-scoped module. The interface is compile-time only and introduces no runtime cost.
 * @satisfies REQ-367, REQ-368, REQ-369
 */
export interface PersistedPromptCommandRuntimeApi {
  setModel?: (model: unknown) => unknown;
  setThinkingLevel?: (level: unknown) => unknown;
  getThinkingLevel?: () => unknown;
}

/**
 * @brief Defines the global property used for latest live extension-api persistence.
 * @details The property lives on `globalThis` because pi invalidates the extension api captured by one session's extension instance whenever that session is replaced and reloads the extension against the replacement session while the host process persists. Access complexity is O(1).
 */
const PI_USEREQ_PROMPT_COMMAND_RUNTIME_API_KEY = "__piUsereqPromptCommandRuntimeApi";

/**
 * @brief Writes the latest live extension api into process-scoped persistence.
 * @details Replaces the stored loosely-typed model-api surface so model re-application helpers always bind to the extension instance of the currently active session runner and never to an api invalidated by session replacement. Runtime is O(1). Side effect: mutates process-scoped state.
 * @param[in] runtimeApi {PersistedPromptCommandRuntimeApi | undefined} Latest extension-api surface written at extension bind time, or undefined to clear the stored surface.
 * @return {void} No return value.
 * @satisfies REQ-367, REQ-368, REQ-369
 */
export function writePersistedPromptCommandRuntimeApi(
  runtimeApi: PersistedPromptCommandRuntimeApi | undefined,
): void {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPromptCommandRuntimeApi?: PersistedPromptCommandRuntimeApi | undefined;
  };
  globalState[PI_USEREQ_PROMPT_COMMAND_RUNTIME_API_KEY] = runtimeApi;
}

/**
 * @brief Reads the latest live extension api from process-scoped persistence.
 * @details Returns the extension-api surface written by the most recent extension bind so post-switch model re-application uses a session-scoped api that remains valid after session replacement, returning undefined so callers degrade to their own captured api. Runtime is O(1). No external state is mutated.
 * @return {PersistedPromptCommandRuntimeApi | undefined} Latest stored extension-api surface, or undefined when no extension has bound in this process.
 * @satisfies REQ-367, REQ-368, REQ-369
 */
export function readPersistedPromptCommandRuntimeApi(): PersistedPromptCommandRuntimeApi | undefined {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPromptCommandRuntimeApi?: PersistedPromptCommandRuntimeApi | undefined;
  };
  return globalState[PI_USEREQ_PROMPT_COMMAND_RUNTIME_API_KEY];
}

const PI_USEREQ_JSON_REPAIR_ATTEMPTS_KEY = "__piUsereqPromptJsonRepairAttempts";

function getPromptJsonRepairAttemptsStore(): Map<string, number> {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqPromptJsonRepairAttempts?: Map<string, number>;
  };
  globalState[PI_USEREQ_JSON_REPAIR_ATTEMPTS_KEY] ??= new Map<string, number>();
  return globalState[PI_USEREQ_JSON_REPAIR_ATTEMPTS_KEY]!;
}

/**
 * @brief Reads the process-scoped automatic JSON-repair attempt count for one prompt run key.
 * @details Persists on `globalThis` so bounded repair limits survive extension rebinds. Runtime is O(1).
 * @param[in] key {string} Stable execution-run key.
 * @return {number} Recorded repair attempts (`0` when absent).
 * @satisfies REQ-974
 */
export function readPromptJsonRepairAttempts(key: string): number {
  return getPromptJsonRepairAttemptsStore().get(key) ?? 0;
}

/**
 * @brief Increments and returns the process-scoped JSON-repair attempt count for one prompt run key.
 * @details Persists on `globalThis` so bounded repair limits survive extension rebinds. Runtime is O(1).
 * @param[in] key {string} Stable execution-run key.
 * @return {number} Updated repair attempt count.
 * @satisfies REQ-974
 */
export function incrementPromptJsonRepairAttempts(key: string): number {
  const store = getPromptJsonRepairAttemptsStore();
  const next = (store.get(key) ?? 0) + 1;
  store.set(key, next);
  return next;
}

/**
 * @brief Clears process-scoped automatic JSON-repair attempt tracking for one key or all keys.
 * @param[in] key {string | undefined} Specific run key to clear, or undefined to clear all entries.
 * @return {void} No return value.
 * @satisfies REQ-974
 */
export function clearPromptJsonRepairAttempts(key?: string): void {
  const store = getPromptJsonRepairAttemptsStore();
  if (key === undefined) {
    store.clear();
    return;
  }
  store.delete(key);
}

/**
 * @brief Tracks reusable LLM prompt-context provenance decoupled from native-command `done` workflow state.
 * @details Records the canonical project path, session identity, prompt profile, docs configuration key, SHA-256 docs content fingerprint, and session compaction count so `continue` flows re-inject changed docs or fall back to `new` after native commands, renumbering, external same-length edits, session switches, or compaction.
 * @satisfies REQ-329, REQ-649, REQ-652
 */
export interface ReusablePromptContextState {
  hasReusablePromptContext: boolean;
  projectPath: string;
  sessionId: string;
  profile: string;
  docsConfigKey: string;
  docsFingerprint: Record<string, string>;
  compactionCount: number;
}

const PI_USEREQ_REUSABLE_PROMPT_CONTEXT_KEY = "__piUsereqReusablePromptContextState";

/**
 * @brief Reads the process-scoped reusable LLM prompt context state.
 * @return {ReusablePromptContextState | undefined} Detached snapshot or `undefined` when no reusable prompt context exists.
 * @satisfies REQ-649, REQ-652
 */
export function readReusablePromptContextState(): ReusablePromptContextState | undefined {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqReusablePromptContextState?: ReusablePromptContextState | undefined;
  };
  const current = globalState[PI_USEREQ_REUSABLE_PROMPT_CONTEXT_KEY];
  if (current === undefined) {
    return undefined;
  }
  return {
    ...current,
    docsFingerprint: { ...current.docsFingerprint },
  };
}

/**
 * @brief Persists the reusable LLM prompt context state after an actual LLM prompt execution.
 * @param[in] state {ReusablePromptContextState} Bound prompt context metadata and doc content hashes.
 * @return {void} No return value.
 * @satisfies REQ-649, REQ-652
 */
export function writeReusablePromptContextState(state: ReusablePromptContextState): void {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqReusablePromptContextState?: ReusablePromptContextState | undefined;
  };
  globalState[PI_USEREQ_REUSABLE_PROMPT_CONTEXT_KEY] = {
    ...state,
    projectPath: path.resolve(state.projectPath),
    docsFingerprint: { ...state.docsFingerprint },
  };
}

/**
 * @brief Clears the process-scoped reusable LLM prompt context state.
 * @details Called on `startup|reload|new` boundaries, `/req-wtd`, compaction, or recovery so the next prompt command starts cleanly as `new`.
 * @return {void} No return value.
 * @satisfies REQ-649, REQ-652
 */
export function clearReusablePromptContextState(): void {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqReusablePromptContextState?: ReusablePromptContextState | undefined;
  };
  globalState[PI_USEREQ_REUSABLE_PROMPT_CONTEXT_KEY] = undefined;
}

const PI_USEREQ_CONSUMED_TERMINAL_RUNS_KEY = "__piUsereqConsumedTerminalRunIds";
const MAX_CONSUMED_TERMINAL_RUN_IDS = 128;

function getConsumedTerminalRunIdsStore(): Set<string> {
  const globalState = globalThis as typeof globalThis & {
    __piUsereqConsumedTerminalRunIds?: Set<string>;
  };
  globalState[PI_USEREQ_CONSUMED_TERMINAL_RUNS_KEY] ??= new Set<string>();
  return globalState[PI_USEREQ_CONSUMED_TERMINAL_RUNS_KEY]!;
}

/**
 * @brief Checks whether a prompt execution runId has already consumed its terminal lifecycle event.
 * @param[in] runId {string | undefined} Unique prompt run identifier.
 * @return {boolean} `true` when already finalized/consumed; `false` otherwise.
 * @satisfies REQ-948
 */
export function hasConsumedTerminalRun(runId: string | undefined): boolean {
  if (typeof runId !== "string" || runId.length === 0) {
    return false;
  }
  return getConsumedTerminalRunIdsStore().has(runId);
}

/**
 * @brief Marks a prompt execution runId as terminally consumed across extension rebinds.
 * @param[in] runId {string | undefined} Unique prompt run identifier.
 * @return {void} No return value.
 * @satisfies REQ-948
 */
export function markTerminalRunConsumed(runId: string | undefined): void {
  if (typeof runId !== "string" || runId.length === 0) {
    return;
  }
  const store = getConsumedTerminalRunIdsStore();
  if (store.size >= MAX_CONSUMED_TERMINAL_RUN_IDS) {
    const oldest = store.values().next().value;
    if (oldest !== undefined) {
      store.delete(oldest);
    }
  }
  store.add(runId);
}

/**
 * @brief Clears consumed terminal run tracking (used at startup/reload reset and tests).
 * @return {void} No return value.
 * @satisfies REQ-948
 */
export function clearConsumedTerminalRuns(): void {
  getConsumedTerminalRunIdsStore().clear();
}
