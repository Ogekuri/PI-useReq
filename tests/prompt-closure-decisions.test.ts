/**
 * @file
 * @brief Characterization tests for pure prompt-orchestration closure decision planners.
 * @details Verifies exact state transitions, effect ordering, effect counts, JSON-repair eligibility, `agent_end` / `agent_settled` routing, non-worktree post-restore planning, and matched-success worktree finalization plans without performing host, filesystem, or git side effects. Runtime is O(1) per test. Side effects: none.
 */

import test from "node:test";
import assert from "node:assert/strict";
import type { AgentFinalOutputParse, AgentFinalOutputReport } from "../src/core/agent-final-output.js";
import { PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE } from "../src/core/prompt-command-runtime.js";
import type { PromptTerminalCandidate } from "../src/core/prompt-command-state.js";
import {
  MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS,
  buildJsonRepairFollowUpMessage,
  buildPromptTerminalCandidate,
  isPromptJsonRepairEligible,
  planAgentEndRouting,
  planAgentSettledRouting,
  planMatchedSuccessFinalization,
  planNonWorktreePostRestore,
  planPromptOrchestrationFinalization,
  resolveAgentEndClosureAction,
  resolveSettledPromptOutcome,
} from "../src/core/prompt-closure-decisions.js";

/**
 * @brief Creates a deterministic parsed final-output report fixture for characterization tests.
 * @details Returns a minimal valid `AgentFinalOutputReport` object with configurable `result` so tests can verify report publication and blocked-gate diagnostics deterministically. Complexity: O(1). Side effects: none.
 * @param[in] result {"ok" | "error"} Report status verdict.
 * @return {AgentFinalOutputReport} Deterministic report fixture.
 */
function makeReport(result: "ok" | "error" = "ok"): AgentFinalOutputReport {
  return {
    result,
    summary: result === "ok" ? "Completed cleanly." : "Encountered blocking error.",
    next_commands: [],
  };
}

/**
 * @brief Verifies terminal candidate construction across ok, error, invalid, and non-completed runs.
 * @details Checks worktree-retaining vs plain blocked diagnostics, report preservation, and output-text retention. Complexity: O(1). Side effects: none.
 * @return {void} Synchronous assertions.
 * @throws {AssertionError} Throws if candidate fields diverge from the closure contract.
 * @satisfies REQ-584, REQ-586, REQ-587, REQ-588, REQ-882
 */
test("buildPromptTerminalCandidate builds exact ok, error, invalid, and non-completed candidates", () => {
  const okReport = makeReport("ok");
  const okParse: AgentFinalOutputParse = { ok: true, report: okReport };
  const okCandidate = buildPromptTerminalCandidate(
    { worktreeDir: "/tmp/wt-run" },
    "completed",
    okParse,
    "ok",
    '{"result":"ok"}',
  );
  assert.deepEqual(okCandidate, {
    outcome: "completed",
    statusMarker: "ok",
    blockedMessage: undefined,
    report: okReport,
    outputText: '{"result":"ok"}',
  });

  const errReport = makeReport("error");
  const errParse: AgentFinalOutputParse = { ok: true, report: errReport };
  const wtErrCandidate = buildPromptTerminalCandidate(
    { worktreeDir: "/tmp/wt-run" },
    "completed",
    errParse,
    "error",
    '{"result":"error"}',
  );
  assert.equal(
    wtErrCandidate.blockedMessage,
    'ERROR: Prompt closure retained worktree /tmp/wt-run after JSON result "error".',
  );
  assert.equal(wtErrCandidate.report, errReport);

  const plainErrCandidate = buildPromptTerminalCandidate(
    { worktreeDir: undefined },
    "completed",
    errParse,
    "error",
    '{"result":"error"}',
  );
  assert.equal(
    plainErrCandidate.blockedMessage,
    'ERROR: Prompt orchestration terminated with JSON result "error".',
  );

  const invalidParse: AgentFinalOutputParse = {
    ok: false,
    errorMessage: "Final output is not valid JSON.",
  };
  const wtInvalidCandidate = buildPromptTerminalCandidate(
    { worktreeDir: "/tmp/wt-run" },
    "completed",
    invalidParse,
    "invalid",
    "not json",
  );
  assert.equal(
    wtInvalidCandidate.blockedMessage,
    "ERROR: Prompt closure retained worktree /tmp/wt-run; Final output is not valid JSON.",
  );
  assert.equal(wtInvalidCandidate.report, undefined);

  const plainInvalidCandidate = buildPromptTerminalCandidate(
    { worktreeDir: undefined },
    "completed",
    invalidParse,
    "invalid",
    "not json",
  );
  assert.equal(plainInvalidCandidate.blockedMessage, "ERROR: Final output is not valid JSON.");

  const failedCandidate = buildPromptTerminalCandidate(
    { worktreeDir: "/tmp/wt-run" },
    "failed",
    invalidParse,
    "invalid",
    "",
  );
  assert.equal(failedCandidate.blockedMessage, undefined);
});

/**
 * @brief Verifies `resolveSettledPromptOutcome` reclassifies aborted settlements and preserves all others.
 * @details Asserts `aborted: true` maps every recorded outcome to `interrupted` while non-true and non-object payloads preserve the recorded outcome. Complexity: O(1). Side effects: none.
 * @return {void} Synchronous assertions.
 * @throws {AssertionError} Throws on incorrect reclassification.
 * @satisfies REQ-884
 */
test("resolveSettledPromptOutcome reclassifies aborted: true as interrupted and preserves other outcomes", () => {
  assert.equal(resolveSettledPromptOutcome("completed", { aborted: true }), "interrupted");
  assert.equal(resolveSettledPromptOutcome("failed", { aborted: true }), "interrupted");
  assert.equal(resolveSettledPromptOutcome("interrupted", { aborted: true }), "interrupted");

  assert.equal(resolveSettledPromptOutcome("completed", { aborted: false }), "completed");
  assert.equal(resolveSettledPromptOutcome("failed", {}), "failed");
  assert.equal(resolveSettledPromptOutcome("completed", { aborted: "true" }), "completed");
  assert.equal(resolveSettledPromptOutcome("completed", undefined), "completed");
  assert.equal(resolveSettledPromptOutcome("failed", null), "failed");
});

/**
 * @brief Verifies `agent_end` routing across agent_settled-capable hosts, legacy hosts, and unassociated runs.
 * @details Characterizes deferral, immediate notify dispatch, prompt-request payload gating, and prompt-closure gating across all ownership and host-capability combinations. Complexity: O(1). Side effects: none.
 * @return {void} Synchronous assertions.
 * @throws {AssertionError} Throws if any routing flag differs from existing behavior.
 * @satisfies REQ-461, REQ-462, REQ-464, REQ-465, REQ-881, REQ-883, REQ-948, REQ-949, REQ-951
 */
test("planAgentEndRouting separates agent_settled hosts, legacy hosts, and unassociated plain-session runs", () => {
  // Owned run on agent_settled-capable host: defers notify and finalization to settlement.
  assert.deepEqual(
    planAgentEndRouting({
      hasConfig: true,
      hasActivePromptRequest: true,
      activeRunBelongsToPrompt: true,
      agentSettledEventSupported: true,
      hasEndedOrchestrationElapsedMs: true,
    }),
    {
      deferTerminalOutcomeToSettle: true,
      dispatchImmediateNotifyEffects: false,
      includePromptRequestInImmediateNotify: false,
      processPromptClosure: true,
    },
  );

  // Owned run on legacy host without agent_settled: dispatches immediate notify with request and runs closure.
  assert.deepEqual(
    planAgentEndRouting({
      hasConfig: true,
      hasActivePromptRequest: true,
      activeRunBelongsToPrompt: true,
      agentSettledEventSupported: false,
      hasEndedOrchestrationElapsedMs: true,
    }),
    {
      deferTerminalOutcomeToSettle: false,
      dispatchImmediateNotifyEffects: true,
      includePromptRequestInImmediateNotify: true,
      processPromptClosure: true,
    },
  );

  // Owned run on legacy host without resolved elapsed: sound runs, request-gated notify channels stay silent.
  assert.deepEqual(
    planAgentEndRouting({
      hasConfig: true,
      hasActivePromptRequest: true,
      activeRunBelongsToPrompt: true,
      agentSettledEventSupported: false,
      hasEndedOrchestrationElapsedMs: false,
    }),
    {
      deferTerminalOutcomeToSettle: false,
      dispatchImmediateNotifyEffects: true,
      includePromptRequestInImmediateNotify: false,
      processPromptClosure: true,
    },
  );

  // Owned run on legacy host without config: skips immediate notify, still processes closure.
  assert.deepEqual(
    planAgentEndRouting({
      hasConfig: false,
      hasActivePromptRequest: true,
      activeRunBelongsToPrompt: true,
      agentSettledEventSupported: false,
      hasEndedOrchestrationElapsedMs: true,
    }),
    {
      deferTerminalOutcomeToSettle: false,
      dispatchImmediateNotifyEffects: false,
      includePromptRequestInImmediateNotify: false,
      processPromptClosure: true,
    },
  );

  // Unassociated plain-session run (no active prompt request): never processes closure, sound runs.
  assert.deepEqual(
    planAgentEndRouting({
      hasConfig: true,
      hasActivePromptRequest: false,
      activeRunBelongsToPrompt: false,
      agentSettledEventSupported: false,
      hasEndedOrchestrationElapsedMs: false,
    }),
    {
      deferTerminalOutcomeToSettle: false,
      dispatchImmediateNotifyEffects: true,
      includePromptRequestInImmediateNotify: false,
      processPromptClosure: false,
    },
  );

  // Plain-session run over an error-retained active prompt request on legacy host: never processes closure.
  assert.deepEqual(
    planAgentEndRouting({
      hasConfig: true,
      hasActivePromptRequest: true,
      activeRunBelongsToPrompt: false,
      agentSettledEventSupported: false,
      hasEndedOrchestrationElapsedMs: true,
    }),
    {
      deferTerminalOutcomeToSettle: false,
      dispatchImmediateNotifyEffects: true,
      includePromptRequestInImmediateNotify: false,
      processPromptClosure: false,
    },
  );

  // Plain-session run over an error-retained active prompt request on agent_settled-capable host:
  // preserves exact existing deferral gate and never processes closure.
  assert.deepEqual(
    planAgentEndRouting({
      hasConfig: true,
      hasActivePromptRequest: true,
      activeRunBelongsToPrompt: false,
      agentSettledEventSupported: true,
      hasEndedOrchestrationElapsedMs: true,
    }),
    {
      deferTerminalOutcomeToSettle: true,
      dispatchImmediateNotifyEffects: false,
      includePromptRequestInImmediateNotify: false,
      processPromptClosure: false,
    },
  );
});

/**
 * @brief Verifies JSON-repair eligibility, repair prompt generation, and post-repair closure actions.
 * @details Confirms repair runs only for completed invalid outputs within attempt limits when `sendUserMessage` exists, records candidates on `agent_settled` hosts even after repair dispatch, and suppresses immediate legacy finalization when repair was dispatched. Complexity: O(1). Side effects: none.
 * @return {void} Synchronous assertions.
 * @throws {AssertionError} Throws on eligibility or action mismatch.
 * @satisfies REQ-463, REQ-464, REQ-465, REQ-881, REQ-882, REQ-974
 */
test("JSON repair eligibility and resolveAgentEndClosureAction preserve legacy suppression and settle recording", () => {
  assert.equal(MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS, 1);

  assert.equal(
    isPromptJsonRepairEligible({
      outcome: "completed",
      statusMarker: "invalid",
      priorAttempts: 0,
      maxAttempts: MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS,
      hasSendUserMessage: true,
    }),
    true,
  );
  assert.equal(
    isPromptJsonRepairEligible({
      outcome: "completed",
      statusMarker: "invalid",
      priorAttempts: 1,
      maxAttempts: MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS,
      hasSendUserMessage: true,
    }),
    false,
  );
  assert.equal(
    isPromptJsonRepairEligible({
      outcome: "completed",
      statusMarker: "ok",
      priorAttempts: 0,
      maxAttempts: MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS,
      hasSendUserMessage: true,
    }),
    false,
  );
  assert.equal(
    isPromptJsonRepairEligible({
      outcome: "completed",
      statusMarker: "error",
      priorAttempts: 0,
      maxAttempts: MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS,
      hasSendUserMessage: true,
    }),
    false,
  );
  assert.equal(
    isPromptJsonRepairEligible({
      outcome: "failed",
      statusMarker: "invalid",
      priorAttempts: 0,
      maxAttempts: MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS,
      hasSendUserMessage: true,
    }),
    false,
  );
  assert.equal(
    isPromptJsonRepairEligible({
      outcome: "completed",
      statusMarker: "invalid",
      priorAttempts: 0,
      maxAttempts: MAX_JSON_REPAIR_FOLLOW_UP_ATTEMPTS,
      hasSendUserMessage: false,
    }),
    false,
  );

  const repairMessage = buildJsonRepairFollowUpMessage({
    ok: false,
    errorMessage: "Missing summary field.",
  });
  assert.match(repairMessage, /Missing summary field\./);
  assert.match(repairMessage, /req-result-json-validator/);

  const fallbackRepairMessage = buildJsonRepairFollowUpMessage({
    ok: true,
    report: makeReport("ok"),
  });
  assert.match(fallbackRepairMessage, /invalid final-output JSON/);

  // agent_settled-capable host always records candidate even when JSON repair was queued.
  assert.deepEqual(
    resolveAgentEndClosureAction({
      outcome: "completed",
      statusMarker: "invalid",
      worktreeBacked: true,
      deferTerminalOutcomeToSettle: true,
      dispatchedJsonRepair: true,
    }),
    {
      shouldFinalizeMatchedSuccess: false,
      action: { kind: "record_candidate" },
    },
  );

  // Legacy host suppresses immediate finalization when JSON repair was dispatched.
  assert.deepEqual(
    resolveAgentEndClosureAction({
      outcome: "completed",
      statusMarker: "invalid",
      worktreeBacked: true,
      deferTerminalOutcomeToSettle: false,
      dispatchedJsonRepair: true,
    }),
    {
      shouldFinalizeMatchedSuccess: false,
      action: { kind: "wait_for_json_repair" },
    },
  );

  // Legacy host finalizes immediately without merging transition when repair was not dispatched.
  assert.deepEqual(
    resolveAgentEndClosureAction({
      outcome: "completed",
      statusMarker: "ok",
      worktreeBacked: true,
      deferTerminalOutcomeToSettle: false,
      dispatchedJsonRepair: false,
    }),
    {
      shouldFinalizeMatchedSuccess: true,
      action: { kind: "finalize_immediately", transitionThroughMerging: false },
    },
  );
});

/**
 * @brief Verifies `agent_settled` routing across normal completion, aborted reclassification, rebind recovery, and missing candidates.
 * @details Ensures unassociated or candidate-less settlements return `noop`, rebind recovery adopts persisted snapshots cleanly, and `aborted: true` reclassifies without mutating the input candidate. Complexity: O(1). Side effects: none.
 * @return {void} Synchronous assertions.
 * @throws {AssertionError} Throws if settle-time routing deviates from expected decisions.
 * @satisfies REQ-279, REQ-463, REQ-881, REQ-882, REQ-883, REQ-884, REQ-948, REQ-949, REQ-951
 */
test("planAgentSettledRouting handles normal completion, aborted reclassification, rebind recovery, and missing candidate", () => {
  const candidate: PromptTerminalCandidate = {
    outcome: "completed",
    statusMarker: "ok",
    blockedMessage: undefined,
    report: makeReport("ok"),
    outputText: '{"result":"ok"}',
  };

  assert.deepEqual(
    planAgentSettledRouting({
      hasActivePromptRequest: false,
      inMemoryCandidate: candidate,
      persistedCandidate: undefined,
      settledEvent: {},
    }),
    { kind: "noop", reason: "no_active_prompt_request" },
  );

  assert.deepEqual(
    planAgentSettledRouting({
      hasActivePromptRequest: true,
      inMemoryCandidate: undefined,
      persistedCandidate: undefined,
      settledEvent: {},
    }),
    { kind: "noop", reason: "missing_candidate" },
  );

  const normalDecision = planAgentSettledRouting({
    hasActivePromptRequest: true,
    inMemoryCandidate: candidate,
    persistedCandidate: undefined,
    settledEvent: { aborted: false },
  });
  assert.deepEqual(normalDecision, {
    kind: "finalize",
    adoptedPersistedCandidate: false,
    settledOutcome: "completed",
    candidate,
    dispatchPromptEndEffects: true,
    transitionThroughMerging: true,
  });

  const abortedDecision = planAgentSettledRouting({
    hasActivePromptRequest: true,
    inMemoryCandidate: candidate,
    persistedCandidate: undefined,
    settledEvent: { aborted: true },
  });
  assert.deepEqual(abortedDecision, {
    kind: "finalize",
    adoptedPersistedCandidate: false,
    settledOutcome: "interrupted",
    candidate: { ...candidate, outcome: "interrupted" },
    dispatchPromptEndEffects: true,
    transitionThroughMerging: true,
  });
  // Input candidate remains untouched (pure).
  assert.equal(candidate.outcome, "completed");

  const rebindDecision = planAgentSettledRouting({
    hasActivePromptRequest: true,
    inMemoryCandidate: undefined,
    persistedCandidate: candidate,
    settledEvent: {},
  });
  assert.deepEqual(rebindDecision, {
    kind: "finalize",
    adoptedPersistedCandidate: true,
    settledOutcome: "completed",
    candidate,
    dispatchPromptEndEffects: true,
    transitionThroughMerging: true,
  });

  const rebindAbortedDecision = planAgentSettledRouting({
    hasActivePromptRequest: true,
    inMemoryCandidate: undefined,
    persistedCandidate: candidate,
    settledEvent: { aborted: true },
  });
  assert.deepEqual(rebindAbortedDecision, {
    kind: "finalize",
    adoptedPersistedCandidate: true,
    settledOutcome: "interrupted",
    candidate: { ...candidate, outcome: "interrupted" },
    dispatchPromptEndEffects: true,
    transitionThroughMerging: true,
  });
});

/**
 * @brief Verifies orchestration finalization branching across worktree-backed and non-worktree runs.
 * @details Covers matched-success with and without `merging` transition, blocked gates (with and without explicit `blockedMessage`), worktree non-completed runs, and non-worktree restore plus post-restore success and failure plans. Complexity: O(1). Side effects: none.
 * @return {void} Synchronous assertions.
 * @throws {AssertionError} Throws on branch or state-retention mismatch.
 * @satisfies REQ-208, REQ-209, REQ-228, REQ-229, REQ-230, REQ-354, REQ-585, REQ-586, REQ-587, REQ-588, REQ-653, REQ-654, REQ-712, REQ-719
 */
test("planPromptOrchestrationFinalization and planNonWorktreePostRestore cover all worktree and non-worktree branches", () => {
  const okCandidate: PromptTerminalCandidate = {
    outcome: "completed",
    statusMarker: "ok",
    blockedMessage: undefined,
    report: makeReport("ok"),
    outputText: '{"result":"ok"}',
  };

  assert.deepEqual(
    planPromptOrchestrationFinalization({
      candidate: okCandidate,
      worktreeDir: "/tmp/wt-run",
      transitionThroughMerging: true,
    }),
    {
      publishReportAndNextWorkflow: true,
      clearPendingFinalizationState: true,
      clearPersistedFinalizationSnapshot: true,
      clearJsonRepairAttempts: true,
      branch: {
        kind: "worktree_matched_success",
        transitionToMergingFirst: true,
      },
    },
  );

  assert.deepEqual(
    planPromptOrchestrationFinalization({
      candidate: okCandidate,
      worktreeDir: "/tmp/wt-run",
      transitionThroughMerging: false,
    }).branch,
    {
      kind: "worktree_matched_success",
      transitionToMergingFirst: false,
    },
  );

  const blockedErrorCandidate: PromptTerminalCandidate = {
    outcome: "completed",
    statusMarker: "error",
    blockedMessage: undefined,
    report: makeReport("error"),
    outputText: '{"result":"error"}',
  };
  assert.deepEqual(
    planPromptOrchestrationFinalization({
      candidate: blockedErrorCandidate,
      worktreeDir: "/tmp/wt-run",
      transitionThroughMerging: true,
    }),
    {
      publishReportAndNextWorkflow: true,
      clearPendingFinalizationState: true,
      clearPersistedFinalizationSnapshot: true,
      clearJsonRepairAttempts: true,
      branch: {
        kind: "blocked_gate",
        terminalWorkflowState: "error",
        clearActiveRunOwnership: true,
        retainActivePromptRequest: true,
        diagnosticMessage: 'ERROR: Prompt orchestration terminated with JSON result "error".',
      },
    },
  );

  const blockedInvalidCandidate: PromptTerminalCandidate = {
    outcome: "completed",
    statusMarker: "invalid",
    blockedMessage: "ERROR: Invalid payload.",
    report: undefined,
    outputText: "bad",
  };
  assert.deepEqual(
    planPromptOrchestrationFinalization({
      candidate: blockedInvalidCandidate,
      worktreeDir: undefined,
      transitionThroughMerging: false,
    }),
    {
      publishReportAndNextWorkflow: false,
      clearPendingFinalizationState: true,
      clearPersistedFinalizationSnapshot: true,
      clearJsonRepairAttempts: true,
      branch: {
        kind: "blocked_gate",
        terminalWorkflowState: "error",
        clearActiveRunOwnership: true,
        retainActivePromptRequest: true,
        diagnosticMessage: "ERROR: Invalid payload.",
      },
    },
  );

  const worktreeInterrupted: PromptTerminalCandidate = {
    outcome: "interrupted",
    statusMarker: "ok",
    blockedMessage: undefined,
    report: makeReport("ok"),
    outputText: '{"result":"ok"}',
  };
  assert.deepEqual(
    planPromptOrchestrationFinalization({
      candidate: worktreeInterrupted,
      worktreeDir: "/tmp/wt-run",
      transitionThroughMerging: true,
    }),
    {
      publishReportAndNextWorkflow: false,
      clearPendingFinalizationState: true,
      clearPersistedFinalizationSnapshot: true,
      clearJsonRepairAttempts: true,
      branch: {
        kind: "worktree_non_completed",
        terminalWorkflowState: "error",
        clearActiveRunOwnership: true,
        retainActivePromptRequest: true,
        diagnosticMessage: "ERROR: Prompt closure retained worktree /tmp/wt-run after interrupted outcome.",
      },
    },
  );

  const nonWorktreeCompletedPlan = planPromptOrchestrationFinalization({
    candidate: okCandidate,
    worktreeDir: undefined,
    transitionThroughMerging: true,
  });
  assert.equal(nonWorktreeCompletedPlan.publishReportAndNextWorkflow, true);
  assert.deepEqual(nonWorktreeCompletedPlan.branch, { kind: "non_worktree_restore" });

  // Non-worktree post-restore success (completed -> done + reminder; failed -> error, no reminder).
  assert.deepEqual(
    planNonWorktreePostRestore({
      outcome: "completed",
      restoreFailureDiagnostic: undefined,
    }),
    {
      terminalWorkflowState: "done",
      clearPendingPromptRequest: true,
      retainActivePromptRequest: false,
      clearActiveRunOwnership: true,
      notifyRetentionReminder: true,
      terminalErrorDiagnostic: undefined,
    },
  );
  assert.deepEqual(
    planNonWorktreePostRestore({
      outcome: "failed",
      restoreFailureDiagnostic: undefined,
    }),
    {
      terminalWorkflowState: "error",
      clearPendingPromptRequest: true,
      retainActivePromptRequest: false,
      clearActiveRunOwnership: true,
      notifyRetentionReminder: false,
      terminalErrorDiagnostic: undefined,
    },
  );

  // Non-worktree post-restore failure preserves `error` + `activePromptRequest` and defers error diagnostic.
  assert.deepEqual(
    planNonWorktreePostRestore({
      outcome: "completed",
      restoreFailureDiagnostic: "ERROR: Base-path restore failed.",
    }),
    {
      terminalWorkflowState: "error",
      clearPendingPromptRequest: true,
      retainActivePromptRequest: true,
      clearActiveRunOwnership: true,
      notifyRetentionReminder: true,
      terminalErrorDiagnostic: "ERROR: Base-path restore failed.",
    },
  );
  assert.deepEqual(
    planNonWorktreePostRestore({
      outcome: "interrupted",
      restoreFailureDiagnostic: "ERROR: Base-path restore failed.",
    }),
    {
      terminalWorkflowState: "error",
      clearPendingPromptRequest: true,
      retainActivePromptRequest: true,
      clearActiveRunOwnership: true,
      notifyRetentionReminder: false,
      terminalErrorDiagnostic: "ERROR: Base-path restore failed.",
    },
  );
});

/**
 * @brief Verifies matched-success worktree finalization effect plans across merge, stash-warning, and cleanup outcomes.
 * @details Asserts exact pre-/post-transition notification order, notification counts, error diagnostic composition, model re-application gating, and `activePromptRequest` retention. Complexity: O(1). Side effects: none.
 * @return {void} Synchronous assertions.
 * @throws {AssertionError} Throws if effect order, counts, or terminal state deviate.
 * @satisfies REQ-208, REQ-209, REQ-228, REQ-229, REQ-230, REQ-291, REQ-292, REQ-354, REQ-355, REQ-665, REQ-666, REQ-667, REQ-668, REQ-712, REQ-718, REQ-719
 */
test("planMatchedSuccessFinalization characterizes merge success, stash warning, merge failure, and cleanup failure", () => {
  // 1. Clean merge and cleanup success.
  assert.deepEqual(
    planMatchedSuccessFinalization({
      mergeAttempted: true,
      mergeSucceeded: true,
      cleanupSucceeded: true,
    }),
    {
      reapplyCapturedModelSelection: true,
      closureFailed: false,
      mergeFailed: false,
      terminalWorkflowState: "done",
      retainActivePromptRequest: false,
      preTransitionNotifications: [],
      postTransitionNotifications: [
        {
          kind: "retention_reminder",
          captureMessage: true,
          terminalDiagnostic: undefined,
        },
      ],
    },
  );

  // 2. Merge + cleanup success with warning-only stash restore failure: merged into single post-transition notification.
  const stashWarningPlan = planMatchedSuccessFinalization({
    mergeAttempted: true,
    mergeSucceeded: true,
    cleanupSucceeded: true,
    warningMessage: "WARNING: Stash pop had conflicts.",
  });
  assert.deepEqual(stashWarningPlan, {
    reapplyCapturedModelSelection: true,
    closureFailed: false,
    mergeFailed: false,
    terminalWorkflowState: "done",
    retainActivePromptRequest: false,
    preTransitionNotifications: [],
    postTransitionNotifications: [
      {
        kind: "retention_reminder",
        captureMessage: true,
        terminalDiagnostic: "WARNING: Stash pop had conflicts.",
      },
    ],
  });
  assert.equal(stashWarningPlan.preTransitionNotifications.length, 0);
  assert.equal(stashWarningPlan.postTransitionNotifications.length, 1);

  // 3. Fast-forward merge failure: retention reminder prints BEFORE intense-red error with merge-failure line.
  const mergeFailurePlan = planMatchedSuccessFinalization({
    mergeAttempted: true,
    mergeSucceeded: false,
    cleanupSucceeded: false,
    errorMessage: "Fast-forward merge rejected.",
  });
  assert.deepEqual(mergeFailurePlan, {
    reapplyCapturedModelSelection: false,
    closureFailed: true,
    mergeFailed: true,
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
        message: `Fast-forward merge rejected.\n${PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE}`,
        level: "error",
      },
    ],
    postTransitionNotifications: [],
  });

  // 4. Cleanup failure after successful merge: no merge-failure footer, parks in error retaining active request.
  const cleanupFailurePlan = planMatchedSuccessFinalization({
    mergeAttempted: true,
    mergeSucceeded: true,
    cleanupSucceeded: false,
    errorMessage: "ERROR: Failed to delete worktree.",
  });
  assert.deepEqual(cleanupFailurePlan, {
    reapplyCapturedModelSelection: false,
    closureFailed: true,
    mergeFailed: false,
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
        message: "ERROR: Failed to delete worktree.",
        level: "error",
      },
    ],
    postTransitionNotifications: [],
  });

  // 5. Unexpected thrown error caught with fallback restore: mergeAttempted false, parks in error.
  const thrownFallbackPlan = planMatchedSuccessFinalization({
    mergeAttempted: false,
    mergeSucceeded: false,
    cleanupSucceeded: true,
    errorMessage: "Unexpected git spawn error",
  });
  assert.equal(thrownFallbackPlan.closureFailed, true);
  assert.equal(thrownFallbackPlan.mergeFailed, false);
  assert.equal(thrownFallbackPlan.terminalWorkflowState, "error");
  assert.equal(thrownFallbackPlan.retainActivePromptRequest, true);
  assert.deepEqual(thrownFallbackPlan.preTransitionNotifications, [
    {
      kind: "retention_reminder",
      captureMessage: true,
      terminalDiagnostic: undefined,
    },
    {
      kind: "terminal_diagnostic",
      message: "Unexpected git spawn error",
      level: "error",
    },
  ]);
  assert.equal(thrownFallbackPlan.postTransitionNotifications.length, 0);

  // 6. Edge case preserving exact existing semantics: errorMessage set while merge and cleanup both succeeded.
  const nonClosureErrorPlan = planMatchedSuccessFinalization({
    mergeAttempted: true,
    mergeSucceeded: true,
    cleanupSucceeded: true,
    errorMessage: "Non-blocking diagnostic",
  });
  assert.deepEqual(nonClosureErrorPlan, {
    reapplyCapturedModelSelection: false,
    closureFailed: false,
    mergeFailed: false,
    terminalWorkflowState: "done",
    retainActivePromptRequest: false,
    preTransitionNotifications: [],
    postTransitionNotifications: [],
  });

  // 7. REQ-960: Merge SUCCEEDED + stash-restore FAILED -> closureFailed: true, mergeFailed: FALSE (do NOT claim merge failed!)
  const stashRestoreFailedPlan = planMatchedSuccessFinalization({
    mergeAttempted: true,
    mergeSucceeded: true,
    cleanupSucceeded: true,
    stashRestoreFailed: true,
    preservedStashOid: "deadbeef1234",
    errorMessage: "ERROR: Fast-forward merge succeeded, but restoring stash OID deadbeef1234 failed.",
  });
  assert.equal(stashRestoreFailedPlan.closureFailed, true);
  assert.equal(stashRestoreFailedPlan.mergeFailed, false);
  assert.equal(stashRestoreFailedPlan.terminalWorkflowState, "error");
  assert.equal(
    stashRestoreFailedPlan.preTransitionNotifications[1]?.kind === "terminal_diagnostic"
      && stashRestoreFailedPlan.preTransitionNotifications[1].message.includes("deadbeef1234"),
    true,
  );
  assert.equal(
    stashRestoreFailedPlan.preTransitionNotifications[1]?.kind === "terminal_diagnostic"
      && stashRestoreFailedPlan.preTransitionNotifications[1].message.includes("Fast-forward merge failed"),
    false,
  );
});
