/**
 * @file
 * @brief Registers the pi-usereq extension commands, tools, and configuration UI.
 * @details Bridges the standalone tool-runner layer into the pi extension API by registering prompt commands, agent tools, and interactive configuration menus. Runtime at module load is O(1); later behavior depends on the selected command or tool. Side effects include extension registration, UI updates, filesystem reads/writes, and delegated tool execution.
 */

/**
 * @brief Declares the runtime extension version string.
 * @details Reads the installed package metadata during module evaluation so exported version consumers stay aligned with the extension payload loaded by pi. Access complexity is O(1) after the cached metadata is initialized.
 */
export const VERSION = getInstallationPackageMetadata().version;

import fs from "node:fs";
import path from "node:path";
import type {
  AgentEndEvent,
  ExtensionAPI,
  ExtensionCommandContext,
  ExtensionContext,
  ToolInfo,
} from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { Text } from "@earendil-works/pi-tui";
import {
  buildMonolithicToolExecuteResult,
  normalizeToolFailure,
} from "./core/agent-tool-json.js";
/**
 * @brief Enumerates the search-tool scopes accepted by the search agent-tool registrations.
 * @details Restricts parameter-schema and prompt-guideline builders to the explicit-file and configured-source-directory selection modes. The alias is compile-time only and introduces no runtime cost.
 */
type FindToolScope = "explicit-files" | "configured-source-directories";
import {
  DEFAULT_CONTEXT_FILES_FLAG,
  DEFAULT_GIT_WORKTREE_PREFIX,
  DEFAULT_SRC_DIRS,
  createStaticCheckLanguageConfig,
  getDefaultConfig,
  getDefaultStaticCheckConfig,
  getGlobalConfigPath,
  getProjectConfigPath,
  loadConfig,
  normalizeConfigPaths,
  resolveEffectiveGitWorktreeEnabled,
  saveConfigWithDefaultPruning,
  type StaticCheckEntry,
  type StaticCheckLanguageConfig,
  type UseReqConfig,
} from "./core/config.js";
import {
  captureAgentFinalOutputReport,
  getCapturedAgentFinalOutputReport,
  parseAgentFinalOutput,
  type AgentFinalOutputReport,
} from "./core/agent-final-output.js";
import { ANSI_INTENSE_RED, openAnsiStyle } from "./core/ansi-style.js";
import {
  buildAgentFinalOutputAnsiPrintout,
  buildContextRetentionNotificationMessage,
} from "./core/retention-notification.js";
import {
  DEFAULT_PI_NOTIFY_CMD,
  DEFAULT_PI_NOTIFY_PUSHOVER_TEXT,
  DEFAULT_PI_NOTIFY_PUSHOVER_TITLE,
  DEFAULT_PI_NOTIFY_SOUND_HIGH_CMD,
  DEFAULT_PI_NOTIFY_SOUND_LOW_CMD,
  DEFAULT_PI_NOTIFY_SOUND_MID_CMD,
  cyclePiNotifySoundLevel,
  formatPiNotifyControlSequenceText,
  formatPiNotifyPushoverStatus,
  formatPiNotifyStatus,
  hasPiNotifyPushoverCredentials,
  normalizePiNotifyCommand,
  normalizePiNotifyPushoverCredential,
  normalizePiNotifyPushoverPriority,
  normalizePiNotifyTemplateValue,
  parsePiNotifyControlSequenceText,
  runPiNotifyEffects,
  type PiNotifyPushoverPriority,
  type PiNotifySoundLevel,
} from "./core/pi-notify.js";
import {
  bootstrapRuntimePathState,
  formatRuntimePathForDisplay,
  getInstallationPackageMetadata,
  getRuntimeBasePath,
  getRuntimeContextPath,
  setRuntimeGitPath,
} from "./core/path-context.js";
import { showPiUsereqSettingsMenu, type PiUsereqSettingsMenuChoice } from "./core/settings-menu.js";
import {
  comparePiUsereqStartupToolNames,
  PI_USEREQ_CUSTOM_TOOL_NAMES,
  PI_USEREQ_EMBEDDED_TOOL_NAMES,
  PI_USEREQ_STARTUP_TOOL_SET,
  isPiUsereqEmbeddedToolName,
  normalizeEnabledPiUsereqTools,
  type PiUsereqStartupToolName,
} from "./core/pi-usereq-tools.js";
import {
  computeContextOccupancyFacts,
  formatConfigMenuContextOccupancySuffix,
  formatContextFileSize,
  measureContextFileSizes,
  measureContextFileSizesAsync,
  prewarmContextFileMeasurements,
  sumEnabledContextFileTokens,
  type ContextFileName,
  type ContextFileSizeFacts,
} from "./core/context-file-size.js";
import {
  PROMPT_COMMAND_SUMMARY_CUSTOM_TYPE,
  renderPrompt,
  renderPromptCommandSummary,
  resolvePromptCommandFlowKind,
} from "./core/prompts.js";
import {
  abortPromptCommandExecution,
  activatePromptCommandExecution,
  classifyPromptCommandOutcome,
  finalizePromptCommandExecution,
  getPromptCommandErrorContext,
  establishPromptRunIdentity,
  preparePromptCommandExecution,
  PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE,
  reapplyPromptCommandSessionSelection,
  resolvePromptCommandMergeGate,
  restorePromptCommandExecution,
  validatePromptGitState,
  type PromptCommandExecutionPlan,
  type PromptCommandModelSelection,
  type PromptCommandModelSelectionSurface,
} from "./core/prompt-command-runtime.js";
import {
  REQ_REFERENCES_COMMAND_DESCRIPTION,
  executeReqReferencesCommandExecution,
  prepareReqReferencesCommandExecution,
} from "./core/req-references-command.js";
import {
  REQ_AUDIT_COMMAND_DESCRIPTION,
  executeReqAuditCommand,
  parseReqAuditProjectBase,
} from "./core/req-audit-command.js";
import {
  REQ_WTD_COMMAND_DESCRIPTION,
  executeReqWtdCommandExecution,
  prepareReqWtdCommandExecution,
  type ReqWtdCommandExecutionResult,
  type ReqWtdCommandPlan,
} from "./core/req-wtd-command.js";
import {
  NEXT_WORKFLOW_EMPTY_LIST_TEXT,
  REQ_CONTINUE_COMMAND_DESCRIPTION,
  captureNextWorkflowCommands,
  clearNextWorkflowCommands,
  formatNextWorkflowCommandTable,
  getNextWorkflowCommands,
  registerNextWorkflowCommandHandler,
  resolveNextWorkflowCommandHandler,
  resolveNextWorkflowEntryIndex,
  type NextWorkflowCommandHandler,
} from "./core/next-workflow.js";
import {
  REQ_PRINT_RESULT_COMMAND_DESCRIPTION,
  captureRetainedResultMessage,
  clearRetainedResultMessage,
  getRetainedResultMessage,
} from "./core/result-retention.js";
import {
  DEBUG_PROMPT_NAMES,
  DEBUG_WORKFLOW_STATES,
  DEFAULT_DEBUG_LOG_ON_STATUS,
  DEFAULT_DEBUG_PROMPTS_ENABLED,
  DEFAULT_DEBUG_PROMPTS_LOG_PATH,
  DEFAULT_DEBUG_STATUS_CHANGES,
  DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED,
  DEFAULT_DEBUG_WORKFLOW_EVENTS,
  capturePromptProviderRequestForDebug,
  clearActivePromptDebugRunIdentity,
  discardCapturedPromptErrorPayload,
  flushCapturedPromptErrorPayload,
  logDebugPromptContent,
  logDebugPromptEvent,
  logDebugPromptRequest,
  logDebugPromptWorkflowEvent,
  logDebugToolExecution,
  normalizeDebugEnabledPrompts,
  normalizeDebugEnabledTools,
  normalizeDebugLogOnStatus,
  normalizeDebugPromptsEnabled,
  normalizeDebugPromptsLogPath,
  normalizeDebugStatusChanges,
  normalizeDebugToolCommandsEnabled,
  normalizeDebugWorkflowEvents,
  resolveProviderErrorFlushStatusFromMessage,
  shouldLogDebugPromptWorkflowState,
  writeFlushedPromptProviderErrorResponse,
  type DebugLogOnStatus,
  type DebugWorkflowState,
  type PromptErrorReplayFacts,
} from "./core/debug-runtime.js";
import { PROMPT_COMMAND_NAMES } from "./core/prompt-command-catalog.js";
import { resolvePromptCommandUserRequest } from "./core/prompt-command-args.js";
import { hasAnalyzableSourceFiles, writeNoSourcePlaceholderDocument } from "./core/source-presence.js";
import { resolveRuntimeGitPath } from "./core/runtime-project-paths.js";
import {
  clearPersistedPromptCommandFinalizationSnapshot,
  clearPersistedPromptCommandRuntimeState,
  readPersistedPromptCommandFinalizationSnapshot,
  readPersistedPromptCommandRuntimeApi,
  readPersistedPromptCommandRuntimeState,
  writePersistedPromptCommandFinalizationSnapshot,
  writePersistedPromptCommandRuntimeApi,
  writePersistedPromptCommandRuntimeState,
  type PersistedPromptCommandRuntimeApi,
} from "./core/prompt-command-state.js";
import {
  drainDeferredNotifications,
  enqueueDeferredNotification,
  shouldReplayDeferredNotificationsOnSessionStart,
} from "./core/notification-replay.js";
import {
  consumePiHostVersionWarningForSessionStart,
  schedulePiHostVersionProbe,
} from "./core/pi-host-version.js";
import { ensureBundledResourcesAccessible, readBundledPromptDescription } from "./core/resources.js";
import {
  appendCommandReportEntry,
  buildCommandReportErrorEntryData,
  buildReqReferencesCommandReportEntryData,
  registerCommandReportEntryRenderer,
} from "./core/command-report-entry.js";
import { ReqError } from "./core/errors.js";
import { deployPiUsereqLauncher, deployUserBinPiUsereqLauncher, isPiPackageInstallation } from "./core/bin-deploy.js";
import {
  claimPiUsereqExtensionActivation,
  releasePiUsereqExtensionActivation,
} from "./core/extension-instance-guard.js";
import {
  PI_USEREQ_STATUS_HOOK_NAMES,
  createPiUsereqStatusController,
  disposePiUsereqStatusController,
  getPiUsereqRuntimeSoundLevel,
  isPiUsereqWorkflowStartable,
  isStaleExtensionContextError,
  renderPiUsereqStatus,
  resynchronizePersistedTerminalWorkflowState,
  resolveModelContextWindowTokens,
  setPiUsereqRuntimeSoundLevel,
  setPiUsereqStatusConfig,
  setPiUsereqWorkflowRequest,
  setPiUsereqWorkflowState,
  shouldPreservePromptCommandStateOnShutdown,
  shouldResetWorkflowStateOnSessionStart,
  updateExtensionStatus,
  type PiUsereqPromptRequest,
  type PiUsereqStatusController,
  type PiUsereqStatusHookName,
} from "./core/extension-status.js";
import {
  runCompress,
  runFilesCompress,
  runFilesSearch,
  runFilesStaticCheck,
  runFilesSummarize,
  runFilesTokens,
  runProjectStaticCheck,
  runReferences,
  runSearch,
  runSummarize,
  runTokens,
  type ToolResult,
} from "./core/tool-runner.js";
import { runResultJsonValidator } from "./core/result-json-validator.js";
import { LANGUAGE_TAGS } from "./core/find-constructs.js";
import {
  checkDefaultCheckersAvailability,
  getSupportedStaticCheckLanguageSupport,
} from "./core/static-check.js";
import { makeRelativeIfContainsProject, shellSplit } from "./core/utils.js";

/**
 * @brief Describes the optional shortcut-registration surface used by pi-usereq.
 * @details Narrows the runtime API to the documented `registerShortcut(...)`
 * method so the extension can remain compatible with offline harnesses that do
 * not implement shortcut capture. Compile-time only and introduces no runtime
 * cost.
 */
interface PiShortcutRegistrar {
  registerShortcut?: (
    shortcut: string,
    options: {
      description?: string;
      handler: (ctx: ExtensionCommandContext) => Promise<void> | void;
    },
  ) => void;
}

/**
 * @brief Resolves the effective project base from a working directory.
 * @details Normalizes the provided cwd into an absolute path without consulting configuration. Time complexity is O(1). No I/O side effects occur.
 * @param[in] cwd {string} Current working directory.
 * @return {string} Absolute project base path.
 */
function getProjectBase(cwd: string): string {
  const runtimeBasePath = getRuntimeBasePath(cwd);
  if (fs.existsSync(runtimeBasePath)) {
    return runtimeBasePath;
  }
  bootstrapRuntimePathState(cwd, {
    gitPath: resolveRuntimeGitPath(cwd),
  });
  return getRuntimeBasePath(cwd);
}

/**
 * @brief Resolves a safe process working directory for extension-load paths.
 * @details Returns `process.cwd()` when available and falls back to absolute `PWD`, `HOME`, or `/` when the current shell directory has been deleted. Runtime is O(1). No external state is mutated.
 * @return {string} Absolute fallback-safe process working directory.
 */
function getProcessCwdSafe(): string {
  try {
    return process.cwd();
  } catch {
    const fallbackCwd = process.env.PWD ?? process.env.HOME ?? path.sep;
    return path.isAbsolute(fallbackCwd)
      ? fallbackCwd
      : path.resolve(path.sep, fallbackCwd);
  }
}

/**
 * @brief Resolves the live working directory used for bootstrap-sensitive flows.
 * @details Prefers the supplied cwd when it still exists. Otherwise reuses the tracked runtime context path when it remains live, then the tracked runtime base path, and finally a process-safe cwd so deleted worktree paths retained by stale contexts cannot poison later prompt preflight or lifecycle bootstrap. Runtime is O(1) plus bounded filesystem probes. No external state is mutated.
 * @param[in] cwd {string} Candidate context cwd.
 * @return {string} Existing absolute cwd used for bootstrap work.
 */
function resolveLiveBootstrapCwd(cwd: string): string {
  const normalizedCwd = path.resolve(cwd);
  if (fs.existsSync(normalizedCwd)) {
    return normalizedCwd;
  }
  const processCwd = getProcessCwdSafe();
  const runtimeContextPath = getRuntimeContextPath(processCwd);
  if (fs.existsSync(runtimeContextPath)) {
    return runtimeContextPath;
  }
  const runtimeBasePath = getRuntimeBasePath(processCwd);
  return fs.existsSync(runtimeBasePath) ? runtimeBasePath : processCwd;
}

/**
 * @brief Best-effort synchronizes one context `cwd` mirror with bootstrap reality.
 * @details Applies the resolved live cwd to the supplied context when writable and ignores stale or read-only mirrors so command bootstrap can continue using authoritative filesystem probes. Runtime is O(1). Side effects are limited to optional `ctx.cwd` mutation.
 * @param[in,out] ctx {{ cwd?: string }} Mutable context-like object.
 * @param[in] cwd {string} Resolved live cwd.
 * @return {void} No return value.
 */
function syncContextCwdMirror(ctx: { cwd?: string }, cwd: string): void {
  if (ctx.cwd === cwd) {
    return;
  }
  try {
    Reflect.set(ctx, "cwd", cwd);
  } catch {
    // Ignore stale or read-only context mirrors.
  }
}

/**
 * @brief Loads the effective configuration anchored at one exact prompt-run project base.
 * @details Reads the split local and global configuration scoped to the supplied absolute `projectBase` without consulting the shared runtime path state, because during worktree-backed prompt runs the runtime `base-path` resolves to the execution checkout whose untracked `.pi-usereq.json` is absent while the prompt debug gating configuration lives at the original project base that also produced the `-request` and `-prompt` debug files. Runtime is dominated by config I/O. Side effects are limited to filesystem reads.
 * @param[in] projectBase {string} Absolute original project base path recorded in the prompt execution plan.
 * @return {UseReqConfig} Effective configuration anchored at the exact supplied project base.
 * @satisfies REQ-416, REQ-421
 */
function loadPromptRunBaseConfig(projectBase: string): UseReqConfig {
  return normalizeConfigPaths(projectBase, loadConfig(projectBase));
}

/**
 * @brief Builds the replay facts captured beside one provider request payload.
 * @details Reads the provider, API, base URL, model identifier, thinking level, context-window, and max-output-token facts from the live extension-context model plus the execution-session file from the live prompt execution plan so the error-stage replay sidecar can emit ready-to-use `curl` and `pi` replay command lines without live runtime state at flush time. Degrades every fact to `undefined` when the runtime model is unavailable so the capture never aborts. Runtime is O(1). No external state is mutated.
 * @param[in] ctx {ExtensionContext} Active extension context supplying the live model and thinking level.
 * @param[in] executionSessionFile {string | undefined} Persisted execution-session file of the active prompt run retained per REQ-209.
 * @return {PromptErrorReplayFacts} Replay facts consumed by the error-stage sidecar writer.
 * @satisfies REQ-430
 */
function buildPromptProviderReplayFacts(
  ctx: ExtensionContext,
  executionSessionFile: string | undefined,
): PromptErrorReplayFacts {
  const model = ctx.model;
  return {
    modelId: model?.id,
    provider: model?.provider,
    api: model?.api,
    baseUrl: model?.baseUrl,
    thinkingLevel: ctx.thinkingLevel,
    contextWindow: model?.contextWindow,
    maxTokens: model?.maxTokens,
    executionSessionFile,
  };
}

/**
 * @brief Loads project configuration for the extension runtime.
 * @details Resolves the project base, loads persisted config, and normalizes configured directory paths without reading or persisting runtime-derived `base-path` or `git-path` metadata. Runtime is dominated by config I/O. Side effects are limited to filesystem reads.
 * @param[in] cwd {string} Current working directory.
 * @return {UseReqConfig} Effective project configuration.
 * @satisfies REQ-030, REQ-145, REQ-146
 */
function loadProjectConfig(cwd: string): UseReqConfig {
  const projectBase = getProjectBase(cwd);
  return normalizeConfigPaths(projectBase, loadConfig(projectBase));
}

/**
 * @brief Describes the execute-result surface reused by debug tool wrapper commands.
 * @details Narrows debug slash-command handlers to the same monolithic content-plus-execution wrapper returned by agent tools so editor output and notifications can reuse shared extraction helpers. The alias is compile-time only and introduces no runtime cost.
 */
type DebugToolCommandExecuteResult = ReturnType<typeof buildMonolithicToolExecuteResult>;

/**
 * @brief Tests whether debug tool wrapper commands should be registered for one runtime cwd.
 * @details Loads the effective project configuration for the supplied cwd and returns `true` only when `DEBUG_TOOL_COMMANDS_ENABLED` resolves to `enable`. Malformed or unreadable config payloads degrade to `false` so extension activation never aborts while deciding whether to register optional debug commands. Runtime is dominated by config I/O. Side effects are limited to filesystem reads.
 * @param[in] cwd {string} Candidate runtime working directory.
 * @return {boolean} `true` when debug tool wrapper commands should be registered.
 * @satisfies REQ-323
 */
function shouldRegisterDebugToolCommands(cwd: string): boolean {
  try {
    return normalizeDebugToolCommandsEnabled(loadProjectConfig(cwd).DEBUG_TOOL_COMMANDS_ENABLED) === "enable";
  } catch {
    return false;
  }
}

/**
 * @brief Writes one debug tool-wrapper result into the editor and emits a status notification.
 * @details Extracts the primary monolithic content text from the wrapped tool result, forwards that exact text to the editor, and emits an informational or error notification keyed by the tool exit code. Runtime is O(n) in output length. Side effects include editor-text mutation and UI notifications.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in] commandName {string} Invoked debug slash-command name without the leading `/`.
 * @param[in] result {DebugToolCommandExecuteResult} Wrapped tool execution result.
 * @return {void} No return value.
 * @satisfies REQ-324
 */
function writeDebugToolCommandResultToEditor(
  ctx: ExtensionCommandContext,
  commandName: string,
  result: DebugToolCommandExecuteResult,
): void {
  const outputText = getMonolithicToolText(result);
  ctx.ui.setEditorText(outputText);
  const succeeded = result.details.execution.code === 0;
  ctx.ui.notify(
    succeeded
      ? `Wrote /${commandName} output to the editor.`
      : `FAILED: Wrote /${commandName} output to the editor.`,
    succeeded ? "info" : "error",
  );
}

/**
 * @brief Executes one config-gated debug tool wrapper slash command.
 * @details Resolves a live cwd for the invoking command context, refreshes runtime path state, loads the effective project configuration, rejects execution when debug tool wrapper commands are disabled, and otherwise writes the selected wrapped tool output into the editor. Runtime is dominated by the delegated tool runner. Side effects include runtime-path bootstrap, filesystem reads, optional tool side effects, editor-text mutation, and UI notifications.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in] commandName {string} Invoked debug slash-command name without the leading `/`.
 * @param[in] operation {(projectBase: string, config: UseReqConfig) => DebugToolCommandExecuteResult} Wrapped tool executor.
 * @return {void} No return value.
 * @throws {ReqError} Throws when debug tool wrapper commands are disabled for the active project.
 * @satisfies REQ-324, REQ-325
 */
function executeDebugToolCommand(
  ctx: ExtensionCommandContext,
  commandName: string,
  operation: (projectBase: string, config: UseReqConfig) => DebugToolCommandExecuteResult,
): void {
  const commandCwd = resolveLiveBootstrapCwd(ctx.cwd);
  syncContextCwdMirror(ctx, commandCwd);
  bootstrapRuntimePathState(commandCwd, {
    gitPath: resolveRuntimeGitPath(commandCwd),
  });
  const projectBase = getProjectBase(commandCwd);
  const config = loadProjectConfig(commandCwd);
  if (normalizeDebugToolCommandsEnabled(config.DEBUG_TOOL_COMMANDS_ENABLED) !== "enable") {
    const message = `ERROR: /${commandName} is disabled by Debug > Enable debug commands for tools.`;
    notifyContextSafely(ctx, message, "error");
    throw new ReqError(message, 1);
  }
  writeDebugToolCommandResultToEditor(ctx, commandName, operation(projectBase, config));
}

/**
 * @brief Registers config-gated debug slash-command wrappers for selected project analysis tools.
 * @details Registers `debug-compress`, `debug-references`, `debug-static-check`, `debug-summarize`, and `debug-tokens` as extension commands that reuse the same runner paths as the corresponding agent tools and write the resulting monolithic text into the editor instead of the LLM content channel. Re-registering the same commands is idempotent because pi keeps the latest same-extension command definition per name. Runtime is O(1) for registration; handler cost depends on the selected runner. Side effects include command registration.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @return {void} No return value.
 * @satisfies DES-015, REQ-323, REQ-324, REQ-325
 */
function registerDebugToolCommands(pi: ExtensionAPI): void {
  const registerDebugToolCommand = (
    commandName: string,
    description: string,
    operation: (projectBase: string, config: UseReqConfig) => DebugToolCommandExecuteResult,
  ): void => {
    pi.registerCommand(commandName, {
      description,
      handler: async (_args, ctx) => {
        executeDebugToolCommand(ctx, commandName, operation);
      },
    });
  };

  registerDebugToolCommand(
    "debug-compress",
    "Run compress and write the tool output into the editor",
    (projectBase, config) => executeMonolithicTool(() => runCompress(projectBase, config)),
  );
  registerDebugToolCommand(
    "debug-references",
    "Run references and write the tool output into the editor",
    (projectBase, config) => executeStatusTool(() => runReferences(projectBase, config)),
  );
  registerDebugToolCommand(
    "debug-static-check",
    "Run static-check and write the tool output into the editor",
    (projectBase, config) => executeMonolithicTool(() => runProjectStaticCheck(projectBase, config)),
  );
  registerDebugToolCommand(
    "debug-summarize",
    "Run summarize and write the tool output into the editor",
    (projectBase, config) => executeMonolithicTool(() => runSummarize(projectBase, config)),
  );
  registerDebugToolCommand(
    "debug-tokens",
    "Run tokens and write the tool output into the editor",
    (projectBase, config) => executeMonolithicTool(() => runTokens(projectBase, config)),
  );
}

/**
 * @brief Persists effective project configuration from the extension runtime with default-equal pruning.
 * @details Resolves the project base, normalizes configured local directory paths into project-relative form, and delegates split local/global persistence to `saveConfigWithDefaultPruning` so the global `enabled-tools` entry is removed when the effective selection equals the default-enabled selection and `static-check` entries restored to their documented defaults are removed from both persisted payloads without serializing runtime-derived path metadata. Runtime is O(n) in config size. Side effects include config-file writes.
 * @param[in] cwd {string} Current working directory.
 * @param[in] config {UseReqConfig} Effective configuration to persist.
 * @return {void} No return value.
 * @satisfies REQ-146, REQ-315, REQ-831, REQ-832, REQ-833, REQ-834, REQ-835, REQ-836
 */
function saveProjectConfig(cwd: string, config: UseReqConfig): void {
  const projectBase = getProjectBase(cwd);
  saveConfigWithDefaultPruning(projectBase, normalizeConfigPaths(projectBase, config));
}

/**
 * @brief Formats the current local config path for top-level menu display.
 * @details Resolves `<base-path>/.pi-usereq.json` from the cwd-derived project base and reuses the shared runtime-path formatter so the `Show local configuration` row uses the documented `~`-relative display contract. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] cwd {string} Current working directory.
 * @return {string} `~`-relative or absolute local config-path display value.
 * @satisfies REQ-162
 */
function formatLocalConfigPathForMenu(cwd: string): string {
  return formatRuntimePathForDisplay(
    getProjectConfigPath(getProjectBase(cwd)),
  );
}

/**
 * @brief Formats the current global config path for top-level menu display.
 * @details Resolves `~/.config/pi-usereq/config.json` through the shared runtime-path formatter so the `Show global configuration` row uses the documented `~`-relative display contract. Runtime is O(p) in path length. No external state is mutated.
 * @return {string} `~`-relative or absolute global config-path display value.
 * @satisfies REQ-319
 */
function formatGlobalConfigPathForMenu(): string {
  return formatRuntimePathForDisplay(getGlobalConfigPath());
}

/**
 * @brief Builds the standardized terminal rows appended to every configuration menu.
 * @details Returns the canonical value-less `Reset defaults` row so all configuration menus and descendant selector menus share the same terminal ordering contract without rendering `Save and close`. Runtime is O(1). No external state is mutated.
 * @param[in] options {{ resetDefaultsDescription: string }} Menu-specific terminal-row metadata.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered terminal menu rows.
 * @satisfies REQ-193
 */
function buildTerminalSettingsMenuChoices(options: {
  resetDefaultsDescription: string;
}): PiUsereqSettingsMenuChoice[] {
  return [
    {
      id: "reset-defaults",
      label: "Reset defaults",
      value: "",
      description: options.resetDefaultsDescription,
    },
  ];
}

/**
 * @brief Describes one pending reset value change shown in confirmation menus.
 * @details Stores the row label plus its previous and next values so reset-confirmation submenus can expose machine-readable and human-verifiable change previews. The interface is compile-time only and introduces no runtime cost.
 */
interface ResetConfirmationChange {
  label: string;
  previousValue: string;
  nextValue: string;
}

/**
 * @brief Formats one reset-confirmation value pair for menu display.
 * @details Serializes the previous and next values into a deterministic `previous -> next` preview string used by confirmation submenus. Runtime is O(n) in combined value length. No external state is mutated.
 * @param[in] previousValue {string} Current persisted value.
 * @param[in] nextValue {string} Candidate default value.
 * @return {string} Rendered preview string.
 */
function formatResetConfirmationValue(previousValue: string, nextValue: string): string {
  return `${previousValue} -> ${nextValue}`;
}

/**
 * @brief Builds the shared settings-menu choices for one reset-confirmation submenu.
 * @details Renders each pending changed value as a disabled preview row, appends explicit approve and abort actions, and falls back to one disabled no-op row when no values would change. Runtime is O(n) in changed-value count. No external state is mutated.
 * @param[in] changes {ResetConfirmationChange[]} Changed-value preview rows.
 * @param[in] approveDescription {string} Description for the approve action.
 * @param[in] abortDescription {string} Description for the abort action.
 * @return {PiUsereqSettingsMenuChoice[]} Reset-confirmation submenu choices.
 */
function buildResetConfirmationChoices(
  changes: ResetConfirmationChange[],
  approveDescription: string,
  abortDescription: string,
): PiUsereqSettingsMenuChoice[] {
  const previewRows = changes.length > 0
    ? changes.map((change, index) => ({
      id: `reset-preview:${index}`,
      label: change.label,
      value: formatResetConfirmationValue(change.previousValue, change.nextValue),
      description: `Reset ${change.label} from ${change.previousValue} to ${change.nextValue}.`,
      disabled: true,
      labelTone: "dim" as const,
      valueTone: "dim" as const,
    }))
    : [{
      id: "reset-preview:none",
      label: "No value changes",
      value: "unchanged",
      description: "Approving the reset leaves the current values unchanged.",
      disabled: true,
      labelTone: "dim" as const,
      valueTone: "dim" as const,
    }];
  return [
    ...previewRows,
    {
      id: "reset-approve",
      label: "Approve reset",
      value: `${changes.length} changes`,
      description: approveDescription,
    },
    {
      id: "reset-abort",
      label: "Abort reset",
      value: "keep current",
      description: abortDescription,
    },
  ];
}

/**
 * @brief Opens one explicit reset-confirmation submenu.
 * @details Uses the shared settings-menu renderer to show every changed value before reset application and returns `true` only when the user selects the explicit approval action. Runtime depends on user interaction count. Side effects are limited to transient custom-UI rendering.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in] title {string} Confirmation submenu title.
 * @param[in] changes {ResetConfirmationChange[]} Changed-value preview rows.
 * @param[in] approveDescription {string} Description for the approve action.
 * @param[in] abortDescription {string} Description for the abort action.
 * @return {Promise<boolean>} `true` when the reset is explicitly approved.
 */
async function confirmResetChanges(
  ctx: ExtensionCommandContext,
  title: string,
  changes: ResetConfirmationChange[],
  approveDescription: string,
  abortDescription: string,
): Promise<boolean> {
  const choice = await showPiUsereqSettingsMenu(
    ctx,
    title,
    buildResetConfirmationChoices(changes, approveDescription, abortDescription),
  );
  return choice === "reset-approve";
}

/**
 * @brief Writes one already-persisted config file text into the editor.
 * @details Reads the target config file from disk after the caller has saved any pending changes and forwards the exact persisted text into the editor. Runtime is O(n) in serialized config size. Side effects include filesystem reads and editor-text mutation.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in] configPath {string} Absolute persisted config path.
 * @return {void} No return value.
 */
function writePersistedConfigToEditor(
  ctx: ExtensionCommandContext,
  configPath: string,
): void {
  ctx.ui.setEditorText(fs.readFileSync(configPath, "utf8"));
}

/**
 * @brief Writes the already-persisted local configuration file text into the editor.
 * @details Reads `<base-path>/.pi-usereq.json` from disk after the caller has saved any pending local and global configuration changes, then forwards that exact persisted text into the editor. Runtime is O(n) in serialized config size. Side effects include filesystem reads and editor-text mutation.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in] cwd {string} Current working directory.
 * @return {void} No return value.
 * @satisfies REQ-031
 */
function writePersistedLocalConfigToEditor(
  ctx: ExtensionCommandContext,
  cwd: string,
): void {
  const projectBase = getProjectBase(cwd);
  writePersistedConfigToEditor(ctx, getProjectConfigPath(projectBase));
}

/**
 * @brief Writes the already-persisted global configuration file text into the editor.
 * @details Reads `~/.config/pi-usereq/config.json` from disk after the caller has saved any pending local and global configuration changes, then forwards that exact persisted text into the editor. Runtime is O(n) in serialized config size. Side effects include filesystem reads and editor-text mutation.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @return {void} No return value.
 * @satisfies REQ-318
 */
function writePersistedGlobalConfigToEditor(
  ctx: ExtensionCommandContext,
): void {
  writePersistedConfigToEditor(ctx, getGlobalConfigPath());
}

/**
 * @brief Maps search-tool language identifiers to stable registration labels.
 * @details Preserves the canonical capitalization used by tool descriptions so supported-tag guidance remains deterministic across inspection snapshots. Access complexity is O(1).
 */
const FIND_TOOL_LANGUAGE_LABELS: Record<string, string> = {
  c: "C",
  cpp: "Cpp",
  csharp: "Csharp",
  elixir: "Elixir",
  go: "Go",
  haskell: "Haskell",
  java: "Java",
  javascript: "Javascript",
  kotlin: "Kotlin",
  lua: "Lua",
  perl: "Perl",
  php: "Php",
  python: "Python",
  ruby: "Ruby",
  rust: "Rust",
  scala: "Scala",
  shell: "Shell",
  swift: "Swift",
  typescript: "Typescript",
  zig: "Zig",
};

/**
 * @brief Defines the stable language order used by search-tool supported-tag guidance.
 * @details Keeps registration descriptions aligned with the repository-supported language matrix and preserves deterministic inspection snapshots. Access complexity is O(1).
 */
const FIND_TOOL_LANGUAGE_ORDER = [
  "c",
  "cpp",
  "csharp",
  "elixir",
  "go",
  "haskell",
  "java",
  "javascript",
  "kotlin",
  "lua",
  "perl",
  "php",
  "python",
  "ruby",
  "rust",
  "scala",
  "shell",
  "swift",
  "typescript",
  "zig",
] as const;

/**
 * @brief Builds the supported-tag guidance lines embedded in search-tool registrations.
 * @details Emits one deterministic line per supported language containing its canonical registration label and sorted tag list so downstream agents can specialize requests without invoking the tool first. Runtime is O(l * t log t). No side effects occur.
 * @return {string[]} Supported-tag guidance lines.
 */
function buildSearchToolSupportedTagGuidelines(): string[] {
  return FIND_TOOL_LANGUAGE_ORDER
    .filter((language) => language in LANGUAGE_TAGS)
    .map((language) => `Supported tags [${FIND_TOOL_LANGUAGE_LABELS[language]}]: ${[...LANGUAGE_TAGS[language]!].sort().join(", ")}`);
}

/**
 * @brief Builds the schema description for one search-tool registration.
 * @details Specializes the explicit-file and configured-directory input contracts while documenting the monolithic markdown output channel and minimal execution details shape. Runtime is O(1). No side effects occur.
 * @param[in] scope {FindToolScope} Search-tool scope.
 * @return {string} Parameter-schema description.
 */
function buildSearchToolSchemaDescription(scope: FindToolScope): string {
  const inputContract = scope === "explicit-files"
    ? "Input contract: tag + pattern + files[]."
    : "Input contract: tag + pattern. Scope is the configured src-dir list resolved from the current project configuration.";
  return `${inputContract} Output contract: monolithic markdown in content[0].text plus details.execution diagnostics. Regex matches construct names only.`;
}

/**
 * @brief Builds the prompt-guideline set for one search-tool registration.
 * @details Encodes scope selection, monolithic markdown output semantics, regex semantics, always-on line-number behavior, tag-filter rules, and the full language-to-tag matrix as stable agent-oriented strings. Runtime is O(l * t log t). No side effects occur.
 * @param[in] scope {FindToolScope} Search-tool scope.
 * @return {string[]} Prompt-guideline strings.
 */
function buildSearchToolPromptGuidelines(scope: FindToolScope): string[] {
  const scopeLine = scope === "explicit-files"
    ? "Scope: explicit source files selected by files[]; caller order is preserved; each item may be project-relative or absolute."
    : "Scope: resolve src-dir from the current project configuration and scan the configured source surface from the current working directory.";
  return [
    scopeLine,
    "Output contract: monolithic markdown in content[0].text; details.execution preserves only exit code and residual diagnostics.",
    "Regex rule: pattern is applied to construct names only with JavaScript RegExp search semantics; it never matches construct bodies; use ^...$ for exact-name matching.",
    "Tag rule: tag is pipe-separated and case-insensitive; unsupported tags are ignored.",
    "Line-number behavior: fenced code block lines always include original source line-number prefixes; excerpt content reproduces matched construct source lines as-is, including comments.",
    "Failure contract: invalid tag filters, invalid regex patterns, unsupported extensions, unsupported tag-language combinations, no-match files, and analysis failures surface through details.execution diagnostics.",
    ...buildSearchToolSupportedTagGuidelines(),
  ];
}

/**
 * @brief Describes the monolithic tool-result surface consumed by tool-row renderers.
 * @details Narrows execute-result data to the primary text content block plus the minimal `details.execution` metadata returned by monolithic tool wrappers. The alias is compile-time only and introduces no runtime cost.
 */
type MonolithicToolRenderResult = {
  content?: Array<{ type?: string; text?: string }>;
  details?: {
    execution?: {
      code?: number;
      stderr_lines?: string[];
      stderr?: string;
    };
  };
};

/**
 * @brief Extracts the primary monolithic text block from one tool result.
 * @details Returns the first text content block when present and falls back to an empty string when the tool emitted no LLM-facing content. Runtime is O(1). No external state is mutated.
 * @param[in] result {MonolithicToolRenderResult} Tool result wrapper.
 * @return {string} Primary monolithic content text.
 */
function getMonolithicToolText(result: MonolithicToolRenderResult): string {
  const firstBlock = result.content?.find((entry) => entry?.type === "text" && typeof entry.text === "string");
  return typeof firstBlock?.text === "string" ? firstBlock.text : "";
}

/**
 * @brief Reads the first residual execution error string from one monolithic tool result.
 * @details Prefers the first `stderr_lines` entry when present and otherwise falls back to the first line of `stderr`. Runtime is O(1) plus first-line split cost. No external state is mutated.
 * @param[in] result {MonolithicToolRenderResult} Tool result wrapper.
 * @return {string | undefined} First residual execution error string.
 */
function getMonolithicToolErrorText(result: MonolithicToolRenderResult): string | undefined {
  const stderrLines = result.details?.execution?.stderr_lines;
  if (Array.isArray(stderrLines) && stderrLines.length > 0 && typeof stderrLines[0] === "string") {
    return stderrLines[0];
  }
  const stderrText = result.details?.execution?.stderr;
  if (typeof stderrText !== "string" || stderrText === "") {
    return undefined;
  }
  return stderrText.split(/\r?\n/)[0] || undefined;
}

/**
 * @brief Formats one scalar or structural tool argument for compact render summaries.
 * @details Truncates long strings, compresses arrays into short previews, and renders plain object arguments as key indexes so collapsed tool rows stay compact while still exposing the essential invocation shape. Runtime is O(n) in preview size. No external state is mutated.
 * @param[in] value {unknown} Candidate tool argument value.
 * @return {string | undefined} Compact preview string or `undefined` when the value carries no useful summary.
 */
function formatCompactToolArgumentValue(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value === "string") {
    const compactText = value.length > 28 ? `${value.slice(0, 25)}...` : value;
    return JSON.stringify(compactText);
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return undefined;
    }
    const renderedItems = value
      .slice(0, 2)
      .map((item) => formatCompactToolArgumentValue(item))
      .filter((item): item is string => typeof item === "string");
    if (renderedItems.length === 0) {
      return `[${value.length}]`;
    }
    return value.length <= 2
      ? `[${renderedItems.join(", ")}]`
      : `[${renderedItems.join(", ")}, ...+${value.length - 2}]`;
  }
  if (typeof value === "object") {
    const keys = Object.keys(value as Record<string, unknown>);
    if (keys.length === 0) {
      return undefined;
    }
    return keys.length <= 2
      ? `{${keys.join(",")}}`
      : `{${keys.slice(0, 2).join(",")},...+${keys.length - 2}}`;
  }
  return undefined;
}

/**
 * @brief Builds the compact invocation summary appended to collapsed tool rows.
 * @details Renders only caller-supplied parameters that have stable, non-empty compact previews and joins them in insertion order so agents can infer how the tool was used without expanding the full result. Runtime is O(n) in argument count and preview size. No external state is mutated.
 * @param[in] args {Record<string, unknown> | undefined} Current tool call arguments.
 * @return {string} Compact invocation summary prefixed with one separating space, or the empty string when no useful preview exists.
 */
function buildCompactToolInvocationText(args: Record<string, unknown> | undefined): string {
  if (!args) {
    return "";
  }
  const entries = Object.entries(args)
    .map(([key, value]) => {
      const renderedValue = formatCompactToolArgumentValue(value);
      return renderedValue === undefined ? undefined : `${key}=${renderedValue}`;
    })
    .filter((entry): entry is string => typeof entry === "string");
  return entries.length === 0 ? "" : ` ${entries.join(" · ")}`;
}

/**
 * @brief Builds the compact default text for one monolithic tool result row.
 * @details Prefers the tool name, compact invocation preview, and success marker for collapsed rows, and falls back to residual execution diagnostics when the tool failed before completing successfully. Runtime is O(n) in compact argument-preview size. No external state is mutated.
 * @param[in] toolName {string} Registered tool name.
 * @param[in] result {MonolithicToolRenderResult} Tool result wrapper.
 * @param[in] args {Record<string, unknown> | undefined} Current tool call arguments.
 * @return {string} Compact single-line summary.
 */
function summarizeStructuredToolResult(
  toolName: string,
  result: MonolithicToolRenderResult,
  args?: Record<string, unknown>,
): string {
  const success = result.details?.execution?.code === undefined
    ? true
    : result.details.execution.code === 0;
  const prefix = success ? "✓" : "✗";
  const invocationText = buildCompactToolInvocationText(args);
  const errorText = getMonolithicToolErrorText(result);
  if (!success && errorText) {
    return `${prefix} ${toolName}${invocationText}: ${errorText}`;
  }
  return `${prefix} ${toolName}${invocationText}`;
}

/**
 * @brief Builds a custom `renderResult` implementation for one monolithic tool.
 * @details Reuses a mutable `Text` component when possible, keeps the default collapsed row compact with essential invocation parameters plus result status, and reveals the full monolithic content only when the tool row is expanded. Runtime is O(n) in expanded content length and compact argument-preview size. No external state is mutated.
 * @param[in] toolName {string} Registered tool name.
 * @return {(result: MonolithicToolRenderResult, options: { expanded?: boolean; isPartial?: boolean }, _theme: unknown, context: { args?: unknown; lastComponent?: unknown }) => Text} Custom result renderer.
 * @satisfies REQ-210
 */
function buildStructuredToolRenderResult(toolName: string) {
  return (
    result: MonolithicToolRenderResult,
    options: { expanded?: boolean; isPartial?: boolean },
    _theme: unknown,
    context: { args?: unknown; lastComponent?: unknown },
  ): Text => {
    const toolCallArgs =
      context.args !== null && typeof context.args === "object"
        ? (context.args as Record<string, unknown>)
        : undefined;
    const textComponent = context.lastComponent instanceof Text
      ? context.lastComponent
      : new Text("", 0, 0);
    if (options.isPartial) {
      textComponent.setText(`… ${toolName}`);
      return textComponent;
    }
    const compactText = summarizeStructuredToolResult(toolName, result, toolCallArgs);
    const fullText = getMonolithicToolText(result);
    textComponent.setText(options.expanded && fullText !== "" ? fullText : compactText);
    return textComponent;
  };
}

/**
 * @brief Executes one CLI-style runner for a monolithic agent tool.
 * @details Reuses the standalone tool-runner contract, normalizes thrown failures into `ToolResult`, and wraps the selected stdout or stderr text into the monolithic content channel. Runtime is dominated by the delegated runner. Side effects depend on the selected tool.
 * @param[in] operation {() => ToolResult} Runner callback.
 * @return {ReturnType<typeof buildMonolithicToolExecuteResult>} Monolithic tool execute result.
 */
function executeMonolithicTool(operation: () => ToolResult): ReturnType<typeof buildMonolithicToolExecuteResult> {
  try {
    return buildMonolithicToolExecuteResult(operation());
  } catch (error) {
    return buildMonolithicToolExecuteResult(normalizeToolFailure(error));
  }
}

/**
 * @brief Executes one CLI-style runner for a status-only agent tool.
 * @details Reuses the standalone tool-runner contract, preserves `content[0].text` as the status-only `success` or `error: <diagnostic>` payload, and strips success-path `stdout_lines` so `details.execution` stays limited to the numeric code plus optional residual stderr diagnostics. Runtime is dominated by the delegated runner. Side effects depend on the selected tool.
 * @param[in] operation {() => ToolResult} Runner callback.
 * @return {ReturnType<typeof buildMonolithicToolExecuteResult>} Status-only tool execute result.
 * @satisfies REQ-294, REQ-295, REQ-296
 */
function executeStatusTool(operation: () => ToolResult): ReturnType<typeof buildMonolithicToolExecuteResult> {
  const normalizeExecution = (
    payload: ReturnType<typeof buildMonolithicToolExecuteResult>,
  ): ReturnType<typeof buildMonolithicToolExecuteResult> => {
    const execution = payload.details.execution;
    return {
      content: payload.content,
      details: {
        execution: {
          code: execution.code,
          ...(Array.isArray(execution.stderr_lines) && execution.stderr_lines.length > 0
            ? { stderr_lines: execution.stderr_lines }
            : {}),
        },
      },
    };
  };

  try {
    return normalizeExecution(buildMonolithicToolExecuteResult(operation()));
  } catch (error) {
    const failure = normalizeToolFailure(error);
    const diagnostic = failure.stderr.trim().replace(/^(Error|error):\s*/u, "") || "unknown failure";
    return normalizeExecution(buildMonolithicToolExecuteResult({
      stdout: "",
      stderr: `error: ${diagnostic}`,
      code: failure.code,
    }));
  }
}

/**
 * @brief Starts delivery of one rendered prompt into the current active session.
 * @details Prefers the replacement-session `sendMessage(...)` helper exposed by `withSession(...)` callbacks after session replacement so post-switch prompt delivery never reuses stale pre-switch session-bound extension objects. Delivers the rendered prompt as a `display:false` custom message with `triggerTurn:true` so the full content reaches the LLM agent without appearing on screen, and emits a `display:true` command invocation summary so the TUI shows only the compact summary. Awaits the non-critical summary delivery and suppresses its failures before dispatching the authoritative hidden prompt turn so a rejecting summary never surfaces as an unhandled rejection that could terminate the process before prompt-end closure runs the worktree merge. Returns the underlying hidden-delivery promise without awaiting the full agent turn so callers can record the `running` workflow transition as soon as prompt handoff is accepted; the returned promise resolves after the hidden prompt message is accepted, which on runtimes whose async replacement-session helpers resolve only after `agent_end` lets prompt-end closure finalize the worktree merge during the awaited delivery. When pi later invalidates that replacement-session context during successful prompt-end restoration, the helper suppresses the documented stale-extension-context rejection because the prompt was already accepted and late rethrow would surface a false orchestration failure. Falls back to `sendUserMessage(...)` only for non-replacement flows or runtimes that do not expose `sendMessage`, always passing `deliverAs: "followUp"` so pi sessions busy during run start queue the dispatched prompt for the next turn instead of failing the delivery. Runtime is O(n) in prompt length. Side effects are limited to hidden prompt delivery plus on-screen summary display.
 * @param[in] pi {ExtensionAPI} Handler-scoped extension API instance retained as the fallback dispatcher.
 * @param[in] content {string} Rendered prompt markdown.
 * @param[in] summary {string} Command invocation summary text displayed on screen.
 * @param[in] context {unknown} Optional replacement-session helper context.
 * @return {Promise<void>} Promise representing eventual prompt-delivery completion.
 * @satisfies REQ-004, REQ-067, REQ-068, REQ-227, REQ-281, REQ-334, REQ-335, REQ-459, DES-016
 */
function deliverPromptCommand(
  pi: ExtensionAPI,
  content: string,
  summary: string,
  context?: unknown,
): Promise<void> {
  const replacementContext = context as {
    sendMessage?: (
      message: { customType: string; content: string; display: boolean },
      options?: { triggerTurn?: boolean; deliverAs?: "steer" | "followUp" | "nextTurn" },
    ) => Promise<void> | void;
    sendUserMessage?: (
      message: string,
      options?: { deliverAs?: "steer" | "followUp" },
    ) => Promise<void> | void;
  } | undefined;
  const summaryMessage = {
    customType: PROMPT_COMMAND_SUMMARY_CUSTOM_TYPE,
    content: summary,
    display: true,
  };
  const hiddenPromptMessage = {
    customType: PROMPT_COMMAND_SUMMARY_CUSTOM_TYPE,
    content,
    display: false,
  };
  if (typeof replacementContext?.sendMessage === "function") {
    // The on-screen summary is non-critical; await it and suppress its delivery failures so a
    // rejecting summary never surfaces as an unhandled rejection that could terminate the
    // process before the authoritative hidden prompt turn drives prompt-end closure.
    const summaryDelivery = Promise.resolve(
      replacementContext.sendMessage(summaryMessage),
    ).catch(() => {
      // Intentionally suppressed: the hidden prompt message below is the authoritative turn trigger.
    });
    return summaryDelivery.then(() =>
      replacementContext!.sendMessage!(hiddenPromptMessage, { triggerTurn: true }),
    ).catch((error) => {
      if (isStaleExtensionContextError(error)) {
        return;
      }
      throw error;
    });
  }
  if (typeof pi.sendMessage === "function") {
    // `pi.sendMessage` is a fire-and-forget dispatcher in the pi runtime; chain both deliveries
    // through one suppressed summary promise so a rejecting summary cannot terminate the process
    // before the hidden prompt turn drives prompt-end closure.
    const fallbackSummary = Promise.resolve(
      pi.sendMessage(summaryMessage),
    ).catch(() => {
      // Intentionally suppressed: the hidden prompt message below is the authoritative turn trigger.
    });
    return fallbackSummary.then(() => {
      pi.sendMessage(hiddenPromptMessage, { triggerTurn: true });
    });
  }
  if (typeof replacementContext?.sendUserMessage === "function") {
    // v1.5.2 sessions count as busy while a run starts, and `sendUserMessage(...)` rejects with
    // "Agent is already processing" when it is streaming without `deliverAs`; `followUp` queues
    // the dispatched prompt for the next turn instead of failing the fallback delivery.
    return Promise.resolve(
      replacementContext.sendUserMessage(content, { deliverAs: "followUp" }),
    ).catch((error) => {
      if (isStaleExtensionContextError(error)) {
        return;
      }
      throw error;
    });
  }
  pi.sendUserMessage(content, { deliverAs: "followUp" });
  return Promise.resolve();
}

/**
 * @brief Detects prompt-delivery failures that can be ignored after prompt ownership has moved past the command handler.
 * @details Matches the documented stale-extension-context runtime error once prompt ownership has already moved beyond command-side preflight. The helper treats the failure as ignorable when the persisted prompt runtime state shows the same execution session as the active prompt run or when the persisted workflow state has already advanced beyond `checking|running`, because rethrowing at that point would incorrectly re-enter command-side abort logic after the prompt was already accepted. Runtime is O(n) in error-message length plus path length. No external state is mutated.
 * @param[in] error {unknown} Candidate prompt-delivery failure.
 * @param[in] workflowState {import("./core/extension-status.js").PiUsereqWorkflowState} Current shared prompt workflow state.
 * @param[in] executionPlan {PromptCommandExecutionPlan | undefined} Prepared execution plan for the current prompt command.
 * @return {boolean} `true` when the failure is a late stale-context delivery rejection that MUST be ignored.
 * @satisfies REQ-208, REQ-280, REQ-281, REQ-282
 */
function shouldIgnoreLatePromptDeliveryFailure(
  error: unknown,
  workflowState: import("./core/extension-status.js").PiUsereqWorkflowState,
  executionPlan?: PromptCommandExecutionPlan,
): boolean {
  const persistedRuntimeState = readPersistedPromptCommandRuntimeState();
  const effectiveWorkflowState = persistedRuntimeState.workflowState || workflowState;
  const activeExecutionSessionFile = persistedRuntimeState.activePromptRequest?.executionSessionFile;
  const promptRunAlreadyActive = executionPlan !== undefined
    && typeof activeExecutionSessionFile === "string"
    && path.resolve(activeExecutionSessionFile) === path.resolve(executionPlan.executionSessionFile);
  return isStaleExtensionContextError(error)
    && (
      promptRunAlreadyActive
      || (effectiveWorkflowState !== "checking" && effectiveWorkflowState !== "running")
    );
}

/**
 * @brief Appends one workflow-state debug entry for a bundled prompt when selected.
 * @details Reuses the shared debug logger so `req-*` command handlers and prompt-end orchestration can record deterministic workflow transitions without duplicating JSON payload shaping. Runtime is O(n) in serialized payload size only when logging is enabled and O(1) otherwise. Side effects include debug-log file writes for matching enabled prompts.
 * @param[in] projectBase {string} Absolute original project base path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] promptName {import("./core/prompt-command-catalog.js").PromptCommandName} Bundled prompt name.
 * @param[in] previousState {string} Prior workflow state.
 * @param[in] nextState {import("./core/debug-runtime.js").DebugWorkflowState} Next workflow state.
 * @return {void} No return value.
 * @satisfies REQ-245, REQ-246, REQ-247
 */
function logPromptWorkflowStateChange(
  projectBase: string,
  config: UseReqConfig,
  promptName: import("./core/prompt-command-catalog.js").PromptCommandName,
  previousState: string,
  nextState: import("./core/debug-runtime.js").DebugWorkflowState,
): void {
  if (!shouldLogDebugPromptWorkflowState(config, nextState, promptName)) {
    return;
  }
  logDebugPromptEvent(
    projectBase,
    config,
    nextState,
    promptName,
    "workflow_state",
    { from_state: previousState, to_state: nextState },
    { success: true, workflow_state: nextState },
  );
}

/**
 * @brief Appends one dedicated prompt workflow debug entry when selected.
 * @details Reuses the shared workflow-event logger so prompt activation, restoration, closure, and session-shutdown paths can emit higher-granularity orchestration diagnostics without duplicating JSON payload shaping. Runtime is O(n) in serialized payload size only when logging is enabled and O(1) otherwise. Side effects include debug-log file writes for matching enabled prompts.
 * @param[in] projectBase {string} Absolute original project base path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] workflowState {DebugWorkflowState} Current workflow state.
 * @param[in] promptName {import("./core/prompt-command-catalog.js").PromptCommandName} Bundled prompt name.
 * @param[in] action {string} Workflow debug action identifier.
 * @param[in] input {unknown} Optional workflow debug input payload.
 * @param[in] result {unknown} Optional workflow debug result payload.
 * @param[in] isError {boolean} Workflow debug error flag.
 * @return {void} No return value.
 * @satisfies REQ-245, REQ-246, REQ-247, REQ-277
 */
function logPromptWorkflowEvent(
  projectBase: string,
  config: UseReqConfig,
  workflowState: DebugWorkflowState,
  promptName: import("./core/prompt-command-catalog.js").PromptCommandName,
  action: string,
  input?: unknown,
  result?: unknown,
  isError = false,
): void {
  logDebugPromptWorkflowEvent(
    projectBase,
    config,
    workflowState,
    promptName,
    action,
    input,
    result,
    isError,
  );
}

/**
 * @brief Transitions one prompt workflow state and logs the transition immediately after the state update.
 * @details Captures the previous workflow state, applies the new state through the shared status helper, and appends the gated `workflow_state` debug entry only after the transition has completed. Runtime is O(1). Side effects include status mutation, status-bar rendering, and optional debug-log writes.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @param[in] ctx {ExtensionContext | ExtensionCommandContext} Active extension context.
 * @param[in] projectBase {string} Absolute original project base path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] promptName {import("./core/prompt-command-catalog.js").PromptCommandName} Bundled prompt name.
 * @param[in] nextState {import("./core/extension-status.js").PiUsereqWorkflowState} Next workflow state.
 * @return {void} No return value.
 */
function transitionPromptWorkflowState(
  statusController: PiUsereqStatusController,
  ctx: ExtensionContext | ExtensionCommandContext,
  projectBase: string,
  config: UseReqConfig,
  promptName: import("./core/prompt-command-catalog.js").PromptCommandName,
  nextState: import("./core/extension-status.js").PiUsereqWorkflowState,
): void {
  const previousState = statusController.state.workflowState;
  setPiUsereqWorkflowState(statusController, nextState, ctx);
  if (previousState !== nextState) {
    logPromptWorkflowStateChange(projectBase, config, promptName, previousState, nextState);
  }
}

/**
 * @brief Resolves the runtime slash-command description for one bundled prompt.
 * @details Reads the bundled prompt markdown, extracts the first `# ` heading payload, and falls back to the historical generated label when the prompt omits a level-one heading. Runtime is O(n) in prompt length. Side effects are limited to filesystem reads.
 * @param[in] promptName {import("./core/prompt-command-catalog.js").PromptCommandName} Bundled prompt name.
 * @return {string} Runtime command description.
 */
function resolvePromptCommandDescription(
  promptName: import("./core/prompt-command-catalog.js").PromptCommandName,
): string {
  return readBundledPromptDescription(promptName) || `Run pi-usereq prompt ${promptName}`;
}

/**
 * @brief Resolves the original project base used for debug-log file writes.
 * @details Prefers the active or pending prompt execution plan so tool-result logging during worktree-backed prompt runs persists into the original repository path instead of transient worktree directories. Runtime is O(1). No external state is mutated.
 * @param[in] cwd {string} Current extension working directory.
 * @param[in] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {string} Absolute original project base path for debug logging.
 */
function resolveDebugProjectBase(cwd: string, statusController: PiUsereqStatusController): string {
  return statusController.state.activePromptRequest?.basePath
    ?? statusController.state.pendingPromptRequest?.basePath
    ?? getProjectBase(resolveLiveBootstrapCwd(cwd));
}

/**
 * @brief Detects whether one notification message already opens with a severity marker.
 * @details Skips every leading ANSI SGR escape sequence (`ESC[...m`) so messages styled by `openAnsiStyle(...)` keep matching, then tests the remaining text against the `ERROR: ` and `Error: ` severity-marker prefixes that would duplicate the pi CLI `Error: ` error-notification prefix. Runtime is O(n) in the message prefix length. No external state is mutated.
 * @param[in] message {string} Notification message to inspect.
 * @return {boolean} `true` when the message begins with an `ERROR: ` or `Error: ` marker after leading ANSI escape sequences; `false` otherwise.
 * @satisfies REQ-797
 */
function hasLeadingSeverityMarker(message: string): boolean {
  return /^(?:ERROR|Error): /.test(message.replace(/^(?:\u001b\[[0-9;:?]*m)+/, ""));
}

/**
 * @brief Delivers one best-effort UI notification, deferring the payload when the context is stale.
 * @details Attempts to use the supplied extension context for UI notification delivery; when no context is available or pi raises the documented stale-extension-context error because the context was invalidated by session replacement or reload, the exact message plus severity is enqueued into the process-scoped deferred-notification replay store so one later eligible `session_start` can redeliver it on the restored context instead of losing the evidence. The payload is enqueued only on failed delivery, so already-delivered notifications are never replayed. `error`-severity messages that already open with an `ERROR: ` or `Error: ` severity marker after leading ANSI escape sequences resolve to `info` severity before delivery and enqueue so the pi CLI renders the message verbatim without the duplicated host `Error: ` prefix while the message's embedded ANSI styling preserves the visual severity (REQ-797). Runtime is O(1) plus O(n) in the message prefix length. Side effects are limited to user notification delivery when the context is still active and process-scoped queue mutation when delivery fails.
 * @param[in] ctx {ExtensionContext | ExtensionCommandContext | undefined} Candidate UI context.
 * @param[in] message {string} Notification message.
 * @param[in] level {"info" | "warning" | "error"} Notification severity.
 * @return {boolean} `true` when the notification was delivered and `false` when delivery failed and the payload was deferred for replay.
 * @satisfies REQ-280, REQ-439, REQ-442, REQ-797
 */
function notifyContextSafely(
  ctx: (ExtensionContext | ExtensionCommandContext) | undefined,
  message: string,
  level: "info" | "warning" | "error",
): boolean {
  const resolvedLevel = level === "error" && hasLeadingSeverityMarker(message) ? "info" : level;
  if (ctx === undefined) {
    enqueueDeferredNotification(message, resolvedLevel);
    return false;
  }
  try {
    ctx.ui.notify(message, resolvedLevel);
    return true;
  } catch (error) {
    if (isStaleExtensionContextError(error)) {
      enqueueDeferredNotification(message, level);
      return false;
    }
    throw error;
  }
}

/**
 * @brief Emits one merged blocked-gate notification composing the ANSI report printout and the intense-red terminal diagnostic.
 * @details Composes the report printout through `buildAgentFinalOutputAnsiPrintout(...)` — the rounded-box ANSI report from `renderAgentFinalOutputAnsiReport(...)` plus the dynamically sized rounded Next-Workflow table from `formatNextWorkflowCommandTable(...)` — and joins it with one blank line and the diagnostic prefixed by the intense-red ANSI escape without a trailing reset so contracts pinning the exact diagnostic tail (REQ-667) stay byte-identical. The merged payload is delivered as exactly one `info`-severity notification through `notifyContextSafely(...)` so the pi CLI prints the boxed report without the host `Error: ` prefix and the pi TUI back-to-back info-notification collapse can never drop the report printout behind the diagnostic; the diagnostic positions after the report printout content per REQ-719. When the printout is empty only the diagnostic is delivered, and the emission is skipped entirely when both payloads are empty so contract-violating terminal outputs print no stale sections. Stale replacement-session contexts defer the payload into the process-scoped replay store. Runtime is O(n) in report and diagnostic length. Side effect is user notification delivery when the supplied context is still active.
 * @param[in] ctx {(ExtensionContext | ExtensionCommandContext) | undefined} Candidate UI context for notification delivery.
 * @param[in] report {AgentFinalOutputReport | undefined} Parsed final-output report to print; `undefined` contributes no sections.
 * @param[in] diagnosticMessage {string} Terminal diagnostic text rendered verbatim after the intense-red color escape.
 * @return {void} No return value.
 * @satisfies REQ-587, REQ-588, REQ-680, REQ-712, REQ-713, REQ-718, REQ-719, REQ-796, REQ-439, REQ-442
 */
function notifyAgentFinalOutputBlockedGate(
  ctx: (ExtensionContext | ExtensionCommandContext) | undefined,
  report: AgentFinalOutputReport | undefined,
  diagnosticMessage: string,
): void {
  const printout = buildAgentFinalOutputAnsiPrintout(report, getNextWorkflowCommands());
  const diagnostic = `${openAnsiStyle(ANSI_INTENSE_RED)}${diagnosticMessage}`;
  if (printout === "") {
    notifyContextSafely(ctx, diagnostic, "info");
    return;
  }
  notifyContextSafely(ctx, `${printout}\n\n${diagnostic}`, "info");
}

/**
 * @brief Notifies one terminal orchestration error or warning diagnostic in intense red.
 * @details Prefixes the diagnostic with the intense-red ANSI escape without a trailing reset so contracts pinning the exact diagnostic tail (REQ-667) stay byte-identical, and delivers through `notifyContextSafely(...)` so stale replacement-session contexts defer the payload into the process-scoped replay store. Runtime is O(n) in message length. Side effect is user notification delivery when the supplied context is still active.
 * @param[in] ctx {(ExtensionContext | ExtensionCommandContext) | undefined} Candidate UI context for notification delivery.
 * @param[in] message {string} Terminal diagnostic text rendered verbatim after the color escape.
 * @param[in] level {"info" | "warning" | "error"} Notification severity.
 * @return {void} No return value.
 * @satisfies REQ-718, REQ-719, REQ-439, REQ-442
 */
function notifyTerminalOrchestrationDiagnostic(
  ctx: (ExtensionContext | ExtensionCommandContext) | undefined,
  message: string,
  level: "info" | "warning" | "error",
): void {
  notifyContextSafely(ctx, `${openAnsiStyle(ANSI_INTENSE_RED)}${message}`, level);
}

/**
 * @brief Emits the single merged final context-retention notification for a completed `/req-*` orchestration and captures it for identical reprinting.
 * @details Builds exactly one info-level message through `buildContextRetentionNotificationMessage(...)` — the ANSI-colored report printout with rounded section-title boxes, the ANSI-styled full-text Next-Workflow command table, the intense-white `Context retained.` retention sentence carrying the intense-yellow percentage segment when a normalized snapshot exists, and the `/req-continue` command table carrying only the condensed citations, rendered from the process-scoped capture of the last completed agentic flow — captures the exact composed message text into the process-scoped result-retention store when the emission terminates an agentic flow so `/req-print-result` can redeliver the byte-identical notification after the pi TUI clears it, and delivers it through one `notifyContextSafely(...)` call so the pi TUI back-to-back info-notification collapse can never overwrite the ANSI report printout with a subsequent status line; the report appears exactly once because no plain-markdown duplicate is emitted. Auxiliary non-agentic emissions from `/req-wtd` and `/req-references` pass the capture gate as `false` so the retained message keeps reflecting the last agentic-flow termination instead of a recomposition with a newer context-usage snapshot. Performs no session message send and no session switch. Runtime is O(n) in captured report and entry length. Side effects are the optional process-scoped retention capture and one user notification delivery when the supplied context is still active.
 * @param[in] statusController {PiUsereqStatusController} Mutable status controller supplying the latest normalized context-usage snapshot.
 * @param[in] ctx {(ExtensionContext | ExtensionCommandContext) | undefined} Candidate UI context for notification delivery.
 * @param[in] captureMessage {boolean} `true` when the emission terminates an agentic flow and must refresh the retained message; `false` for auxiliary non-agentic emissions that must preserve the retained message.
 * @return {void} No return value.
 * @satisfies REQ-360, REQ-361, REQ-362, REQ-363, REQ-364, REQ-365, REQ-439, REQ-441, REQ-657, REQ-658, REQ-681, REQ-682, REQ-683, REQ-684, REQ-712, REQ-713, REQ-714, REQ-715, REQ-716, REQ-717, REQ-720, REQ-721, REQ-722, REQ-723, REQ-724, REQ-725, REQ-729, REQ-730, REQ-731, REQ-732, REQ-733, REQ-734, REQ-771, REQ-772
 */
function notifyContextRetentionReminder(
  statusController: PiUsereqStatusController,
  ctx: (ExtensionContext | ExtensionCommandContext) | undefined,
  captureMessage: boolean = true,
): void {
  const retentionMessage = buildContextRetentionNotificationMessage(
    statusController.state.contextUsage?.percent,
    getCapturedAgentFinalOutputReport(),
    getNextWorkflowCommands(),
  );
  // REQ-771: capture the exact composed message at the agentic-flow terminal emission
  // before delivery so `/req-print-result` reprints the notification byte-identically
  // after the pi TUI clears it; auxiliary emissions preserve the retained message.
  if (captureMessage) {
    captureRetainedResultMessage(retentionMessage);
  }
  notifyContextSafely(ctx, retentionMessage, "info");
}

/**
 * @brief Rejects one non-startable req-command invocation and records the workflow error state.
 * @details Builds a deterministic busy-state diagnostic from the current workflow state, transitions the shared workflow state to `error`, preserves any pending or active prompt execution metadata for later closure handling, emits an error notification, and throws `ReqError`. REQ-224 auto-recovery runs before this gate, so only in-flight `checking`, `running`, and `merging` states reach the rejection here. Bundled prompt commands reuse `transitionPromptWorkflowState(...)` when cached configuration is available so prompt debug logging captures the actual state transition; specialized non-prompt commands fall back to direct status mutation. Runtime is O(1). Side effects include workflow-state mutation, status-bar rendering, optional debug-log writes, and user notification delivery.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @param[in] ctx {ExtensionContext | ExtensionCommandContext} Active extension context.
 * @param[in] promptName {import("./core/prompt-command-catalog.js").PromptCommandName | undefined} Optional bundled prompt name used for prompt debug logging.
 * @return {never} This helper always throws a deterministic `ReqError`.
 * @throws {ReqError} Always throws because non-startable req commands are rejected.
 * @satisfies REQ-224, REQ-635, REQ-823
 */
function rejectNonIdleReqCommand(
  statusController: PiUsereqStatusController,
  ctx: ExtensionContext | ExtensionCommandContext,
  promptName?: import("./core/prompt-command-catalog.js").PromptCommandName,
): never {
  const message = `ERROR: Prompt workflow state is ${statusController.state.workflowState}, expected idle or done.`;
  if (promptName !== undefined && statusController.config !== undefined) {
    transitionPromptWorkflowState(
      statusController,
      ctx,
      resolveDebugProjectBase(ctx.cwd, statusController),
      statusController.config,
      promptName,
      "error",
    );
  } else {
    setPiUsereqWorkflowState(statusController, "error", ctx);
  }
  notifyContextSafely(ctx, message, "error");
  throw new ReqError(message, 1);
}

/**
 * @brief Auto-recovers terminal non-startable workflow state before a req command bootstrap.
 * @details Clears the persisted prompt-orchestration state, drops the in-memory pending and active prompt requests plus the deferred finalization outcome, clears the execution-session-keyed finalization snapshot, disarms the settlement watchdog, transitions the shared workflow state to `idle`, and emits one info notification stating the recovered state so every gated `req-*` slash command continues from the bootstrap `idle` state when the previous orchestration terminated in `error` or `warning` (REQ-224), exactly matching the removed `/req-reset` recovery semantics. In-flight `checking|running|merging` states are never recovered so concurrent orchestrations keep rejecting through REQ-823. The snapshot plus watchdog disposal guarantees a successor orchestration reusing the same execution session can never adopt the stale terminal outcome through the watchdog or the settlement rebind recovery. The captured Next-Workflow array and the retained final-output notification message stay untouched so queued commands remain consumable (REQ-670, REQ-775). Runtime is O(1). Side effects include workflow-state mutation, timer disposal, status-bar rendering, process-scoped prompt-state clearing, and user notification delivery.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @param[in] ctx {ExtensionContext | ExtensionCommandContext} Active extension context.
 * @return {boolean} `true` when a terminal state was auto-recovered to `idle`; `false` when no recovery was needed.
 * @satisfies REQ-224, REQ-633, REQ-636, REQ-656, REQ-670, REQ-775, REQ-824
 */
function autoRecoverTerminalReqCommandState(
  statusController: PiUsereqStatusController,
  ctx: ExtensionContext | ExtensionCommandContext,
): boolean {
  const workflowState = statusController.state.workflowState;
  if (workflowState !== "error" && workflowState !== "warning") {
    return false;
  }
  statusController.state.pendingPromptRequest = undefined;
  statusController.state.activePromptRequest = undefined;
  statusController.state.pendingFinalizationOutcome = undefined;
  clearPersistedPromptCommandRuntimeState();
  clearPersistedPromptCommandFinalizationSnapshot();
  clearPromptSettlementWatchdog(statusController);
  setPiUsereqWorkflowState(statusController, "idle", ctx);
  notifyContextSafely(
    ctx,
    `Auto-reset: recovered the ${workflowState} workflow state to idle before command execution.`,
    "info",
  );
  return true;
}

/**
 * @brief Returns the configurable active-tool inventory visible to the extension.
 * @details Filters runtime tools against the canonical configurable-tool set, keeps only builtin-backed embedded tools, and orders the result by the documented custom/files/embedded/default-disabled grouping. Runtime is O(t log t). No external state is mutated.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @return {ToolInfo[]} Sorted configurable tool descriptors.
 * @satisfies REQ-007, REQ-063, REQ-231, REQ-232
 */
function getPiUsereqStartupTools(pi: ExtensionAPI): ToolInfo[] {
  return pi.getAllTools()
    .filter((tool) => PI_USEREQ_STARTUP_TOOL_SET.has(tool.name))
    .filter((tool) => !isPiUsereqEmbeddedToolName(tool.name) || tool.sourceInfo?.source === "builtin")
    .sort((left, right) => comparePiUsereqStartupToolNames(
      left.name as PiUsereqStartupToolName,
      right.name as PiUsereqStartupToolName,
    ));
}

/**
 * @brief Normalizes and returns the configured enabled active tools.
 * @details Reuses repository normalization rules, updates the config object in place, and returns the normalized array. Runtime is O(n) in configured tool count. Side effect: mutates `config["enabled-tools"]`.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @return {string[]} Normalized enabled tool names.
 */
function getConfiguredEnabledPiUsereqTools(config: UseReqConfig): string[] {
  const enabledTools = normalizeEnabledPiUsereqTools(config["enabled-tools"]);
  config["enabled-tools"] = [...enabledTools];
  return enabledTools;
}

/**
 * @brief Applies the configured active-tool enablement to the current session.
 * @details Preserves non-configurable active tools, removes every configurable tool from the active set, then re-adds only configured tools that exist in the current runtime inventory. Runtime is O(t). Side effects include `pi.setActiveTools(...)`.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {void} No return value.
 * @satisfies REQ-009, REQ-064
 */
function applyConfiguredPiUsereqTools(pi: ExtensionAPI, config: UseReqConfig): void {
  const enabledTools = new Set(getConfiguredEnabledPiUsereqTools(config));
  const allTools = pi.getAllTools();
  const configurableTools = getPiUsereqStartupTools(pi);
  const allToolNames = new Set(allTools.map((tool) => tool.name));
  const nextActive = new Set(pi.getActiveTools().filter((toolName) => allToolNames.has(toolName)));

  for (const tool of configurableTools) {
    nextActive.delete(tool.name);
  }
  for (const tool of configurableTools) {
    if (enabledTools.has(tool.name)) {
      nextActive.add(tool.name);
    }
  }

  pi.setActiveTools(allTools.map((tool) => tool.name).filter((toolName) => nextActive.has(toolName)));
}

/**
 * @brief Stores the grace delay consumed by the settle-deferred prompt settlement watchdog.
 * @details Holds the milliseconds the extension waits after one settle-deferred final `agent_end` before a lost `agent_settled` settlement is treated as terminal and the defensive `error` park runs. The default equals 15 minutes, exceeding every legitimate `agent_end` to `agent_settled` window (host auto-retries, overflow compact-and-retry, and queued follow-up work) while bounding an orchestration stuck in `running` forever. Mutable module state is intentionally private; tests adjust it through `setPromptSettlementWatchdogDelayForTests(...)` per the explicit-getter convention for externally observable mutable bindings.
 */
let promptSettlementWatchdogDelayMs = 900_000;

/**
 * @brief Overrides the settlement watchdog grace delay for deterministic tests.
 * @details Replaces the module-private watchdog delay so unit tests can shorten the `agent_end` to defensive-park window to milliseconds. Passing `0` restores the documented 900000 ms production default. Runtime is O(1). Side effect: mutates module-private watchdog delay state.
 * @param[in] delayMs {number} Replacement watchdog delay in milliseconds; zero restores the documented production default.
 * @return {void} No return value.
 */
export function setPromptSettlementWatchdogDelayForTests(delayMs: number): void {
  promptSettlementWatchdogDelayMs = delayMs > 0 ? delayMs : 900_000;
}

/**
 * @brief Probes whether the running pi host emits the `agent_settled` event and caches the result on the status controller state.
 * @details The 0.80.4+ `ExtensionAPI.on(...)` contract returns an unsubscribe function, and `agent_settled` is introduced in that same release; therefore a registration that returns a callable proves the host supports the event, while a `void` registration means a legacy host that never emits it. The probe registers a no-op handler once per status controller, unsubscribes it when the new contract returns a function, and caches the boolean so all later lookups are O(1). No external state is retained beyond the controller-scoped cached boolean.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller that caches the probed capability.
 * @param[in] pi {ExtensionAPI} Active extension API instance used to probe event registration.
 * @return {boolean} `true` when the host emits `agent_settled`, `false` on legacy hosts.
 * @satisfies REQ-354, REQ-355
 */
function isPiAgentSettledEventSupported(
  statusController: PiUsereqStatusController,
  pi: ExtensionAPI,
): boolean {
  if (statusController.state.agentSettledEventSupported !== undefined) {
    return statusController.state.agentSettledEventSupported;
  }
  const probeHost = pi as ExtensionAPI & {
    on(event: string, handler: (event: unknown, ctx: unknown) => unknown): unknown;
  };
  const registration = probeHost.on("agent_settled", () => undefined);
  const supported = typeof registration === "function";
  if (supported) {
    (registration as () => void)();
  }
  statusController.state.agentSettledEventSupported = supported;
  return supported;
}

/**
 * @brief Clears one armed settlement watchdog timer.
 * @details Stops the pending defensive-park timer and resets the controller handle so a consumed settlement can never fire the watchdog later. Runtime is O(1). Side effect: mutates `controller.settlementWatchdogHandle`.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller owning the watchdog handle.
 * @return {void} No return value.
 */
function clearPromptSettlementWatchdog(statusController: PiUsereqStatusController): void {
  if (statusController.settlementWatchdogHandle !== undefined) {
    clearTimeout(statusController.settlementWatchdogHandle);
    statusController.settlementWatchdogHandle = undefined;
  }
}

/**
 * @brief Adopts the persisted deferred-finalization snapshot into one controller that lost the in-memory pending facts.
 * @details Mirrors the `agent_settled` rebind recovery so the settlement watchdog can consume the same execution-session-keyed terminal facts recorded at the final `agent_end`: fills the in-memory `pendingFinalization*` fields only when the restored active prompt request is worktree-backed, the pending outcome is still unset, and the process-scoped snapshot matches the request's execution-session file. Runtime is O(1). Side effects include in-memory state mutation and process-scoped snapshot reads.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller whose pending finalization facts are healed.
 * @param[in] promptRequest {PiUsereqPromptRequest} Active worktree-backed prompt execution plan owning the recorded snapshot.
 * @return {void} No return value.
 */
function adoptPersistedPromptFinalizationSnapshot(
  statusController: PiUsereqStatusController,
  promptRequest: PiUsereqPromptRequest,
): void {
  if (
    promptRequest.worktreeDir === undefined
    || statusController.state.pendingFinalizationOutcome !== undefined
  ) {
    return;
  }
  const recoveredFinalization = readPersistedPromptCommandFinalizationSnapshot(
    promptRequest.executionSessionFile,
  );
  if (recoveredFinalization !== undefined) {
    statusController.state.pendingFinalizationOutcome = recoveredFinalization.outcome;
    statusController.state.pendingFinalizationStatusMarker = recoveredFinalization.statusMarker;
    statusController.state.pendingFinalizationBlockedMessage = recoveredFinalization.blockedMessage;
    statusController.state.pendingFinalizationReport = recoveredFinalization.report;
  }
}

/**
 * @brief Arms the one-shot settlement watchdog for one settle-deferred prompt orchestration.
 * @details Replaces any previous watchdog handle and schedules `runPromptSettlementWatchdog(...)` after the configured grace delay, unreferenceing the timer so a leaked watchdog never holds the pi host process alive. Every later `agent_end` of the same orchestration re-arms the deadline, so legitimate multi-run windows (host auto-retries and overflow compact-and-retry) refresh the grace period instead of tripping it. Runtime is O(1). Side effects include timer creation and controller state mutation.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller receiving the watchdog handle.
 * @return {void} No return value.
 */
function armPromptSettlementWatchdog(statusController: PiUsereqStatusController): void {
  clearPromptSettlementWatchdog(statusController);
  const watchdogHandle = setTimeout(() => {
    void runPromptSettlementWatchdog(statusController);
  }, promptSettlementWatchdogDelayMs);
  (watchdogHandle as { unref?: () => void }).unref?.();
  statusController.settlementWatchdogHandle = watchdogHandle;
}

/**
 * @brief Defensively parks one settle-deferred orchestration in `error` when the host never emits `agent_settled`.
 * @details Runs once after the watchdog grace delay: clears the one-shot handle, recovers the deferred terminal facts from memory or the execution-session-keyed persisted snapshot, and returns silently when no worktree-backed pending finalization exists (the settlement already consumed it or the orchestration was replaced). Otherwise it records one `workflow_closure` debug event naming the lost settlement while the workflow state still matches the debug filter, parks the workflow in `error` through the debug-aware transition, clears prompt-run ownership plus every pending finalization field and the persisted snapshot, publishes the recovered report plus Next-Workflow entries of the completed run into the process-scoped capture stores exactly like the settle-time closure so the blocked-gate notification, `/req-continue`, and `/req-print-result` observe the executed flow outcome, and then delivers the blocked-gate notification best-effort so a throwing or stale UI surface can never abort or revert the terminal park; the worktree plus execution session stay retained for `/req-wtd` recovery per REQ-209. Runtime is O(n) in report and diagnostic length. Side effects include workflow-state mutation, timer disposal, process-scoped capture and persistence mutation, and one best-effort UI notification.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller holding the deferred finalization facts.
 * @return {Promise<void>} Promise resolved after the defensive park completes.
 * @satisfies REQ-209, REQ-463, REQ-464, REQ-587, REQ-653, REQ-654, REQ-656, REQ-681, REQ-712, REQ-796, REQ-803, REQ-804
 */
async function runPromptSettlementWatchdog(statusController: PiUsereqStatusController): Promise<void> {
  clearPromptSettlementWatchdog(statusController);
  const watchdogRequest = statusController.state.activePromptRequest;
  if (watchdogRequest === undefined || watchdogRequest.worktreeDir === undefined) {
    return;
  }
  adoptPersistedPromptFinalizationSnapshot(statusController, watchdogRequest);
  const watchdogOutcome = statusController.state.pendingFinalizationOutcome;
  const watchdogStatusMarker = statusController.state.pendingFinalizationStatusMarker;
  if (watchdogOutcome === undefined) {
    return;
  }
  const watchdogReport = statusController.state.pendingFinalizationReport;
  const settlementLossDiagnostic = `ERROR: Prompt closure retained worktree ${watchdogRequest.worktreeDir} after the pi host emitted no agent_settled settlement within ${Math.round(promptSettlementWatchdogDelayMs / 60_000)} minutes.`;
  const watchdogBlockedMessage = statusController.state.pendingFinalizationBlockedMessage !== undefined
    ? `${statusController.state.pendingFinalizationBlockedMessage}\n${settlementLossDiagnostic}`
    : settlementLossDiagnostic;
  const watchdogDebugConfig = statusController.config;
  if (watchdogDebugConfig) {
    logPromptWorkflowEvent(
      watchdogRequest.basePath,
      watchdogDebugConfig,
      statusController.state.workflowState,
      watchdogRequest.promptName,
      "workflow_closure",
      {
        hook: "settlement_watchdog",
        outcome: watchdogOutcome,
        status_marker: watchdogStatusMarker,
      },
      {
        settlement_watchdog: true,
        worktree_dir: watchdogRequest.worktreeDir,
      },
    );
  }
  const watchdogContext = statusController.latestContext;
  if (watchdogDebugConfig && watchdogContext !== undefined) {
    transitionPromptWorkflowState(
      statusController,
      watchdogContext,
      watchdogRequest.basePath,
      watchdogDebugConfig,
      watchdogRequest.promptName,
      "error",
    );
  } else {
    setPiUsereqWorkflowState(statusController, "error", watchdogContext ?? undefined);
  }
  statusController.state.activeRunBelongsToPrompt = false;
  statusController.state.pendingFinalizationOutcome = undefined;
  statusController.state.pendingFinalizationStatusMarker = undefined;
  statusController.state.pendingFinalizationBlockedMessage = undefined;
  statusController.state.pendingFinalizationReport = undefined;
  clearPersistedPromptCommandFinalizationSnapshot();
  // REQ-653/REQ-654/REQ-656/REQ-681: the lost settlement is the terminal transition of the
  // completed run, so publish its parsed report plus Next-Workflow entries into the
  // process-scoped stores exactly like the settle-time closure before the blocked-gate
  // notification renders them; otherwise the Next-Workflow table, `/req-continue`, and
  // `/req-print-result` would observe an empty array or the antecedent flow state.
  if (watchdogOutcome === "completed" && watchdogReport !== undefined) {
    const watchdogParse = { ok: true as const, report: watchdogReport };
    captureAgentFinalOutputReport(watchdogParse);
    captureNextWorkflowCommands(watchdogParse);
  }
  try {
    notifyAgentFinalOutputBlockedGate(watchdogContext, watchdogReport, watchdogBlockedMessage);
  } catch {
    // Delivery was attempted; a broken or stale UI surface must never abort the terminal park.
  }
}

/**
 * @brief Finalizes a matched successful worktree-backed prompt at the current lifecycle point.
 * @details Executes the deferred stash-assisted merge, transcript preservation, base-path restore, and worktree plus branch deletion through `finalizePromptCommandExecution(...)`, surfaces `error` or warning-only notifications in intense red, emits the final context-retention notification with the `/req-continue` command table before every terminal error output (REQ-712, REQ-719) — including fast-forward merge failures per REQ-666 and closure cleanup failures — emits the warning-only closure notification after the retention reminder so terminal error and warning diagnostics print last, clears the pending finalization outcome plus prompt state, and transitions workflow state to `done` or `error`; the caller owns the preceding `merging` transition. Reused by the `agent_settled` handler on 0.80.4+ hosts (after the settle-time `merging` transition) and directly by the `agent_end` fallback on legacy hosts that never emit `agent_settled`. Runtime is dominated by git finalization. Side effects include branch merges, worktree deletion, notifications, and workflow-state transitions.
 * @param[in] pi {ExtensionAPI} Active extension API instance supplying the model re-apply appliers.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller whose pending and active prompt state is cleared.
 * @param[in] promptRequest {PiUsereqPromptRequest} Matched successful worktree-backed prompt execution plan.
 * @param[in] ctx {ExtensionContext} Active extension context used for finalization and notifications.
 * @return {Promise<void>} Promise resolved when finalization and state transitions complete.
 * @satisfies REQ-208, REQ-228, REQ-229, REQ-230, REQ-282, REQ-291, REQ-292, REQ-354, REQ-355, REQ-368, REQ-370, REQ-371, REQ-372, REQ-665, REQ-666, REQ-667, REQ-668, REQ-718, REQ-719
 */
async function finalizeMatchedPromptSuccess(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
  promptRequest: PiUsereqPromptRequest,
  ctx: ExtensionContext,
): Promise<void> {
  const debugConfig = statusController.config;
  let promptContext = ctx;
  let finalization:
    | {
      mergeAttempted: boolean;
      mergeSucceeded: boolean;
      cleanupSucceeded: boolean;
      errorMessage?: string;
      warningMessage?: string;
      activeContext?: unknown;
    }
    | undefined;
  try {
    finalization = await finalizePromptCommandExecution(
      promptRequest,
      promptContext,
      debugConfig
        ? { config: debugConfig, workflowState: statusController.state.workflowState }
        : undefined,
    );
    promptContext = (finalization.activeContext ?? promptContext) as typeof ctx;
    if (finalization.cleanupSucceeded && !finalization.errorMessage) {
      await reapplyCapturedPromptModelSelection(
        promptRequest.originalModel,
        promptRequest.originalThinkingLevel,
        pi,
        promptContext,
      );
    }
  } catch (error) {
    promptContext = (getPromptCommandErrorContext(error) ?? promptContext) as typeof ctx;
    let errorMessage = error instanceof Error ? error.message : String(error);
    let cleanupSucceeded = false;
    try {
      promptContext = (await restorePromptCommandExecution(
        promptRequest,
        promptContext,
        debugConfig
          ? { config: debugConfig, workflowState: statusController.state.workflowState }
          : undefined,
      ) ?? promptContext) as typeof ctx;
      cleanupSucceeded = true;
      await reapplyCapturedPromptModelSelection(
        promptRequest.originalModel,
        promptRequest.originalThinkingLevel,
        pi,
        promptContext,
      );
    } catch (restoreError) {
      promptContext = (getPromptCommandErrorContext(restoreError) ?? promptContext) as typeof ctx;
      errorMessage = restoreError instanceof Error ? restoreError.message : String(restoreError);
    }
    finalization = {
      mergeAttempted: false,
      mergeSucceeded: false,
      cleanupSucceeded,
      errorMessage,
    };
  }
  if (
    finalization.errorMessage
    && (!finalization.cleanupSucceeded || !finalization.mergeSucceeded)
  ) {
    const mergeFailed = finalization.mergeAttempted && !finalization.mergeSucceeded;
    // REQ-712/REQ-719: every terminal error termination carrying a parsed final-output
    // report prints the context-retention notification (report sections, Next-Workflow
    // command table, `/req-continue` command table, context percentage) before the
    // intense-red diagnostic, so a closure failure never drops the report printout.
    notifyContextRetentionReminder(statusController, promptContext);
    notifyTerminalOrchestrationDiagnostic(
      promptContext,
      mergeFailed
        ? `${finalization.errorMessage}\n${PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE}`
        : finalization.errorMessage,
      "error",
    );
  }
  statusController.state.pendingFinalizationOutcome = undefined;
  statusController.state.pendingFinalizationStatusMarker = undefined;
  statusController.state.pendingFinalizationBlockedMessage = undefined;
  statusController.state.pendingFinalizationReport = undefined;
  statusController.state.pendingPromptRequest = undefined;
  statusController.state.activePromptRequest = undefined;
  clearPersistedPromptCommandFinalizationSnapshot();
  clearPromptSettlementWatchdog(statusController);
  const terminalWorkflowState = finalization.errorMessage
    && (!finalization.cleanupSucceeded || !finalization.mergeSucceeded)
    ? "error" as const
    : "done" as const;
  if (debugConfig) {
    transitionPromptWorkflowState(
      statusController,
      promptContext,
      promptRequest.basePath,
      debugConfig,
      promptRequest.promptName,
      terminalWorkflowState,
    );
  } else {
    setPiUsereqWorkflowState(statusController, terminalWorkflowState, promptContext);
  }
  if (!finalization.errorMessage) {
    notifyContextRetentionReminder(statusController, promptContext);
  }
  if (
    finalization.warningMessage
    && finalization.cleanupSucceeded
    && finalization.mergeSucceeded
    && !finalization.errorMessage
  ) {
    notifyTerminalOrchestrationDiagnostic(promptContext, finalization.warningMessage, "info");
  }
}

/**
 * @brief Concatenates the text content blocks of one assistant message.
 * @details Iterates the loosely-typed message content array, appends every `type === "text"` block carrying one string `text` field, and returns `undefined` when the message exposes no text block so callers can distinguish one text-less assistant message from one text-bearing message whose blocks concatenate to the empty string. Runtime is O(n) in block count. No external state is mutated.
 * @param[in] message {unknown} Candidate assistant message with a loosely-typed `content` array.
 * @return {string | undefined} Concatenated text blocks, or `undefined` when no text block exists.
 */
function concatenateAssistantTextBlocks(message: unknown): string | undefined {
  if (typeof message !== "object" || message === null) {
    return undefined;
  }
  const content = Array.isArray((message as { content?: unknown }).content)
    ? (message as { content: unknown[] }).content
    : [];
  let output = "";
  let sawTextBlock = false;
  for (const block of content) {
    if (
      typeof block === "object"
      && block !== null
      && (block as { type?: unknown }).type === "text"
      && typeof (block as { text?: unknown }).text === "string"
    ) {
      sawTextBlock = true;
      output += (block as { text: string }).text;
    }
  }
  return sawTextBlock ? output : undefined;
}

/**
 * @brief Extracts the final agent output text for prompt-end `%%OUTPUT%%` substitution.
 * @details Scans the `agent_end` payload messages backwards for the last assistant message and returns the concatenation of its `type === "text"` content blocks through the shared concatenation helper, returning the empty string for non-agent payloads, missing or non-array `messages`, and last assistant messages without text blocks so non-agentic command notifications never substitute stale output. The helper returns `undefined` for one text-less last assistant message and this function degrades it to the empty string, preserving the strict last-assistant-message contract. Runtime is O(m + n) in message and text-block count. No external state is mutated.
 * @param[in] event {unknown} Raw `agent_end` lifecycle event payload.
 * @return {string} Concatenated final assistant text blocks, or the empty string when unavailable.
 * @satisfies REQ-443, REQ-444
 */
function buildAgentEndOutputText(event: unknown): string {
  const messages = (event as { messages?: unknown } | undefined)?.messages;
  if (!Array.isArray(messages)) {
    return "";
  }
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index] as { role?: unknown } | undefined;
    if (
      typeof message !== "object"
      || message === null
      || (message as { role?: unknown }).role !== "assistant"
    ) {
      continue;
    }
    return concatenateAssistantTextBlocks(message) ?? "";
  }
  return "";
}

/**
 * @brief Extracts the final-output inspection text of the terminal `agent_end` payload.
 * @details Scans the `agent_end` payload messages backwards for the latest assistant message that exposes at least one `type === "text"` content block and returns the concatenation of its text blocks, so one final-output JSON delivered in an earlier assistant message of the same run is still parsed, captured, and reported when the terminal assistant message carries only non-text blocks such as `thinking`. Degrades to the empty string for non-agent payloads, missing or non-array `messages`, and runs whose assistant messages expose no text block at all, so the merge gate keeps treating those terminals as text-less. Unlike `buildAgentEndOutputText(...)`, this helper skips text-less trailing assistant messages and never changes the `%%OUTPUT%%` last-assistant-message contract. Runtime is O(m + n) in message and text-block count. No external state is mutated.
 * @param[in] event {unknown} Raw `agent_end` lifecycle event payload.
 * @return {string} Concatenated text blocks of the latest text-bearing assistant message, or the empty string when none exists.
 * @satisfies REQ-653, REQ-654
 */
function buildAgentFinalOutputInspectionText(event: unknown): string {
  const messages = (event as { messages?: unknown } | undefined)?.messages;
  if (!Array.isArray(messages)) {
    return "";
  }
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index] as { role?: unknown } | undefined;
    if (
      typeof message !== "object"
      || message === null
      || (message as { role?: unknown }).role !== "assistant"
    ) {
      continue;
    }
    const inspectionText = concatenateAssistantTextBlocks(message);
    if (inspectionText !== undefined) {
      return inspectionText;
    }
  }
  return "";
}

/**
 * @brief Handles one intercepted pi lifecycle hook for pi-usereq status updates.
 * @note Worktree-backed completed reports remain private candidates until settlement; invalid or failed terminal runs preserve existing captures. Legacy and non-worktree runs capture at agent_end.
 * @details Applies session-start-specific resource validation, project-config refresh, idle-time shared-tokenizer and context-file measurement pre-warm, startup-tool enablement, and selected debug-tool logging before forwarding the originating hook name and payload into the shared `updateExtensionStatus(...)` pipeline. After the status update, captures the exact `before_provider_request` provider payload for the live active or pending prompt run by reloading the prompt debug gating configuration from the prompt run's original `base-path` (worktree-backed checkouts do not contain the untracked `.pi-usereq.json`, so the cwd-derived cached config would silently disable capture), flushes the process-scoped captured payload as one `<timestamp>-<req-command>-error-<status>` file whenever `after_provider_response` reports a status >= 400 or whenever one finalized `message_end` assistant error message carries a leading HTTP status >= 400 (the provider-independent fallback for provider APIs whose SDK clients throw before emitting `after_provider_response` for non-2xx statuses) without requiring live workflow state, and discards the capture at prompt-run end so stale payloads never reach later runs. Before `agent_start`, re-verifies any prepared prompt execution session switch. On `agent_end`, dispatches configured command-notify, sound, and prompt-specific Pushover effects with the final assistant output text feeding `%%OUTPUT%%` placeholder substitution resolved from the final-output JSON `summary` field for completed outcomes; the prompt request is gated on post-update run association so only an `agent_end` that provably belongs to the live active prompt request notifies, the completion time comes from the ended run's own resolved duration (recovered from the process-scoped run record when the in-memory run timer was cleared mid-run between `agent_start` and `agent_end` on a long-lived host) instead of a previous run's completed counter or a fabricated zero, and unassociated terminal events (never-started pending requests, duplicate deliveries, error-retained worktree requests) stay silent for command-notify and Pushover while their outcome-gated sound effects still run, logs dedicated workflow-closure diagnostics, classifies the prompt outcome, parses the terminal output as one final-output JSON object whose `result` field gates worktree merge and whose report fields render as markdown sections before the final context-retention line, emits the ANSI-colored final-output markdown report notification with intense-yellow headings and colored markdown link, fence, inline-code, bold, italic, and underline elements for every terminal outcome carrying a parsed final-output report, and defers every terminal workflow-state determination for worktree-backed runs to `agent_settled` when the running pi host supports that 0.80.4+ event (because `agent_end` is not a final-idle signal — retries, overflow compaction recovery, and queued work start further agent runs after it, so an intermediate error the host recovers must keep the workflow `running`, and its `switchSession` awaits the active agent run to become idle and would deadlock inside `agent_end`), recording the run outcome as the terminal candidate while intermediate `agent_end` events keep the workflow `running` without parking `error`, emitting the worktree-retention error, or clearing prompt-run ownership, or determines the terminal outcome directly at `agent_end` when the host does not emit `agent_settled`; notification and closure consume one coherent post-update completion snapshot of the live active prompt request taken before any destructive reset, so a resynchronized completion can never split into two identities. On `agent_settled`, reuses persisted replacement-session command contexts when event contexts omit `switchSession()`, determines the terminal outcome of the settled orchestration, transitions matched-success runs through `merging` into the deferred stash-assisted merge-and-delete finalization path, parks interrupted or failed runs in `error` with the worktree-retention error notification and cleared prompt-run ownership, emits a warning-only notification when restored `base-path` changes are reapplied after merge, tolerates stale replacement-session notification contexts after session replacement, retains the worktree plus notifies closure failure for interrupted or failed outcomes, logs selected prompt workflow transitions, and transitions workflow state through `merging`, `error`, and `done` as required. On `session_shutdown`, captures pre-update prompt snapshots so workflow-shutdown diagnostics and same-runtime command continuation preserve the active prompt workflow state across switch-triggered rebinding, then disposes the shared controller. Runtime is dominated by configuration loading during `session_start` and git finalization during matched successful closure handling; all other hooks are O(1). Side effects include resource checks, active-tool mutation, active-session replacement, status updates, live-ticker disposal on shutdown, optional child-process spawning, outbound HTTPS requests, branch merges, worktree deletion, and optional debug-log writes.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @param[in] hookName {PiUsereqStatusHookName} Intercepted hook name.
 * @param[in] event {unknown} Hook payload forwarded by pi.
 * @param[in] ctx {ExtensionContext} Active extension context.
 * @return {Promise<void>} Promise resolved when hook processing completes.
 * @satisfies REQ-117, REQ-118, REQ-119, REQ-131, REQ-132, REQ-133, REQ-166, REQ-167, REQ-168, REQ-169, REQ-172, REQ-176, REQ-178, REQ-184, REQ-185, REQ-186, REQ-187, REQ-208, REQ-209, REQ-221, REQ-228, REQ-229, REQ-230, REQ-244, REQ-245, REQ-246, REQ-247, REQ-276, REQ-277, REQ-278, REQ-279, REQ-280, REQ-291, REQ-292, REQ-421, REQ-422, REQ-425, REQ-440, REQ-443, REQ-444, REQ-461, REQ-462, REQ-463, REQ-464, REQ-465, REQ-584, REQ-585, REQ-586, REQ-587, REQ-588, REQ-653, REQ-654, REQ-655, REQ-677, REQ-680, REQ-681, REQ-712, REQ-713, REQ-714, REQ-715, REQ-718, REQ-719, REQ-773
 */
async function handleExtensionStatusEvent(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
  hookName: PiUsereqStatusHookName,
  event: unknown,
  ctx: ExtensionContext,
): Promise<void> {
  const pendingPromptRequest = statusController.state.pendingPromptRequest;
  const activePromptRequest = statusController.state.activePromptRequest;
  const shutdownPromptRequest = hookName === "session_shutdown"
    ? activePromptRequest ?? pendingPromptRequest
    : undefined;
  const preservePromptCommandStateOnShutdown = hookName === "session_shutdown"
    ? shouldPreservePromptCommandStateOnShutdown(statusController.state)
    : false;
  if (hookName === "session_start") {
    ensureBundledResourcesAccessible();
    const startupCwd = resolveLiveBootstrapCwd(ctx.cwd);
    syncContextCwdMirror(ctx, startupCwd);
    bootstrapRuntimePathState(startupCwd, {
      gitPath: resolveRuntimeGitPath(startupCwd),
    });
    const config = loadProjectConfig(startupCwd);
    prewarmContextFileMeasurements(startupCwd, config);
    applyConfiguredPiUsereqTools(pi, config);
    setPiUsereqStatusConfig(statusController, config);
    if (shouldResetWorkflowStateOnSessionStart(event)) {
      // The captured Next-Workflow array belongs to the completed agentic flow of one
      // process lifetime: the idle-reset bootstrap boundaries drop it together with the
      // workflow state so stale follow-up commands never survive an extension reload.
      // REQ-773: the retained final-output notification message shares that lifetime.
      // REQ-800: the active prompt-run debug identity shares the same lifetime so a fresh
      // process falls back to the documented no-run debug filename prefix.
      clearNextWorkflowCommands();
      clearRetainedResultMessage();
      clearActivePromptDebugRunIdentity();
    }
    const missingCheckers = checkDefaultCheckersAvailability(config);
    if (missingCheckers.length > 0) {
      ctx.ui.notify(
        `Missing static checkers: ${missingCheckers.join(", ")}\nInstall: run 'npm install' or install each missing checker via your system package manager.`,
        "warning",
      );
    }
    const piHostVersionWarning = await consumePiHostVersionWarningForSessionStart();
    if (piHostVersionWarning !== undefined) {
      ctx.ui.notify(piHostVersionWarning, "warning");
    }
    if (shouldReplayDeferredNotificationsOnSessionStart(event)) {
      const deferredNotifications = drainDeferredNotifications();
      for (const deferredNotification of deferredNotifications) {
        notifyContextSafely(ctx, deferredNotification.message, deferredNotification.level);
      }
    }
  }
  if (hookName === "before_agent_start") {
    const requestForActivation = activePromptRequest ?? pendingPromptRequest;
    if (requestForActivation !== undefined) {
      await activatePromptCommandExecution(requestForActivation, ctx);
      await reapplyCapturedPromptModelSelection(
        requestForActivation.originalModel,
        requestForActivation.originalThinkingLevel,
        pi,
        ctx,
      );
    }
  }
  updateExtensionStatus(statusController, hookName, event, ctx);
  // Provider payload capture and error flush read the LIVE post-update controller state and fall
  // back to a fresh config load: after switchSession rebinds the extension, the entry-read
  // `activePromptRequest` snapshot can be stale, `agent_start` promotion may lag one hook, and the
  // replacement-session instance may not have cached config yet. The process-scoped capture store
  // carries everything the error-stage write needs, so the flush itself is state-independent.
  const livePromptRequest = statusController.state.activePromptRequest
    ?? statusController.state.pendingPromptRequest;
  if (hookName === "before_provider_request" && livePromptRequest !== undefined) {
    const providerRequestEvent = event as { payload?: unknown };
    // The capture gate MUST resolve its gating configuration from the prompt run's ORIGINAL
    // project base: worktree-backed runs execute in a checkout whose untracked
    // `.pi-usereq.json` is absent, so the cwd-derived cached config silently reverts to
    // `DEBUG_PROMPTS_ENABLED=disable` defaults and would skip the REQ-421 capture even though
    // the base configuration already wrote the `-request` and `-prompt` debug files.
    capturePromptProviderRequestForDebug(
      loadPromptRunBaseConfig(livePromptRequest.basePath),
      livePromptRequest.promptName,
      livePromptRequest.basePath,
      providerRequestEvent.payload,
      buildPromptProviderReplayFacts(ctx, livePromptRequest.executionSessionFile),
    );
  }
  if (hookName === "after_provider_response") {
    const providerResponseEvent = event as { status?: unknown };
    if (typeof providerResponseEvent.status === "number" && providerResponseEvent.status >= 400) {
      // The response event carries status plus headers only, so the provider error text is
      // appended later by the finalized `message_end` error message through the recorded
      // flush location.
      flushCapturedPromptErrorPayload(providerResponseEvent.status);
    }
  }
  // Provider APIs whose SDK clients throw on non-2xx statuses (the OpenAI-compatible family,
  // including `zai`) never reach their `onResponse` hook for failing responses, so
  // `after_provider_response` stays silent exactly when REQ-422 must fire. The finalized
  // error assistant message is the provider-independent signal: the pi agent loop emits
  // `message_end` for every failed provider request with the HTTP status embedded in
  // `errorMessage` by `formatProviderError`.
  if (hookName === "message_end") {
    const finalizedMessage = (event as { message?: unknown }).message as { errorMessage?: unknown } | undefined;
    const providerErrorStatus = resolveProviderErrorFlushStatusFromMessage(finalizedMessage);
    if (providerErrorStatus !== undefined) {
      const providerErrorText = typeof finalizedMessage?.errorMessage === "string"
        ? finalizedMessage.errorMessage
        : undefined;
      if (!flushCapturedPromptErrorPayload(providerErrorStatus, providerErrorText)) {
        // The capture was already flushed by `after_provider_response`, so the finalized error
        // text is appended beside the recorded payload location.
        writeFlushedPromptProviderErrorResponse(providerErrorStatus, providerErrorText ?? "");
      }
    }
  }
  if (hookName === "agent_end" || hookName === "agent_settled") {
    discardCapturedPromptErrorPayload();
  }
  if (hookName === "tool_result" && statusController.config) {
    const toolEvent = event as {
      toolName?: string;
      input?: unknown;
      content?: unknown;
      details?: unknown;
      isError?: boolean;
    };
    if (typeof toolEvent.toolName === "string") {
      logDebugToolExecution(
        resolveDebugProjectBase(ctx.cwd, statusController),
        statusController.config,
        statusController.state.workflowState,
        toolEvent.toolName,
        toolEvent.input,
        {
          content: toolEvent.content,
          details: toolEvent.details,
        },
        toolEvent.isError === true,
      );
    }
  }
  if (hookName === "agent_end") {
    const agentEndOutputText = buildAgentEndOutputText(event);
    // Final-output inspection uses the latest text-bearing assistant message so one
    // final-output JSON delivered before a text-less terminal assistant message is still
    // parsed, captured, and reported (REQ-653/REQ-654), while `%%OUTPUT%%` substitution and
    // the REQ-589 empty-text merge-eligibility shortcut keep consuming the strict
    // last-assistant-message text above (REQ-443/REQ-444).
    const finalOutputInspectionText = buildAgentFinalOutputInspectionText(event);
    if (statusController.config) {
      // Prompt-end effects are gated on post-update run association, not on UI-timer presence:
      // `updateExtensionStatus(...)` resolves the ended run's own duration (recovering the
      // process-scoped run record when the in-memory timer was lost mid-run) and records
      // whether the ended run belongs to the live active prompt request. Association implies a
      // recoverable start, so a notification never substitutes a previous run's completed
      // counter or a fabricated zero; unassociated terminal events (never-started pending
      // requests, duplicate deliveries, error-retained worktree requests) stay silent for
      // command-notify and Pushover while their outcome-gated sound effects still run.
      const livePromptEndRequest = statusController.state.activePromptRequest;
      const liveNotifyRequest = livePromptEndRequest !== undefined
        && statusController.state.activeRunBelongsToPrompt
        && statusController.state.endedOrchestrationElapsedMs !== undefined
        ? {
            promptName: livePromptEndRequest.promptName,
            promptArgs: livePromptEndRequest.promptArgs,
            basePath: livePromptEndRequest.basePath,
            completionTimeMs: statusController.state.endedOrchestrationElapsedMs,
            agentOutput: agentEndOutputText,
          }
        : undefined;
      runPiNotifyEffects(
        {
          ...statusController.config,
          "notify-sound": getPiUsereqRuntimeSoundLevel(statusController),
        },
        event as { messages: AgentEndEvent["messages"] },
        liveNotifyRequest,
      );
    }
    // One coherent post-update completion snapshot: the same live prompt request that fed the
    // notification gates also owns closure, so a resynchronized completion can never split
    // into two identities, and the snapshot is taken before any destructive reset below.
    const completionPromptRequest = statusController.state.activePromptRequest;
    if (completionPromptRequest !== undefined) {
      const debugConfig = statusController.config;
      let promptContext = ctx;
      const outcome = classifyPromptCommandOutcome(
        event as { messages: AgentEndEvent["messages"] },
      );
      const finalOutputParse = parseAgentFinalOutput(finalOutputInspectionText);
      const statusMarker = resolvePromptCommandMergeGate(agentEndOutputText, finalOutputParse);
      const deferTerminalOutcomeToSettle = completionPromptRequest.worktreeDir !== undefined
        && isPiAgentSettledEventSupported(statusController, pi);
      if (!deferTerminalOutcomeToSettle && outcome === "completed" && finalOutputParse.ok) {
        // Legacy and non-worktree path (REQ-653/REQ-654/REQ-655/REQ-656/REQ-681): capture the final-output report and
        // the Next-Workflow commands from the terminal output of every completed agentic
        // run whose output parses to one valid final-output JSON object, before the
        // terminal notifications render the markdown report sections plus the command
        // tables. The capture gates on the parse outcome instead of the merge-gate
        // marker so a workflow-mandated `result` "error" terminal refreshes every
        // captured-state surface (`/req-print-result`,
        // and the `/req-continue` array) with the EXECUTED flow outcome instead of
        // keeping the antecedent flow state; runs whose output carries no valid
        // final-output JSON never feed the capture because no parsed report exists.
        captureAgentFinalOutputReport(finalOutputParse);
        captureNextWorkflowCommands(finalOutputParse);
      }
      const invalidOutputReason = !finalOutputParse.ok ? finalOutputParse.errorMessage : undefined;
      const finalOutputBlockedMessage = outcome === "completed" && statusMarker !== "ok"
        ? (invalidOutputReason !== undefined
            ? (completionPromptRequest.worktreeDir !== undefined
                ? `ERROR: Prompt closure retained worktree ${completionPromptRequest.worktreeDir}; ${invalidOutputReason}`
                : `ERROR: ${invalidOutputReason}`)
            : (completionPromptRequest.worktreeDir !== undefined
                ? `ERROR: Prompt closure retained worktree ${completionPromptRequest.worktreeDir} after JSON result "error".`
                : `ERROR: Prompt orchestration terminated with JSON result "error".`))
        : undefined;
      const closureFailureMessage = outcome !== "completed"
        && completionPromptRequest.worktreeDir !== undefined
        ? `ERROR: Prompt closure retained worktree ${completionPromptRequest.worktreeDir} after ${outcome} outcome.`
        : undefined;
      let deferredRestoreFailureDiagnostic: string | undefined;
      const shouldFinalizeMatchedSuccess = outcome === "completed"
        && completionPromptRequest.worktreeDir !== undefined
        && statusMarker === "ok";
      const markerBlockedOutcome = outcome === "completed" && statusMarker !== "ok";
      if (debugConfig) {
        logPromptWorkflowEvent(
          completionPromptRequest.basePath,
          debugConfig,
          statusController.state.workflowState,
          completionPromptRequest.promptName,
          "workflow_closure",
          {
            hook: "agent_end",
            outcome,
            status_marker: statusMarker,
          },
          {
            should_finalize_matched_success: shouldFinalizeMatchedSuccess,
            worktree_dir: completionPromptRequest.worktreeDir,
            event_context_has_switch_session: typeof (ctx as ExtensionCommandContext).switchSession === "function",
          },
        );
      }
      if (deferTerminalOutcomeToSettle) {
        // `agent_end` is not a final-idle signal on 0.80.4+ hosts: retries, overflow
        // compaction recovery, and queued work start another agent run after it while
        // the same prompt orchestration stays in flight, and the extension cannot
        // distinguish a terminal failure from a failure the host will retry. Record the
        // run outcome plus the inspected status marker as the terminal candidate and keep
        // the workflow `running`; `agent_settled` performs the only terminal workflow-state
        // transition.
        statusController.state.pendingFinalizationOutcome = outcome;
        statusController.state.pendingFinalizationStatusMarker = statusMarker;
        statusController.state.pendingFinalizationBlockedMessage = finalOutputBlockedMessage;
        statusController.state.pendingFinalizationReport = finalOutputParse.ok ? finalOutputParse.report : undefined;
        // `agent_settled` carries no messages payload, so the recorded terminal facts must
        // also reach the process-scoped store: one extension rebind between the final
        // `agent_end` and settlement loses the in-memory `pendingFinalization*` fields, and
        // the rebound runtime recovers them from this execution-session-keyed snapshot.
        writePersistedPromptCommandFinalizationSnapshot({
          executionSessionFile: completionPromptRequest.executionSessionFile,
          outcome,
          statusMarker,
          blockedMessage: finalOutputBlockedMessage,
          report: finalOutputParse.ok ? finalOutputParse.report : undefined,
        });
        // REQ-463/REQ-464 keep the workflow `running` while the host may still restart the agent
        // run; the watchdog bounds only the lost-settlement window where no further agent event
        // ever arrives, so every later `agent_end` of the same orchestration re-arms it.
        armPromptSettlementWatchdog(statusController);
      } else if (shouldFinalizeMatchedSuccess) {
        // Legacy hosts never emit `agent_settled`, so no idle-waiting
        // `switchSession` deadlock exists; finalize the matched success
        // directly at `agent_end` to avoid parking in `merging` forever.
        statusController.state.pendingFinalizationOutcome = outcome;
        statusController.state.pendingFinalizationStatusMarker = statusMarker;
        statusController.state.pendingFinalizationBlockedMessage = finalOutputBlockedMessage;
        await finalizeMatchedPromptSuccess(
          pi,
          statusController,
          completionPromptRequest,
          promptContext,
        );
      } else if (markerBlockedOutcome) {
        // Final-output JSON gate (REQ-585/REQ-586/REQ-587/REQ-588/REQ-680): the completed
        // run did not parse to `result` `ok`, so no merge and no worktree deletion may
        // run. Park the workflow in `error` FIRST so a throwing or stale UI notification
        // surface can never abort the terminal park, keep the worktree execution session
        // visible for worktree-backed runs, clear prompt-run ownership and the recorded
        // pending state, and retain the active request so `req-wtd` can restore `base-path`
        // and remove the retained worktree.
        const blockedReport = finalOutputParse.ok ? finalOutputParse.report : undefined;
        const blockedDiagnostic = finalOutputBlockedMessage
          ?? `ERROR: Prompt orchestration terminated with JSON result "error".`;
        if (debugConfig) {
          transitionPromptWorkflowState(
            statusController,
            promptContext,
            completionPromptRequest.basePath,
            debugConfig,
            completionPromptRequest.promptName,
            "error",
          );
        } else {
          setPiUsereqWorkflowState(statusController, "error", promptContext);
        }
        statusController.state.activeRunBelongsToPrompt = false;
        statusController.state.pendingFinalizationOutcome = undefined;
        statusController.state.pendingFinalizationStatusMarker = undefined;
        statusController.state.pendingFinalizationBlockedMessage = undefined;
        clearPersistedPromptCommandFinalizationSnapshot();
        try {
          notifyAgentFinalOutputBlockedGate(promptContext, blockedReport, blockedDiagnostic);
        } catch {
          // Delivery was attempted; a broken or stale UI surface must never abort the terminal park.
        }
      } else if (closureFailureMessage !== undefined) {
        // Legacy-host terminal failure (worktree-backed run that ended interrupted,
        // failed, aborted, or incomplete, REQ-209): park the workflow in `error` FIRST so a
        // throwing or stale UI notification surface can never abort the terminal park, keep
        // the worktree execution session visible, surface the closure-failure error, and
        // retain the active request so `req-wtd` can restore `base-path` and remove the
        // retained worktree plus branch. The original base-path session MUST NOT be resumed
        // here so the failure stays visible.
        if (debugConfig) {
          transitionPromptWorkflowState(
            statusController,
            promptContext,
            completionPromptRequest.basePath,
            debugConfig,
            completionPromptRequest.promptName,
            "error",
          );
        } else {
          setPiUsereqWorkflowState(statusController, "error", promptContext);
        }
        // The retained request closed with this run: later unrelated agent runs
        // must not claim its prompt-end notification effects.
        statusController.state.activeRunBelongsToPrompt = false;
        try {
          notifyTerminalOrchestrationDiagnostic(promptContext, closureFailureMessage, "error");
        } catch {
          // Delivery was attempted; a broken or stale UI surface must never abort the terminal park.
        }
      } else {
        try {
          promptContext = (await restorePromptCommandExecution(
            completionPromptRequest,
            promptContext,
            debugConfig
              ? { config: debugConfig, workflowState: statusController.state.workflowState }
              : undefined,
          ) ?? promptContext) as typeof ctx;
        } catch (error) {
          promptContext = (getPromptCommandErrorContext(error) ?? promptContext) as typeof ctx;
          // REQ-719: the diagnostic is deferred until after the completed-run retention
          // notification so the report printout, the Next-Workflow command table, the
          // `/req-continue` command table, and the context-usage percentage line print
          // before the intense-red terminal error output.
          deferredRestoreFailureDiagnostic = error instanceof Error ? error.message : String(error);
          if (debugConfig) {
            transitionPromptWorkflowState(
              statusController,
              promptContext,
              completionPromptRequest.basePath,
              debugConfig,
              completionPromptRequest.promptName,
              "error",
            );
          } else {
            setPiUsereqWorkflowState(statusController, "error", promptContext);
          }
        }
      }
      if (closureFailureMessage === undefined && !shouldFinalizeMatchedSuccess && !markerBlockedOutcome) {
        statusController.state.pendingPromptRequest = undefined;
        statusController.state.activePromptRequest = undefined;
        statusController.state.activeRunBelongsToPrompt = false;
        statusController.state.pendingFinalizationOutcome = undefined;
        statusController.state.pendingFinalizationStatusMarker = undefined;
        statusController.state.pendingFinalizationBlockedMessage = undefined;
        statusController.state.pendingFinalizationReport = undefined;
        clearPersistedPromptCommandFinalizationSnapshot();
        const terminalWorkflowState = outcome === "completed" ? "done" as const : "error" as const;
        if (debugConfig) {
          transitionPromptWorkflowState(
            statusController,
            promptContext,
            completionPromptRequest.basePath,
            debugConfig,
            completionPromptRequest.promptName,
            terminalWorkflowState,
          );
        } else {
          setPiUsereqWorkflowState(statusController, terminalWorkflowState, promptContext);
        }
        if (outcome === "completed") {
          notifyContextRetentionReminder(statusController, promptContext);
        }
        if (deferredRestoreFailureDiagnostic !== undefined) {
          notifyTerminalOrchestrationDiagnostic(promptContext, deferredRestoreFailureDiagnostic, "error");
        }
      }
    }
  }
  if (hookName === "agent_settled") {
    const settledPromptRequest = statusController.state.activePromptRequest;
    if (
      settledPromptRequest !== undefined
      && settledPromptRequest.worktreeDir !== undefined
      && statusController.state.pendingFinalizationOutcome === undefined
    ) {
      // Rebind recovery: `agent_settled` carries no messages payload, so one extension
      // rebind between the final `agent_end` and settlement leaves the restored controller
      // without the in-memory `pendingFinalization*` facts. Adopt the process-scoped
      // snapshot recorded at the final `agent_end` when its execution-session identity
      // matches the restored active prompt request, so settlement still determines the
      // terminal outcome instead of leaving the orchestration `running` forever.
      adoptPersistedPromptFinalizationSnapshot(statusController, settledPromptRequest);
    }
    const pendingOutcome = statusController.state.pendingFinalizationOutcome;
    const pendingStatusMarker = statusController.state.pendingFinalizationStatusMarker;
    if (
      settledPromptRequest !== undefined
      && settledPromptRequest.worktreeDir !== undefined
      && pendingOutcome !== undefined
    ) {
      // Settlement consumed the deferred orchestration: the watchdog must never park it later.
      clearPromptSettlementWatchdog(statusController);
      // Publish only the final completed run; intermediate reports remain private candidates.
      const settledReport = statusController.state.pendingFinalizationReport;
      if (pendingOutcome === "completed" && settledReport !== undefined) {
        const settledParse = { ok: true as const, report: settledReport };
        captureAgentFinalOutputReport(settledParse);
        captureNextWorkflowCommands(settledParse);
      }
      // `agent_settled` is the orchestration-termination signal: the pi host emits it
      // only after retries, overflow compaction recovery, and queued work stopped
      // starting new agent runs, so the recorded final-run outcome and inspected
      // status marker are now terminal for the whole prompt orchestration.
      if (pendingOutcome === "completed" && pendingStatusMarker === "ok") {
        const settledDebugConfig = statusController.config;
        if (settledDebugConfig) {
          transitionPromptWorkflowState(
            statusController,
            ctx,
            settledPromptRequest.basePath,
            settledDebugConfig,
            settledPromptRequest.promptName,
            "merging",
          );
        } else {
          setPiUsereqWorkflowState(statusController, "merging", ctx);
        }
        await finalizeMatchedPromptSuccess(pi, statusController, settledPromptRequest, ctx);
      } else if (pendingOutcome === "completed") {
        // Final-output JSON gate (REQ-585/REQ-586/REQ-587/REQ-588/REQ-680): the settled
        // completed run did not parse to `result` `ok`, so merge and worktree deletion
        // MUST NOT run. Park the workflow in `error` FIRST so a throwing or stale UI
        // notification surface can never abort the terminal park, keep the worktree
        // execution session visible, clear prompt-run ownership plus the recorded pending
        // state, and retain the active request so `req-wtd` can restore `base-path` and
        // remove the retained worktree.
        const settledBlockedReport = statusController.state.pendingFinalizationReport;
        const settledBlockedMessage = statusController.state.pendingFinalizationBlockedMessage;
        const settledDebugConfig = statusController.config;
        if (settledDebugConfig) {
          transitionPromptWorkflowState(
            statusController,
            ctx,
            settledPromptRequest.basePath,
            settledDebugConfig,
            settledPromptRequest.promptName,
            "error",
          );
        } else {
          setPiUsereqWorkflowState(statusController, "error", ctx);
        }
        statusController.state.activeRunBelongsToPrompt = false;
        statusController.state.pendingFinalizationOutcome = undefined;
        statusController.state.pendingFinalizationStatusMarker = undefined;
        statusController.state.pendingFinalizationBlockedMessage = undefined;
        statusController.state.pendingFinalizationReport = undefined;
        clearPersistedPromptCommandFinalizationSnapshot();
        try {
          notifyAgentFinalOutputBlockedGate(
            ctx,
            settledBlockedReport,
            settledBlockedMessage
              ?? `ERROR: Prompt closure retained worktree ${settledPromptRequest.worktreeDir} after JSON result "error".`,
          );
        } catch {
          // Delivery was attempted; a broken or stale UI surface must never abort the terminal park.
        }
      } else {
        // Terminal interrupted or failed outcome: park the workflow in `error` FIRST so a
        // throwing or stale UI notification surface can never abort the terminal park, keep
        // the worktree execution session visible, surface the closure-failure error, and
        // retain the active request so `req-wtd` can restore `base-path` and remove
        // the retained worktree plus branch. The original base-path session MUST NOT be
        // resumed here so the failure stays visible.
        const settledFailureDebugConfig = statusController.config;
        if (settledFailureDebugConfig) {
          transitionPromptWorkflowState(
            statusController,
            ctx,
            settledPromptRequest.basePath,
            settledFailureDebugConfig,
            settledPromptRequest.promptName,
            "error",
          );
        } else {
          setPiUsereqWorkflowState(statusController, "error", ctx);
        }
        // The retained request closed with this orchestration: later unrelated agent
        // runs must not claim its prompt-end notification effects.
        statusController.state.activeRunBelongsToPrompt = false;
        statusController.state.pendingFinalizationOutcome = undefined;
        statusController.state.pendingFinalizationStatusMarker = undefined;
        statusController.state.pendingFinalizationBlockedMessage = undefined;
        statusController.state.pendingFinalizationReport = undefined;
        clearPersistedPromptCommandFinalizationSnapshot();
        try {
          notifyTerminalOrchestrationDiagnostic(
            ctx,
            `ERROR: Prompt closure retained worktree ${settledPromptRequest.worktreeDir} after ${pendingOutcome} outcome.`,
            "error",
          );
        } catch {
          // Delivery was attempted; a broken or stale UI surface must never abort the terminal park.
        }
      }
    }
  }
  if (hookName === "session_shutdown") {
    if (shutdownPromptRequest !== undefined && statusController.config) {
      logPromptWorkflowEvent(
        shutdownPromptRequest.basePath,
        statusController.config,
        statusController.state.workflowState,
        shutdownPromptRequest.promptName,
        "workflow_session_shutdown",
        {
          reason: (event as { reason?: unknown }).reason,
          target_session_file: (event as { targetSessionFile?: unknown }).targetSessionFile,
        },
        {
          preserve_prompt_command_state: preservePromptCommandStateOnShutdown,
          pending_prompt_request: pendingPromptRequest !== undefined,
          active_prompt_request: activePromptRequest !== undefined,
        },
      );
    }
    if (!preservePromptCommandStateOnShutdown) {
      const shutdownWorkflowState = statusController.state.workflowState;
      const shouldResetShutdownWorkflowState = shutdownWorkflowState === "checking"
        || shutdownWorkflowState === "running"
        || shutdownWorkflowState === "merging";
      if (shouldResetShutdownWorkflowState) {
        if (shutdownPromptRequest !== undefined && statusController.config) {
          transitionPromptWorkflowState(
            statusController,
            ctx,
            shutdownPromptRequest.basePath,
            statusController.config,
            shutdownPromptRequest.promptName,
            "idle",
          );
        } else {
          setPiUsereqWorkflowState(statusController, "idle", ctx);
        }
      }
    }
    disposePiUsereqStatusController(statusController);
  }
}

/**
 * @brief Registers shared wrappers for every supported pi lifecycle hook.
 * @details Installs one generic wrapper per intercepted hook so every resource,
 * session, agent, model, tool, bash, and input event is routed through the
 * same extension-status update pipeline. The wrapper suppresses the documented
 * stale-extension-context error because pi can continue delivering late
 * lifecycle callbacks against contexts invalidated by session replacement after
 * prompt orchestration has already completed successfully. Runtime is O(h) in
 * registered hook count. Side effects include hook registration.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {void} No return value.
 * @satisfies DES-002, REQ-113, REQ-114, REQ-115, REQ-116, REQ-117
 */
function registerExtensionStatusHooks(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
): void {
  const registerHook = pi.on.bind(pi) as (
    event: PiUsereqStatusHookName,
    handler: (event: unknown, ctx: ExtensionContext) => Promise<void>,
  ) => void;
  for (const hookName of PI_USEREQ_STATUS_HOOK_NAMES) {
    registerHook(hookName, async (event, ctx) => {
      try {
        await handleExtensionStatusEvent(pi, statusController, hookName, event, ctx);
      } catch (error) {
        if (!isStaleExtensionContextError(error)) {
          throw error;
        }
      }
    });
  }
}

/**
 * @brief Replaces the configured active-tool selection and applies it immediately.
 * @details Normalizes the requested tool names, stores them in config, and synchronizes the active tool set with runtime registration state. Runtime is O(n + t). Side effect: mutates config and active tools.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @param[in] enabledTools {string[]} Requested enabled tool names.
 * @return {void} No return value.
 */
function setConfiguredPiUsereqTools(pi: ExtensionAPI, config: UseReqConfig, enabledTools: string[]): void {
  config["enabled-tools"] = normalizeEnabledPiUsereqTools(enabledTools);
  applyConfiguredPiUsereqTools(pi, config);
}

/**
 * @brief Returns the canonical debug-tool toggle order.
 * @details Reuses the documented configurable-tool ordering so debug toggles list extension-owned tools before embedded tools and remain deterministic across sessions. Runtime is O(t log t). No external state is mutated.
 * @return {PiUsereqStartupToolName[]} Ordered debug-tool toggle names.
 * @satisfies REQ-242
 */
function getDebugToolToggleNames(): PiUsereqStartupToolName[] {
  return [...PI_USEREQ_CUSTOM_TOOL_NAMES, ...PI_USEREQ_EMBEDDED_TOOL_NAMES].sort(comparePiUsereqStartupToolNames);
}

/**
 * @brief Restores the debug configuration subtree to its documented defaults.
 * @details Resets the persisted local debug enablement plus log path, prompt-content debug enablement plus prompt log path, tool-wrapper command registration, workflow-state filter, dedicated workflow-event logging, and selected tool plus prompt debug toggles without mutating unrelated settings. Runtime is O(1). Side effect: mutates `config`.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @return {void} No return value.
 * @satisfies REQ-236, REQ-238, REQ-239, REQ-195, REQ-277, REQ-322, REQ-413, REQ-414, REQ-420
 */
function resetDebugConfigToDefaults(config: UseReqConfig): void {
  config.DEBUG_ENABLED = "disable";
  config.DEBUG_PROMPTS_ENABLED = DEFAULT_DEBUG_PROMPTS_ENABLED;
  config.DEBUG_PROMPTS_LOG_PATH = DEFAULT_DEBUG_PROMPTS_LOG_PATH;
  config.DEBUG_STATUS_CHANGES = DEFAULT_DEBUG_STATUS_CHANGES;
  config.DEBUG_WORKFLOW_EVENTS = DEFAULT_DEBUG_WORKFLOW_EVENTS;
  config.DEBUG_TOOL_COMMANDS_ENABLED = DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED;
  config.DEBUG_LOG_ON_STATUS = DEFAULT_DEBUG_LOG_ON_STATUS;
  config.DEBUG_ENABLED_TOOLS = [];
  config.DEBUG_ENABLED_PROMPTS = [];
}

/**
 * @brief Formats the top-level Debug summary value.
 * @details Emits the current global debug mode plus compact selected-tool and selected-prompt counts for right-aligned menu display. Runtime is O(n) in configured selector count. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {string} Compact debug summary string.
 */
function formatDebugMenuSummary(config: UseReqConfig): string {
  const toolCount = normalizeDebugEnabledTools(config.DEBUG_ENABLED_TOOLS).length;
  const promptCount = normalizeDebugEnabledPrompts(config.DEBUG_ENABLED_PROMPTS).length;
  return config.DEBUG_ENABLED === "enable"
    ? `enable • ${toolCount} tools • ${promptCount} prompts`
    : "disable";
}

/**
 * @brief Builds one debug-menu row with optional disabled styling.
 * @details Applies dim styling and disables selection whenever global debug is off for all rows except the global `Debug` toggle row. Runtime is O(1). No external state is mutated.
 * @param[in] choice {PiUsereqSettingsMenuChoice} Base debug-menu row.
 * @param[in] debugEnabled {boolean} Whether global debug is enabled.
 * @return {PiUsereqSettingsMenuChoice} Styled debug-menu row.
 * @satisfies REQ-241
 */
function buildDebugMenuChoice(
  choice: PiUsereqSettingsMenuChoice,
  debugEnabled: boolean,
): PiUsereqSettingsMenuChoice {
  if (debugEnabled || choice.id === "debug-enabled") {
    return choice;
  }
  return {
    ...choice,
    disabled: true,
    labelTone: "dim",
    valueTone: "dim",
  };
}

/**
 * @brief Opens the workflow-state filter selector used by the Debug submenu.
 * @details Exposes `any` plus each canonical workflow state through the shared settings-menu renderer and returns the selected normalized filter or `undefined` when the user cancels the submenu. Runtime depends on user interaction count. Side effects are limited to transient custom-UI rendering.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in] currentValue {DebugLogOnStatus} Current persisted workflow-state filter.
 * @return {Promise<DebugLogOnStatus | undefined>} Selected workflow-state filter or `undefined` when cancelled.
 */
async function selectDebugLogOnStatus(
  ctx: ExtensionCommandContext,
  currentValue: DebugLogOnStatus,
): Promise<DebugLogOnStatus | undefined> {
  const choice = await showPiUsereqSettingsMenu(ctx, "Log on status", [
    {
      id: "any",
      label: "any",
      value: currentValue === "any" ? "selected" : "",
      description: "Write matching debug entries regardless of the current workflow state.",
    },
    ...DEBUG_WORKFLOW_STATES.map((workflowState) => ({
      id: workflowState,
      label: workflowState,
      value: currentValue === workflowState ? "selected" : "",
      description: `Write matching debug entries only while workflow state is ${workflowState}.`,
    })),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented default workflow-state filter.",
    }),
  ], { initialSelectedId: currentValue });
  if (!choice) {
    return undefined;
  }
  if (choice === "reset-defaults") {
    return DEFAULT_DEBUG_LOG_ON_STATUS;
  }
  return normalizeDebugLogOnStatus(choice);
}

/**
 * @brief Builds the shared settings-menu choices for debug logging configuration.
 * @details Serializes global debug controls plus prompt-content debug controls, tool-wrapper command registration, workflow-state, dedicated workflow-event, per-tool, and per-prompt toggles into one submenu, deriving inventories from the canonical tool and prompt lists, dimming locked rows while debug is disabled, and appending the permanently disabled read-only `Generated log files` description row. Runtime is O(t + p). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered debug-menu choices.
 * @satisfies REQ-240, REQ-241, REQ-242, REQ-243, REQ-193, REQ-277, REQ-321, REQ-322, REQ-415, REQ-801
 */
function buildDebugMenuChoices(config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  const debugEnabled = config.DEBUG_ENABLED === "enable";
  const enabledTools = new Set(normalizeDebugEnabledTools(config.DEBUG_ENABLED_TOOLS));
  const enabledPrompts = new Set(normalizeDebugEnabledPrompts(config.DEBUG_ENABLED_PROMPTS));
  return [
    {
      id: "debug-enabled",
      label: "Debug",
      value: config.DEBUG_ENABLED,
      values: ["enable", "disable"],
      description: "Enable or disable all debug logging behavior and unlock the remaining Debug rows.",
    },
    buildDebugMenuChoice(
      {
        id: "debug-prompts-enabled",
        label: "Enable debug prompts",
        value: normalizeDebugPromptsEnabled(config.DEBUG_PROMPTS_ENABLED),
        values: ["enable", "disable"],
        description: "Enable or disable saving the exact dispatched prompt content into the debug prompt log path.",
      },
      debugEnabled,
    ),
    buildDebugMenuChoice(
      {
        id: "debug-prompts-log-path",
        label: "Log path for prompts",
        value: config.DEBUG_PROMPTS_LOG_PATH,
        description: "Edit the directory where dispatched prompt contents are saved as `<project>-<branch>-<timestamp>-<req-command>` files. Relative paths resolve against the original project base.",
      },
      debugEnabled,
    ),
    buildDebugMenuChoice(
      {
        id: "debug-log-files",
        label: "Generated log files",
        value: "read-only",
        description: [
          "Debug artifacts written under the configured log path while Debug is enabled, each prefixed <project>-<branch>-<timestamp>-<req-command>:",
          "- *-request.md: exact command invocation summary shown on screen",
          "- *-prompt.md: exact rendered prompt delivered to the LLM agent",
          "- *-debug.json: JSON debug entries for tool executions, prompt events, and workflow transitions",
          "- *-error-<status>.json: raw failing provider request payload",
          "- *-error-<status>-response.txt: finalized provider error text",
          "- *-error-<status>-replay.json: replay sidecar with ready-to-use replay commands",
          "- *-error-<status>-session.jsonl: execution-session snapshot consumable by `pi --fork`",
        ].join("\n"),
      },
      false,
    ),
    buildDebugMenuChoice(
      {
        id: "debug-tool-commands-enabled",
        label: "Enable debug commands for tools",
        value: normalizeDebugToolCommandsEnabled(config.DEBUG_TOOL_COMMANDS_ENABLED),
        values: ["enable", "disable"],
        description: "Enable or disable slash-command wrappers for `req-compress`, `req-references`, `req-static-check`, `req-summarize`, and `req-tokens`.",
      },
      debugEnabled,
    ),
    buildDebugMenuChoice(
      {
        id: "debug-log-on-status",
        label: "Log on status",
        value: config.DEBUG_LOG_ON_STATUS,
        description: "Select whether matching debug entries are written for one explicit workflow state or for any workflow state.",
      },
      debugEnabled,
    ),
    buildDebugMenuChoice(
      {
        id: "debug-status-changes",
        label: "Status changes",
        value: normalizeDebugStatusChanges(config.DEBUG_STATUS_CHANGES),
        values: ["enable", "disable"],
        description: "Enable or disable `workflow_state` debug entries for prompt-orchestration transitions.",
      },
      debugEnabled,
    ),
    buildDebugMenuChoice(
      {
        id: "debug-workflow-events",
        label: "Workflow events",
        value: normalizeDebugWorkflowEvents(config.DEBUG_WORKFLOW_EVENTS),
        values: ["enable", "disable"],
        description: "Enable or disable dedicated workflow debug entries for activation, restoration, closure, and session-shutdown diagnostics.",
      },
      debugEnabled,
    ),
    ...getDebugToolToggleNames().map((toolName) => buildDebugMenuChoice(
      {
        id: `debug-tool:${toolName}`,
        label: toolName,
        value: enabledTools.has(toolName) ? "enable" : "disable",
        values: ["enable", "disable"],
        description: PI_USEREQ_CUSTOM_TOOL_NAMES.includes(toolName as never)
          ? `Toggle debug logging for custom tool ${toolName}.`
          : `Toggle debug logging for embedded tool ${toolName}.`,
      },
      debugEnabled,
    )),
    ...DEBUG_PROMPT_NAMES.map((promptName) => buildDebugMenuChoice(
      {
        id: `debug-prompt:${promptName}`,
        label: promptName,
        value: enabledPrompts.has(promptName) ? "enable" : "disable",
        values: ["enable", "disable"],
        description: `Toggle prompt-orchestration debug logging for /${promptName}.`,
      },
      debugEnabled,
    )),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented default Debug configuration.",
    }),
  ];
}

/**
 * @brief Runs the interactive Debug submenu.
 * @details Lets the user toggle persisted local global debug enablement, prompt-content debug enablement plus prompt log path, tool-wrapper command registration, debug workflow filters, dedicated workflow-event logging, per-tool selectors, and per-prompt selectors while preserving row focus across re-renders, and keeps the read-only `Generated log files` description row permanently disabled. Runtime depends on user interaction count. Side effects include UI updates, config mutation and persistence, and optional debug command registration.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @return {Promise<void>} Promise resolved when the submenu closes.
 * @satisfies REQ-236, REQ-237, REQ-238, REQ-239, REQ-240, REQ-241, REQ-242, REQ-243, REQ-192, REQ-193, REQ-195, REQ-277, REQ-321, REQ-322, REQ-323, REQ-413, REQ-414, REQ-415, REQ-420, REQ-426, REQ-801
 */
async function configureDebugMenu(
  pi: ExtensionAPI,
  ctx: ExtensionCommandContext,
  config: UseReqConfig,
  onConfigChange: () => void,
): Promise<void> {
  const updateDebugToolCommandsEnabled = (nextValue: unknown): void => {
    config.DEBUG_TOOL_COMMANDS_ENABLED = normalizeDebugToolCommandsEnabled(nextValue);
    onConfigChange();
    if (config.DEBUG_TOOL_COMMANDS_ENABLED === "enable") {
      registerDebugToolCommands(pi);
    }
    ctx.ui.notify(`Debug tool commands ${config.DEBUG_TOOL_COMMANDS_ENABLED}`, "info");
  };

  let focusedChoiceId: string | undefined;
  while (true) {
    const choice = await showPiUsereqSettingsMenu(ctx, "Debug", buildDebugMenuChoices(config), {
      initialSelectedId: focusedChoiceId,
      getChoices: () => buildDebugMenuChoices(config),
      onChange: (choiceId, newValue) => {
        if (choiceId === "debug-enabled") {
          config.DEBUG_ENABLED = newValue === "enable" ? "enable" : "disable";
          onConfigChange();
          ctx.ui.notify(`Debug ${config.DEBUG_ENABLED}`, "info");
          return;
        }
        if (choiceId === "debug-prompts-enabled") {
          config.DEBUG_PROMPTS_ENABLED = normalizeDebugPromptsEnabled(newValue);
          onConfigChange();
          ctx.ui.notify(`Debug prompts ${config.DEBUG_PROMPTS_ENABLED}`, "info");
          return;
        }
        if (choiceId === "debug-tool-commands-enabled") {
          updateDebugToolCommandsEnabled(newValue);
          return;
        }
        if (choiceId === "debug-status-changes") {
          config.DEBUG_STATUS_CHANGES = normalizeDebugStatusChanges(newValue);
          onConfigChange();
          ctx.ui.notify(`Debug status-change logging ${config.DEBUG_STATUS_CHANGES}`, "info");
          return;
        }
        if (choiceId === "debug-workflow-events") {
          config.DEBUG_WORKFLOW_EVENTS = normalizeDebugWorkflowEvents(newValue);
          onConfigChange();
          ctx.ui.notify(`Debug workflow-event logging ${config.DEBUG_WORKFLOW_EVENTS}`, "info");
          return;
        }
        if (choiceId.startsWith("debug-tool:")) {
          const toolName = choiceId.slice("debug-tool:".length) as PiUsereqStartupToolName;
          const enabledTools = new Set(normalizeDebugEnabledTools(config.DEBUG_ENABLED_TOOLS));
          if (newValue === "enable") {
            enabledTools.add(toolName);
          } else {
            enabledTools.delete(toolName);
          }
          config.DEBUG_ENABLED_TOOLS = getDebugToolToggleNames().filter((name) => enabledTools.has(name));
          onConfigChange();
          ctx.ui.notify(
            `${newValue === "enable" ? "Enabled" : "Disabled"} debug logging for ${toolName}`,
            "info",
          );
          return;
        }
        if (choiceId.startsWith("debug-prompt:")) {
          const promptName = choiceId.slice("debug-prompt:".length) as (typeof DEBUG_PROMPT_NAMES)[number];
          const enabledPrompts = new Set(normalizeDebugEnabledPrompts(config.DEBUG_ENABLED_PROMPTS));
          if (newValue === "enable") {
            enabledPrompts.add(promptName);
          } else {
            enabledPrompts.delete(promptName);
          }
          config.DEBUG_ENABLED_PROMPTS = DEBUG_PROMPT_NAMES.filter((name) => enabledPrompts.has(name));
          onConfigChange();
          ctx.ui.notify(
            `${newValue === "enable" ? "Enabled" : "Disabled"} debug logging for ${promptName}`,
            "info",
          );
        }
      },
    });
    if (!choice) {
      return;
    }
    focusedChoiceId = choice;

    if (choice === "debug-enabled") {
      config.DEBUG_ENABLED = config.DEBUG_ENABLED === "enable" ? "disable" : "enable";
      onConfigChange();
      ctx.ui.notify(`Debug ${config.DEBUG_ENABLED}`, "info");
      continue;
    }
    if (choice === "reset-defaults") {
      const resetPreview: ResetConfirmationChange[] = [
        { label: "Debug", previousValue: config.DEBUG_ENABLED, nextValue: "disable" },
        { label: "Enable debug prompts", previousValue: normalizeDebugPromptsEnabled(config.DEBUG_PROMPTS_ENABLED), nextValue: DEFAULT_DEBUG_PROMPTS_ENABLED },
        { label: "Log path for prompts", previousValue: config.DEBUG_PROMPTS_LOG_PATH, nextValue: DEFAULT_DEBUG_PROMPTS_LOG_PATH },
        { label: "Enable debug commands for tools", previousValue: normalizeDebugToolCommandsEnabled(config.DEBUG_TOOL_COMMANDS_ENABLED), nextValue: DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED },
        { label: "Status changes", previousValue: normalizeDebugStatusChanges(config.DEBUG_STATUS_CHANGES), nextValue: DEFAULT_DEBUG_STATUS_CHANGES },
        { label: "Workflow events", previousValue: normalizeDebugWorkflowEvents(config.DEBUG_WORKFLOW_EVENTS), nextValue: DEFAULT_DEBUG_WORKFLOW_EVENTS },
        { label: "Log on status", previousValue: config.DEBUG_LOG_ON_STATUS, nextValue: DEFAULT_DEBUG_LOG_ON_STATUS },
        { label: "Enabled debug tools", previousValue: String(normalizeDebugEnabledTools(config.DEBUG_ENABLED_TOOLS).length), nextValue: "0" },
        { label: "Enabled debug prompts", previousValue: String(normalizeDebugEnabledPrompts(config.DEBUG_ENABLED_PROMPTS).length), nextValue: "0" },
      ].filter((change) => change.previousValue !== change.nextValue);
      const approved = await confirmResetChanges(
        ctx,
        "Confirm Debug reset",
        resetPreview,
        "Approve restoring the documented default Debug configuration.",
        "Abort the Debug reset and keep the current values.",
      );
      if (!approved) {
        ctx.ui.notify("Aborted Debug reset", "info");
        continue;
      }
      resetDebugConfigToDefaults(config);
      onConfigChange();
      ctx.ui.notify("Restored default Debug configuration", "info");
      continue;
    }
    if (config.DEBUG_ENABLED !== "enable") {
      ctx.ui.notify("Debug rows are locked while Debug is disabled", "info");
      continue;
    }
    if (choice === "debug-prompts-enabled") {
      config.DEBUG_PROMPTS_ENABLED = normalizeDebugPromptsEnabled(
        config.DEBUG_PROMPTS_ENABLED === "enable" ? "disable" : "enable",
      );
      onConfigChange();
      ctx.ui.notify(`Debug prompts ${config.DEBUG_PROMPTS_ENABLED}`, "info");
      continue;
    }
    if (choice === "debug-prompts-log-path") {
      const value = await ctx.ui.input("Log path for prompts", config.DEBUG_PROMPTS_LOG_PATH);
      if (value !== undefined) {
        config.DEBUG_PROMPTS_LOG_PATH = normalizeDebugPromptsLogPath(value);
        onConfigChange();
        ctx.ui.notify(`Debug prompt log path set to ${config.DEBUG_PROMPTS_LOG_PATH}`, "info");
      }
      continue;
    }
    if (choice === "debug-tool-commands-enabled") {
      updateDebugToolCommandsEnabled(
        config.DEBUG_TOOL_COMMANDS_ENABLED === "enable" ? "disable" : "enable",
      );
      continue;
    }
    if (choice === "debug-status-changes") {
      config.DEBUG_STATUS_CHANGES = normalizeDebugStatusChanges(
        config.DEBUG_STATUS_CHANGES === "enable" ? "disable" : "enable",
      );
      onConfigChange();
      ctx.ui.notify(`Debug status-change logging ${config.DEBUG_STATUS_CHANGES}`, "info");
      continue;
    }
    if (choice === "debug-workflow-events") {
      config.DEBUG_WORKFLOW_EVENTS = normalizeDebugWorkflowEvents(
        config.DEBUG_WORKFLOW_EVENTS === "enable" ? "disable" : "enable",
      );
      onConfigChange();
      ctx.ui.notify(`Debug workflow-event logging ${config.DEBUG_WORKFLOW_EVENTS}`, "info");
      continue;
    }
    if (choice === "debug-log-on-status") {
      const selectedStatus = await selectDebugLogOnStatus(ctx, config.DEBUG_LOG_ON_STATUS);
      if (selectedStatus !== undefined) {
        config.DEBUG_LOG_ON_STATUS = selectedStatus;
        onConfigChange();
        ctx.ui.notify(`Debug workflow filter set to ${config.DEBUG_LOG_ON_STATUS}`, "info");
      }
      continue;
    }
    if (choice.startsWith("debug-tool:")) {
      const toolName = choice.slice("debug-tool:".length);
      const enabledTools = new Set(normalizeDebugEnabledTools(config.DEBUG_ENABLED_TOOLS));
      if (enabledTools.has(toolName as PiUsereqStartupToolName)) {
        enabledTools.delete(toolName as PiUsereqStartupToolName);
      } else {
        enabledTools.add(toolName as PiUsereqStartupToolName);
      }
      config.DEBUG_ENABLED_TOOLS = getDebugToolToggleNames().filter((name) => enabledTools.has(name));
      onConfigChange();
      ctx.ui.notify(
        `${enabledTools.has(toolName as PiUsereqStartupToolName) ? "Enabled" : "Disabled"} debug logging for ${toolName}`,
        "info",
      );
      continue;
    }
    if (choice.startsWith("debug-prompt:")) {
      const promptName = choice.slice("debug-prompt:".length);
      const enabledPrompts = new Set(normalizeDebugEnabledPrompts(config.DEBUG_ENABLED_PROMPTS));
      if (enabledPrompts.has(promptName as (typeof DEBUG_PROMPT_NAMES)[number])) {
        enabledPrompts.delete(promptName as (typeof DEBUG_PROMPT_NAMES)[number]);
      } else {
        enabledPrompts.add(promptName as (typeof DEBUG_PROMPT_NAMES)[number]);
      }
      config.DEBUG_ENABLED_PROMPTS = DEBUG_PROMPT_NAMES.filter((name) => enabledPrompts.has(name));
      onConfigChange();
      ctx.ui.notify(
        `${enabledPrompts.has(promptName as (typeof DEBUG_PROMPT_NAMES)[number]) ? "Enabled" : "Disabled"} debug logging for ${promptName}`,
        "info",
      );
    }
  }
}

/**
 * @brief Represents one persisted boolean notification-setting key.
 * @details Restricts menu toggles to the global enable flags and completed/interrupted/failed event toggles used by command-notify, sound, and Pushover configuration. Compile-time only and introduces no runtime cost.
 */
type PiNotifyBooleanConfigKey =
  | "notify-enabled"
  | "notify-on-completed"
  | "notify-on-interrupted"
  | "notify-on-failed"
  | "notify-sound-on-completed"
  | "notify-sound-on-interrupted"
  | "notify-sound-on-failed"
  | "notify-pushover-enabled"
  | "notify-pushover-on-completed"
  | "notify-pushover-on-interrupted"
  | "notify-pushover-on-failed";

/**
 * @brief Represents one persisted boolean notification event-toggle key.
 * @details Restricts shared event-submenu mutation helpers to completed/interrupted/failed toggles and excludes global enable flags. Compile-time only and introduces no runtime cost.
 */
type PiNotifyEventBooleanConfigKey = Exclude<
  PiNotifyBooleanConfigKey,
  "notify-enabled" | "notify-pushover-enabled"
>;

/**
 * @brief Represents one shared prompt-end event identifier used by notification menus.
 * @details Restricts event-submenu rendering to the canonical completed/interrupted/failed domain shared by command-notify, sound, and Pushover routing. Compile-time only and introduces no runtime cost.
 */
type PiNotifyEventId = "completed" | "interrupted" | "failed";

/**
 * @brief Describes one shared prompt-end event row rendered inside notification event submenus.
 * @details Binds one canonical event identifier to the human-readable label and terminal-outcome description reused across command-notify, sound, and Pushover event menus. The interface is compile-time only and introduces no runtime cost.
 */
interface PiNotifyEventRowDefinition {
  eventId: PiNotifyEventId;
  label: string;
  description: string;
}

/**
 * @brief Describes one notification-system event submenu contract.
 * @details Binds the top-level launcher row, submenu title, toast prefix, and completed/interrupted/failed config keys for one notification transport. The interface is compile-time only and introduces no runtime cost.
 */
interface PiNotifyEventMenuDefinition {
  topLevelId: string;
  topLevelLabel: string;
  submenuTitle: string;
  systemLabel: string;
  keys: Record<PiNotifyEventId, PiNotifyEventBooleanConfigKey>;
}

/**
 * @brief Flips one persisted boolean notification setting.
 * @details Negates the selected configuration flag in place and returns the resulting boolean value so callers can emit deterministic UI feedback. Runtime is O(1). Side effect: mutates `config`.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @param[in] key {PiNotifyBooleanConfigKey} Boolean configuration key to toggle.
 * @return {boolean} Next enabled state.
 */
function togglePiNotifyFlag(config: UseReqConfig, key: PiNotifyBooleanConfigKey): boolean {
  config[key] = !config[key];
  return config[key];
}

/**
 * @brief Restores notification-related settings to their documented defaults.
 * @details Copies the command-notify, sound, and Pushover configuration subtree from a fresh default config into the supplied mutable project config. Runtime is O(1). Side effect: mutates `config`.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @return {void} No return value.
 * @satisfies REQ-174, REQ-178, REQ-184, REQ-195, REQ-196
 */
function resetPiNotifyConfigToDefaults(config: UseReqConfig): void {
  const defaults = getDefaultConfig("");
  config["notify-enabled"] = defaults["notify-enabled"];
  config["notify-on-completed"] = defaults["notify-on-completed"];
  config["notify-on-interrupted"] = defaults["notify-on-interrupted"];
  config["notify-on-failed"] = defaults["notify-on-failed"];
  config["notify-sound"] = defaults["notify-sound"];
  config["notify-sound-on-completed"] = defaults["notify-sound-on-completed"];
  config["notify-sound-on-interrupted"] = defaults["notify-sound-on-interrupted"];
  config["notify-sound-on-failed"] = defaults["notify-sound-on-failed"];
  config["notify-sound-toggle-shortcut"] = defaults["notify-sound-toggle-shortcut"];
  config["notify-pushover-enabled"] = defaults["notify-pushover-enabled"];
  config["notify-pushover-on-completed"] = defaults["notify-pushover-on-completed"];
  config["notify-pushover-on-interrupted"] = defaults["notify-pushover-on-interrupted"];
  config["notify-pushover-on-failed"] = defaults["notify-pushover-on-failed"];
  config["notify-pushover-user-key"] = defaults["notify-pushover-user-key"];
  config["notify-pushover-api-token"] = defaults["notify-pushover-api-token"];
  config["notify-pushover-priority"] = defaults["notify-pushover-priority"];
  config["notify-pushover-title"] = defaults["notify-pushover-title"];
  config["notify-pushover-text"] = defaults["notify-pushover-text"];
  config.PI_NOTIFY_CMD = defaults.PI_NOTIFY_CMD;
  config.PI_NOTIFY_SOUND_LOW_CMD = defaults.PI_NOTIFY_SOUND_LOW_CMD;
  config.PI_NOTIFY_SOUND_MID_CMD = defaults.PI_NOTIFY_SOUND_MID_CMD;
  config.PI_NOTIFY_SOUND_HIGH_CMD = defaults.PI_NOTIFY_SOUND_HIGH_CMD;
}

/**
 * @brief Formats one persisted Pushover priority for menu display.
 * @details Maps the canonical `0|1` priority domain to deterministic `Normal|High` labels reused by the Pushover configuration UI. Runtime is O(1). No external state is mutated.
 * @param[in] priority {PiNotifyPushoverPriority} Persisted Pushover priority.
 * @return {string} Menu-display label.
 * @satisfies REQ-172
 */
function formatPiNotifyPushoverPriority(priority: PiNotifyPushoverPriority): string {
  return priority === 1 ? "High" : "Normal";
}

/**
 * @brief Defines the shared prompt-end event rows reused across notification submenus.
 * @details Encodes the human-readable completed/interrupted/failed labels and terminal-state descriptions required by the command-notify, sound, and Pushover event menus. Access complexity is O(1).
 * @satisfies REQ-188, REQ-198
 */
const PI_NOTIFY_EVENT_ROW_DEFINITIONS: PiNotifyEventRowDefinition[] = [
  {
    eventId: "completed",
    label: "Prompt completed",
    description: "Toggle delivery when the prompt finishes without interruption or failure.",
  },
  {
    eventId: "interrupted",
    label: "Prompt interrupted",
    description: "Toggle delivery when the prompt finishes with assistant stopReason `aborted`.",
  },
  {
    eventId: "failed",
    label: "Prompt failed",
    description: "Toggle delivery when the prompt finishes with assistant stopReason `error`.",
  },
];

/**
 * @brief Defines the shared event-submenu contracts for command-notify, sound, and Pushover.
 * @details Binds each notification transport to its top-level launcher row, submenu title, toast prefix, and completed/interrupted/failed config-key set. Access complexity is O(1).
 * @satisfies REQ-174, REQ-178, REQ-184, REQ-198
 */
const PI_NOTIFY_EVENT_MENU_DEFINITIONS: Record<
  "notification" | "sound" | "pushover",
  PiNotifyEventMenuDefinition
> = {
  notification: {
    topLevelId: "notification-events",
    topLevelLabel: "Notification events",
    submenuTitle: "Notification events",
    systemLabel: "Notification",
    keys: {
      completed: "notify-on-completed",
      interrupted: "notify-on-interrupted",
      failed: "notify-on-failed",
    },
  },
  sound: {
    topLevelId: "sound-events",
    topLevelLabel: "Sound events",
    submenuTitle: "Sound events",
    systemLabel: "Sound",
    keys: {
      completed: "notify-sound-on-completed",
      interrupted: "notify-sound-on-interrupted",
      failed: "notify-sound-on-failed",
    },
  },
  pushover: {
    topLevelId: "pushover-events",
    topLevelLabel: "Pushover events",
    submenuTitle: "Pushover events",
    systemLabel: "Pushover",
    keys: {
      completed: "notify-pushover-on-completed",
      interrupted: "notify-pushover-on-interrupted",
      failed: "notify-pushover-on-failed",
    },
  },
};

/**
 * @brief Defines the canonical label used for persisted boot-sound menu rows.
 * @details Reuses one shared string literal across notification menu rows, selectors, reset previews, and tests so the persisted boot-sound terminology remains stable. Access complexity is O(1).
 * @satisfies REQ-149, REQ-179
 */
const PI_NOTIFY_BOOT_SOUND_LABEL = "Enable sound (boot value)";

/**
 * @brief Formats the top-level summary value for one notification event submenu.
 * @details Counts enabled completed/interrupted/failed toggles for the selected transport and renders the result as `n/3 on` for right-aligned menu display. Runtime is O(1). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] eventMenu {PiNotifyEventMenuDefinition} Notification-system event submenu contract.
 * @return {string} Compact enabled-toggle summary.
 * @satisfies REQ-198
 */
function formatPiNotifyEventMenuSummary(
  config: UseReqConfig,
  eventMenu: PiNotifyEventMenuDefinition,
): string {
  const enabledCount = PI_NOTIFY_EVENT_ROW_DEFINITIONS.filter(
    (row) => config[eventMenu.keys[row.eventId]] === true,
  ).length;
  return `${enabledCount}/3 on`;
}

/**
 * @brief Builds the top-level launcher row for one notification event submenu.
 * @details Reuses the shared completed/interrupted/failed summary renderer so the `Notifications` menu can expose dedicated event editors for command-notify, sound, and Pushover in a uniform shape. Runtime is O(1). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] eventMenu {PiNotifyEventMenuDefinition} Notification-system event submenu contract.
 * @return {PiUsereqSettingsMenuChoice} Launcher row for the selected event submenu.
 * @satisfies REQ-181, REQ-183, REQ-165, REQ-198
 */
function buildPiNotifyEventLauncherChoice(
  config: UseReqConfig,
  eventMenu: PiNotifyEventMenuDefinition,
): PiUsereqSettingsMenuChoice {
  return {
    id: eventMenu.topLevelId,
    label: eventMenu.topLevelLabel,
    value: formatPiNotifyEventMenuSummary(config, eventMenu),
    description: `Open the ${eventMenu.submenuTitle} submenu for shared prompt-end delivery events.`,
  };
}

/**
 * @brief Builds the shared settings-menu choices for one notification event submenu.
 * @details Serializes completed/interrupted/failed rows with right-aligned `on|off` values, then appends a value-less `Reset defaults` row for submenu-scoped mutation control. Runtime is O(1). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] eventMenu {PiNotifyEventMenuDefinition} Notification-system event submenu contract.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered event-submenu choice vector.
 * @satisfies REQ-188, REQ-193, REQ-198
 */
function buildPiNotifyEventMenuChoices(
  config: UseReqConfig,
  eventMenu: PiNotifyEventMenuDefinition,
): PiUsereqSettingsMenuChoice[] {
  return [
    ...PI_NOTIFY_EVENT_ROW_DEFINITIONS.map((row) => ({
      id: eventMenu.keys[row.eventId],
      label: row.label,
      value: config[eventMenu.keys[row.eventId]] ? "on" : "off",
      values: ["on", "off"],
      description: `${eventMenu.systemLabel}: ${row.description}`,
    })),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: `Restore the documented default ${eventMenu.systemLabel.toLowerCase()} event toggles.`,
    }),
  ];
}

/**
 * @brief Restores one notification event submenu to its documented defaults.
 * @details Copies only the completed/interrupted/failed toggles referenced by the supplied submenu contract from a fresh default config into the mutable project config. Runtime is O(1). Side effect: mutates `config`.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @param[in] eventMenu {PiNotifyEventMenuDefinition} Notification-system event submenu contract.
 * @return {void} No return value.
 * @satisfies REQ-174, REQ-178, REQ-184, REQ-195
 */
function resetPiNotifyEventMenuToDefaults(
  config: UseReqConfig,
  eventMenu: PiNotifyEventMenuDefinition,
): void {
  const defaults = getDefaultConfig("");
  for (const key of Object.values(eventMenu.keys) as PiNotifyEventBooleanConfigKey[]) {
    config[key] = defaults[key];
  }
}

/**
 * @brief Resolves the human-readable event label for one event-toggle config key.
 * @details Matches the supplied config key against the submenu contract and returns the corresponding completed/interrupted/failed menu label for deterministic notification toasts. Runtime is O(1). No external state is mutated.
 * @param[in] key {PiNotifyEventBooleanConfigKey} Event-toggle configuration key.
 * @param[in] eventMenu {PiNotifyEventMenuDefinition} Notification-system event submenu contract.
 * @return {string} Human-readable event label.
 * @satisfies REQ-188, REQ-198
 */
function resolvePiNotifyEventLabel(
  key: PiNotifyEventBooleanConfigKey,
  eventMenu: PiNotifyEventMenuDefinition,
): string {
  return PI_NOTIFY_EVENT_ROW_DEFINITIONS.find(
    (row) => eventMenu.keys[row.eventId] === key,
  )?.label ?? key;
}

/**
 * @brief Runs one dedicated notification event submenu.
 * @details Reuses the shared settings-menu renderer to toggle completed/interrupted/failed delivery flags, preserve row focus, and apply submenu-scoped reset semantics for command-notify, sound, or Pushover events. Runtime depends on user interaction count. Side effects include UI updates and config mutation.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @param[in] eventMenu {PiNotifyEventMenuDefinition} Notification-system event submenu contract.
 * @return {Promise<void>} Promise resolved when the submenu closes.
 * @satisfies REQ-188, REQ-192, REQ-193, REQ-195, REQ-198
 */
async function configurePiNotifyEventMenu(
  ctx: ExtensionCommandContext,
  config: UseReqConfig,
  eventMenu: PiNotifyEventMenuDefinition,
  onConfigChange: () => void,
): Promise<void> {
  let focusedChoiceId: string | undefined;
  while (true) {
    const choice = await showPiUsereqSettingsMenu(
      ctx,
      eventMenu.submenuTitle,
      buildPiNotifyEventMenuChoices(config, eventMenu),
      {
        initialSelectedId: focusedChoiceId,
        getChoices: () => buildPiNotifyEventMenuChoices(config, eventMenu),
        onChange: (choiceId, newValue) => {
          const enabled = newValue === "on";
          config[choiceId as PiNotifyEventBooleanConfigKey] = enabled;
          onConfigChange();
          const eventLabel = resolvePiNotifyEventLabel(
            choiceId as PiNotifyEventBooleanConfigKey,
            eventMenu,
          );
          ctx.ui.notify(
            `${eventMenu.systemLabel} ${eventLabel} ${enabled ? "enabled" : "disabled"}`,
            "info",
          );
        },
      },
    );
    if (!choice) {
      return;
    }
    focusedChoiceId = choice;
    if (choice === "reset-defaults") {
      const defaults = getDefaultConfig("");
      const resetPreview = PI_NOTIFY_EVENT_ROW_DEFINITIONS
        .map((row) => ({
          label: row.label,
          previousValue: config[eventMenu.keys[row.eventId]] ? "on" : "off",
          nextValue: defaults[eventMenu.keys[row.eventId]] ? "on" : "off",
        }))
        .filter((change) => change.previousValue !== change.nextValue);
      const approved = await confirmResetChanges(
        ctx,
        `Confirm ${eventMenu.systemLabel} event reset`,
        resetPreview,
        `Approve restoring default ${eventMenu.systemLabel.toLowerCase()} event toggles.`,
        `Abort the ${eventMenu.systemLabel.toLowerCase()} event reset and keep the current values.`,
      );
      if (!approved) {
        ctx.ui.notify(`Aborted ${eventMenu.systemLabel.toLowerCase()} event reset`, "info");
        continue;
      }
      resetPiNotifyEventMenuToDefaults(config, eventMenu);
      onConfigChange();
      ctx.ui.notify(
        `Restored default ${eventMenu.systemLabel.toLowerCase()} events`,
        "info",
      );
      continue;
    }
    const enabled = togglePiNotifyFlag(
      config,
      choice as PiNotifyEventBooleanConfigKey,
    );
    onConfigChange();
    const eventLabel = resolvePiNotifyEventLabel(
      choice as PiNotifyEventBooleanConfigKey,
      eventMenu,
    );
    ctx.ui.notify(
      `${eventMenu.systemLabel} ${eventLabel} ${enabled ? "enabled" : "disabled"}`,
      "info",
    );
  }
}

/**
 * @brief Builds the direct Pushover rows rendered inside `Notifications`.
 * @details Serializes the global enable flag, shared-event submenu launcher, priority, title, text, and credential rows into right-valued menu items appended after the sound-command rows, dims and disables the enable row until both credentials are populated, renders the locked value as `configure user/token keys first`, and escapes control characters for the single-line `Pushover text` value. Runtime is O(n) in the rendered text-template length. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered direct Pushover rows.
 * @satisfies REQ-163, REQ-165, REQ-172, REQ-184, REQ-185, REQ-198, REQ-234, REQ-235, REQ-443, REQ-444, REQ-446
 */
function buildPiNotifyPushoverRows(config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  const pushoverCredentialsReady = hasPiNotifyPushoverCredentials(config);
  return [
    {
      id: "notify-pushover-enabled",
      label: "Enable pushover",
      labelTone: pushoverCredentialsReady ? undefined : "dim",
      value: pushoverCredentialsReady ? formatPiNotifyPushoverStatus(config) : "configure user/token keys first",
      valueTone: pushoverCredentialsReady ? undefined : "dim",
      values: ["on", "off"],
      disabled: !pushoverCredentialsReady,
      description: pushoverCredentialsReady
        ? "Enable or disable all Pushover delivery globally."
        : "Populate both Pushover credential fields to unlock global Pushover enablement.",
    },
    buildPiNotifyEventLauncherChoice(
      config,
      PI_NOTIFY_EVENT_MENU_DEFINITIONS.pushover,
    ),
    {
      id: "notify-pushover-priority",
      label: "Pushover priority",
      value: formatPiNotifyPushoverPriority(config["notify-pushover-priority"]),
      description: "Select whether outbound Pushover messages use Normal or High priority.",
    },
    {
      id: "notify-pushover-title",
      label: "Pushover title",
      value: config["notify-pushover-title"],
      description: "Edit the title template used for outbound Pushover messages.",
    },
    {
      id: "notify-pushover-text",
      label: "Pushover text",
      value: formatPiNotifyControlSequenceText(config["notify-pushover-text"]),
      description: "Edit the text template used for outbound Pushover messages. Tokens: %%PROMT%% %%BASE%% %%TIME%% %%ARGS%% %%OUTPUT%% %%RESULT%%.",
    },
    {
      id: "notify-pushover-user-key",
      label: "Pushover User Key/Delivery Group Key",
      value: config["notify-pushover-user-key"] || "(empty)",
      description: "Edit the Pushover user key or delivery group key used for outbound requests.",
    },
    {
      id: "notify-pushover-api-token",
      label: "Pushover Token/API Token Key",
      value: config["notify-pushover-api-token"] || "(empty)",
      description: "Edit the Pushover application token used for outbound requests.",
    },
  ];
}

/**
 * @brief Opens the shared settings-menu selector for Pushover priority.
 * @details Reuses the pi-usereq settings-menu renderer so Pushover priority selection remains stylistically aligned with the notification menus and appends a value-less subtree-local `Reset defaults` row. Runtime depends on user interaction count. Side effects are limited to transient custom-UI rendering.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in] currentPriority {PiNotifyPushoverPriority} Persisted priority value.
 * @return {Promise<PiNotifyPushoverPriority | "reset-defaults" | undefined>} Selected priority, reset action, or `undefined` when cancelled.
 * @satisfies REQ-172, REQ-192
 */
async function selectPiNotifyPushoverPriority(
  ctx: ExtensionCommandContext,
  currentPriority: PiNotifyPushoverPriority,
): Promise<PiNotifyPushoverPriority | "reset-defaults" | undefined> {
  const choice = await showPiUsereqSettingsMenu(ctx, "Pushover priority", [
    {
      id: "0",
      label: "Normal",
      value: currentPriority === 0 ? "selected" : "",
      description: "Send outbound Pushover messages with normal priority `0`.",
    },
    {
      id: "1",
      label: "High",
      value: currentPriority === 1 ? "selected" : "",
      description: "Send outbound Pushover messages with high priority `1`.",
    },
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented default Pushover priority.",
    }),
  ], { initialSelectedId: String(currentPriority) });
  if (!choice) {
    return undefined;
  }
  if (choice === "reset-defaults") {
    return "reset-defaults";
  }
  return normalizePiNotifyPushoverPriority(choice);
}

/**
 * @brief Builds the shared settings-menu choices for notification configuration.
 * @details Serializes command-notify, sound, and Pushover blocks with dedicated shared-event submenu launchers so the settings-menu renderer can expose one unified but modular configuration surface, including locked Pushover enablement, persisted boot-sound rows that stay decoupled from the active runtime sound level, and escaped single-line rendering for `Pushover text`. Runtime is O(n) in the longest rendered command or text field. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered notification-menu choice vector.
 * @satisfies REQ-137, REQ-149, REQ-150, REQ-151, REQ-152, REQ-163, REQ-164, REQ-165, REQ-172, REQ-179, REQ-181, REQ-183, REQ-188, REQ-193, REQ-198, REQ-234, REQ-235, REQ-289
 */
function buildPiNotifyMenuChoices(config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  return [
    {
      id: "notify-enabled",
      label: "Enable notification",
      value: formatPiNotifyStatus(config),
      values: ["on", "off"],
      description: "Enable or disable command-notify delivery globally.",
    },
    buildPiNotifyEventLauncherChoice(
      config,
      PI_NOTIFY_EVENT_MENU_DEFINITIONS.notification,
    ),
    {
      id: "notify-command",
      label: "Notify command",
      value: config.PI_NOTIFY_CMD,
      description: "Edit the shell command used for command-notify delivery.",
    },
    {
      id: "selected-sound-command",
      label: PI_NOTIFY_BOOT_SOUND_LABEL,
      value: config["notify-sound"],
      description: "Edit the persisted boot sound level without changing the active runtime sound level.",
    },
    buildPiNotifyEventLauncherChoice(
      config,
      PI_NOTIFY_EVENT_MENU_DEFINITIONS.sound,
    ),
    {
      id: "sound-toggle-hotkey-bind",
      label: "Sound toggle hotkey bind",
      value: config["notify-sound-toggle-shortcut"],
      description: "Edit the keyboard shortcut that cycles the active runtime sound level.",
    },
    {
      id: "sound-command-low",
      label: "Sound command (low vol.)",
      value: config.PI_NOTIFY_SOUND_LOW_CMD,
      description: "Edit the shell command used when the active runtime sound level is `low`.",
    },
    {
      id: "sound-command-mid",
      label: "Sound command (mid vol.)",
      value: config.PI_NOTIFY_SOUND_MID_CMD,
      description: "Edit the shell command used when the active runtime sound level is `mid`.",
    },
    {
      id: "sound-command-high",
      label: "Sound command (high vol.)",
      value: config.PI_NOTIFY_SOUND_HIGH_CMD,
      description: "Edit the shell command used when the active runtime sound level is `high`.",
    },
    ...buildPiNotifyPushoverRows(config),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented notification defaults for command-notify, sound, and Pushover settings.",
    }),
  ];
}

/**
 * @brief Opens the shared settings-menu selector for the persisted boot sound level.
 * @details Reuses the pi-usereq settings-menu renderer so boot-sound selection remains stylistically aligned with the notification menu, keeps the active runtime sound level unchanged, and appends a value-less subtree-local `Reset defaults` row. Runtime depends on user interaction count. Side effects are limited to transient custom-UI rendering.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in] currentLevel {PiNotifySoundLevel} Persisted boot sound level.
 * @return {Promise<PiNotifySoundLevel | "reset-defaults" | undefined>} Selected boot sound level, reset action, or `undefined` when cancelled.
 * @satisfies REQ-131, REQ-179, REQ-192, REQ-289
 */
async function selectPiNotifySoundLevel(
  ctx: ExtensionCommandContext,
  currentLevel: PiNotifySoundLevel,
): Promise<PiNotifySoundLevel | "reset-defaults" | undefined> {
  const choice = await showPiUsereqSettingsMenu(ctx, PI_NOTIFY_BOOT_SOUND_LABEL, [
    {
      id: "none",
      label: "none",
      value: currentLevel === "none" ? "selected" : "",
      description: "Persist `none` as the boot sound level loaded during the next session start.",
    },
    {
      id: "low",
      label: "low",
      value: currentLevel === "low" ? "selected" : "",
      description: "Persist `low` as the boot sound level loaded during the next session start.",
    },
    {
      id: "mid",
      label: "mid",
      value: currentLevel === "mid" ? "selected" : "",
      description: "Persist `mid` as the boot sound level loaded during the next session start.",
    },
    {
      id: "high",
      label: "high",
      value: currentLevel === "high" ? "selected" : "",
      description: "Persist `high` as the boot sound level loaded during the next session start.",
    },
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented default boot sound level.",
    }),
  ], { initialSelectedId: currentLevel });
  if (!choice) {
    return undefined;
  }
  if (choice === "reset-defaults") {
    return "reset-defaults";
  }
  return choice as PiNotifySoundLevel;
}

/**
 * @brief Runs the interactive notification-configuration menu.
 * @details Exposes command-notify, sound, and Pushover controls through the shared settings-menu renderer, persists every notification subtree mutation into global configuration, delegates completed/interrupted/failed toggles to dedicated event submenus, preserves boot-sound edits without altering the active runtime sound level, keeps `Enable pushover` locked until both credentials are populated, decodes escaped control-sequence input for `Pushover text`, and preserves row focus across menu re-renders. Runtime depends on user interaction count. Side effects include UI updates and config mutation.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @return {Promise<boolean>} `true` when the sound-toggle shortcut changed.
 * @satisfies REQ-131, REQ-133, REQ-134, REQ-137, REQ-163, REQ-164, REQ-165, REQ-172, REQ-179, REQ-181, REQ-183, REQ-184, REQ-188, REQ-192, REQ-193, REQ-195, REQ-196, REQ-198, REQ-234, REQ-235, REQ-288, REQ-289
 */
async function configurePiNotifyMenu(
  ctx: ExtensionCommandContext,
  config: UseReqConfig,
  onConfigChange: () => void,
): Promise<boolean> {
  const originalShortcut = config["notify-sound-toggle-shortcut"];
  let focusedChoiceId: string | undefined;
  while (true) {
    const choice = await showPiUsereqSettingsMenu(
      ctx,
      "Notifications",
      buildPiNotifyMenuChoices(config),
      {
        initialSelectedId: focusedChoiceId,
        getChoices: () => buildPiNotifyMenuChoices(config),
        onChange: (choiceId, newValue) => {
          if (choiceId === "notify-enabled" || choiceId === "notify-pushover-enabled") {
            if (choiceId === "notify-pushover-enabled" && !hasPiNotifyPushoverCredentials(config)) {
              config["notify-pushover-enabled"] = false;
              ctx.ui.notify("Populate both Pushover credential fields before enabling Pushover", "info");
              return;
            }
            const enabled = newValue === "on";
            config[choiceId as PiNotifyBooleanConfigKey] = enabled;
            onConfigChange();
            const labelMap: Record<string, string> = {
              "notify-enabled": "Notification",
              "notify-pushover-enabled": "Pushover",
            };
            ctx.ui.notify(`${labelMap[choiceId]} ${enabled ? "enabled" : "disabled"}`, "info");
          }
        },
      },
    );
    if (!choice) {
      return config["notify-sound-toggle-shortcut"] !== originalShortcut;
    }
    focusedChoiceId = choice;
    if (choice === "notify-enabled" || choice === "notify-pushover-enabled") {
      if (choice === "notify-pushover-enabled" && !hasPiNotifyPushoverCredentials(config)) {
        config["notify-pushover-enabled"] = false;
        ctx.ui.notify("Populate both Pushover credential fields before enabling Pushover", "info");
        continue;
      }
      const enabled = togglePiNotifyFlag(config, choice as PiNotifyBooleanConfigKey);
      onConfigChange();
      const labelMap: Record<string, string> = {
        "notify-enabled": "Notification",
        "notify-pushover-enabled": "Pushover",
      };
      ctx.ui.notify(`${labelMap[choice]} ${enabled ? "enabled" : "disabled"}`, "info");
      continue;
    }
    if (choice === PI_NOTIFY_EVENT_MENU_DEFINITIONS.notification.topLevelId) {
      await configurePiNotifyEventMenu(
        ctx,
        config,
        PI_NOTIFY_EVENT_MENU_DEFINITIONS.notification,
        onConfigChange,
      );
      continue;
    }
    if (choice === PI_NOTIFY_EVENT_MENU_DEFINITIONS.sound.topLevelId) {
      await configurePiNotifyEventMenu(
        ctx,
        config,
        PI_NOTIFY_EVENT_MENU_DEFINITIONS.sound,
        onConfigChange,
      );
      continue;
    }
    if (choice === PI_NOTIFY_EVENT_MENU_DEFINITIONS.pushover.topLevelId) {
      await configurePiNotifyEventMenu(
        ctx,
        config,
        PI_NOTIFY_EVENT_MENU_DEFINITIONS.pushover,
        onConfigChange,
      );
      continue;
    }
    if (choice === "notify-command") {
      const value = await ctx.ui.input("Notify command", config.PI_NOTIFY_CMD);
      if (value !== undefined) {
        config.PI_NOTIFY_CMD = normalizePiNotifyCommand(value, DEFAULT_PI_NOTIFY_CMD);
        onConfigChange();
        ctx.ui.notify("Updated notify command", "info");
      }
      continue;
    }
    if (choice === "selected-sound-command") {
      const nextLevel = await selectPiNotifySoundLevel(ctx, config["notify-sound"]);
      if (nextLevel === "reset-defaults") {
        const defaultSoundLevel = getDefaultConfig("")["notify-sound"];
        const approved = await confirmResetChanges(
          ctx,
          "Confirm sound reset",
          [{ label: PI_NOTIFY_BOOT_SOUND_LABEL, previousValue: config["notify-sound"], nextValue: defaultSoundLevel }]
            .filter((change) => change.previousValue !== change.nextValue),
          "Approve restoring the documented default boot sound level.",
          "Abort the boot sound reset and keep the current value.",
        );
        if (!approved) {
          ctx.ui.notify("Aborted boot sound reset", "info");
        } else {
          config["notify-sound"] = defaultSoundLevel;
          onConfigChange();
          ctx.ui.notify("Restored default boot sound level; active runtime sound is unchanged", "info");
        }
      } else if (nextLevel !== undefined) {
        config["notify-sound"] = nextLevel;
        onConfigChange();
        ctx.ui.notify(`Stored ${PI_NOTIFY_BOOT_SOUND_LABEL.toLowerCase()} as ${nextLevel}; active runtime sound is unchanged`, "info");
      }
      continue;
    }
    if (choice === "sound-toggle-hotkey-bind") {
      const value = await ctx.ui.input(
        "Sound toggle hotkey bind",
        config["notify-sound-toggle-shortcut"],
      );
      if (value?.trim()) {
        config["notify-sound-toggle-shortcut"] = value.trim();
        onConfigChange();
        ctx.ui.notify(
          `Sound toggle hotkey bind set to ${config["notify-sound-toggle-shortcut"]}`,
          "info",
        );
      }
      continue;
    }
    if (choice === "sound-command-low") {
      const value = await ctx.ui.input("Sound command (low vol.)", config.PI_NOTIFY_SOUND_LOW_CMD);
      if (value !== undefined) {
        config.PI_NOTIFY_SOUND_LOW_CMD = normalizePiNotifyCommand(
          value,
          DEFAULT_PI_NOTIFY_SOUND_LOW_CMD,
        );
        onConfigChange();
        ctx.ui.notify("Updated sound command (low vol.)", "info");
      }
      continue;
    }
    if (choice === "sound-command-mid") {
      const value = await ctx.ui.input("Sound command (mid vol.)", config.PI_NOTIFY_SOUND_MID_CMD);
      if (value !== undefined) {
        config.PI_NOTIFY_SOUND_MID_CMD = normalizePiNotifyCommand(
          value,
          DEFAULT_PI_NOTIFY_SOUND_MID_CMD,
        );
        onConfigChange();
        ctx.ui.notify("Updated sound command (mid vol.)", "info");
      }
      continue;
    }
    if (choice === "sound-command-high") {
      const value = await ctx.ui.input("Sound command (high vol.)", config.PI_NOTIFY_SOUND_HIGH_CMD);
      if (value !== undefined) {
        config.PI_NOTIFY_SOUND_HIGH_CMD = normalizePiNotifyCommand(
          value,
          DEFAULT_PI_NOTIFY_SOUND_HIGH_CMD,
        );
        onConfigChange();
        ctx.ui.notify("Updated sound command (high vol.)", "info");
      }
      continue;
    }
    if (choice === "notify-pushover-priority") {
      const nextPriority = await selectPiNotifyPushoverPriority(ctx, config["notify-pushover-priority"]);
      if (nextPriority === "reset-defaults") {
        const defaultPriority = getDefaultConfig("")["notify-pushover-priority"];
        const approved = await confirmResetChanges(
          ctx,
          "Confirm Pushover priority reset",
          [{
            label: "Pushover priority",
            previousValue: formatPiNotifyPushoverPriority(config["notify-pushover-priority"]),
            nextValue: formatPiNotifyPushoverPriority(defaultPriority),
          }].filter((change) => change.previousValue !== change.nextValue),
          "Approve restoring the documented default Pushover priority.",
          "Abort the Pushover priority reset and keep the current value.",
        );
        if (!approved) {
          ctx.ui.notify("Aborted Pushover priority reset", "info");
        } else {
          config["notify-pushover-priority"] = defaultPriority;
          onConfigChange();
          ctx.ui.notify("Restored default Pushover priority", "info");
        }
      } else if (nextPriority !== undefined) {
        config["notify-pushover-priority"] = nextPriority;
        onConfigChange();
        ctx.ui.notify(`Pushover priority set to ${formatPiNotifyPushoverPriority(nextPriority)}`, "info");
      }
      continue;
    }
    if (choice === "notify-pushover-title") {
      const value = await ctx.ui.input("Pushover title", config["notify-pushover-title"]);
      if (value !== undefined) {
        config["notify-pushover-title"] = normalizePiNotifyTemplateValue(
          value,
          DEFAULT_PI_NOTIFY_PUSHOVER_TITLE,
        );
        onConfigChange();
        ctx.ui.notify("Updated Pushover title", "info");
      }
      continue;
    }
    if (choice === "notify-pushover-text") {
      const value = await ctx.ui.input(
        "Pushover text",
        formatPiNotifyControlSequenceText(config["notify-pushover-text"]),
      );
      if (value !== undefined) {
        config["notify-pushover-text"] = normalizePiNotifyTemplateValue(
          parsePiNotifyControlSequenceText(value),
          DEFAULT_PI_NOTIFY_PUSHOVER_TEXT,
        );
        onConfigChange();
        ctx.ui.notify("Updated Pushover text", "info");
      }
      continue;
    }
    if (choice === "notify-pushover-user-key") {
      const value = await ctx.ui.input(
        "Pushover User Key/Delivery Group Key",
        config["notify-pushover-user-key"],
      );
      if (value !== undefined) {
        config["notify-pushover-user-key"] = normalizePiNotifyPushoverCredential(value);
        if (!hasPiNotifyPushoverCredentials(config)) {
          config["notify-pushover-enabled"] = false;
        }
        onConfigChange();
        ctx.ui.notify("Updated Pushover user key", "info");
      }
      continue;
    }
    if (choice === "notify-pushover-api-token") {
      const value = await ctx.ui.input(
        "Pushover Token/API Token Key",
        config["notify-pushover-api-token"],
      );
      if (value !== undefined) {
        config["notify-pushover-api-token"] = normalizePiNotifyPushoverCredential(value);
        if (!hasPiNotifyPushoverCredentials(config)) {
          config["notify-pushover-enabled"] = false;
        }
        onConfigChange();
        ctx.ui.notify("Updated Pushover API token", "info");
      }
      continue;
    }
    if (choice === "reset-defaults") {
      const defaults = getDefaultConfig("");
      const resetPreview: ResetConfirmationChange[] = [
        { label: "Enable notification", previousValue: formatPiNotifyStatus(config), nextValue: formatPiNotifyStatus(defaults) },
        { label: PI_NOTIFY_BOOT_SOUND_LABEL, previousValue: config["notify-sound"], nextValue: defaults["notify-sound"] },
        { label: "Sound toggle hotkey bind", previousValue: config["notify-sound-toggle-shortcut"], nextValue: defaults["notify-sound-toggle-shortcut"] },
        { label: "Notify command", previousValue: config.PI_NOTIFY_CMD, nextValue: defaults.PI_NOTIFY_CMD },
        { label: "Sound command (low vol.)", previousValue: config.PI_NOTIFY_SOUND_LOW_CMD, nextValue: defaults.PI_NOTIFY_SOUND_LOW_CMD },
        { label: "Sound command (mid vol.)", previousValue: config.PI_NOTIFY_SOUND_MID_CMD, nextValue: defaults.PI_NOTIFY_SOUND_MID_CMD },
        { label: "Sound command (high vol.)", previousValue: config.PI_NOTIFY_SOUND_HIGH_CMD, nextValue: defaults.PI_NOTIFY_SOUND_HIGH_CMD },
        { label: "Enable pushover", previousValue: formatPiNotifyPushoverStatus(config), nextValue: formatPiNotifyPushoverStatus(defaults) },
        { label: "Pushover priority", previousValue: formatPiNotifyPushoverPriority(config["notify-pushover-priority"]), nextValue: formatPiNotifyPushoverPriority(defaults["notify-pushover-priority"]) },
        { label: "Pushover title", previousValue: config["notify-pushover-title"], nextValue: defaults["notify-pushover-title"] },
        { label: "Pushover text", previousValue: formatPiNotifyControlSequenceText(config["notify-pushover-text"]), nextValue: formatPiNotifyControlSequenceText(defaults["notify-pushover-text"]) },
        { label: "Pushover User Key/Delivery Group Key", previousValue: config["notify-pushover-user-key"] || "(empty)", nextValue: defaults["notify-pushover-user-key"] || "(empty)" },
        { label: "Pushover Token/API Token Key", previousValue: config["notify-pushover-api-token"] || "(empty)", nextValue: defaults["notify-pushover-api-token"] || "(empty)" },
      ].filter((change) => change.previousValue !== change.nextValue);
      const approved = await confirmResetChanges(
        ctx,
        "Confirm Notifications reset",
        resetPreview,
        "Approve restoring the documented notification defaults.",
        "Abort the notification reset and keep the current values.",
      );
      if (!approved) {
        ctx.ui.notify("Aborted notification reset", "info");
        continue;
      }
      resetPiNotifyConfigToDefaults(config);
      onConfigChange();
      ctx.ui.notify("Restored notification defaults", "info");
      continue;
    }
  }
}

/**
 * @brief Registers the configurable notification-sound shortcut when supported.
 * @details Loads the current effective config, registers one raw pi shortcut when
 * the runtime exposes `registerShortcut(...)`, cycles only the active runtime
 * sound level on invocation, leaves persisted local and global configuration
 * unchanged, refreshes the status bar, and emits one info notification. Runtime is O(1) for registration
 * plus one status update per shortcut use. Side effects include shortcut
 * registration and status updates.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {void} No return value.
 * @satisfies REQ-134, REQ-180, REQ-286, REQ-287
 */
function registerPiNotifyShortcut(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
): void {
  const shortcutRegistrar = pi as ExtensionAPI & PiShortcutRegistrar;
  if (typeof shortcutRegistrar.registerShortcut !== "function") {
    return;
  }
  const config = loadProjectConfig(getProcessCwdSafe());
  shortcutRegistrar.registerShortcut(config["notify-sound-toggle-shortcut"], {
    description: "Cycle pi-usereq notification sound level",
    handler: async (ctx) => {
      const nextRuntimeSoundLevel = cyclePiNotifySoundLevel(
        getPiUsereqRuntimeSoundLevel(statusController),
      );
      setPiUsereqRuntimeSoundLevel(
        statusController,
        nextRuntimeSoundLevel,
        ctx,
      );
      ctx.ui.notify(`pi-usereq sound:${nextRuntimeSoundLevel}`, "info");
    },
  });
}

/**
 * @brief Describes the loosely-typed pi extension API surface required by model re-application.
 * @details Narrows the runtime API to the model appliers and thinking-level probe accessed defensively so legacy hosts and offline harnesses without `setModel`, `setThinkingLevel`, or `getThinkingLevel` degrade to a documented warning instead of a runtime exception. The alias is compile-time only and introduces no runtime cost.
 */
type PromptModelSelectionApiSurface = {
  setModel?: (model: unknown) => unknown;
  setThinkingLevel?: (level: unknown) => unknown;
  getThinkingLevel?: () => unknown;
};

/**
 * @brief Describes the loosely-typed context surface required by model re-application.
 * @details Narrows extension contexts to the active model, thinking level, and model registry probe used to capture the pre-switch selection and to evaluate the duplicate-skip guard after session replacement. The alias is compile-time only and introduces no runtime cost.
 */
type PromptModelSelectionContextSurface = {
  model?: unknown;
  thinkingLevel?: unknown;
  modelRegistry?: { find?: (provider: unknown, modelId: unknown) => unknown };
};

/**
 * @brief Captures the active model provider and identifier from one loosely-typed context model.
 * @details Validates that the runtime model object exposes non-empty string provider and identifier fields and emits the serializable selection fact stored inside the prompt execution plan, returning undefined when the runtime exposes no usable model so preflight capture never throws. Runtime is O(1). No external state is mutated.
 * @param[in] model {unknown} Active runtime model object from `ctx.model`.
 * @return {PromptCommandModelSelection | undefined} Serializable provider plus identifier fact, or undefined when unavailable.
 * @satisfies REQ-366
 */
function resolveCurrentModelSelection(
  model: unknown,
): PromptCommandModelSelection | undefined {
  const candidate = model as { provider?: unknown; id?: unknown } | null | undefined;
  if (candidate === null || candidate === undefined) {
    return undefined;
  }
  if (
    typeof candidate.provider !== "string"
    || typeof candidate.id !== "string"
    || candidate.provider === ""
    || candidate.id === ""
  ) {
    return undefined;
  }
  return { provider: candidate.provider, modelId: candidate.id };
}

/**
 * @brief Captures the active thinking level from the runtime API or fallback context.
 * @details Prefers `pi.getThinkingLevel()` when the host exposes it and falls back to the context `thinkingLevel` probe, returning undefined for legacy hosts or offline harnesses that provide neither so capture stays advisory. Runtime is O(1). No external state is mutated.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in] ctx {unknown} Active extension or command context used as fallback probe.
 * @return {string | undefined} Active thinking level, or undefined when unavailable.
 * @satisfies REQ-366, REQ-371
 */
function resolveCurrentThinkingLevel(pi: ExtensionAPI, ctx: unknown): string | undefined {
  const api = pi as unknown as PromptModelSelectionApiSurface;
  if (typeof api.getThinkingLevel === "function") {
    const level = api.getThinkingLevel();
    if (typeof level === "string" && level !== "") {
      return level;
    }
  }
  const context = ctx as PromptModelSelectionContextSurface | null | undefined;
  if (
    context !== null
    && context !== undefined
    && typeof context.thinkingLevel === "string"
    && context.thinkingLevel !== ""
  ) {
    return context.thinkingLevel;
  }
  return undefined;
}

/**
 * @brief Builds the loosely-typed model-selection surface from the runtime API plus context.
 * @details Wraps `setModel` and `setThinkingLevel` with defensive function probes so the surface only exposes appliers the running host actually implements, and copies the context model, thinking level, and model registry used by the guarded re-apply comparison. The supplied api MUST be the latest live extension api bound to the active session runner because pi invalidates captured extension apis after session replacement. Returns undefined when no context is available so re-application degrades to a not-attempted skip. Runtime is O(1). No external state is mutated.
 * @param[in] pi {ExtensionAPI} Latest live extension api instance supplying the session-scoped model appliers; after session replacement callers pass the rebound api rather than a captured pre-switch api.
 * @param[in] ctx {unknown} Active extension or command context supplying model probes.
 * @return {PromptCommandModelSelectionSurface | undefined} Re-apply surface, or undefined when no context exists.
 * @satisfies REQ-367, REQ-370, REQ-371
 */
function resolvePromptCommandModelSurface(
  pi: ExtensionAPI,
  ctx: unknown,
): PromptCommandModelSelectionSurface | undefined {
  const context = ctx as PromptModelSelectionContextSurface | null | undefined;
  if (context === null || context === undefined) {
    return undefined;
  }
  const api = pi as unknown as PromptModelSelectionApiSurface;
  const setModelFn = api.setModel;
  const setThinkingLevelFn = api.setThinkingLevel;
  return {
    modelRegistry: context.modelRegistry,
    model: context.model,
    thinkingLevel: context.thinkingLevel,
    setModel: typeof setModelFn === "function"
      ? (model: unknown) => setModelFn.call(pi, model) as Promise<boolean>
      : undefined,
    setThinkingLevel: typeof setThinkingLevelFn === "function"
      ? (level: unknown) => {
          setThinkingLevelFn.call(pi, level);
        }
      : undefined,
  };
}

/**
 * @brief Re-applies one captured model selection onto the active post-switch session.
 * @details Builds the guarded re-apply surface from the latest process-scoped extension api plus context, preferring the api written by the most recent extension bind because pi invalidates the api captured before session replacement, and falls back to the caller-supplied api for hosts that do not rebind. Forwards the captured selection plus thinking level into `reapplyPromptCommandSessionSelection(...)` and routes every warning through `notifyContextSafely(...)` so stale replacement contexts after session replacement never abort orchestration. Runtime is O(1) plus one awaited model mutation. Side effects include session-scoped model and thinking-level mutation plus stale-safe warning notifications.
 * @param[in] selection {PromptCommandModelSelection | undefined} Captured model provider plus identifier.
 * @param[in] thinkingLevel {string | undefined} Captured thinking level.
 * @param[in] pi {ExtensionAPI} Extension api captured by the running handler, used only as fallback when no rebound api is stored.
 * @param[in] ctx {unknown} Active extension or command context used for probes and warning delivery.
 * @return {Promise<void>} Promise resolved once the guarded re-application completed.
 * @satisfies REQ-367, REQ-368, REQ-369, REQ-370, REQ-371, REQ-372
 */
async function reapplyCapturedPromptModelSelection(
  selection: PromptCommandModelSelection | undefined,
  thinkingLevel: string | undefined,
  pi: ExtensionAPI,
  ctx: unknown,
): Promise<void> {
  const liveApi = readPersistedPromptCommandRuntimeApi();
  const activeApi = liveApi ?? pi;
  await reapplyPromptCommandSessionSelection({
    selection,
    thinkingLevel,
    surface: resolvePromptCommandModelSurface(activeApi as ExtensionAPI, ctx),
    notifyWarning: (message) => {
      notifyContextSafely(ctx as ExtensionContext, message, "error");
    },
  });
}

/**
 * @brief Resolves the prompt execution plan targeted by `req-wtd` worktree disposal.
 * @details Prefers the current in-memory active request, then the current in-memory pending request, then the process-scoped persisted prompt runtime state so the dedicated worktree-disposal command can recover from same-host unclean prompt termination after session replacement. Runtime is O(1). No external state is mutated.
 * @param[in] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {PromptCommandExecutionPlan | undefined} Recoverable prompt execution plan when one remains available.
 */
function resolveReqWtdPromptRequest(
  statusController: PiUsereqStatusController,
): PromptCommandExecutionPlan | undefined {
  const isWorktreeBacked = (request: PromptCommandExecutionPlan | undefined): request is PromptCommandExecutionPlan =>
    request?.worktreeDir !== undefined
      && request.worktreeRootPath !== undefined
      && request.worktreePath !== undefined;
  const inMemoryActiveRequest = statusController.state.activePromptRequest;
  if (isWorktreeBacked(inMemoryActiveRequest)) {
    return inMemoryActiveRequest;
  }
  const inMemoryPendingRequest = statusController.state.pendingPromptRequest;
  if (isWorktreeBacked(inMemoryPendingRequest)) {
    return inMemoryPendingRequest;
  }
  const persistedRuntimeState = readPersistedPromptCommandRuntimeState();
  if (isWorktreeBacked(persistedRuntimeState.activePromptRequest)) {
    return persistedRuntimeState.activePromptRequest;
  }
  if (isWorktreeBacked(persistedRuntimeState.pendingPromptRequest)) {
    return persistedRuntimeState.pendingPromptRequest;
  }
  return inMemoryActiveRequest
    ?? inMemoryPendingRequest
    ?? persistedRuntimeState.activePromptRequest
    ?? persistedRuntimeState.pendingPromptRequest;
}

/**
 * @brief Registers the specialized `req-wtd` slash command.
 * @details Registers the non-agentic worktree-disposal command that accepts any current workflow state, reuses persisted prompt runtime state when available, restores the original session-backed `base-path`, returns the client to the main branch, force-removes only the resolved target worktree plus its branch with or without active changes, clears recoverable prompt state when restoration succeeds while preserving the captured Next-Workflow array so queued commands stay executable from the restored `idle` state (REQ-670), re-applies the captured model selection after returning the active session to the main `base-path`, notifies pi without starting an LLM session or creating a worktree, and dispatches no command-notify, sound, or Pushover prompt-end effect. Runtime is dominated by session restoration plus git cleanup. Side effects include command registration, status-controller mutation, active-session replacement, worktree deletion, branch deletion, and UI notifications.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {void} No return value.
 * @satisfies REQ-308, REQ-309, REQ-310, REQ-311, REQ-369, REQ-447, REQ-441, REQ-656, REQ-663, REQ-670, REQ-775, REQ-815, REQ-816, REQ-817, REQ-818, REQ-819, REQ-820, REQ-821
 */
function registerReqWtdCommand(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
): void {
  const wtdCommandHandler = async (args: string, ctx: ExtensionCommandContext): Promise<void> => {
      const promptRequest = resolveReqWtdPromptRequest(statusController);
      const wtdModelSelection = promptRequest?.originalModel
        ?? resolveCurrentModelSelection((ctx as unknown as PromptModelSelectionContextSurface).model);
      const wtdThinkingLevel = promptRequest?.originalThinkingLevel
        ?? resolveCurrentThinkingLevel(pi, ctx);
      const commandCwd = resolveLiveBootstrapCwd(ctx.cwd);
      syncContextCwdMirror(ctx, commandCwd);
      const projectBase = path.resolve(promptRequest?.basePath ?? getProjectBase(commandCwd));
      bootstrapRuntimePathState(projectBase, {
        gitPath: resolveRuntimeGitPath(projectBase),
      });
      const config = loadProjectConfig(projectBase);
      let executionPlan: ReqWtdCommandPlan;
      let executionResult: ReqWtdCommandExecutionResult;
      let wtdContext = ctx;

      setPiUsereqStatusConfig(statusController, config);
      setPiUsereqWorkflowRequest(statusController, "wtd", ctx);
      setPiUsereqWorkflowState(statusController, "running", ctx);

      try {
        executionPlan = prepareReqWtdCommandExecution(projectBase, config, promptRequest);
        executionResult = await executeReqWtdCommandExecution(executionPlan, ctx);
        wtdContext = (executionResult.activeContext ?? wtdContext) as typeof ctx;
        await reapplyCapturedPromptModelSelection(
          wtdModelSelection,
          wtdThinkingLevel,
          pi,
          wtdContext,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setPiUsereqWorkflowState(statusController, "error", wtdContext);
        notifyContextSafely(wtdContext, message, "error");
        throw error;
      }

      const shouldClearPromptState = executionResult.restoredBasePath
        || executionPlan.promptRequest === undefined;
      if (shouldClearPromptState) {
        statusController.state.pendingPromptRequest = undefined;
        statusController.state.activePromptRequest = undefined;
        statusController.state.pendingFinalizationOutcome = undefined;
        clearPersistedPromptCommandRuntimeState();
        clearPersistedPromptCommandFinalizationSnapshot();
        clearPromptSettlementWatchdog(statusController);
      }

      if (executionResult.errorMessage) {
        setPiUsereqWorkflowState(statusController, "error", wtdContext);
        notifyContextSafely(wtdContext, executionResult.errorMessage, "error");
        throw new ReqError(executionResult.errorMessage, 1);
      }

      setPiUsereqWorkflowState(statusController, "idle", wtdContext);
      // REQ-670: `/req-wtd` recovery preserves the captured Next-Workflow array so the
      // queued commands stay executable through `/req-continue` from the restored `idle`
      // state (REQ-660, REQ-656).
      const successMessage = executionPlan.promptRequest !== undefined
        ? `SUCCESS: req-wtd restored base-path and removed ${executionResult.removedWorktreeDirs.length} worktree(s) plus ${executionResult.removedBranchNames.length} branch(es).`
        : `SUCCESS: req-wtd removed ${executionResult.removedWorktreeDirs.length} worktree(s) plus ${executionResult.removedBranchNames.length} branch(es) and restored idle state.`;
      notifyContextSafely(wtdContext, successMessage, "info");
      // REQ-772: the auxiliary non-agentic emission preserves the retained message so
      // `/req-print-result` keeps reprinting the last agentic-flow termination.
      notifyContextRetentionReminder(statusController, wtdContext, false);
  };
  pi.registerCommand("req-wtd", {
    description: REQ_WTD_COMMAND_DESCRIPTION,
    handler: wtdCommandHandler,
  });
  registerNextWorkflowCommandHandler("req-wtd", wtdCommandHandler);
}

/**
 * @brief Registers the specialized `req-references` slash command.
 * @details Registers the non-agentic references-maintenance command that rejects non-startable invocations by transitioning workflow state to `error` before direct execution, otherwise reuses slash-command-owned git validation, records request `references`, transitions workflow state through `checking|running|done`, regenerates `REFERENCES.md` directly from configured source directories, stages only the generated file, creates the fixed-message git commit, verifies repository cleanliness, appends one durable `pi-usereq.command-report` session entry recording the executed operations with their outcomes so the report renders in the transcript and survives session restore, emits execution notifications that conform to the operations actually performed — one stating whether the references file was updated or already matched the generated content and one stating whether the fixed-message commit was created or skipped — regardless of the update and commit outcomes, and dispatches no command-notify, sound, or Pushover prompt-end effect for completed or failed runs, all without starting an LLM session or creating a worktree. Runtime is dominated by git subprocess execution plus source-summary generation. Side effects include command registration, status-controller mutation, filesystem writes, git index/history mutation, session-entry persistence, and UI notifications.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {void} No return value.
 * @satisfies REQ-200, REQ-221, REQ-224, REQ-298, REQ-299, REQ-300, REQ-301, REQ-302, REQ-303, REQ-436, REQ-437, REQ-438, REQ-441, REQ-447, REQ-663
 */
function registerReqReferencesCommand(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
): void {
  const referencesCommandHandler = async (args: string, ctx: ExtensionCommandContext): Promise<void> => {
      autoRecoverTerminalReqCommandState(statusController, ctx);
      if (!isPiUsereqWorkflowStartable(statusController.state.workflowState)) {
        rejectNonIdleReqCommand(statusController, ctx);
      }
      const commandCwd = resolveLiveBootstrapCwd(ctx.cwd);
      syncContextCwdMirror(ctx, commandCwd);
      bootstrapRuntimePathState(commandCwd, {
        gitPath: resolveRuntimeGitPath(commandCwd),
      });
      const projectBase = getProjectBase(commandCwd);
      const config = loadProjectConfig(commandCwd);
      setPiUsereqStatusConfig(statusController, config);
      statusController.state.pendingPromptRequest = undefined;
      statusController.state.activePromptRequest = undefined;
      setPiUsereqWorkflowRequest(statusController, "references", ctx);
      setPiUsereqWorkflowState(statusController, "checking", ctx);
      try {
        const executionPlan = prepareReqReferencesCommandExecution(projectBase, config);
        setPiUsereqWorkflowState(statusController, "running", ctx);
        const executionResult = executeReqReferencesCommandExecution(executionPlan, config);
        setPiUsereqWorkflowState(statusController, "done", ctx);
        const referencesDisplayPath = formatRuntimePathForDisplay(executionResult.referencesPath);
        appendCommandReportEntry(pi, buildReqReferencesCommandReportEntryData(executionResult));
        notifyContextSafely(
          ctx,
          executionResult.referencesChanged
            ? `req-references: Updated ${referencesDisplayPath}.`
            : `req-references: ${referencesDisplayPath} already matches the generated references content; no file update was needed.`,
          "info",
        );
        notifyContextSafely(
          ctx,
          executionResult.commitCreated
            ? `req-references: Created commit ${executionResult.commitMessage}`
            : "req-references: Skipped the git commit because the references content already matched HEAD.",
          "info",
        );
        notifyContextSafely(
          ctx,
          executionResult.referencesChanged && executionResult.commitCreated
            ? `SUCCESS: Updated ${referencesDisplayPath} and committed changes.`
            : `SUCCESS: req-references completed with a clean repository (${executionResult.referencesChanged ? "references updated" : "references unchanged"}; ${executionResult.commitCreated ? "commit created" : "commit skipped"}).`,
          "info",
        );
        // REQ-772: the auxiliary non-agentic emission preserves the retained message so
        // `/req-print-result` keeps reprinting the last agentic-flow termination.
        notifyContextRetentionReminder(statusController, ctx, false);
      } catch (error) {
        statusController.state.pendingPromptRequest = undefined;
        statusController.state.activePromptRequest = undefined;
        setPiUsereqWorkflowState(statusController, "error", ctx);
        const message = error instanceof Error ? error.message : String(error);
        appendCommandReportEntry(pi, buildCommandReportErrorEntryData("req-references", message));
        notifyContextSafely(ctx, message, "error");
        throw error;
      }
  };
  pi.registerCommand("req-references", {
    description: REQ_REFERENCES_COMMAND_DESCRIPTION,
    handler: referencesCommandHandler,
  });
  registerNextWorkflowCommandHandler("req-references", referencesCommandHandler);
}

/**
 * @brief Registers the specialized non-agentic `req-audit` slash command.
 * @details Registers the dedicated static-checker installation-audit command that auto-recovers terminal `error` or `warning` workflow state to `idle` before the startability gate, rejects in-flight invocation by transitioning workflow state to `error`, otherwise resolves the audited project base from an optional `--prj-base <path>` command argument falling back to the live bootstrap cwd, loads the effective static-check configuration of that project base from the existing local and global configuration scopes without mutating persisted configuration, records `audit` as the active request, transitions workflow state through `checking|running|done`, verifies every configured `Command` checker executable through the shared static-check executable resolution, renders the audit table grouped by language with `language`, `static-check`, and `installed` columns into the editor without starting an LLM session, dispatching a prompt message, or creating a worktree, emits one info outcome notification counting the audited configured checkers and missing executables through the stale-context-safe deferred-delivery helper, dispatches no command-notify, sound, or Pushover prompt-end effect, and returns to `audit ➔ done`. Runtime is dominated by executable resolution probing. Side effects include command registration, status-controller mutation, filesystem reads, editor-text mutation, and UI notifications.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {void} No return value.
 * @satisfies DES-049, REQ-221, REQ-224, REQ-439, REQ-441, REQ-447, REQ-635, REQ-663, REQ-842, REQ-843, REQ-844, REQ-845, REQ-846, REQ-847, REQ-848
 */
function registerReqAuditCommand(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
): void {
  const auditCommandHandler = async (args: string, ctx: ExtensionCommandContext): Promise<void> => {
      autoRecoverTerminalReqCommandState(statusController, ctx);
      if (!isPiUsereqWorkflowStartable(statusController.state.workflowState)) {
        rejectNonIdleReqCommand(statusController, ctx);
      }
      const commandCwd = resolveLiveBootstrapCwd(ctx.cwd);
      syncContextCwdMirror(ctx, commandCwd);
      const projectBase = parseReqAuditProjectBase(args, commandCwd);
      bootstrapRuntimePathState(projectBase, {
        gitPath: resolveRuntimeGitPath(projectBase),
      });
      const config = loadProjectConfig(projectBase);
      setPiUsereqStatusConfig(statusController, config);
      statusController.state.pendingPromptRequest = undefined;
      statusController.state.activePromptRequest = undefined;
      setPiUsereqWorkflowRequest(statusController, "audit", ctx);
      setPiUsereqWorkflowState(statusController, "checking", ctx);
      try {
        setPiUsereqWorkflowState(statusController, "running", ctx);
        const auditResult = executeReqAuditCommand(projectBase, config);
        setPiUsereqWorkflowState(statusController, "done", ctx);
        try {
          ctx.ui.setEditorText(auditResult.report);
        } catch (editorError) {
          if (!isStaleExtensionContextError(editorError)) {
            throw editorError;
          }
        }
        notifyContextSafely(
          ctx,
          `req-audit: ${auditResult.configuredCount} configured checker(s) audited; ${auditResult.missingCount} missing executable(s).`,
          "info",
        );
        // REQ-772: the auxiliary non-agentic emission preserves the retained message so
        // `/req-print-result` keeps reprinting the last agentic-flow termination.
        notifyContextRetentionReminder(statusController, ctx, false);
      } catch (error) {
        statusController.state.pendingPromptRequest = undefined;
        statusController.state.activePromptRequest = undefined;
        setPiUsereqWorkflowState(statusController, "error", ctx);
        const message = error instanceof Error ? error.message : String(error);
        notifyContextSafely(ctx, message, "error");
        throw error;
      }
  };
  pi.registerCommand("req-audit", {
    description: REQ_AUDIT_COMMAND_DESCRIPTION,
    handler: auditCommandHandler,
  });
  registerNextWorkflowCommandHandler("req-audit", auditCommandHandler);
}

/**
 * @brief Registers the specialized `req-continue` slash command.
 * @details Registers the dedicated chain-continuation command with two argument modes (REQ-659). A parameter-less invocation performs only the printing operation (REQ-738, REQ-739): it snapshots the captured Next-Workflow array, writes the Next-Workflow section table rendered by `formatNextWorkflowCommandTable(...)` into the editor, or the documented empty-list placeholder for an empty array (REQ-741), runs from every workflow state without applying the startability gate or transitioning workflow state, emits no notification, and never mutates the captured array (REQ-740); stale replacement-session editor rejections are suppressed. A parameterized invocation is orchestration-transparent (REQ-660): it requires one integer ordinal (REQ-662), resynchronizes a stale idle replacement runtime from the persisted terminal workflow state before delegation so the delegated command observes exactly the workflow state it would observe on direct invocation (REQ-663, REQ-656), applies no startability gate and performs no workflow-state transition or busy-state rejection of its own, terminates with a deterministic error without any operation and without transitioning the workflow state on an empty Next-Workflow array (REQ-661), selects the one-based ordinal entry, and delegates the selected pi-usereq command through its registered handler with the captured input text exactly like a manual user invocation while the delegated command owns every gate, every workflow-state transition, and every terminal outcome, so `/req-continue` itself never terminates with the `continue` to `done` transition (REQ-664). Runtime is O(n) in aggregate captured entry length for the print branch and O(1) for registration; dispatch cost is delegated to the selected command. Side effects include command registration, process-scoped handler registration, editor-text mutation for the print branch, delegated preflight, prompt dispatch, worktree orchestration, and UI notifications.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {void} No return value.
 * @satisfies DES-040, REQ-656, REQ-659, REQ-660, REQ-661, REQ-662, REQ-663, REQ-664, REQ-670, REQ-738, REQ-739, REQ-740, REQ-741
 */
function registerReqContinueCommand(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
): void {
  const continueCommandHandler = async (args: string, ctx: ExtensionCommandContext): Promise<void> => {
    const entries = getNextWorkflowCommands();
    // REQ-738..REQ-741: a parameter-less invocation performs only the printing operation
    // and stays runnable from every workflow state: the Next-Workflow section table
    // syntax goes into the editor, an empty array prints the documented placeholder, and
    // no dispatch, startability gate, workflow-state transition, notification, or array
    // mutation occurs.
    if (args.trim() === "") {
      const printText =
        entries.length === 0
          ? NEXT_WORKFLOW_EMPTY_LIST_TEXT
          : formatNextWorkflowCommandTable(entries);
      try {
        ctx.ui.setEditorText(printText);
      } catch (error: unknown) {
        if (!isStaleExtensionContextError(error)) {
          throw error;
        }
      }
      return;
    }
    // REQ-660: the parameterized dispatch is orchestration-transparent. It applies no
    // startability gate, performs no workflow-state transition, and emits no busy-state
    // rejection of its own; the delegated command owns every gate and transition exactly
    // like a manual user invocation (REQ-663, REQ-664).
    // A replacement extension runtime bound by the closure's base-session restoration can
    // stay parked on the bootstrap `idle` state when its `session_start` fired while the
    // persisted state was still in flight; resynchronize from the authoritative
    // process-scoped terminal state before delegation so the delegated command observes
    // exactly the workflow state it would observe on direct invocation (REQ-663, REQ-656).
    resynchronizePersistedTerminalWorkflowState(statusController, ctx);
    if (entries.length === 0) {
      const message = "ERROR: /req-continue found no captured Next-Workflow command from the previous agentic workflow.";
      notifyContextSafely(ctx, message, "error");
      throw new ReqError(message, 1);
    }
    const entry = entries[resolveNextWorkflowEntryIndex(args, entries.length)]!;
    const delegatedHandler = resolveNextWorkflowCommandHandler(entry.command);
    if (delegatedHandler === undefined) {
      const message = `ERROR: /req-continue found no registered handler for the captured command /${entry.command}.`;
      notifyContextSafely(ctx, message, "error");
      throw new ReqError(message, 1);
    }
    // Delegate exactly like a manual user invocation: the selected pi-usereq command
    // records its own active request, performs its own state transitions, and owns its
    // own terminal outcome, so `/req-continue` itself never terminates with the
    // `continue` to `done` transition.
    await delegatedHandler(entry.inputText, ctx);
  };
  pi.registerCommand("req-continue", {
    description: REQ_CONTINUE_COMMAND_DESCRIPTION,
    handler: continueCommandHandler,
  });
  registerNextWorkflowCommandHandler("req-continue", continueCommandHandler);
}

/**
 * @brief Registers the specialized non-agentic `req-print-result` slash command.
 * @details Registers the dedicated reprint command with two behaviors (REQ-776, REQ-777, REQ-778, REQ-779): a retained-message invocation redelivers the exact final context-retention notification message captured at the last retention emission through the same UI-notification channel with the identical info severity, so the ANSI report printout, Next-Workflow command table, retention sentence, and `/req-continue` command table reprint byte-identically after the pi TUI cleared the original notification — for example through a model-selection redraw; a missing-retention invocation terminates with one deterministic error notification plus a `ReqError` without mutating any captured state. The command performs no orchestration: it applies no startability gate, performs no workflow dispatch or workflow-state transition, sends no session message, performs no session switch, and mutates neither the captured Next-Workflow array nor the retained message, staying runnable from every workflow state. Runtime is O(n) in retained message length per invocation and O(1) for registration. Side effects include command registration, process-scoped handler registration for `/req-continue` delegation, and UI notification delivery.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @return {void} No return value.
 * @satisfies REQ-655, REQ-663, REQ-776, REQ-777, REQ-778, REQ-779, REQ-780
 */
function registerReqPrintResultCommand(pi: ExtensionAPI): void {
  const printResultCommandHandler = async (args: string, ctx: ExtensionCommandContext): Promise<void> => {
    // REQ-778: no startability gate, no workflow dispatch, and no workflow-state
    // transition; the command stays runnable from every workflow state. Any supplied
    // argument text is ignored because the command prints exactly one retained payload.
    void args;
    const retainedMessage = getRetainedResultMessage();
    if (retainedMessage === undefined) {
      const message = "ERROR: /req-print-result found no retained final-output notification from a completed agentic workflow.";
      notifyContextSafely(ctx, message, "error");
      throw new ReqError(message, 1);
    }
    // REQ-777: redeliver the exact captured message through the same notification
    // channel and severity so the reprint is formatted identically to the original.
    notifyContextSafely(ctx, retainedMessage, "info");
  };
  pi.registerCommand("req-print-result", {
    description: REQ_PRINT_RESULT_COMMAND_DESCRIPTION,
    handler: printResultCommandHandler,
  });
  registerNextWorkflowCommandHandler("req-print-result", printResultCommandHandler);
}

/**
 * @brief Registers bundled prompt-backed commands with the extension.
 * @details Creates one prompt-template-backed `req-<prompt>` command per bundled prompt name. Each handler resynchronizes a stale idle replacement runtime from the persisted terminal workflow state before gating, rejects non-startable workflow state by transitioning the shared workflow state to `error` before command-side preflight, resolves the agentic-flow kind (`new` for the `idle` bootstrap state, `continue` for any other startable state) before the `checking` transition, resolves the covered user-request text from raw command input before prompt preparation, renders the on-screen command invocation summary with that resolved user-request text whose `User's Request:` label renders alone on one line with the request text starting on the following line, otherwise records the prompt name as the active request and transitions the shared workflow state through `checking`, `error`, `running`, and `done`, inspects the configured `src-dir` git file inventory for `req-workflow` and writes the no-source `WORKFLOW.md` placeholder plus `done` terminal state when no supported source file exists, runs dedicated prompt-command git and required-doc preflight checks, optionally prepares a dedicated worktree execution plan using the active session directory, persists the prompt metadata needed for switch-triggered rebinding, switches the active session to the verified execution cwd before prompt handoff, logs dedicated workflow-activation diagnostics, renders the prompt with flow-gated context-file injection, wipes the captured Next-Workflow array immediately before prompt dispatch of a `new` agentic flow so failed pre-checks preserve queued commands, starts prompt delivery into the forked active session, records `running` immediately after delivery handoff begins, saves the exact command invocation summary plus the delivered prompt content into the debug prompt log path as separate `-request` and `-prompt` files when prompt debug logging is enabled, and then awaits the wrapped prompt-delivery promise whose stale post-restore rejections are suppressed. Runtime is O(p) for registration; handler cost depends on prompt preflight, worktree preparation, session switching, prompt rendering, prompt dispatch, and optional debug logging. Side effects include command registration, status-controller mutation, worktree creation, active-session replacement, optional worktree rollback, optional prompt-debug file creation, user-message delivery during execution, and optional debug-log writes.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {void} No return value.
 * @satisfies REQ-004, REQ-067, REQ-068, REQ-169, REQ-200, REQ-201, REQ-202, REQ-203, REQ-206, REQ-207, REQ-219, REQ-220, REQ-221, REQ-224, REQ-225, REQ-226, REQ-227, REQ-245, REQ-246, REQ-247, REQ-277, REQ-281, REQ-377, REQ-416, REQ-417, REQ-418, REQ-427, REQ-428, REQ-621, REQ-622, REQ-623, REQ-649, REQ-663, REQ-669, REQ-774, REQ-781, REQ-792, REQ-794, REQ-795, REQ-823, REQ-824, REQ-825, REQ-826, REQ-827, REQ-828, REQ-829
 */
function registerPromptCommands(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
): void {
  PROMPT_COMMAND_NAMES.forEach((promptName) => {
    const promptCommandHandler = async (args: string, ctx: ExtensionCommandContext): Promise<void> => {
        // A replacement extension runtime bound by a session replacement can stay parked on
        // the bootstrap `idle` state after the initiating instance persisted its terminal
        // transition; resynchronize so the startability gate and the REQ-649 agentic-flow
        // kind observe the completed flow that already exists in context.
        resynchronizePersistedTerminalWorkflowState(statusController, ctx);
        autoRecoverTerminalReqCommandState(statusController, ctx);
        if (!isPiUsereqWorkflowStartable(statusController.state.workflowState)) {
          rejectNonIdleReqCommand(statusController, ctx, promptName);
        }
        const promptFlowKind = resolvePromptCommandFlowKind(statusController.state.workflowState);
        const commandCwd = resolveLiveBootstrapCwd(ctx.cwd);
        syncContextCwdMirror(ctx, commandCwd);
        bootstrapRuntimePathState(commandCwd, {
          gitPath: resolveRuntimeGitPath(commandCwd),
        });
        const projectBase = getProjectBase(commandCwd);
        const config = loadProjectConfig(commandCwd);
        const maxContextTokens = resolveModelContextWindowTokens(statusController.state.contextUsage);
        establishPromptRunIdentity(projectBase, config, promptName);
        setPiUsereqWorkflowRequest(statusController, promptName, ctx);
        transitionPromptWorkflowState(
          statusController,
          ctx,
          projectBase,
          config,
          promptName,
          "checking",
        );
        ensureBundledResourcesAccessible();
        let executionPlan: PromptCommandExecutionPlan | undefined;
        let promptContext = ctx;
        const originalModel = resolveCurrentModelSelection(
          (ctx as unknown as PromptModelSelectionContextSurface).model,
        );
        const originalThinkingLevel = resolveCurrentThinkingLevel(pi, ctx);
        try {
          const userRequest = resolvePromptCommandUserRequest(promptName, args);
          if (promptName === "workflow") {
            validatePromptGitState(projectBase, config);
            if (!hasAnalyzableSourceFiles(projectBase, config)) {
              const workflowDocumentPath = writeNoSourcePlaceholderDocument(
                projectBase,
                config,
                "WORKFLOW.md",
              );
              transitionPromptWorkflowState(
                statusController,
                ctx,
                projectBase,
                config,
                promptName,
                "done",
              );
              notifyContextSafely(
                ctx,
                `req-workflow: no analyzable source file detected in the configured source directories; wrote the no-source placeholder ${formatRuntimePathForDisplay(workflowDocumentPath)}.`,
                "info",
              );
              notifyContextRetentionReminder(statusController, ctx);
              return;
            }
          }
          executionPlan = preparePromptCommandExecution(
            promptName,
            userRequest.requestText,
            projectBase,
            config,
            ctx.sessionManager.getSessionFile(),
            ctx.sessionManager.getSessionDir?.(),
            ctx.sessionManager.getBranch?.(),
            {
              config,
              workflowState: statusController.state.workflowState,
            },
            originalModel,
            originalThinkingLevel,
            maxContextTokens,
          );
          const content = renderPrompt(
            promptName,
            userRequest.requestText,
            projectBase,
            config,
            executionPlan,
            promptFlowKind,
          );
          statusController.state.pendingPromptRequest = executionPlan;
          writePersistedPromptCommandRuntimeState({
            workflowState: statusController.state.workflowState,
            workflowRequest: statusController.state.workflowRequest,
            pendingPromptRequest: statusController.state.pendingPromptRequest,
            activePromptRequest: statusController.state.activePromptRequest,
          });
          promptContext = (await activatePromptCommandExecution(executionPlan, ctx) ?? ctx) as typeof ctx;
          await reapplyCapturedPromptModelSelection(
            executionPlan.originalModel,
            executionPlan.originalThinkingLevel,
            pi,
            promptContext,
          );
          logPromptWorkflowEvent(
            projectBase,
            config,
            statusController.state.workflowState,
            promptName,
            "workflow_activation",
            {
              execution_session_file: executionPlan.executionSessionFile,
              context_path: executionPlan.contextPath,
            },
            {
              success: true,
              context_path: promptContext.cwd ?? executionPlan.contextPath,
              prompt_context_has_switch_session: typeof promptContext.switchSession === "function",
            },
          );
          renderPiUsereqStatus(statusController, promptContext);
          const commandSummary = renderPromptCommandSummary(
            promptName,
            userRequest.requestText,
            config,
            await measureContextFileSizesAsync(projectBase, config),
            maxContextTokens,
            promptFlowKind,
          );
          if (promptFlowKind === "new") {
            // REQ-669: the captured Next-Workflow array is wiped immediately before the
            // new agentic session starts — after every slash-command pre-check succeeded —
            // so failed pre-checks preserve the queued commands for `/req-continue`
            // (REQ-656, REQ-670).
            // REQ-774: the retained final-output notification message is wiped at the
            // same boundary so its lifetime exactly matches the Next-Workflow array.
            clearNextWorkflowCommands();
            clearRetainedResultMessage();
          }
          const promptDelivery = deliverPromptCommand(pi, content, commandSummary, promptContext);
          transitionPromptWorkflowState(
            statusController,
            promptContext,
            projectBase,
            config,
            promptName,
            "running",
          );
          logDebugPromptRequest(
            projectBase,
            config,
            statusController.state.workflowState,
            promptName,
            commandSummary,
          );
          logDebugPromptContent(
            projectBase,
            config,
            statusController.state.workflowState,
            promptName,
            content,
          );
          await promptDelivery;
        } catch (error) {
          if (shouldIgnoreLatePromptDeliveryFailure(error, statusController.state.workflowState, executionPlan)) {
            return;
          }
          promptContext = (getPromptCommandErrorContext(error) ?? promptContext) as typeof ctx;
          statusController.state.pendingPromptRequest = undefined;
          statusController.state.activePromptRequest = undefined;
          transitionPromptWorkflowState(
            statusController,
            promptContext,
            projectBase,
            config,
            promptName,
            "error",
          );
          if (executionPlan !== undefined) {
            const abortResult = await abortPromptCommandExecution(executionPlan, promptContext, {
              config,
              workflowState: statusController.state.workflowState,
            });
            promptContext = (abortResult.activeContext ?? promptContext) as typeof ctx;
            if (!abortResult.cleanupSucceeded && abortResult.errorMessage) {
              notifyContextSafely(promptContext, abortResult.errorMessage, "error");
            }
          }
          const message = error instanceof Error ? error.message : String(error);
          notifyContextSafely(promptContext, message, "error");
          throw error;
        }
  };
    pi.registerCommand(`req-${promptName}`, {
      description: resolvePromptCommandDescription(promptName),
      handler: promptCommandHandler,
    });
    registerNextWorkflowCommandHandler(`req-${promptName}`, promptCommandHandler);
  });
}


/**
 * @brief Registers pi-usereq agent tools exposed to the model.
 * @details Defines the tool schemas, prompt metadata, and execution handlers that bridge extension tool calls into tool-runner operations without registering duplicate custom slash commands for the same capabilities. Runtime is O(t) for registration; execution cost depends on the selected tool. Side effects include tool registration.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @return {void} No return value.
 * @satisfies REQ-005, REQ-010, REQ-011, REQ-014, REQ-017, REQ-044, REQ-069, REQ-070, REQ-071, REQ-072, REQ-073, REQ-074, REQ-075, REQ-076, REQ-077, REQ-078, REQ-079, REQ-080, REQ-089, REQ-090, REQ-091, REQ-092, REQ-093, REQ-094, REQ-095, REQ-096, REQ-097, REQ-098, REQ-099, REQ-100, REQ-101, REQ-102, REQ-293, REQ-294, REQ-295, REQ-296, REQ-297
 */
function registerAgentTools(pi: ExtensionAPI): void {
  const filesSummarizeSchema = Type.Object(
    {
      files: Type.Array(
        Type.String({ description: "Project-relative or absolute source file path resolved from the current working directory when not already absolute" }),
        { description: "Explicit source-file list preserved in caller order" },
      ),
    },
    {
      description: "Input contract: files[]. Output contract: monolithic markdown in content[0].text plus details.execution diagnostics. Missing or unsupported inputs surface through execution diagnostics. The tool fails when no source file can be analyzed.",
    },
  );
  const multiFileSchema = Type.Object(
    {
      files: Type.Array(
        Type.String({ description: "Project-relative or absolute file path resolved from the current working directory when not already absolute" }),
        { description: "Explicit file list preserved in caller order" },
      ),
    },
    {
      description: "Input contract: files[]. Output contract: monolithic text in content[0].text plus details.execution diagnostics.",
    },
  );
  const filesTokensSchema = Type.Object(
    {
      files: Type.Array(
        Type.String({ description: "Project-relative or absolute file path resolved from the current working directory when not already absolute" }),
        { description: "Input file list preserved in caller order" },
      ),
    },
    {
      description: "Input contract: files[]. Output contract: monolithic pack-summary text in content[0].text plus details.execution diagnostics. The tool fails when no processable files remain.",
    },
  );

  pi.registerTool({
    name: "req-files-tokens",
    label: "req-files-tokens",
    description: "Scope: explicit files. Return the monolithic token pack summary in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic token summary for caller-selected files.",
    promptGuidelines: [
      "Scope: explicit files selected by files[]; caller order is preserved; each item may be project-relative or absolute.",
      "Output contract: monolithic pack-summary text in content[0].text; details.execution preserves only exit code and residual diagnostics.",
      "Behavior contract: missing or non-file inputs surface through details.execution diagnostics; the tool fails when no processable files remain.",
    ],
    renderResult: buildStructuredToolRenderResult("req-files-tokens"),
    parameters: filesTokensSchema,
    async execute(_toolCallId, params) {
      return executeMonolithicTool(() => runFilesTokens(params.files));
    },
  });

  pi.registerTool({
    name: "req-files-summarize",
    label: "req-files-summarize",
    description: "Scope: explicit source files. Return the monolithic summary markdown report in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic summary markdown report for caller-selected source files.",
    promptGuidelines: [
      "Scope: explicit source files selected by files[]; caller order is preserved; each item may be project-relative or absolute.",
      "Output contract: monolithic markdown in content[0].text; details.execution preserves only exit code and residual diagnostics.",
      "Formatting contract: content matches the Python summary renderer used by `generate_markdown.py`.",
      "Behavior contract: missing inputs, non-file inputs, unsupported extensions, and analysis failures surface through details.execution diagnostics.",
    ],
    renderResult: buildStructuredToolRenderResult("req-files-summarize"),
    parameters: filesSummarizeSchema,
    async execute(_toolCallId, params) {
      const contextPath = getRuntimeContextPath(process.cwd());
      return executeMonolithicTool(() => runFilesSummarize(params.files, contextPath));
    },
  });

  const filesCompressSchema = Type.Object(
    {
      files: Type.Array(
        Type.String({ description: "Project-relative or absolute source file path resolved from the current working directory when not already absolute" }),
        { description: "Explicit source-file list preserved in caller order" },
      ),
    },
    {
      description: "Input contract: files[]. Output contract: monolithic markdown in content[0].text plus details.execution diagnostics. The tool fails when no file is compressed.",
    },
  );

  pi.registerTool({
    name: "req-files-compress",
    label: "req-files-compress",
    description: "Scope: explicit files. Return the monolithic compression markdown report in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic compression markdown report for caller-selected source files.",
    promptGuidelines: [
      "Scope: explicit source files selected by files[]; caller order is preserved; each item may be project-relative or absolute.",
      "Output contract: monolithic markdown in content[0].text; details.execution preserves only exit code and residual diagnostics.",
      "Formatting contract: output uses `@@@ <path> | <language>` headers, `> Lines:` metadata, and fenced code blocks matching `compress_files.py`.",
      "Line-number behavior: fenced code block lines always include original source line-number prefixes.",
    ],
    renderResult: buildStructuredToolRenderResult("req-files-compress"),
    parameters: filesCompressSchema,
    async execute(_toolCallId, params) {
      const contextPath = getRuntimeContextPath(process.cwd());
      return executeMonolithicTool(() => runFilesCompress(
        params.files,
        contextPath,
      ));
    },
  });

  const filesSearchSchema = Type.Object(
    {
      tag: Type.String({ description: "Pipe-separated construct-tag filter applied case-insensitively; unsupported tags are ignored" }),
      pattern: Type.String({ description: "JavaScript RegExp applied to construct names only; use ^...$ for exact-name matching" }),
      files: Type.Array(
        Type.String({ description: "Project-relative or absolute source file path resolved from the current working directory when not already absolute" }),
        { description: "Explicit source-file list preserved in caller order" },
      ),
    },
    {
      description: buildSearchToolSchemaDescription("explicit-files"),
    },
  );

  pi.registerTool({
    name: "req-files-search",
    label: "req-files-search",
    description: "Scope: explicit source files. Return the monolithic construct-search markdown report in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic construct-search markdown report for caller-selected source files.",
    promptGuidelines: buildSearchToolPromptGuidelines("explicit-files"),
    renderResult: buildStructuredToolRenderResult("req-files-search"),
    parameters: filesSearchSchema,
    async execute(_toolCallId, params) {
      return executeMonolithicTool(() => runFilesSearch(
        [params.tag, params.pattern, ...params.files],
      ));
    },
  });

  const summarizeSchema = Type.Object(
    {},
    {
      description: "Input contract: no params. Scope is the configured src-dir list resolved from the current project configuration. Output contract: monolithic markdown in content[0].text plus details.execution diagnostics.",
    },
  );
  const referencesSchema = Type.Object(
    {},
    {
      description: "Input contract: no params. Scope is the configured src-dir list plus configured docs-dir resolved from the current project configuration. Output contract: content[0].text returns only `success` or `error: <diagnostic>`; the tool overwrites `<docs-dir>/REFERENCES.md` and keeps details.execution diagnostics.",
    },
  );
  const tokensSchema = Type.Object(
    {},
    {
      description: "Input contract: no params. Scope is the configured docs-dir plus canonical docs REQUIREMENTS.md, WORKFLOW.md, and REFERENCES.md. Output contract: monolithic pack-summary text in content[0].text plus details.execution diagnostics.",
    },
  );

  pi.registerTool({
    name: "req-summarize",
    label: "req-summarize",
    description: "Scope: configured project source directories. Return the monolithic summary markdown report in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic project summary markdown report from the configured source directories.",
    promptGuidelines: [
      "Scope: no params; resolve src-dir from the current project configuration and scan the configured source surface from the current working directory.",
      "Output contract: monolithic markdown in content[0].text; details.execution preserves only exit code and residual diagnostics.",
      "Formatting contract: content prepends the file-structure markdown block before the per-file markdown produced by `generate_markdown.py`.",
      "Configuration contract: output changes with cwd-derived project config and src-dir values; the tool does not accept explicit file overrides.",
    ],
    renderResult: buildStructuredToolRenderResult("req-summarize"),
    parameters: summarizeSchema,
    async execute() {
      const contextPath = getRuntimeContextPath(process.cwd());
      const projectBase = getProjectBase(contextPath);
      const config = loadProjectConfig(projectBase);
      return executeMonolithicTool(() => runSummarize(contextPath, config));
    },
  });

  pi.registerTool({
    name: "req-references",
    label: "req-references",
    description: "Scope: configured project source directories and configured docs-dir. Overwrite REFERENCES.md and return only success or error in content[0].text while keeping execution metadata in details.execution.",
    promptSnippet: "Generate REFERENCES.md from the configured source directories without returning the generated markdown.",
    promptGuidelines: [
      "Scope: no params; resolve src-dir and docs-dir from the current project configuration and current working directory.",
      "Behavior contract: generate the same file-structure-plus-summary markdown as `req-summarize` and overwrite `<docs-dir>/REFERENCES.md`.",
      "Output contract: `content[0].text` is `success` on success or `error: <diagnostic>` on failure; generated markdown is never returned to the LLM.",
      "Failure contract: source discovery, markdown generation, and file-write errors surface through the status text plus details.execution diagnostics.",
      "No-source contract: when the configured src-dir git inventory holds no supported source file, overwrite `<docs-dir>/REFERENCES.md` with the exact `NO_SOURCE_REFERENCES_PLACEHOLDER` payload from `src/core/source-presence.ts` and still return `success`, matching `/req-references`.",
    ],
    renderResult: buildStructuredToolRenderResult("req-references"),
    parameters: referencesSchema,
    async execute() {
      const contextPath = getRuntimeContextPath(process.cwd());
      const projectBase = getProjectBase(contextPath);
      const config = loadProjectConfig(projectBase);
      return executeStatusTool(() => runReferences(contextPath, config));
    },
  });

  const compressSchema = Type.Object(
    {},
    {
      description: "Input contract: no params. Scope is the configured src-dir list resolved from the current project configuration. Output contract: monolithic markdown in content[0].text plus details.execution diagnostics.",
    },
  );

  pi.registerTool({
    name: "req-compress",
    label: "req-compress",
    description: "Scope: configured project source directories. Return the monolithic compression markdown report in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic project compression markdown report from the configured source directories.",
    promptGuidelines: [
      "Scope: resolve src-dir from the current project configuration and scan the configured source surface from the current working directory.",
      "Output contract: monolithic markdown in content[0].text; details.execution preserves only exit code and residual diagnostics.",
      "Formatting contract: output uses `@@@ <path> | <language>` headers, `> Lines:` metadata, and fenced code blocks matching `compress_files.py`.",
      "Line-number behavior: fenced code block lines always include original source line-number prefixes.",
    ],
    renderResult: buildStructuredToolRenderResult("req-compress"),
    parameters: compressSchema,
    async execute(_toolCallId, params) {
      const contextPath = getRuntimeContextPath(process.cwd());
      const projectBase = getProjectBase(contextPath);
      const config = loadProjectConfig(projectBase);
      return executeMonolithicTool(() => runCompress(
        contextPath,
        config,
      ));
    },
  });

  const searchSchema = Type.Object(
    {
      tag: Type.String({ description: "Pipe-separated construct-tag filter applied case-insensitively; unsupported tags are ignored" }),
      pattern: Type.String({ description: "JavaScript RegExp applied to construct names only; use ^...$ for exact-name matching" }),
    },
    {
      description: buildSearchToolSchemaDescription("configured-source-directories"),
    },
  );

  pi.registerTool({
    name: "req-search",
    label: "req-search",
    description: "Scope: configured project source directories. Return the monolithic construct-search markdown report in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic construct-search markdown report from the configured source directories.",
    promptGuidelines: buildSearchToolPromptGuidelines("configured-source-directories"),
    renderResult: buildStructuredToolRenderResult("req-search"),
    parameters: searchSchema,
    async execute(_toolCallId, params) {
      const contextPath = getRuntimeContextPath(process.cwd());
      const projectBase = getProjectBase(contextPath);
      const config = loadProjectConfig(projectBase);
      return executeMonolithicTool(() => runSearch(
        contextPath,
        params.tag,
        params.pattern,
        config,
      ));
    },
  });

  pi.registerTool({
    name: "req-tokens",
    label: "req-tokens",
    description: "Scope: canonical docs from the configured docs-dir. Return the monolithic token pack summary in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic token summary for canonical documentation files.",
    promptGuidelines: [
      "Scope: no params; resolve docs-dir from project config; target canonical docs REQUIREMENTS.md, WORKFLOW.md, and REFERENCES.md.",
      "Output contract: monolithic pack-summary text in content[0].text; details.execution preserves only exit code and residual diagnostics.",
      "Behavior contract: missing canonical docs surface through details.execution diagnostics; the tool fails when no processable canonical docs remain.",
    ],
    renderResult: buildStructuredToolRenderResult("req-tokens"),
    parameters: tokensSchema,
    async execute() {
      const contextPath = getRuntimeContextPath(process.cwd());
      const projectBase = getProjectBase(contextPath);
      const config = loadProjectConfig(projectBase);
      return executeMonolithicTool(() => runTokens(contextPath, config));
    },
  });

  pi.registerTool({
    name: "req-files-static-check",
    label: "req-files-static-check",
    description: "Scope: explicit files. Return the monolithic static-check report in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic explicit-file static-check report for the current project configuration.",
    promptGuidelines: [
      "Input contract: files[]. Scope is explicit caller-selected files resolved from the current working directory.",
      "Output contract: monolithic text in content[0].text; details.execution preserves only exit code and residual diagnostics.",
      "Configuration contract: checker selection is derived from the cwd-resolved static-check configuration and file extensions only.",
      "Failure contract: execution diagnostics preserve failing checker output and skipped-input warnings.",
    ],
    renderResult: buildStructuredToolRenderResult("req-files-static-check"),
    parameters: multiFileSchema,
    async execute(_toolCallId, params) {
      const contextPath = getRuntimeContextPath(process.cwd());
      const projectBase = getProjectBase(contextPath);
      const config = loadProjectConfig(projectBase);
      return executeMonolithicTool(() => runFilesStaticCheck(params.files, projectBase, config));
    },
  });

  const staticCheckSchema = Type.Object(
    {},
    {
      description: "Input contract: no params. Scope is the configured src-dir plus tests-dir selection after fixture exclusion. Output contract: monolithic text in content[0].text plus details.execution diagnostics.",
    },
  );
  pi.registerTool({
    name: "req-static-check",
    label: "req-static-check",
    description: "Scope: configured source and test directories. Return the monolithic static-check report in content[0].text and keep only execution metadata in details.execution.",
    promptSnippet: "Return the monolithic project static-check report for the current configuration.",
    promptGuidelines: [
      "Input contract: no params. Scope is src-dir plus tests-dir from the cwd-derived project configuration.",
      "Output contract: monolithic text in content[0].text; details.execution preserves only exit code and residual diagnostics.",
      "Selection contract: tests/fixtures and <tests-dir>/fixtures are excluded before checker dispatch; entries with effective scan-by-config TRUE run one config-file invocation from the project base, or one deterministic missing-config warning plus one batched per-file fallback invocation when the command config file is absent; entries with scan-by-dir TRUE run one recursive invocation over src-dir plus tests-dir; remaining entries run per file.",
      "Failure contract: execution diagnostics preserve failing checker output and skipped-selection warnings.",
    ],
    renderResult: buildStructuredToolRenderResult("req-static-check"),
    parameters: staticCheckSchema,
    async execute() {
      const contextPath = getRuntimeContextPath(process.cwd());
      const projectBase = getProjectBase(contextPath);
      const config = loadProjectConfig(projectBase);
      return executeMonolithicTool(() => runProjectStaticCheck(contextPath, config));
    },
  });

  const resultJsonValidatorSchema = Type.Object(
    {
      content: Type.Optional(Type.String({
        description: "Raw final-output JSON message text to validate inline; omit when files are supplied",
      })),
      files: Type.Optional(Type.Array(
        Type.String({ description: "Project-relative or absolute file path resolved from the current working directory when not already absolute" }),
        { description: "Explicit file list preserved in caller order; every entry is read as UTF-8 text and validated as JSON" },
      )),
    },
    {
      description: "Input contract: optional content string plus optional files[]; at least one must be supplied. Scope: the agent's final output JSON message only, independent of project configuration. Output contract: monolithic markdown verdict in content[0].text plus details.execution diagnostics. Every record is checked for JSON syntax AND the mandatory final-output fields (result, summary, next_commands); invalid JSON is reported as an invalid verdict record and never fails the tool; only malformed requests fail.",
    },
  );

  pi.registerTool({
    name: "req-result-json-validator",
    label: "req-result-json-validator",
    description: "Scope: the agent's final output JSON message (the single JSON object emitted as the complete final response/result). Validate its JSON syntax AND the final-output mandatory-field contract (result exactly \"ok\" or \"error\", summary string, next_commands array); return the monolithic markdown verdict in content[0].text and keep only execution metadata in details.execution. This tool is NOT a generic JSON validator: it imposes mandatory content constraints, so syntactically valid JSON without the mandatory fields is reported contract-invalid. Use it ONLY on the final output JSON object immediately before emitting it; NEVER use it to validate arbitrary JSON files, configuration payloads, or intermediate data.",
    promptSnippet: "Return the monolithic final-output JSON contract verdict for the caller-supplied final response JSON.",
    promptGuidelines: [
      "Input contract: optional content string plus optional files[]; the tool fails with a deterministic diagnostic when neither is supplied. Scope is the agent's final output JSON message only, independent of project configuration.",
      "Output contract: monolithic markdown verdict in content[0].text with one `@@@ <label> | JSON` record per input carrying Result, the Final-output contract marker, mandatory-field issue bullets, root type, structural counts, parser line/column diagnostics for invalid JSON, and character plus cl100k_base token facts; details.execution preserves only exit code and residual diagnostics.",
      "Behavior contract: invalid JSON is reported as an invalid verdict record and never throws; unreadable file entries surface as failed records without aborting remaining entries.",
      "Content contract: every parsed record is validated against the orchestration final-output mandatory fields — result exactly \"ok\" or \"error\", summary string, next_commands array — so valid JSON lacking these fields is reported contract-invalid; absent optional report fields are tolerated.",
      "Usage contract: use this tool ONLY to validate the complete final output JSON message immediately before emitting it. Do NOT use it for generic JSON validation: it imposes mandatory-field content constraints beyond syntax, so arbitrary JSON documents, configuration payloads, fixtures, and intermediate data fail the contract even when syntactically valid.",
    ],
    renderResult: buildStructuredToolRenderResult("req-result-json-validator"),
    parameters: resultJsonValidatorSchema,
    async execute(_toolCallId, params) {
      return executeMonolithicTool(() => runResultJsonValidator(params));
    },
  });
}

/**
 * @brief Builds the shared settings-menu choices for startup-tool management.
 * @details Serializes startup-tool actions into right-valued menu rows consumed by the shared settings-menu renderer while omitting the removed status-reference action. Runtime is O(t) in configurable-tool count. No external state is mutated.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered startup-tool menu choices.
 * @satisfies REQ-007, REQ-150, REQ-151, REQ-152, REQ-153, REQ-154, REQ-193
 */
function buildPiUsereqToolsMenuChoices(pi: ExtensionAPI, config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  const tools = getPiUsereqStartupTools(pi);
  return [
    {
      id: "enable-tools",
      label: "Enable tools",
      value: `${getConfiguredEnabledPiUsereqTools(config).length} enabled`,
      description: "Open the per-tool enablement menu for configurable startup tools.",
    },
    {
      id: "enable-all-tools",
      label: "Enable all configurable tools",
      value: `${tools.length} targets`,
      description: "Enable every configurable startup tool for future session starts.",
    },
    {
      id: "disable-all-tools",
      label: "Disable all configurable tools",
      value: `${tools.length} targets`,
      description: "Disable every configurable startup tool for future session starts.",
    },
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented default startup-tool selection.",
    }),
  ];
}

/**
 * @brief Builds the shared settings-menu choices for per-tool startup toggles.
 * @details Exposes every configurable startup tool as one row whose right-side value reports the current enabled state, preserves the documented custom/files/embedded/default-disabled ordering, and appends a value-less subtree-local `Reset defaults` row. Runtime is O(t) in configurable-tool count. No external state is mutated.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered per-tool toggle choices.
 * @satisfies REQ-007, REQ-151, REQ-152, REQ-153, REQ-154, REQ-231, REQ-232
 */
function buildPiUsereqToolToggleChoices(pi: ExtensionAPI, config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  const enabledTools = new Set(getConfiguredEnabledPiUsereqTools(config));
  return [
    ...getPiUsereqStartupTools(pi).map((tool) => ({
      id: tool.name,
      label: tool.name,
      value: enabledTools.has(tool.name) ? "on" : "off",
      values: ["on", "off"],
      description: tool.description ?? `Toggle startup activation for ${tool.name}.`,
    })),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented default startup-tool selection.",
    }),
  ];
}

/**
 * @brief Runs the interactive active-tool configuration menu.
 * @details Synchronizes runtime active tools with the effective config, renders startup-tool actions through the shared settings-menu UI, persists enablement changes into global configuration, preserves the documented per-tool ordering, and updates configuration state in response to selections until the user exits. Runtime depends on user interaction count. Side effects include UI updates, active-tool changes, and config mutation.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @return {Promise<void>} Promise resolved when the menu closes.
 * @satisfies REQ-007, REQ-063, REQ-064, REQ-150, REQ-151, REQ-152, REQ-153, REQ-154, REQ-193, REQ-231, REQ-232
 */
async function configurePiUsereqToolsMenu(
  pi: ExtensionAPI,
  ctx: ExtensionCommandContext,
  config: UseReqConfig,
  onConfigChange: () => void,
): Promise<void> {
  applyConfiguredPiUsereqTools(pi, config);
  let focusedChoiceId: string | undefined;
  while (true) {
    const tools = getPiUsereqStartupTools(pi);
    const enabledTools = new Set(getConfiguredEnabledPiUsereqTools(config));
    const choice = await showPiUsereqSettingsMenu(ctx, "Enable tools", buildPiUsereqToolsMenuChoices(pi, config), {
      initialSelectedId: focusedChoiceId,
    });

    if (!choice) {
      return;
    }
    focusedChoiceId = choice;

    if (choice === "enable-all-tools") {
      setConfiguredPiUsereqTools(pi, config, tools.map((tool) => tool.name));
      onConfigChange();
      ctx.ui.notify("Enabled all configurable active tools", "info");
      continue;
    }

    if (choice === "disable-all-tools") {
      setConfiguredPiUsereqTools(pi, config, []);
      onConfigChange();
      ctx.ui.notify("Disabled all configurable active tools", "info");
      continue;
    }

    if (choice === "reset-defaults") {
      const approved = await confirmResetChanges(
        ctx,
        "Confirm Enable tools reset",
        [{
          label: "Enable tools",
          previousValue: String(getConfiguredEnabledPiUsereqTools(config).length),
          nextValue: String(normalizeEnabledPiUsereqTools(undefined).length),
        }].filter((change) => change.previousValue !== change.nextValue),
        "Approve restoring the documented default startup-tool selection.",
        "Abort the startup-tool reset and keep the current values.",
      );
      if (!approved) {
        ctx.ui.notify("Aborted startup-tool reset", "info");
        continue;
      }
      setConfiguredPiUsereqTools(pi, config, normalizeEnabledPiUsereqTools(undefined));
      onConfigChange();
      ctx.ui.notify("Restored default configurable active tools", "info");
      continue;
    }

    if (choice === "enable-tools") {
      const selectedToolName = await showPiUsereqSettingsMenu(ctx, "Enable tools", buildPiUsereqToolToggleChoices(pi, config), {
        getChoices: () => buildPiUsereqToolToggleChoices(pi, config),
        onChange: (toolName, newValue) => {
          const enabledTools = new Set(getConfiguredEnabledPiUsereqTools(config));
          if (newValue === "on") {
            enabledTools.add(toolName as PiUsereqStartupToolName);
          } else {
            enabledTools.delete(toolName as PiUsereqStartupToolName);
          }
          setConfiguredPiUsereqTools(
            pi,
            config,
            getPiUsereqStartupTools(pi)
              .map((tool) => tool.name)
              .filter((currentToolName) => enabledTools.has(currentToolName)),
          );
          onConfigChange();
          ctx.ui.notify(
            `${newValue === "on" ? "Enabled" : "Disabled"} ${toolName}`,
            "info",
          );
        },
      });
      if (!selectedToolName) {
        continue;
      }
      if (selectedToolName === "reset-defaults") {
        const approved = await confirmResetChanges(
          ctx,
          "Confirm Enable tools reset",
          [{
            label: "Enable tools",
            previousValue: String(getConfiguredEnabledPiUsereqTools(config).length),
            nextValue: String(normalizeEnabledPiUsereqTools(undefined).length),
          }].filter((change) => change.previousValue !== change.nextValue),
          "Approve restoring the documented default startup-tool selection.",
          "Abort the startup-tool reset and keep the current values.",
        );
        if (!approved) {
          ctx.ui.notify("Aborted startup-tool reset", "info");
          continue;
        }
        setConfiguredPiUsereqTools(pi, config, normalizeEnabledPiUsereqTools(undefined));
        onConfigChange();
        ctx.ui.notify("Restored default configurable active tools", "info");
        continue;
      }
      if (enabledTools.has(selectedToolName)) {
        enabledTools.delete(selectedToolName);
      } else {
        enabledTools.add(selectedToolName);
      }
      setConfiguredPiUsereqTools(pi, config, tools.map((tool) => tool.name).filter((toolName) => enabledTools.has(toolName)));
      onConfigChange();
      ctx.ui.notify(
        `${enabledTools.has(selectedToolName) ? "Enabled" : "Disabled"} ${selectedToolName}`,
        "info",
      );
    }
  }
}

/**
 * @brief Resolves one static-check language config for menu rendering.
 * @details Returns the configured per-language static-check object when present and otherwise synthesizes a disabled empty-language object so menu code can render all supported languages deterministically. Runtime is O(1). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] language {string} Canonical language name.
 * @return {StaticCheckLanguageConfig} Resolved per-language config object.
 */
function getStaticCheckLanguageConfigForMenu(
  config: UseReqConfig,
  language: string,
): StaticCheckLanguageConfig {
  return config["static-check"][language] ?? createStaticCheckLanguageConfig([]);
}

/**
 * @brief Counts languages that currently expose at least one configured checker.
 * @details Treats configured-but-disabled languages as configured when their checker list is non-empty so removal actions remain deterministic. Runtime is O(l). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {number} Number of languages with at least one configured checker.
 */
function countConfiguredStaticCheckLanguages(config: UseReqConfig): number {
  return Object.values(config["static-check"]).filter((languageConfig) => languageConfig.checkers.length > 0).length;
}

/**
 * @brief Counts languages whose static-check enable flag is on.
 * @details Counts only languages whose persisted per-language config explicitly sets `enabled=enable`, regardless of checker count. Runtime is O(l). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {number} Number of enabled languages.
 */
function countEnabledStaticCheckLanguages(config: UseReqConfig): number {
  return Object.values(config["static-check"]).filter((languageConfig) => languageConfig.enabled === "enable").length;
}

/**
 * @brief Restores the documented static-check default configuration.
 * @details Replaces the mutable config subtree with a fresh clone of the documented per-language defaults so menu reset actions restore both enable flags and checker lists in one step. Runtime is O(l + c). Side effect: mutates `config`.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @return {void} No return value.
 * @satisfies REQ-250, REQ-251, REQ-252
 */
function resetStaticCheckConfig(config: UseReqConfig): void {
  config["static-check"] = getDefaultStaticCheckConfig();
}

/**
 * @brief Summarizes enabled and configured static-check languages.
 * @details Counts enabled languages and languages with at least one checker, then emits one compact summary string suitable for the top-level configuration menu. Runtime is O(l). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {string} Compact summary string.
 */
function formatStaticCheckLanguagesSummary(config: UseReqConfig): string {
  return `${countEnabledStaticCheckLanguages(config)} enabled • ${countConfiguredStaticCheckLanguages(config)} configured`;
}

/**
 * @brief Builds the shared settings-menu choices for static-check management.
 * @details Serializes guided Command-oriented add and remove actions, renders one direct on/off toggle row for every supported language, and appends canonical terminal rows while omitting raw-spec and reference-only actions. Runtime is O(l). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered static-check menu choices.
 * @satisfies REQ-008, REQ-150, REQ-151, REQ-152, REQ-153, REQ-154, REQ-160, REQ-161, REQ-193, REQ-248, REQ-345, REQ-347
 */
function buildStaticCheckMenuChoices(config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  const supportedLanguages = getSupportedStaticCheckLanguageSupport();
  const configuredLanguageCount = countConfiguredStaticCheckLanguages(config);
  return [
    {
      id: "add-static-check-entry",
      label: "Add static code checker",
      value: `${supportedLanguages.length} languages`,
      description: "Select a supported language, then configure one Command static-check executable.",
    },
    {
      id: "view-static-check-entry",
      label: "View static code checker",
      value: configuredLanguageCount > 0 ? `${configuredLanguageCount} configured` : "(none)",
      description: "Inspect the configured Command static-check entries for every language without mutating configuration.",
    },
    {
      id: "remove-static-check-entry",
      label: "Remove static code checker",
      value: configuredLanguageCount > 0 ? `${configuredLanguageCount} configured` : "(none)",
      description: "Preview and confirm removal of every configured static-check entry for one language.",
    },
    {
      id: "reset-static-check-entry",
      label: "Reset static code checker",
      value: "embedded defaults",
      description: "Restore the documented per-language static-check defaults after explicit confirmation.",
    },
    ...supportedLanguages.map(({ language, extensions }) => {
      const languageConfig = getStaticCheckLanguageConfigForMenu(config, language);
      const configuredCount = languageConfig.checkers.length;
      const suffix = configuredCount === 1 ? "checker" : "checkers";
      return {
        id: `toggle-static-check-language:${language}`,
        label: language,
        value: languageConfig.enabled === "enable" ? "on" : "off",
        values: ["on", "off"],
        description: `Toggle static-check execution for ${language}. Configured ${configuredCount} ${suffix}. Supported extensions: ${extensions.join(", ")}.`,
      };
    }),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented per-language static-check defaults.",
    }),
  ];
}

/**
 * @brief Builds the shared settings-menu choices for supported static-check languages.
 * @details Exposes every supported language as one row whose right-side value reports extensions, enablement, and configured checker count for guided Command configuration flows, then appends subtree-local terminal rows. Runtime is O(l). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered language-choice vector.
 */
function buildSupportedStaticCheckLanguageChoices(config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  return [
    ...getSupportedStaticCheckLanguageSupport().map(({ language, extensions }) => {
      const languageConfig = getStaticCheckLanguageConfigForMenu(config, language);
      const configuredCount = languageConfig.checkers.length;
      const suffix = configuredCount === 1 ? "checker" : "checkers";
      return {
        id: language,
        label: language,
        value: `${extensions.join(", ")} • ${languageConfig.enabled === "enable" ? "on" : "off"} • ${configuredCount} ${suffix}`,
        description: `Configure the Command static-check entries for ${language}. Supported extensions: ${extensions.join(", ")}.`,
      };
    }),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented per-language static-check defaults.",
    }),
  ];
}

/**
 * @brief Builds the shared settings-menu choices for configured static-check languages.
 * @details Exposes only languages whose checker lists are non-empty so removal remains deterministic, then appends subtree-local terminal rows. Runtime is O(l). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered configured-language vector.
 */
function buildConfiguredStaticCheckLanguageChoices(config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  return [
    ...getSupportedStaticCheckLanguageSupport()
      .filter(({ language }) => getStaticCheckLanguageConfigForMenu(config, language).checkers.length > 0)
      .map(({ language, extensions }) => {
        const languageConfig = getStaticCheckLanguageConfigForMenu(config, language);
        return {
          id: language,
          label: language,
          value: `${extensions.join(", ")} • ${languageConfig.checkers.length} configured`,
          description: `Remove every configured static-check entry for ${language}.`,
        };
      }),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented per-language static-check defaults.",
    }),
  ];
}

/**
 * @brief Formats one static-check checker entry as a compact command summary.
 * @details Joins the module command plus its parameter list into a single shell-like token sequence so inspection and confirmation menus can render checker identity deterministically. Runtime is O(p) in parameter count. No external state is mutated.
 * @param[in] entry {StaticCheckEntry} Static-check configuration entry.
 * @return {string} Compact command summary string.
 */
function formatStaticCheckCheckerEntry(entry: StaticCheckEntry): string {
  const cmd = typeof entry.cmd === "string" ? entry.cmd.trim() : "";
  const params = Array.isArray(entry.params) ? entry.params.map(String) : [];
  return [cmd, ...params].filter((value) => value !== "").join(" ");
}

/**
 * @brief Summarizes every configured checker for one language as a delimited command list.
 * @details Joins each checker entry summary with `; ` so the value column exposes the full language configuration in one row. Runtime is O(c * p). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] language {string} Canonical language name.
 * @return {string} Delimited checker summary string, or `(none)` when no checkers are configured.
 */
function formatStaticCheckLanguageCheckerSummary(config: UseReqConfig, language: string): string {
  const checkers = getStaticCheckLanguageConfigForMenu(config, language).checkers;
  if (checkers.length === 0) {
    return "(none)";
  }
  return checkers.map(formatStaticCheckCheckerEntry).join("; ");
}

/**
 * @brief Builds the shared settings-menu choices for the read-only static-check inspection submenu.
 * @details Exposes only configured languages as disabled rows whose value column renders the full checker command list, appends one selectable `Close` row, and emits a disabled placeholder when no language is configured so the submenu never mutates configuration. Runtime is O(l * c * p). No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered read-only inspection choices.
 * @satisfies REQ-346
 */
function buildStaticCheckViewChoices(config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  const configured = getSupportedStaticCheckLanguageSupport()
    .filter(({ language }) => getStaticCheckLanguageConfigForMenu(config, language).checkers.length > 0);
  if (configured.length === 0) {
    return [
      {
        id: "view-static-check-empty",
        label: "No configured static checkers",
        value: "(none)",
        description: "Configure at least one Command static-check entry before inspecting configuration.",
        disabled: true,
        labelTone: "dim",
        valueTone: "dim",
      },
      {
        id: "view-static-check-close",
        label: "Close",
        value: "",
        description: "Close the static-check inspection view and return to the previous menu.",
      },
    ];
  }
  return [
    ...configured.map(({ language, extensions }) => {
      const languageConfig = getStaticCheckLanguageConfigForMenu(config, language);
      const summary = formatStaticCheckLanguageCheckerSummary(config, language);
      const checkerCount = languageConfig.checkers.length;
      const suffix = checkerCount === 1 ? "checker" : "checkers";
      return {
        id: `view-static-check-language:${language}`,
        label: language,
        value: summary,
        description: `Read-only inspection of the configured Command static-check entries for ${language}. Supported extensions: ${extensions.join(", ")}. ${checkerCount} ${suffix}.`,
        disabled: true,
        labelTone: "dim" as const,
        valueTone: "dim" as const,
      };
    }),
    {
      id: "view-static-check-close",
      label: "Close",
      value: "",
      description: "Close the static-check inspection view and return to the previous menu.",
    },
  ];
}

/**
 * @brief Builds the confirmation submenu choices for removing one configured static-check language.
 * @details Renders each configured checker as a disabled preview row, appends explicit approve and abort actions, and falls back to one disabled no-op row when the language has no checkers. Runtime is O(c * p). No external state is mutated.
 * @param[in] language {string} Canonical language name targeted for removal.
 * @param[in] checkers {StaticCheckEntry[]} Configured checker entries that removal would clear.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered removal-confirmation choices.
 * @satisfies REQ-349
 */
function buildStaticCheckRemovalConfirmationChoices(
  language: string,
  checkers: StaticCheckEntry[],
): PiUsereqSettingsMenuChoice[] {
  const previewRows = checkers.length > 0
    ? checkers.map((entry, index) => ({
      id: `removal-preview:${language}:${index}`,
      label: formatStaticCheckCheckerEntry(entry),
      value: `${language} checker`,
      description: `Remove the configured Command static-check entry ${formatStaticCheckCheckerEntry(entry)} from ${language}.`,
      disabled: true,
      labelTone: "dim" as const,
      valueTone: "dim" as const,
    }))
    : [{
      id: `removal-preview:${language}:none`,
      label: `No configured checkers for ${language}`,
      value: "nothing to remove",
      description: `No configured static-check entries exist for ${language}.`,
      disabled: true,
      labelTone: "dim" as const,
      valueTone: "dim" as const,
    }];
  return [
    ...previewRows,
    {
      id: "removal-approve",
      label: "Approve removal",
      value: `${checkers.length} ${checkers.length === 1 ? "checker" : "checkers"}`,
      description: `Remove every configured static-check entry for ${language}.`,
    },
    {
      id: "removal-abort",
      label: "Abort removal",
      value: "keep current",
      description: `Keep the configured static-check entries for ${language}.`,
    },
  ];
}

/**
 * @brief Opens one explicit removal-confirmation submenu for a configured static-check language.
 * @details Renders the targeted checker entries before removal and returns `true` only when the user selects the explicit approval action. Runtime depends on user interaction count. Side effects are limited to transient custom-UI rendering.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in] language {string} Canonical language name targeted for removal.
 * @param[in] checkers {StaticCheckEntry[]} Configured checker entries that removal would clear.
 * @return {Promise<boolean>} `true` when the removal is explicitly approved.
 * @satisfies REQ-349
 */
async function confirmStaticCheckRemoval(
  ctx: ExtensionCommandContext,
  language: string,
  checkers: StaticCheckEntry[],
): Promise<boolean> {
  const choice = await showPiUsereqSettingsMenu(
    ctx,
    `Remove static code checker: ${language}`,
    buildStaticCheckRemovalConfirmationChoices(language, checkers),
  );
  return choice === "removal-approve";
}

/**
 * @brief Runs the interactive static-check configuration menu.
 * @details Lets the user add, inspect, confirm-before-remove, and reset global Command entries, toggle direct local per-language enable flags, and reset the subtree to documented defaults through the shared settings-menu renderer until the user exits. Runtime depends on user interaction count. Side effects include UI updates and config mutation.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in,out] config {UseReqConfig} Mutable configuration object.
 * @return {Promise<void>} Promise resolved when the menu closes.
 * @satisfies REQ-008, REQ-151, REQ-152, REQ-153, REQ-154, REQ-160, REQ-161, REQ-193, REQ-195, REQ-248, REQ-253, REQ-345, REQ-346, REQ-347, REQ-348, REQ-349
 */
async function configureStaticCheckMenu(
  ctx: ExtensionCommandContext,
  config: UseReqConfig,
  onConfigChange: () => void,
): Promise<void> {
  let focusedChoiceId: string | undefined;
  while (true) {
    const staticChoice = await showPiUsereqSettingsMenu(ctx, "Language static code checkers", buildStaticCheckMenuChoices(config), {
      initialSelectedId: focusedChoiceId,
      getChoices: () => buildStaticCheckMenuChoices(config),
      onChange: (choiceId, newValue) => {
        if (choiceId.startsWith("toggle-static-check-language:")) {
          const language = choiceId.slice("toggle-static-check-language:".length);
          config["static-check"][language] ??= createStaticCheckLanguageConfig([]);
          config["static-check"][language]!.enabled = newValue === "on" ? "enable" : "disable";
          onConfigChange();
          ctx.ui.notify(
            `${newValue === "on" ? "Enabled" : "Disabled"} static-check for ${language}`,
            "info",
          );
        }
      },
    });

    if (!staticChoice) {
      return;
    }
    focusedChoiceId = staticChoice;

    if (staticChoice.startsWith("toggle-static-check-language:")) {
      const language = staticChoice.slice("toggle-static-check-language:".length);
      config["static-check"][language] ??= createStaticCheckLanguageConfig([]);
      const languageConfig = config["static-check"][language]!;
      languageConfig.enabled = languageConfig.enabled === "enable" ? "disable" : "enable";
      onConfigChange();
      ctx.ui.notify(
        `${languageConfig.enabled === "enable" ? "Enabled" : "Disabled"} static-check for ${language}`,
        "info",
      );
      continue;
    }

    if (staticChoice === "add-static-check-entry") {
      const selectedLanguage = await showPiUsereqSettingsMenu(ctx, "static-check language", buildSupportedStaticCheckLanguageChoices(config));
      if (!selectedLanguage) {
        continue;
      }
      if (selectedLanguage === "reset-defaults") {
        const approved = await confirmResetChanges(
          ctx,
          "Confirm static-check reset",
          [{
            label: "Language static code checkers",
            previousValue: formatStaticCheckLanguagesSummary(config),
            nextValue: formatStaticCheckLanguagesSummary({ ...config, "static-check": getDefaultStaticCheckConfig() }),
          }].filter((change) => change.previousValue !== change.nextValue),
          "Approve restoring the documented per-language static-check defaults.",
          "Abort the static-check reset and keep the current values.",
        );
        if (!approved) {
          ctx.ui.notify("Aborted static-check reset", "info");
          continue;
        }
        resetStaticCheckConfig(config);
        onConfigChange();
        ctx.ui.notify("Restored default static code checker configuration", "info");
        continue;
      }

      const cmd = await ctx.ui.input(`Command executable for ${selectedLanguage}`, "");
      if (!cmd?.trim()) {
        ctx.ui.notify(`Command executable is required for ${selectedLanguage}`, "error");
        continue;
      }

      const entry: StaticCheckEntry = { module: "Command", cmd: cmd.trim() };
      const paramsInput = await ctx.ui.input(
        `Additional parameters for Command on ${selectedLanguage} (optional, shell-style)`,
        "",
      );
      const params = paramsInput?.trim() ? shellSplit(paramsInput.trim()) : [];
      if (params.length > 0) {
        entry.params = params;
      }

      config["static-check"][selectedLanguage] ??= createStaticCheckLanguageConfig([]);
      config["static-check"][selectedLanguage]!.enabled = "enable";
      config["static-check"][selectedLanguage]!.checkers.push(entry);
      onConfigChange();
      ctx.ui.notify(`Added ${entry.module} checker for ${selectedLanguage}`, "info");
      continue;
    }

    if (staticChoice === "view-static-check-entry") {
      await showPiUsereqSettingsMenu(ctx, "View static code checker", buildStaticCheckViewChoices(config));
      continue;
    }

    if (staticChoice === "remove-static-check-entry") {
      const configuredLanguage = await showPiUsereqSettingsMenu(ctx, "Remove static code checker", buildConfiguredStaticCheckLanguageChoices(config));
      if (!configuredLanguage) {
        continue;
      }
      if (configuredLanguage === "reset-defaults") {
        const approved = await confirmResetChanges(
          ctx,
          "Confirm static-check reset",
          [{
            label: "Language static code checkers",
            previousValue: formatStaticCheckLanguagesSummary(config),
            nextValue: formatStaticCheckLanguagesSummary({ ...config, "static-check": getDefaultStaticCheckConfig() }),
          }].filter((change) => change.previousValue !== change.nextValue),
          "Approve restoring the documented per-language static-check defaults.",
          "Abort the static-check reset and keep the current values.",
        );
        if (!approved) {
          ctx.ui.notify("Aborted static-check reset", "info");
          continue;
        }
        resetStaticCheckConfig(config);
        onConfigChange();
        ctx.ui.notify("Restored default static code checker configuration", "info");
        continue;
      }
      const targetedCheckers = getStaticCheckLanguageConfigForMenu(config, configuredLanguage).checkers;
      const removalApproved = await confirmStaticCheckRemoval(ctx, configuredLanguage, targetedCheckers);
      if (!removalApproved) {
        ctx.ui.notify(`Aborted removal of static-check entries for ${configuredLanguage}`, "info");
        continue;
      }
      config["static-check"][configuredLanguage] = createStaticCheckLanguageConfig([]);
      onConfigChange();
      ctx.ui.notify(`Removed static-check entries for ${configuredLanguage}`, "info");
      continue;
    }

    if (staticChoice === "reset-static-check-entry") {
      const approved = await confirmResetChanges(
        ctx,
        "Confirm static-check reset",
        [{
          label: "Language static code checkers",
          previousValue: formatStaticCheckLanguagesSummary(config),
          nextValue: formatStaticCheckLanguagesSummary({ ...config, "static-check": getDefaultStaticCheckConfig() }),
        }].filter((change) => change.previousValue !== change.nextValue),
        "Approve restoring the documented per-language static-check defaults.",
        "Abort the static-check reset and keep the current values.",
      );
      if (!approved) {
        ctx.ui.notify("Aborted static-check reset", "info");
        continue;
      }
      resetStaticCheckConfig(config);
      onConfigChange();
      ctx.ui.notify("Restored default static code checker configuration", "info");
      continue;
    }

    if (staticChoice === "reset-defaults") {
      const approved = await confirmResetChanges(
        ctx,
        "Confirm static-check reset",
        [{
          label: "Language static code checkers",
          previousValue: formatStaticCheckLanguagesSummary(config),
          nextValue: formatStaticCheckLanguagesSummary({ ...config, "static-check": getDefaultStaticCheckConfig() }),
        }].filter((change) => change.previousValue !== change.nextValue),
        "Approve restoring the documented per-language static-check defaults.",
        "Abort the static-check reset and keep the current values.",
      );
      if (!approved) {
        ctx.ui.notify("Aborted static-check reset", "info");
        continue;
      }
      resetStaticCheckConfig(config);
      onConfigChange();
      ctx.ui.notify("Restored default static code checker configuration", "info");
    }
  }
}

/**
 * @brief Summarizes the `Context Files` flag state with measured sizes and context occupancy for the top-level menu value column.
 * @details Renders the three context-file flags as compact `name:on|off` segments in the documented order, appending `(<chars>c/<tokens>t)` measured size facts to every enabled segment, then appends the occupancy suffix computed from the enabled existing token total against the selected model max input context (`[<percent>% context]`, or `[<percent>%/1.0M* context]` with the documented fallback) whenever that total contributes tokens, wrapping the unchanged suffix in intense-red ANSI styling through the shared threshold helper when the displayed percentage exceeds the documented 80-percent menu alert threshold, while disabled segments stay plain `name:off`. Runtime is O(1) in segment count. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] sizes {Record<ContextFileName, ContextFileSizeFacts>} Measured context-file size facts keyed by canonical file name.
 * @param[in] maxContextTokens {number | undefined} Selected model max input context tokens; undefined selects the documented 1,000,000-token fallback.
 * @return {string} Compact `Context Files` summary string with the threshold-styled occupancy suffix.
 * @satisfies REQ-327, REQ-376, REQ-402, REQ-403, REQ-404, REQ-405, REQ-768
 */
function formatContextFilesSummary(
  config: UseReqConfig,
  sizes: Record<ContextFileName, ContextFileSizeFacts>,
  maxContextTokens?: number | undefined,
): string {
  const segments = [
    `requirements:${config["context-files-requirements"] ? `on(${formatContextFileSize(sizes["REQUIREMENTS.md"])})` : "off"}`,
    `references:${config["context-files-references"] ? `on(${formatContextFileSize(sizes["REFERENCES.md"])})` : "off"}`,
    `workflow:${config["context-files-workflow"] ? `on(${formatContextFileSize(sizes["WORKFLOW.md"])})` : "off"}`,
  ];
  const summary = segments.join(" \u2022 ");
  const totalTokens = sumEnabledContextFileTokens(config, sizes);
  return totalTokens > 0
    ? `${summary} ${formatConfigMenuContextOccupancySuffix(computeContextOccupancyFacts(totalTokens, maxContextTokens))}`
    : summary;
}

/**
 * @brief Builds the shared settings-menu choices for the `Context Files` submenu.
 * @details Exposes one inline toggle row per context file in the documented `REQUIREMENTS.md`, `REFERENCES.md`, `WORKFLOW.md` order whose value renders `on|off • <chars>c/<tokens>t` measured size facts plus a per-file context-occupancy suffix computed from that row's measured token count against the selected model max input context (or the documented 1,000,000-token fallback), omitted for rows whose measured token count is zero, with the suffix wrapped in intense-red ANSI styling through the shared threshold helper when that row's displayed percentage exceeds the documented 80-percent menu alert threshold, followed by a value-less subtree-local `Reset defaults` row. Cycle values embed the same measured facts and per-file occupancy suffix so inline toggling keeps the size estimate visible while persisting the on|off state. Runtime is O(1) in row count. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] sizes {Record<ContextFileName, ContextFileSizeFacts>} Measured context-file size facts keyed by canonical file name.
 * @param[in] maxContextTokens {number | undefined} Selected model max input context tokens; undefined selects the documented 1,000,000-token fallback.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered `Context Files` submenu choices.
 * @satisfies REQ-327, REQ-328, REQ-333, REQ-375, REQ-403, REQ-404, REQ-406, REQ-412, REQ-769
 */
function buildContextFilesMenuChoices(
  config: UseReqConfig,
  sizes: Record<ContextFileName, ContextFileSizeFacts>,
  maxContextTokens?: number | undefined,
): PiUsereqSettingsMenuChoice[] {
  const buildRow = (
    id: "context-files-requirements" | "context-files-references" | "context-files-workflow",
    fileName: ContextFileName,
    description: string,
  ): PiUsereqSettingsMenuChoice => {
    const occupancySuffix = sizes[fileName].tokens > 0
      ? ` ${formatConfigMenuContextOccupancySuffix(computeContextOccupancyFacts(sizes[fileName].tokens, maxContextTokens))}`
      : "";
    const sizedOn = `on \u2022 ${formatContextFileSize(sizes[fileName])}${occupancySuffix}`;
    const sizedOff = `off \u2022 ${formatContextFileSize(sizes[fileName])}${occupancySuffix}`;
    return {
      id,
      label: fileName,
      value: config[id] ? sizedOn : sizedOff,
      values: [sizedOn, sizedOff],
      description,
    };
  };
  return [
    buildRow(
      "context-files-requirements",
      "REQUIREMENTS.md",
      "Toggle injection of REQUIREMENTS.md into the prompt context through `%%CONTEXT_FILES%%`.",
    ),
    buildRow(
      "context-files-references",
      "REFERENCES.md",
      "Toggle injection of REFERENCES.md into the prompt context through `%%CONTEXT_FILES%%`.",
    ),
    buildRow(
      "context-files-workflow",
      "WORKFLOW.md",
      "Toggle injection of WORKFLOW.md into the prompt context through `%%CONTEXT_FILES%%`.",
    ),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the default Context Files configuration (all three files enabled).",
    }),
  ];
}

/**
 * @brief Runs the `Context Files` configuration submenu.
 * @details Measures the context files through the yielding async measurement helper, then loads the shared settings menu with the three context-file toggle rows, persists each inline toggle immediately through the shared change callback, restores all three flags to enabled on approved subtree reset, preserves focus on the toggled row, and returns to the top-level menu on cancel. Runtime depends on user interaction count. Side effects include config writes and UI notifications.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in,out] config {UseReqConfig} Mutable effective project configuration.
 * @param[in] onConfigChange {() => void} Shared persistence-plus-status callback.
 * @param[in] maxContextTokens {number | undefined} Selected model max input context tokens used by the submenu occupancy suffix; undefined selects the documented 1,000,000-token fallback.
 * @return {Promise<void>} Promise resolved when the submenu closes.
 * @satisfies REQ-327, REQ-328, REQ-333, REQ-406
 */
async function configureContextFilesMenu(
  ctx: ExtensionCommandContext,
  config: UseReqConfig,
  onConfigChange: () => void,
  maxContextTokens?: number | undefined,
): Promise<void> {
  const contextFileSizes = await measureContextFileSizesAsync(getProjectBase(ctx.cwd), config);
  const setFlag = (flagKey: "context-files-requirements" | "context-files-references" | "context-files-workflow", enabled: boolean): void => {
    config[flagKey] = enabled;
    onConfigChange();
    ctx.ui.notify(`${flagKey.replace("context-files-", "").replace("-", " ")} context file ${enabled ? "enabled" : "disabled"}`, "info");
  };
  let focusedChoiceId: string | undefined;
  while (true) {
    const choice = await showPiUsereqSettingsMenu(ctx, "Context Files", buildContextFilesMenuChoices(config, contextFileSizes, maxContextTokens), {
      initialSelectedId: focusedChoiceId,
      getChoices: () => buildContextFilesMenuChoices(config, contextFileSizes, maxContextTokens),
      onChange: (choiceId, newValue) => {
        if (choiceId === "context-files-requirements") {
          setFlag("context-files-requirements", newValue.startsWith("on"));
          return;
        }
        if (choiceId === "context-files-references") {
          setFlag("context-files-references", newValue.startsWith("on"));
          return;
        }
        if (choiceId === "context-files-workflow") {
          setFlag("context-files-workflow", newValue.startsWith("on"));
        }
      },
    });
    if (!choice) {
      return;
    }
    focusedChoiceId = choice;
    if (choice === "reset-defaults") {
      const resetPreview: ResetConfirmationChange[] = [
        { label: "REQUIREMENTS.md", previousValue: config["context-files-requirements"] ? "on" : "off", nextValue: DEFAULT_CONTEXT_FILES_FLAG ? "on" : "off" },
        { label: "REFERENCES.md", previousValue: config["context-files-references"] ? "on" : "off", nextValue: DEFAULT_CONTEXT_FILES_FLAG ? "on" : "off" },
        { label: "WORKFLOW.md", previousValue: config["context-files-workflow"] ? "on" : "off", nextValue: DEFAULT_CONTEXT_FILES_FLAG ? "on" : "off" },
      ].filter((change) => change.previousValue !== change.nextValue);
      const approved = await confirmResetChanges(
        ctx,
        "Confirm Context Files reset",
        resetPreview,
        "Approve restoring the default Context Files configuration (all three files enabled).",
        "Abort the Context Files reset and keep the current values.",
      );
      if (!approved) {
        ctx.ui.notify("Aborted Context Files reset", "info");
        continue;
      }
      config["context-files-requirements"] = DEFAULT_CONTEXT_FILES_FLAG;
      config["context-files-references"] = DEFAULT_CONTEXT_FILES_FLAG;
      config["context-files-workflow"] = DEFAULT_CONTEXT_FILES_FLAG;
      onConfigChange();
      ctx.ui.notify("Restored default Context Files configuration", "info");
      continue;
    }
  }
}

/**
 * @brief Builds the shared settings-menu choices for the top-level pi-usereq configuration UI.
 * @details Serializes primary configuration actions into right-valued menu rows consumed by the shared settings-menu renderer, including the `Context Files` injection toggles, automatic git-commit mode, effective prompt-command worktree state, notification summary, debug summary, locked worktree rows when automatic git commit is disabled, and display-only local plus global config paths. Runtime is O(s) in source-directory count. No external state is mutated.
 * @param[in] cwd {string} Current working directory.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @param[in] maxContextTokens {number | undefined} Selected model max input context tokens used by the `Context Files` occupancy suffix; undefined selects the documented 1,000,000-token fallback.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered top-level menu choices.
 * @satisfies REQ-006, REQ-031, REQ-137, REQ-150, REQ-151, REQ-152, REQ-162, REQ-190, REQ-191, REQ-197, REQ-204, REQ-205, REQ-212, REQ-215, REQ-216, REQ-236, REQ-237, REQ-238, REQ-239, REQ-240, REQ-314, REQ-318, REQ-319, REQ-320, REQ-326, REQ-376, REQ-405
 */
function buildPiUsereqMenuChoices(
  cwd: string,
  config: UseReqConfig,
  maxContextTokens?: number | undefined,
): PiUsereqSettingsMenuChoice[] {
  const autoGitCommitDisabled = config.AUTO_GIT_COMMIT === "disable";
  const effectiveGitWorktreeEnabled = resolveEffectiveGitWorktreeEnabled(
    config.AUTO_GIT_COMMIT,
    config.GIT_WORKTREE_ENABLED,
  );
  return [
    {
      id: "docs-dir",
      label: "Document directory",
      value: config["docs-dir"],
      description: "Edit the repository-relative directory that stores REQUIREMENTS, WORKFLOW, and REFERENCES documents.",
    },
    {
      id: "src-dir",
      label: "Source-code directories",
      value: config["src-dir"].join(", "),
      description: "Manage the repository-relative source directories scanned by project-scope tools.",
    },
    {
      id: "tests-dir",
      label: "Unit tests directory",
      value: config["tests-dir"],
      description: "Edit the repository-relative directory used for project test assets and static-check selection.",
    },
    {
      id: "context-files",
      label: "Context Files",
      value: formatContextFilesSummary(config, measureContextFileSizes(cwd, config), maxContextTokens),
      description: "Toggle injection of REQUIREMENTS.md, REFERENCES.md, and WORKFLOW.md into prompt context through `%%CONTEXT_FILES%%`.",
    },
    {
      id: "auto-git-commit",
      label: "Auto git commit",
      value: config.AUTO_GIT_COMMIT,
      values: ["enable", "disable"],
      description: "Select bundled `git_commit.md` or `git_read-only.md` for `%%COMMIT%%`; disabling also forces prompt-command worktrees off.",
    },
    {
      id: "git-worktree-enabled",
      label: "Git worktree",
      labelTone: autoGitCommitDisabled ? "dim" : undefined,
      value: effectiveGitWorktreeEnabled,
      valueTone: autoGitCommitDisabled ? "dim" : undefined,
      values: ["enable", "disable"],
      disabled: autoGitCommitDisabled,
      description: autoGitCommitDisabled
        ? "Forced to `disable` while `Auto git commit` is disabled."
        : "Enable or disable prompt-command worktree orchestration.",
    },
    {
      id: "git-worktree-prefix",
      label: "Worktree prefix",
      labelTone: autoGitCommitDisabled ? "dim" : undefined,
      value: config.GIT_WORKTREE_PREFIX,
      valueTone: autoGitCommitDisabled ? "dim" : undefined,
      description: autoGitCommitDisabled
        ? "Stored prefix is locked while `Auto git commit` is disabled."
        : "Edit the static prefix used by generated worktree names.",
    },
    {
      id: "static-check",
      label: "Language static code checkers",
      value: formatStaticCheckLanguagesSummary(config),
      description: "Manage global Command static-check entries and local per-language enable flags.",
    },
    {
      id: "startup-tools",
      label: "Enable tools",
      value: `${getConfiguredEnabledPiUsereqTools(config).length} enabled`,
      description: "Manage the global configurable tool set activated during session_start.",
    },
    {
      id: "notifications",
      label: "Notifications",
      value: `notification:${formatPiNotifyStatus(config)} • sound:${config["notify-sound"]} • pushover:${formatPiNotifyPushoverStatus(config)}`,
      description: "Manage global command-notify, sound, and Pushover settings with dedicated event submenus.",
    },
    {
      id: "debug",
      label: "Debug",
      value: formatDebugMenuSummary(config),
      description: "Manage project-local debug logging for tools and `req-*` prompt orchestration.",
    },
    {
      id: "show-local-config",
      label: "Show local configuration",
      value: formatLocalConfigPathForMenu(cwd),
      valueTone: "dim",
      description: "Persist pending configuration changes and write the exact local config file text into the editor.",
    },
    {
      id: "show-global-config",
      label: "Show global configuration",
      value: formatGlobalConfigPathForMenu(),
      valueTone: "dim",
      description: "Persist pending configuration changes and write the exact global config file text into the editor.",
    },
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the default pi-usereq configuration for the current project base.",
    }),
  ];
}

/**
 * @brief Builds the shared settings-menu choices for source-directory management.
 * @details Exposes add and remove actions for `src-dir` entries through right-valued menu rows consumed by the shared settings-menu renderer. Runtime is O(s) in source-directory count. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered source-directory management choices.
 * @satisfies REQ-006, REQ-151, REQ-152, REQ-153, REQ-154, REQ-193
 */
function buildSrcDirMenuChoices(config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  return [
    {
      id: "add-src-dir-entry",
      label: "Add source-code directory",
      value: `${config["src-dir"].length} configured`,
      description: "Append one repository-relative source directory to the current configuration.",
    },
    {
      id: "remove-src-dir-entry",
      label: "Remove source-code directory",
      value: config["src-dir"].join(", "),
      description: "Select one configured source directory to remove from the current configuration.",
    },
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented default source-directory configuration.",
    }),
  ];
}

/**
 * @brief Builds the shared settings-menu choices for removing one source-directory entry.
 * @details Exposes every configured `src-dir` entry as one removable row and appends a value-less subtree-local `Reset defaults` row. Runtime is O(s) in source-directory count. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {PiUsereqSettingsMenuChoice[]} Ordered removable source-directory choices.
 * @satisfies REQ-006, REQ-151, REQ-152, REQ-153, REQ-154
 */
function buildSrcDirRemovalChoices(config: UseReqConfig): PiUsereqSettingsMenuChoice[] {
  return [
    ...config["src-dir"].map((entry) => ({
      id: entry,
      label: entry,
      value: "remove",
      description: `Remove the source-directory entry ${entry} from the current configuration.`,
    })),
    ...buildTerminalSettingsMenuChoices({
      resetDefaultsDescription: "Restore the documented default source-directory configuration.",
    }),
  ];
}

/**
 * @brief Runs the top-level pi-usereq configuration menu.
 * @details Loads the effective merged config, performs one yielding async context-file measurement warm pass so menu renders resolve through stat-signed cache hits instead of first-measurement encodes, exposes docs/test/source/automatic-commit/worktree/static-check/startup-tool/notification/debug actions through the shared settings-menu renderer, forces worktree disablement when automatic git commit is disabled, prevents locked row edits, persists changes on exit, closes immediately after `Show local configuration` or `Show global configuration`, and refreshes the single-line status bar. Runtime depends on user interaction count. Side effects include UI updates, config writes, active-tool changes, and editor text updates.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in] ctx {ExtensionCommandContext} Active command context.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {Promise<void>} Promise resolved when configuration is saved and the menu closes.
 * @satisfies REQ-006, REQ-031, REQ-137, REQ-150, REQ-151, REQ-152, REQ-153, REQ-154, REQ-162, REQ-190, REQ-191, REQ-192, REQ-194, REQ-195, REQ-204, REQ-205, REQ-212, REQ-215, REQ-216, REQ-236, REQ-237, REQ-238, REQ-239, REQ-240, REQ-241, REQ-242, REQ-243, REQ-314, REQ-318, REQ-319, REQ-320, REQ-326, REQ-327, REQ-328, REQ-333
 */
async function configurePiUsereq(
  pi: ExtensionAPI,
  ctx: ExtensionCommandContext,
  statusController: PiUsereqStatusController,
): Promise<void> {
  bootstrapRuntimePathState(ctx.cwd, {
    gitPath: resolveRuntimeGitPath(ctx.cwd),
  });
  let config = loadProjectConfig(ctx.cwd);
  const projectBase = getProjectBase(ctx.cwd);
  const maxContextTokens = resolveModelContextWindowTokens(statusController.state.contextUsage);
  await measureContextFileSizesAsync(projectBase, config);
  const initialShortcut = config["notify-sound-toggle-shortcut"];
  const persistConfigChange = () => {
    Object.assign(config, normalizeConfigPaths(projectBase, config));
    saveProjectConfig(ctx.cwd, config);
    setPiUsereqStatusConfig(statusController, config);
    renderPiUsereqStatus(statusController, ctx);
  };

  let focusedChoiceId: string | undefined;
  while (true) {
    const choice = await showPiUsereqSettingsMenu(
      ctx,
      "pi-usereq",
      buildPiUsereqMenuChoices(ctx.cwd, config, maxContextTokens),
      {
        initialSelectedId: focusedChoiceId,
        getChoices: () => buildPiUsereqMenuChoices(ctx.cwd, config, maxContextTokens),
        onChange: (choiceId, newValue) => {
          if (choiceId === "auto-git-commit") {
            config.AUTO_GIT_COMMIT = newValue === "enable" ? "enable" : "disable";
            if (config.AUTO_GIT_COMMIT === "disable") {
              config.GIT_WORKTREE_ENABLED = "disable";
              persistConfigChange();
              ctx.ui.notify("Auto git commit disabled; Git worktree forced off", "info");
            } else {
              persistConfigChange();
              ctx.ui.notify("Auto git commit enabled", "info");
            }
            return;
          }
          if (choiceId === "git-worktree-enabled") {
            if (config.AUTO_GIT_COMMIT === "disable") {
              ctx.ui.notify("Git worktree is locked while Auto git commit is disabled", "info");
              return;
            }
            config.GIT_WORKTREE_ENABLED = newValue === "enable" ? "enable" : "disable";
            persistConfigChange();
            ctx.ui.notify(
              `Git worktree ${resolveEffectiveGitWorktreeEnabled(config.AUTO_GIT_COMMIT, config.GIT_WORKTREE_ENABLED) === "enable" ? "enabled" : "disabled"}`,
              "info",
            );
          }
        },
      },
    );
    if (!choice) {
      if (config["notify-sound-toggle-shortcut"] !== initialShortcut) {
        ctx.ui.notify("Sound toggle hotkey bind updated; run /reload to apply the new binding", "info");
      }
      return;
    }
    focusedChoiceId = choice;
    if (choice === "docs-dir") {
      const value = await ctx.ui.input("Document directory", config["docs-dir"]);
      if (value?.trim()) {
        config["docs-dir"] = value.trim();
        persistConfigChange();
      }
      continue;
    }
    if (choice === "tests-dir") {
      const value = await ctx.ui.input("Unit tests directory", config["tests-dir"]);
      if (value?.trim()) {
        config["tests-dir"] = value.trim();
        persistConfigChange();
      }
      continue;
    }
    if (choice === "context-files") {
      await configureContextFilesMenu(ctx, config, persistConfigChange, maxContextTokens);
      continue;
    }
    if (choice === "auto-git-commit") {
      const nextAutoGitCommit = config.AUTO_GIT_COMMIT === "enable"
        ? "disable"
        : "enable";
      config.AUTO_GIT_COMMIT = nextAutoGitCommit;
      if (nextAutoGitCommit === "disable") {
        config.GIT_WORKTREE_ENABLED = "disable";
        persistConfigChange();
        ctx.ui.notify("Auto git commit disabled; Git worktree forced off", "info");
      } else {
        persistConfigChange();
        ctx.ui.notify("Auto git commit enabled", "info");
      }
      continue;
    }
    if (choice === "git-worktree-enabled") {
      if (config.AUTO_GIT_COMMIT === "disable") {
        ctx.ui.notify("Git worktree is locked while Auto git commit is disabled", "info");
        continue;
      }
      config.GIT_WORKTREE_ENABLED = config.GIT_WORKTREE_ENABLED === "enable"
        ? "disable"
        : "enable";
      persistConfigChange();
      ctx.ui.notify(
        `Git worktree ${resolveEffectiveGitWorktreeEnabled(config.AUTO_GIT_COMMIT, config.GIT_WORKTREE_ENABLED) === "enable" ? "enabled" : "disabled"}`,
        "info",
      );
      continue;
    }
    if (choice === "git-worktree-prefix") {
      if (config.AUTO_GIT_COMMIT === "disable") {
        ctx.ui.notify("Worktree prefix is locked while Auto git commit is disabled", "info");
        continue;
      }
      const value = await ctx.ui.input("Worktree prefix", config.GIT_WORKTREE_PREFIX);
      if (value !== undefined) {
        config.GIT_WORKTREE_PREFIX = value.trim() || DEFAULT_GIT_WORKTREE_PREFIX;
        persistConfigChange();
        ctx.ui.notify(`Worktree prefix set to ${config.GIT_WORKTREE_PREFIX}`, "info");
      }
      continue;
    }
    if (choice === "src-dir") {
      let srcFocusedChoiceId: string | undefined;
      while (true) {
        const srcAction = await showPiUsereqSettingsMenu(ctx, "Source-code directories", buildSrcDirMenuChoices(config), {
          initialSelectedId: srcFocusedChoiceId,
        });
        if (!srcAction) {
          break;
        }
        srcFocusedChoiceId = srcAction;
        if (srcAction === "add-src-dir-entry") {
          const value = await ctx.ui.input("New source-code directory", "src");
          if (value?.trim()) {
            config["src-dir"] = [...config["src-dir"], value.trim()];
            persistConfigChange();
          }
          continue;
        }
        if (srcAction === "remove-src-dir-entry") {
          const toRemove = await showPiUsereqSettingsMenu(ctx, "Remove source-code directory", buildSrcDirRemovalChoices(config));
          if (!toRemove) {
            continue;
          }
          if (toRemove === "reset-defaults") {
            const approved = await confirmResetChanges(
              ctx,
              "Confirm source-directory reset",
              [{
                label: "Source-code directories",
                previousValue: config["src-dir"].join(", "),
                nextValue: DEFAULT_SRC_DIRS.join(", "),
              }].filter((change) => change.previousValue !== change.nextValue),
              "Approve restoring the documented default source-directory configuration.",
              "Abort the source-directory reset and keep the current values.",
            );
            if (!approved) {
              ctx.ui.notify("Aborted source-directory reset", "info");
              continue;
            }
            config["src-dir"] = [...DEFAULT_SRC_DIRS];
            persistConfigChange();
            ctx.ui.notify("Restored default source-code directories", "info");
            continue;
          }
          config["src-dir"] = config["src-dir"].filter((entry) => entry !== toRemove);
          if (config["src-dir"].length === 0) {
            config["src-dir"] = ["src"];
          }
          persistConfigChange();
          continue;
        }
        if (srcAction === "reset-defaults") {
          const approved = await confirmResetChanges(
            ctx,
            "Confirm source-directory reset",
            [{
              label: "Source-code directories",
              previousValue: config["src-dir"].join(", "),
              nextValue: DEFAULT_SRC_DIRS.join(", "),
            }].filter((change) => change.previousValue !== change.nextValue),
            "Approve restoring the documented default source-directory configuration.",
            "Abort the source-directory reset and keep the current values.",
          );
          if (!approved) {
            ctx.ui.notify("Aborted source-directory reset", "info");
            continue;
          }
          config["src-dir"] = [...DEFAULT_SRC_DIRS];
          persistConfigChange();
          ctx.ui.notify("Restored default source-code directories", "info");
        }
      }
      continue;
    }
    if (choice === "static-check") {
      await configureStaticCheckMenu(ctx, config, persistConfigChange);
      continue;
    }
    if (choice === "startup-tools") {
      await configurePiUsereqToolsMenu(pi, ctx, config, persistConfigChange);
      continue;
    }
    if (choice === "notifications") {
      await configurePiNotifyMenu(ctx, config, persistConfigChange);
      continue;
    }
    if (choice === "debug") {
      await configureDebugMenu(pi, ctx, config, persistConfigChange);
      continue;
    }
    if (choice === "reset-defaults") {
      const defaultConfig = getDefaultConfig(projectBase);
      const resetContextFileSizes = measureContextFileSizes(ctx.cwd, config);
      const approved = await confirmResetChanges(
        ctx,
        "Confirm pi-usereq reset",
        [
          { label: "Document directory", previousValue: config["docs-dir"], nextValue: defaultConfig["docs-dir"] },
          { label: "Source-code directories", previousValue: config["src-dir"].join(", "), nextValue: defaultConfig["src-dir"].join(", ") },
          { label: "Unit tests directory", previousValue: config["tests-dir"], nextValue: defaultConfig["tests-dir"] },
          { label: "Context Files", previousValue: formatContextFilesSummary(config, resetContextFileSizes, maxContextTokens), nextValue: formatContextFilesSummary(defaultConfig, resetContextFileSizes, maxContextTokens) },
          { label: "Auto git commit", previousValue: config.AUTO_GIT_COMMIT, nextValue: defaultConfig.AUTO_GIT_COMMIT },
          { label: "Git worktree", previousValue: config.GIT_WORKTREE_ENABLED, nextValue: defaultConfig.GIT_WORKTREE_ENABLED },
          { label: "Worktree prefix", previousValue: config.GIT_WORKTREE_PREFIX, nextValue: defaultConfig.GIT_WORKTREE_PREFIX },
          { label: "Enable tools", previousValue: String(getConfiguredEnabledPiUsereqTools(config).length), nextValue: String(getConfiguredEnabledPiUsereqTools(defaultConfig).length) },
          { label: "Notifications", previousValue: buildPiNotifyMenuChoices(config).length.toString(), nextValue: buildPiNotifyMenuChoices(defaultConfig).length.toString() },
          { label: "Debug", previousValue: formatDebugMenuSummary(config), nextValue: formatDebugMenuSummary(defaultConfig) },
        ].filter((change) => change.previousValue !== change.nextValue),
        "Approve restoring the default pi-usereq configuration.",
        "Abort the pi-usereq reset and keep the current values.",
      );
      if (!approved) {
        ctx.ui.notify("Aborted pi-usereq reset", "info");
        continue;
      }
      config = defaultConfig;
      applyConfiguredPiUsereqTools(pi, config);
      persistConfigChange();
      ctx.ui.notify("Restored all default configuration values", "info");
      continue;
    }
    if (choice === "show-local-config" || choice === "show-global-config") {
      persistConfigChange();
      if (config["notify-sound-toggle-shortcut"] !== initialShortcut) {
        ctx.ui.notify("Sound toggle hotkey bind updated; run /reload to apply the new binding", "info");
      }
      if (choice === "show-local-config") {
        writePersistedLocalConfigToEditor(ctx, ctx.cwd);
      } else {
        writePersistedGlobalConfigToEditor(ctx);
      }
      return;
    }
  }
}

/**
 * @brief Registers configuration-management commands.
 * @details Adds the interactive `pi-usereq` configuration command only; the config-viewer action is now exposed exclusively inside that menu. Runtime is O(1) for registration. Side effects include command registration.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @param[in,out] statusController {PiUsereqStatusController} Mutable status controller.
 * @return {void} No return value.
 * @satisfies REQ-006, REQ-031
 */
function registerConfigCommands(
  pi: ExtensionAPI,
  statusController: PiUsereqStatusController,
): void {
  pi.registerCommand("pi-usereq", {
    description: "Open the pi-usereq configuration menu",
    handler: async (_args, ctx) => {
      await configurePiUsereq(pi, ctx, statusController);
    },
  });
}

/**
 * @brief Activates the complete pi-usereq extension surface.
 * @details Deploys the PATH-accessible `pi-usereq` launcher symlink best-effort for pi-package installations so pi-package installations expose the management CLI as a direct command without global npm bin linking, plus the best-effort conditional `~/bin/pi-usereq` symlink layer targeting the deployed agent-bin launcher whenever the user-home bin directory already exists and both never aborting activation, persists the live extension api into process-scoped storage on every bind so model re-application after session replacement binds to the api of the currently active session runner instead of an invalidated captured api, registers the durable `pi-usereq.command-report` transcript entry renderer, schedules the once-per-process pi CLI host version probe whose below-minimum result surfaces as one `session_start` warning notification, then validates installation-owned bundled resources, schedules a best-effort idle-time shared-tokenizer plus canonical-context-file measurement pre-warm so the first configuration-menu render never pays the one-time `js-tiktoken` module load or first content encodes synchronously, registers the specialized `req-wtd`, `req-references`, `req-continue`, and `req-print-result` commands plus bundled prompt-backed commands and agent tools, conditionally registers config-gated debug tool wrapper commands when the current project enables them, registers configuration commands, registers the configurable notification-sound shortcut when the runtime supports shortcuts, and installs shared wrappers for all supported pi lifecycle hooks so status telemetry, context usage, prompt timing, cumulative runtime, prompt-specific Pushover metadata, tool-result debug logging, and prompt-orchestration effects remain synchronized with runtime events. Runtime is O(h) in hook count during registration. Side effects include filesystem reads, best-effort launcher symlink deployment, command/tool/shortcut registration, UI updates, active-tool changes, process-scoped extension-api persistence, optional debug-log writes, and timer scheduling.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @return {void} No return value.
 * @satisfies DES-002, DES-015, DES-030, DES-040, REQ-004, REQ-005, REQ-009, REQ-044, REQ-067, REQ-068, REQ-109, REQ-111, REQ-112, REQ-113, REQ-114, REQ-115, REQ-116, REQ-117, REQ-118, REQ-119, REQ-120, REQ-121, REQ-122, REQ-123, REQ-124, REQ-125, REQ-126, REQ-127, REQ-128, REQ-131, REQ-132, REQ-133, REQ-134, REQ-137, REQ-159, REQ-163, REQ-164, REQ-165, REQ-166, REQ-167, REQ-168, REQ-169, REQ-172, REQ-174, REQ-179, REQ-180, REQ-184, REQ-188, REQ-190, REQ-191, REQ-192, REQ-193, REQ-194, REQ-195, REQ-196, REQ-197, REQ-236, REQ-237, REQ-238, REQ-239, REQ-240, REQ-241, REQ-242, REQ-243, REQ-244, REQ-245, REQ-246, REQ-247, REQ-298, REQ-299, REQ-300, REQ-301, REQ-302, REQ-303, REQ-308, REQ-309, REQ-310, REQ-311, REQ-369, REQ-815, REQ-816, REQ-817, REQ-818, REQ-819, REQ-820, REQ-821, REQ-323, REQ-324, REQ-325, REQ-326, REQ-327, REQ-456, REQ-504, REQ-505, REQ-506, REQ-507, REQ-516, REQ-517, REQ-518, REQ-519, REQ-520, REQ-653, REQ-656, REQ-659, REQ-663, REQ-776, REQ-777, REQ-778, REQ-779, REQ-780
 */
function activatePiUsereqExtension(pi: ExtensionAPI): void {
  if (isPiPackageInstallation()) {
    deployPiUsereqLauncher();
    deployUserBinPiUsereqLauncher();
  }
  writePersistedPromptCommandRuntimeApi(pi as unknown as PersistedPromptCommandRuntimeApi);
  registerCommandReportEntryRenderer(pi);
  schedulePiHostVersionProbe();
  const statusController = createPiUsereqStatusController();
  ensureBundledResourcesAccessible();
  try {
    prewarmContextFileMeasurements(getProcessCwdSafe(), loadProjectConfig(getProcessCwdSafe()));
  } catch {
    // Best-effort idle-time pre-warm: measurement failures surface unchanged at render time.
  }
  registerReqWtdCommand(pi, statusController);
  registerReqReferencesCommand(pi, statusController);
  registerReqContinueCommand(pi, statusController);
  registerReqPrintResultCommand(pi);
  registerReqAuditCommand(pi, statusController);
  registerPromptCommands(pi, statusController);
  if (shouldRegisterDebugToolCommands(getProcessCwdSafe())) {
    registerDebugToolCommands(pi);
  }
  registerAgentTools(pi);
  registerConfigCommands(pi, statusController);
  registerPiNotifyShortcut(pi, statusController);
  registerExtensionStatusHooks(pi, statusController);
}

/**
 * @brief Registers the complete pi-usereq extension at most once per installation in one pi host process.
 * @details Claims activation ownership for the executing installation path before any launcher deployment, registration, persistence, or probe scheduling, so a duplicated installation of the same package from another pi-managed source cannot register the documented commands, agent tools, shortcuts, and lifecycle hooks a second time; pi keeps every loaded extension active and reports duplicated tool names as extension load errors, so skipping the duplicate keeps the effective registered inventory identical (pi already resolves precedence by load order) while removing the conflict diagnostics. Repeated activation of the same installation path stays allowed because pi rebinds extension modules for `/new`, `/resume`, `/fork`, and `/reload` and the extension must re-register on every rebind. Claim release on activation failure preserves the documented behavior where a partially initialized installation surfaces its failure while another installed copy can still activate. Runtime is O(1) plus the delegated activation cost. Side effects are limited to process-scoped activation state mutation plus the delegated activation side effects only for the owning installation.
 * @param[in] pi {ExtensionAPI} Active extension API instance.
 * @return {void} No return value.
 * @satisfies DES-002, REQ-004, REQ-005, REQ-009, REQ-044
 */
export default function piUsereqExtension(pi: ExtensionAPI): void {
  if (!claimPiUsereqExtensionActivation().claimed) {
    return;
  }
  try {
    activatePiUsereqExtension(pi);
  } catch (error: unknown) {
    releasePiUsereqExtensionActivation();
    throw error;
  }
}
