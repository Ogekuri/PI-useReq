/**
 * @file
 * @brief Computes pure, side-effect-free decision plans for prompt-orchestration closure.
 * @details Extracts terminal candidate construction, `agent_end` routing and JSON-repair eligibility, `agent_settled` outcome resolution and routing, orchestration finalization branching, non-worktree post-restore planning, and matched-success worktree finalization classification out of `src/index.ts`. Keeps `statusController` as the single source of truth without introducing a parallel state machine: callers pass current facts and execute the returned typed effect plans. Runtime of every helper is O(1) or O(n) in diagnostic length. Side effects: none (pure module).
 */

import type { AgentFinalOutputParse } from "./agent-final-output.js";
import type { PiNotifyOutcome } from "./pi-notify.js";
import {
  PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE,
  type PromptCommandExecutionPlan,
  type PromptCommandStatusMarker,
} from "./prompt-command-runtime.js";
import type { PromptTerminalCandidate } from "./prompt-command-state.js";

/**
 * @brief Maximum number of automatic JSON-repair follow-up turns permitted per prompt run.
 * @details Bounds automatic final-output JSON recovery to at most one follow-up turn per orchestration run so invalid assistant outputs never loop indefinitely. Complexity: O(1). Side effects: none.
 * @satisfies REQ-974
 */
export const MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS = 1;

/**
 * @brief Describes the pure inputs required to route one `agent_end` lifecycle event.
 * @details Captures configuration presence, prompt-request ownership, host `agent_settled` capability, and ended-orchestration elapsed availability without referencing mutable controller instances. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface AgentEndRoutingInput {
  hasConfig: boolean;
  hasActivePromptRequest: boolean;
  activeRunBelongsToPrompt: boolean;
  agentSettledEventSupported: boolean;
  hasEndedOrchestrationElapsedMs: boolean;
}

/**
 * @brief Describes the immediate notification and prompt-closure routing decision for one `agent_end` event.
 * @details Separates `agent_settled` deferral, immediate legacy/unassociated notification dispatch, request-scoped notification payload inclusion, and prompt-closure processing eligibility. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface AgentEndRoutingDecision {
  deferTerminalOutcomeToSettle: boolean;
  dispatchImmediateNotifyEffects: boolean;
  includePromptRequestInImmediateNotify: boolean;
  processPromptClosure: boolean;
}

/**
 * @brief Describes the inputs required to check automatic JSON-repair follow-up eligibility.
 * @details Combines the classified run outcome, inspected merge-gate marker, per-run attempt counters, and host `sendUserMessage` availability. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface PromptJsonRepairEligibilityInput {
  outcome: PiNotifyOutcome;
  statusMarker: PromptCommandStatusMarker;
  priorAttempts: number;
  maxAttempts: number;
  hasSendUserMessage: boolean;
}

/**
 * @brief Describes the post-repair action to perform for an owned prompt run at `agent_end`.
 * @details Distinguishes recording a settle-deferred candidate on `agent_settled`-capable hosts, finalizing directly on legacy hosts, and deferring legacy finalization while waiting for a dispatched JSON-repair follow-up turn. Complexity: O(1). Side effects: none (compile-time type).
 */
export type AgentEndClosureAction =
  | { kind: "record_candidate" }
  | { kind: "finalize_immediately"; transitionThroughMerging: false }
  | { kind: "wait_for_json_repair" };

/**
 * @brief Describes the inputs required to resolve the post-repair `agent_end` closure action.
 * @details Carries run outcome, merge-gate marker, worktree presence, settle-deferral mode, and whether a JSON-repair follow-up turn was actually dispatched. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface AgentEndClosureActionInput {
  outcome: PiNotifyOutcome;
  statusMarker: PromptCommandStatusMarker;
  worktreeBacked: boolean;
  deferTerminalOutcomeToSettle: boolean;
  dispatchedJsonRepair: boolean;
}

/**
 * @brief Describes the resolved `agent_end` closure action plus matched-success debug flag.
 * @details Pairs the matched-success telemetry boolean with the exact post-repair action consumed by `handleExtensionStatusEvent(...)`. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface AgentEndClosureActionDecision {
  shouldFinalizeMatchedSuccess: boolean;
  action: AgentEndClosureAction;
}

/**
 * @brief Describes the inputs required to route one `agent_settled` lifecycle event.
 * @details Supplies active prompt-request presence, optional in-memory candidate, optional persisted rebind-recovery candidate, and the raw `agent_settled` event payload. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface AgentSettledRoutingInput {
  hasActivePromptRequest: boolean;
  inMemoryCandidate: PromptTerminalCandidate | undefined;
  persistedCandidate: PromptTerminalCandidate | undefined;
  settledEvent: unknown;
}

/**
 * @brief Describes the routing decision computed for one `agent_settled` event.
 * @details Either yields a typed `noop` when no active prompt request or terminal candidate exists, or yields a `finalize` plan with rebind-adoption status, aborted-reclassified terminal outcome, normalized candidate, prompt-end effect dispatch flag, and `transitionThroughMerging: true`. Complexity: O(1). Side effects: none (compile-time type).
 */
export type AgentSettledRoutingDecision =
  | {
    kind: "noop";
    reason: "no_active_prompt_request" | "missing_candidate";
  }
  | {
    kind: "finalize";
    adoptedPersistedCandidate: boolean;
    settledOutcome: PiNotifyOutcome;
    candidate: PromptTerminalCandidate;
    dispatchPromptEndEffects: true;
    transitionThroughMerging: true;
  };

/**
 * @brief Describes the inputs required to plan prompt orchestration finalization branching.
 * @details Binds the terminal candidate, optional retained worktree path, and whether settle-time callers require an intermediate `merging` transition. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface PromptOrchestrationFinalizationInput {
  candidate: PromptTerminalCandidate;
  worktreeDir: string | undefined;
  transitionThroughMerging: boolean;
}

/**
 * @brief Describes the selected finalization execution branch for one terminal prompt candidate.
 * @details Enumerates worktree matched-success finalization, completed blocked-gate error parking, worktree non-completed error parking, and non-worktree base-path restoration. Complexity: O(1). Side effects: none (compile-time type).
 */
export type PromptOrchestrationFinalizationBranch =
  | {
    kind: "worktree_matched_success";
    transitionToMergingFirst: boolean;
  }
  | {
    kind: "blocked_gate";
    terminalWorkflowState: "error";
    clearActiveRunOwnership: true;
    retainActivePromptRequest: true;
    diagnosticMessage: string;
  }
  | {
    kind: "worktree_non_completed";
    terminalWorkflowState: "error";
    clearActiveRunOwnership: true;
    retainActivePromptRequest: true;
    diagnosticMessage: string;
  }
  | {
    kind: "non_worktree_restore";
  };

/**
 * @brief Describes the complete pre-branch cleanup and branching plan for `finalizePromptOrchestration(...)`.
 * @details Captures completed-report publication, pending-state cleanup flags, and the exact terminal branch descriptor without performing side effects. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface PromptOrchestrationFinalizationPlan {
  publishReportAndNextWorkflow: boolean;
  clearPendingFinalizationState: true;
  clearPersistedFinalizationSnapshot: true;
  clearJsonRepairAttempts: true;
  branch: PromptOrchestrationFinalizationBranch;
}

/**
 * @brief Describes the inputs required to plan post-restore terminal effects for a non-worktree run.
 * @details Supplies the terminal outcome and any deferred restoration failure diagnostic captured during `restorePromptCommandExecution(...)`. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface NonWorktreePostRestoreInput {
  outcome: PiNotifyOutcome;
  restoreFailureDiagnostic: string | undefined;
}

/**
 * @brief Describes the post-restore state transition and notification plan for a non-worktree run.
 * @details Encodes terminal workflow state, active-request retention on restore failure, retention-reminder emission, and deferred intense-red error diagnostic ordering. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface NonWorktreePostRestorePlan {
  terminalWorkflowState: "done" | "error";
  clearPendingPromptRequest: true;
  retainActivePromptRequest: boolean;
  clearActiveRunOwnership: true;
  notifyRetentionReminder: boolean;
  terminalErrorDiagnostic: string | undefined;
}

/**
 * @brief Describes the pure outcome facts returned by worktree matched-success finalization.
 * @details Mirrors the merge, cleanup, error, and warning fields of `finalizePromptCommandExecution(...)` (or its fallback catch record) without carrying mutable host context references. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface MatchedSuccessFinalizationOutcome {
  mergeAttempted: boolean;
  mergeSucceeded: boolean;
  cleanupSucceeded: boolean;
  stashRestoreFailed?: boolean;
  preservedStashOid?: string;
  errorMessage?: string;
  warningMessage?: string;
}

/**
 * @brief Describes one notification emitted before pending-state clearing and error parking on matched-success closure failure.
 * @details Preserves the required retention-report-before-error-diagnostic emission order for closure failures. Complexity: O(1). Side effects: none (compile-time type).
 */
export type MatchedSuccessPreTransitionNotification =
  | {
    kind: "retention_reminder";
    captureMessage: true;
    terminalDiagnostic: undefined;
  }
  | {
    kind: "terminal_diagnostic";
    message: string;
    level: "error";
  };

/**
 * @brief Describes one notification emitted after transitioning a matched-success run to `done`.
 * @details Carries the optional warning-only stash-restoration diagnostic merged into the retention notification as its final intense-red line. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface MatchedSuccessPostTransitionNotification {
  kind: "retention_reminder";
  captureMessage: true;
  terminalDiagnostic: string | undefined;
}

/**
 * @brief Describes the complete pure effect plan derived from one matched-success worktree finalization outcome.
 * @details Separates model re-application eligibility, closure-failure and merge-failure classification, terminal workflow state, active-request retention, and ordered pre-/post-transition notifications from host side effects. Complexity: O(1). Side effects: none (compile-time type).
 */
export interface MatchedSuccessFinalizationPlan {
  reapplyCapturedModelSelection: boolean;
  closureFailed: boolean;
  mergeFailed: boolean;
  terminalWorkflowState: "done" | "error";
  retainActivePromptRequest: boolean;
  preTransitionNotifications: readonly MatchedSuccessPreTransitionNotification[];
  postTransitionNotifications: readonly MatchedSuccessPostTransitionNotification[];
}

/**
 * @brief Builds the terminal candidate of one ended prompt run from its classified outcome and inspected final output.
 * @details Keeps the `ok` merge gate for `result` `ok` parses, maps `result` `error` parses and invalid parses to blocked gates carrying the worktree-retaining or plain diagnostic, and stores the strict last-assistant-message output text for `%%OUTPUT%%` substitution at the terminal agent event. The blocked message is defined only for completed runs whose gate is not `ok`. Complexity: O(n) in diagnostic length. Side effects: none.
 * @param[in] promptRequest {Pick<PromptCommandExecutionPlan, "worktreeDir">} Active prompt execution plan supplying the optional retained worktree directory.
 * @param[in] outcome {PiNotifyOutcome} Classified outcome of the ended run.
 * @param[in] finalOutputParse {AgentFinalOutputParse} Parsed final-output inspection result of the ended run.
 * @param[in] statusMarker {PromptCommandStatusMarker} Inspected merge gate of the ended run.
 * @param[in] outputText {string} Strict last-assistant-message text of the ended run.
 * @return {PromptTerminalCandidate} Terminal candidate record of the ended run.
 * @satisfies REQ-584, REQ-586, REQ-587, REQ-588, REQ-882
 */
export function buildPromptTerminalCandidate(
  promptRequest: Pick<PromptCommandExecutionPlan, "worktreeDir">,
  outcome: PiNotifyOutcome,
  finalOutputParse: AgentFinalOutputParse,
  statusMarker: PromptCommandStatusMarker,
  outputText: string,
): PromptTerminalCandidate {
  const invalidOutputReason = !finalOutputParse.ok ? finalOutputParse.errorMessage : undefined;
  const blockedMessage = outcome === "completed" && statusMarker !== "ok"
    ? (invalidOutputReason !== undefined
        ? (promptRequest.worktreeDir !== undefined
            ? `ERROR: Prompt closure retained worktree ${promptRequest.worktreeDir}; ${invalidOutputReason}`
            : `ERROR: ${invalidOutputReason}`)
        : (promptRequest.worktreeDir !== undefined
            ? `ERROR: Prompt closure retained worktree ${promptRequest.worktreeDir} after JSON result "error".`
            : `ERROR: Prompt orchestration terminated with JSON result "error".`))
    : undefined;
  return {
    outcome,
    statusMarker,
    blockedMessage,
    report: finalOutputParse.ok ? finalOutputParse.report : undefined,
    outputText,
  };
}

/**
 * @brief Resolves the terminal outcome of a settled orchestration from the recorded candidate and the `agent_settled` payload.
 * @details Applies the pi CLI state communication first: `agent_settled` with `aborted` `true` classifies the orchestration as `interrupted` even when the recorded run ended with another stop reason, because an abort during retry backoff emits no further assistant message. Every other settlement keeps the recorded `stopReason`-derived outcome. Complexity: O(1). Side effects: none.
 * @param[in] recordedOutcome {PiNotifyOutcome} Outcome recorded at the latest `agent_end`.
 * @param[in] settledEvent {unknown} Raw `agent_settled` lifecycle event payload.
 * @return {PiNotifyOutcome} Terminal outcome of the settled orchestration.
 * @satisfies REQ-884
 */
export function resolveSettledPromptOutcome(
  recordedOutcome: PiNotifyOutcome,
  settledEvent: unknown,
): PiNotifyOutcome {
  return typeof settledEvent === "object"
    && settledEvent !== null
    && (settledEvent as { aborted?: unknown }).aborted === true
    ? "interrupted"
    : recordedOutcome;
}

/**
 * @brief Builds the single-turn follow-up prompt instructing the model to re-emit a valid final-output JSON object.
 * @details Formats the parse failure diagnostic alongside the strict single-JSON-object recovery instructions without mutating any state. Complexity: O(n) in diagnostic length. Side effects: none.
 * @param[in] parseResult {AgentFinalOutputParse} Failed final-output parse result.
 * @return {string} Concise repair instruction message.
 * @satisfies REQ-974
 */
export function buildJsonRepairFollowUpMessage(parseResult: AgentFinalOutputParse): string {
  const diagnostic = parseResult.ok ? "invalid final-output JSON" : parseResult.errorMessage;
  return [
    `Your previous final response failed final-output JSON validation: ${diagnostic}`,
    "Do NOT re-run work that is already committed. Call `req-result-json-validator` on your corrected payload, then emit ONLY one valid JSON object with mandatory fields `result` (\"ok\" or \"error\"), `summary` (string, <= 1010 chars), and `next_commands` (array of `{command, text}` objects).",
  ].join("\n");
}

/**
 * @brief Evaluates whether an owned `agent_end` run is eligible to dispatch a bounded JSON-repair follow-up turn.
 * @details Allows automatic JSON repair strictly for completed runs with an `invalid` merge gate when prior repair attempts remain below the configured cap and the host API exposes `sendUserMessage`. Complexity: O(1). Side effects: none.
 * @param[in] input {PromptJsonRepairEligibilityInput} Outcome, status marker, attempt counts, and host capability flags.
 * @return {boolean} `true` when one JSON-repair follow-up turn may be dispatched; `false` otherwise.
 * @satisfies REQ-974
 */
export function isPromptJsonRepairEligible(input: PromptJsonRepairEligibilityInput): boolean {
  return input.outcome === "completed"
    && input.statusMarker === "invalid"
    && input.priorAttempts < input.maxAttempts
    && input.hasSendUserMessage;
}

/**
 * @brief Computes the immediate notification and prompt-closure routing decision for one `agent_end` event.
 * @details Defers terminal outcome handling to `agent_settled` whenever an active prompt request exists on an `agent_settled`-capable host; dispatches immediate notify effects whenever config is loaded and terminal outcome handling is not deferred (attaching the prompt request payload only for prompt-owned runs with a resolved orchestration elapsed); and gates prompt-closure processing strictly on an active prompt request owned by the ended run. Complexity: O(1). Side effects: none.
 * @param[in] input {AgentEndRoutingInput} Active prompt ownership, host capability, config, and elapsed-time flags.
 * @return {AgentEndRoutingDecision} Pure routing decision consumed by `handleExtensionStatusEvent(...)`.
 * @satisfies REQ-461, REQ-462, REQ-464, REQ-465, REQ-881, REQ-883, REQ-948, REQ-949, REQ-951
 */
export function planAgentEndRouting(input: AgentEndRoutingInput): AgentEndRoutingDecision {
  const deferTerminalOutcomeToSettle = input.hasActivePromptRequest
    && input.agentSettledEventSupported;
  const dispatchImmediateNotifyEffects = input.hasConfig && !deferTerminalOutcomeToSettle;
  const includePromptRequestInImmediateNotify = dispatchImmediateNotifyEffects
    && input.hasActivePromptRequest
    && input.activeRunBelongsToPrompt
    && input.hasEndedOrchestrationElapsedMs;
  const processPromptClosure = input.hasActivePromptRequest && input.activeRunBelongsToPrompt;
  return {
    deferTerminalOutcomeToSettle,
    dispatchImmediateNotifyEffects,
    includePromptRequestInImmediateNotify,
    processPromptClosure,
  };
}

/**
 * @brief Resolves the post-repair `agent_end` closure action for an owned prompt run.
 * @details Computes the matched-success telemetry flag and selects candidate recording on `agent_settled`-capable hosts (even when a JSON-repair follow-up turn was queued so settlement still has a fallback candidate), waiting for JSON repair on legacy hosts when a repair turn was dispatched, or immediate legacy finalization (`transitionThroughMerging: false`) otherwise. Complexity: O(1). Side effects: none.
 * @param[in] input {AgentEndClosureActionInput} Outcome, status marker, worktree flag, settle-deferral mode, and repair dispatch outcome.
 * @return {AgentEndClosureActionDecision} Telemetry flag plus post-repair closure action.
 * @satisfies REQ-463, REQ-464, REQ-465, REQ-881, REQ-882, REQ-974
 */
export function resolveAgentEndClosureAction(
  input: AgentEndClosureActionInput,
): AgentEndClosureActionDecision {
  const shouldFinalizeMatchedSuccess = input.outcome === "completed"
    && input.worktreeBacked
    && input.statusMarker === "ok";
  if (input.deferTerminalOutcomeToSettle) {
    return {
      shouldFinalizeMatchedSuccess,
      action: { kind: "record_candidate" },
    };
  }
  if (input.dispatchedJsonRepair) {
    return {
      shouldFinalizeMatchedSuccess,
      action: { kind: "wait_for_json_repair" },
    };
  }
  return {
    shouldFinalizeMatchedSuccess,
    action: { kind: "finalize_immediately", transitionThroughMerging: false },
  };
}

/**
 * @brief Computes the routing decision for one `agent_settled` lifecycle event.
 * @details Returns `noop` when no active prompt request is present or when neither an in-memory candidate nor a persisted rebind-recovery snapshot exists. Otherwise resolves the settled outcome with `aborted: true` reclassification, signals whether the persisted snapshot was adopted, and directs the caller to dispatch prompt-end effects once and finalize with `transitionThroughMerging: true`. Complexity: O(1). Side effects: none.
 * @param[in] input {AgentSettledRoutingInput} Active prompt flag, in-memory candidate, persisted candidate, and raw `agent_settled` payload.
 * @return {AgentSettledRoutingDecision} Pure settle-time routing decision.
 * @satisfies REQ-279, REQ-463, REQ-881, REQ-882, REQ-883, REQ-884, REQ-948, REQ-949, REQ-951
 */
export function planAgentSettledRouting(
  input: AgentSettledRoutingInput,
): AgentSettledRoutingDecision {
  if (!input.hasActivePromptRequest) {
    return {
      kind: "noop",
      reason: "no_active_prompt_request",
    };
  }
  const adoptedPersistedCandidate = input.inMemoryCandidate === undefined
    && input.persistedCandidate !== undefined;
  const rawCandidate = input.inMemoryCandidate ?? input.persistedCandidate;
  if (rawCandidate === undefined) {
    return {
      kind: "noop",
      reason: "missing_candidate",
    };
  }
  const settledOutcome = resolveSettledPromptOutcome(rawCandidate.outcome, input.settledEvent);
  const candidate = settledOutcome === rawCandidate.outcome
    ? rawCandidate
    : { ...rawCandidate, outcome: settledOutcome };
  return {
    kind: "finalize",
    adoptedPersistedCandidate,
    settledOutcome,
    candidate,
    dispatchPromptEndEffects: true,
    transitionThroughMerging: true,
  };
}

/**
 * @brief Computes the pre-branch publication, cleanup, and branching plan for `finalizePromptOrchestration(...)`.
 * @details Publishes the parsed report and Next-Workflow commands only for completed candidates carrying a report, clears pending/persisted candidate state plus JSON-repair attempts unconditionally, and selects exactly one terminal branch: worktree matched success (with optional `merging` transition), blocked gate error park with retained request, worktree non-completed error park with retained request, or non-worktree base-path restoration. Complexity: O(n) in diagnostic length. Side effects: none.
 * @param[in] input {PromptOrchestrationFinalizationInput} Terminal candidate, optional worktree directory, and `transitionThroughMerging` flag.
 * @return {PromptOrchestrationFinalizationPlan} Pure orchestration finalization plan.
 * @satisfies REQ-208, REQ-209, REQ-227, REQ-228, REQ-229, REQ-230, REQ-354, REQ-585, REQ-586, REQ-587, REQ-588, REQ-653, REQ-654, REQ-656, REQ-681, REQ-712, REQ-796
 */
export function planPromptOrchestrationFinalization(
  input: PromptOrchestrationFinalizationInput,
): PromptOrchestrationFinalizationPlan {
  const { candidate, worktreeDir, transitionThroughMerging } = input;
  const worktreeBacked = worktreeDir !== undefined;
  const publishReportAndNextWorkflow = candidate.outcome === "completed"
    && candidate.report !== undefined;

  let branch: PromptOrchestrationFinalizationBranch;
  if (candidate.outcome === "completed" && worktreeBacked && candidate.statusMarker === "ok") {
    branch = {
      kind: "worktree_matched_success",
      transitionToMergingFirst: transitionThroughMerging,
    };
  } else if (candidate.outcome === "completed" && candidate.statusMarker !== "ok") {
    branch = {
      kind: "blocked_gate",
      terminalWorkflowState: "error",
      clearActiveRunOwnership: true,
      retainActivePromptRequest: true,
      diagnosticMessage: candidate.blockedMessage
        ?? `ERROR: Prompt orchestration terminated with JSON result "error".`,
    };
  } else if (worktreeBacked) {
    branch = {
      kind: "worktree_non_completed",
      terminalWorkflowState: "error",
      clearActiveRunOwnership: true,
      retainActivePromptRequest: true,
      diagnosticMessage: `ERROR: Prompt closure retained worktree ${worktreeDir} after ${candidate.outcome} outcome.`,
    };
  } else {
    branch = {
      kind: "non_worktree_restore",
    };
  }

  return {
    publishReportAndNextWorkflow,
    clearPendingFinalizationState: true,
    clearPersistedFinalizationSnapshot: true,
    clearJsonRepairAttempts: true,
    branch,
  };
}

/**
 * @brief Computes the post-restore state transition and notification plan for a non-worktree prompt run.
 * @details On restoration failure, preserves `error` workflow state and retains `activePromptRequest` for recovery, emitting the completed-run retention reminder before the deferred intense-red error diagnostic. On restoration success, clears `activePromptRequest`, transitions to `done` for `completed` outcomes (with the retention reminder) or `error` otherwise. Complexity: O(1). Side effects: none.
 * @param[in] input {NonWorktreePostRestoreInput} Terminal run outcome and optional restoration failure diagnostic.
 * @return {NonWorktreePostRestorePlan} Pure post-restore effect plan.
 * @satisfies REQ-228, REQ-229, REQ-230, REQ-712, REQ-719
 */
export function planNonWorktreePostRestore(
  input: NonWorktreePostRestoreInput,
): NonWorktreePostRestorePlan {
  if (input.restoreFailureDiagnostic !== undefined) {
    return {
      terminalWorkflowState: "error",
      clearPendingPromptRequest: true,
      retainActivePromptRequest: true,
      clearActiveRunOwnership: true,
      notifyRetentionReminder: input.outcome === "completed",
      terminalErrorDiagnostic: input.restoreFailureDiagnostic,
    };
  }
  const terminalWorkflowState = input.outcome === "completed" ? "done" : "error";
  return {
    terminalWorkflowState,
    clearPendingPromptRequest: true,
    retainActivePromptRequest: false,
    clearActiveRunOwnership: true,
    notifyRetentionReminder: terminalWorkflowState === "done",
    terminalErrorDiagnostic: undefined,
  };
}

/**
 * @brief Classifies one matched-success worktree finalization outcome into its pure state-transition and notification plan.
 * @details Preserves exact matched-success closure semantics: re-applying captured model selection requires clean error-free cleanup; closure failure (`Boolean(errorMessage) && (!cleanupSucceeded || !mergeSucceeded)`) emits the retention reminder followed by the intense-red error diagnostic (appending `PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE` on merge failures) BEFORE clearing pending state, retaining `activePromptRequest`, and parking in `error`; non-failing outcomes clear `activePromptRequest`, transition to `done`, and emit the retention reminder (merging any warning-only stash-restoration diagnostic as its final intense-red line when both merge and cleanup succeeded) only when `errorMessage` is absent. Complexity: O(n) in diagnostic length. Side effects: none.
 * @param[in] finalization {MatchedSuccessFinalizationOutcome} Merge, cleanup, error, and warning outcome fields.
 * @return {MatchedSuccessFinalizationPlan} Pure notification, retention, and state-transition plan.
 * @satisfies REQ-208, REQ-209, REQ-228, REQ-229, REQ-230, REQ-291, REQ-292, REQ-354, REQ-355, REQ-665, REQ-666, REQ-667, REQ-668, REQ-712, REQ-718, REQ-719
 */
export function planMatchedSuccessFinalization(
  finalization: MatchedSuccessFinalizationOutcome,
): MatchedSuccessFinalizationPlan {
  const reapplyCapturedModelSelection = finalization.cleanupSucceeded
    && !finalization.errorMessage
    && !finalization.stashRestoreFailed;
  const stashRestoreFailed = Boolean(finalization.stashRestoreFailed);
  const closureFailed = Boolean(finalization.errorMessage)
    && (!finalization.cleanupSucceeded || !finalization.mergeSucceeded || stashRestoreFailed);
  const mergeFailed = closureFailed
    && finalization.mergeAttempted
    && !finalization.mergeSucceeded;

  if (closureFailed) {
    const diagnosticMessage = mergeFailed
      ? `${finalization.errorMessage}\n${PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE}`
      : finalization.errorMessage!;
    return {
      reapplyCapturedModelSelection,
      closureFailed: true,
      mergeFailed,
      terminalWorkflowState: "error",
      retainActivePromptRequest: true,
      preTransitionNotifications: [
        {
          kind: "retention_reminder",
          captureMessage: true,
          terminalDiagnostic: undefined,
        },
        {
          kind: "terminal_diagnostic",
          message: diagnosticMessage,
          level: "error",
        },
      ],
      postTransitionNotifications: [],
    };
  }

  const warningDiagnostic = finalization.warningMessage
    && finalization.cleanupSucceeded
    && finalization.mergeSucceeded
    ? finalization.warningMessage
    : undefined;

  return {
    reapplyCapturedModelSelection,
    closureFailed: false,
    mergeFailed: false,
    terminalWorkflowState: "done",
    retainActivePromptRequest: false,
    preTransitionNotifications: [],
    postTransitionNotifications: finalization.errorMessage
      ? []
      : [
          {
            kind: "retention_reminder",
            captureMessage: true,
            terminalDiagnostic: warningDiagnostic,
          },
        ],
  };
}
