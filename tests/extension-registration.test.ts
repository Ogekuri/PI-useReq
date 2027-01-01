import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import piUsereqExtension from "../src/index.js";
import {
  REQ_REFERENCES_COMMAND_DESCRIPTION,
  REQ_REFERENCES_COMMIT_MESSAGE,
} from "../src/core/req-references-command.js";
import { REQ_AUDIT_COMMAND_DESCRIPTION } from "../src/core/req-audit-command.js";
import {
  NO_SOURCE_REFERENCES_PLACEHOLDER,
  NO_SOURCE_WORKFLOW_PLACEHOLDER,
} from "../src/core/source-presence.js";
import {
  REQ_WTD_COMMAND_DESCRIPTION,
} from "../src/core/req-wtd-command.js";
import {
  COMMAND_REPORT_ENTRY_TYPE,
  type CommandReportEntryData,
} from "../src/core/command-report-entry.js";
import {
  createStaticCheckLanguageConfig,
  DOCS_DIR,
  DEFAULT_STATIC_CHECK_LANGUAGES,
  getDefaultConfig,
  getGlobalConfigPath,
  getPersistedGlobalConfigPayload,
  getPersistedLocalConfigPayload,
  getProjectConfigPath,
  loadConfig,
  type UseReqConfig,
} from "../src/core/config.js";
import {
  DEBUG_PROMPT_NAMES,
  DEBUG_WORKFLOW_STATES,
  DEFAULT_DEBUG_LOG_ON_STATUS,
  DEFAULT_DEBUG_PROMPTS_ENABLED,
  DEFAULT_DEBUG_PROMPTS_LOG_PATH,
  DEFAULT_DEBUG_STATUS_CHANGES,
  DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED,
  DEFAULT_DEBUG_WORKFLOW_EVENTS,
  formatDebugLogOnStatusSummary,
  formatPromptDebugErrorFileName,
  formatPromptDebugErrorReplayFileName,
  formatPromptDebugErrorResponseFileName,
  formatPromptDebugErrorSessionFileName,
  formatPromptDebugFileName,
  logDebugPromptContent,
  matchesDebugWorkflowState,
  normalizeDebugLogOnStatus,
  normalizeDebugPromptsLogPath,
  clearActivePromptDebugRunIdentity,
  discardCapturedPromptErrorPayload,
  getActivePromptDebugRunIdentity,
  setDebugLogOnStatusState,
  shouldLogDebugPromptContent,
  type DebugLogOnStatus,
} from "../src/core/debug-runtime.js";
import { PROMPT_COMMAND_NAMES } from "../src/core/prompt-command-catalog.js";
import { getBundledResourceRoot } from "../src/core/resources.js";
import {
  captureNextWorkflowCommands,
  clearNextWorkflowCommands,
  formatNextWorkflowCommandTable,
  getNextWorkflowCommands,
  NEXT_WORKFLOW_COMMAND_NAMES,
  NEXT_WORKFLOW_EMPTY_LIST_TEXT,
  parseNextWorkflowCommandEntries,
  registerNextWorkflowCommandHandler,
  REQ_CONTINUE_COMMAND_DESCRIPTION,
  resetNextWorkflowStateForTests,
  resolveNextWorkflowEntryIndex,
} from "../src/core/next-workflow.js";
import {
  REQ_PRINT_RESULT_COMMAND_DESCRIPTION,
  captureRetainedResultMessage,
  clearRetainedResultMessage,
  getRetainedResultMessage,
  resetResultRetentionStateForTests,
} from "../src/core/result-retention.js";
import {
  setJsTiktokenModuleLoaderForTests,
} from "../src/core/token-counter.js";
import {
  setPiNotifyHttpsRequestForTests,
  setPiNotifySpawnForTests,
} from "../src/core/pi-notify.js";
import {
  abortPromptCommandExecution,
  activatePromptCommandExecution,
  establishPromptRunIdentity,
  executeHostCommitForClosure,
  preparePromptCommandExecution,
  PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE,
  restorePromptCommandExecution,
  setPromptCommandPostCreateHookForTests,
  type PromptCommandExecutionPlan,
} from "../src/core/prompt-command-runtime.js";
import {
  clearPersistedPromptCommandFinalizationSnapshot,
  clearPersistedPromptCommandRuntimeState,
  readPersistedPromptCommandFinalizationSnapshot,
  readPersistedPromptCommandRuntimeState,
  readPersistedPromptCommandSessionContext,
  writePersistedPromptCommandRuntimeState,
} from "../src/core/prompt-command-state.js";
import {
  comparePiUsereqStartupToolNames,
  PI_USEREQ_CUSTOM_TOOL_NAMES,
  PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES,
  PI_USEREQ_DEFAULT_EMBEDDED_TOOL_NAMES,
  PI_USEREQ_EMBEDDED_TOOL_NAMES,
  PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTIONS,
  PI_USEREQ_STARTUP_TOOL_NAMES,
  normalizeEnabledPiUsereqTools,
} from "../src/core/pi-usereq-tools.js";
import {
  createPiUsereqStatusController,
  disposePiUsereqStatusController,
  renderPiUsereqStatus,
  setPiUsereqStatusConfig,
  setPiUsereqWorkflowState,
} from "../src/core/extension-status.js";
import { showPiUsereqSettingsMenu } from "../src/core/settings-menu.js";
import { getSupportedStaticCheckLanguageSupport } from "../src/core/static-check.js";
import {
  captureAgentFinalOutputReport,
  getCapturedAgentFinalOutputReport,
  parseAgentFinalOutput,
} from "../src/core/agent-final-output.js";
import {
  createTempDir,
  initFixtureRepo,
  readGlobalConfigJson,
  readProjectConfigJson,
  saveFixtureConfigs,
} from "./helpers.js";

/**
 * @brief Describes one fake extension command registration captured during tests.
 * @details Mirrors the minimal command shape consumed by this suite so assertions can inspect descriptions and invoke handlers deterministically. The alias is compile-time only and introduces no runtime side effects.
 */
type RegisteredCommand = { description?: string; handler: (args: string, ctx: any) => Promise<void> | void };

/**
 * @brief Describes one fake extension tool registration captured during tests.
 * @details Mirrors the minimal custom-tool definition surface used by the suite, including prompt metadata, parameter schemas, and the optional execute callback required for direct tool invocation assertions. The alias is compile-time only and introduces no runtime side effects.
 */
type RegisteredTool = {
  name: string;
  label?: string;
  description?: string;
  promptSnippet?: string;
  promptGuidelines?: string[];
  parameters?: unknown;
  sourceInfo?: Record<string, unknown>;
  execute?: (toolCallId: string, params: any, signal?: AbortSignal, onUpdate?: unknown, ctx?: any) => Promise<any> | any;
  renderResult?: (result: any, options: { expanded?: boolean; isPartial?: boolean }, theme: FakeThemeAdapter, context: { args?: Record<string, unknown>; lastComponent?: unknown }) => { render: (width: number) => string[] };
};

/**
 * @brief Describes one fake shortcut registration captured during tests.
 * @details Mirrors the minimal shortcut-registration shape exercised by the
 * suite so tests can trigger the configured sound toggle without a live TUI.
 * The alias is compile-time only and introduces no runtime side effects.
 */
type RegisteredShortcut = { description?: string; handler: (ctx: any) => Promise<void> | void };

/**
 * @brief Builds the expected complete persisted project-local payload for one fixture project.
 * @details Composes the documented defaults for the supplied project base, applies the top-level effective-config overrides, and projects the complete `.usereq.conf` payload so persistence assertions compare the whole file content including default-equal values. Runtime is O(l + c) in language and checker count. Side effects are limited to the bootstrap-loaded static-check default-config accessor.
 * @param[in] projectBase {string} Fixture project root.
 * @param[in] overrides {Partial<UseReqConfig>} Top-level effective-config overrides.
 * @return {Record<string, unknown>} Expected complete `.usereq.conf` payload.
 */
function expectedLocalConfig(projectBase: string, overrides: Partial<UseReqConfig> = {}): Record<string, unknown> {
  return getPersistedLocalConfigPayload({ ...getDefaultConfig(projectBase), ...overrides });
}

/**
 * @brief Builds the expected complete persisted global payload for one fixture project.
 * @details Composes the documented defaults for the supplied project base, applies the top-level effective-config overrides, and projects the complete `~/.config/pi-usereq/config.json` payload so persistence assertions compare the whole file content including default-equal values. Runtime is O(n) in global parameter count. No external state is mutated.
 * @param[in] projectBase {string} Fixture project root.
 * @param[in] overrides {Partial<UseReqConfig>} Top-level effective-config overrides.
 * @return {Record<string, unknown>} Expected complete global configuration payload.
 */
function expectedGlobalConfig(projectBase: string, overrides: Partial<UseReqConfig> = {}): Record<string, unknown> {
  return getPersistedGlobalConfigPayload({ ...getDefaultConfig(projectBase), ...overrides });
}

/**
 * @brief Applies targeted effective-config overrides inside one test project.
 * @details Loads the merged local/global config, merges the supplied top-level overrides, rewrites the complete local (`.usereq.conf`) and global (`~/.config/pi-usereq/config.json`) files, and commits `.usereq.conf` when the fixture is a git repository so git-cleanliness prechecks stay green. Runtime is O(n) in config size plus optional git subprocess cost. Side effects include filesystem reads, file writes, and conditional git commits.
 * @param[in] projectBase {string} Fixture project root.
 * @param[in] overrides {Record<string, unknown>} Top-level config overrides.
 * @return {void} No return value.
 */
function writeProjectConfigOverrides(projectBase: string, overrides: Record<string, unknown>): void {
  const config = loadConfig(projectBase);
  Object.assign(config, overrides);
  saveFixtureConfigs(projectBase, config);
  if (fs.existsSync(path.join(projectBase, ".git"))) {
    const localPath = getProjectConfigPath(projectBase);
    const gitEnv = {
      ...process.env,
      GIT_AUTHOR_NAME: "pi-usereq",
      GIT_AUTHOR_EMAIL: "pi-usereq@example.com",
      GIT_COMMITTER_NAME: "pi-usereq",
      GIT_COMMITTER_EMAIL: "pi-usereq@example.com",
    };
    const relativeLocalPath = path.relative(projectBase, localPath);
    if (fs.existsSync(localPath)) {
      spawnSync("git", ["add", "--", relativeLocalPath], { cwd: projectBase, encoding: "utf8", env: gitEnv });
    } else {
      spawnSync("git", ["rm", "--ignore-unmatch", "--cached", "--", relativeLocalPath], { cwd: projectBase, encoding: "utf8", env: gitEnv });
    }
    const diffCheck = spawnSync("git", ["diff", "--cached", "--quiet", "--", relativeLocalPath], {
      cwd: projectBase,
      encoding: "utf8",
      env: gitEnv,
    });
    if (diffCheck.status === 1) {
      spawnSync("git", ["commit", "-m", "test: update .usereq.conf", "--", relativeLocalPath], {
        cwd: projectBase,
        encoding: "utf8",
        env: gitEnv,
      });
    }
  }
}

/**
 * @brief Represents the fake pi runtime returned by `createFakePi`.
 * @details Captures registered commands, tools, shortcuts, event handlers, active-tool state, and prompt-delivery payloads for deterministic extension-registration assertions. The alias is compile-time only and introduces no runtime side effects.
 */
type FakePi = ReturnType<typeof createFakePi>;

/**
 * @brief Describes the scripted UI responses consumed by `createFakeCtx`.
 * @details Supplies queued select and input values so interactive command tests remain deterministic and free from real TUI dependencies. The alias is compile-time only and introduces no runtime side effects.
 */
type FakeCtxPlan = { selects: string[]; inputs?: string[] };

/**
 * @brief Describes one fake session entry stored by session-aware tests.
 * @details Mirrors the minimal subset of session-manager entry shapes consumed by the suite so setup messages and custom entries remain inspectable across simulated runtime interactions. The alias is compile-time only and introduces no runtime side effects.
 */
type FakeSessionEntry =
  | { id: string; type: "custom"; customType: string; data?: unknown }
  | { id: string; type: "message"; message: unknown };

/**
 * @brief Describes the fake session-manager surface consumed by session-aware tests.
 * @details Exposes only the mutation and read APIs required by `ctx.newSession(...setup)`, `ctx.sessionManager`, and `pi.appendEntry(...)`. The interface is compile-time only and introduces no runtime cost.
 */
interface FakeSessionManager {
  appendCustomEntry: (customType: string, data?: unknown) => string;
  appendMessage: (message: unknown) => string;
  getBranch: () => FakeSessionEntry[];
  getEntries: () => FakeSessionEntry[];
  getCwd: () => string;
  getSessionDir: () => string | undefined;
  getSessionFile: () => string | undefined;
}

/**
 * @brief Describes optional fake pi runtime capabilities used by specific tests.
 * @details Allows tests to connect extension-side session-entry writes to a shared fake session manager without affecting call sites that only require command and tool registration capture. The alias is compile-time only and introduces no runtime side effects.
 */
type FakePiOptions = { sessionManager?: FakeSessionManager };

/**
 * @brief Describes one fake context-usage snapshot returned by test doubles.
 * @details Mirrors the subset of pi `ContextUsage` fields consumed by the
 * extension status controller so tests can script deterministic token and
 * percentage updates across lifecycle hooks. The alias is compile-time only and
 * introduces no runtime side effects.
 */
type FakeContextUsage = {
  tokens: number | null;
  contextWindow: number;
  percent: number | null;
};

/**
 * @brief Describes the fake theme surface used by test command contexts.
 * @details Constrains tests to the subset of theme callbacks consumed by the
 * extension and allows strict token-validation doubles for render-contract
 * assertions. The alias is compile-time only and introduces no runtime side
 * effects.
 */
type FakeThemeAdapter = {
  fg: (color: string, text: string) => string;
  bgFromFg: (color: string, text: string) => string;
  bold: (text: string) => string;
};

/**
 * @brief Describes optional fake command-context capabilities used by session-aware tests.
 * @details Allows tests to inject a shared fake session manager, a callback that simulates runtime replacement after `ctx.newSession(...)` completes, a scripted `getContextUsage()` provider for lifecycle-status assertions, and a custom theme adapter for render-contract validation. The alias is compile-time only and introduces no runtime side effects.
 */
type FakeCtxOptions = {
  sessionManager?: FakeSessionManager;
  onNewSession?: (options?: { parentSession?: string }) => Promise<{ cancelled: boolean } | void> | { cancelled: boolean } | void;
  getContextUsage?: () => FakeContextUsage | undefined;
  theme?: FakeThemeAdapter;
};

/**
 * @brief Extracts text content from a recorded session-manager user message.
 * @details Collapses text-part arrays appended during fake `ctx.newSession(...setup)` execution into one comparable string. Non-text payloads yield an empty string. Runtime is O(n) in part count. No external state is mutated.
 * @param[in] message {unknown} Session-manager message payload.
 * @return {string} Collapsed text content.
 */
function extractSessionMessageText(message: unknown): string {
  if (!message || typeof message !== "object") {
    return "";
  }
  const content = (message as { content?: unknown }).content;
  if (!Array.isArray(content)) {
    return "";
  }
  return content
    .map((item) => (item && typeof item === "object" && typeof (item as { text?: unknown }).text === "string"
      ? (item as { text: string }).text
      : ""))
    .join("");
}

/**
 * @brief Creates a fake session manager for session-aware tests.
 * @details Stores appended custom entries and setup messages in deterministic insertion order, returns stable synthetic entry identifiers, and exposes branch reads used by `session_start` handlers. Runtime is O(1) per mutation plus O(n) per snapshot copy. Side effects are limited to in-memory state mutation.
 * @return {FakeSessionManager} Fake session manager.
 */
function createFakeSessionFile(cwd: string): string {
  const sessionDir = path.join(os.tmpdir(), "pi-usereq-test-sessions");
  fs.mkdirSync(sessionDir, { recursive: true });
  const sessionFile = path.join(sessionDir, `session-${Date.now()}-${Math.random().toString(16).slice(2)}.jsonl`);
  fs.writeFileSync(sessionFile, `${JSON.stringify({
    type: "session",
    version: 3,
    id: path.basename(sessionFile, ".jsonl"),
    timestamp: new Date(0).toISOString(),
    cwd,
  })}\n`, "utf8");
  return sessionFile;
}

/**
 * @brief Reads the stored cwd header from one fake or persisted session file.
 * @details Parses the first JSONL line and returns its `cwd` field when available so fake `ctx.switchSession(...)` calls can mirror pi session-path semantics without a live runtime. Runtime is O(n) in header size. Side effects are limited to filesystem reads.
 * @param[in] sessionFile {string} Session file path.
 * @param[in] fallbackCwd {string} Fallback cwd when the file cannot be parsed.
 * @return {string} Parsed session cwd or the fallback value.
 */
function readFakeSessionFileCwd(sessionFile: string, fallbackCwd: string): string {
  try {
    const headerLine = fs.readFileSync(sessionFile, "utf8").split(/\r?\n/)[0] ?? "";
    const header = JSON.parse(headerLine) as { cwd?: unknown };
    return typeof header.cwd === "string" && header.cwd !== "" ? header.cwd : fallbackCwd;
  } catch {
    return fallbackCwd;
  }
}

/**
 * @brief Creates a fake session manager for session-aware tests.
 * @details Stores appended custom entries and setup messages in deterministic insertion order, returns stable synthetic entry identifiers, and exposes persisted session-file metadata used by prompt-command session switching. Runtime is O(1) per mutation plus O(n) per snapshot copy. Side effects include in-memory state mutation and one fake session-file write.
 * @param[in] cwd {string} Initial session cwd.
 * @return {FakeSessionManager} Fake session manager.
 */
function createFakeSessionManager(cwd: string): FakeSessionManager {
  const entries: FakeSessionEntry[] = [];
  let nextEntryId = 0;
  let currentCwd = cwd;
  const sessionFile = createFakeSessionFile(cwd);
  const buildEntryId = (): string => `entry-${nextEntryId++}`;
  return {
    appendCustomEntry(customType: string, data?: unknown): string {
      const entryId = buildEntryId();
      entries.push({ id: entryId, type: "custom", customType, data });
      return entryId;
    },
    appendMessage(message: unknown): string {
      const entryId = buildEntryId();
      entries.push({ id: entryId, type: "message", message });
      return entryId;
    },
    getBranch(): FakeSessionEntry[] {
      return entries.map((entry) => ({ ...entry }));
    },
    getEntries(): FakeSessionEntry[] {
      return entries.map((entry) => ({ ...entry }));
    },
    getCwd(): string {
      return currentCwd;
    },
    getSessionDir(): string {
      return path.dirname(sessionFile);
    },
    getSessionFile(): string {
      currentCwd = readFakeSessionFileCwd(sessionFile, currentCwd);
      return sessionFile;
    },
  };
}

/**
 * @brief Creates a fake pi runtime that records command, tool, and shortcut registrations.
 * @details Provides deterministic in-memory implementations for the subset of `ExtensionAPI` methods exercised by this suite, including command registration, tool registration, builtin-tool discovery, shortcut registration, event dispatch, active-tool mutation, prompt delivery, entry-renderer registration, appended custom-entry recording, and optional session-entry persistence. Runtime is O(1) per registration plus delegated handler cost. Side effects are limited to in-memory state mutation.
 * @param[in] options {FakePiOptions} Optional fake runtime integrations.
 * @return {FakePi} Fake extension runtime.
 */
function createFakePi(options: FakePiOptions = {}) {
  const commands = new Map<string, RegisteredCommand>();
  const tools: RegisteredTool[] = [];
  const shortcuts = new Map<string, RegisteredShortcut>();
  const sentUserMessages: Array<{ content: unknown; options?: unknown }> = [];
  const eventHandlers = new Map<string, Array<(event: any, ctx: any) => Promise<void> | void>>();
  const entryRenderers = new Map<string, unknown>();
  const appendedEntries: Array<{ customType: string; data?: unknown }> = [];
  const embeddedToolNames = new Set<string>(PI_USEREQ_EMBEDDED_TOOL_NAMES);
  const builtinTools: RegisteredTool[] = PI_USEREQ_EMBEDDED_TOOL_NAMES.map((name) => ({
    name,
    label: name,
    description: `Built-in pi CLI tool ${name}.`,
    sourceInfo: {
      path: `<builtin:${name}>`,
      source: "builtin",
      scope: "temporary",
      origin: "top-level",
    },
  }));
  let activeTools: string[] = PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES.filter((name) => embeddedToolNames.has(name));
  const getVisibleTools = () => {
    const overridden = new Set(tools.map((tool) => tool.name));
    return [
      ...builtinTools.filter((tool) => !overridden.has(tool.name)),
      ...tools,
    ].map((tool) => ({
      ...tool,
      sourceInfo: tool.sourceInfo ?? {
        path: "<extension:pi-usereq>",
        source: "extension",
        scope: "project",
        origin: "top-level",
      },
    }));
  };
  return {
    commands,
    tools,
    shortcuts,
    sentUserMessages,
    eventHandlers,
    entryRenderers,
    appendedEntries,
    getActiveTools() {
      return [...activeTools];
    },
    getAllTools() {
      return getVisibleTools();
    },
    setActiveTools(names: string[]) {
      const available = new Set(getVisibleTools().map((tool) => tool.name));
      activeTools = names.filter((name, index) => available.has(name) && names.indexOf(name) === index);
    },
    on(name: string, handler: (event: any, ctx: any) => Promise<void> | void) {
      const handlers = eventHandlers.get(name) ?? [];
      handlers.push(handler);
      eventHandlers.set(name, handlers);
      return () => {
        const handlerIndex = handlers.indexOf(handler);
        if (handlerIndex !== -1) {
          handlers.splice(handlerIndex, 1);
        }
      };
    },
    async emit(name: string, event: any, ctx: any) {
      for (const handler of eventHandlers.get(name) ?? []) {
        await handler(event, ctx);
      }
    },
    registerCommand(name: string, options: RegisteredCommand) {
      commands.set(name, options);
    },
    registerEntryRenderer(customType: string, renderer: unknown) {
      entryRenderers.set(customType, renderer);
    },
    registerTool(definition: RegisteredTool) {
      const existingIndex = tools.findIndex((tool) => tool.name === definition.name);
      if (existingIndex >= 0) {
        tools[existingIndex] = definition;
      } else {
        tools.push(definition);
      }
      if (!activeTools.includes(definition.name)) {
        activeTools = [...activeTools, definition.name];
      }
    },
    registerShortcut(shortcut: string, options: RegisteredShortcut) {
      shortcuts.set(shortcut, options);
    },
    sendUserMessage(content: unknown, options?: unknown) {
      sentUserMessages.push({ content, options });
    },
    appendEntry(customType: string, data?: unknown) {
      appendedEntries.push({ customType, data });
      return options.sessionManager?.appendCustomEntry(customType, data);
    },
  } as any;
}

/**
 * @brief Encodes one fake themed fragment for deterministic status assertions.
 * @details Wraps the requested color and text in stable XML-like markers so tests can validate color intent without terminal escape sequences. Runtime is O(n) in text length. No external state is mutated.
 * @param[in] color {string} Requested theme color token.
 * @param[in] text {string} Raw text payload.
 * @return {string} Encoded themed fragment.
 */
function formatFakeThemeForeground(color: string, text: string): string {
  return `<${color}>${text}</${color}>`;
}

/**
 * @brief Encodes one fake background fragment derived from a foreground color.
 * @details Wraps the provided text in stable XML-like markers so tests can
 * assert the context-bar background contract without terminal escape sequences.
 * Runtime is O(n) in text length. No external state is mutated.
 * @param[in] color {string} Foreground color reused as synthetic background.
 * @param[in] text {string} Raw text payload.
 * @return {string} Encoded background fragment.
 */
function formatFakeThemeBackgroundFromForeground(color: string, text: string): string {
  return `<bg-from-fg-${color}>${text}</bg-from-fg-${color}>`;
}

/**
 * @brief Resolves the expected fake branch payload for status assertions.
 * @details Reads `git branch --show-current` from the supplied base path, falls back to `unknown` when the path is outside a repository or HEAD has no branch name, and prepends the documented `⎇ ` display prefix so assertions match the rendered `branch` field value. Runtime is dominated by git execution. Side effects include subprocess creation.
 * @param[in] basePath {string | undefined} Base path represented by the fake context.
 * @return {string} Expected `⎇ `-prefixed branch value or `⎇ unknown` when unavailable.
 */
function buildExpectedFakeBranchValue(basePath: string | undefined): string {
  if (!basePath || !fs.existsSync(basePath)) {
    return "⎇ unknown";
  }
  const result = spawnSync("git", ["branch", "--show-current"], {
    cwd: basePath,
    encoding: "utf8",
  });
  if (result.error || result.status !== 0) {
    return "⎇ unknown";
  }
  const branchName = result.stdout.trim();
  return `⎇ ${branchName === "" ? "unknown" : branchName}`;
}

/**
 * @brief Builds the expected fake context-gauge payload for assertions.
 * @details Resolves the documented icon thresholds for `0`, `>0-<25`, `>=25-<50`, `>=50-<75`, and `>=75-<90`, renders the `0` percent and unavailable snapshot as the raw bright-green ANSI `▕_▏` escape bypassing the fake theme wrapper, renders the `>0-<90` non-error bands with the same `warning` token used by the `status` value, emits the non-blinking error full icon for `>=90-<100`, and emits the blinking error full icon for `>=100`. Runtime is O(1). No external state is mutated.
 * @param[in] options {{ filledCells: number; percent?: number | null }} Expected context-gauge facts.
 * @return {string} Encoded context-gauge string.
 */
function buildExpectedFakeContextBar(options: {
  filledCells: number;
  percent?: number | null;
}): string {
  const percent = options.percent;
  if (percent === undefined || percent === null || percent <= 0) {
    return "\u001b[92m▕_▏\u001b[0m";
  }
  if (percent >= 100) {
    return formatFakeThemeForeground("error", "\u001b[5m▕█▏\u001b[25m");
  }
  if (percent >= 90) {
    return formatFakeThemeForeground("error", "▕█▏");
  }
  if (percent < 25) {
    return formatFakeThemeForeground("warning", "▕▂▏");
  }
  if (percent < 50) {
    return formatFakeThemeForeground("warning", "▕▄▏");
  }
  if (percent < 75) {
    return formatFakeThemeForeground("warning", "▕▆▏");
  }
  return formatFakeThemeForeground("warning", "▕█▏");
}

/**
 * @brief Reads the repository package manifest fields used by status-bar tests.
 * @details Loads `../package.json` relative to this test module so status-bar assertions derive the expected runtime extension name and version from repository metadata instead of hard-coded literals. Runtime is O(n) in file size. Side effects are limited to one filesystem read.
 * @return {{ name: string; version: string }} Expected runtime extension package metadata.
 */
function readExpectedRuntimeExtensionMetadata(): { name: string; version: string } {
  const packageJson = JSON.parse(
    fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as { name?: unknown; version?: unknown };
  return {
    name: typeof packageJson.name === "string" && packageJson.name.trim() !== ""
      ? packageJson.name.trim()
      : "pi-usereq",
    version: typeof packageJson.version === "string" && packageJson.version.trim() !== ""
      ? packageJson.version.trim()
      : "unknown",
  };
}

/**
 * @brief Builds the expected fake runtime extension identity prefix for status assertions.
 * @details Renders `<extension>:v<version>` using the same accent-label and warning-value markers consumed by the fake status theme so prefix assertions remain aligned with runtime package metadata. Runtime is O(n) in rendered text length. No external state is mutated.
 * @return {string} Encoded extension identity prefix.
 */
function buildExpectedFakeExtensionIdentityStatusField(): string {
  const metadata = readExpectedRuntimeExtensionMetadata();
  return `${formatFakeThemeForeground("accent", `${metadata.name}:`)}${formatFakeThemeForeground("warning", `v${metadata.version}`)}`;
}

/**
 * @brief Builds the expected fake pi-usereq status-bar string for assertions.
 * @details Reconstructs the runtime extension identity prefix, workflow-state highlighting through `buildExpectedFakeWorkflowStateValue(...)` so `error` and `warning` share the blinking error token, branch field, icon-based usage gauge, effective running-configuration `tool` and `check` enabled/total counts, consolidated time field, and sound field emitted by the extension using deterministic fake theme markers. The `tool` and `check` enabled/total counts are derived from the effective configuration loaded from the supplied base path so expectations mirror the configuration the extension loads. Runtime is O(l) in static-check language count plus configuration reads plus optional git execution for branch discovery. No external state is mutated.
 * @param[in] options {{ workflowState?: string; workflowRequest?: string; basePath?: string; contextFilledCells: number; contextPercent?: number | null; et: string; sound?: string }} Expected status facts for rendered runtime extension prefix, `status`, `branch`, `usage`, `tool`, `check`, `time`, and `sound` fields.
 * @return {string} Encoded status-bar string.
 */
function buildExpectedFakeStatusText(options: {
  workflowState?: string;
  workflowRequest?: string;
  basePath?: string;
  docsDir?: string;
  testsDir?: string;
  srcDir?: string[];
  contextFilledCells: number;
  contextPercent?: number | null;
  et: string;
  sound?: string;
}): string {
  const buildField = (fieldName: string, value: string): string =>
    `${formatFakeThemeForeground("accent", `${fieldName}:`)}${formatFakeThemeForeground("warning", value)}`;
  const workflowStateText = options.workflowState ?? "idle";
  const workflowStateValue = buildExpectedFakeWorkflowStateValue(
    workflowStateText,
    options.workflowRequest,
  );
  const branchValue = buildExpectedFakeBranchValue(options.basePath);
  const contextBar = buildExpectedFakeContextBar({
    filledCells: options.contextFilledCells,
    percent: options.contextPercent,
  });
  const statusConfig = options.basePath !== undefined
    ? loadConfig(options.basePath)
    : getDefaultConfig(process.cwd());
  const toolValue = `${statusConfig["enabled-tools"].length}/${PI_USEREQ_STARTUP_TOOL_NAMES.length}`;
  const checkValue = `${
    DEFAULT_STATIC_CHECK_LANGUAGES.filter((language) => statusConfig["static-check"][language]?.enabled === "enable").length
  }/${DEFAULT_STATIC_CHECK_LANGUAGES.length}`;
  return [
    buildExpectedFakeExtensionIdentityStatusField(),
    `${formatFakeThemeForeground("accent", "status:")}${workflowStateValue}`,
    buildField("branch", branchValue),
    `${formatFakeThemeForeground("accent", "usage:")}${contextBar}`,
    buildField("tool", toolValue),
    buildField("check", checkValue),
    buildField("time", options.et),
    buildField("sound", options.sound ?? "none"),
  ].join(formatFakeThemeForeground("dim", " • "));
}

/**
 * @brief Formats one expected absolute base path for prompt and status assertions.
 * @details Resolves the supplied cwd and normalizes path separators to `/` so
 * prompt-text comparisons and legacy status-call-site inputs stay stable across
 * operating systems. Runtime is O(p) in path length. No external state is
 * mutated.
 * @param[in] cwd {string} Runtime working directory.
 * @return {string} Slash-normalized absolute base path.
 */
function buildExpectedFakeBasePath(cwd: string): string {
  return path.resolve(cwd).split(path.sep).join("/");
}

/**
 * @brief Formats one expected home-relative display path.
 * @details Resolves the supplied path, emits `~` or `~/...` when the path is inside the current user home directory, and otherwise returns the slash-normalized absolute path. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] targetPath {string} Absolute or relative path candidate.
 * @return {string} Home-relative or absolute display path.
 */
function buildExpectedDisplayPath(targetPath: string): string {
  const resolvedPath = path.resolve(targetPath);
  const homePath = path.resolve(process.env.HOME ?? os.homedir());
  if (resolvedPath === homePath) {
    return "~";
  }
  const relativePath = path.relative(homePath, resolvedPath);
  if (relativePath !== "" && !relativePath.startsWith("..") && !path.isAbsolute(relativePath)) {
    return `~/${relativePath.split(path.sep).join("/")}`;
  }
  return resolvedPath.split(path.sep).join("/");
}

/**
 * @brief Formats one expected home-relative base path for notify-template assertions.
 * @details Delegates to the generic display-path formatter so notify-template assertions match the runtime `~`-relative path contract. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] cwd {string} Runtime working directory.
 * @return {string} Home-relative or absolute base path used by notification templates.
 */
function buildExpectedNotifyBasePath(cwd: string): string {
  return buildExpectedDisplayPath(cwd);
}

/**
 * @brief Formats the expected `Show local configuration` path value.
 * @details Resolves `<cwd>/.usereq.conf` and rewrites a leading home-directory prefix to `~` so top-level menu assertions match the documented display-only substitution without changing stored paths. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] cwd {string} Project base path.
 * @return {string} `~`-relative or absolute local config-path display string.
 */
function buildExpectedShowLocalConfigPath(cwd: string): string {
  return buildExpectedDisplayPath(getProjectConfigPath(cwd));
}

/**
 * @brief Formats the expected `Show global configuration` path value.
 * @details Resolves the current global config path and rewrites a leading home-directory prefix to `~` so top-level menu assertions match the documented display-only substitution without changing stored paths. Runtime is O(p) in path length. No external state is mutated.
 * @return {string} `~`-relative or absolute global config-path display string.
 */
function buildExpectedShowGlobalConfigPath(): string {
  return buildExpectedDisplayPath(getGlobalConfigPath());
}

/**
 * @brief Builds one valid final-output JSON text for terminal agent messages.
 * @details Serializes one final-output JSON object carrying `result` `ok`, the supplied summary, optional string report fields, and the supplied `next_commands` entries so terminal-message fixtures satisfy the mandatory JSON contract. Runtime is O(n) in summary and entry length. No external state is mutated.
 * @param[in] summary {string} Mandatory human-readable summary value.
 * @param[in] nextCommands {Array<{ command: string; text?: string }>} Mandated follow-up command entries; defaults to none.
 * @param[in] extra {Record<string, string>} Optional string report fields merged into the object.
 * @return {string} Serialized final-output JSON text.
 */
function buildFinalOutputText(
  summary: string,
  nextCommands: Array<{ command: string; text?: string }> = [],
  extra: Record<string, string> = {},
): string {
  return JSON.stringify({
    result: "ok",
    summary,
    next_commands: nextCommands.map((entry) => ({ command: entry.command, text: entry.text ?? "" })),
    ...extra,
  });
}

/**
 * @brief Captures Next-Workflow test entries through one valid final-output JSON.
 * @details Parses one synthetic final-output JSON carrying the supplied command entries and feeds the parse result into `captureNextWorkflowCommands` so capture fixtures exercise the JSON capture path. Runtime is O(n) in entry count. Side effects are limited to process-scoped capture mutation.
 * @param[in] commands {Array<{ command: string; text?: string }>} Command entries captured as the Next-Workflow array.
 * @return {void} No return value.
 */
function captureTestNextWorkflowCommands(commands: Array<{ command: string; text?: string }>): void {
  captureNextWorkflowCommands(parseAgentFinalOutput(buildFinalOutputText("Test summary.", commands)));
}

/**
 * @brief Formats the expected `%%RESULT%%` placeholder value for one terminal stop reason.
 * @details Maps the tested assistant stop reasons to the literal runtime result tokens required by the default notify and Pushover templates. Runtime is O(1). No external state is mutated.
 * @param[in] stopReason {"stop" | "aborted" | "error"} Terminal stop reason under test.
 * @return {string} `successed`, `aborted`, or `failed`.
 */
function buildExpectedNotifyResult(stopReason: "stop" | "aborted" | "error"): string {
  switch (stopReason) {
    case "aborted":
      return "aborted";
    case "error":
      return "failed";
    default:
      return "successed";
  }
}

/**
 * @brief Installs a deterministic Pushover HTTPS transport recorder for notification tests.
 * @details Replaces the native Pushover HTTPS request function with an in-memory fake that records every dispatched request URL and URL-encoded body without network access and returns the recorder collection plus the restore callback that reinstates the native transport. Runtime is O(1) per dispatched request. Side effects are limited to module-local transport-hook mutation.
 * @return {{ requests: Array<{ url: string; body: string }>; restore: () => void }} Recorder handle exposing captured requests and the restore callback.
 */
function recordPiNotifyPushoverRequests(): {
  requests: Array<{ url: string; body: string }>;
  restore: () => void;
} {
  const requests: Array<{ url: string; body: string }> = [];
  setPiNotifyHttpsRequestForTests(((url: URL, _options: Record<string, unknown>, callback?: (response: any) => void) => {
    const record = { url: url.toString(), body: "" };
    requests.push(record);
    const fakeResponse = {
      on(_eventName: string, _handler: (...args: any[]) => void) {
        return fakeResponse;
      },
      resume() {
        return undefined;
      },
    };
    callback?.(fakeResponse);
    const fakeRequest = {
      on(_eventName: string, _handler: (...args: any[]) => void) {
        return fakeRequest;
      },
      end(body?: string) {
        record.body = body ?? "";
      },
    };
    return fakeRequest as unknown as ReturnType<typeof import("node:https").request>;
  }) as typeof import("node:https").request);
  return {
    requests,
    restore: () => setPiNotifyHttpsRequestForTests(undefined),
  };
}

/**
 * @brief Creates a fake extension command context with scripted UI interactions.
 * @details Materializes deterministic `select`, shared settings-menu `custom`, `input`, `notify`, `setStatus`, `setEditorText`, `waitForIdle`, `newSession`, `sessionManager`, `getContextUsage`, theme-color behaviors, and captured custom-menu render output backed by in-memory state so menu-oriented and prompt-command tests can assert side effects without a real UI. Optional `onNewSession` and theme overrides let tests emulate runtime replacement and strict token validation. Runtime is O(1) plus queued interaction count and delegated new-session setup cost. Side effects are limited to in-memory state mutation.
 * @param[in] cwd {string} Working directory exposed to command handlers.
 * @param[in] plan {FakeCtxPlan} Scripted select and input responses.
 * @param[in] options {FakeCtxOptions} Optional fake session-manager, context-usage, and runtime-replacement integrations.
 * @return {any} Fake command context compatible with the tested handlers.
 */
function createFakeCtx(cwd: string, plan: FakeCtxPlan = { selects: [] }, options: FakeCtxOptions = {}) {
  const selects = [...plan.selects];
  const inputs = [...(plan.inputs ?? [])];
  const getContextUsage = options.getContextUsage ?? (() => undefined);
  const baseSessionManager = options.sessionManager ?? createFakeSessionManager(cwd);
  let currentSessionCwd = typeof baseSessionManager.getCwd === "function"
    ? baseSessionManager.getCwd()
    : cwd;
  let currentSessionFile = typeof baseSessionManager.getSessionFile === "function"
    ? baseSessionManager.getSessionFile()
    : createFakeSessionFile(currentSessionCwd);
  const theme = options.theme ?? {
    fg: (color: string, text: string) => formatFakeThemeForeground(color, text),
    bgFromFg: (color: string, text: string) => formatFakeThemeBackgroundFromForeground(color, text),
    bold: (text: string) => `<bold>${text}</bold>`,
  };
  const state = {
    editorText: "",
    statuses: new Map<string, string>(),
    notifications: [] as Array<{ message: string; level: string }>,
    selectCalls: [] as Array<{ title: string; items: string[]; selectedChoiceId?: string; choices?: unknown[] }>,
    customRenderLines: [] as string[][],
    waitForIdleCalls: 0,
    newSessions: [] as Array<{ messages: string[] }>,
  };
  const sessionManager: FakeSessionManager = {
    appendCustomEntry(customType: string, data?: unknown): string {
      return baseSessionManager.appendCustomEntry(customType, data);
    },
    appendMessage(message: unknown): string {
      return baseSessionManager.appendMessage(message);
    },
    getBranch(): FakeSessionEntry[] {
      return baseSessionManager.getBranch();
    },
    getEntries(): FakeSessionEntry[] {
      return baseSessionManager.getEntries();
    },
    getCwd(): string {
      return currentSessionCwd;
    },
    getSessionDir(): string | undefined {
      return typeof currentSessionFile === "string" ? path.dirname(currentSessionFile) : undefined;
    },
    getSessionFile(): string | undefined {
      return currentSessionFile;
    },
  };
  const fakeCtx: any = {
    cwd,
    __state: state,
    sessionManager,
    async waitForIdle() {
      state.waitForIdleCalls += 1;
    },
    async switchSession(sessionPath: string) {
      currentSessionFile = sessionPath;
      currentSessionCwd = readFakeSessionFileCwd(sessionPath, currentSessionCwd);
      fakeCtx.cwd = currentSessionCwd;
      process.chdir(currentSessionCwd);
      return { cancelled: false };
    },
    async newSession(newSessionOptions?: {
      parentSession?: string;
      setup?: (sessionManager: FakeSessionManager) => Promise<void>;
    }) {
      const session = { messages: [] as string[] };
      const setupSessionManager: FakeSessionManager = {
        appendCustomEntry(customType: string, data?: unknown): string {
          return sessionManager.appendCustomEntry(customType, data);
        },
        appendMessage(message: unknown): string {
          if ((message as { role?: unknown })?.role === "user") {
            session.messages.push(extractSessionMessageText(message));
          }
          return sessionManager.appendMessage(message);
        },
        getBranch(): FakeSessionEntry[] {
          return sessionManager.getBranch();
        },
        getEntries(): FakeSessionEntry[] {
          return sessionManager.getEntries();
        },
        getCwd(): string {
          return sessionManager.getCwd();
        },
        getSessionDir(): string | undefined {
          return sessionManager.getSessionDir();
        },
        getSessionFile(): string | undefined {
          return sessionManager.getSessionFile();
        },
      };
      if (newSessionOptions?.setup) {
        await newSessionOptions.setup(setupSessionManager);
      }
      state.newSessions.push(session);
      if (options.onNewSession) {
        const result = await options.onNewSession({ parentSession: newSessionOptions?.parentSession });
        return result ?? { cancelled: false };
      }
      return { cancelled: false };
    },
    getContextUsage() {
      return getContextUsage();
    },
    ui: {
      theme,
      async select(title: string, items: string[]) {
        state.selectCalls.push({ title, items: [...items] });
        return selects.shift();
      },
      async input(_title: string, _placeholder?: string) {
        return inputs.shift();
      },
      async custom<T>(factory: (tui: { requestRender: () => void }, theme: { fg: (color: string, text: string) => string; bgFromFg: (color: string, text: string) => string; bold: (text: string) => string }, keybindings: Record<string, never>, done: (value?: T) => void) => unknown) {
        let resolveResult!: (value: T | undefined) => void;
        const resultPromise = new Promise<T | undefined>((resolve) => {
          resolveResult = resolve;
        });
        const component = factory(
          { requestRender: () => undefined },
          theme,
          {},
          (value?: T) => resolveResult(value),
        ) as {
          render?: (width: number) => string[];
          __piUsereqSettingsMenu?: {
            title: string;
            choices: Array<{ label: string }>;
            selectedChoiceId?: string;
            selectByLabel: (label: string) => boolean;
            cancel: () => void;
          };
        };
        const bridge = component.__piUsereqSettingsMenu;
        assert.ok(bridge, "unsupported custom UI component");
        if (typeof component.render === "function") {
          state.customRenderLines.push(component.render(120));
        }
        const response = selects.shift();
        state.selectCalls.push({
          title: bridge.title,
          items: bridge.choices.map((choice) => choice.label),
          selectedChoiceId: bridge.selectedChoiceId,
          choices: bridge.choices.map((choice) => ({ ...choice })),
        });
        if (response === undefined) {
          bridge.cancel();
        } else if (response === "Save and close" && !bridge.choices.some((choice) => choice.label === response)) {
          bridge.cancel();
        } else {
          assert.ok(bridge.selectByLabel(response), `unsupported custom selection ${response}`);
        }
        return resultPromise;
      },
      notify(message: string, level: string = "info") {
        state.notifications.push({ message, level });
      },
      setStatus(key: string, value?: string) {
        if (value === undefined) {
          state.statuses.delete(key);
        } else {
          state.statuses.set(key, value);
        }
      },
      setEditorText(value: string) {
        state.editorText = value;
      },
    },
  };
  return fakeCtx;
}

/**
 * @brief Executes one registered fake tool while temporarily overriding `process.cwd()`.
 * @details Locates the named tool, validates the presence of its execute callback, switches the process working directory for the duration of the call, invokes the tool, and restores the previous cwd in a `finally` block. Runtime is dominated by the delegated tool logic. Side effects transiently mutate process cwd.
 * @param[in] pi {FakePi} Fake extension runtime containing registered tools.
 * @param[in] toolName {string} Registered tool name.
 * @param[in] cwd {string} Working directory to expose to tool code through `process.cwd()`.
 * @param[in] params {Record<string, unknown>} Tool parameter object.
 * @return {Promise<any>} Tool execution result payload.
 */
async function executeRegisteredTool(
  pi: FakePi,
  toolName: string,
  cwd: string,
  params: Record<string, unknown> = {},
): Promise<any> {
  const tool = pi.tools.find((candidate: RegisteredTool) => candidate.name === toolName);
  assert.ok(tool, `missing tool ${toolName}`);
  assert.ok(tool.execute, `missing execute handler for tool ${toolName}`);
  const previousCwd = process.cwd();
  process.chdir(cwd);
  try {
    return await tool.execute!("tool-call-id", params, undefined, undefined, { cwd });
  } finally {
    process.chdir(previousCwd);
  }
}

test("extension registers prompt and config commands while exposing tool capabilities only as tools", () => {
  const pi = createFakePi();
  piUsereqExtension(pi);

  const commandNames = [...pi.commands.keys()].sort();
  for (const name of [
    "pi-usereq",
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
    "req-audit",
    "req-wtd",
    "req-print-result",
    "req-renumber",
    "req-ver",
    "req-chver",
    "req-release",
    "req-workflow",
    "req-write",
  ]) {
    assert.ok(commandNames.includes(name), `missing command ${name}`);
  }
  const analyzePromptText = fs.readFileSync(path.join(getBundledResourceRoot(), "prompts", "analyze.md"), "utf8");
  const analyzeFrontMatterDescription = analyzePromptText.match(/^description:[ \t]+"(.*)"[ \t]*\r?$/m)?.[1] ?? "";
  const analyzeBodyHeading = analyzePromptText.match(/^# (.+?)[ \t]*\r?$/m)?.[1]?.trim() ?? "";
  assert.notEqual(analyzeFrontMatterDescription, "");
  assert.notEqual(analyzeBodyHeading, analyzeFrontMatterDescription);
  assert.equal(pi.commands.get("req-analyze")?.description, analyzeFrontMatterDescription);
  assert.equal(
    pi.commands.get("req-audit")?.description,
    REQ_AUDIT_COMMAND_DESCRIPTION,
  );

  for (const name of [
    "req-files-tokens",
    "req-files-summarize",
    "req-files-compress",
    "req-files-search",
    "req-summarize",
    "req-compress",
    "req-search",
    "req-tokens",
    "req-files-static-check",
    "req-static-check",
    "pi-usereq-show-config",
    "test-static-check",
  ]) {
    assert.ok(!commandNames.includes(name), `unexpected command ${name}`);
  }

  const toolNames = pi.tools.map((tool: RegisteredTool) => tool.name).sort();
  for (const name of [
    "req-files-tokens",
    "req-files-summarize",
    "req-files-compress",
    "req-files-search",
    "req-summarize",
    "req-references",
    "req-compress",
    "req-result-json-validator",
    "req-search",
    "req-tokens",
    "req-files-static-check",
    "req-static-check",
    "req-release",
  ]) {
    assert.ok(toolNames.includes(name), `missing tool ${name}`);
  }
  for (const name of [
    "files-tokens",
    "files-summarize",
    "files-compress",
    "files-search",
    "summarize",
    "references",
    "compress",
    "result-json-validator",
    "search",
    "tokens",
    "files-static-check",
    "static-check",
  ]) {
    assert.ok(!toolNames.includes(name), `unexpected legacy tool ${name}`);
  }
});

/**
 * @brief Verifies debug tool wrapper commands register only when the global debug flag is enabled.
 * @details Activates the extension once from a fixture whose global config disables debug tool wrapper commands and once from a default fixture whose global default enables them, then asserts the five debug slash commands appear only in the enabled runtime. Runtime is dominated by fixture setup and extension registration. Side effects are limited to temporary filesystem mutation and process cwd changes.
 * @return {void} No return value.
 * @throws {AssertionError} Throws when command registration ignores the global debug tool wrapper flag.
 * @satisfies TST-115
 */
test("debug tool commands register only when enabled in global config", () => {
  const disabledFixture = initFixtureRepo({ fixtures: [] });
  const enabledFixture = initFixtureRepo({ fixtures: [] });
  const debugCommandNames = [
    "debug-compress",
    "debug-references",
    "debug-static-check",
    "debug-summarize",
    "debug-tokens",
  ];

  try {
    writeProjectConfigOverrides(disabledFixture.projectBase, {
      DEBUG_TOOL_COMMANDS_ENABLED: "disable",
    });

    const previousCwd = process.cwd();
    try {
      process.chdir(disabledFixture.projectBase);
      const disabledPi = createFakePi();
      piUsereqExtension(disabledPi);
      const disabledCommandNames = [...disabledPi.commands.keys()];
      for (const commandName of debugCommandNames) {
        assert.equal(disabledCommandNames.includes(commandName), false, `unexpected command ${commandName}`);
      }

      writeProjectConfigOverrides(enabledFixture.projectBase, {
        DEBUG_TOOL_COMMANDS_ENABLED: "enable",
      });

      process.chdir(enabledFixture.projectBase);
      const enabledPi = createFakePi();
      piUsereqExtension(enabledPi);
      const enabledCommandNames = [...enabledPi.commands.keys()];
      for (const commandName of debugCommandNames) {
        assert.ok(enabledCommandNames.includes(commandName), `missing command ${commandName}`);
      }
    } finally {
      process.chdir(previousCwd);
    }
  } finally {
    fs.rmSync(disabledFixture.projectBase, { recursive: true, force: true });
    fs.rmSync(enabledFixture.projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `req-references` registration is independent from bundled prompt inventory.
 * @details Confirms `references` is absent from `PROMPT_COMMAND_NAMES` while extension activation still registers `req-references` with the fixed dedicated description. Runtime is O(1). Side effects are limited to extension registration.
 * @return {void} No return value.
 * @throws {AssertionError} Throws when `references` remains in the bundled prompt inventory or the command description diverges.
 * @satisfies TST-102
 */
test("req-references registers outside the bundled prompt inventory and keeps its dedicated description", () => {
  const bundledPromptNames = PROMPT_COMMAND_NAMES as readonly string[];
  assert.equal(bundledPromptNames.includes("references"), false);

  const pi = createFakePi();
  piUsereqExtension(pi);

  assert.equal(
    pi.commands.get("req-references")?.description,
    REQ_REFERENCES_COMMAND_DESCRIPTION,
  );
});

/**
 * @brief Verifies `req-wtd` registration is independent from bundled prompt inventory.
 * @details Confirms `wtd` is absent from `PROMPT_COMMAND_NAMES` while extension activation still registers `req-wtd` with the fixed dedicated description. Runtime is O(1). Side effects are limited to extension registration.
 * @return {void} No return value.
 * @throws {AssertionError} Throws when `wtd` remains in the bundled prompt inventory or the command description diverges.
 * @satisfies TST-258
 */
test("req-wtd registers outside the bundled prompt inventory and keeps its dedicated description", () => {
  const bundledPromptNames = PROMPT_COMMAND_NAMES as readonly string[];
  assert.equal(bundledPromptNames.includes("wtd"), false);

  const pi = createFakePi();
  piUsereqExtension(pi);

  assert.equal(
    pi.commands.get("req-wtd")?.description,
    REQ_WTD_COMMAND_DESCRIPTION,
  );
});

test("token tools register agent-oriented descriptions and schema details", () => {
  const pi = createFakePi();
  piUsereqExtension(pi);

  const filesTokens = pi.tools.find((tool: RegisteredTool) => tool.name === "req-files-tokens");
  const tokens = pi.tools.find((tool: RegisteredTool) => tool.name === "req-tokens");
  assert.ok(filesTokens, "missing req-files-tokens tool");
  assert.ok(tokens, "missing req-tokens tool");

  assert.match(filesTokens.description ?? "", /monolithic token pack summary/);
  assert.ok(filesTokens.promptGuidelines?.some((line: string) => line.includes("monolithic pack-summary text")));
  assert.match(String((filesTokens.parameters as { description?: string } | undefined)?.description ?? ""), /monolithic pack-summary text/);

  assert.match(tokens.description ?? "", /canonical docs/);
  assert.ok(tokens.promptGuidelines?.some((line: string) => line.includes("monolithic pack-summary text")));
  assert.match(String((tokens.parameters as { description?: string } | undefined)?.description ?? ""), /monolithic pack-summary text/);
});

test("summary tools register agent-oriented descriptions and schema details", () => {
  const pi = createFakePi();
  piUsereqExtension(pi);

  const filesSummarize = pi.tools.find((tool: RegisteredTool) => tool.name === "req-files-summarize");
  const summarize = pi.tools.find((tool: RegisteredTool) => tool.name === "req-summarize");
  assert.ok(filesSummarize, "missing req-files-summarize tool");
  assert.ok(summarize, "missing req-summarize tool");

  assert.match(filesSummarize.description ?? "", /monolithic summary markdown report/);
  assert.ok(filesSummarize.promptGuidelines?.some((line: string) => line.includes("monolithic markdown")));
  assert.ok(filesSummarize.promptGuidelines?.some((line: string) => line.includes("Formatting contract:")));
  assert.match(String((filesSummarize.parameters as { description?: string } | undefined)?.description ?? ""), /monolithic markdown/);

  assert.match(summarize.description ?? "", /hardcoded `src` directory/);
  assert.ok(summarize.promptGuidelines?.some((line: string) => line.includes("file-structure markdown block")));
  assert.ok(summarize.promptGuidelines?.some((line: string) => line.includes("Configuration contract:")));
  assert.match(String((summarize.parameters as { description?: string } | undefined)?.description ?? ""), /monolithic markdown/);
});

test("req-references tool registers agent-oriented descriptions and schema details", () => {
  const pi = createFakePi();
  piUsereqExtension(pi);

  const references = pi.tools.find((tool: RegisteredTool) => tool.name === "req-references");
  assert.ok(references, "missing references tool");

  assert.match(references.description ?? "", /hardcoded `src` directory and `usereq\/docs`/);
  assert.ok(references.promptGuidelines?.some((line: string) => line.includes("overwrite `usereq/docs/REFERENCES.md`")));
  assert.ok(references.promptGuidelines?.some((line: string) => line.includes("generated markdown is never returned")));
  assert.match(String((references.parameters as { description?: string } | undefined)?.description ?? ""), /content\[0\]\.text returns only `success` or `error: <diagnostic>`/);
});

test("req-search tools register agent-oriented descriptions and schema details", () => {
  const pi = createFakePi();
  piUsereqExtension(pi);

  const filesSearch = pi.tools.find((tool: RegisteredTool) => tool.name === "req-files-search");
  const search = pi.tools.find((tool: RegisteredTool) => tool.name === "req-search");
  assert.ok(filesSearch, "missing req-files-search tool");
  assert.ok(search, "missing req-search tool");

  assert.match(filesSearch.description ?? "", /monolithic construct-search markdown report/);
  assert.ok(filesSearch.promptGuidelines?.some((line: string) => line.includes("Regex rule:")));
  assert.ok(filesSearch.promptGuidelines?.some((line: string) => line.includes("Supported tags [Typescript]:")));
  assert.ok(filesSearch.promptGuidelines?.some((line: string) => line.includes("Supported tags [Python]:")));
  assert.match(String((filesSearch.parameters as { description?: string } | undefined)?.description ?? ""), /monolithic markdown/);

  assert.match(search.description ?? "", /hardcoded `src` directory/);
  assert.ok(search.promptGuidelines?.some((line: string) => line.includes("monolithic markdown")));
  assert.ok(search.promptGuidelines?.some((line: string) => line.includes("Tag rule:")));
  assert.match(String((search.parameters as { description?: string } | undefined)?.description ?? ""), /monolithic markdown/);
});

test("compression tools register agent-oriented descriptions and schema details", () => {
  const pi = createFakePi();
  piUsereqExtension(pi);

  const filesCompress = pi.tools.find((tool: RegisteredTool) => tool.name === "req-files-compress");
  const compress = pi.tools.find((tool: RegisteredTool) => tool.name === "req-compress");
  assert.ok(filesCompress, "missing req-files-compress tool");
  assert.ok(compress, "missing req-compress tool");

  assert.match(filesCompress.description ?? "", /monolithic compression markdown report/);
  assert.ok(filesCompress.promptGuidelines?.some((line: string) => line.includes("Line-number behavior:")));
  assert.ok(filesCompress.promptGuidelines?.some((line: string) => line.includes("Formatting contract:")));
  assert.match(String((filesCompress.parameters as { description?: string } | undefined)?.description ?? ""), /monolithic markdown/);

  assert.match(compress.description ?? "", /hardcoded `src` directory/);
  assert.ok(compress.promptGuidelines?.some((line: string) => line.includes("monolithic markdown")));
  assert.ok(compress.promptGuidelines?.some((line: string) => line.includes("Formatting contract:")));
  assert.match(String((compress.parameters as { description?: string } | undefined)?.description ?? ""), /monolithic markdown/);
});

test("agent tools define custom renderResult with compact and expanded structured views", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const toolNames = [
      "req-files-tokens",
      "req-files-summarize",
      "req-files-compress",
      "req-files-search",
      "req-summarize",
      "req-references",
      "req-compress",
      "req-result-json-validator",
      "req-search",
      "req-tokens",
      "req-files-static-check",
      "req-static-check",
    ];
    for (const toolName of toolNames) {
      const tool = pi.tools.find((candidate: RegisteredTool) => candidate.name === toolName);
      assert.ok(tool, `missing tool ${toolName}`);
      assert.equal(typeof tool?.renderResult, "function", `missing renderResult for ${toolName}`);
    }

    fs.writeFileSync(path.join(projectBase, "src", "render_result_target.ts"), "export function alpha(): number {\n  return 1;\n}\n", "utf8");
    const tool = pi.tools.find((candidate: RegisteredTool) => candidate.name === "req-files-search");
    assert.ok(tool?.renderResult, "missing renderResult for req-files-search");
    const params = {
      tag: "FUNCTION",
      pattern: "^alpha$",
      files: ["src/render_result_target.ts"],
    };
    const result = await executeRegisteredTool(pi, "req-files-search", projectBase, params);
    const theme: FakeThemeAdapter = {
      fg: (color: string, text: string) => formatFakeThemeForeground(color, text),
      bgFromFg: (color: string, text: string) => formatFakeThemeBackgroundFromForeground(color, text),
      bold: (text: string) => `<bold>${text}</bold>`,
    };
    const compact = tool.renderResult(result, { expanded: false, isPartial: false }, theme, { args: params }).render(120).join("\n");
    const expanded = tool.renderResult(result, { expanded: true, isPartial: false }, theme, { args: params }).render(120).join("\n");
    assert.match(compact, /req-files-search/);
    assert.match(compact, /tag="FUNCTION"/);
    assert.match(compact, /pattern="\^alpha\$"/);
    assert.match(compact, /files=\["src\/render_result_target\.ts"\]/);
    assert.doesNotMatch(compact, /### FUNCTION/);
    assert.match(expanded, /### FUNCTION: `alpha`/);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-files-tokens returns monolithic token summary text with execution diagnostics", async () => {
  const { projectBase } = initFixtureRepo({
    fixtures: [],
    docs: {
      "REQUIREMENTS.md": "---\ntitle: Requirements\n---\n# Requirements\nAlpha\nBeta\n",
      "WORKFLOW.md": "# Workflow\nStep one\n",
      "REFERENCES.md": "# Summarize\nEntry one\n",
    },
  });
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-files-tokens", projectBase, {
      files: [`${DOCS_DIR}/REQUIREMENTS.md`, `${DOCS_DIR}/MISSING.md`],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };

    const content = result.content?.[0]?.text ?? "";
    assert.match(content, /Pack Summary/);
    assert.match(content, /REQUIREMENTS\.md/);
    assert.equal(result.details?.execution.code, 0);
    assert.ok(result.details?.execution.stderr_lines?.some((line) => /MISSING\.md/.test(line)));
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-files-tokens defers js-tiktoken loading until execution and returns monolithic dependency failures", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const missingModuleError = new Error("Cannot find module 'js-tiktoken'");
  setJsTiktokenModuleLoaderForTests(() => {
    throw missingModuleError;
  });
  try {
    const pi = createFakePi();
    assert.doesNotThrow(() => piUsereqExtension(pi));
    const result = await executeRegisteredTool(pi, "req-files-tokens", projectBase, {
      files: [`${DOCS_DIR}/REQUIREMENTS.md`],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };

    assert.equal(result.details?.execution.code, 1);
    assert.match(result.content?.[0]?.text ?? "", /js-tiktoken/);
    assert.ok(result.details?.execution.stderr_lines?.some((line) => /npm ci/.test(line)));
  } finally {
    setJsTiktokenModuleLoaderForTests(undefined);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies req-result-json-validator registers as a default-enabled agent tool outside slash commands.
 * @details Activates the extension once, asserts the tool registers with a custom renderer, a
 * machine-oriented description binding the tool exclusively to final-output JSON contract
 * validation while prohibiting generic JSON validation, a schema describing the monolithic verdict
 * contract plus the mandatory final-output fields, default-enabled configurable-tool membership,
 * and the documented alphabetical non-files custom-tool menu ordering, while no slash command of
 * the same name exists. Runtime is O(1) plus extension registration. Side effects are limited to
 * in-memory registration state. No filesystem or network access occurs.
 * @return {void} No return value.
 * @throws {AssertionError} Throws when req-result-json-validator registration, description, or default
 * enablement deviates from the documented contract.
 * @satisfies TST-229, TST-233, REQ-701, REQ-709
 */
test("req-result-json-validator registers as a default-enabled agent tool outside slash commands", () => {
  const pi = createFakePi();
  piUsereqExtension(pi);

  assert.ok(![...pi.commands.keys()].includes("req-result-json-validator"), "req-result-json-validator must not register as a slash command");
  const tool = pi.tools.find((candidate: RegisteredTool) => candidate.name === "req-result-json-validator");
  assert.ok(tool, "missing req-result-json-validator tool");
  assert.equal(typeof tool?.renderResult, "function", "missing renderResult for req-result-json-validator");
  assert.match(tool?.description ?? "", /final output JSON message/i);
  assert.match(tool?.description ?? "", /NOT a generic JSON validator/);
  assert.match(tool?.description ?? "", /ONLY on the final output JSON object/);
  assert.match(
    String((tool?.parameters as { description?: string } | undefined)?.description ?? ""),
    /monolithic markdown verdict/,
  );
  assert.match(
    String((tool?.parameters as { description?: string } | undefined)?.description ?? ""),
    /mandatory final-output fields/,
  );
  assert.ok(tool?.promptGuidelines?.some((line: string) => line.includes("ONLY to validate the complete final output JSON message")));
  assert.ok(tool?.promptGuidelines?.some((line: string) => line.includes("Do NOT use it for generic JSON validation")));
  assert.ok((PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES as readonly string[]).includes("req-result-json-validator"));
  const sortedCustomTools = [...PI_USEREQ_CUSTOM_TOOL_NAMES].sort(comparePiUsereqStartupToolNames);
  assert.equal(sortedCustomTools.indexOf("req-release"), sortedCustomTools.indexOf("req-references") + 1);
  assert.equal(sortedCustomTools.indexOf("req-result-json-validator"), sortedCustomTools.indexOf("req-release") + 1);
});

/**
 * @brief Verifies req-result-json-validator returns monolithic verdict documents with execution diagnostics.
 * @details Writes one valid and one invalid JSON file next to one missing file, executes the
 * registered tool with inline content plus the three file paths, and asserts one monolithic verdict
 * document in content[0].text carrying a record per input in request order, valid and invalid
 * results, final-output contract markers with mandatory-field issue bullets, root type and
 * structural counts, line plus column diagnostics, the validation summary, and details.execution
 * limited to the numeric exit code. Runtime is dominated by extension registration plus one
 * tokenizer encode per record. Side effects are limited to temporary filesystem mutation and
 * process cwd changes inside the helper.
 * @return {Promise<void>} Promise resolved when every assertion completes.
 * @throws {AssertionError} Throws when the verdict payload, record ordering, or execution metadata
 * deviates from the documented contract.
 * @satisfies TST-230, REQ-703, REQ-704, REQ-705, REQ-707, REQ-708, REQ-726, REQ-727
 */
test("req-result-json-validator returns monolithic verdict markdown with execution diagnostics", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  try {
    fs.writeFileSync(path.join(projectBase, "valid.json"), '{"alpha": 1, "beta": [true, null]}', "utf8");
    fs.writeFileSync(path.join(projectBase, "invalid.json"), '{\n  "alpha": 1,\n}\n', "utf8");
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-result-json-validator", projectBase, {
      content: '{"alpha": 1}',
      files: ["valid.json", "invalid.json", "missing.json"],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number } };
    };

    const text = result.content?.[0]?.text ?? "";
    assert.match(text, /@@@ content \| JSON/);
    assert.match(text, /@@@ valid\.json \| JSON/);
    assert.match(text, /@@@ invalid\.json \| JSON/);
    assert.match(text, /@@@ missing\.json \| JSON/);
    assert.match(text, /> Result: valid/);
    assert.match(text, /> Result: invalid/);
    assert.match(text, /> Final-output contract: invalid/);
    assert.match(text, /- @final-output-issue /);
    assert.match(text, /- @root-type object/);
    assert.match(text, /- @total-keys 1/);
    assert.match(text, /- @line 3/);
    assert.match(text, /- @column 1/);
    assert.match(text, /Unable to read file/);
    assert.match(text, /## Validation Summary/);
    assert.match(text, /- @requests 4/);
    assert.match(text, /- @valid 2/);
    assert.match(text, /- @invalid 2/);
    assert.equal(result.details?.execution.code, 0);
    assert.ok(Array.isArray((result.details?.execution as { stdout_lines?: string[] }).stdout_lines));
    assert.equal((result.details?.execution as { stderr_lines?: string[] }).stderr_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-files-summarize returns monolithic summary markdown", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const samplePath = path.join(projectBase, "src", "sample.ts");
  fs.writeFileSync(samplePath, `/**
 * @file
 * @brief Sample source file.
 */

/**
 * @brief Builds the sample value.
 * @param[in] input {string} Caller-supplied value.
 * @return {string} Upper-cased result.
 * @satisfies REQ-011
 */
export function buildSample(input: string): string {
  return input.toUpperCase();
}
`, "utf8");
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-files-summarize", projectBase, {
      files: ["src/sample.ts", "src/missing.ts"],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };

    const content = result.content?.[0]?.text ?? "";
    assert.match(content, /# sample\.ts \| TypeScript/);
    assert.match(content, /## Definitions/);
    assert.match(content, /buildSample/);
    assert.match(content, /Caller-supplied value\./);
    assert.equal(result.details?.execution.code, 0);
    assert.deepEqual(result.details?.execution.stderr_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-summarize returns monolithic project summary markdown", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  fs.writeFileSync(path.join(projectBase, "src", "alpha.ts"), "export const ALPHA = 1;\n", "utf8");
  fs.mkdirSync(path.join(projectBase, "src", "nested"), { recursive: true });
  fs.writeFileSync(path.join(projectBase, "src", "nested", "beta.ts"), "export function beta(): number {\n  return 2;\n}\n", "utf8");
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-summarize", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };

    const content = result.content?.[0]?.text ?? "";
    assert.match(content, /# Files Structure/);
    assert.match(content, /src\/alpha\.ts/);
    assert.match(content, /src\/nested\/beta\.ts/);
    assert.match(content, /# alpha\.ts \| TypeScript/);
    assert.match(content, /# beta\.ts \| TypeScript/);
    assert.equal(result.details?.execution.code, 0);
    assert.deepEqual(result.details?.execution.stderr_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-references overwrites hardcoded usereq/docs/REFERENCES.md and returns status-only success", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  fs.writeFileSync(path.join(projectBase, "src", "alpha.ts"), "export const ALPHA = 1;\n", "utf8");
  fs.mkdirSync(path.join(projectBase, "src", "nested"), { recursive: true });
  fs.writeFileSync(path.join(projectBase, "src", "nested", "beta.ts"), "export function beta(): number {\n  return 2;\n}\n", "utf8");
  const docsDir = path.join(projectBase, ...DOCS_DIR.split("/"));
  fs.mkdirSync(docsDir, { recursive: true });
  fs.writeFileSync(path.join(docsDir, "REFERENCES.md"), "stale\n", "utf8");

  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const referencesResult = await executeRegisteredTool(pi, "req-references", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[]; stdout_lines?: string[] } };
    };
    const summarizeResult = await executeRegisteredTool(pi, "req-summarize", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
    };

    const referencesPath = path.join(docsDir, "REFERENCES.md");
    const writtenText = fs.readFileSync(referencesPath, "utf8");
    assert.equal(referencesResult.content?.[0]?.text ?? "", "success");
    assert.match(writtenText, /# Files Structure/);
    assert.match(writtenText, /## `src\/alpha\.ts`/);
    assert.match(writtenText, /\| Symbol \| Kind \| Vis \| Lines \| Brief \| Satisfies \|/);
    assert.match(writtenText, /## Requirement Traceability Index/);
    assert.ok((summarizeResult.content?.[0]?.text ?? "").includes("alpha.ts"));
    assert.doesNotMatch(writtenText, /^stale$/m);
    assert.equal(referencesResult.details?.execution.code, 0);
    assert.deepEqual(referencesResult.details?.execution.stderr_lines, undefined);
    assert.deepEqual(referencesResult.details?.execution.stdout_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies the `references` tool writes the no-source placeholder like `req-references`.
 * @details Runs the `references` agent tool against a documentation-only fixture repository whose configured source directory holds no supported source file, then confirms the exact `NO_SOURCE_REFERENCES_PLACEHOLDER` payload is written into the configured `REFERENCES.md` and the tool reports the status-only `success` payload with clean execution metadata, mirroring the `/req-references` no-source branch through the shared `hasAnalyzableSourceFiles(...)` plus `writeNoSourcePlaceholderDocument(...)` helpers. Runtime is dominated by temporary fixture setup plus one placeholder write. Side effects are limited to temporary repository mutation.
 * @return {Promise<void>} Promise resolved after no-source tool assertions complete.
 * @throws {AssertionError} Throws when the placeholder content diverges, the tool reports an error payload, or execution metadata leaks stdout diagnostics.
 * @satisfies REQ-293, REQ-294, REQ-296, REQ-300, REQ-620, REQ-622, TST-100, TST-204
 */
test("req-references tool writes the no-source REFERENCES.md placeholder like req-references", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-references", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[]; stdout_lines?: string[] } };
    };

    const referencesPath = path.join(projectBase, DOCS_DIR, "REFERENCES.md");
    assert.equal(result.content?.[0]?.text ?? "", "success");
    assert.equal(fs.readFileSync(referencesPath, "utf8"), NO_SOURCE_REFERENCES_PLACEHOLDER);
    assert.equal(result.details?.execution.code, 0);
    assert.deepEqual(result.details?.execution.stderr_lines, undefined);
    assert.deepEqual(result.details?.execution.stdout_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-references returns status-only errors for source-discovery and write failures", async () => {
  const sourceFailure = initFixtureRepo({ fixtures: [] });
  fs.rmSync(path.join(sourceFailure.projectBase, ".git"), { recursive: true, force: true });
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-references", sourceFailure.projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[]; stdout_lines?: string[] } };
    };

    assert.equal(result.content?.[0]?.text ?? "", "error: failed to collect source files with `git ls-files` in project root.");
    assert.equal(result.details?.execution.code, 1);
    assert.deepEqual(result.details?.execution.stdout_lines, undefined);
    assert.ok(result.details?.execution.stderr_lines?.some((line) => line.includes("failed to collect source files")));
  } finally {
    fs.rmSync(sourceFailure.projectBase, { recursive: true, force: true });
  }

  const writeFailure = initFixtureRepo({ fixtures: [] });
  fs.writeFileSync(path.join(writeFailure.projectBase, "src", "alpha.ts"), "export const ALPHA = 1;\n", "utf8");
  fs.rmSync(path.join(writeFailure.projectBase, ...DOCS_DIR.split("/")), { recursive: true, force: true });

  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-references", writeFailure.projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[]; stdout_lines?: string[] } };
    };

    assert.match(result.content?.[0]?.text ?? "", /^error: ENOENT:/);
    assert.equal(result.details?.execution.code, 1);
    assert.deepEqual(result.details?.execution.stdout_lines, undefined);
    assert.ok(result.details?.execution.stderr_lines?.some((line) => /^error: ENOENT:/.test(line)));
  } finally {
    fs.rmSync(writeFailure.projectBase, { recursive: true, force: true });
  }
});

test("req-files-compress returns monolithic compression markdown", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const samplePath = path.join(projectBase, "src", "sample.ts");
  fs.writeFileSync(samplePath, `/**
 * @file
 * @brief Sample source file.
 */

/**
 * @brief Builds the sample value.
 * @param[in] input {string} Caller-supplied value.
 * @return {string} Upper-cased result.
 */
export function buildSample(input: string): string {
  // stripped comment
  return input.toUpperCase();
}
`, "utf8");
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-files-compress", projectBase, {
      files: ["src/sample.ts", "src/missing.ts"],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };

    const content = result.content?.[0]?.text ?? "";
    assert.match(content, /@@@ src\/sample\.ts \| typescript/);
    assert.match(content, /> Lines: 11-14/);
    assert.match(content, /^11: export function buildSample/m);
    assert.equal(result.details?.execution.code, 0);
    assert.deepEqual(result.details?.execution.stderr_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-compress returns monolithic repository-scoped compression markdown", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  fs.writeFileSync(
    path.join(projectBase, "src", "alpha.ts"),
    "export const ALPHA = 1;\n",
    "utf8",
  );
  fs.mkdirSync(path.join(projectBase, "src", "nested"), { recursive: true });
  fs.writeFileSync(
    path.join(projectBase, "src", "nested", "beta.ts"),
    "export function buildBeta(): number {\n  return 2;\n}\n",
    "utf8",
  );
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-compress", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };

    const content = result.content?.[0]?.text ?? "";
    assert.match(content, /@@@ src\/alpha\.ts \| typescript/);
    assert.match(content, /@@@ src\/nested\/beta\.ts \| typescript/);
    assert.match(content, /^\d+: export function buildBeta/m);
    assert.equal(result.details?.execution.code, 0);
    assert.deepEqual(result.details?.execution.stderr_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-files-search returns monolithic req-search markdown", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const samplePath = path.join(projectBase, "src", "sample.ts");
  fs.writeFileSync(samplePath, `/**
 * @file
 * @brief Sample source file.
 */

/**
 * @brief Builds the sample value.
 * @param[in] input {string} Caller-supplied value.
 * @return {string} Upper-cased result.
 * @satisfies REQ-089
 */
export function buildSample(input: string): string {
  return input.toUpperCase();
}
`, "utf8");
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-files-search", projectBase, {
      tag: "FUNCTION",
      pattern: "^buildSample$",
      files: ["src/sample.ts", "src/missing.ts"],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };

    const content = result.content?.[0]?.text ?? "";
    assert.match(content, /### FUNCTION: `buildSample`/);
    assert.match(content, /> Signature: `export function buildSample\(input: string\): string`/);
    assert.match(content, /> Lines: 12-14/);
    assert.match(content, /^12: export function buildSample/m);
    assert.equal(result.details?.execution.code, 0);
    assert.deepEqual(result.details?.execution.stderr_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-search returns monolithic repository-scoped construct-search markdown", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  fs.writeFileSync(
    path.join(projectBase, "src", "alpha.ts"),
    `/**
 * @brief Builds alpha.
 * @return {number} Constant one.
 */
export function buildAlpha(): number {
  return 1;
}
`,
    "utf8",
  );
  fs.mkdirSync(path.join(projectBase, "src", "nested"), { recursive: true });
  fs.writeFileSync(
    path.join(projectBase, "src", "nested", "beta.ts"),
    "export function helperBeta(): number {\n  return 2;\n}\n",
    "utf8",
  );
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const result = await executeRegisteredTool(pi, "req-search", projectBase, {
      tag: "FUNCTION",
      pattern: "^build",
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };

    const content = result.content?.[0]?.text ?? "";
    assert.match(content, /### FUNCTION: `buildAlpha`/);
    assert.match(content, /^\d+: export function buildAlpha/m);
    assert.doesNotMatch(content, /helperBeta/);
    assert.equal(result.details?.execution.code, 0);
    assert.deepEqual(result.details?.execution.stderr_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("source-extraction agent tools preserve leading tabs in emitted content", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const samplePath = path.join(projectBase, "src", "sample.go");
  fs.writeFileSync(samplePath, `package main

import (
	"bytes"
	"context"
	"fmt"
)

type Runner interface {
	Run(ctx context.Context) error
}

type Server struct{}

func (s *Server) Start(ctx context.Context) error {
	var buffer bytes.Buffer
	fmt.Println("start", buffer.Len())
	return nil
}
`, "utf8");
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);

    const filesSummarizeResult = await executeRegisteredTool(pi, "req-files-summarize", projectBase, {
      files: ["src/sample.go"],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number } };
    };
    assert.match(filesSummarizeResult.content?.[0]?.text ?? "", /\tvar buffer bytes\.Buffer/);
    assert.equal(filesSummarizeResult.details?.execution.code, 0);

    const summarizeResult = await executeRegisteredTool(pi, "req-summarize", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number } };
    };
    assert.match(summarizeResult.content?.[0]?.text ?? "", /\tvar buffer bytes\.Buffer/);
    assert.equal(summarizeResult.details?.execution.code, 0);

    const filesCompressResult = await executeRegisteredTool(pi, "req-files-compress", projectBase, {
      files: ["src/sample.go"],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number } };
    };
    assert.match(filesCompressResult.content?.[0]?.text ?? "", /\d+: \t"context"/);
    assert.equal(filesCompressResult.details?.execution.code, 0);

    const compressResult = await executeRegisteredTool(pi, "req-compress", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number } };
    };
    assert.match(compressResult.content?.[0]?.text ?? "", /\d+: \t"context"/);
    assert.equal(compressResult.details?.execution.code, 0);

    const filesSearchResult = await executeRegisteredTool(pi, "req-files-search", projectBase, {
      tag: "METHOD|FUNCTION",
      pattern: "^Start$",
      files: ["src/sample.go"],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number } };
    };
    assert.match(filesSearchResult.content?.[0]?.text ?? "", /\d+: \tfmt\.Println\("start", buffer\.Len\(\)\)/);
    assert.equal(filesSearchResult.details?.execution.code, 0);

    const searchResult = await executeRegisteredTool(pi, "req-search", projectBase, {
      tag: "METHOD|FUNCTION",
      pattern: "^Start$",
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number } };
    };
    assert.match(searchResult.content?.[0]?.text ?? "", /\d+: \tfmt\.Println\("start", buffer\.Len\(\)\)/);
    assert.equal(searchResult.details?.execution.code, 0);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("req-static-check tools return monolithic text payloads with minimal execution details", async () => {
  const { projectBase } = initFixtureRepo({
    fixtures: [],
    staticCheck: {
      TypeScript: createStaticCheckLanguageConfig([{ module: "Command", cmd: "node", params: ["-e", "process.exit(0)"] }], "enable"),
    },
  });
  fs.writeFileSync(path.join(projectBase, "src", "check.ts"), "export const VALUE = 1;\n", "utf8");
  const add = spawnSync("git", ["add", "."], { cwd: projectBase, encoding: "utf8" });
  assert.equal(add.status, 0, add.stderr);
  const commit = spawnSync("git", ["commit", "-m", "add static-check input"], { cwd: projectBase, encoding: "utf8" });
  assert.equal(commit.status, 0, commit.stderr);
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);

    const filesStaticCheckResult = await executeRegisteredTool(pi, "req-files-static-check", projectBase, {
      files: ["src/check.ts", "src/missing.ts"],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };
    assert.equal(
      filesStaticCheckResult.content?.[0]?.text,
      `# Static-Check(Command[node]): node -e process.exit(0) ${path.join(projectBase, "src", "check.ts")}\nResult: OK\n\n[stderr]\n  Warning: skipping (not found or not a file): src/missing.ts`,
    );
    assert.equal(filesStaticCheckResult.details?.execution.code, 0);
    assert.ok(filesStaticCheckResult.details?.execution.stderr_lines?.some((line) => /src\/missing\.ts/.test(line)));

    const staticCheckResult = await executeRegisteredTool(pi, "req-static-check", projectBase) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };
    assert.equal(
      staticCheckResult.content?.[0]?.text,
      `# Static-Check(Command[node]): node -e process.exit(0) ${path.join(projectBase, "src", "check.ts")}\nResult: OK`,
    );
    assert.equal(staticCheckResult.details?.execution.code, 0);
    assert.deepEqual(staticCheckResult.details?.execution.stderr_lines, undefined);

    saveFixtureConfigs(projectBase, {
      ...getDefaultConfig(projectBase),
      "static-check": {
        TypeScript: createStaticCheckLanguageConfig([{ module: "Command", cmd: "node", params: ["-e", "process.exit(0)"] }], "disable"),
      },
    });
    const disabledFilesStaticCheckResult = await executeRegisteredTool(pi, "req-files-static-check", projectBase, {
      files: ["src/check.ts"],
    }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number; stderr_lines?: string[] } };
    };
    assert.equal(disabledFilesStaticCheckResult.content?.[0]?.text ?? "", "");
    assert.equal(disabledFilesStaticCheckResult.details?.execution.code, 0);
    assert.deepEqual(disabledFilesStaticCheckResult.details?.execution.stderr_lines, undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies debug tool wrapper commands notify tool content on the main window and reject when disabled.
 * @details Enables debug tool wrapper commands for one fixture project, compares the five debug slash-command notification payloads against the matching tool `content[0].text`, asserts the editor text stays empty, then disables the flag and verifies the already-registered wrappers reject further execution. Runtime is dominated by tool execution plus temporary git fixture setup. Side effects are limited to temporary filesystem mutation, notification capture, and process cwd changes.
 * @return {Promise<void>} Promise resolved when the verification completes.
 * @throws {AssertionError} Throws when a debug wrapper notification diverges from the wrapped tool text, the editor is written, or disabled execution is accepted.
 * @satisfies TST-116
 */
test("debug tool wrapper commands mirror tool content and reject when disabled", async () => {
  const { projectBase } = initFixtureRepo({
    fixtures: [],
    staticCheck: {
      TypeScript: createStaticCheckLanguageConfig([{ module: "Command", cmd: "node", params: ["-e", "process.exit(0)"] }], "enable"),
    },
  });
  fs.writeFileSync(path.join(projectBase, "src", "check.ts"), "export const VALUE = 1;\n", "utf8");
  const add = spawnSync("git", ["add", "."], { cwd: projectBase, encoding: "utf8" });
  assert.equal(add.status, 0, add.stderr);
  const commit = spawnSync("git", ["commit", "-m", "add debug tool inputs"], { cwd: projectBase, encoding: "utf8" });
  assert.equal(commit.status, 0, commit.stderr);

  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_TOOL_COMMANDS_ENABLED: "enable",
    });

    process.chdir(projectBase);
    const pi = createFakePi();
    piUsereqExtension(pi);

    const compressToolResult = await executeRegisteredTool(pi, "req-compress", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const referencesToolResult = await executeRegisteredTool(pi, "req-references", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const staticCheckToolResult = await executeRegisteredTool(pi, "req-static-check", projectBase) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const summarizeToolResult = await executeRegisteredTool(pi, "req-summarize", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const tokensToolResult = await executeRegisteredTool(pi, "req-tokens", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
    };

    const compressCtx = createFakeCtx(projectBase);
    await pi.commands.get("debug-compress")!.handler("", compressCtx);
    assert.deepEqual(compressCtx.__state.notifications, [
      { message: compressToolResult.content?.[0]?.text ?? "", level: "info" },
    ]);
    assert.equal(compressCtx.__state.editorText, "");

    const referencesCtx = createFakeCtx(projectBase);
    await pi.commands.get("debug-references")!.handler("", referencesCtx);
    assert.deepEqual(referencesCtx.__state.notifications, [
      { message: referencesToolResult.content?.[0]?.text ?? "", level: "info" },
    ]);
    assert.equal(referencesCtx.__state.editorText, "");

    const staticCheckCtx = createFakeCtx(projectBase);
    await pi.commands.get("debug-static-check")!.handler("", staticCheckCtx);
    assert.deepEqual(staticCheckCtx.__state.notifications, [
      { message: staticCheckToolResult.content?.[0]?.text ?? "", level: "info" },
    ]);
    assert.equal(staticCheckCtx.__state.editorText, "");

    const summarizeCtx = createFakeCtx(projectBase);
    await pi.commands.get("debug-summarize")!.handler("", summarizeCtx);
    assert.deepEqual(summarizeCtx.__state.notifications, [
      { message: summarizeToolResult.content?.[0]?.text ?? "", level: "info" },
    ]);
    assert.equal(summarizeCtx.__state.editorText, "");

    const tokensCtx = createFakeCtx(projectBase);
    await pi.commands.get("debug-tokens")!.handler("", tokensCtx);
    assert.deepEqual(tokensCtx.__state.notifications, [
      { message: tokensToolResult.content?.[0]?.text ?? "", level: "info" },
    ]);
    assert.equal(tokensCtx.__state.editorText, "");

    writeProjectConfigOverrides(projectBase, {
      DEBUG_TOOL_COMMANDS_ENABLED: "disable",
    });
    for (const commandName of [
      "debug-compress",
      "debug-references",
      "debug-static-check",
      "debug-summarize",
      "debug-tokens",
    ]) {
      const disabledCtx = createFakeCtx(projectBase);
      await assert.rejects(
        async () => pi.commands.get(commandName)!.handler("", disabledCtx),
        /disabled by Debug > Enable debug commands for tools/u,
      );
      assert.equal(disabledCtx.__state.editorText, "");
    }
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies debug tool wrapper commands register main-window descriptions and notify failures at error severity.
 * @details Activates the extension for one fixture project whose only TypeScript checker always fails, asserts the five debug slash commands carry the pinned `Run <tool> and notify the tool output in the main window` descriptions, then invokes `debug-static-check` and asserts exactly one `error`-level notification carrying the `req-static-check` tool `content[0].text` while the editor text stays empty. Runtime is dominated by the failing checker execution plus temporary git fixture setup. Side effects are limited to temporary filesystem mutation, notification capture, and process cwd changes.
 * @return {Promise<void>} Promise resolved when the verification completes.
 * @throws {AssertionError} Throws when a description diverges, the failing wrapper notifies at another severity or with another payload, or the editor is written.
 * @satisfies TST-301
 */
test("debug tool commands register main-window descriptions and notify failures at error severity", async () => {
  const { projectBase } = initFixtureRepo({
    fixtures: [],
    staticCheck: {
      TypeScript: createStaticCheckLanguageConfig([{ module: "Command", cmd: "node", params: ["-e", "process.exit(1)"] }], "enable"),
    },
  });
  fs.writeFileSync(path.join(projectBase, "src", "check.ts"), "export const VALUE = 1;\n", "utf8");
  const add = spawnSync("git", ["add", "."], { cwd: projectBase, encoding: "utf8" });
  assert.equal(add.status, 0, add.stderr);
  const commit = spawnSync("git", ["commit", "-m", "add failing static-check input"], { cwd: projectBase, encoding: "utf8" });
  assert.equal(commit.status, 0, commit.stderr);

  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_TOOL_COMMANDS_ENABLED: "enable",
    });

    process.chdir(projectBase);
    const pi = createFakePi();
    piUsereqExtension(pi);

    assert.equal(pi.commands.get("debug-compress")?.description, "Run compress and notify the tool output in the main window");
    assert.equal(pi.commands.get("debug-references")?.description, "Run references and notify the tool output in the main window");
    assert.equal(pi.commands.get("debug-static-check")?.description, "Run static-check and notify the tool output in the main window");
    assert.equal(pi.commands.get("debug-summarize")?.description, "Run summarize and notify the tool output in the main window");
    assert.equal(pi.commands.get("debug-tokens")?.description, "Run tokens and notify the tool output in the main window");

    const staticCheckToolResult = await executeRegisteredTool(pi, "req-static-check", projectBase) as {
      content?: Array<{ type: string; text?: string }>;
    };
    assert.match(staticCheckToolResult.content?.[0]?.text ?? "", /Result: ERROR/u);

    const ctx = createFakeCtx(projectBase);
    await pi.commands.get("debug-static-check")!.handler("", ctx);
    assert.deepEqual(ctx.__state.notifications, [
      { message: staticCheckToolResult.content?.[0]?.text ?? "", level: "error" },
    ]);
    assert.equal(ctx.__state.editorText, "");
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("configuration menu saves the complete project-local .usereq.conf including default-equal values", async () => {
  const cwd = createTempDir("pi-usereq-menu-");
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);

  await command!.handler("", createFakeCtx(cwd, { selects: ["Auto git commit", "Save and close"] }));
  const localConfig = readProjectConfigJson(cwd);
  assert.deepEqual(localConfig, expectedLocalConfig(cwd));
  assert.equal(Object.hasOwn(localConfig ?? {}, "docs-dir"), false);
  assert.equal(Object.hasOwn(localConfig ?? {}, "tests-dir"), false);
  assert.equal(Object.hasOwn(localConfig ?? {}, "src-dir"), false);
  const globalConfig = readGlobalConfigJson();
  assert.equal(globalConfig.AUTO_GIT_COMMIT, "disable");
  assert.equal(Object.hasOwn(globalConfig, "docs-dir"), false);
  assert.equal(fs.existsSync(path.join(cwd, ".pi-usereq.json")), false);
});

test("configuration menu omits removed directory items and places Context Files first", async () => {
  const cwd = createTempDir("pi-usereq-menu-path-contracts-");
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: ["Save and close"],
  });

  await command!.handler("", ctx);

  const topMenu = ctx.__state.selectCalls.find((call: { title: string }) => call.title === "pi-usereq");
  assert.ok(topMenu);
  const labels = topMenu.items as string[];
  assert.equal(labels.some((item) => /Document directory|Source-code directories|Unit tests directory/.test(item)), false);
  const contextIdx = labels.findIndex((item) => item.includes("Context Files"));
  const autoCommitIdx = labels.findIndex((item) => item.includes("Auto git commit"));
  assert.equal(contextIdx, 0);
  assert.equal(autoCommitIdx, 1);
});

test("configuration menu forces worktree rows off and dim when auto git commit is disabled", async () => {
  const cwd = createTempDir("pi-usereq-menu-worktree-");
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: ["Auto git commit", "Git worktree", "Worktree prefix", "Save and close"],
    inputs: ["custom-prefix-"],
  });

  await command!.handler("", ctx);

  const globalConfig = readGlobalConfigJson();
  const effectiveConfig = loadConfig(cwd);
  const defaultConfig = getDefaultConfig(cwd);
  const renderedLockedMenu = (ctx.__state.customRenderLines[1] ?? []).join("\n");
  assert.equal(globalConfig.AUTO_GIT_COMMIT, "disable");
  assert.equal(globalConfig.GIT_WORKTREE_ENABLED, "disable");
  assert.equal(globalConfig.GIT_WORKTREE_PREFIX, defaultConfig.GIT_WORKTREE_PREFIX);
  assert.equal(effectiveConfig.GIT_WORKTREE_PREFIX, defaultConfig.GIT_WORKTREE_PREFIX);
  assert.equal(fs.existsSync(getProjectConfigPath(cwd)), true);
  assert.match(renderedLockedMenu, /<dim>Git worktree/);
  assert.match(renderedLockedMenu, /<dim>Worktree prefix/);
});

test("configuration menu omits prompt-delivery controls and persisted config omits removed runtime fields", async () => {
  const cwd = createTempDir("pi-usereq-menu-current-session-");
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, { selects: ["Save and close"] });

  await command!.handler("", ctx);

  const menuItems = ctx.__state.selectCalls[0]?.items ?? [];
  assert.equal(menuItems.some((item: string) => item.includes("reset-context")), false);
  assert.equal(fs.existsSync(getProjectConfigPath(cwd)), false);
  assert.equal(fs.existsSync(path.join(cwd, ".pi-usereq.json")), false);
});

test("configuration menus expose the documented row ordering with Show local and Show global configuration rows and omit overview or notification-reference rows", async () => {
  const cwd = fs.mkdtempSync(
    path.join(process.env.HOME ?? process.cwd(), "pi-usereq-menu-structure-"),
  );
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, { selects: ["notifications", "Save and close", "Save and close"] });

  await command!.handler("", ctx);

  const renderedMenu = (ctx.__state.customRenderLines[0] ?? []).join("\n");
  const renderedNotificationsMenu = (ctx.__state.customRenderLines[1] ?? []).join("\n");
  assert.deepEqual(ctx.__state.selectCalls[0]?.items ?? [], [
    "Context Files",
    "Auto git commit",
    "Git worktree",
    "Worktree prefix",
    "Language static code checkers",
    "Enable tools",
    "Notifications",
    "Debug",
    "Show local configuration",
    "Show global configuration",
    "Reset defaults",
  ]);
  assert.ok(
    renderedMenu.includes(`<dim>${buildExpectedShowLocalConfigPath(cwd)}</dim>`),
    "Show local configuration must render the dim local .usereq.conf path",
  );
  const showGlobalChoice = ctx.__state.selectCalls[0]?.choices?.find(
    (choice: { id?: string; value?: string; valueTone?: string }) => choice.id === "show-global-config",
  );
  assert.equal(showGlobalChoice?.value, buildExpectedShowGlobalConfigPath());
  assert.equal(showGlobalChoice?.valueTone, "dim");
  assert.ok(renderedMenu.includes("notification:off • sound:none • pushover:off"));
  assert.ok(renderedMenu.includes("disable"));
  assert.doesNotMatch(renderedMenu, /beep:/);
  assert.match(renderedNotificationsMenu, /<dim>Enable pushover/);
  assert.match(renderedNotificationsMenu, /<dim>configure user\/token keys first<\/dim>/);
  assert.deepEqual(ctx.__state.selectCalls[1]?.items ?? [], [
    "Enable notification",
    "Notification events",
    "Notify command",
    "Enable sound (boot value)",
    "Sound events",
    "Sound toggle hotkey bind",
    "Sound command (low vol.)",
    "Sound command (mid vol.)",
    "Sound command (high vol.)",
    "Enable pushover",
    "Pushover events",
    "Pushover priority",
    "Pushover title",
    "Pushover text",
    "Pushover User Key/Delivery Group Key",
    "Pushover Token/API Token Key",
    "Reset defaults",
  ]);
});

test("show local and global configuration save pending config, close the menu, and write persisted file text into the editor", async () => {
  const cwd = createTempDir("pi-usereq-menu-show-config-");
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const localCtx = createFakeCtx(cwd, {
    selects: ["Language static code checkers", "Save and close", "show-local-config"],
  });

  await command!.handler("", localCtx);

  const persistedLocalText = fs.readFileSync(getProjectConfigPath(cwd), "utf8");
  assert.equal(localCtx.__state.editorText, persistedLocalText);
  assert.match(localCtx.__state.editorText, /"static-check"/);
  assert.equal(localCtx.__state.editorText.includes("docs-dir"), false);
  assert.equal(
    localCtx.__state.selectCalls.filter((call: { title: string; items: string[]; selectedChoiceId?: string }) => call.title === "pi-usereq").length,
    2,
  );

  const globalCtx = createFakeCtx(cwd, {
    selects: ["Auto git commit", "show-global-config"],
  });

  await command!.handler("", globalCtx);

  const persistedGlobalText = fs.readFileSync(getGlobalConfigPath(), "utf8");
  assert.equal(globalCtx.__state.editorText, persistedGlobalText);
  assert.match(globalCtx.__state.editorText, /"AUTO_GIT_COMMIT": "disable"/);
  assert.equal(globalCtx.__state.editorText.includes("docs-dir"), false);
  assert.equal(fs.existsSync(path.join(cwd, ".pi-usereq.json")), false);
});

test("descendant configuration menus end with Reset defaults only", async () => {
  const cwd = createTempDir("pi-usereq-menu-terminal-rows-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: [
      "notifications",
      "Enable sound (boot value)",
      "Save and close",
      "Pushover priority",
      "Save and close",
      "Save and close",
      "Enable tools",
      "Enable tools",
      "Save and close",
      "Save and close",
      "Debug",
      "Save and close",
      "Language static code checkers",
      "Add static code checker",
      "Save and close",
      "Remove static code checker",
      "Save and close",
      "Save and close",
      "Save and close",
    ],
  });

  await command!.handler("", ctx);

  const getMenuIndex = (title: string, marker?: string): number => {
    const index = ctx.__state.selectCalls.findIndex(
      (entry: { title: string; items: string[]; selectedChoiceId?: string }) => entry.title === title && (marker === undefined || entry.items.includes(marker)),
    );
    assert.notEqual(index, -1, `missing menu ${title}`);
    return index;
  };
  const getTerminalRows = (title: string, marker?: string): string[] => {
    const index = getMenuIndex(title, marker);
    return ctx.__state.selectCalls[index]!.items.slice(-1);
  };
  const getRenderedMenu = (title: string, marker?: string): string => {
    const index = getMenuIndex(title, marker);
    return (ctx.__state.customRenderLines[index] ?? []).join("\n");
  };

  assert.deepEqual(getTerminalRows("Enable sound (boot value)", "high"), ["Reset defaults"]);
  assert.deepEqual(getTerminalRows("Pushover priority", "High"), ["Reset defaults"]);
  assert.deepEqual(getTerminalRows("Enable tools", "req-static-check"), ["Reset defaults"]);
  assert.deepEqual(getTerminalRows("Debug", "Log on status"), ["Reset defaults"]);
  assert.deepEqual(getTerminalRows("static-check language", "Python"), ["Reset defaults"]);
  assert.deepEqual(getTerminalRows("Remove static code checker"), ["Reset defaults"]);
  assert.doesNotMatch(getRenderedMenu("Enable sound (boot value)", "high"), /Reset defaults.*none/);
  assert.doesNotMatch(getRenderedMenu("Pushover priority", "High"), /Reset defaults.*Normal/);
  assert.doesNotMatch(getRenderedMenu("Enable tools", "req-static-check"), /Reset defaults.*defaults/);
  assert.doesNotMatch(getRenderedMenu("Debug", "Log on status"), /Reset defaults.*\ball\b/);
});

test("debug menu dims locked rows and persists debug settings with focus-preserving re-renders", async () => {
  const cwd = createTempDir("pi-usereq-menu-debug-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: [
      "Debug",
      "Debug",
      "Enable debug commands for tools",
      "Enable debug commands for tools",
      "Log on status",
      "Select none",
      "Save and close",
      "Status changes",
      "Status changes",
      "Workflow events",
      "Workflow events",
      "req-files-tokens",
      "req-analyze",
      "Save and close",
      "Save and close",
    ],
  });

  await command!.handler("", ctx);

  const renderedInitialDebugMenu = (ctx.__state.customRenderLines[1] ?? []).join("\n");
  const persistedConfig = readGlobalConfigJson();
  const debugCalls = ctx.__state.selectCalls.filter((call: { title: string; items: string[]; selectedChoiceId?: string }) => call.title === "Debug");
  assert.match(renderedInitialDebugMenu, /<dim>Generated log files/);
  assert.match(renderedInitialDebugMenu, /<dim>Enable debug commands for tools/);
  assert.ok(
    renderedInitialDebugMenu.indexOf("<dim>Generated log files")
      < renderedInitialDebugMenu.indexOf("<dim>Enable debug commands for tools"),
  );
  assert.match(renderedInitialDebugMenu, /<dim>Log on status/);
  assert.match(renderedInitialDebugMenu, /<dim>Status changes/);
  assert.match(renderedInitialDebugMenu, /<dim>Workflow events/);
  assert.match(renderedInitialDebugMenu, /<dim>req-compress/);
  assert.equal(persistedConfig.DEBUG_ENABLED, "enable");
  assert.equal(persistedConfig.DEBUG_TOOL_COMMANDS_ENABLED, DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED);
  assert.equal(persistedConfig.DEBUG_STATUS_CHANGES, DEFAULT_DEBUG_STATUS_CHANGES);
  assert.equal(persistedConfig.DEBUG_WORKFLOW_EVENTS, DEFAULT_DEBUG_WORKFLOW_EVENTS);
  assert.deepEqual(persistedConfig.DEBUG_LOG_ON_STATUS, []);
  const effectiveAfterDebug = loadConfig(cwd);
  assert.equal(effectiveAfterDebug.DEBUG_TOOL_COMMANDS_ENABLED, "enable");
  assert.equal(effectiveAfterDebug.DEBUG_STATUS_CHANGES, "enable");
  assert.equal(effectiveAfterDebug.DEBUG_WORKFLOW_EVENTS, "enable");
  assert.ok(pi.commands.get("debug-compress"));
  assert.ok(pi.commands.get("debug-references"));
  assert.ok(pi.commands.get("debug-static-check"));
  assert.ok(pi.commands.get("debug-summarize"));
  assert.ok(pi.commands.get("debug-tokens"));
  assert.deepEqual(persistedConfig.DEBUG_ENABLED_TOOLS, ["req-files-tokens"]);
  assert.deepEqual(persistedConfig.DEBUG_ENABLED_PROMPTS, ["req-analyze"]);
  assert.equal(debugCalls[1]?.selectedChoiceId, "debug-enabled");
  assert.equal(debugCalls[2]?.selectedChoiceId, "debug-tool-commands-enabled");
  assert.equal(debugCalls[3]?.selectedChoiceId, "debug-tool-commands-enabled");
  assert.equal(debugCalls[4]?.selectedChoiceId, "debug-log-on-status");
  assert.equal(debugCalls[5]?.selectedChoiceId, "debug-status-changes");
  assert.equal(debugCalls[6]?.selectedChoiceId, "debug-status-changes");
  assert.equal(debugCalls[7]?.selectedChoiceId, "debug-workflow-events");
  assert.equal(debugCalls[8]?.selectedChoiceId, "debug-workflow-events");
  assert.equal(debugCalls[9]?.selectedChoiceId, "debug-tool:req-files-tokens");
  assert.equal(debugCalls[10]?.selectedChoiceId, "debug-prompt:req-analyze");

  const resetCtx = createFakeCtx(cwd, {
    selects: ["Debug", "Reset defaults", "Approve reset", "Save and close"],
  });
  await command!.handler("", resetCtx);
  const resetConfig = readGlobalConfigJson();
  assert.equal(resetConfig.DEBUG_ENABLED, "disable");
  assert.equal(Object.hasOwn(resetConfig, "DEBUG_LOG_FILE"), false);
  assert.equal(resetConfig.DEBUG_TOOL_COMMANDS_ENABLED, DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED);
  assert.equal(resetConfig.DEBUG_STATUS_CHANGES, DEFAULT_DEBUG_STATUS_CHANGES);
  assert.equal(resetConfig.DEBUG_WORKFLOW_EVENTS, DEFAULT_DEBUG_WORKFLOW_EVENTS);
  assert.deepEqual(resetConfig.DEBUG_LOG_ON_STATUS, [...DEFAULT_DEBUG_LOG_ON_STATUS]);
  assert.deepEqual(resetConfig.DEBUG_ENABLED_TOOLS, []);
  assert.deepEqual(resetConfig.DEBUG_ENABLED_PROMPTS, []);
  const effectiveAfterReset = loadConfig(cwd);
  assert.equal(effectiveAfterReset.DEBUG_ENABLED, "disable");
  assert.equal(effectiveAfterReset.DEBUG_TOOL_COMMANDS_ENABLED, DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED);
  assert.equal(effectiveAfterReset.DEBUG_STATUS_CHANGES, DEFAULT_DEBUG_STATUS_CHANGES);
  assert.equal(effectiveAfterReset.DEBUG_WORKFLOW_EVENTS, DEFAULT_DEBUG_WORKFLOW_EVENTS);
  assert.deepEqual(effectiveAfterReset.DEBUG_LOG_ON_STATUS, [...DEFAULT_DEBUG_LOG_ON_STATUS]);
  assert.deepEqual(effectiveAfterReset.DEBUG_ENABLED_TOOLS, []);
  assert.deepEqual(effectiveAfterReset.DEBUG_ENABLED_PROMPTS, []);
});

test("debug menu rows derive from canonical tool and prompt inventories", async () => {
  const cwd = createTempDir("pi-usereq-menu-debug-inventory-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: ["Debug", "Save and close"]
  });

  await command!.handler("", ctx);

  assert.deepEqual(ctx.__state.selectCalls[1]?.items ?? [], [
    "Debug",
    "Enable debug prompts",
    "Log path for prompts",
    "Generated log files",
    "Enable debug commands for tools",
    "Log on status",
    "Status changes",
    "Workflow events",
    ...[
      ...PI_USEREQ_CUSTOM_TOOL_NAMES,
      ...PI_USEREQ_EMBEDDED_TOOL_NAMES,
    ].sort(comparePiUsereqStartupToolNames),
    ...DEBUG_PROMPT_NAMES,
    "Reset defaults",
  ]);
  assert.deepEqual(
    DEBUG_PROMPT_NAMES,
    PROMPT_COMMAND_NAMES.map((promptName) => `req-${promptName}`),
  );
  const debugMenuCall = ctx.__state.selectCalls.find((call: { title: string }) => call.title === "Debug");
  const generatedLogFilesRow = (debugMenuCall?.choices ?? []).find(
    (choice: { id?: string }) => choice.id === "debug-log-files",
  ) as { disabled?: boolean; labelTone?: string; valueTone?: string; description?: string } | undefined;
  assert.ok(generatedLogFilesRow, "the Generated log files row exists");
  assert.equal(generatedLogFilesRow.disabled, true);
  assert.equal(generatedLogFilesRow.labelTone, "dim");
  assert.equal(generatedLogFilesRow.valueTone, "dim");
  assert.match(generatedLogFilesRow.description ?? "", /\*-request\.md/);
  assert.match(generatedLogFilesRow.description ?? "", /\*-prompt\.md/);
  assert.match(generatedLogFilesRow.description ?? "", /\*-debug\.json/);
  assert.match(generatedLogFilesRow.description ?? "", /\*-error-<status>\.json/);
  assert.match(generatedLogFilesRow.description ?? "", /\*-error-<status>-response\.txt/);
  assert.match(generatedLogFilesRow.description ?? "", /\*-error-<status>-replay\.json/);
  assert.match(generatedLogFilesRow.description ?? "", /\*-error-<status>-session\.jsonl/);
});

test("tool debug logging honors global enablement and workflow-status filters", async () => {
  const idleBase = createTempDir("pi-usereq-tool-debug-idle-");
  fs.mkdirSync(path.dirname(path.join(idleBase, ".pi-usereq.json")), { recursive: true });
  saveFixtureConfigs(idleBase, {
    ...getDefaultConfig(idleBase),
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_LOG_PATH: "debug-logs",
    DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
    DEBUG_ENABLED_TOOLS: ["bash"],
  });
  const idlePi = createFakePi();
  piUsereqExtension(idlePi);
  const idleCtx = createFakeCtx(idleBase);
  await idlePi.emit("session_start", { reason: "startup" }, idleCtx);
  await idlePi.emit("tool_result", {
    toolName: "bash",
    input: { command: "echo idle" },
    content: [{ type: "text", text: "idle" }],
    details: { stdout: "idle" },
    isError: false,
  }, idleCtx);
  const idleLogDir = path.join(idleBase, "debug-logs");
  const idleLogFiles = fs.readdirSync(idleLogDir).filter((fileName) => fileName.endsWith("-bash-debug.json"));
  assert.equal(idleLogFiles.length, 1);
  assert.match(idleLogFiles[0]!, /^pi-usereq-tool-debug-idle-[^-]+-unknown-\d{14}-bash-debug\.json$/u);
  const idleLog = JSON.parse(fs.readFileSync(path.join(idleLogDir, idleLogFiles[0]!), "utf8"));
  assert.equal(idleLog.length, 1);
  assert.equal(idleLog[0].category, "tool");
  assert.equal(idleLog[0].name, "bash");
  assert.equal(idleLog[0].workflow_state, "idle");
  assert.deepEqual(idleLog[0].input, { command: "echo idle" });
  assert.deepEqual(idleLog[0].result, {
    content: [{ type: "text", text: "idle" }],
    details: { stdout: "idle" },
  });
  assert.equal(idleLog[0].is_error, false);

  const runningFixture = initFixtureRepo();
  writeProjectConfigOverrides(runningFixture.projectBase, {
    GIT_WORKTREE_ENABLED: "disable",
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_LOG_PATH: "debug-logs",
    DEBUG_LOG_ON_STATUS: ["running"],
    DEBUG_ENABLED_TOOLS: ["req-files-tokens"],
  });
  const runningPi = createFakePi();
  piUsereqExtension(runningPi);
  const runningCtx = createFakeCtx(runningFixture.projectBase);
  await runningPi.emit("session_start", { reason: "startup" }, runningCtx);
  await runningPi.emit("tool_result", {
    toolName: "req-files-tokens",
    input: { files: ["src/fixture_python.py"] },
    content: [{ type: "text", text: "idle" }],
    details: { summary: { counted_file_count: 1 } },
    isError: false,
  }, runningCtx);
  assert.equal(fs.existsSync(path.join(runningFixture.projectBase, "debug-logs")), false);
  const runningCommand = runningPi.commands.get("req-implement");
  assert.ok(runningCommand);
  await runningCommand!.handler("debug tools", runningCtx);
  await runningPi.emit("tool_result", {
    toolName: "req-files-tokens",
    input: { files: ["src/fixture_python.py"] },
    content: [{ type: "text", text: "running" }],
    details: { summary: { counted_file_count: 1 } },
    isError: false,
  }, runningCtx);
  const runningLogDir = path.join(runningFixture.projectBase, "debug-logs");
  const runningLogFiles = fs.readdirSync(runningLogDir).filter((fileName) => fileName.endsWith("-req-implement-debug.json"));
  assert.equal(runningLogFiles.length, 1);
  assert.match(runningLogFiles[0]!, /^pi-usereq-repo-[^-]+-[^-]+-\d{14}-req-implement-debug\.json$/u);
  const runningLog = JSON.parse(fs.readFileSync(path.join(runningLogDir, runningLogFiles[0]!), "utf8"));
  assert.equal(runningLog.length, 1);
  assert.equal(runningLog[0].workflow_state, "running");
  assert.equal(runningLog[0].name, "req-files-tokens");

  const disabledBase = createTempDir("pi-usereq-tool-debug-disabled-");
  fs.mkdirSync(path.dirname(path.join(disabledBase, ".pi-usereq.json")), { recursive: true });
  saveFixtureConfigs(disabledBase, {
    ...getDefaultConfig(disabledBase),
    DEBUG_PROMPTS_LOG_PATH: "debug-logs",
    DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
    DEBUG_ENABLED_TOOLS: ["bash"],
  });
  const disabledPi = createFakePi();
  piUsereqExtension(disabledPi);
  const disabledCtx = createFakeCtx(disabledBase);
  await disabledPi.emit("session_start", { reason: "startup" }, disabledCtx);
  await disabledPi.emit("tool_result", {
    toolName: "bash",
    input: { command: "echo disabled" },
    content: [{ type: "text", text: "disabled" }],
    details: { stdout: "disabled" },
    isError: false,
  }, disabledCtx);
  assert.equal(fs.existsSync(path.join(disabledBase, "debug-logs")), false);
});

/**
 * @brief Verifies the `Log on status` submenu of the Debug menu.
 * @details Covers the REQ-897 row inventory and canonical ordering, REQ-898 `Select all` and `Select none` immediate global persistence, per-state toggle persistence with canonical ordering and focus preservation, the REQ-899 `all`/`none`/`|`-joined summary on the Debug row, and the REQ-195 subtree reset confirmation restoring every workflow state. Level 1 composed test over the extension command handlers and the shared settings-menu bridge.
 * @satisfies TST-302
 */
test("debug menu log-on-status submenu toggles states and applies select-all and select-none", async () => {
  const runMenuFlow = async (dirPrefix: string, selects: string[], persistedConfig: Record<string, unknown> = {}) => {
    const cwd = createTempDir(dirPrefix);
    fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
    saveFixtureConfigs(cwd, { ...getDefaultConfig(cwd), DEBUG_ENABLED: "enable", ...persistedConfig } as ReturnType<typeof getDefaultConfig>);
    const pi = createFakePi();
    piUsereqExtension(pi);
    const command = pi.commands.get("pi-usereq");
    assert.ok(command);
    const ctx = createFakeCtx(cwd, { selects });
    await command!.handler("", ctx);
    return ctx;
  };
  const callsTitled = (ctx: ReturnType<typeof createFakeCtx>, title: string) =>
    ctx.__state.selectCalls.filter((call: { title: string }) => call.title === title);
  const renderOf = (ctx: ReturnType<typeof createFakeCtx>, call: unknown): string =>
    (ctx.__state.customRenderLines[ctx.__state.selectCalls.indexOf(call)] ?? []).join("\n");

  const toggleCtx = await runMenuFlow("pi-usereq-menu-log-on-status-toggle-", [
    "Debug", "Log on status", "running", "Save and close", "Save and close",
  ]);
  assert.deepEqual(readGlobalConfigJson().DEBUG_LOG_ON_STATUS, ["idle", "checking", "merging", "done", "warning", "error"]);
  const toggleSubmenuCalls = callsTitled(toggleCtx, "Log on status");
  assert.equal(toggleSubmenuCalls.length, 2);
  assert.deepEqual(toggleSubmenuCalls[0]?.items, ["Select all", "Select none", ...DEBUG_WORKFLOW_STATES, "Reset defaults"]);
  assert.equal(toggleSubmenuCalls[1]?.selectedChoiceId, "debug-log-on-status-state:running");
  assert.equal(
    toggleSubmenuCalls[0]?.choices?.find((choice: { id?: string; label?: string }) => choice.label === "running"),
    toggleSubmenuCalls[0]?.choices?.find((choice: { id?: string }) => choice.id === "debug-log-on-status-state:running"),
  );
  assert.deepEqual(
    toggleSubmenuCalls[1]?.choices?.filter((choice: { value?: string }) => choice.value === "off").map((choice: { label?: string }) => choice.label),
    ["running"],
  );
  assert.ok(toggleCtx.__state.notifications.some((notification: { message: string; level: string }) => notification.message === "Debug workflow-state logging disabled for running"));
  assert.equal(callsTitled(toggleCtx, "Debug").at(-1)?.selectedChoiceId, "debug-log-on-status");
  assert.match(
    renderOf(toggleCtx, callsTitled(toggleCtx, "Debug").at(-1)),
    /Log on status.*idle\|checking\|merging\|done\|warning\|error/,
  );

  const resetCtx = await runMenuFlow("pi-usereq-menu-log-on-status-reset-", [
    "Debug", "Log on status", "Select none", "Reset defaults", "Approve reset", "Save and close", "Save and close",
  ]);
  assert.deepEqual(readGlobalConfigJson().DEBUG_LOG_ON_STATUS, [...DEBUG_WORKFLOW_STATES]);
  assert.deepEqual(loadConfig(process.cwd()).DEBUG_LOG_ON_STATUS, [...DEBUG_WORKFLOW_STATES]);
  assert.equal(callsTitled(resetCtx, "Log on status").at(-1)?.selectedChoiceId, "reset-defaults");
  const confirmCalls = callsTitled(resetCtx, "Confirm Log on status reset");
  assert.equal(confirmCalls.length, 1);
  assert.ok(confirmCalls[0]?.items.includes("Log on status"));
  assert.match(renderOf(resetCtx, confirmCalls[0]), /none -> all/);
  assert.ok(resetCtx.__state.notifications.some((notification: { message: string; level: string }) => notification.message === "Debug workflow-state logging set to no workflow state"));
  assert.ok(resetCtx.__state.notifications.some((notification: { message: string; level: string }) => notification.message === "Restored default Log on status selection"));

  const allCtx = await runMenuFlow("pi-usereq-menu-log-on-status-all-", [
    "Debug", "Log on status", "Select all", "Save and close", "Save and close",
  ], { DEBUG_ENABLED: "enable", DEBUG_LOG_ON_STATUS: ["idle"] });
  assert.deepEqual(readGlobalConfigJson().DEBUG_LOG_ON_STATUS, [...DEBUG_WORKFLOW_STATES]);
  assert.deepEqual(loadConfig(process.cwd()).DEBUG_LOG_ON_STATUS, [...DEBUG_WORKFLOW_STATES]);
  const allDebugCalls = callsTitled(allCtx, "Debug");
  assert.match(renderOf(allCtx, allDebugCalls[0]), /Log on status.*\bidle\b/);
  assert.equal(callsTitled(allCtx, "Log on status").at(-1)?.selectedChoiceId, "debug-log-on-status-all");
  assert.match(renderOf(allCtx, allDebugCalls.at(-1)), /Log on status.*\ball\b/);
  assert.ok(allCtx.__state.notifications.some((notification: { message: string; level: string }) => notification.message === "Debug workflow-state logging set to all workflow states"));

  await runMenuFlow("pi-usereq-menu-log-on-status-cleanup-", ["Debug", "Reset defaults", "Approve reset", "Save and close", "Save and close"]);
  assert.equal(readGlobalConfigJson().DEBUG_ENABLED, "disable");
  assert.deepEqual(readGlobalConfigJson().DEBUG_LOG_ON_STATUS, [...DEBUG_WORKFLOW_STATES]);
  assert.equal(loadConfig(process.cwd()).DEBUG_ENABLED, "disable");
  assert.deepEqual(loadConfig(process.cwd()).DEBUG_LOG_ON_STATUS, [...DEBUG_WORKFLOW_STATES]);
});

/**
 * @brief Verifies status-filtered debug gating against the `DEBUG_LOG_ON_STATUS` state array.
 * @details Level 0: `normalizeDebugLogOnStatus`, `setDebugLogOnStatusState`, `formatDebugLogOnStatusSummary`, and `matchesDebugWorkflowState` normalize, set, summarize, and gate by array membership. Level 1: tool-result debug logging through the registered `tool_result` hook writes the per-run JSON entry only when the idle workflow state is a member of the persisted array.
 * @satisfies TST-303
 */
test("status-gated debug entries honor the log-on-status state array", async () => {
  assert.deepEqual(normalizeDebugLogOnStatus(undefined), [...DEBUG_WORKFLOW_STATES]);
  assert.deepEqual(normalizeDebugLogOnStatus("running"), [...DEBUG_WORKFLOW_STATES]);
  assert.deepEqual(normalizeDebugLogOnStatus(["error", "idle", "error", "bogus", 7]), ["idle", "error"]);
  assert.deepEqual(normalizeDebugLogOnStatus([]), []);
  assert.deepEqual(setDebugLogOnStatusState(["idle"], "running", true), ["idle", "running"]);
  assert.deepEqual(setDebugLogOnStatusState(["idle", "running"], "idle", false), ["running"]);
  assert.equal(formatDebugLogOnStatusSummary([...DEBUG_WORKFLOW_STATES]), "all");
  assert.equal(formatDebugLogOnStatusSummary([]), "none");
  assert.equal(formatDebugLogOnStatusSummary(["error", "idle"]), "idle|error");
  assert.equal(matchesDebugWorkflowState(["idle", "running"], "idle"), true);
  assert.equal(matchesDebugWorkflowState(["idle", "running"], "merging"), false);
  assert.equal(matchesDebugWorkflowState([], "idle"), false);
  assert.equal(matchesDebugWorkflowState([...DEBUG_WORKFLOW_STATES], "unknown"), false);

  const collectIdleToolEntries = async (dirPrefix: string, logOnStatus: DebugLogOnStatus): Promise<Array<{ workflow_state: string }>> => {
    const base = createTempDir(dirPrefix);
    fs.mkdirSync(path.dirname(path.join(base, ".pi-usereq.json")), { recursive: true });
    saveFixtureConfigs(base, {
      ...getDefaultConfig(base),
      DEBUG_ENABLED: "enable",
      DEBUG_PROMPTS_LOG_PATH: "debug-logs",
      DEBUG_LOG_ON_STATUS: logOnStatus,
      DEBUG_ENABLED_TOOLS: ["bash"],
    });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(base);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.emit("tool_result", {
      toolName: "bash",
      input: { command: "echo idle" },
      content: [{ type: "text", text: "idle" }],
      details: { stdout: "idle" },
      isError: false,
    }, ctx);
    const logDir = path.join(base, "debug-logs");
    if (!fs.existsSync(logDir)) {
      return [];
    }
    return fs.readdirSync(logDir)
      .filter((fileName) => fileName.endsWith("-bash-debug.json"))
      .flatMap((fileName) => JSON.parse(fs.readFileSync(path.join(logDir, fileName), "utf8")) as Array<{ workflow_state: string }>);
  };
  assert.deepEqual(await collectIdleToolEntries("pi-usereq-log-on-status-empty-", []), []);
  assert.deepEqual(await collectIdleToolEntries("pi-usereq-log-on-status-running-", ["running"]), []);
  const idleEntries = await collectIdleToolEntries("pi-usereq-log-on-status-idle-", ["idle", "warning"]);
  assert.equal(idleEntries.length, 1);
  assert.equal(idleEntries[0]?.workflow_state, "idle");
});

test("prompt debug logging captures failing and successful prompt orchestration entries", async () => {
  const failingFixture = initFixtureRepo();
  fs.rmSync(path.join(failingFixture.projectBase, DOCS_DIR, "WORKFLOW.md"), { force: true });
  assert.equal(spawnSync("git", ["add", "-A"], { cwd: failingFixture.projectBase, encoding: "utf8" }).status, 0);
  assert.equal(
    spawnSync("git", ["commit", "-m", "remove workflow"], { cwd: failingFixture.projectBase, encoding: "utf8" }).status,
    0,
  );
  writeProjectConfigOverrides(failingFixture.projectBase, {
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_LOG_PATH: "debug-logs",
    DEBUG_STATUS_CHANGES: "enable",
    DEBUG_WORKFLOW_EVENTS: "enable",
    DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
    DEBUG_ENABLED_PROMPTS: ["req-change"],
  });
  const failingPi = createFakePi();
  piUsereqExtension(failingPi);
  const failingCtx = createFakeCtx(failingFixture.projectBase);
  await failingPi.emit("session_start", { reason: "startup" }, failingCtx);
  const failingCommand = failingPi.commands.get("req-change");
  assert.ok(failingCommand);
  await assert.rejects(async () => {
    await failingCommand!.handler("debug prompt", failingCtx);
  }, /Git status unclear|WORKFLOW\.md/);
  const failingLogDir = path.join(failingFixture.projectBase, "debug-logs");
  const failingLogFiles = fs.readdirSync(failingLogDir).filter((fileName) => fileName.endsWith("-req-change-debug.json"));
  assert.equal(failingLogFiles.length, 1);
  const failingLog = JSON.parse(fs.readFileSync(path.join(failingLogDir, failingLogFiles[0]!), "utf8"));
  assert.ok(failingLog.some((entry: any) => entry.action === "workflow_state" && entry.result?.workflow_state === "error"));

  const successFixture = initFixtureRepo();
  writeProjectConfigOverrides(successFixture.projectBase, {
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_LOG_PATH: "debug-logs",
    DEBUG_STATUS_CHANGES: "enable",
    DEBUG_WORKFLOW_EVENTS: "enable",
    DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
    DEBUG_ENABLED_PROMPTS: ["req-implement"],
  });
  const successPi = createFakePi();
  piUsereqExtension(successPi);
  const successCtx = createFakeCtx(successFixture.projectBase);
  await successPi.emit("session_start", { reason: "startup" }, successCtx);
  const successCommand = successPi.commands.get("req-implement");
  assert.ok(successCommand);
  await successCommand!.handler("debug prompt", successCtx);
  const promptText = String(successPi.sentUserMessages.at(-1)?.content ?? "");
  const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
  assert.ok(worktreeMatch, promptText);
  const executionBasePath = worktreeMatch?.[2] ?? "";
  await successPi.emit("before_agent_start", {}, successCtx);
  await successPi.emit("agent_start", {}, successCtx);
  fs.writeFileSync(path.join(executionBasePath, "src", "debug.ts"), "export const debug = true;\n", "utf8");
  assert.equal(spawnSync("git", ["add", "src/debug.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
  const worktreeCommit = spawnSync("git", ["commit", "-m", "debug prompt"], {
    cwd: executionBasePath,
    encoding: "utf8",
  });
  assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);
  await successPi.emit("agent_end", {
    messages: [{ role: "assistant", stopReason: "end_turn", content: [{ type: "text", text: buildFinalOutputText("Debug prompt succeeded.") }] }],
  }, successCtx);
  await successPi.emit("agent_settled", {}, successCtx);
  const successLogDir = path.join(successFixture.projectBase, "debug-logs");
  const successLogFiles = fs.readdirSync(successLogDir).filter((fileName) => fileName.endsWith("-req-implement-debug.json"));
  assert.equal(successLogFiles.length, 1);
  const successWorktreeName = worktreeMatch?.[1] ?? "";
  assert.equal(successLogFiles[0], `${successWorktreeName.replace(/^PI-useReq-/u, "")}-req-implement-debug.json`);
  const successLog = JSON.parse(fs.readFileSync(path.join(successLogDir, successLogFiles[0]!), "utf8"));
  assert.ok(successLog.some((entry: any) => entry.action === "required_docs_check" && entry.result?.success === true));
  assert.ok(successLog.some((entry: any) => entry.action === "worktree_create" && entry.result?.success === true));
  assert.ok(successLog.some((entry: any) => entry.action === "workflow_activation" && entry.result?.success === true));
  assert.ok(successLog.some((entry: any) => entry.action === "workflow_closure" && entry.result?.should_finalize_matched_success === true));
  assert.ok(successLog.some((entry: any) => entry.action === "workflow_restore" && entry.result?.success === true));
  assert.ok(successLog.some((entry: any) => entry.action === "merge" && entry.result?.success === true));
  assert.ok(successLog.some((entry: any) => entry.action === "worktree_delete" && entry.result?.success === true));
  assert.ok(successLog.some((entry: any) => entry.action === "workflow_state" && entry.result?.workflow_state === "merging"));
  assert.ok(successLog.some((entry: any) => entry.action === "workflow_state" && entry.result?.workflow_state === "done"));
});

/**
 * @brief Verifies Debug submenu persistence and reset behavior for prompt content logging settings.
 * @details Covers the documented default `DEBUG_PROMPTS_ENABLED=disable` plus `DEBUG_PROMPTS_LOG_PATH=/tmp/PI-useReq` values, the `Debug` submenu ordering of `Enable debug prompts` then `Log path for prompts` before `Enable debug commands for tools`, immediate-save with trailing-slash stripping, and the approved subtree reset back to documented defaults.
 * @satisfies TST-143, TST-145
 */
test("debug menu persists prompt content logging settings and resets them to defaults", async () => {
  const cwd = createTempDir("pi-usereq-menu-debug-prompts-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const defaultConfig = getDefaultConfig(cwd);
  assert.equal(defaultConfig.DEBUG_PROMPTS_ENABLED, "enable");
  assert.equal(defaultConfig.DEBUG_PROMPTS_LOG_PATH, "/tmp/PI-useReq");
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: ["Debug", "Debug", "Enable debug prompts", "Enable debug prompts", "Log path for prompts", "Save and close"],
    inputs: ["logs/saved-prompts/"],
  });

  await command!.handler("", ctx);

  const persistedConfig = readGlobalConfigJson();
  assert.equal(persistedConfig.DEBUG_PROMPTS_ENABLED, DEFAULT_DEBUG_PROMPTS_ENABLED);
  assert.equal(persistedConfig.DEBUG_PROMPTS_LOG_PATH, "logs/saved-prompts");
  assert.equal(loadConfig(cwd).DEBUG_PROMPTS_ENABLED, "enable");
  const debugCalls = ctx.__state.selectCalls.filter((call: any) => call.title === "Debug");
  assert.deepEqual(debugCalls[0]?.items?.slice(0, 5), [
    "Debug",
    "Enable debug prompts",
    "Log path for prompts",
    "Generated log files",
    "Enable debug commands for tools",
  ]);

  const resetCtx = createFakeCtx(cwd, {
    selects: ["Debug", "Reset defaults", "Approve reset", "Save and close"],
  });
  await command!.handler("", resetCtx);
  const resetConfig = readGlobalConfigJson();
  assert.equal(resetConfig.DEBUG_PROMPTS_ENABLED, DEFAULT_DEBUG_PROMPTS_ENABLED);
  assert.equal(resetConfig.DEBUG_PROMPTS_LOG_PATH, DEFAULT_DEBUG_PROMPTS_LOG_PATH);
  assert.equal(loadConfig(cwd).DEBUG_PROMPTS_ENABLED, DEFAULT_DEBUG_PROMPTS_ENABLED);
  assert.equal(loadConfig(cwd).DEBUG_PROMPTS_LOG_PATH, DEFAULT_DEBUG_PROMPTS_LOG_PATH);
});

/**
 * @brief Verifies gated prompt content debug file writes for dispatched prompts.
 * @details Covers the end-to-end write of the exact delivered prompt into one `<run-prefix>-req-implement-prompt.md` file under the configured prompt log path when global debug plus prompt debug logging are enabled, the prefix equality with the created worktree name minus the configured worktree prefix, the absence of any prompt log directory when global debug is disabled, the workflow-state gating contract, and the trailing-slash-stripping path normalizer.
 * @satisfies TST-144, TST-252
 */
test("prompt content debug logging saves dispatched prompts gated by debug enablement", async () => {
  const activeFixture = initFixtureRepo();
  writeProjectConfigOverrides(activeFixture.projectBase, {
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_ENABLED: "enable",
    DEBUG_STATUS_CHANGES: "disable",
    DEBUG_WORKFLOW_EVENTS: "disable",
    DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts/",
    DEBUG_LOG_ON_STATUS: [],
    DEBUG_ENABLED_PROMPTS: ["req-implement"],
  });
  const activePi = createFakePi();
  piUsereqExtension(activePi);
  const activeCtx = createFakeCtx(activeFixture.projectBase);
  await activePi.emit("session_start", { reason: "startup" }, activeCtx);
  const activeCommand = activePi.commands.get("req-implement");
  assert.ok(activeCommand);
  await activeCommand!.handler("debug prompts", activeCtx);
  const promptLogDir = path.join(activeFixture.projectBase, "logs", "saved-prompts");
  const savedFiles = fs.readdirSync(promptLogDir).sort();
  assert.equal(savedFiles.length, 2);
  const savedRequestFile = savedFiles.find((fileName) => fileName.endsWith("-request.md"));
  const savedPromptFile = savedFiles.find((fileName) => fileName.endsWith("-prompt.md"));
  assert.ok(savedRequestFile);
  assert.ok(savedPromptFile);
  const promptText = String(activePi.sentUserMessages.at(-1)?.content ?? "");
  const runWorktreeName = promptText.match(/created worktree-dir `([^`]+)`/)?.[1] ?? "";
  const runLogPrefix = runWorktreeName.replace(/^PI-useReq-/u, "");
  assert.ok(runLogPrefix.length > 0, promptText);
  assert.equal(savedRequestFile, `${runLogPrefix}-req-implement-request.md`);
  assert.equal(savedPromptFile, `${runLogPrefix}-req-implement-prompt.md`);
  assert.match(savedRequestFile!, /-\d{14}-req-implement-request\.md$/u);
  assert.match(savedPromptFile!, /-\d{14}-req-implement-prompt\.md$/u);
  assert.equal(
    formatPromptDebugFileName("GAlias-work-20261119083733", "req-analyze"),
    "GAlias-work-20261119083733-req-analyze",
  );
  const savedPromptText = fs.readFileSync(path.join(promptLogDir, savedPromptFile!), "utf8");
  const deliveredPromptText = String(activePi.sentUserMessages.at(-1)?.content ?? "");
  assert.ok(deliveredPromptText.length > 0);
  assert.equal(savedPromptText, deliveredPromptText);

  const gatingConfig = loadConfig(activeFixture.projectBase);
  gatingConfig.DEBUG_PROMPTS_ENABLED = "enable";
  gatingConfig.DEBUG_ENABLED = "enable";
  assert.equal(shouldLogDebugPromptContent(gatingConfig, "running", "implement"), true);
  assert.equal(shouldLogDebugPromptContent(gatingConfig, "checking", "implement"), true);
  gatingConfig.DEBUG_ENABLED = "disable";
  assert.equal(shouldLogDebugPromptContent(gatingConfig, "running", "implement"), false);
  assert.equal(normalizeDebugPromptsLogPath("custom/dir/"), "custom/dir");
  assert.equal(normalizeDebugPromptsLogPath(""), DEFAULT_DEBUG_PROMPTS_LOG_PATH);

  const disabledFixture = initFixtureRepo();
  writeProjectConfigOverrides(disabledFixture.projectBase, {
    DEBUG_PROMPTS_ENABLED: "enable",
    DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts/",
    DEBUG_LOG_ON_STATUS: [],
    DEBUG_ENABLED_PROMPTS: ["req-implement"],
  });
  const disabledPi = createFakePi();
  piUsereqExtension(disabledPi);
  const disabledCtx = createFakeCtx(disabledFixture.projectBase);
  await disabledPi.emit("session_start", { reason: "startup" }, disabledCtx);
  const disabledCommand = disabledPi.commands.get("req-implement");
  assert.ok(disabledCommand);
  await disabledCommand!.handler("debug prompts", disabledCtx);
  assert.equal(fs.existsSync(path.join(disabledFixture.projectBase, "logs", "saved-prompts")), false);
});

/**
 * @brief Verifies the REQ-798 debug prefix derivation for a run dispatched on a retained generated worktree.
 * @details Creates one repository plus one retained generated worktree named per REQ-206 with the matching generated branch, dispatches `establishPromptRunIdentity(...)` from the retained worktree path exactly as the reused-worktree bootstrap does, asserts the published debug run identity equals the retained worktree name minus the configured `PI-useReq-` prefix with no nested prefix repetition, and consumes the cached identity through the reused-worktree prepare path so the process-scoped pending slot never leaks into later tests. Reproduces the nested `<worktree-name>-<worktree-name>-<id>` debug filenames observed under `DEBUG_PROMPTS_LOG_PATH` when a command reused a retained worktree. Runtime is dominated by temporary git worktree setup. Side effects are limited to temporary repository mutation and process-scoped run-identity state.
 * @return {Promise<void>} Promise resolved after prefix and prepare assertions complete.
 * @throws {AssertionError} Throws when the published prefix nests the worktree prefix, diverges from the retained worktree name minus its prefix, loses the prompt-name attribution, or the reused prepare path drops the identity.
 * @satisfies REQ-798, REQ-825, REQ-826, TST-252
 */
test("establishPromptRunIdentity derives the reused-worktree debug prefix from the retained worktree name", async () => {
  const { projectBase, config } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const worktreeName = `PI-useReq-${path.basename(projectBase)}-work-20261124173401`;
  const worktreePath = path.join(path.dirname(projectBase), worktreeName);
  try {
    const worktreeAdd = spawnSync(
      "git",
      ["worktree", "add", "-b", worktreeName, worktreePath],
      { cwd: projectBase, encoding: "utf8" },
    );
    assert.equal(worktreeAdd.status, 0, worktreeAdd.stderr);
    clearActivePromptDebugRunIdentity();

    establishPromptRunIdentity(worktreePath, config, "change");
    const identity = getActivePromptDebugRunIdentity();
    assert.ok(identity);
    assert.equal(identity.commandName, "req-change");
    // REQ-798 + TST-252: the prefix equals the active (reused) worktree name minus the configured prefix.
    assert.equal(identity.logPrefix, worktreeName.replace(/^PI-useReq-/u, ""));
    assert.doesNotMatch(identity.logPrefix, /PI-useReq-.*PI-useReq-/u);

    // The reused-worktree prepare path consumes the cached identity and keeps the published prefix.
    const plan = preparePromptCommandExecution("change", "", worktreePath, config, undefined, undefined, undefined);
    assert.equal(plan.reusedWorktree, true);
    assert.equal(plan.worktreeDir, worktreeName);
    assert.equal(getActivePromptDebugRunIdentity()?.logPrefix, worktreeName.replace(/^PI-useReq-/u, ""));
  } finally {
    process.chdir(previousCwd);
    spawnSync("git", ["worktree", "remove", "--force", worktreePath], { cwd: projectBase, encoding: "utf8" });
    spawnSync("git", ["branch", "-D", worktreeName], { cwd: projectBase, encoding: "utf8" });
    fs.rmSync(projectBase, { recursive: true, force: true });
    clearActivePromptDebugRunIdentity();
  }
});

/**
 * @brief Verifies provider error payload debug capture for failing prompt runs.
 * @details Covers the end-to-end capture of the exact `before_provider_request` provider payload during an active `req-implement` run, the dump of that exact payload into one `<timestamp>-req-implement-error-400` file beside the initial dispatched prompt file when `after_provider_response` reports status 400, the deterministic `-error-<status>` filename shape, and the identically timestamped `-error-<status>-replay.json` sidecar written by the same flush per REQ-430 while no `-response` file exists because the response event carries no error text.
 * @satisfies TST-146, REQ-430
 */
test("provider error payload debug logging saves failing request payload beside initial prompt", async () => {
  const fixture = initFixtureRepo();
  writeProjectConfigOverrides(fixture.projectBase, {
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_ENABLED: "enable",
    DEBUG_STATUS_CHANGES: "disable",
    DEBUG_WORKFLOW_EVENTS: "disable",
    DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts/",
    DEBUG_LOG_ON_STATUS: [],
    DEBUG_ENABLED_PROMPTS: ["req-implement"],
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(fixture.projectBase);
  await pi.emit("session_start", { reason: "startup" }, ctx);
  const command = pi.commands.get("req-implement");
  assert.ok(command);
  await command.handler("error payload", ctx);
  await pi.emit("before_agent_start", {}, ctx);
  await pi.emit("agent_start", {}, ctx);
  const providerPayload = {
    messages: [{ role: "user", content: "error payload request" }],
    system: [{ type: "text", text: "system prompt" }],
    tools: [{ name: "read" }],
    maxTokens: 4096,
  };
  await pi.emit("before_provider_request", { payload: providerPayload }, ctx);
  await pi.emit("after_provider_response", { status: 400, headers: {} }, ctx);
  await pi.emit("agent_end", {
    messages: [{ role: "assistant", stopReason: "error" }],
  }, ctx);
  const promptLogDir = path.join(fixture.projectBase, "logs", "saved-prompts");
  const savedFiles = fs.readdirSync(promptLogDir).sort();
  assert.equal(savedFiles.length, 5);
  const initialPromptFile = savedFiles.find((fileName) => fileName.endsWith("-prompt.md"));
  const errorPayloadFile = savedFiles.find((fileName) => fileName.endsWith("-error-400.json"));
  const errorPayloadBase = errorPayloadFile!.replace(/\.json$/u, "");
  const replaySidecarFile = savedFiles.find((fileName) => fileName.endsWith("-error-400-replay.json"));
  assert.ok(initialPromptFile);
  assert.ok(errorPayloadFile);
  assert.ok(replaySidecarFile);
  assert.ok(
    savedFiles.includes(`${errorPayloadBase}-session.jsonl`),
    "the flush writes the byte-for-byte execution-session snapshot beside the payload",
  );
  assert.match(initialPromptFile, /-\d{14}-req-implement-prompt\.md$/u);
  assert.match(errorPayloadFile, /-\d{14}-req-implement-error-400\.json$/u);
  assert.match(replaySidecarFile, /-\d{14}-req-implement-error-400-replay\.json$/u);
  assert.equal(
    savedFiles.some((fileName) => fileName.endsWith("-response.txt")),
    false,
    "no -response.txt file exists when the response event carries no error text",
  );
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(promptLogDir, errorPayloadFile), "utf8")) as unknown,
    providerPayload,
  );
  assert.equal(
    formatPromptDebugErrorFileName("GAlias-work-20261119083733", "req-implement", 400),
    "GAlias-work-20261119083733-req-implement-error-400",
  );
});

/**
 * @brief Verifies the provider error response text and replay sidecar written beside a directly flushed error payload.
 * @details Covers the `message_end` flush order where the finalized assistant error message supplies both the failing HTTP status and the provider error text: the flush writes the raw-JSON payload file, the identically timestamped `-response` file persisting the exact error message with one trailing newline, the identically timestamped `-session.jsonl` byte-for-byte execution-session snapshot, and the identically timestamped `-replay.json` sidecar carrying the live model facts (provider, baseUrl, api, model id, thinking level, contextWindow, maxTokens), the retained execution-session file, the dispatched prompt debug file, the flushed request payload file, and ready-to-use provider, pi one-shot, and `pi --fork` replay command lines targeting the log-local session snapshot.
 * @return {Promise<void>} Promise resolved after the prompt run, provider error flush, and sidecar assertions complete.
 * @throws {AssertionError} Throws when the response file, replay sidecar contents, payload raw JSON, or deterministic filename shapes diverge from the documented contracts.
 * @satisfies TST-150, TST-151, TST-152, REQ-429, REQ-430, REQ-431, REQ-432, REQ-433
 */
test("provider error debug logging writes response text and replay sidecar beside flushed payload", async () => {
  const fixture = initFixtureRepo();
  writeProjectConfigOverrides(fixture.projectBase, {
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_ENABLED: "enable",
    DEBUG_STATUS_CHANGES: "disable",
    DEBUG_WORKFLOW_EVENTS: "disable",
    DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts/",
    DEBUG_LOG_ON_STATUS: [],
    DEBUG_ENABLED_PROMPTS: ["req-implement"],
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(fixture.projectBase);
  (ctx as any).model = {
    provider: "openrouter",
    id: "openai/gpt-astra-latest",
    api: "openai-completions",
    baseUrl: "https://openrouter.ai/api/v1",
    contextWindow: 1048576,
    maxTokens: 943718,
  };
  (ctx as any).thinkingLevel = "high";
  await pi.emit("session_start", { reason: "startup" }, ctx);
  const command = pi.commands.get("req-implement");
  assert.ok(command);
  await command.handler("error payload", ctx);
  await pi.emit("before_agent_start", {}, ctx);
  await pi.emit("agent_start", {}, ctx);
  const providerPayload = {
    model: "openai/gpt-astra-latest",
    messages: [{ role: "user", content: "error payload request" }],
    maxTokens: 4096,
  };
  const providerErrorText = '400: {"message":"This endpoint\'s maximum context length is 1048576 tokens","code":400}';
  await pi.emit("before_provider_request", { payload: providerPayload }, ctx);
  await pi.emit("message_end", {
    message: { role: "assistant", stopReason: "error", errorMessage: providerErrorText },
  }, ctx);
  await pi.emit("agent_end", {
    messages: [{ role: "assistant", stopReason: "error" }],
  }, ctx);
  const promptLogDir = path.join(fixture.projectBase, "logs", "saved-prompts");
  const savedFiles = fs.readdirSync(promptLogDir).sort();
  assert.equal(savedFiles.length, 6);
  const promptFile = savedFiles.find((fileName) => fileName.endsWith("-prompt.md"));
  const errorPayloadFile = savedFiles.find((fileName) => /-\d{14}-req-implement-error-400\.json$/u.test(fileName));
  const responseFile = savedFiles.find((fileName) => fileName.endsWith("-error-400-response.txt"));
  const sessionSnapshotFile = savedFiles.find((fileName) => fileName.endsWith("-error-400-session.jsonl"));
  const replaySidecarFile = savedFiles.find((fileName) => fileName.endsWith("-error-400-replay.json"));
  assert.ok(promptFile);
  assert.ok(errorPayloadFile);
  assert.ok(responseFile);
  assert.ok(sessionSnapshotFile);
  assert.ok(replaySidecarFile);
  assert.equal(
    fs.readFileSync(path.join(promptLogDir, responseFile), "utf8"),
    `${providerErrorText}\n`,
  );
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(promptLogDir, errorPayloadFile), "utf8")) as unknown,
    providerPayload,
  );
  assert.equal(
    formatPromptDebugErrorResponseFileName("GAlias-work-20261119083733", "req-implement", 400),
    "GAlias-work-20261119083733-req-implement-error-400-response.txt",
  );
  assert.equal(
    formatPromptDebugErrorReplayFileName("GAlias-work-20261119083733", "req-implement", 400),
    "GAlias-work-20261119083733-req-implement-error-400-replay.json",
  );
  const replaySidecar = JSON.parse(
    fs.readFileSync(path.join(promptLogDir, replaySidecarFile), "utf8"),
  ) as Record<string, unknown>;
  assert.equal(replaySidecar.provider, "openrouter");
  assert.equal(replaySidecar.baseUrl, "https://openrouter.ai/api/v1");
  assert.equal(replaySidecar.api, "openai-completions");
  assert.equal(replaySidecar.modelId, "openai/gpt-astra-latest");
  assert.equal(replaySidecar.thinkingLevel, "high");
  assert.equal(replaySidecar.contextWindow, 1048576);
  assert.equal(replaySidecar.maxTokens, 943718);
  assert.equal(typeof replaySidecar.sessionFile, "string");
  assert.ok((replaySidecar.sessionFile as string).endsWith(".jsonl"));
  assert.equal(replaySidecar.promptFile, path.join(promptLogDir, promptFile));
  assert.equal(replaySidecar.requestFile, path.join(promptLogDir, errorPayloadFile));
  const replayCommands = replaySidecar.replayCommands as Record<string, string>;
  assert.ok(replayCommands.provider.includes("https://openrouter.ai/api/v1/chat/completions"));
  assert.ok(replayCommands.provider.includes(`--data @'${path.join(promptLogDir, errorPayloadFile)}'`));
  assert.ok(replayCommands.piOneShot.includes("--model 'openai/gpt-astra-latest'"));
  assert.ok(replayCommands.piOneShot.includes("--thinking high"));
  assert.ok(replayCommands.piOneShot.includes(`$(cat '${path.join(promptLogDir, promptFile)}')`));
  assert.equal(
    replayCommands.piFork,
    `pi --fork '${path.join(promptLogDir, sessionSnapshotFile)}' --model 'openai/gpt-astra-latest' --thinking high`,
  );
});

/**
 * @brief Verifies the log-local execution-session snapshot and sidecar fork replay beside a flushed error payload.
 * @details Covers the error-stage session-snapshot copy for a 400 response: the flush duplicates the retained execution-session file byte-for-byte into one identically timestamped `-error-400-session.jsonl` file inside the captured prompt log directory, the snapshot content equals the retained execution session at flush time, and the `-replay.json` sidecar `replayCommands.piFork` references the log-local snapshot path so the printed `pi --fork` command uses only files under `DEBUG_PROMPTS_LOG_PATH`, while a response status below 400 flushes no error-stage artifacts and no session snapshot at all.
 * @return {Promise<void>} Promise resolved after the staged below-400 probe, the 400 flush, and the snapshot plus sidecar assertions complete.
 * @throws {AssertionError} Throws when the snapshot file, the snapshot content equality, the sidecar fork target, or the deterministic filename shapes diverge from the documented contracts.
 * @satisfies TST-153, TST-154, REQ-432, REQ-433
 */
test("provider error debug logging snapshots the execution session for log-local fork replay", async () => {
  const fixture = initFixtureRepo();
  writeProjectConfigOverrides(fixture.projectBase, {
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_ENABLED: "enable",
    DEBUG_STATUS_CHANGES: "disable",
    DEBUG_WORKFLOW_EVENTS: "disable",
    DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts/",
    DEBUG_LOG_ON_STATUS: [],
    DEBUG_ENABLED_PROMPTS: ["req-implement"],
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(fixture.projectBase);
  (ctx as any).model = {
    provider: "openrouter",
    id: "openai/gpt-astra-latest",
    api: "openai-completions",
    baseUrl: "https://openrouter.ai/api/v1",
    contextWindow: 1048576,
    maxTokens: 943718,
  };
  (ctx as any).thinkingLevel = "high";
  await pi.emit("session_start", { reason: "startup" }, ctx);
  const command = pi.commands.get("req-implement");
  assert.ok(command);
  await command.handler("error payload", ctx);
  await pi.emit("before_agent_start", {}, ctx);
  await pi.emit("agent_start", {}, ctx);
  const providerPayload = {
    model: "openai/gpt-astra-latest",
    messages: [{ role: "user", content: "error payload request" }],
    maxTokens: 4096,
  };
  const promptLogDir = path.join(fixture.projectBase, "logs", "saved-prompts");
  await pi.emit("before_provider_request", { payload: providerPayload }, ctx);
  await pi.emit("after_provider_response", { status: 399, headers: {} }, ctx);
  assert.equal(
    fs.readdirSync(promptLogDir).filter((fileName) => fileName.includes("-error-")).length,
    0,
    "no error-stage artifacts and no session snapshot exist for statuses below 400",
  );
  await pi.emit("before_provider_request", { payload: providerPayload }, ctx);
  await pi.emit("after_provider_response", { status: 400, headers: {} }, ctx);
  await pi.emit("agent_end", {
    messages: [{ role: "assistant", stopReason: "error" }],
  }, ctx);
  const savedFiles = fs.readdirSync(promptLogDir).sort();
  assert.equal(savedFiles.length, 5);
  const errorPayloadFile = savedFiles.find((fileName) => /-\d{14}-req-implement-error-400\.json$/u.test(fileName));
  const errorPayloadBase = errorPayloadFile!.replace(/\.json$/u, "");
  const sessionSnapshotFile = savedFiles.find((fileName) => fileName.endsWith("-error-400-session.jsonl"));
  const replaySidecarFile = savedFiles.find((fileName) => fileName.endsWith("-error-400-replay.json"));
  assert.ok(errorPayloadFile);
  assert.ok(sessionSnapshotFile);
  assert.ok(replaySidecarFile);
  assert.equal(sessionSnapshotFile, `${errorPayloadBase}-session.jsonl`);
  assert.match(sessionSnapshotFile, /-\d{14}-req-implement-error-400-session\.jsonl$/u);
  const replaySidecar = JSON.parse(
    fs.readFileSync(path.join(promptLogDir, replaySidecarFile), "utf8"),
  ) as Record<string, unknown>;
  assert.deepEqual(
    fs.readFileSync(path.join(promptLogDir, sessionSnapshotFile)),
    fs.readFileSync(String(replaySidecar.sessionFile)),
    "the session snapshot duplicates the retained execution session byte-for-byte at flush time",
  );
  const replayCommands = replaySidecar.replayCommands as Record<string, string>;
  assert.equal(
    replayCommands.piFork,
    `pi --fork '${path.join(promptLogDir, sessionSnapshotFile)}' --model 'openai/gpt-astra-latest' --thinking high`,
  );
  assert.equal(
    formatPromptDebugErrorSessionFileName("GAlias-work-20261119083733", "req-implement", 400),
    "GAlias-work-20261119083733-req-implement-error-400-session.jsonl",
  );
});

/**
 * @brief Verifies the late provider error response append after an `after_provider_response` flush.
 * @details Covers the two-stage flush order where `after_provider_response` reports status 400 without error text (the event exposes status plus headers only), the flush writes the payload and replay sidecar without any `-response` file, and the later finalized `message_end` assistant error message appends the `-response` file beside the exact flushed payload base filename with one trailing newline while the payload file keeps its raw provider-request JSON content.
 * @return {Promise<void>} Promise resolved after the staged flush, the late response append, and the beside-payload assertions complete.
 * @throws {AssertionError} Throws when a `-response` file exists after the response-event flush, when the late append misses the flushed payload base filename, or when the response or payload contents diverge.
 * @satisfies TST-150, TST-152, REQ-429, REQ-431
 */
test("provider error debug logging appends response text after an after_provider_response flush", async () => {
  const fixture = initFixtureRepo();
  writeProjectConfigOverrides(fixture.projectBase, {
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_ENABLED: "enable",
    DEBUG_STATUS_CHANGES: "disable",
    DEBUG_WORKFLOW_EVENTS: "disable",
    DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts/",
    DEBUG_LOG_ON_STATUS: [],
    DEBUG_ENABLED_PROMPTS: ["req-implement"],
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(fixture.projectBase);
  await pi.emit("session_start", { reason: "startup" }, ctx);
  const command = pi.commands.get("req-implement");
  assert.ok(command);
  await command.handler("error payload", ctx);
  await pi.emit("before_agent_start", {}, ctx);
  await pi.emit("agent_start", {}, ctx);
  const providerPayload = {
    model: "openai/gpt-astra-latest",
    messages: [{ role: "user", content: "error payload request" }],
    maxTokens: 4096,
  };
  const providerErrorText = '400: {"message":"rate limited","code":429}';
  await pi.emit("before_provider_request", { payload: providerPayload }, ctx);
  await pi.emit("after_provider_response", { status: 400, headers: {} }, ctx);
  const promptLogDir = path.join(fixture.projectBase, "logs", "saved-prompts");
  let savedFiles = fs.readdirSync(promptLogDir).sort();
  assert.equal(savedFiles.length, 5);
  assert.equal(
    savedFiles.some((fileName) => fileName.endsWith("-response.txt")),
    false,
    "no -response.txt file exists before the finalized error message arrives",
  );
  await pi.emit("message_end", {
    message: { role: "assistant", stopReason: "error", errorMessage: providerErrorText },
  }, ctx);
  savedFiles = fs.readdirSync(promptLogDir).sort();
  assert.equal(savedFiles.length, 6);
  const errorPayloadFile = savedFiles.find((fileName) => /-\d{14}-req-implement-error-400\.json$/u.test(fileName));
  const errorPayloadBase = errorPayloadFile!.replace(/\.json$/u, "");
  assert.ok(errorPayloadFile);
  assert.ok(
    savedFiles.includes(`${errorPayloadBase}-response.txt`),
    "the late response append reuses the flushed payload base filename",
  );
  assert.equal(
    fs.readFileSync(path.join(promptLogDir, `${errorPayloadBase}-response.txt`), "utf8"),
    `${providerErrorText}\n`,
  );
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(promptLogDir, errorPayloadFile), "utf8")) as unknown,
    providerPayload,
  );
  await pi.emit("agent_end", {
    messages: [{ role: "assistant", stopReason: "error" }],
  }, ctx);
});

/**
 * @brief Verifies silence guarantees of provider error payload debug capture.
 * @details Covers the absence of any prompt log directory when global debug is disabled even though `after_provider_response` reports status 400, and the absence of any `-error-<status>` file when prompt debug logging is enabled but the reported response status stays below 400 while the initial dispatched prompt file remains.
 * @satisfies TST-147
 */
test("provider error payload debug logging stays silent when disabled or status below 400", async () => {
  const disabledFixture = initFixtureRepo();
  writeProjectConfigOverrides(disabledFixture.projectBase, {
    DEBUG_PROMPTS_ENABLED: "enable",
    DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts/",
    DEBUG_LOG_ON_STATUS: [],
    DEBUG_ENABLED_PROMPTS: ["req-implement"],
  });
  const disabledPi = createFakePi();
  piUsereqExtension(disabledPi);
  const disabledCtx = createFakeCtx(disabledFixture.projectBase);
  await disabledPi.emit("session_start", { reason: "startup" }, disabledCtx);
  const disabledCommand = disabledPi.commands.get("req-implement");
  assert.ok(disabledCommand);
  await disabledCommand.handler("error payload", disabledCtx);
  await disabledPi.emit("before_agent_start", {}, disabledCtx);
  await disabledPi.emit("agent_start", {}, disabledCtx);
  await disabledPi.emit("before_provider_request", { payload: { messages: [] } }, disabledCtx);
  await disabledPi.emit("after_provider_response", { status: 400, headers: {} }, disabledCtx);
  await disabledPi.emit("agent_end", {
    messages: [{ role: "assistant", stopReason: "error" }],
  }, disabledCtx);
  assert.equal(fs.existsSync(path.join(disabledFixture.projectBase, "logs", "saved-prompts")), false);

  const belowFixture = initFixtureRepo();
  writeProjectConfigOverrides(belowFixture.projectBase, {
    DEBUG_ENABLED: "enable",
    DEBUG_PROMPTS_ENABLED: "enable",
    DEBUG_STATUS_CHANGES: "disable",
    DEBUG_WORKFLOW_EVENTS: "disable",
    DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts/",
    DEBUG_LOG_ON_STATUS: [],
    DEBUG_ENABLED_PROMPTS: ["req-implement"],
  });
  const belowPi = createFakePi();
  piUsereqExtension(belowPi);
  const belowCtx = createFakeCtx(belowFixture.projectBase);
  await belowPi.emit("session_start", { reason: "startup" }, belowCtx);
  const belowCommand = belowPi.commands.get("req-implement");
  assert.ok(belowCommand);
  await belowCommand.handler("error payload", belowCtx);
  await belowPi.emit("before_agent_start", {}, belowCtx);
  await belowPi.emit("agent_start", {}, belowCtx);
  await belowPi.emit("before_provider_request", { payload: { messages: [] } }, belowCtx);
  await belowPi.emit("after_provider_response", { status: 200, headers: {} }, belowCtx);
  await belowPi.emit("agent_end", {
    messages: [{ role: "assistant", stopReason: "end_turn" }],
  }, belowCtx);
  const belowLogDir = path.join(belowFixture.projectBase, "logs", "saved-prompts");
  const belowFiles = fs.readdirSync(belowLogDir).sort();
  assert.equal(belowFiles.length, 2);
  assert.ok(belowFiles.some((fileName) => /-\d{14}-req-implement-request\.md$/u.test(fileName)));
  assert.ok(belowFiles.some((fileName) => /-\d{14}-req-implement-prompt\.md$/u.test(fileName)));
});

/**
 * @brief Verifies provider error payload debug capture across the switchSession extension rebind with SDK-throwing providers.
 * @details Reproduces the live pi runtime flow reported for `/tmp/PI-useReq/20261009152530708-req-analyze-request`: `ctx.switchSession(...)` tears the original extension instance down and binds a fresh replacement-session extension instance, the forked-session provider events reach only the replacement instance whose controller starts empty, and the OpenAI-compatible provider family (including `zai`) fires `before_provider_request` but never fires `after_provider_response` for non-2xx statuses because the SDK client throws first. The test proves the replacement instance MUST still capture each exact provider request payload and write one `<timestamp>-<req-command>-error-<status>` file per failing request (two for the reported compact-and-retry run) beside the initial dispatched prompt artifacts, using the finalized `message_end` assistant error message as the provider-independent flush signal.
 * @satisfies REQ-421, REQ-422, REQ-423, REQ-424, REQ-425, TST-146, TST-149
 */
test("provider error payload debug logging survives the switchSession extension rebind", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_ENABLED: "enable",
      DEBUG_PROMPTS_ENABLED: "enable",
      DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts",
      DEBUG_LOG_ON_STATUS: [],
      DEBUG_ENABLED_PROMPTS: ["req-implement"],
    });
    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(projectBase);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);

    const originalSessionFile = firstCtx.sessionManager.getSessionFile() ?? "";
    const originalSwitchSession = firstCtx.switchSession.bind(firstCtx);
    let reboundPi: FakePi | undefined;
    let reboundCtx: any;
    firstCtx.switchSession = async (sessionPath: string) => {
      const executionSessionCwd = readFakeSessionFileCwd(sessionPath, firstCtx.cwd);
      await firstPi.emit("session_shutdown", {
        reason: "resume",
        targetSessionFile: sessionPath,
      }, firstCtx);
      if (!reboundPi) {
        reboundPi = createFakePi();
        piUsereqExtension(reboundPi);
        reboundCtx = createFakeCtx(executionSessionCwd);
        reboundCtx.sessionManager.getSessionFile = () => sessionPath;
        reboundCtx.sessionManager.getSessionDir = () => path.dirname(sessionPath);
        reboundCtx.sessionManager.getCwd = () => executionSessionCwd;
        reboundCtx.cwd = executionSessionCwd;
        await reboundPi.emit("session_start", {
          reason: "resume",
          previousSessionFile: originalSessionFile,
        }, reboundCtx);
      }
      return originalSwitchSession(sessionPath);
    };

    await firstPi.commands.get("req-implement")!.handler("error payload", firstCtx);
    assert.ok(reboundPi);
    assert.ok(reboundCtx);

    const buildProviderPayload = (marker: string) => ({
      messages: [{ role: "user", content: `error payload request ${marker}` }],
      maxTokens: 4096,
    });
    const buildErrorMessage = (marker: string) =>
      `400: {"message":"This endpoint's maximum context length is exceeded (${marker})","code":400}`;
    await reboundPi!.emit("before_agent_start", {}, reboundCtx);
    await reboundPi!.emit("agent_start", {}, reboundCtx);

    // First provider request succeeds: the 200 consumes the capture without writing any file.
    await reboundPi!.emit("before_provider_request", { payload: buildProviderPayload("ok") }, reboundCtx);
    await reboundPi!.emit("after_provider_response", { status: 200, headers: {} }, reboundCtx);
    // First failing request: zai-style providers throw inside the SDK client, so only
    // `message_end` with the finalized error assistant message reaches the extension.
    await reboundPi!.emit("before_provider_request", { payload: buildProviderPayload("fail-1") }, reboundCtx);
    await reboundPi!.emit("message_end", {
      message: { role: "assistant", stopReason: "error", errorMessage: buildErrorMessage("fail-1") },
    }, reboundCtx);
    // Auto-compaction, then the retried provider request fails the same way.
    await reboundPi!.emit("session_before_compact", { preparation: {}, branchEntries: [] }, reboundCtx);
    await reboundPi!.emit("session_compact", { preparation: {} }, reboundCtx);
    await reboundPi!.emit("before_provider_request", { payload: buildProviderPayload("fail-2") }, reboundCtx);
    await reboundPi!.emit("message_end", {
      message: { role: "assistant", stopReason: "error", errorMessage: buildErrorMessage("fail-2") },
    }, reboundCtx);

    const promptLogDir = path.join(projectBase, "logs", "saved-prompts");
    const savedFiles = fs.readdirSync(promptLogDir).sort();
    const errorPayloadFiles = savedFiles.filter((fileName) => /-error-400(-retry-\d+)?\.json$/u.test(fileName));
    assert.equal(
      errorPayloadFiles.length,
      2,
      `expected two -error-400.json files beside [${savedFiles.join(", ")}]`,
    );
    assert.match(errorPayloadFiles[0]!, /-\d{14}-req-implement-error-400(-retry-\d+)?\.json$/u);
    const errorPayloadMarkers = errorPayloadFiles.map((fileName) =>
      String(JSON.parse(fs.readFileSync(path.join(promptLogDir, fileName), "utf8")).messages[0]?.content),
    ).sort();
    assert.deepEqual(errorPayloadMarkers, [
      "error payload request fail-1",
      "error payload request fail-2",
    ]);

    await reboundPi!.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, reboundCtx);
  } finally {
    discardCapturedPromptErrorPayload();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies provider error payload debug capture across the pi host overflow compact-and-retry continuation.
 * @details Reproduces the live pi runtime flow reported for `/tmp/PI-useReq/20261009162721215-req-analyze-prompt`: the OpenAI-compatible provider fails a mid-run request with a context-length 400 surfaced only through `message_end`, the pi host then omits the failed attempt, auto-compacts, and RESTARTS the agent run (`agent_end` -> `session_before_compact` -> `session_compact` -> `agent_start` -> retried provider request) while the originating `/req-*` prompt run is still the same in-flight orchestration. The test proves the extension MUST keep the active prompt request promoted across the restarted run so every retried `before_provider_request` still captures its exact payload and every failing `message_end` writes one `<timestamp>-<req-command>-error-<status>` file beside the initial dispatched prompt artifacts, exactly as the host emits them for the compact-and-retry sequence.
 * @satisfies REQ-421, REQ-422, REQ-423, REQ-424, REQ-425, TST-146, TST-149
 */
test("provider error payload debug logging survives the host compact-and-retry agent restart", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_ENABLED: "enable",
      DEBUG_PROMPTS_ENABLED: "enable",
      DEBUG_PROMPTS_LOG_PATH: "logs/saved-prompts",
      DEBUG_LOG_ON_STATUS: [],
      DEBUG_ENABLED_PROMPTS: ["req-implement"],
    });
    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(projectBase);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);

    const originalSessionFile = firstCtx.sessionManager.getSessionFile() ?? "";
    const originalSwitchSession = firstCtx.switchSession.bind(firstCtx);
    let reboundPi: FakePi | undefined;
    let reboundCtx: any;
    firstCtx.switchSession = async (sessionPath: string) => {
      const executionSessionCwd = readFakeSessionFileCwd(sessionPath, firstCtx.cwd);
      await firstPi.emit("session_shutdown", {
        reason: "resume",
        targetSessionFile: sessionPath,
      }, firstCtx);
      if (!reboundPi) {
        reboundPi = createFakePi();
        piUsereqExtension(reboundPi);
        reboundCtx = createFakeCtx(executionSessionCwd);
        reboundCtx.sessionManager.getSessionFile = () => sessionPath;
        reboundCtx.sessionManager.getSessionDir = () => path.dirname(sessionPath);
        reboundCtx.sessionManager.getCwd = () => executionSessionCwd;
        reboundCtx.cwd = executionSessionCwd;
        await reboundPi.emit("session_start", {
          reason: "resume",
          previousSessionFile: originalSessionFile,
        }, reboundCtx);
      }
      return originalSwitchSession(sessionPath);
    };

    await firstPi.commands.get("req-implement")!.handler("error payload", firstCtx);
    assert.ok(reboundPi);
    assert.ok(reboundCtx);

    const buildProviderPayload = (marker: string) => ({
      messages: [{ role: "user", content: `error payload request ${marker}` }],
      maxTokens: 4096,
    });
    const buildErrorMessage = (marker: string) =>
      `400: {"message":"This endpoint's maximum context length is 1048576 tokens. However, you requested about 1048941 tokens (${marker})","code":400,"metadata":{"provider_name":null}}`;

    // First agent run: the initial provider request succeeds with a tool call.
    await reboundPi!.emit("before_agent_start", {}, reboundCtx);
    await reboundPi!.emit("agent_start", {}, reboundCtx);
    await reboundPi!.emit("before_provider_request", { payload: buildProviderPayload("ok") }, reboundCtx);
    await reboundPi!.emit("after_provider_response", { status: 200, headers: {} }, reboundCtx);
    // The request after the tool result fails with the recorded context-length 400 that
    // triggers the host overflow recovery: only `message_end` reaches the extension.
    await reboundPi!.emit("before_provider_request", { payload: buildProviderPayload("fail-1") }, reboundCtx);
    await reboundPi!.emit("message_end", {
      message: { role: "assistant", stopReason: "error", errorMessage: buildErrorMessage("fail-1") },
    }, reboundCtx);
    // Host overflow recovery exactly as pi 1.1.0 emits it: the failed attempt is omitted,
    // the session is compacted, and the SAME agent run is restarted through agent_start
    // before the retried provider request is dispatched.
    await reboundPi!.emit("turn_end", { message: {}, toolResults: [] }, reboundCtx);
    await reboundPi!.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, reboundCtx);
    await reboundPi!.emit("session_before_compact", { preparation: {}, branchEntries: [] }, reboundCtx);
    await reboundPi!.emit("session_compact", { preparation: {} }, reboundCtx);
    await reboundPi!.emit("agent_start", {}, reboundCtx);
    // The retried provider request fails with the same context-length 400.
    await reboundPi!.emit("before_provider_request", { payload: buildProviderPayload("fail-2") }, reboundCtx);
    await reboundPi!.emit("message_end", {
      message: { role: "assistant", stopReason: "error", errorMessage: buildErrorMessage("fail-2") },
    }, reboundCtx);
    await reboundPi!.emit("turn_end", { message: {}, toolResults: [] }, reboundCtx);
    await reboundPi!.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, reboundCtx);

    const promptLogDir = path.join(projectBase, "logs", "saved-prompts");
    const savedFiles = fs.readdirSync(promptLogDir).sort();
    const errorPayloadFiles = savedFiles.filter((fileName) => /-error-400(-retry-\d+)?\.json$/u.test(fileName));
    assert.equal(
      errorPayloadFiles.length,
      2,
      `expected two -error-400.json files beside [${savedFiles.join(", ")}]`,
    );
    const errorPayloadMarkers = errorPayloadFiles.map((fileName) =>
      String(JSON.parse(fs.readFileSync(path.join(promptLogDir, fileName), "utf8")).messages[0]?.content),
    ).sort();
    assert.deepEqual(errorPayloadMarkers, [
      "error payload request fail-1",
      "error payload request fail-2",
    ]);
  } finally {
    discardCapturedPromptErrorPayload();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies provider error payload capture follows the original base configuration during a worktree-backed run.
 * @details Reproduces the live pi runtime flow reported for `/tmp/PI-useReq/20261009174607538-req-analyze-prompt`: the configuration is global and shared by every project, so the prompt-command worktree checkout reads the same configuration as the original base. The test proves the `before_provider_request` capture gate resolves its gating configuration through `loadConfig(...)` anchored at the prompt execution plan's original `base-path` — the same configuration that wrote the `-request` and `-prompt` debug files — so a mid-run 400 still writes exactly one `<timestamp>-<req-command>-error-<status>` file beside them.
 * @satisfies REQ-416, REQ-421, REQ-422, REQ-423, REQ-424, REQ-425, TST-146, TST-149
 */
test("provider error payload capture follows the original base configuration during a worktree-backed run", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    // Enable prompt debug logging through the global config file shared by the original base
    // and the worktree checkout, mirroring the single global configuration scope.
    const globalConfigPath = getGlobalConfigPath();
    const globalConfigPayload = JSON.parse(fs.readFileSync(globalConfigPath, "utf8")) as Record<string, unknown>;
    globalConfigPayload.DEBUG_ENABLED = "enable";
    globalConfigPayload.DEBUG_PROMPTS_ENABLED = "enable";
    globalConfigPayload.DEBUG_PROMPTS_LOG_PATH = "logs/saved-prompts";
    globalConfigPayload.DEBUG_LOG_ON_STATUS = [];
    globalConfigPayload.DEBUG_ENABLED_PROMPTS = ["req-implement"];
    fs.writeFileSync(globalConfigPath, `${JSON.stringify(globalConfigPayload, null, 2)}\n`, "utf8");

    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(projectBase);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);

    const originalSessionFile = firstCtx.sessionManager.getSessionFile() ?? "";
    const originalSwitchSession = firstCtx.switchSession.bind(firstCtx);
    let reboundPi: FakePi | undefined;
    let reboundCtx: any;
    firstCtx.switchSession = async (sessionPath: string) => {
      const executionSessionCwd = readFakeSessionFileCwd(sessionPath, firstCtx.cwd);
      await firstPi.emit("session_shutdown", {
        reason: "resume",
        targetSessionFile: sessionPath,
      }, firstCtx);
      if (!reboundPi) {
        reboundPi = createFakePi();
        piUsereqExtension(reboundPi);
        reboundCtx = createFakeCtx(executionSessionCwd);
        reboundCtx.sessionManager.getSessionFile = () => sessionPath;
        reboundCtx.sessionManager.getSessionDir = () => path.dirname(sessionPath);
        reboundCtx.sessionManager.getCwd = () => executionSessionCwd;
        reboundCtx.cwd = executionSessionCwd;
        await reboundPi.emit("session_start", {
          reason: "fork",
          previousSessionFile: originalSessionFile,
        }, reboundCtx);
      }
      return originalSwitchSession(sessionPath);
    };

    await firstPi.commands.get("req-implement")!.handler("error payload", firstCtx);
    assert.ok(reboundPi);
    assert.ok(reboundCtx);

    const buildProviderPayload = (marker: string) => ({
      messages: [{ role: "user", content: `error payload request ${marker}` }],
      maxTokens: 4096,
    });
    const buildErrorMessage = () =>
      `400: {"message":"This endpoint's maximum context length is 1048576 tokens. However, you requested about 1056266 tokens (221479 of text input, 2749 of tool input, 832038 in the output). Please reduce the length of either one, or use the context-compression plugin to compress your prompt automatically.","code":400,"metadata":{"provider_name":null}}`;

    // Agent run inside the worktree: the first provider request succeeds, the second fails with
    // the recorded context-length 400 that only reaches the extension through `message_end`.
    await reboundPi!.emit("before_agent_start", {}, reboundCtx);
    await reboundPi!.emit("agent_start", {}, reboundCtx);
    await reboundPi!.emit("before_provider_request", { payload: buildProviderPayload("ok") }, reboundCtx);
    await reboundPi!.emit("message_end", {
      message: { role: "assistant", stopReason: "stop", content: [] },
    }, reboundCtx);
    await reboundPi!.emit("before_provider_request", { payload: buildProviderPayload("fail") }, reboundCtx);
    await reboundPi!.emit("message_end", {
      message: { role: "assistant", stopReason: "error", errorMessage: buildErrorMessage() },
    }, reboundCtx);
    await reboundPi!.emit("turn_end", { message: {}, toolResults: [] }, reboundCtx);
    await reboundPi!.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, reboundCtx);

    const promptLogDir = path.join(projectBase, "logs", "saved-prompts");
    const savedFiles = fs.readdirSync(promptLogDir).sort();
    const errorPayloadFiles = savedFiles.filter((fileName) => /-error-400(-retry-\d+)?\.json$/u.test(fileName));
    assert.equal(
      errorPayloadFiles.length,
      1,
      `expected one -error-400.json file beside [${savedFiles.join(", ")}]`,
    );
    const errorPayloadText = fs.readFileSync(
      path.join(promptLogDir, errorPayloadFiles[0]!),
      "utf8",
    );
    assert.match(errorPayloadText, /error payload request fail/u);
  } finally {
    discardCapturedPromptErrorPayload();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("notifications menu preserves focus on toggled and edited rows", async () => {
  const cwd = createTempDir("pi-usereq-menu-focus-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: [
      "notifications",
      "Notification events",
      "Prompt failed",
      "Save and close",
      "Notify command",
      "Save and close",
      "Save and close",
    ],
    inputs: ["echo notify"],
  });

  await command!.handler("", ctx);

  const notificationCalls = ctx.__state.selectCalls.filter((call: { title: string; items: string[]; selectedChoiceId?: string }) => call.title === "Notifications");
  assert.equal(notificationCalls[0]?.selectedChoiceId, "notify-enabled");
  assert.equal(notificationCalls[1]?.selectedChoiceId, "notification-events");
  assert.equal(notificationCalls[2]?.selectedChoiceId, "notify-command");

  const notificationEventCalls = ctx.__state.selectCalls.filter((call: { title: string; items: string[]; selectedChoiceId?: string }) => call.title === "Notification events");
  assert.deepEqual(notificationEventCalls[0]?.items ?? [], [
    "Prompt completed",
    "Prompt interrupted",
    "Prompt failed",
    "Reset defaults",
  ]);
  assert.equal(notificationEventCalls[0]?.selectedChoiceId, "notify-on-completed");
  assert.equal(notificationEventCalls[1]?.selectedChoiceId, "notify-on-failed");
});

/**
 * @brief Verifies inline toggle rows stay open and preserve selection for confirm keys.
 * @details Builds one shared settings-menu instance with a primary inline toggle and a dependent secondary row whose disabled styling changes after each toggle. The test proves `space` and `enter` must mutate the selected row in place, rebuild dependent rows without closing the menu, and preserve focus on the toggled row until explicit cancel.
 * @return {Promise<void>} Promise resolved after the raw-input interaction sequence completes.
 * @throws {AssertionError} Throws when the menu closes early, loses focus, or fails to rebuild dependent row styling after a toggle.
 * @satisfies REQ-192, TST-052
 */
test("shared settings menu keeps inline toggles focused and open for space and enter", async () => {
  let primaryEnabled = true;
  let component:
    | {
      handleInput?: (data: string) => void;
      render: (width: number) => string[];
    }
    | undefined;
  let resolved = false;
  const changes: string[] = [];
  const theme = {
    fg: (color: string, text: string) => formatFakeThemeForeground(color, text),
    bgFromFg: (color: string, text: string) => formatFakeThemeBackgroundFromForeground(color, text),
    bold: (text: string) => `<bold>${text}</bold>`,
  };
  const ctx = {
    ui: {
      async custom<T>(factory: (tui: { requestRender: () => void }, customTheme: typeof theme, keybindings: Record<string, never>, done: (value?: T) => void) => unknown) {
        let resolveResult!: (value: T | undefined) => void;
        const resultPromise = new Promise<T | undefined>((resolve) => {
          resolveResult = (value?: T) => {
            resolved = true;
            resolve(value);
          };
        });
        component = factory(
          { requestRender: () => undefined },
          theme,
          {},
          (value?: T) => resolveResult(value),
        ) as typeof component;
        return resultPromise;
      },
    },
  } as any;
  const buildChoices = () => [
    {
      id: "primary",
      label: "Primary",
      value: primaryEnabled ? "enable" : "disable",
      values: ["enable", "disable"],
      description: "Toggle the primary row in place.",
    },
    {
      id: "secondary",
      label: "Secondary",
      labelTone: primaryEnabled ? undefined : "dim",
      value: primaryEnabled ? "editable" : "locked",
      valueTone: primaryEnabled ? undefined : "dim",
      disabled: !primaryEnabled,
      description: "Dependent row that must rebuild without closing the menu.",
    },
  ] as any;

  const resultPromise = showPiUsereqSettingsMenu(
    ctx,
    "Toggle menu",
    buildChoices(),
    {
      getChoices: buildChoices,
      onChange: (choiceId: string, newValue: string) => {
        if (choiceId === "primary") {
          primaryEnabled = newValue === "enable";
          changes.push(newValue);
        }
      },
    } as any,
  );

  assert.ok(component);
  assert.doesNotMatch(component.render(120).join("\n"), /<dim>Secondary/);

  component.handleInput?.(" ");
  await Promise.resolve();
  assert.deepEqual(changes, ["disable"]);
  assert.equal(resolved, false);
  assert.match(component.render(120).join("\n"), /<dim>Secondary/);

  component.handleInput?.("\r");
  await Promise.resolve();
  assert.deepEqual(changes, ["disable", "enable"]);
  assert.equal(resolved, false);
  assert.doesNotMatch(component.render(120).join("\n"), /<dim>Secondary/);

  component.handleInput?.("\x1b");
  assert.equal(await resultPromise, undefined);
});

test("notifications reset defaults preserves non-notification settings", async () => {
  const cwd = createTempDir("pi-usereq-menu-reset-notifications-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: [
      "Language static code checkers",
      "Save and close",
      "notifications",
      "Enable notification",
      "Enable sound (boot value)",
      "high",
      "Reset defaults",
      "Approve reset",
      "Save and close",
      "Save and close",
    ],
  });

  await command!.handler("", ctx);

  const localConfig = readProjectConfigJson(cwd);
  const globalConfig = readGlobalConfigJson();
  const effectiveConfig = loadConfig(cwd);
  assert.deepEqual(localConfig, expectedLocalConfig(cwd));
  assert.equal(Object.hasOwn(globalConfig, "docs-dir"), false);
  assert.equal(globalConfig["notify-enabled"], false);
  assert.equal(globalConfig["notify-sound"], "none");
  assert.equal(globalConfig["notify-pushover-enabled"], false);
  assert.equal(effectiveConfig["notify-enabled"], false);
  assert.equal(effectiveConfig["notify-sound"], "none");
  assert.equal(effectiveConfig["notify-pushover-enabled"], false);
});

test("top-level reset defaults restores all configuration values", async () => {
  const cwd = createTempDir("pi-usereq-menu-reset-all-");
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: [
      "notifications",
      "Enable notification",
      "Save and close",
      "Reset defaults",
      "Approve reset",
      "Save and close",
    ],
  });

  await command!.handler("", ctx);

  assert.deepEqual(readProjectConfigJson(cwd), expectedLocalConfig(cwd));
  assert.deepEqual(readGlobalConfigJson(), expectedGlobalConfig(cwd));
  const effectiveConfig = loadConfig(cwd);
  assert.equal(effectiveConfig["notify-enabled"], false);
  assert.equal(effectiveConfig["notify-sound"], "none");
});

test("configuration menus reuse CLI settings theme semantics", async () => {
  const cwd = createTempDir("pi-usereq-menu-theme-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const usedColors = new Set<string>();
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, { selects: [] }, {
    theme: {
      fg(color: string, text: string) {
        usedColors.add(color);
        return formatFakeThemeForeground(color, text);
      },
      bgFromFg(color: string, text: string) {
        assert.ok(["accent", "muted", "dim"].includes(color));
        return formatFakeThemeBackgroundFromForeground(color, text);
      },
      bold(text: string) {
        return `<bold>${text}</bold>`;
      },
    },
  });

  await command!.handler("", ctx);

  const renderedMenu = (ctx.__state.customRenderLines[0] ?? []).join("\n");
  assert.match(renderedMenu, /<accent><bold>pi-usereq<\/bold><\/accent>/);
  assert.match(renderedMenu, /<accent>→ <\/accent>/);
  assert.match(renderedMenu, /<accent>Context Files\s*<\/accent>/);
  assert.match(renderedMenu, /<muted>enable<\/muted>/);
  assert.match(renderedMenu, /<dim>/);
  assert.deepEqual([...usedColors].sort(), ["accent", "dim", "muted"]);
});

test("prompt commands use the current session by default", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_ENABLED: "disable" });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const command = pi.commands.get("req-analyze");
    assert.ok(command);
    const ctx = createFakeCtx(projectBase);

    await command!.handler("Inspect src/index.ts for prompt coverage", ctx);

    assert.equal(ctx.__state.waitForIdleCalls, 0);
    assert.equal(ctx.__state.newSessions.length, 0);
    assert.equal(pi.sentUserMessages.length, 1);
    assert.match(String(pi.sentUserMessages[0]?.content), /Inspect src\/index\.ts for prompt coverage/);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies successful `req-references` completion uses the specialized direct commit workflow.
 * @details Confirms the command regenerates configured `REFERENCES.md`, creates no worktree, sends no LLM user message, stages only the target file, commits the fixed message, and restores workflow state `idle`. Runtime is dominated by temporary git execution and reference generation. Side effects are limited to temporary repository mutation and command-handler notifications.
 * @return {Promise<void>} Promise resolved after success-path assertions complete.
 * @throws {AssertionError} Throws when `req-references` creates a worktree, starts a session handoff, skips the fixed commit, or leaves the repository dirty.
 * @satisfies TST-103
 */
test("req-references updates REFERENCES.md with a direct commit workflow and no LLM session", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    fs.writeFileSync(path.join(projectBase, "src", "alpha.ts"), "export const ALPHA = 1;\n", "utf8");
    fs.mkdirSync(path.join(projectBase, "src", "nested"), { recursive: true });
    fs.writeFileSync(path.join(projectBase, "src", "nested", "beta.ts"), "export function beta(): number {\n  return 2;\n}\n", "utf8");
    const docsDir = path.join(projectBase, ...DOCS_DIR.split("/"));
    fs.mkdirSync(docsDir, { recursive: true });
    fs.writeFileSync(path.join(docsDir, "REFERENCES.md"), "stale\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/alpha.ts", "src/nested/beta.ts", `${DOCS_DIR}/REFERENCES.md`], {
      cwd: projectBase,
      encoding: "utf8",
    }).status, 0);
    const fixtureCommit = spawnSync("git", ["commit", "-m", "fixture sources"], {
      cwd: projectBase,
      encoding: "utf8",
    });
    assert.equal(fixtureCommit.status, 0, fixtureCommit.stderr);

    const worktreeParentPath = path.dirname(projectBase);
    const initialEntries = new Set(fs.readdirSync(worktreeParentPath));
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    const recordedStatuses: string[] = [];
    let switchSessionCalls = 0;
    const originalSetStatus = ctx.ui.setStatus.bind(ctx.ui);
    const originalSwitchSession = ctx.switchSession.bind(ctx);
    ctx.ui.setStatus = (key: string, value?: string) => {
      if (key === "pi-usereq" && value !== undefined) {
        recordedStatuses.push(value);
      }
      originalSetStatus(key, value);
    };
    ctx.switchSession = async (sessionPath: string) => {
      switchSessionCalls += 1;
      return originalSwitchSession(sessionPath);
    };

    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-references")!.handler("", ctx);

    const summarizeResult = await executeRegisteredTool(pi, "req-summarize", projectBase, {}) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    const referencesPath = path.join(docsDir, "REFERENCES.md");
    const writtenText = fs.readFileSync(referencesPath, "utf8");
    const lastCommitMessage = spawnSync("git", ["log", "-1", "--pretty=%s"], {
      cwd: projectBase,
      encoding: "utf8",
    }).stdout.trim();
    const committedPaths = spawnSync("git", ["diff-tree", "--no-commit-id", "--name-only", "-r", "HEAD"], {
      cwd: projectBase,
      encoding: "utf8",
    }).stdout.trim().split(/\r?\n/).filter((line) => line !== "");
    const createdWorktreeEntries = fs.readdirSync(worktreeParentPath)
      .filter((entry) => !initialEntries.has(entry))
      .filter((entry) => entry.startsWith(`PI-useReq-${path.basename(projectBase)}-`));
    const finalStatus = ctx.__state.statuses.get("pi-usereq") ?? "";

    assert.equal(pi.sentUserMessages.length, 0);
    assert.equal(switchSessionCalls, 0);
    assert.deepEqual(createdWorktreeEntries, []);
    assert.match(writtenText, /# Files Structure/);
    assert.match(writtenText, /## `src\/alpha\.ts`/);
    assert.match(writtenText, /## Requirement Traceability Index/);
    assert.ok((summarizeResult.content?.[0]?.text ?? "").includes("alpha.ts"));
    assert.doesNotMatch(writtenText, /^stale$/m);
    assert.equal(lastCommitMessage, REQ_REFERENCES_COMMIT_MESSAGE);
    assert.deepEqual(committedPaths, [`${DOCS_DIR}/REFERENCES.md`]);
    assert.equal(
      spawnSync("git", ["status", "--porcelain"], { cwd: projectBase, encoding: "utf8" }).stdout.trim(),
      "",
    );
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /SUCCESS: Updated .*REFERENCES\.md/.test(entry.message)));
    assert.ok(recordedStatuses.some((status) => /<accent>status:<\/accent><warning>references ➔ running<\/warning>/.test(status)));
    assert.ok(recordedStatuses.every((status) => !/<accent>status:<\/accent><warning>references ➔ merging<\/warning>/.test(status)));
    assert.equal(
      finalStatus,
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "references",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `req-references` persists a durable command-report session entry with per-operation outcomes.
 * @details Runs one successful `req-references` invocation against a temporary fixture repository and confirms the handler appends exactly one `pi-usereq.command-report` custom session entry whose payload records the `success` outcome plus the references-update and guarded-commit operation outcomes, that activation registered the matching entry renderer and the renderer produces a transcript component, and that a failing invocation appends an `error`-level report entry before rethrowing while the transient notify notifications still fire. Runtime is dominated by temporary git execution plus reference generation. Side effects are limited to temporary repository mutation and command-handler notifications.
 * @return {Promise<void>} Promise resolved after durable-report assertions complete.
 * @throws {AssertionError} Throws when the report entry is missing, malformed, unrendered, or records wrong operation outcomes.
 * @satisfies TST-103, TST-104
 */
test("req-references appends a durable command-report entry that survives session restore", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    fs.writeFileSync(path.join(projectBase, "src", "report-source.ts"), "export const REPORT_SOURCE = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/report-source.ts"], {
      cwd: projectBase,
      encoding: "utf8",
    }).status, 0);
    const fixtureCommit = spawnSync("git", ["commit", "-m", "report source"], {
      cwd: projectBase,
      encoding: "utf8",
    });
    assert.equal(fixtureCommit.status, 0, fixtureCommit.stderr);

    const sessionManager = createFakeSessionManager(projectBase);
    const pi = createFakePi({ sessionManager });
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase, { selects: [] }, { sessionManager });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-references")!.handler("", ctx);

    const reportEntries = sessionManager.getEntries()
      .filter((entry: FakeSessionEntry) => entry.type === "custom" && entry.customType === COMMAND_REPORT_ENTRY_TYPE);
    assert.equal(reportEntries.length, 1);
    const reportData = (reportEntries[0] as { type: "custom"; customType: string; data?: unknown })
      .data as CommandReportEntryData;
    assert.equal(reportData.command, "req-references");
    assert.equal(reportData.level, "info");
    assert.equal(reportData.outcome, "success");
    assert.ok(reportData.lines.some((line) => /references file .*: updated/.test(line)));
    assert.ok(reportData.lines.some((line) => /git commit: created "/.test(line)));
    assert.ok(reportData.lines.some((line) => line === "repository: clean after run"));
    assert.equal(
      pi.appendedEntries.filter((entry: { customType: string }) => entry.customType === COMMAND_REPORT_ENTRY_TYPE).length,
      1,
    );

    assert.ok(pi.entryRenderers.has(COMMAND_REPORT_ENTRY_TYPE));
    const renderer = pi.entryRenderers.get(COMMAND_REPORT_ENTRY_TYPE) as (
      entry: { type: "custom"; customType: string; data?: unknown },
      options: { expanded: boolean },
      theme: { fg: (color: string, text: string) => string },
    ) => unknown;
    const renderedComponent = renderer(
      { type: "custom", customType: COMMAND_REPORT_ENTRY_TYPE, data: reportData },
      { expanded: false },
      { fg: (color, text) => formatFakeThemeForeground(color, text) },
    );
    assert.ok(renderedComponent !== undefined);
    assert.equal(
      renderer(
        { type: "custom", customType: COMMAND_REPORT_ENTRY_TYPE, data: { malformed: true } },
        { expanded: false },
        { fg: (color, text) => formatFakeThemeForeground(color, text) },
      ),
      undefined,
    );

    assert.ok(ctx.__state.notifications.some((entry: { message: string }) => /SUCCESS: Updated .*REFERENCES\.md/.test(entry.message)));

    fs.writeFileSync(path.join(projectBase, "src", "report-source.ts"), "export const REPORT_SOURCE = 2;\n", "utf8");
    await assert.rejects(pi.commands.get("req-references")!.handler("", ctx));
    const errorReportEntries = pi.appendedEntries
      .filter((entry: { customType: string }) => entry.customType === COMMAND_REPORT_ENTRY_TYPE) as Array<{ data?: CommandReportEntryData }>;
    assert.equal(errorReportEntries.length, 2);
    assert.equal(errorReportEntries[1].data?.outcome, "error");
    assert.equal(errorReportEntries[1].data?.level, "error");
    assert.ok(errorReportEntries[1].data?.lines.some((line) => line.startsWith("error: ")));
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => entry.level === "info" && /Git status unclear/.test(entry.message)));
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies non-agentic commands dispatch no command-notify, sound, or Pushover effects.
 * @details Enables command-notify, the completed and failed sound events, and Pushover delivery with both credentials, then runs `req-references`, `req-wtd`, and one failing `req-references` against a temporary fixture repository. Asserts that neither the intercepted shell-spawn transport nor the intercepted HTTPS transport is invoked, proving completed and failed non-agentic runs never reach the command-notify, sound, or Pushover gates. Runtime is dominated by temporary git execution plus reference generation. Side effects are limited to temporary repository mutation.
 * @return {Promise<void>} Promise resolved after the no-dispatch assertions complete.
 * @throws {AssertionError} Throws when a non-agentic run dispatches a shell notification command or a Pushover request.
 * @satisfies TST-156, REQ-447
 */
test("non-agentic req-references and req-wtd runs dispatch no notification effects", async () => {
  const fixture = initFixtureRepo({ fixtures: [] });
  const projectBase = fixture.projectBase;
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(projectBase);
  const recordedBodies: string[] = [];
  const recordedCommands: string[] = [];
  setPiNotifyHttpsRequestForTests(((url: URL, options: Record<string, unknown>, callback?: (response: any) => void) => {
    void url;
    void options;
    const fakeResponse = {
      on(_eventName: string, _handler: (...args: any[]) => void) {
        return fakeResponse;
      },
      resume() {
        return undefined;
      },
    };
    callback?.(fakeResponse);
    const fakeRequest = {
      on(_eventName: string, _handler: (...args: any[]) => void) {
        return fakeRequest;
      },
      end(body?: string) {
        recordedBodies.push(body ?? "");
      },
    };
    return fakeRequest as unknown as ReturnType<typeof import("node:https").request>;
  }) as typeof import("node:https").request);
  setPiNotifySpawnForTests(((command: string, args?: readonly string[] | undefined, _options?: Record<string, unknown>) => {
    recordedCommands.push([command, ...(args ?? [])].join(" "));
    const fakeChild = {
      once(_eventName: string, _handler: (...handlerArgs: unknown[]) => void) {
        return fakeChild;
      },
      unref() {
        return undefined;
      },
    };
    return fakeChild as unknown as ReturnType<typeof import("node:child_process").spawn>;
  }) as typeof import("node:child_process").spawn);

  try {
    fs.writeFileSync(path.join(projectBase, "src", "report-source.ts"), "export const REPORT_SOURCE = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/report-source.ts"], {
      cwd: projectBase,
      encoding: "utf8",
    }).status, 0);
    const fixtureCommit = spawnSync("git", ["commit", "-m", "report source"], {
      cwd: projectBase,
      encoding: "utf8",
    });
    assert.equal(fixtureCommit.status, 0, fixtureCommit.stderr);
    writeProjectConfigOverrides(projectBase, {
      "notify-enabled": true,
      "notify-on-completed": true,
      "notify-on-failed": true,
      "notify-sound": "high",
      "notify-sound-on-completed": true,
      "notify-sound-on-failed": true,
      PI_NOTIFY_CMD: 'notify-send "%%PROMT%%" "%%RESULT%%"',
      "notify-pushover-enabled": true,
      "notify-pushover-on-completed": true,
      "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
      "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
      "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
      "notify-pushover-text": "%%RESULT%%\n%%OUTPUT%%",
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-references")!.handler("", ctx);
    await pi.commands.get("req-wtd")!.handler("", ctx);
    fs.writeFileSync(path.join(projectBase, "DIRTY.txt"), "dirty\n", "utf8");
    await assert.rejects(
      pi.commands.get("req-references")!.handler("", ctx),
      /ERROR: Git status unclear!/,
    );

    assert.deepEqual(recordedCommands, []);
    assert.deepEqual(recordedBodies, []);
  } finally {
    setPiNotifySpawnForTests(undefined);
    setPiNotifyHttpsRequestForTests(undefined);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies failing `req-references` runs report errors without session handoff.
 * @details Covers both git-preflight failure and reference-generation failure, proving the command creates no worktree, sends no LLM message, transitions workflow state to `error`, and preserves the previous git commit when execution aborts. Runtime is dominated by temporary repository setup plus failing command invocations. Side effects are limited to temporary filesystem and git mutation inside fixture repositories.
 * @return {Promise<void>} Promise resolved after failure-path assertions complete.
 * @throws {AssertionError} Throws when `req-references` hides failures, mutates history, or attempts prompt-session orchestration.
 * @satisfies TST-104
 */
test("req-references surfaces git-validation and reference-generation failures without session handoff", async () => {
  const gitFailure = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    fs.writeFileSync(path.join(gitFailure.projectBase, "DIRTY.txt"), "dirty\n", "utf8");
    const worktreeParentPath = path.dirname(gitFailure.projectBase);
    const initialEntries = new Set(fs.readdirSync(worktreeParentPath));
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(gitFailure.projectBase);

    await pi.emit("session_start", { reason: "startup" }, ctx);
    await assert.rejects(
      pi.commands.get("req-references")!.handler("", ctx),
      /ERROR: Git status unclear!/,
    );

    const createdWorktreeEntries = fs.readdirSync(worktreeParentPath)
      .filter((entry) => !initialEntries.has(entry))
      .filter((entry) => entry.startsWith(`PI-useReq-${path.basename(gitFailure.projectBase)}-`));
    assert.equal(pi.sentUserMessages.length, 0);
    assert.deepEqual(createdWorktreeEntries, []);
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /ERROR: Git status unclear!/.test(entry.message)));
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "references",
        basePath: buildExpectedFakeBasePath(gitFailure.projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
    assert.equal(
      spawnSync("git", ["log", "-1", "--pretty=%s"], {
        cwd: gitFailure.projectBase,
        encoding: "utf8",
      }).stdout.trim(),
      "init",
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(gitFailure.projectBase, { recursive: true, force: true });
  }

  const sourceFailure = initFixtureRepo({ fixtures: [] });
  fs.writeFileSync(path.join(sourceFailure.projectBase, "src", "alpha.ts"), "export const ALPHA = 1;\n", "utf8");
  const failingReferencesPath = path.join(sourceFailure.projectBase, DOCS_DIR, "REFERENCES.md");
  fs.rmSync(failingReferencesPath, { force: true });
  fs.mkdirSync(failingReferencesPath, { recursive: true });
  spawnSync("git", ["add", "-A"], { cwd: sourceFailure.projectBase, encoding: "utf8" });
  const failingReferencesCommit = spawnSync("git", ["commit", "-m", "prepare failing references target"], {
    cwd: sourceFailure.projectBase,
    encoding: "utf8",
  });
  assert.equal(failingReferencesCommit.status, 0, failingReferencesCommit.stderr);
  try {
    const worktreeParentPath = path.dirname(sourceFailure.projectBase);
    const initialEntries = new Set(fs.readdirSync(worktreeParentPath));
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(sourceFailure.projectBase);
    const recordedStatuses: string[] = [];
    const originalSetStatus = ctx.ui.setStatus.bind(ctx.ui);
    ctx.ui.setStatus = (key: string, value?: string) => {
      if (key === "pi-usereq" && value !== undefined) {
        recordedStatuses.push(value);
      }
      originalSetStatus(key, value);
    };

    await pi.emit("session_start", { reason: "startup" }, ctx);
    await assert.rejects(
      pi.commands.get("req-references")!.handler("", ctx),
      /EISDIR|illegal operation on a directory/i,
    );

    const createdWorktreeEntries = fs.readdirSync(worktreeParentPath)
      .filter((entry) => !initialEntries.has(entry))
      .filter((entry) => entry.startsWith(`PI-useReq-${path.basename(sourceFailure.projectBase)}-`));
    assert.equal(pi.sentUserMessages.length, 0);
    assert.deepEqual(createdWorktreeEntries, []);
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /EISDIR|illegal operation on a directory/i.test(entry.message)));
    assert.ok(recordedStatuses.some((status) => /<accent>status:<\/accent><warning>references ➔ running<\/warning>/.test(status)));
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "references",
        basePath: buildExpectedFakeBasePath(sourceFailure.projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
    assert.equal(
      spawnSync("git", ["log", "-1", "--pretty=%s"], {
        cwd: sourceFailure.projectBase,
        encoding: "utf8",
      }).stdout.trim(),
      "prepare failing references target",
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(sourceFailure.projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `req-references` writes the documented no-source placeholder without source extraction.
 * @details Runs the dedicated command against a documentation-only fixture repository whose configured source directory holds no supported source file, then confirms the exact `NO_SOURCE_REFERENCES_PLACEHOLDER` payload is written, only `REFERENCES.md` is committed with the fixed message, no LLM message is dispatched, no worktree is created, and workflow state returns to `idle`. Runtime is dominated by temporary git execution plus one placeholder write. Side effects are limited to temporary repository mutation and command-handler notifications.
 * @return {Promise<void>} Promise resolved after no-source assertions complete.
 * @throws {AssertionError} Throws when the placeholder content diverges, extra paths are committed, or prompt/worktree orchestration runs.
 * @satisfies TST-204
 */
test("req-references writes the no-source REFERENCES.md placeholder without source extraction", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const referencesPath = path.join(projectBase, DOCS_DIR, "REFERENCES.md");
    const worktreeParentPath = path.dirname(projectBase);
    const initialEntries = new Set(fs.readdirSync(worktreeParentPath));
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);

    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-references")!.handler("", ctx);

    assert.equal(fs.readFileSync(referencesPath, "utf8"), NO_SOURCE_REFERENCES_PLACEHOLDER);
    assert.equal(pi.sentUserMessages.length, 0);
    assert.deepEqual(
      fs.readdirSync(worktreeParentPath)
        .filter((entry) => !initialEntries.has(entry))
        .filter((entry) => entry.startsWith(`PI-useReq-${path.basename(projectBase)}-`)),
      [],
    );
    assert.equal(
      spawnSync("git", ["log", "-1", "--pretty=%s"], {
        cwd: projectBase,
        encoding: "utf8",
      }).stdout.trim(),
      REQ_REFERENCES_COMMIT_MESSAGE,
    );
    assert.deepEqual(
      spawnSync("git", ["diff-tree", "--no-commit-id", "--name-only", "-r", "HEAD"], {
        cwd: projectBase,
        encoding: "utf8",
      }).stdout.trim().split(/\r?\n/).filter((line) => line !== ""),
      [`${DOCS_DIR}/REFERENCES.md`],
    );
    assert.equal(
      spawnSync("git", ["status", "--porcelain"], { cwd: projectBase, encoding: "utf8" }).stdout.trim(),
      "",
    );
    assert.match(ctx.__state.statuses.get("pi-usereq") ?? "", /<warning>references ➔ done<\/warning>/);
    assert.ok(ctx.__state.notifications.some((entry: { message: string }) => /SUCCESS: Updated .*REFERENCES\.md/.test(entry.message)));
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `req-workflow` writes the documented no-source placeholder without an agentic run.
 * @details Runs the bundled prompt-backed `req-workflow` command against a documentation-only fixture repository whose configured source directory holds no supported source file, then confirms the exact `NO_SOURCE_WORKFLOW_PLACEHOLDER` payload is written, no LLM message is dispatched, no worktree is created, the no-source notification is emitted, and workflow state returns to `idle` while leaving the placeholder as an uncommitted change. Runtime is dominated by temporary git execution plus one placeholder write. Side effects are limited to temporary repository mutation and command-handler notifications.
 * @return {Promise<void>} Promise resolved after no-source assertions complete.
 * @throws {AssertionError} Throws when the placeholder content diverges, an LLM prompt is dispatched, a worktree is created, or workflow state does not return to `idle`.
 * @satisfies TST-205
 */
test("req-workflow writes the no-source WORKFLOW.md placeholder without dispatching a prompt", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const workflowPath = path.join(projectBase, DOCS_DIR, "WORKFLOW.md");
    const worktreeParentPath = path.dirname(projectBase);
    const initialEntries = new Set(fs.readdirSync(worktreeParentPath));
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);

    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-workflow")!.handler("", ctx);

    assert.equal(fs.readFileSync(workflowPath, "utf8"), NO_SOURCE_WORKFLOW_PLACEHOLDER);
    assert.equal(pi.sentUserMessages.length, 0);
    assert.deepEqual(
      fs.readdirSync(worktreeParentPath)
        .filter((entry) => !initialEntries.has(entry))
        .filter((entry) => entry.startsWith(`PI-useReq-${path.basename(projectBase)}-`)),
      [],
    );
    assert.match(ctx.__state.statuses.get("pi-usereq") ?? "", /<warning>workflow ➔ done<\/warning>/);
    assert.ok(ctx.__state.notifications.some((entry: { message: string }) => /no analyzable source file detected/.test(entry.message)));
    const statusLines = spawnSync("git", ["status", "--porcelain"], { cwd: projectBase, encoding: "utf8" })
      .stdout.trim().split(/\r?\n/).filter(Boolean);
    assert.deepEqual(statusLines, [], "AUTO_GIT_COMMIT=enable must commit the no-source WORKFLOW.md placeholder cleanly");
    const lastSubject = spawnSync("git", ["log", "-1", "--pretty=%s"], { cwd: projectBase, encoding: "utf8" }).stdout.trim();
    assert.match(lastSubject, /WORKFLOW\.md.*\[useReq\]/);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies a worktree-backed `error` park auto-recovers and reuses the retained worktree through successful closure.
 * @details Runs one worktree-backed `req-change` flow that fails and parks the workflow in `error` while retaining the worktree plus branch, seeds one captured Next-Workflow entry, then dispatches a second `req-change` from the retained worktree session. Asserts the auto-reset info notification, the `idle` recovery preceding the new `checking` transition, exactly one registered worktree plus one generated branch (no new worktree and no new execution-session fork), the unchanged execution session while the dirty retained worktree stays usable because git validation targets the main repository, the preserved captured Next-Workflow array before dispatch, and finally the reused run's successful closure restoring `base-path`, merging the reused branch, and deleting the reused worktree plus branch. Runtime is dominated by temporary git worktree setup. Side effects are limited to temporary repository mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after reuse-path assertions complete.
 * @throws {AssertionError} Throws when the error park rejects the second command, forks a new worktree or session, drops the captured array, or the reused closure skips the merge or worktree deletion.
 * @satisfies REQ-224, REQ-824, REQ-825, REQ-826, REQ-827, REQ-829, REQ-670, TST-264, TST-265, TST-267
 */
test("req-change auto-recovers the error park and reuses the retained worktree through successful closure", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    // Flow A parks the workflow in `error` while retaining the generated worktree.
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const firstPromptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = firstPromptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, firstPromptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");

    // REQ-670: the captured follow-up commands must survive the auto-recovery boundary.
    captureTestNextWorkflowCommands([
      { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
    ]);
    assert.equal(getNextWorkflowCommands().length, 1);

    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "failed.ts"), "export const FAILED = 1;\n", "utf8");
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.match(ctx.__state.statuses.get("pi-usereq") ?? "", /<accent>status:<\/accent><error>/);
    assert.equal(ctx.cwd, executionBasePath);
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(fs.existsSync(executionBasePath), true);

    const countRegisteredWorktrees = () =>
      spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: projectBase, encoding: "utf8" })
        .stdout.split(/\r?\n/)
        .filter((line: string) => line.startsWith("worktree ")).length;
    const countLocalBranches = () =>
      spawnSync("git", ["for-each-ref", "--format=%(refname:short)", "refs/heads"], { cwd: projectBase, encoding: "utf8" })
        .stdout.split(/\r?\n/)
        .filter((entry: string) => entry.trim() !== "").length;
    assert.equal(countRegisteredWorktrees(), 2);
    assert.equal(countLocalBranches(), 2);

    // Flow B auto-recovers the `error` park (REQ-224) and reuses the retained worktree
    // (REQ-826): the dirty retained worktree stays usable because git validation
    // targets the main repository (REQ-827).
    const sentMessageCountBeforeRecovery = pi.sentUserMessages.length;
    await pi.commands.get("req-change")!.handler("Continue the adjustment", ctx);

    assert.ok(
      ctx.__state.notifications.some((entry: { message: string; level: string }) =>
        entry.level === "info" && /Auto-reset: recovered the error workflow state/.test(entry.message)),
    );
    assert.equal(pi.sentUserMessages.length, sentMessageCountBeforeRecovery + 1);
    const secondPromptText = String(pi.sentUserMessages[sentMessageCountBeforeRecovery]?.content ?? "");
    assert.match(secondPromptText, /reused the retained worktree-dir/);
    // REQ-826: no new worktree and no new execution-session fork.
    assert.equal(countRegisteredWorktrees(), 2);
    assert.equal(countLocalBranches(), 2);
    assert.equal(ctx.sessionManager.getSessionFile(), executionSessionFile);
    assert.equal(ctx.cwd, executionBasePath);
    assert.equal(process.cwd(), executionBasePath);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ running<\/warning>/,
    );

    // Successful closure of the reused run merges the reused branch — including the
    // dirty work inherited from the failed flow — restores base-path, and deletes the
    // reused worktree plus branch.
    await pi.emit("agent_start", {}, ctx);
    fs.writeFileSync(path.join(executionBasePath, "src", "reused.ts"), "export const REUSED = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const commit = spawnSync("git", ["commit", "-m", "reused worktree change"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(commit.status, 0, commit.stderr);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(ctx.cwd, projectBase);
    assert.ok(fs.existsSync(path.join(projectBase, "src", "failed.ts")));
    assert.ok(fs.existsSync(path.join(projectBase, "src", "reused.ts")));
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ done<\/warning>/,
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies a lost settlement never bleeds into a successor reused-worktree orchestration.
 * @details Runs one worktree-backed `req-implement` flow whose final-output JSON carries `result` `error` and whose settlement is lost (no `agent_settled`, persisted terminal candidate snapshot), so the workflow stays `implement ➔ running` exactly as the terminal-agent-event model leaves it (REQ-881). Dispatches a successor `req-change`: the first attempt is rejected by the REQ-823 in-flight gate parking the stale orchestration in `error`, and the retry auto-recovers (REQ-224) and reuses the retained worktree (REQ-826). Asserts the recovery clears the execution-session-keyed terminal candidate snapshot together with the runtime state so the settlement rebind recovery can never adopt the stale outcome onto the successor, the successor completes through `change ➔ done` with the reused merge plus worktree deletion, and no status render after the successor started ever resurrects the stale `implement` request (no oscillation between the two orchestration states). Reproduces the stale-fact bleed observed when the snapshot was left outside the recovery clears. Runtime is dominated by temporary git worktree setup. Side effects are limited to temporary repository mutation and process-scoped state mutation.
 * @return {Promise<void>} Promise resolved after stale-bleed assertions complete.
 * @throws {AssertionError} Throws when the recovery leaves the stale snapshot facts, the successor parks through the stale adoption, or the stale request resurrects after the successor started.
 * @satisfies REQ-224, REQ-209, REQ-463, REQ-464, REQ-587, REQ-803, REQ-804, REQ-820, REQ-823, REQ-826, REQ-632
 */
test("lost settlement facts never bleed into a successor reused-worktree orchestration", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const recordedStatuses: string[] = [];
  let executionBasePath = "";
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    const originalSetStatus = ctx.ui.setStatus.bind(ctx.ui);
    ctx.ui.setStatus = (key: string, value?: string) => {
      if (key === "pi-usereq" && value !== undefined) {
        recordedStatuses.push(value);
      }
      originalSetStatus(key, value);
    };
    await pi.emit("session_start", { reason: "startup" }, ctx);

    // Flow A parks nothing: the final-output JSON gate defers the terminal outcome to
    // `agent_settled`, which never arrives, so the orchestration stays in flight.
    await pi.commands.get("req-implement")!.handler("Port the tool", ctx);
    const firstPromptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = firstPromptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, firstPromptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "text", text: JSON.stringify({ result: "error", summary: "Blocked.", next_commands: [] }) }],
      }],
    }, ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>implement ➔ running<\/warning>/,
    );

    // Under REQ-823, rejecting a concurrent command preserves the active owner's live
    // `running` workflow state instead of flipping it to `error`.
    await assert.rejects(
      pi.commands.get("req-change")!.handler("Continue the adjustment", ctx),
      /ERROR: Prompt workflow state is running, expected idle or done\./,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>implement ➔ running<\/warning>/,
    );

    // Park the active run in `error` via its real terminal settlement (`result: "error"`),
    // then verify REQ-224 auto-recovery clears the stale snapshot and reuses the retained worktree.
    await pi.emit("agent_settled", {}, ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><error>/,
    );

    await pi.commands.get("req-change")!.handler("Continue the adjustment", ctx);
    assert.ok(
      ctx.__state.notifications.some((entry: { message: string; level: string }) =>
        entry.level === "info" && /Auto-reset: recovered the error workflow state/.test(entry.message)),
    );
    assert.equal(
      readPersistedPromptCommandFinalizationSnapshot(executionSessionFile),
      undefined,
      "expected the auto-recovery to clear the stale finalization snapshot",
    );
    const firstSuccessorRenderIndex = recordedStatuses.findIndex((status) => status.includes("change ➔ "));
    assert.ok(firstSuccessorRenderIndex >= 0, "expected the successor orchestration to render change states");
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ running<\/warning>/,
    );

    // The successor completes through the reused-worktree closure.
    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "successor.ts"), "export const SUCCESSOR = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const commit = spawnSync("git", ["commit", "-m", "successor worktree change"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(commit.status, 0, commit.stderr);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(fs.existsSync(path.join(projectBase, "src", "successor.ts")), true);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ done<\/warning>/,
    );
    // Oscillation guard: after the successor orchestration started, no render may
    // resurrect the stale `implement` request.
    assert.ok(
      recordedStatuses.slice(firstSuccessorRenderIndex).every((status) => !status.includes("implement")),
      "expected no stale implement status render after the successor orchestration started",
    );
  } finally {
    process.chdir(previousCwd);
    clearPersistedPromptCommandRuntimeState();
    clearPersistedPromptCommandFinalizationSnapshot();
    fs.rmSync(projectBase, { recursive: true, force: true });
    fs.rmSync(executionBasePath, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies lifecycle `before_agent_start` re-verification never overwrites the reusable command-capable session context of a reused-worktree run.
 * @details Runs one worktree-backed `req-change` flow that parks in `error` with the worktree plus branch retained, dispatches a second `req-change` from the retained worktree through the reuse path, re-verifies the execution session through a `before_agent_start` lifecycle context that omits `switchSession()` exactly as real pi lifecycle events do, and completes the reused run. Asserts the persisted session context still exposes `switchSession()` after the lifecycle re-verification, closure restores the original `base-path` session through the command context captured at dispatch, the worktree plus branch are deleted, the workflow reaches `change ➔ done`, and no `requires ctx.switchSession()` diagnostic surfaces. Reproduces the closure failure observed when the reuse activation branch persisted the non-command lifecycle context over the only command-capable context available at settlement. Runtime is dominated by temporary git worktree setup. Side effects are limited to temporary repository mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after closure assertions complete.
 * @throws {AssertionError} Throws when the lifecycle re-verification clobbers the persisted command context, closure fails with the switchSession diagnostic, or the workflow parks in `error`.
 * @satisfies REQ-276, REQ-279, REQ-826
 */
test("lifecycle before_agent_start re-verification preserves the reusable command context for reused-worktree closure", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    const originalSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(originalSessionFile, "");

    // Flow A parks the workflow in `error` while retaining the generated worktree.
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");

    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "failed.ts"), "export const FAILED = 1;\n", "utf8");
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(fs.existsSync(executionBasePath), true);

    // Flow B reuses the retained worktree exactly like the `/req-continue` recovery path.
    await pi.commands.get("req-change")!.handler("Continue the adjustment", ctx);
    assert.match(
      String(pi.sentUserMessages[pi.sentUserMessages.length - 1]?.content ?? ""),
      /reused the retained worktree-dir/,
    );

    // Real pi lifecycle contexts carry UI plus session-manager surfaces but omit
    // `switchSession()` (REQ-276); reuse activation must never persist one over the
    // command-capable context captured at dispatch.
    const lifecycleCtx: Record<string, unknown> = {
      cwd: ctx.cwd,
      sessionManager: ctx.sessionManager,
      ui: ctx.ui,
      getContextUsage: () => undefined,
    };
    await pi.emit("before_agent_start", {}, lifecycleCtx);
    const persistedAfterLifecycle = readPersistedPromptCommandSessionContext(executionSessionFile) as
      | { switchSession?: unknown }
      | undefined;
    assert.ok(persistedAfterLifecycle, "the dispatch command context must stay persisted");
    assert.equal(typeof persistedAfterLifecycle?.switchSession, "function");

    await pi.emit("agent_start", {}, lifecycleCtx);
    fs.writeFileSync(path.join(executionBasePath, "src", "reused.ts"), "export const REUSED = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const commit = spawnSync("git", ["commit", "-m", "reused worktree change"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(commit.status, 0, commit.stderr);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, lifecycleCtx);
    await pi.emit("agent_settled", {}, lifecycleCtx);

    // Closure restores the original base-path session through the persisted command
    // context instead of failing with the switchSession diagnostic.
    assert.equal(process.cwd(), projectBase);
    assert.equal(ctx.cwd, projectBase);
    assert.equal(ctx.sessionManager.getSessionFile(), originalSessionFile);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ done<\/warning>/,
    );
    assert.ok(
      !ctx.__state.notifications.some((entry: { message: string }) =>
        /requires ctx\.switchSession\(\)/.test(entry.message)),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies closure-failure termination prints the retained final-output report notification before the terminal diagnostic.
 * @details Runs one worktree-backed `req-change` flow that parks in `error` with the worktree retained, dispatches a second `req-change` through the reuse path whose agent output carries one valid `result` `ok` final-output JSON, then forces the settlement base-path restoration to fail through a throwing `switchSession` replacement. Asserts settlement captured the parsed final-output report, the context-retention notification carrying the `Change applied cleanly.` report section plus the `Context retained.` sentence is emitted, the terminal error diagnostic carrying the restoration failure is emitted, the retention notification positions strictly before the diagnostic, the workflow parks in `error`, and the worktree stays retained for `/req-wtd` recovery. Reproduces the observed missing report printout when a completed reused run failed closure restoration. Runtime is dominated by temporary git worktree setup. Side effects are limited to temporary repository mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after notification-ordering assertions complete.
 * @throws {AssertionError} Throws when the report notification is dropped, arrives after the diagnostic, or the worktree is deleted despite the failed closure.
 * @satisfies REQ-712, REQ-719, REQ-209
 */
test("closure-failure termination prints the retained final-output report notification before the terminal diagnostic", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    // Flow A parks the workflow in `error` while retaining the generated worktree.
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";

    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "failed.ts"), "export const FAILED = 1;\n", "utf8");
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    // Flow B reuses the retained worktree and completes with a valid final-output
    // JSON report so settlement captures the parsed report for the retention printout.
    await pi.commands.get("req-change")!.handler("Continue the adjustment", ctx);
    assert.match(
      String(pi.sentUserMessages[pi.sentUserMessages.length - 1]?.content ?? ""),
      /reused the retained worktree-dir/,
    );
    await pi.emit("agent_start", {}, ctx);
    fs.writeFileSync(path.join(executionBasePath, "src", "reused.ts"), "export const REUSED = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const commit = spawnSync("git", ["commit", "-m", "reused worktree change"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(commit.status, 0, commit.stderr);
    await pi.emit("agent_end", {
      messages: [{
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: JSON.stringify({
            result: "ok",
            summary: "Change applied cleanly.",
            next_commands: [{ command: "/req-analyze", text: "Inspect the applied change" }],
          }),
        }],
      }],
    }, ctx);

    // Force the closure base-path restoration to fail deterministically so the
    // settlement finalization reports a cleanup failure for the completed run.
    ctx.switchSession = async () => {
      throw new Error("Simulated stale command context during restoration.");
    };
    await pi.emit("agent_settled", {}, ctx);

    const retentionIndex = ctx.__state.notifications.findIndex((entry: { message: string }) =>
      entry.message.includes("Context retained."));
    const failureIndex = ctx.__state.notifications.findIndex((entry: { message: string }) =>
      entry.message.includes("Simulated stale command context during restoration."));
    // REQ-712: the parsed final-output report notification is emitted for the terminal
    // completed outcome even when closure failed.
    assert.notEqual(retentionIndex, -1);
    assert.ok(ctx.__state.notifications[retentionIndex]?.message.includes("Change applied cleanly."));
    assert.ok(ctx.__state.notifications[retentionIndex]?.message.includes("/req-continue 1"));
    // REQ-719: the terminal error diagnostic positions after the report printout.
    assert.notEqual(failureIndex, -1);
    assert.ok(retentionIndex < failureIndex);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><error>/,
    );
    // REQ-209: the failed closure retains the worktree for `/req-wtd` recovery.
    assert.equal(fs.existsSync(executionBasePath), true);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies failing `req-wtd` surfaces restoration errors without starting new worktree or LLM execution.
 * @details Starts one worktree-backed `req-change` run until the fake command context remains attached to the execution worktree, forces the subsequent base-path restoration switch to return `cancelled`, invokes `req-wtd` from that non-`idle` state, and verifies the command reports the restoration failure, leaves the generated worktree plus branch in place for manual recovery, sends no additional LLM prompt, and transitions workflow state to `error`. Runtime is dominated by temporary git worktree setup. Side effects are limited to temporary repository mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after failure-path assertions complete.
 * @throws {AssertionError} Throws when `req-wtd` hides restoration failures, creates new cleanup artifacts, or clears the generated worktree plus branch despite the failed restore.
 * @satisfies TST-260
 */
test("req-wtd surfaces restoration failures and transitions workflow state to error", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);

    await pi.emit("session_start", { reason: "startup" }, ctx);
    const originalSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(originalSessionFile, "");

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    const sentMessageCountBeforeReset = pi.sentUserMessages.length;
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";

    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ running<\/warning>/,
    );

    ctx.switchSession = async (_sessionPath: string) => ({ cancelled: true });

    await assert.rejects(
      pi.commands.get("req-wtd")!.handler("", ctx),
      /Session switch cancelled/,
    );

    assert.equal(pi.sentUserMessages.length, sentMessageCountBeforeReset);
    assert.equal(ctx.cwd, executionBasePath);
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(fs.existsSync(executionBasePath), true);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(
      ctx.__state.notifications.some((entry: { message: string; level: string }) => /Session switch cancelled/.test(entry.message)),
    );
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "wtd",
        basePath: buildExpectedFakeBasePath(executionBasePath),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies req commands auto-recover terminal `error` and `warning` workflow states and continue execution.
 * @details Parks one non-worktree `req-change` flow in `error` through a `result` "error" final output, then invokes `req-references` and asserts the auto-reset info notification, the `idle` recovery, and the completed `references ➔ done` transition instead of a busy-state rejection. Seeds one persisted terminal `warning` state on a fresh controller and asserts a bundled prompt command auto-recovers it to `idle` before dispatching its prompt. Runtime is dominated by temporary project setup plus fake lifecycle dispatch. Side effects are limited to temporary filesystem mutation, temporary repository mutation, and fake UI notifications.
 * @return {Promise<void>} Promise resolved after auto-recovery assertions complete.
 * @throws {AssertionError} Throws when a terminal `error` or `warning` state rejects the next command, skips the auto-reset notification, or skips the `idle` recovery.
 * @satisfies REQ-224, REQ-824, REQ-636, TST-262
 */
test("req commands auto-recover terminal error and warning workflow states to idle and continue execution", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_ENABLED: "disable" });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    // Park one terminal `error` state through a non-worktree `result` "error" flow.
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: JSON.stringify({ result: "error", summary: "Flow failed.", next_commands: [] }),
        }],
      }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.match(ctx.__state.statuses.get("pi-usereq") ?? "", /<accent>status:<\/accent><error>/);

    // REQ-224: `req-references` auto-recovers the `error` park and completes instead of
    // rejecting the non-startable state.
    await pi.commands.get("req-references")!.handler("", ctx);
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) =>
      entry.level === "info" && /Auto-reset: recovered the error workflow state/.test(entry.message)));
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>references ➔ done<\/warning>/,
    );

    // REQ-224: a seeded terminal `warning` state auto-recovers through the persisted
    // terminal-state resynchronization before a bundled prompt command continues.
    const warningPi = createFakePi();
    piUsereqExtension(warningPi);
    const warningCtx = createFakeCtx(projectBase);
    await warningPi.emit("session_start", { reason: "startup" }, warningCtx);
    writePersistedPromptCommandRuntimeState({
      workflowState: "warning",
      workflowRequest: "change",
      pendingPromptRequest: undefined,
      activePromptRequest: undefined,
    });
    await warningPi.commands.get("req-analyze")!.handler("Inspect src", warningCtx);
    assert.ok(warningCtx.__state.notifications.some((entry: { message: string; level: string }) =>
      entry.level === "info" && /Auto-reset: recovered the warning workflow state/.test(entry.message)));
    assert.match(
      warningCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>analyze ➔ running<\/warning>/,
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies command-side failure after worktree reuse retains the reused worktree and the anchored session.
 * @details Parks one worktree-backed `req-change` flow in `error` with the worktree and execution session retained, corrupts the retained execution-session header cwd to a nested path inside the worktree, seeds one captured Next-Workflow entry, and dispatches a second `req-change` whose reused activation verification fails. Asserts the auto-reset info notification, the retained worktree plus branch, the unchanged execution session with the client still anchored on the reused worktree, the preserved captured Next-Workflow array, the `error` park, and no additional LLM prompt. Runtime is dominated by temporary git worktree setup. Side effects are limited to temporary repository mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after retained-worktree assertions complete.
 * @throws {AssertionError} Throws when the reused command deletes the retained worktree, relocates the session, or drops the captured Next-Workflow array.
 * @satisfies REQ-828, REQ-670, REQ-775, TST-266
 */
test("command-side failure after worktree reuse retains the reused worktree and anchored session", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    // Flow A parks the workflow in `error` while retaining the generated worktree.
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const firstPromptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = firstPromptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, firstPromptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.match(ctx.__state.statuses.get("pi-usereq") ?? "", /<accent>status:<\/accent><error>/);

    // REQ-670/REQ-775: the captured follow-up commands must survive the failed reused run.
    captureTestNextWorkflowCommands([
      { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
    ]);
    assert.equal(getNextWorkflowCommands().length, 1);

    // Corrupt the retained execution-session header cwd to a nested path inside the
    // worktree so the reused activation verification fails while the session stays
    // usable for bootstrap (the header cwd still resolves inside the worktree).
    fs.mkdirSync(path.join(executionBasePath, "nested"), { recursive: true });
    const executionSessionLines = fs.readFileSync(executionSessionFile, "utf8").split(/\r?\n/);
    const executionSessionHeader = JSON.parse(executionSessionLines[0]) as Record<string, unknown>;
    executionSessionHeader.cwd = path.join(executionBasePath, "nested");
    executionSessionLines[0] = JSON.stringify(executionSessionHeader);
    fs.writeFileSync(executionSessionFile, executionSessionLines.join("\n"), "utf8");

    const sentMessageCountBeforeReuse = pi.sentUserMessages.length;
    await assert.rejects(
      pi.commands.get("req-change")!.handler("Continue the adjustment", ctx),
      /Prompt execution activation expected session/,
    );

    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) =>
      entry.level === "info" && /Auto-reset: recovered the error workflow state/.test(entry.message)));
    // REQ-828: the reused worktree, branch, and anchored session stay retained.
    assert.equal(pi.sentUserMessages.length, sentMessageCountBeforeReuse);
    assert.equal(fs.existsSync(executionBasePath), true);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(ctx.sessionManager.getSessionFile(), executionSessionFile);
    assert.equal(ctx.cwd, executionBasePath);
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(getNextWorkflowCommands().length, 1);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><error>/,
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `req-wtd` removes only the current worktree and keeps sibling generated worktrees.
 * @details Prepares one fixture repository with two generated worktrees plus branches, anchors the fake pi CLI context and host process inside the first worktree, invokes `req-wtd`, and verifies the command returns the client to the repository main branch and force-removes only the anchored worktree plus its branch while the sibling generated worktree and branch stay untouched. Runtime is dominated by temporary git setup plus cleanup. Side effects are limited to temporary repository mutation, process cwd mutation, and fake UI notifications.
 * @return {Promise<void>} Promise resolved after target-scoping assertions complete.
 * @throws {AssertionError} Throws when `req-wtd` removes the sibling generated worktree or branch, fails to restore the main branch, or reports a failed disposal.
 * @satisfies TST-259, REQ-822, REQ-309, REQ-310
 */
test("req-wtd removes only the current worktree and keeps sibling generated worktrees", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const parentPath = path.resolve(projectBase, "..");
  const projectName = path.basename(projectBase);
  const currentBranchName = `PI-useReq-${projectName}-master-20260923165510`;
  const siblingBranchName = `PI-useReq-${projectName}-master-20260923165520`;
  const currentWorktreeRoot = path.join(parentPath, currentBranchName);
  const siblingWorktreeRoot = path.join(parentPath, siblingBranchName);
  try {
    const currentWorktreeAdd = spawnSync(
      "git",
      ["worktree", "add", currentWorktreeRoot, "-b", currentBranchName],
      { cwd: projectBase, encoding: "utf8" },
    );
    assert.equal(currentWorktreeAdd.status, 0, currentWorktreeAdd.stderr);
    const siblingWorktreeAdd = spawnSync(
      "git",
      ["worktree", "add", siblingWorktreeRoot, "-b", siblingBranchName],
      { cwd: projectBase, encoding: "utf8" },
    );
    assert.equal(siblingWorktreeAdd.status, 0, siblingWorktreeAdd.stderr);

    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(currentWorktreeRoot);
    process.chdir(currentWorktreeRoot);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-wtd")!.handler("", ctx);

    assert.equal(pi.sentUserMessages.length, 0);
    assert.equal(fs.existsSync(currentWorktreeRoot), false);
    assert.equal(fs.existsSync(siblingWorktreeRoot), true);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${currentBranchName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      1,
    );
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${siblingBranchName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(
      spawnSync("git", ["branch", "--show-current"], { cwd: projectBase, encoding: "utf8" }).stdout.trim(),
      "master",
    );
    assert.equal(
      spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: projectBase, encoding: "utf8" }).stdout
        .includes(path.resolve(currentWorktreeRoot)),
      false,
    );
    assert.equal(
      spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: projectBase, encoding: "utf8" }).stdout
        .includes(path.resolve(siblingWorktreeRoot)),
      true,
    );
    assert.equal(path.resolve(process.cwd()), path.resolve(projectBase));
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /SUCCESS: req-wtd/.test(entry.message)));
    assert.ok(!ctx.__state.notifications.some((entry: { message: string; level: string }) => entry.level === "error"));
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "idle",
        workflowRequest: "wtd",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(currentWorktreeRoot, { recursive: true, force: true });
    fs.rmSync(siblingWorktreeRoot, { recursive: true, force: true });
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `req-wtd` cleans the generated worktree when invoked from inside it.
 * @details Prepares one fixture repository with one generated worktree plus branch, chdirs the host process into that worktree, invokes `req-wtd` without any persisted prompt state, and verifies plan resolution resolves that current worktree as the single target so the generated worktree and branch are force-removed, the deleted live cwd is restored to the main base path, and a success notification is emitted without error leftovers. Runtime is dominated by temporary git setup plus cleanup. Side effects are limited to temporary repository mutation, process cwd mutation, and fake UI notifications.
 * @return {Promise<void>} Promise resolved after main-repository normalization assertions complete.
 * @throws {AssertionError} Throws when `req-wtd` leaves generated worktree artifacts behind, fails to restore the live cwd, or reports a failed reset.
 * @satisfies TST-259
 */
test("req-wtd removes the generated worktree when invoked from inside it", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const parentPath = path.resolve(projectBase, "..");
  const projectName = path.basename(projectBase);
  const generatedBranchName = `PI-useReq-${projectName}-master-20260923165519`;
  const worktreeRoot = path.join(parentPath, generatedBranchName);
  try {
    const worktreeAdd = spawnSync(
      "git",
      ["worktree", "add", worktreeRoot, "-b", generatedBranchName],
      { cwd: projectBase, encoding: "utf8" },
    );
    assert.equal(worktreeAdd.status, 0, worktreeAdd.stderr);

    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(worktreeRoot);
    process.chdir(worktreeRoot);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-wtd")!.handler("", ctx);

    assert.equal(pi.sentUserMessages.length, 0);
    assert.equal(fs.existsSync(worktreeRoot), false);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${generatedBranchName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      1,
    );
    assert.equal(
      spawnSync("git", ["worktree", "list", "--porcelain"], { cwd: projectBase, encoding: "utf8" }).stdout
        .includes(path.resolve(worktreeRoot)),
      false,
    );
    assert.equal(path.resolve(process.cwd()), path.resolve(projectBase));
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /SUCCESS: req-wtd/.test(entry.message)));
    assert.ok(!ctx.__state.notifications.some((entry: { message: string; level: string }) => entry.level === "error"));
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "idle",
        workflowRequest: "wtd",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(worktreeRoot, { recursive: true, force: true });
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Builds one pi-faithful command context bound to one shared session state.
 * @details Mirrors the read-only pi client contract from `pi.dev-src`: `cwd` is a getter-only
 * accessor returning the live session cwd, `switchSession(...)` swaps the shared session anchor,
 * invalidates the calling context with the documented stale-extension-context error, and exposes
 * one fresh replacement context through the `withSession` callback. The builder isolates the
 * defect where `Reflect.set(ctx, "cwd", ...)` silently fails on real pi getter-only contexts.
 * Runtime is O(1) per context build plus one session-file header read per switch. Side effects
 * include session-state mutation, host-process cwd mutation, and shared UI-state mutation.
 * @param[in] sessionState {{ cwd: string; sessionFile: string }} Shared mutable session anchor.
 * @param[in] sessionDir {string} Session directory exposed through the session manager.
 * @param[in,out] uiState {{ notifications: Array<{ message: string; level: string }>; statuses: Map<string, string> }} Shared UI recording surface.
 * @return {any} Fresh live command context whose `cwd` accessor reads the shared session state.
 */
function createPiFaithfulCommandContext(
  sessionState: { cwd: string; sessionFile: string },
  sessionDir: string,
  uiState: { notifications: Array<{ message: string; level: string }>; statuses: Map<string, string> },
): any {
  const staleMessage = "This extension ctx is stale after session replacement or reload. Do not use a captured pi or command ctx after ctx.newSession(), ctx.fork(), ctx.switchSession(), or ctx.reload().";
  const context: any = {
    get cwd(): string {
      if (!context.__piUsereqLive) {
        throw new Error(staleMessage);
      }
      return sessionState.cwd;
    },
    get model(): undefined {
      if (!context.__piUsereqLive) {
        throw new Error(staleMessage);
      }
      return undefined;
    },
    get thinkingLevel(): undefined {
      if (!context.__piUsereqLive) {
        throw new Error(staleMessage);
      }
      return undefined;
    },
    __piUsereqLive: true,
    sessionManager: {
      getCwd(): string {
        return sessionState.cwd;
      },
      getSessionDir(): string {
        return sessionDir;
      },
      getSessionFile(): string {
        return sessionState.sessionFile;
      },
    },
    getContextUsage(): undefined {
      if (!context.__piUsereqLive) {
        throw new Error(staleMessage);
      }
      return undefined;
    },
    async switchSession(sessionPath: string, options?: { withSession?: (ctx: unknown) => Promise<void> }) {
      if (!context.__piUsereqLive) {
        throw new Error(staleMessage);
      }
      sessionState.sessionFile = path.resolve(sessionPath);
      sessionState.cwd = readFakeSessionFileCwd(sessionState.sessionFile, sessionState.cwd);
      process.chdir(sessionState.cwd);
      context.__piUsereqLive = false;
      const replacement = createPiFaithfulCommandContext(sessionState, sessionDir, uiState);
      if (options?.withSession) {
        await options.withSession(replacement);
      }
      return { cancelled: false };
    },
    ui: {
      theme: {
        fg: (color: string, text: string) => formatFakeThemeForeground(color, text),
        bgFromFg: (color: string, text: string) => formatFakeThemeBackgroundFromForeground(color, text),
        bold: (text: string) => `<bold>${text}</bold>`,
      },
      notify(message: string, level: string = "info") {
        uiState.notifications.push({ message, level });
      },
      setStatus(key: string, value?: string) {
        if (value === undefined) {
          uiState.statuses.delete(key);
        } else {
          uiState.statuses.set(key, value);
        }
      },
    },
  };
  return context;
}

/**
 * @brief Verifies `req-wtd` re-anchors the live pi session when the reserved base session was never persisted.
 * @details Prepares one fixture repository with one generated worktree plus branch, binds one pi-faithful
 * command context (getter-only `cwd` accessor, stale-after-switch semantics matching `pi.dev-src`) to one
 * worktree-bound session whose header links a reserved original base session file that was never flushed
 * to disk, invokes `req-wtd` without any persisted prompt state, and verifies the command materializes
 * the reserved base session, switches the live session onto the main base path before any worktree
 * directory is removed, force-removes the generated worktree plus branch, and renders the final status
 * branch from the main repository instead of the deleted worktree path. Runtime is dominated by
 * temporary git worktree setup. Side effects are limited to temporary repository mutation, session-file
 * writes under one temporary session directory, process cwd mutation, and shared UI notifications.
 * @return {Promise<void>} Promise resolved after session-re-anchor assertions complete.
 * @throws {AssertionError} Throws when `req-wtd` deletes the anchoring worktree before re-anchoring
 * the session, fails to materialize the reserved base session, or renders `branch:unknown`.
 * @satisfies TST-259
 */
test("req-wtd re-anchors the live session when the reserved base session was never persisted", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const parentPath = path.resolve(projectBase, "..");
  const projectName = path.basename(projectBase);
  const generatedBranchName = `PI-useReq-${projectName}-master-20260923165521`;
  const worktreeRoot = path.join(parentPath, generatedBranchName);
  const sessionDir = path.join(
    os.tmpdir(),
    `pi-usereq-test-sessions-reanchor-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  );
  const reservedOriginalSessionFile = path.join(sessionDir, "reserved-original-session.jsonl");
  const worktreeSessionFile = path.join(sessionDir, "worktree-execution-session.jsonl");
  try {
    const worktreeAdd = spawnSync(
      "git",
      ["worktree", "add", worktreeRoot, "-b", generatedBranchName],
      { cwd: projectBase, encoding: "utf8" },
    );
    assert.equal(worktreeAdd.status, 0, worktreeAdd.stderr);

    fs.mkdirSync(sessionDir, { recursive: true });
    fs.writeFileSync(
      worktreeSessionFile,
      `${JSON.stringify({
        type: "session",
        version: 3,
        id: "worktree-execution-session",
        timestamp: new Date(0).toISOString(),
        cwd: worktreeRoot,
        parentSession: reservedOriginalSessionFile,
      })}\n`,
      "utf8",
    );

    const pi = createFakePi();
    piUsereqExtension(pi);
    clearPersistedPromptCommandRuntimeState();
    const sessionState = { cwd: worktreeRoot, sessionFile: worktreeSessionFile };
    const uiState = {
      notifications: [] as Array<{ message: string; level: string }>,
      statuses: new Map<string, string>(),
    };
    const ctx = createPiFaithfulCommandContext(sessionState, sessionDir, uiState);

    await pi.emit("session_start", { reason: "startup" }, ctx);
    assert.equal(fs.existsSync(reservedOriginalSessionFile), false);

    await pi.commands.get("req-wtd")!.handler("", ctx);

    const mainBranchName = spawnSync("git", ["branch", "--show-current"], {
      cwd: projectBase,
      encoding: "utf8",
    }).stdout.trim();
    assert.notEqual(mainBranchName, "");

    assert.equal(sessionState.cwd, projectBase);
    assert.equal(fs.existsSync(reservedOriginalSessionFile), true);
    assert.equal(
      readFakeSessionFileCwd(reservedOriginalSessionFile, ""),
      projectBase,
    );
    assert.equal(fs.existsSync(worktreeRoot), false);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${generatedBranchName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      1,
    );
    assert.equal(path.resolve(process.cwd()), path.resolve(projectBase));
    assert.ok(uiState.notifications.some((entry: { message: string; level: string }) => /SUCCESS: req-wtd/.test(entry.message)));
    assert.ok(!uiState.notifications.some((entry: { message: string; level: string }) => entry.level === "error"));
    const finalStatusText = uiState.statuses.get("pi-usereq") ?? "";
    assert.doesNotMatch(finalStatusText, /branch:⎇ unknown/);
    assert.match(
      finalStatusText,
      new RegExp(`branch:<\\/accent><warning>⎇ ${mainBranchName}<\\/warning>`),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(worktreeRoot, { recursive: true, force: true });
    fs.rmSync(projectBase, { recursive: true, force: true });
    fs.rmSync(sessionDir, { recursive: true, force: true });
  }
});

test("prompt commands skip worktree creation when auto git commit is disabled", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  try {
    writeProjectConfigOverrides(projectBase, {
      AUTO_GIT_COMMIT: "disable",
      GIT_WORKTREE_ENABLED: "enable",
    });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const command = pi.commands.get("req-change");
    assert.ok(command);
    const ctx = createFakeCtx(projectBase);

    await command!.handler("Adjust docs", ctx);

    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const expectedBasePath = buildExpectedFakeBasePath(projectBase).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    assert.doesNotMatch(promptText, /created worktree/);
    assert.match(
      promptText,
      new RegExp(`worktree orchestration is disabled and context-path remains \`${expectedBasePath}\``),
    );
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("prompt commands capture checking before handoff and running at prompt injection", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  let checkingStatus = "";
  let handoffStatus = "";
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    const originalSendUserMessage = pi.sendUserMessage.bind(pi);
    pi.sendUserMessage = (content: unknown, options?: unknown) => {
      handoffStatus = ctx.__state.statuses.get("pi-usereq") ?? "";
      originalSendUserMessage(content, options);
    };
    setPromptCommandPostCreateHookForTests(() => {
      checkingStatus = ctx.__state.statuses.get("pi-usereq") ?? "";
    });

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";
    assert.equal(
      checkingStatus,
      buildExpectedFakeStatusText({
        workflowState: "checking",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
    assert.equal(
      handoffStatus,
      buildExpectedFakeStatusText({
        workflowState: "checking",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(executionBasePath),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "running",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(executionBasePath),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
  } finally {
    setPromptCommandPostCreateHookForTests(undefined);
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies every req command rejects in-flight workflow state and transitions to `error`.
 * @details Starts one no-worktree `req-change` run until workflow state becomes `running`, invokes `req-analyze` while orchestration remains active, and verifies the handler rejects with a deterministic diagnostic, emits one error notification, sends no additional LLM prompt, and parks the shared workflow state in `error` while preserving prompt metadata so `agent_end` still completes the active flow. Runs one further `req-change` flow from the restored `done` state and verifies `req-references` rejects the same in-flight gate, then completes the second flow back to `done`. Runtime is dominated by temporary project setup plus fake lifecycle dispatch. Side effects are limited to temporary filesystem mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after rejection-path assertions complete.
 * @throws {AssertionError} Throws when a busy req command starts new orchestration, skips the error transition, or prevents the active no-worktree prompt from returning to `done`.
 * @satisfies TST-068, REQ-823
 */
test("req commands reject in-flight workflow state and transition to error", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_ENABLED: "disable" });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "running",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );

    await assert.rejects(
      pi.commands.get("req-analyze")!.handler("Inspect src/index.ts", ctx),
      /expected idle/,
    );
    assert.equal(pi.sentUserMessages.length, 1);
    assert.equal(
      ctx.__state.notifications.filter((entry: { message: string; level: string }) => /expected idle/.test(entry.message)).length,
      1,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ running<\/warning>/,
    );
    // A 3rd concurrent command is also rejected while active owner remains live in `running` (REQ-823).
    await assert.rejects(
      pi.commands.get("req-check")!.handler("", ctx),
      /expected idle/,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ running<\/warning>/,
    );
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );

    // A second in-flight flow rejects the non-prompt `req-references` gate the same way.
    await pi.commands.get("req-change")!.handler("Adjust docs again", ctx);
    assert.equal(pi.sentUserMessages.length, 2);
    await assert.rejects(
      pi.commands.get("req-references")!.handler("", ctx),
      /expected idle/,
    );
    assert.equal(pi.sentUserMessages.length, 2);
    assert.equal(
      ctx.__state.notifications.filter((entry: { message: string; level: string }) => /expected idle/.test(entry.message)).length,
      3,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ running<\/warning>/,
    );

    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies a worktree-backed prompt still finalizes after a busy req-command rejection moves workflow state to `error`.
 * @details Starts one worktree-backed `req-change` run until the fake command context remains attached to the execution worktree with workflow state `running`, invokes `req-analyze` while the active run is still in progress so the busy-command guard forces workflow state to `error`, then emits the matched lifecycle completion and verifies `base-path` restoration, worktree plus branch deletion, unchanged prompt count, and final workflow state `idle`. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after finalization-path assertions complete.
 * @throws {AssertionError} Throws when busy-command rejection orphaned the successful worktree-backed run or prevented cleanup.
 * @satisfies TST-068, TST-082
 */
test("worktree-backed prompt finalization still succeeds after a busy-command rejection", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);

    await pi.emit("session_start", { reason: "startup" }, ctx);
    const originalSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(originalSessionFile, "");

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    const sentMessageCount = pi.sentUserMessages.length;
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";

    assert.equal(ctx.cwd, executionBasePath);
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(fs.existsSync(executionBasePath), true);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "running",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(executionBasePath),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );

    await assert.rejects(
      pi.commands.get("req-analyze")!.handler("Inspect src/index.ts", ctx),
      /expected idle/,
    );
    assert.equal(pi.sentUserMessages.length, sentMessageCount);
    assert.equal(
      ctx.__state.notifications.filter((entry: { message: string; level: string }) => /expected idle/.test(entry.message)).length,
      1,
    );
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "running",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(executionBasePath),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(ctx.cwd, projectBase);
    assert.equal(process.cwd(), projectBase);
    assert.equal(ctx.sessionManager.getSessionFile(), originalSessionFile);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(
      spawnSync("git", ["status", "--porcelain"], {
        cwd: projectBase,
        encoding: "utf8",
      }).stdout.trim(),
      "",
    );
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies request-token status rendering and the `done` terminal default across consecutive orchestrations.
 * @details Starts from the request-less bootstrap `idle` state, runs one completed non-worktree orchestration, asserts the rendered `<request> ➔ <state>` value for the running and `done` states, then starts a second orchestration directly from `done` and asserts the `done` -> `running` transition renders the new request token. Runtime is dominated by temporary project setup plus fake lifecycle dispatch. Side effects are limited to temporary filesystem mutation and in-memory status capture.
 * @return {Promise<void>} Promise resolved after status-value assertions complete.
 * @throws {AssertionError} Throws when the status value omits the request token, stays `idle` after completion, or blocks a `done` -> `running` start.
 * @satisfies REQ-630, REQ-632, REQ-633, REQ-634, REQ-638, TST-206
 */
test("workflow status renders request tokens and the done terminal default", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const originalDateNow = Date.now;
  // The elapsed timers measure orchestration wall time, so freeze the clock to keep the
  // rendered `M:SS` values deterministic across real git validation latency.
  Date.now = () => 0;
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_ENABLED: "disable" });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>idle<\/warning>/,
    );

    await pi.commands.get("req-analyze")!.handler("Inspect src", ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "running",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "running",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );

    await pi.emit("session_start", { reason: "new" }, ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
    await pi.emit("session_start", { reason: "reload" }, ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>idle<\/warning>/,
    );
  } finally {
    Date.now = originalDateNow;
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("prompt commands abort when git validation fails", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    fs.writeFileSync(path.join(projectBase, "DIRTY.txt"), "dirty\n", "utf8");
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await assert.rejects(
      pi.commands.get("req-analyze")!.handler("Inspect src/index.ts", ctx),
      /ERROR: Git status unclear!/,
    );
    assert.equal(pi.sentUserMessages.length, 0);
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /ERROR: Git status unclear!/.test(entry.message)));
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(projectBase),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("prompt commands enforce the documented required-doc matrix", async () => {
  clearPersistedPromptCommandRuntimeState();
  const { projectBase } = initFixtureRepo({
    fixtures: [],
    docs: {
      "REQUIREMENTS.md": "# Requirements\n",
    },
  });
  const previousCwd = process.cwd();
  try {
    const worktreeParentPath = path.dirname(projectBase);
    const initialEntries = new Set(fs.readdirSync(worktreeParentPath));
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);

    await assert.rejects(
      pi.commands.get("req-change")!.handler("Adjust docs", ctx),
      /WORKFLOW\.md/,
    );
    const createdWorktreeEntries = fs.readdirSync(worktreeParentPath)
      .filter((entry) => !initialEntries.has(entry))
      .filter((entry) => entry.startsWith(`PI-useReq-${path.basename(projectBase)}-`));
    assert.equal(pi.sentUserMessages.length, 0);
    assert.deepEqual(createdWorktreeEntries, []);
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /WORKFLOW\.md/.test(entry.message)));
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-enabled prompt commands merge successful runs, restore base-path, and delete the worktree", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    const recordedStatuses: string[] = [];
    const originalSetStatus = ctx.ui.setStatus.bind(ctx.ui);
    ctx.ui.setStatus = (key: string, value?: string) => {
      if (key === "pi-usereq" && value !== undefined) {
        recordedStatuses.push(value);
      }
      originalSetStatus(key, value);
    };
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const originalBranchName = buildExpectedFakeBranchValue(projectBase).replace(/^⎇ /, "");
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    assert.match(worktreeName, /^PI-useReq-/);
    assert.ok(fs.existsSync(executionBasePath));
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(ctx.cwd, executionBasePath);
    assert.ok(recordedStatuses.some((status) => /<accent>status:<\/accent><warning>change ➔ running<\/warning>/.test(status)));
    assert.ok(recordedStatuses.some((status) => status.includes(`${formatFakeThemeForeground("accent", "branch:")}${formatFakeThemeForeground("warning", `⎇ ${worktreeName}`)}`)));

    await pi.emit("before_agent_start", {}, ctx);
    assert.equal(process.cwd(), executionBasePath);
    const filesTokensTool = pi.tools.find((candidate: RegisteredTool) => candidate.name === "req-files-tokens");
    assert.ok(filesTokensTool?.execute, "missing req-files-tokens execute handler");
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "tool-relative.ts"), "export const TOOL_RELATIVE = 1;\n", "utf8");
    const toolResult = await filesTokensTool.execute!("tool-call-id", { files: ["src/tool-relative.ts"] }, undefined, undefined, ctx) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    assert.match(toolResult.content?.[0]?.text ?? "", /tool-relative\.ts/);
    fs.rmSync(path.join(executionBasePath, "src", "tool-relative.ts"), { force: true });
    await pi.emit("agent_start", {}, ctx);
    fs.writeFileSync(path.join(executionBasePath, "src", "orchestrated.ts"), "export const ORCHESTRATED = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/orchestrated.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const commit = spawnSync("git", ["commit", "-m", "worktree change"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(commit.status, 0, commit.stderr);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(ctx.cwd, projectBase);
    assert.ok(fs.existsSync(path.join(projectBase, "src", "orchestrated.ts")));
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(ctx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
    assert.ok(recordedStatuses.some((status) => /<accent>status:<\/accent><warning>change ➔ merging<\/warning>/.test(status)));
    assert.ok(recordedStatuses.some((status) => status.includes(`${formatFakeThemeForeground("accent", "branch:")}${formatFakeThemeForeground("warning", `⎇ ${originalBranchName}`)}`)));
    const finalStatus = ctx.__state.statuses.get("pi-usereq") ?? "";
    assert.match(finalStatus, /<accent>status:<\/accent><warning>change ➔ done<\/warning>/);
    assert.ok(finalStatus.includes(`${formatFakeThemeForeground("accent", "branch:")}${formatFakeThemeForeground("warning", `⎇ ${originalBranchName}`)}`));
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies successful closure stashes tracked `base-path` changes before merge and restores them afterward.
 * @details Creates tracked `base-path` files, dirties one in the index and one in the worktree after worktree handoff, commits a worktree change, and proves prompt finalization runs `git stash`/merge/`git stash pop` semantics by merging successfully, restoring the local `base-path` changes, deleting the worktree, and surfacing a warning-only notification about the dirty restored base path.
 * @return {Promise<void>} Promise resolved after stash-assisted merge assertions complete.
 * @throws {AssertionError} Throws when finalization drops local `base-path` changes, skips the merge, or reports an error instead of a warning.
 * @satisfies REQ-208, REQ-291, REQ-292
 */
test("worktree-backed successful closure stashes tracked base-path changes, merges, restores changes, and warns about dirty base-path", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const stagedBasePath = path.join(projectBase, "staged-base.txt");
    const worktreeBasePath = path.join(projectBase, "worktree-base.txt");
    fs.writeFileSync(stagedBasePath, "staged base clean\n", "utf8");
    fs.writeFileSync(worktreeBasePath, "worktree base clean\n", "utf8");
    assert.equal(
      spawnSync("git", ["add", "staged-base.txt", "worktree-base.txt"], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    const baseCommit = spawnSync("git", ["commit", "-m", "tracked base files"], {
      cwd: projectBase,
      encoding: "utf8",
    });
    assert.equal(baseCommit.status, 0, baseCommit.stderr);

    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "stash-assisted.ts"), "export const STASH_ASSISTED = 1;\n", "utf8");
    assert.equal(
      spawnSync("git", ["add", "src/stash-assisted.ts"], {
        cwd: executionBasePath,
        encoding: "utf8",
      }).status,
      0,
    );
    const worktreeCommit = spawnSync("git", ["commit", "-m", "stash assisted change"], {
      cwd: executionBasePath,
      encoding: "utf8",
    });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    fs.writeFileSync(stagedBasePath, "staged base dirty\n", "utf8");
    assert.equal(
      spawnSync("git", ["add", "staged-base.txt"], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    fs.writeFileSync(worktreeBasePath, "worktree base dirty\n", "utf8");

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    const statusResult = spawnSync("git", ["status", "--porcelain"], {
      cwd: projectBase,
      encoding: "utf8",
    });
    assert.equal(statusResult.status, 0, statusResult.stderr);
    assert.equal(process.cwd(), projectBase);
    assert.equal(ctx.cwd, projectBase);
    assert.ok(fs.existsSync(path.join(projectBase, "src", "stash-assisted.ts")));
    assert.equal(fs.readFileSync(stagedBasePath, "utf8"), "staged base dirty\n");
    assert.equal(fs.readFileSync(worktreeBasePath, "utf8"), "worktree base dirty\n");
    assert.match(statusResult.stdout, /staged-base\.txt/);
    assert.match(statusResult.stdout, /worktree-base\.txt/);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(ctx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
    assert.ok(
      ctx.__state.notifications.some(
        (entry: { message: string; level: string }) => entry.level === "info"
          && /WARNING: Restored base-path changes after merge; base-path is not clean\./.test(entry.message),
      ),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies stash-assisted closure merges the dirty base-path warning into the single report retention notification.
 * @details Mirrors the reported field incident: the agent terminates with one valid final-output JSON whose `result` is `ok` while tracked `base-path` changes exist and the worktree branch carries no commits (nothing to merge). The test proves the closure delivers exactly one `info` notification carrying both the parsed report printout and the `WARNING: Restored base-path changes after merge; base-path is not clean.` literal as its last line, and emits no standalone warning-only `info` notification, because the pi CLI renders info notifications through the collapsing status line in which a second back-to-back notification replaces the report printout and hides the agent final-output report. Runtime is dominated by temporary git worktree setup plus prompt finalization. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after merged-notification assertions complete.
 * @throws {AssertionError} Throws when the report printout and the warning are delivered as separate notifications or the closure retains the worktree.
 * @satisfies REQ-291, REQ-292, REQ-361, REQ-712, REQ-719, REQ-771
 */
test("stash-assisted closure merges the base-path warning into the report retention notification", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const stagedBasePath = path.join(projectBase, "staged-base.txt");
    const worktreeBasePath = path.join(projectBase, "worktree-base.txt");
    fs.writeFileSync(stagedBasePath, "staged base clean\n", "utf8");
    fs.writeFileSync(worktreeBasePath, "worktree base clean\n", "utf8");
    assert.equal(
      spawnSync("git", ["add", "staged-base.txt", "worktree-base.txt"], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    const baseCommit = spawnSync("git", ["commit", "-m", "tracked base files"], {
      cwd: projectBase,
      encoding: "utf8",
    });
    assert.equal(baseCommit.status, 0, baseCommit.stderr);

    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    fs.writeFileSync(stagedBasePath, "staged base dirty\n", "utf8");
    assert.equal(
      spawnSync("git", ["add", "staged-base.txt"], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    fs.writeFileSync(worktreeBasePath, "worktree base dirty\n", "utf8");

    await pi.emit("agent_end", {
      messages: [{
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "text", text: buildFinalOutputText("StashWarningReportBody") }],
      }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    const warningLiteral = "WARNING: Restored base-path changes after merge; base-path is not clean.";
    const infoNotifications = ctx.__state.notifications.filter(
      (entry: { message: string; level: string }) => entry.level === "info",
    );
    const mergedNotifications = infoNotifications.filter(
      (entry: { message: string }) => entry.message.includes("StashWarningReportBody") && entry.message.includes(warningLiteral),
    );
    assert.equal(mergedNotifications.length, 1);
    assert.ok(
      mergedNotifications[0]!.message.trimEnd().endsWith(warningLiteral),
      "the warning must be the last line of the merged report notification",
    );
    assert.equal(
      infoNotifications.some(
        (entry: { message: string }) => entry.message.includes(warningLiteral) && !entry.message.includes("StashWarningReportBody"),
      ),
      false,
      "the warning must not be delivered as a standalone notification that collapses the report printout",
    );
    assert.equal(ctx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);

    assert.equal(process.cwd(), projectBase);
    assert.equal(ctx.cwd, projectBase);
    assert.equal(fs.readFileSync(stagedBasePath, "utf8"), "staged base dirty\n");
    assert.equal(fs.readFileSync(worktreeBasePath, "utf8"), "worktree base dirty\n");
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies prompt-command bootstrap ignores stale deleted-worktree session metadata on later commands.
 * @details Simulates the `/tmp/debug.json` follow-up failure mode: one successful worktree-backed `req-change` run restores `base-path` and deletes its worktree, then a later `req-change` invocation receives a stale command context whose `cwd` and session getters still point at the removed execution worktree. The test proves command bootstrap MUST discard deleted-worktree cwd/session residue, prepare a fresh worktree with a new identifier, and complete the second successful run without reusing the removed execution path.
 * @return {Promise<void>} Promise resolved after two successful prompt-command runs complete.
 * @throws {AssertionError} Throws when the second command aborts with the canonical git-status preflight error or reuses the deleted worktree context.
 * @satisfies REQ-200, REQ-206, REQ-208, REQ-219, REQ-257
 */
test("prompt-command bootstrap ignores stale deleted-worktree session metadata on later commands", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const firstPromptText = String(pi.sentUserMessages[0]?.content ?? "");
    const firstWorktreeMatch = firstPromptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(firstWorktreeMatch, firstPromptText);
    const firstWorktreeName = firstWorktreeMatch?.[1] ?? "";
    const firstExecutionBasePath = firstWorktreeMatch?.[2] ?? "";
    const firstExecutionSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(firstExecutionSessionFile, "");

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(firstExecutionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(firstExecutionBasePath, "src", "bootstrap-first.ts"), "export const BOOTSTRAP_FIRST = 1;\n", "utf8");
    assert.equal(
      spawnSync("git", ["add", "src/bootstrap-first.ts"], {
        cwd: firstExecutionBasePath,
        encoding: "utf8",
      }).status,
      0,
    );
    const firstCommit = spawnSync("git", ["commit", "-m", "bootstrap first"], {
      cwd: firstExecutionBasePath,
      encoding: "utf8",
    });
    assert.equal(firstCommit.status, 0, firstCommit.stderr);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(ctx.cwd, projectBase);
    assert.equal(fs.existsSync(firstExecutionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${firstWorktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );

    ctx.cwd = firstExecutionBasePath;
    ctx.sessionManager.getCwd = () => firstExecutionBasePath;
    ctx.sessionManager.getSessionFile = () => firstExecutionSessionFile;
    ctx.sessionManager.getSessionDir = () => path.dirname(firstExecutionSessionFile);

    await pi.commands.get("req-change")!.handler("Adjust docs again", ctx);
    const secondPromptText = String(pi.sentUserMessages[1]?.content ?? "");
    const secondWorktreeMatch = secondPromptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(secondWorktreeMatch, secondPromptText);
    const secondWorktreeName = secondWorktreeMatch?.[1] ?? "";
    const secondExecutionBasePath = secondWorktreeMatch?.[2] ?? "";

    assert.notEqual(secondWorktreeName, firstWorktreeName);
    assert.notEqual(secondExecutionBasePath, firstExecutionBasePath);
    assert.equal(process.cwd(), secondExecutionBasePath);
    assert.equal(ctx.cwd, secondExecutionBasePath);

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(secondExecutionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(secondExecutionBasePath, "src", "bootstrap-second.ts"), "export const BOOTSTRAP_SECOND = 1;\n", "utf8");
    assert.equal(
      spawnSync("git", ["add", "src/bootstrap-second.ts"], {
        cwd: secondExecutionBasePath,
        encoding: "utf8",
      }).status,
      0,
    );
    const secondCommit = spawnSync("git", ["commit", "-m", "bootstrap second"], {
      cwd: secondExecutionBasePath,
      encoding: "utf8",
    });
    assert.equal(secondCommit.status, 0, secondCommit.stderr);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(ctx.cwd, projectBase);
    assert.equal(fs.existsSync(secondExecutionBasePath), false);
    assert.ok(fs.existsSync(path.join(projectBase, "src", "bootstrap-first.ts")));
    assert.ok(fs.existsSync(path.join(projectBase, "src", "bootstrap-second.ts")));
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${secondWorktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(ctx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree merge-failure closure re-points the pi CLI to the retained worktree and renders the uniform merge-failure output.
 * @details Runs one worktree-backed `req-change` orchestration whose terminal output is one final-output JSON carrying `result` `ok` plus two Next-Workflow commands, diverges `base-path` with a root commit plus a worktree commit so the `--ff-only` merge fails, and asserts the closure retains the worktree and branch, re-points `process.cwd()` and the context cwd mirror to the retained worktree execution path, emits the context-retention notification with the markdown report sections plus the full-text Next-Workflow table and the `/req-continue` command table before the error notification, terminates the error output with the hardcoded uniform merge-failure message, preserves the captured Next-Workflow array, and parks the workflow state in `error`. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after merge-failure closure assertions complete.
 * @throws {AssertionError} Throws when the closure deletes the worktree, leaves the pi CLI on `base-path`, drops the captured Next-Workflow array, or misrenders the retention or merge-failure error output.
 * @satisfies REQ-208, REQ-665, REQ-666, REQ-667, REQ-668, TST-083, TST-219
 */
test("worktree-backed finalization transitions through merging, error, and idle when merge fails", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    const recordedStatuses: string[] = [];
    const originalSetStatus = ctx.ui.setStatus.bind(ctx.ui);
    ctx.ui.setStatus = (key: string, value?: string) => {
      if (key === "pi-usereq" && value !== undefined) {
        recordedStatuses.push(value);
      }
      originalSetStatus(key, value);
    };
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    fs.writeFileSync(path.join(projectBase, "divergent.txt"), "root\n", "utf8");
    assert.equal(spawnSync("git", ["add", "divergent.txt"], { cwd: projectBase, encoding: "utf8" }).status, 0);
    const rootCommit = spawnSync("git", ["commit", "-m", "root change"], { cwd: projectBase, encoding: "utf8" });
    assert.equal(rootCommit.status, 0, rootCommit.stderr);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "merge-failed.ts"), "export const MERGE_FAILED = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/merge-failed.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const worktreeCommit = spawnSync("git", ["commit", "-m", "worktree change"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    await pi.emit("agent_end", {
      messages: [{
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: buildFinalOutputText(
            "Change completed inside the worktree.",
            [
              { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
              { command: "/req-check" },
            ],
            { next_workflow: "Continue with the captured commands." },
          ),
        }],
      }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(process.cwd(), executionBasePath);
    assert.equal(ctx.cwd, executionBasePath);
    assert.equal(fs.existsSync(executionBasePath), true);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "merge-failed.ts")), false);
    assert.ok(fs.existsSync(path.join(projectBase, "divergent.txt")));
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(recordedStatuses.some((status) => /<accent>status:<\/accent><warning>change ➔ merging<\/warning>/.test(status)));
    assert.ok(recordedStatuses.some((status) => /<accent>status:<\/accent><error>\u001b\[5mchange ➔ error\u001b\[25m<\/error>/.test(status)));
    assert.match(ctx.__state.statuses.get("pi-usereq") ?? "", /<accent>status:<\/accent><error>\u001b\[5mchange ➔ error\u001b\[25m<\/error>/);
    const retentionNotifications = ctx.__state.notifications.filter(
      (entry: { message: string; level: string }) => entry.level === "info"
        && entry.message.includes("Context retained."),
    );
    assert.equal(retentionNotifications.length, 1);
    assert.equal(
      retentionNotifications[0]?.message,
      [
        "\u001b[93m╭─────────╮\u001b[0m",
        "\u001b[93m│ Summary │\u001b[0m",
        "\u001b[93m╰─────────╯\u001b[0m",
        "\u001b[97mChange completed inside the worktree.\u001b[0m",
        "",
        "\u001b[93m╭───────────────╮\u001b[0m",
        "\u001b[93m│ Next Workflow │\u001b[0m",
        "\u001b[93m╰───────────────╯\u001b[0m",
        "Continue with the captured commands.",
        "",
        "╭────┬───────────────┬─────────────────────────────────╮",
        "│ N. │ Next Workflow │ Text                            │",
        "╞════╪═══════════════╪═════════════════════════════════╡",
        "│  1 │ FIX           │ Fix the flaky retry path in the │",
        "│    │               │ orchestrator loop               │",
        "├────┼───────────────┼─────────────────────────────────┤",
        "│  2 │ CHECK         │ N/A                             │",
        "╰────┴───────────────┴─────────────────────────────────╯",
        "",
        "Context retained. Start a new session with a clean context (/new) before the next /req-* command.",
        "",
        "╭──────────────────┬──────────┬────────────────────────────────────╮",
        "│ Continue command │ Workflow │ Text                               │",
        "╞══════════════════╪══════════╪════════════════════════════════════╡",
        "│ /req-continue 1  │ FIX      │ Fix the flaky retry  .. rator loop │",
        "├──────────────────┼──────────┼────────────────────────────────────┤",
        "│ /req-continue 2  │ CHECK    │ N/A                                │",
        "╰──────────────────┴──────────┴────────────────────────────────────╯",
      ].join("\n"),
    );
    assert.ok(!retentionNotifications[0]?.message.includes("## **"));
    const mergeFailureNotifications = ctx.__state.notifications.filter(
      (entry: { message: string; level: string }) => entry.level === "error"
        && entry.message.includes(`Fast-forward merge failed for worktree ${worktreeName}.`),
    );
    assert.equal(mergeFailureNotifications.length, 1);
    assert.ok(!mergeFailureNotifications[0]?.message.includes("ERROR: Fast-forward merge failed for worktree"));
    assert.match(mergeFailureNotifications[0]?.message ?? "", /Fast-forward merge failed for worktree [^\n]+\.\nERROR: Fast-forward merge failed\. The worktree was retained\. Merge the worktree changes manually to recover the executed work\.$/);
    assert.equal(mergeFailureNotifications[0]?.message.endsWith(PROMPT_COMMAND_MERGE_FAILURE_ERROR_MESSAGE), true);
    assert.equal(getNextWorkflowCommands().length, 2);
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-enabled prompt commands honor overridden worktree prefixes", async () => {
  clearPersistedPromptCommandRuntimeState();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_PREFIX: "custom-prefix-" });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    assert.match(worktreeMatch?.[1] ?? "", /^custom-prefix-/);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-backed prompt failures keep the worktree session, retain worktree, and park in error", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";

    await pi.emit("before_agent_start", {}, ctx);
    assert.equal(process.cwd(), executionBasePath);
    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "failed.ts"), "export const FAILED = 1;\n", "utf8");
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, ctx);
    // REQ-463/REQ-464: the fake host advertises `agent_settled` (its `on(...)` returns an
    // unsubscribe function), so terminal failure classification, the worktree-retention
    // error notification, and prompt-run ownership reset happen only at settlement.
    await pi.emit("agent_settled", {}, ctx);

    // The original base-path session MUST NOT be resumed on failure; the
    // client stays on the worktree execution session so the failure stays
    // visible until req-wtd restores base-path and removes the worktree.
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(ctx.cwd, executionBasePath);
    assert.equal(fs.existsSync(executionBasePath), true);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "failed.ts")), false);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => entry.level === "info"
      && /Prompt closure retained worktree .* after failed outcome\./.test(entry.message)));
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(executionBasePath),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-backed prompt commands use replacement-session callbacks for prompt dispatch and restore base-path after merge", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const originalSessionFile = ctx.sessionManager.getSessionFile();
    const originalSwitchSession = ctx.switchSession.bind(ctx);
    let activeSessionCtx: any = ctx;
    ctx.switchSession = async (
      sessionPath: string,
      options?: { withSession?: (replacementCtx: any) => Promise<void> },
    ) => {
      const result = await originalSwitchSession(sessionPath);
      const replacementCwd = readFakeSessionFileCwd(sessionPath, projectBase);
      const replacementCtx = {
        ...ctx,
        cwd: replacementCwd,
        sessionManager: {
          ...ctx.sessionManager,
          getCwd: () => replacementCwd,
          getSessionFile: () => sessionPath,
        },
        async sendUserMessage(content: unknown, sendOptions?: unknown) {
          pi.sentUserMessages.push({ content, options: sendOptions });
        },
      };
      activeSessionCtx = replacementCtx;
      if (options?.withSession) {
        process.chdir(replacementCwd);
        await options.withSession(replacementCtx);
        ctx.cwd = projectBase;
        ctx.sessionManager.getSessionFile = () => originalSessionFile;
        ctx.sessionManager.getCwd = () => projectBase;
        return result;
      }
      ctx.cwd = projectBase;
      ctx.sessionManager.getSessionFile = () => originalSessionFile;
      ctx.sessionManager.getCwd = () => projectBase;
      process.chdir(projectBase);
      return result;
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    assert.equal(pi.sentUserMessages.length, 1);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    assert.equal(activeSessionCtx.cwd, executionBasePath);
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(fs.existsSync(executionBasePath), true);

    await pi.emit("before_agent_start", {}, activeSessionCtx);
    await pi.emit("agent_start", {}, activeSessionCtx);

    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "with-session.ts"), "export const WITH_SESSION = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/with-session.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const worktreeCommit = spawnSync("git", ["commit", "-m", "with session"], {
      cwd: executionBasePath,
      encoding: "utf8",
    });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, activeSessionCtx);
    await pi.emit("agent_settled", {}, activeSessionCtx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(activeSessionCtx.cwd, projectBase);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "with-session.ts")), true);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree-backed prompt closure still merges and deletes the worktree when prompt delivery uses the production `sendMessage` custom-message path.
 * @details Simulates the pi runtime `sendMessage(message, { triggerTurn: true })` contract documented for `ReplacedSessionContext`: a `triggerTurn` custom message runs the agent loop which emits `agent_start` then `agent_end` (without a separate `before_agent_start`), and the `sendMessage` promise resolves only after the agent turn completes. The test proves that when the replacement session exposes `sendMessage`, prompt delivery must still drive the prompt-end closure so the worktree branch is merged into `base-path`, the worktree plus branch are deleted, and the workflow state returns to `idle`. Runtime is dominated by temporary git worktree setup and teardown. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after `sendMessage`-driven prompt delivery, merge handling, and restored-base assertions complete.
 * @throws {AssertionError} Throws when `sendMessage`-driven prompt delivery leaves the worktree unmerged, the worktree or branch retained, or the workflow state not `idle`.
 * @satisfies REQ-068, REQ-208, REQ-228, REQ-230, REQ-258, REQ-282, DES-016
 */
test("worktree-backed prompt commands merge and delete the worktree when prompt delivery uses sendMessage triggerTurn", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const originalSessionFile = ctx.sessionManager.getSessionFile();
    const originalSwitchSession = ctx.switchSession.bind(ctx);
    const sentMessages: Array<{ message: unknown; options?: unknown }> = [];
    let activeSessionCtx: any = ctx;
    ctx.switchSession = async (
      sessionPath: string,
      options?: { withSession?: (replacementCtx: any) => Promise<void> },
    ) => {
      const result = await originalSwitchSession(sessionPath);
      const replacementCwd = readFakeSessionFileCwd(sessionPath, projectBase);
      const replacementCtx = {
        ...ctx,
        cwd: replacementCwd,
        sessionManager: {
          ...ctx.sessionManager,
          getCwd: () => replacementCwd,
          getSessionFile: () => sessionPath,
        },
        async sendUserMessage(content: unknown, sendOptions?: unknown) {
          pi.sentUserMessages.push({ content, options: sendOptions });
        },
        async sendMessage(message: unknown, sendOptions?: unknown) {
          sentMessages.push({ message, options: sendOptions });
          if ((sendOptions as { triggerTurn?: boolean } | undefined)?.triggerTurn === true) {
            await Promise.resolve();
            await pi.emit("agent_start", {}, activeSessionCtx);
            await pi.emit("agent_end", {
              messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
            }, activeSessionCtx);
            await pi.emit("agent_settled", {}, activeSessionCtx);
          }
        },
      };
      activeSessionCtx = replacementCtx;
      if (options?.withSession) {
        process.chdir(replacementCwd);
        await options.withSession(replacementCtx);
        ctx.cwd = projectBase;
        ctx.sessionManager.getSessionFile = () => originalSessionFile;
        ctx.sessionManager.getCwd = () => projectBase;
        return result;
      }
      ctx.cwd = projectBase;
      ctx.sessionManager.getSessionFile = () => originalSessionFile;
      ctx.sessionManager.getCwd = () => projectBase;
      process.chdir(projectBase);
      return result;
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    assert.ok(
      sentMessages.some((entry) => (entry.options as { triggerTurn?: boolean } | undefined)?.triggerTurn === true),
      "prompt delivery must use sendMessage with triggerTurn",
    );
    const promptMessage = sentMessages.find((entry) =>
      typeof (entry.message as { content?: unknown } | undefined)?.content === "string"
      && String((entry.message as { content?: unknown }).content).includes("created worktree-dir"));
    const promptText = String((promptMessage?.message as { content?: string } | undefined)?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";

    assert.equal(process.cwd(), projectBase);
    assert.equal(fs.existsSync(executionBasePath), false, "worktree directory must be deleted after successful closure");
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
      "worktree branch must be deleted after successful closure",
    );
    const logResult = spawnSync("git", ["log", "--oneline", "-1"], { cwd: projectBase, encoding: "utf8" });
    assert.match(logResult.stdout, /init/, "base-path must remain on the original head after a no-commit ff-only merge");
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies a rejecting on-screen summary delivery never surfaces as an unhandled rejection and never interrupts the worktree merge.
 * @details Simulates the pi runtime `sendMessage` contract where the non-critical `display:true` summary delivery rejects (for example because the session is torn down mid-emit during prompt-end closure) while the authoritative `display:false` hidden prompt message with `triggerTurn:true` still drives the agent turn. The test proves `deliverPromptCommand` must await and suppress summary delivery failures so the rejection cannot terminate the process (Node default `--unhandled-rejections=throw`) before prompt-end closure runs the worktree merge, branch deletion, and worktree deletion. Runtime is dominated by temporary git worktree setup and teardown. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after summary-rejection-tolerant prompt delivery, merge handling, and restored-base assertions complete.
 * @throws {AssertionError} Throws when a rejecting summary surfaces as an unhandled rejection or leaves the worktree unmerged.
 * @satisfies REQ-068, REQ-208, REQ-228, REQ-230, REQ-258, REQ-282, REQ-334, DES-016
 */
test("worktree-backed prompt commands tolerate a rejecting summary sendMessage without interrupting the merge", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  let unhandledRejections: unknown[] = [];
  const rejectionHandler = (reason: unknown): void => { unhandledRejections.push(reason); };
  process.on("unhandledRejection", rejectionHandler);
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const originalSessionFile = ctx.sessionManager.getSessionFile();
    const originalSwitchSession = ctx.switchSession.bind(ctx);
    const sentMessages: Array<{ message: unknown; options?: unknown }> = [];
    let activeSessionCtx: any = ctx;
    ctx.switchSession = async (
      sessionPath: string,
      options?: { withSession?: (replacementCtx: any) => Promise<void> },
    ) => {
      const result = await originalSwitchSession(sessionPath);
      const replacementCwd = readFakeSessionFileCwd(sessionPath, projectBase);
      const replacementCtx = {
        ...ctx,
        cwd: replacementCwd,
        sessionManager: {
          ...ctx.sessionManager,
          getCwd: () => replacementCwd,
          getSessionFile: () => sessionPath,
        },
        async sendUserMessage(content: unknown, sendOptions?: unknown) {
          pi.sentUserMessages.push({ content, options: sendOptions });
        },
        async sendMessage(message: unknown, sendOptions?: unknown) {
          const isTrigger = (sendOptions as { triggerTurn?: boolean } | undefined)?.triggerTurn === true;
          sentMessages.push({ message, options: sendOptions });
          if (!isTrigger) {
            throw new Error("summary sendMessage rejected");
          }
          await Promise.resolve();
          await pi.emit("agent_start", {}, activeSessionCtx);
          await pi.emit("agent_end", {
            messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
          }, activeSessionCtx);
          await pi.emit("agent_settled", {}, activeSessionCtx);
        },
      };
      activeSessionCtx = replacementCtx;
      if (options?.withSession) {
        process.chdir(replacementCwd);
        await options.withSession(replacementCtx);
        ctx.cwd = projectBase;
        ctx.sessionManager.getSessionFile = () => originalSessionFile;
        ctx.sessionManager.getCwd = () => projectBase;
        return result;
      }
      ctx.cwd = projectBase;
      ctx.sessionManager.getSessionFile = () => originalSessionFile;
      ctx.sessionManager.getCwd = () => projectBase;
      process.chdir(projectBase);
      return result;
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await new Promise((resolve) => setImmediate(resolve));

    assert.ok(
      sentMessages.some((entry) => (entry.options as { triggerTurn?: boolean } | undefined)?.triggerTurn === true),
      "prompt delivery must still dispatch the hidden prompt message with triggerTurn",
    );
    assert.equal(process.cwd(), projectBase, "base-path must be restored after successful closure");
    assert.equal(unhandledRejections.length, 0, "rejecting summary delivery must not surface as an unhandled rejection");
    const promptMessage = sentMessages.find((entry) =>
      typeof (entry.message as { content?: unknown } | undefined)?.content === "string"
      && String((entry.message as { content?: unknown }).content).includes("created worktree-dir"));
    const promptText = String((promptMessage?.message as { content?: string } | undefined)?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    const executionBasePath = worktreeMatch?.[2] ?? "";
    assert.ok(worktreeMatch, promptText);
    assert.equal(fs.existsSync(executionBasePath), false, "worktree directory must be deleted after successful closure");
  } finally {
    process.off("unhandledRejection", rejectionHandler);
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree-backed prompt closure still merges and deletes the worktree when prompt delivery falls back to `pi.sendMessage` because the replacement session omits `sendMessage`.
 * @details Simulates the pi runtime where `ctx.switchSession(...)` exposes a replacement context without `sendMessage` while the top-level `pi.sendMessage` is available as a fire-and-forget custom-message dispatcher. The test proves that even in this fallback path, prompt delivery must drive the prompt-end closure so the worktree branch is merged into `base-path`, the worktree plus branch are deleted, and the workflow state returns to `idle`. Runtime is dominated by temporary git worktree setup and teardown. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after `sendMessage`-fallback prompt delivery, merge handling, and restored-base assertions complete.
 * @throws {AssertionError} Throws when `pi.sendMessage`-fallback prompt delivery leaves the worktree unmerged, the worktree or branch retained, or the workflow state not `idle`.
 * @satisfies REQ-068, REQ-208, REQ-228, REQ-230, REQ-258, REQ-282, DES-016
 */
test("worktree-backed prompt commands merge and delete the worktree when prompt delivery falls back to pi.sendMessage", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    const sentMessages: Array<{ message: unknown; options?: unknown }> = [];
    (pi as any).sendMessage = (message: unknown, options?: unknown) => {
      sentMessages.push({ message, options });
      // Simulate the real SDK fire-and-forget dispatcher: trigger the agent turn asynchronously.
      if ((options as { triggerTurn?: boolean } | undefined)?.triggerTurn === true) {
        Promise.resolve().then(async () => {
          await pi.emit("agent_start", {}, activeSessionCtx);
          await pi.emit("agent_end", {
            messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
          }, activeSessionCtx);
          await pi.emit("agent_settled", {}, activeSessionCtx);
        });
      }
    };
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const originalSessionFile = ctx.sessionManager.getSessionFile();
    const originalSwitchSession = ctx.switchSession.bind(ctx);
    let activeSessionCtx: any = ctx;
    ctx.switchSession = async (
      sessionPath: string,
      options?: { withSession?: (replacementCtx: any) => Promise<void> },
    ) => {
      const result = await originalSwitchSession(sessionPath);
      const replacementCwd = readFakeSessionFileCwd(sessionPath, projectBase);
      const replacementCtx = {
        ...ctx,
        cwd: replacementCwd,
        sessionManager: {
          ...ctx.sessionManager,
          getCwd: () => replacementCwd,
          getSessionFile: () => sessionPath,
        },
        async sendUserMessage(content: unknown, sendOptions?: unknown) {
          pi.sentUserMessages.push({ content, options: sendOptions });
        },
      };
      activeSessionCtx = replacementCtx;
      if (options?.withSession) {
        process.chdir(replacementCwd);
        await options.withSession(replacementCtx);
        ctx.cwd = projectBase;
        ctx.sessionManager.getSessionFile = () => originalSessionFile;
        ctx.sessionManager.getCwd = () => projectBase;
        return result;
      }
      ctx.cwd = projectBase;
      ctx.sessionManager.getSessionFile = () => originalSessionFile;
      ctx.sessionManager.getCwd = () => projectBase;
      process.chdir(projectBase);
      return result;
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    // The real SDK `pi.sendMessage` dispatcher is fire-and-forget; let the simulated agent turn drain.
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));

    assert.ok(
      sentMessages.some((entry) => (entry.options as { triggerTurn?: boolean } | undefined)?.triggerTurn === true),
      "prompt delivery must use pi.sendMessage with triggerTurn",
    );
    const promptMessage = sentMessages.find((entry) =>
      typeof (entry.message as { content?: unknown } | undefined)?.content === "string"
      && String((entry.message as { content?: unknown }).content).includes("created worktree-dir"));
    const promptText = String((promptMessage?.message as { content?: string } | undefined)?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";

    assert.equal(process.cwd(), projectBase);
    assert.equal(fs.existsSync(executionBasePath), false, "worktree directory must be deleted after successful closure");
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
      "worktree branch must be deleted after successful closure",
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree-backed prompt orchestration against the pi runtime session-switch contract.
 * @details Simulates the current pi runtime behavior discovered in `/tmp/pi-mono`: `ctx.switchSession(...)` exposes the replacement session through `withSession(...)` and replacement-session contexts while the host process cwd stays anchored to the original project directory until the extension updates it explicitly. The test proves prompt delivery and prompt-end closure must synchronize `process.cwd()` with the active worktree session during execution and restore `base-path` plus remove the worktree after successful merge even when the pi host leaves cwd unchanged. Runtime is dominated by temporary git worktree setup and teardown. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after prompt delivery, merge handling, and restored-base assertions complete.
 * @throws {AssertionError} Throws when prompt activation or prompt-end closure fails to synchronize `process.cwd()` with the expected session path.
 * @satisfies REQ-068, REQ-208, REQ-257, REQ-271, REQ-272
 */
test("worktree-backed prompt commands restore base-path when switchSession does not change process cwd", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    process.chdir(projectBase);
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    let activeSessionCtx: any = ctx;
    ctx.switchSession = async (
      sessionPath: string,
      options?: { withSession?: (replacementCtx: any) => Promise<void> },
    ) => {
      const replacementCwd = readFakeSessionFileCwd(sessionPath, projectBase);
      const replacementCtx = {
        ...ctx,
        cwd: replacementCwd,
        sessionManager: {
          ...ctx.sessionManager,
          getCwd: () => replacementCwd,
          getSessionFile: () => sessionPath,
        },
        switchSession: ctx.switchSession,
        async sendUserMessage(content: unknown, sendOptions?: unknown) {
          pi.sentUserMessages.push({ content, options: sendOptions });
        },
      };
      activeSessionCtx = replacementCtx;
      await options?.withSession?.(replacementCtx);
      return { cancelled: false };
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    assert.equal(pi.sentUserMessages.length, 1);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    assert.equal(activeSessionCtx.cwd, executionBasePath);
    assert.equal(activeSessionCtx.sessionManager.getCwd(), executionBasePath);
    assert.equal(ctx.cwd, projectBase);
    assert.equal(process.cwd(), executionBasePath);

    await pi.emit("before_agent_start", {}, activeSessionCtx);
    await pi.emit("agent_start", {}, activeSessionCtx);

    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "runtime-anchor.ts"), "export const RUNTIME_ANCHOR = 1;\n", "utf8");
    assert.equal(
      spawnSync("git", ["add", "src/runtime-anchor.ts"], {
        cwd: executionBasePath,
        encoding: "utf8",
      }).status,
      0,
    );
    const worktreeCommit = spawnSync("git", ["commit", "-m", "runtime anchor"], {
      cwd: executionBasePath,
      encoding: "utf8",
    });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, activeSessionCtx);
    await pi.emit("agent_settled", {}, activeSessionCtx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(activeSessionCtx.cwd, projectBase);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "runtime-anchor.ts")), true);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree-backed prompt commands re-apply the captured model through the rebound extension api after session replacement.
 * @details Simulates the pi 1.0.0 session-replacement contract where `ctx.switchSession(...)` disposes the original session, invalidates the captured extension api, reloads the extension against the replacement session, and then invokes `withSession(...)`. The test proves that model re-application after the execution-session switch MUST NOT call the invalidated pre-switch api, which throws the documented stale-extension-context error and degrades the preserved model into a warning notification, and MUST apply the captured model plus thinking level through the latest process-scoped extension api bound to the active session. Runtime is dominated by temporary git worktree setup and teardown. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after prompt activation, model re-application, prompt-end closure, and restored-base assertions complete.
 * @throws {AssertionError} Throws when the stale pre-switch api is used for model re-application, when the captured model or thinking level is not applied on the replacement session, or when a `Could not re-apply model` warning notification is emitted.
 * @satisfies REQ-367, REQ-368, REQ-370, REQ-371, REQ-372
 */
test("worktree-backed prompt commands re-apply the captured model through the rebound extension api", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    process.chdir(projectBase);
    const staleMessage = "This extension ctx is stale after session replacement or reload. Do not use a captured pi or command ctx after ctx.newSession(), ctx.fork(), ctx.switchSession(), or ctx.reload().";
    const baseModel = { provider: "openrouter", id: "openai/gpt-astra-latest" };
    const staleModelSelections: unknown[] = [];
    const pi = createFakePi();
    (pi as any).model = baseModel;
    (pi as any).thinkingLevel = "high";
    (pi as any).getThinkingLevel = () => "high";
    (pi as any).setModel = async (model: unknown) => {
      staleModelSelections.push(model);
      return true;
    };
    (pi as any).setThinkingLevel = () => {};
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    const originalSessionFile = ctx.sessionManager.getSessionFile();
    (ctx as any).model = baseModel;
    (ctx as any).modelRegistry = { find: () => baseModel };
    (ctx as any).thinkingLevel = "high";
    await pi.emit("session_start", { reason: "startup" }, ctx);

    // The replacement session boots with the configured default model, so the
    // captured selection differs after the switch and re-application is required.
    const defaultModel = { provider: "openrouter", id: "gpt-5-mini" };
    const replacementModelSelections: unknown[] = [];
    const replacementThinkingLevels: unknown[] = [];
    const replacementPi = createFakePi();
    (replacementPi as any).setModel = async (model: unknown) => {
      replacementModelSelections.push(model);
      return true;
    };
    (replacementPi as any).setThinkingLevel = (level: unknown) => {
      replacementThinkingLevels.push(level);
    };

    let activeSessionCtx: any = ctx;
    ctx.switchSession = async (
      sessionPath: string,
      options?: { withSession?: (replacementCtx: any) => Promise<void> },
    ) => {
      const isRestoreLeg = path.resolve(sessionPath) === path.resolve(String(originalSessionFile));
      const legState: { model: unknown; thinkingLevel: string | undefined } = {
        model: isRestoreLeg ? baseModel : defaultModel,
        thinkingLevel: isRestoreLeg ? "high" : undefined,
      };
      const replacementCwd = readFakeSessionFileCwd(sessionPath, projectBase);
      const replacementCtx = {
        ...ctx,
        cwd: replacementCwd,
        get model() {
          return legState.model;
        },
        modelRegistry: { find: () => baseModel },
        get thinkingLevel() {
          return legState.thinkingLevel;
        },
        sessionManager: {
          ...ctx.sessionManager,
          getCwd: () => replacementCwd,
          getSessionFile: () => sessionPath,
        },
        switchSession: ctx.switchSession,
        async sendUserMessage(content: unknown, sendOptions?: unknown) {
          pi.sentUserMessages.push({ content, options: sendOptions });
        },
      };
      // pi 1.0.0 invalidates the original extension api before the extension
      // rebinds for the replacement session and before withSession() runs.
      (pi as any).setModel = async () => {
        throw new Error(staleMessage);
      };
      (pi as any).setThinkingLevel = () => {
        throw new Error(staleMessage);
      };
      (replacementPi as any).setModel = async (model: unknown) => {
        replacementModelSelections.push(model);
        legState.model = model;
        return true;
      };
      (replacementPi as any).setThinkingLevel = (level: unknown) => {
        replacementThinkingLevels.push(level);
        legState.thinkingLevel = typeof level === "string" ? level : legState.thinkingLevel;
      };
      piUsereqExtension(replacementPi);
      activeSessionCtx = replacementCtx;
      await options?.withSession?.(replacementCtx);
      return { cancelled: false };
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    assert.equal(pi.sentUserMessages.length, 1);
    assert.equal(
      replacementModelSelections.length,
      1,
      JSON.stringify(ctx.__state.notifications),
    );
    const appliedModel = replacementModelSelections[0] as { provider?: string; id?: string };
    assert.equal(appliedModel?.provider, baseModel.provider);
    assert.equal(appliedModel?.id, baseModel.id);
    assert.deepEqual(replacementThinkingLevels, ["high"]);
    assert.equal(staleModelSelections.length, 0);
    assert.equal(
      ctx.__state.notifications.filter((entry: { message: string }) => /Could not re-apply model/.test(entry.message)).length,
      0,
      JSON.stringify(ctx.__state.notifications),
    );

    await pi.emit("before_agent_start", {}, activeSessionCtx);
    await pi.emit("agent_start", {}, activeSessionCtx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, activeSessionCtx);
    await pi.emit("agent_settled", {}, activeSessionCtx);

    assert.equal(process.cwd(), projectBase);
    // REQ-370: the restored base session already matches the captured selection,
    // so closure re-application is skipped without a second model mutation.
    assert.equal(replacementModelSelections.length, 1);
    assert.equal(
      ctx.__state.notifications.filter((entry: { message: string }) => /Could not re-apply model/.test(entry.message)).length,
      0,
      JSON.stringify(ctx.__state.notifications),
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree-backed prompt closure succeeds against the installed pi 0.67.1 session-switch contract.
 * @details Simulates the real pi 0.67.1 runtime where `ctx.switchSession(sessionPath)` accepts a single argument, realigns `process.cwd()` to the target session's recorded cwd, never mutates the handler-scoped `ctx` object, and never invokes caller-supplied callbacks. The test proves that worktree-backed `req-<prompt>` activation, prompt execution, and prompt-end finalization must succeed against that contract by relying on the persisted session-file header and `process.cwd()` verification instead of the stale handler-scoped `ctx` probes. Runtime is dominated by temporary git worktree setup and teardown. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after prompt delivery, merge handling, and restored-base assertions complete.
 * @throws {AssertionError} Throws when prompt activation or prompt-end closure fails to restore the base-path, merge the worktree branch, or delete the worktree.
 * @satisfies REQ-068, REQ-208, REQ-257, REQ-271, REQ-272, REQ-276, REQ-282
 */
test("worktree-backed prompt commands close successfully with realistic single-arg switchSession", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    // Model pi 0.67.1: switchSession(sessionPath) single-arg, chdirs to the session cwd,
    // does NOT mutate handler ctx, no withSession callback.
    ctx.switchSession = async (sessionPath: string) => {
      const targetCwd = readFakeSessionFileCwd(sessionPath, process.cwd());
      process.chdir(targetCwd);
      // Never mutate handler-scoped ctx.  No withSession invocation.
      return { cancelled: false };
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    const originalSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    assert.ok(fs.existsSync(executionBasePath));

    // Stale ctx: sessionManager still reports the original session.
    assert.notEqual(ctx.sessionManager.getSessionFile(), "");
    assert.equal(process.cwd(), executionBasePath);

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "realistic-single-arg.ts"), "export const REALISTIC = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/realistic-single-arg.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const commit = spawnSync("git", ["commit", "-m", "worktree change"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(commit.status, 0, commit.stderr);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    // After closure: base-path restored, worktree merged and removed.
    assert.equal(process.cwd(), projectBase);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "realistic-single-arg.ts")), true);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(ctx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies restored base-path closure tolerates stale `ctx.cwd` mutations after a successful session switch.
 * @details Simulates the real pi runtime behavior observed in `/tmp/debug.json`, where restoring the original session succeeds but the old replacement-session context becomes stale immediately afterward, so mutating its `cwd` mirror throws the documented stale-extension-context error. The test proves `restorePromptCommandExecution(...)` MUST ignore that late stale mutation failure once session-target verification already succeeded, leaving prompt finalization free to continue merge and cleanup.
 * @return {Promise<void>} Promise resolved after restored-base assertions and cleanup complete.
 * @throws {AssertionError} Throws when the stale post-restore `cwd` mutation still aborts restoration.
 * @satisfies REQ-208, REQ-257, REQ-276, REQ-280, REQ-282
 */
 test("restorePromptCommandExecution ignores stale ctx.cwd mutations after a verified restore switch", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  let executionPlan: ReturnType<typeof preparePromptCommandExecution> | undefined;
  try {
    const config = loadConfig(projectBase);
    const ctx = createFakeCtx(projectBase);
    executionPlan = preparePromptCommandExecution(
      "change",
      "Adjust docs",
      projectBase,
      config,
      ctx.sessionManager.getSessionFile(),
      ctx.sessionManager.getSessionDir?.(),
      ctx.sessionManager.getBranch?.(),
    );
    const activeContext = await activatePromptCommandExecution(executionPlan, ctx);
    assert.ok(activeContext);
    let activeContextCwd = activeContext?.cwd;
    let staleAfterSwitch = false;
    Object.defineProperty(activeContext!, "cwd", {
      configurable: true,
      get() {
        return activeContextCwd;
      },
      set(value: string) {
        if (staleAfterSwitch) {
          throw new Error("This extension ctx is stale after session replacement or reload.");
        }
        activeContextCwd = value;
      },
    });
    activeContext!.switchSession = async (sessionPath: string) => {
      activeContextCwd = projectBase;
      activeContext!.sessionManager!.getSessionFile = () => sessionPath;
      activeContext!.sessionManager!.getSessionDir = () => path.dirname(sessionPath);
      activeContext!.sessionManager!.getCwd = () => projectBase;
      process.chdir(projectBase);
      staleAfterSwitch = true;
      return { cancelled: false };
    };

    const restoredContext = await restorePromptCommandExecution(executionPlan, activeContext, {
      config,
      workflowState: "merging",
    });

    assert.equal(process.cwd(), projectBase);
    assert.equal(restoredContext, activeContext);
    assert.equal(fs.existsSync(executionPlan.worktreePath ?? ""), true);
  } finally {
    if (executionPlan) {
      await abortPromptCommandExecution(executionPlan);
    }
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies restored base-path closure tolerates getter-only `ctx.cwd` mirrors after a successful session switch.
 * @details Simulates the real pi replacement-session context shape observed during `/tmp/debug.json` triage, where `cwd` is exposed through a getter-only property. The test proves `restorePromptCommandExecution(...)` MUST treat a non-writable `cwd` mirror as advisory-only after session-target verification succeeds, instead of aborting prompt finalization with a TypeError before merge. 
 * @return {Promise<void>} Promise resolved after restored-base assertions and cleanup complete.
 * @throws {AssertionError} Throws when a getter-only `cwd` property still aborts restoration.
 * @satisfies REQ-208, REQ-257, REQ-276, REQ-282
 */
 test("restorePromptCommandExecution ignores getter-only ctx.cwd mirrors after a verified restore switch", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  let executionPlan: ReturnType<typeof preparePromptCommandExecution> | undefined;
  try {
    const config = loadConfig(projectBase);
    const ctx = createFakeCtx(projectBase);
    executionPlan = preparePromptCommandExecution(
      "change",
      "Adjust docs",
      projectBase,
      config,
      ctx.sessionManager.getSessionFile(),
      ctx.sessionManager.getSessionDir?.(),
      ctx.sessionManager.getBranch?.(),
    );
    const activeContext = await activatePromptCommandExecution(executionPlan, ctx);
    assert.ok(activeContext);
    let activeContextCwd = activeContext?.cwd;
    Object.defineProperty(activeContext!, "cwd", {
      configurable: true,
      get() {
        return activeContextCwd;
      },
    });
    activeContext!.switchSession = async (sessionPath: string) => {
      activeContextCwd = projectBase;
      activeContext!.sessionManager!.getSessionFile = () => sessionPath;
      activeContext!.sessionManager!.getSessionDir = () => path.dirname(sessionPath);
      activeContext!.sessionManager!.getCwd = () => projectBase;
      process.chdir(projectBase);
      return { cancelled: false };
    };

    const restoredContext = await restorePromptCommandExecution(executionPlan, activeContext, {
      config,
      workflowState: "merging",
    });

    assert.equal(process.cwd(), projectBase);
    assert.equal(restoredContext, activeContext);
    assert.equal(fs.existsSync(executionPlan.worktreePath ?? ""), true);
  } finally {
    if (executionPlan) {
      await abortPromptCommandExecution(executionPlan);
    }
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree-backed closure succeeds when lifecycle event contexts omit `switchSession()`.
 * @details Simulates the documented pi extension contract where lifecycle hooks receive `ExtensionContext` rather than `ExtensionCommandContext`, so `agent_end` contexts expose the active execution-session file and cwd but omit session-replacement methods. The test proves closure must reuse the persisted command-capable replacement-session context captured during activation to restore `base-path`, merge the successful worktree branch, and delete the worktree plus branch. Runtime is dominated by temporary git worktree setup, commit creation, and prompt finalization. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after closure assertions complete.
 * @throws {AssertionError} Throws when closure fails to restore `base-path`, merge the worktree, or remove worktree resources.
 * @satisfies REQ-208, REQ-209, REQ-257, REQ-272, REQ-276, TST-089
 */
test("worktree-backed closure succeeds when agent_end lifecycle contexts omit switchSession", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const commandCtx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, commandCtx);

    await pi.commands.get("req-change")!.handler("Adjust docs", commandCtx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = commandCtx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");

    const eventCtx = createFakeCtx(executionBasePath);
    eventCtx.sessionManager.getSessionFile = () => executionSessionFile;
    eventCtx.sessionManager.getSessionDir = () => path.dirname(executionSessionFile);
    eventCtx.sessionManager.getCwd = () => executionBasePath;
    eventCtx.cwd = executionBasePath;
    delete eventCtx.switchSession;

    await pi.emit("before_agent_start", {}, eventCtx);
    await pi.emit("agent_start", {}, eventCtx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "closure-context.ts"), "export const CLOSURE_CONTEXT = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/closure-context.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const worktreeCommit = spawnSync("git", ["commit", "-m", "closure context"], {
      cwd: executionBasePath,
      encoding: "utf8",
    });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, eventCtx);
    await pi.emit("agent_settled", {}, eventCtx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(commandCtx.cwd, projectBase);
    assert.ok(fs.existsSync(path.join(projectBase, "src", "closure-context.ts")));
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(commandCtx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree-backed closure defers the restore switch until `agent_settled`.
 * @details Simulates the pi 0.67.1+ `switchSession` contract where session replacement awaits the active agent run to become idle, so invoking the restore switch from inside `agent_end` deadlocks because the agent run is still active until `agent_settled` fires. The test proves `agent_end` must only classify the outcome and transition to `merging`, while `agent_settled` must restore `base-path`, merge the successful worktree branch, delete the worktree plus branch, and transition to `idle`. Runtime is dominated by temporary git worktree setup, commit creation, and prompt finalization. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after closure assertions complete.
 * @throws {AssertionError} Throws when `agent_end` blocks on the restore switch or when `agent_settled` fails to finalize the worktree.
 * @satisfies REQ-208, REQ-228, REQ-229, REQ-230, REQ-282, TST-089
 */
test("worktree-backed closure defers the restore switch until agent_settled", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const commandCtx = createFakeCtx(projectBase);
    const originalSessionFile = commandCtx.sessionManager.getSessionFile() ?? "";
    await pi.emit("session_start", { reason: "startup" }, commandCtx);

    // Simulate the pi 0.67.1+ switchSession contract: the restore switch (back
    // to the original base session) waits for the agent run to become idle,
    // which only happens at agent_settled. The activation switch to the
    // worktree must still resolve immediately.
    let agentIdle = false;
    let resolveAgentIdle!: () => void;
    const agentIdlePromise = new Promise<void>((resolve) => {
      resolveAgentIdle = resolve;
    });
    const originalSwitchSession = commandCtx.switchSession.bind(commandCtx);
    commandCtx.switchSession = async (sessionPath: string) => {
      if (!agentIdle && path.resolve(sessionPath) === path.resolve(originalSessionFile)) {
        await agentIdlePromise;
      }
      return originalSwitchSession(sessionPath);
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", commandCtx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";

    const eventCtx = createFakeCtx(executionBasePath);
    eventCtx.sessionManager.getSessionFile = () => commandCtx.sessionManager.getSessionFile() ?? "";
    eventCtx.sessionManager.getSessionDir = () => path.dirname(commandCtx.sessionManager.getSessionFile() ?? "");
    eventCtx.sessionManager.getCwd = () => executionBasePath;
    eventCtx.cwd = executionBasePath;
    delete eventCtx.switchSession;

    await pi.emit("before_agent_start", {}, eventCtx);
    await pi.emit("agent_start", {}, eventCtx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "settled-closure.ts"), "export const SETTLED_CLOSURE = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/settled-closure.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const worktreeCommit = spawnSync("git", ["commit", "-m", "settled closure"], {
      cwd: executionBasePath,
      encoding: "utf8",
    });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    // agent_end must not block on the restore switch: it only classifies the
    // outcome and parks the workflow in `merging` until agent_settled.
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, eventCtx);
    assert.equal(fs.existsSync(executionBasePath), true);

    // agent_settled marks the agent idle and must drive the finalization.
    agentIdle = true;
    resolveAgentIdle();
    await pi.emit("agent_settled", {}, eventCtx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(commandCtx.cwd, projectBase);
    assert.ok(fs.existsSync(path.join(projectBase, "src", "settled-closure.ts")));
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.equal(commandCtx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies matched-success worktree closure finalizes at `agent_end` on hosts without `agent_settled`.
 * @details Simulates a legacy pi host whose lifecycle registration returns no unsubscribe function (so prompt-end finalization detects that `agent_settled` is unavailable) and whose `switchSession` never awaits an idle agent run. The test proves `agent_end` must restore `base-path`, merge the successful worktree branch, delete the worktree plus branch, and transition through `merging` to `idle` without requiring an `agent_settled` event. Runtime is dominated by temporary git worktree setup, commit creation, and prompt finalization. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after closure assertions complete.
 * @throws {AssertionError} Throws when `agent_end` fails to finalize the worktree on a legacy host.
 * @satisfies REQ-354, REQ-355, TST-132
 */
test("worktree-backed closure finalizes at agent_end when the host lacks agent_settled", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    // Override the registration contract after activation so the host appears
    // to be a legacy runtime that never emits `agent_settled`.
    pi.on = () => undefined;
    const commandCtx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, commandCtx);

    await pi.commands.get("req-change")!.handler("Adjust docs", commandCtx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";

    const eventCtx = createFakeCtx(executionBasePath);
    eventCtx.sessionManager.getSessionFile = () => commandCtx.sessionManager.getSessionFile() ?? "";
    eventCtx.sessionManager.getSessionDir = () => path.dirname(commandCtx.sessionManager.getSessionFile() ?? "");
    eventCtx.sessionManager.getCwd = () => executionBasePath;
    eventCtx.cwd = executionBasePath;
    delete eventCtx.switchSession;

    await pi.emit("before_agent_start", {}, eventCtx);
    await pi.emit("agent_start", {}, eventCtx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "legacy-closure.ts"), "export const LEGACY_CLOSURE = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/legacy-closure.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const worktreeCommit = spawnSync("git", ["commit", "-m", "legacy closure"], {
      cwd: executionBasePath,
      encoding: "utf8",
    });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    // On a legacy host the finalization must run at agent_end directly, with
    // no later agent_settled event needed.
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, eventCtx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(commandCtx.cwd, projectBase);
    assert.ok(fs.existsSync(path.join(projectBase, "src", "legacy-closure.ts")));
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.equal(commandCtx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies switch-triggered `session_shutdown` preserves prompt-command state for same-runtime workflow closure.
 * @details Simulates the real pi runtime ordering captured in `/tmp/debug.json`, where `ctx.switchSession(...)` can trigger `session_shutdown` before the initiating command handler resumes. The test proves the initiating runtime must preserve its in-memory workflow state plus pending prompt request across that shutdown so activation remains in `checking`, the handler transitions to `running`, and later `agent_end` restores `base-path`, merges the successful worktree branch, and deletes the worktree plus branch.
 * @return {Promise<void>} Promise resolved after session-shutdown preservation and closure assertions complete.
 * @throws {AssertionError} Throws when switch-triggered shutdown clears prompt state, logs the wrong workflow state, or prevents merge and cleanup.
 * @satisfies REQ-221, REQ-227, REQ-278, TST-090
 */
test("switch-triggered session_shutdown preserves prompt state for same-runtime workflow closure", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_ENABLED: "enable",
      DEBUG_PROMPTS_LOG_PATH: "debug-logs",
      DEBUG_STATUS_CHANGES: "enable",
      DEBUG_WORKFLOW_EVENTS: "enable",
      DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
      DEBUG_ENABLED_PROMPTS: ["req-change"],
    });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const originalSwitchSession = ctx.switchSession.bind(ctx);
    ctx.switchSession = async (sessionPath: string) => {
      await pi.emit("session_shutdown", {
        reason: "resume",
        targetSessionFile: sessionPath,
      }, ctx);
      return originalSwitchSession(sessionPath);
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";

    const activationLogFiles = fs.readdirSync(path.join(projectBase, "debug-logs")).filter((fileName) => fileName.endsWith("-req-change-debug.json"));
    assert.equal(activationLogFiles.length, 1);
    const activationLog = JSON.parse(fs.readFileSync(path.join(projectBase, "debug-logs", activationLogFiles[0]!), "utf8"));
    const shutdownEntry = activationLog.find((entry: any) => entry.action === "workflow_session_shutdown");
    assert.equal(shutdownEntry?.workflow_state, "checking");
    assert.equal(shutdownEntry?.result?.preserve_prompt_command_state, true);
    assert.equal(shutdownEntry?.result?.pending_prompt_request, true);
    assert.equal(shutdownEntry?.result?.active_prompt_request, false);
    assert.ok(activationLog.some((entry: any) => entry.action === "workflow_activation" && entry.workflow_state === "checking"));
    assert.ok(
      activationLog.some(
        (entry: any) => entry.action === "workflow_state"
          && entry.input?.from_state === "checking"
          && entry.result?.workflow_state === "running",
      ),
    );

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "shutdown-preserve.ts"), "export const SHUTDOWN_PRESERVE = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/shutdown-preserve.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const worktreeCommit = spawnSync("git", ["commit", "-m", "shutdown preserve"], {
      cwd: executionBasePath,
      encoding: "utf8",
    });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(ctx.cwd, projectBase);
    assert.ok(fs.existsSync(path.join(projectBase, "src", "shutdown-preserve.ts")));
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.equal(ctx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies replacement-session runtimes resynchronize persisted prompt state after switch-triggered rebinding.
 * @details Simulates the real pi ordering where the new execution-session extension instance receives `session_start` before the initiating command handler finishes the post-switch `running` transition. The test proves later lifecycle hooks on the replacement-session runtime must re-read persisted prompt-command state so `agent_end` still recognizes a matched successful run, restores `base-path`, merges the worktree branch, and deletes the worktree plus branch.
 * @return {Promise<void>} Promise resolved after rebound-session closure assertions complete.
 * @throws {AssertionError} Throws when the replacement-session runtime misses the persisted `running` state and skips merge plus cleanup.
 * @satisfies REQ-227, REQ-279, TST-091
 */
test("replacement-session runtime resynchronizes persisted running state before prompt closure", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_ENABLED: "enable",
      DEBUG_PROMPTS_LOG_PATH: "debug-logs",
      DEBUG_STATUS_CHANGES: "enable",
      DEBUG_WORKFLOW_EVENTS: "enable",
      DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
      DEBUG_ENABLED_PROMPTS: ["req-change"],
    });
    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(projectBase);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);

    const originalSessionFile = firstCtx.sessionManager.getSessionFile() ?? "";
    const originalSwitchSession = firstCtx.switchSession.bind(firstCtx);
    let reboundPi: FakePi | undefined;
    let reboundCtx: any;
    firstCtx.switchSession = async (sessionPath: string) => {
      const executionSessionCwd = readFakeSessionFileCwd(sessionPath, firstCtx.cwd);
      await firstPi.emit("session_shutdown", {
        reason: "resume",
        targetSessionFile: sessionPath,
      }, firstCtx);
      if (!reboundPi) {
        reboundPi = createFakePi();
        piUsereqExtension(reboundPi);
        reboundCtx = createFakeCtx(executionSessionCwd);
        reboundCtx.sessionManager.getSessionFile = () => sessionPath;
        reboundCtx.sessionManager.getSessionDir = () => path.dirname(sessionPath);
        reboundCtx.sessionManager.getCwd = () => executionSessionCwd;
        reboundCtx.cwd = executionSessionCwd;
        await reboundPi.emit("session_start", {
          reason: "resume",
          previousSessionFile: originalSessionFile,
        }, reboundCtx);
      }
      return originalSwitchSession(sessionPath);
    };

    await firstPi.commands.get("req-change")!.handler("Adjust docs", firstCtx);
    assert.ok(reboundPi);
    assert.ok(reboundCtx);
    const promptText = String(firstPi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";

    await reboundPi!.emit("before_agent_start", {}, reboundCtx);
    await reboundPi!.emit("agent_start", {}, reboundCtx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "rebound-running.ts"), "export const REBOUND_RUNNING = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/rebound-running.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const reboundCommit = spawnSync("git", ["commit", "-m", "rebound running"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(reboundCommit.status, 0, reboundCommit.stderr);

    await reboundPi!.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, reboundCtx);
    await reboundPi!.emit("agent_settled", {}, reboundCtx);

    const debugLogFiles = fs.readdirSync(path.join(projectBase, "debug-logs")).filter((fileName) => fileName.endsWith("-req-change-debug.json"));
    assert.equal(debugLogFiles.length, 1);
    const debugLog = JSON.parse(fs.readFileSync(path.join(projectBase, "debug-logs", debugLogFiles[0]!), "utf8"));
    assert.ok(
      debugLog.some(
        (entry: any) => entry.action === "workflow_closure"
          && entry.result?.should_finalize_matched_success === true,
      ),
    );
    assert.equal(process.cwd(), projectBase);
    assert.equal(reboundCtx.cwd, projectBase);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "rebound-running.ts")), true);
    assert.equal(reboundCtx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `running` is persisted before async replacement-session prompt delivery completes.
 * @details Simulates the real pi runtime behavior visible in `/tmp/debug.json`, where replacement-session `sendUserMessage(...)` does not resolve until the prompt run has already reached `agent_end`. The test proves `req-<prompt>` must transition and persist `running` immediately after prompt handoff begins, so a rebound execution-session runtime can still finalize the matched successful closure while the initiating command handler remains blocked on prompt-delivery completion.
 * @return {Promise<void>} Promise resolved after delayed prompt delivery, rebound closure, and cleanup assertions complete.
 * @throws {AssertionError} Throws when `running` is delayed until after `agent_end`, causing closure to skip merge or cleanup.
 * @satisfies REQ-227, REQ-279, REQ-281, TST-093
 */
test("replacement-session prompt delivery persists running before async sendUserMessage resolves", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_ENABLED: "enable",
      DEBUG_PROMPTS_LOG_PATH: "debug-logs",
      DEBUG_STATUS_CHANGES: "enable",
      DEBUG_WORKFLOW_EVENTS: "enable",
      DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
      DEBUG_ENABLED_PROMPTS: ["req-change"],
    });
    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(projectBase);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);

    const originalSessionFile = firstCtx.sessionManager.getSessionFile() ?? "";
    const originalSwitchSession = firstCtx.switchSession.bind(firstCtx);
    let reboundPi: FakePi | undefined;
    let reboundCtx: any;
    let resolvePromptDelivery: (() => void) | undefined;
    let handoffStatus = "";
    firstCtx.switchSession = async (
      sessionPath: string,
      options?: { withSession?: (replacementCtx: any) => Promise<void> },
    ) => {
      const executionSessionCwd = readFakeSessionFileCwd(sessionPath, firstCtx.cwd);
      await firstPi.emit("session_shutdown", {
        reason: "resume",
        targetSessionFile: sessionPath,
      }, firstCtx);
      if (!reboundPi) {
        reboundPi = createFakePi();
        piUsereqExtension(reboundPi);
        reboundCtx = createFakeCtx(executionSessionCwd);
        reboundCtx.sessionManager.getSessionFile = () => sessionPath;
        reboundCtx.sessionManager.getSessionDir = () => path.dirname(sessionPath);
        reboundCtx.sessionManager.getCwd = () => executionSessionCwd;
        reboundCtx.cwd = executionSessionCwd;
        await reboundPi.emit("session_start", {
          reason: "resume",
          previousSessionFile: originalSessionFile,
        }, reboundCtx);
      }
      const switchResult = await originalSwitchSession(sessionPath);
      const replacementCtx = {
        ...firstCtx,
        cwd: executionSessionCwd,
        sessionManager: {
          ...firstCtx.sessionManager,
          getCwd: () => executionSessionCwd,
          getSessionFile: () => sessionPath,
          getSessionDir: () => path.dirname(sessionPath),
        },
        switchSession: firstCtx.switchSession,
        async sendUserMessage(content: unknown, sendOptions?: unknown) {
          handoffStatus = firstCtx.__state.statuses.get("pi-usereq") ?? "";
          firstPi.sentUserMessages.push({ content, options: sendOptions });
          await new Promise<void>((resolve) => {
            resolvePromptDelivery = resolve;
          });
        },
      };
      await options?.withSession?.(replacementCtx);
      return switchResult;
    };

    const handlerPromise = firstPi.commands.get("req-change")!.handler("Adjust docs", firstCtx);
    for (let attempt = 0; attempt < 20 && resolvePromptDelivery === undefined; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    assert.ok(resolvePromptDelivery);
    assert.ok(reboundPi);
    assert.ok(reboundCtx);
    const promptText = String(firstPi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";

    assert.equal(
      handoffStatus,
      buildExpectedFakeStatusText({
        workflowState: "checking",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(executionBasePath),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );
    assert.equal(
      firstCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "running",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(executionBasePath),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
    );

    await reboundPi!.emit("before_agent_start", {}, reboundCtx);
    await reboundPi!.emit("agent_start", {}, reboundCtx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "delayed-running.ts"), "export const DELAYED_RUNNING = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/delayed-running.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const reboundCommit = spawnSync("git", ["commit", "-m", "delayed running"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(reboundCommit.status, 0, reboundCommit.stderr);

    await reboundPi!.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, reboundCtx);
    await reboundPi!.emit("agent_settled", {}, reboundCtx);

    const debugLogFiles = fs.readdirSync(path.join(projectBase, "debug-logs")).filter((fileName) => fileName.endsWith("-req-change-debug.json"));
    assert.equal(debugLogFiles.length, 1);
    const debugLog = JSON.parse(fs.readFileSync(path.join(projectBase, "debug-logs", debugLogFiles[0]!), "utf8"));
    assert.ok(
      debugLog.some(
        (entry: any) => entry.action === "workflow_closure"
          && entry.result?.should_finalize_matched_success === true,
      ),
    );

    resolvePromptDelivery!();
    await handlerPromise;

    assert.equal(process.cwd(), projectBase);
    assert.equal(reboundCtx.cwd, projectBase);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "delayed-running.ts")), true);
    assert.equal(reboundCtx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies late stale replacement-session prompt-delivery rejections do not abort successful worktree closure.
 * @details Simulates the real pi runtime behavior observed in `/tmp/debug.json`, where the replacement-session `sendUserMessage(...)` promise rejects with the stale-extension-context error only after prompt-end restoration switches back to the original session. The test proves the initiating `req-<prompt>` handler MUST ignore that late stale rejection once workflow ownership has already advanced beyond `running`, allowing the rebound execution-session runtime to restore `base-path`, merge from `base-path`, and delete the worktree plus branch.
 * @return {Promise<void>} Promise resolved after stale delivery rejection, matched-success closure, and cleanup assertions complete.
 * @throws {AssertionError} Throws when the late stale rejection bubbles out of the command handler or prevents merge plus cleanup.
 * @satisfies REQ-208, REQ-276, REQ-278, REQ-279, REQ-280, REQ-281, REQ-282
 */
 test("late stale replacement-session prompt-delivery rejections do not interrupt worktree closure", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_ENABLED: "enable",
      DEBUG_PROMPTS_LOG_PATH: "debug-logs",
      DEBUG_STATUS_CHANGES: "enable",
      DEBUG_WORKFLOW_EVENTS: "enable",
      DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
      DEBUG_ENABLED_PROMPTS: ["req-change"],
    });
    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(projectBase);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);

    const originalSessionFile = firstCtx.sessionManager.getSessionFile() ?? "";
    const originalSwitchSession = firstCtx.switchSession.bind(firstCtx);
    let reboundPi: FakePi | undefined;
    let reboundCtx: any;
    let rejectPromptDelivery: ((error: unknown) => void) | undefined;
    firstCtx.switchSession = async (
      sessionPath: string,
      options?: { withSession?: (replacementCtx: any) => Promise<void> },
    ) => {
      const replacementCwd = readFakeSessionFileCwd(sessionPath, firstCtx.cwd);
      await firstPi.emit("session_shutdown", {
        reason: "resume",
        targetSessionFile: sessionPath,
      }, firstCtx);
      if (!reboundPi) {
        reboundPi = createFakePi();
        piUsereqExtension(reboundPi);
        reboundCtx = createFakeCtx(replacementCwd);
        reboundCtx.sessionManager.getSessionFile = () => sessionPath;
        reboundCtx.sessionManager.getSessionDir = () => path.dirname(sessionPath);
        reboundCtx.sessionManager.getCwd = () => replacementCwd;
        reboundCtx.cwd = replacementCwd;
        await reboundPi.emit("session_start", {
          reason: "resume",
          previousSessionFile: originalSessionFile,
        }, reboundCtx);
      }
      const switchResult = await originalSwitchSession(sessionPath);
      const replacementCtx = {
        ...firstCtx,
        cwd: replacementCwd,
        sessionManager: {
          ...firstCtx.sessionManager,
          getCwd: () => replacementCwd,
          getSessionFile: () => sessionPath,
          getSessionDir: () => path.dirname(sessionPath),
        },
        switchSession: firstCtx.switchSession,
        async sendUserMessage(content: unknown, sendOptions?: unknown) {
          firstPi.sentUserMessages.push({ content, options: sendOptions });
          await new Promise<void>((_resolve, reject) => {
            rejectPromptDelivery = reject;
          });
        },
      };
      if (path.resolve(sessionPath) === path.resolve(originalSessionFile)) {
        rejectPromptDelivery?.(
          new Error("This extension ctx is stale after session replacement or reload."),
        );
        rejectPromptDelivery = undefined;
      }
      await options?.withSession?.(replacementCtx);
      return switchResult;
    };

    const handlerPromise = firstPi.commands.get("req-change")!.handler("Adjust docs", firstCtx);
    const handlerOutcomePromise = handlerPromise.then(
      () => ({ error: undefined as unknown }),
      (error: unknown) => ({ error }),
    );
    for (let attempt = 0; attempt < 20 && rejectPromptDelivery === undefined; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    assert.ok(rejectPromptDelivery);
    assert.ok(reboundPi);
    assert.ok(reboundCtx);
    const promptText = String(firstPi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = firstCtx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");

    await reboundPi!.emit("before_agent_start", {}, reboundCtx);
    await reboundPi!.emit("agent_start", {}, reboundCtx);

    const persistedContext = readPersistedPromptCommandSessionContext(executionSessionFile);
    assert.ok(persistedContext);
    reboundCtx.switchSession = async (sessionPath: string) => {
      assert.equal(path.resolve(sessionPath), path.resolve(originalSessionFile));
      const pendingPromptDeliveryRejection = rejectPromptDelivery;
      rejectPromptDelivery = undefined;
      queueMicrotask(() => {
        pendingPromptDeliveryRejection?.(
          new Error("This extension ctx is stale after session replacement or reload."),
        );
      });
      reboundCtx.cwd = projectBase;
      reboundCtx.sessionManager.getSessionFile = () => originalSessionFile;
      reboundCtx.sessionManager.getSessionDir = () => path.dirname(originalSessionFile);
      reboundCtx.sessionManager.getCwd = () => projectBase;
      process.chdir(projectBase);
      return { cancelled: false };
    };

    await Promise.race([
      reboundPi!.emit("agent_end", {
        messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
      }, reboundCtx),
      new Promise<never>((_resolve, reject) => {
        setTimeout(() => reject(new Error("agent_end timed out")), 1_000);
      }),
    ]);
    await reboundPi!.emit("agent_settled", {}, reboundCtx);
    assert.equal(rejectPromptDelivery, undefined);
    const handlerOutcome = await Promise.race([
      handlerOutcomePromise,
      new Promise<never>((_resolve, reject) => {
        setTimeout(() => reject(new Error("handler timed out")), 1_000);
      }),
    ]);
    assert.equal(handlerOutcome.error, undefined);

    const debugLogFiles = fs.readdirSync(path.join(projectBase, "debug-logs")).filter((fileName) => fileName.endsWith("-req-change-debug.json"));
    assert.equal(debugLogFiles.length, 1);
    const debugLog = JSON.parse(fs.readFileSync(path.join(projectBase, "debug-logs", debugLogFiles[0]!), "utf8"));
    assert.ok(debugLog.some((entry: any) => entry.action === "workflow_restore" && entry.result?.success === true));
    assert.ok(debugLog.some((entry: any) => entry.action === "merge" && entry.result?.success === true));
    assert.equal(process.cwd(), projectBase);
    assert.equal(reboundCtx.cwd, projectBase);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(reboundCtx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-backed prompt execution survives switch-triggered extension rebinding", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(projectBase);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);

    await firstPi.commands.get("req-change")!.handler("Adjust docs", firstCtx);
    const promptText = String(firstPi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = firstCtx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");

    const reboundPi = createFakePi();
    piUsereqExtension(reboundPi);
    const reboundCtx = createFakeCtx(executionBasePath);
    reboundCtx.sessionManager.getSessionFile = () => executionSessionFile;
    reboundCtx.sessionManager.getSessionDir = () => path.dirname(executionSessionFile);
    reboundCtx.sessionManager.getCwd = () => executionBasePath;
    reboundCtx.cwd = executionBasePath;
    await reboundPi.emit("session_start", {
      reason: "resume",
      previousSessionFile: firstCtx.sessionManager.getSessionFile(),
    }, reboundCtx);

    await reboundPi.emit("before_agent_start", {}, reboundCtx);
    await reboundPi.emit("agent_start", {}, reboundCtx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "rebound.ts"), "export const REBOUND = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/rebound.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const reboundCommit = spawnSync("git", ["commit", "-m", "rebound"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(reboundCommit.status, 0, reboundCommit.stderr);

    await reboundPi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, reboundCtx);
    await reboundPi.emit("agent_settled", {}, reboundCtx);

    assert.equal(process.cwd(), projectBase);
    assert.equal(reboundCtx.cwd, projectBase);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "rebound.ts")), true);
    assert.equal(reboundCtx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Reproduces the defect where `ctx.switchSession(sessionPath)` ignores a `withSession` option and leaves the handler-scoped ctx frozen on the pre-switch session.
 * @details Simulates the real pi SDK contract observed in `@mariozechner/pi-coding-agent`, where `ctx.switchSession(sessionPath)` accepts a single argument, never invokes caller-supplied callbacks, and never mutates `ctx.cwd` or `ctx.sessionManager`. The test proves that worktree-backed `req-<prompt>` activation must succeed against that contract by relying on the persisted session-file header and `process.cwd()` instead of the stale handler-scoped `ctx` probes. Runtime is dominated by temporary git worktree setup and teardown. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after prompt delivery, activation, and assertions complete.
 * @throws {AssertionError} Throws when prompt activation aborts even though the persisted execution-session file and the host `process.cwd()` both match the worktree path.
 * @satisfies REQ-068, REQ-208, REQ-257, REQ-271, REQ-272
 */
test("worktree-backed prompt commands activate when ctx.switchSession only accepts a single argument and leaves handler ctx stale", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    process.chdir(projectBase);
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const frozenSessionFile = ctx.sessionManager.getSessionFile() ?? "";
    const frozenSessionCwd = ctx.sessionManager.getCwd();
    ctx.switchSession = async (sessionPath: string, ..._ignored: unknown[]) => {
      // Mirror the real pi SDK: accept only sessionPath, never mutate ctx.cwd or ctx.sessionManager.
      void sessionPath;
      return { cancelled: false };
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    assert.equal(pi.sentUserMessages.length, 1);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(ctx.cwd, projectBase);
    assert.equal(ctx.sessionManager.getSessionFile(), frozenSessionFile);
    assert.equal(ctx.sessionManager.getCwd(), frozenSessionCwd);
    assert.equal(
      ctx.__state.notifications.some((entry: { message: string; level: string }) => /Prompt execution activation expected/.test(entry.message)),
      false,
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-backed prompt commands tolerate stale ctx.sessionManager probes after switchSession returns non-cancelled", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const originalSessionFile = ctx.sessionManager.getSessionFile();
    const originalSessionCwd = ctx.sessionManager.getCwd();
    const originalSwitchSession = ctx.switchSession.bind(ctx);
    ctx.switchSession = async (sessionPath: string) => {
      // Mirror the real pi SDK: session switching runs internally but ctx.sessionManager stays frozen.
      const result = await originalSwitchSession(sessionPath);
      ctx.sessionManager.getSessionFile = () => originalSessionFile;
      ctx.sessionManager.getCwd = () => originalSessionCwd;
      return result;
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    assert.equal(pi.sentUserMessages.length, 1);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(ctx.sessionManager.getSessionFile(), originalSessionFile);
    assert.equal(ctx.sessionManager.getCwd(), originalSessionCwd);
    assert.equal(
      ctx.__state.notifications.some((entry: { message: string; level: string }) => /Prompt execution activation expected/.test(entry.message)),
      false,
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-backed prompt commands tolerate a pending-persistence execution-session file when process.cwd() is aligned with worktree-path", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const originalSwitchSession = ctx.switchSession.bind(ctx);
    ctx.switchSession = async (sessionPath: string) => {
      const result = await originalSwitchSession(sessionPath);
      // Simulate pi's lazy session-file persistence: ctx.switchSession returns non-cancelled and realigns process.cwd(), but pi defers writing the session file until the first assistant flush.
      if (typeof sessionPath === "string" && fs.existsSync(sessionPath)) {
        fs.rmSync(sessionPath, { force: true });
      }
      return result;
    };

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);

    assert.equal(pi.sentUserMessages.length, 1);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionBasePath = worktreeMatch?.[2] ?? "";
    assert.equal(process.cwd(), executionBasePath);
    assert.equal(
      ctx.__state.notifications.some((entry: { message: string; level: string }) => /Prompt execution activation expected session/.test(entry.message)),
      false,
    );
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-backed prompt commands abort before prompt dispatch when the persisted execution-session header cwd diverges from worktree-path", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    const originalSwitchSession = ctx.switchSession.bind(ctx);
    ctx.switchSession = async (sessionPath: string) => {
      const result = await originalSwitchSession(sessionPath);
      // Simulate pi runtimes that persist a tampered header cwd, forcing the on-disk cwd verification to fail.
      if (typeof sessionPath === "string" && fs.existsSync(sessionPath)) {
        const tamperedHeader = `${JSON.stringify({ type: "session", cwd: projectBase })}\n`;
        fs.writeFileSync(sessionPath, tamperedHeader, "utf8");
      }
      return result;
    };

    await assert.rejects(
      pi.commands.get("req-change")!.handler("Adjust docs", ctx),
      /Prompt execution activation expected session/,
    );

    assert.equal(pi.sentUserMessages.length, 0);
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /Prompt execution activation expected session/.test(entry.message)));
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-backed successful merge stops before merge and does not restore base-path prematurely when closure verification fails", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const executionSessionFile = ctx.sessionManager.getSessionFile();
    const executionBasePath = worktreeMatch?.[2] ?? "";

    await pi.emit("before_agent_start", {}, ctx);
    await pi.emit("agent_start", {}, ctx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "restore-failed.ts"), "export const RESTORE_FAILED = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/restore-failed.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const worktreeCommit = spawnSync("git", ["commit", "-m", "worktree change"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    // Simulate a pi runtime that rewrites the execution-session header with a divergent cwd at prompt-end so closure verification must abort before merge without prematurely restoring base-path (REQ-209).
    assert.equal(typeof executionSessionFile, "string");
    if (typeof executionSessionFile === "string" && fs.existsSync(executionSessionFile)) {
      const tamperedHeader = `${JSON.stringify({ type: "session", cwd: projectBase })}\n`;
      fs.writeFileSync(executionSessionFile, tamperedHeader, "utf8");
    }
    let switchSessionCalls = 0;
    ctx.switchSession = async (_sessionPath: string) => {
      switchSessionCalls += 1;
      return { cancelled: false };
    };

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(switchSessionCalls, 0);
    assert.equal(path.resolve(process.cwd()), path.resolve(executionBasePath));
    assert.equal(path.resolve(ctx.cwd), path.resolve(executionBasePath));
    assert.equal(fs.existsSync(executionBasePath), true);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "restore-failed.ts")), false);
    assert.match(ctx.__state.statuses.get("pi-usereq") ?? "", /<accent>status:<\/accent><error>/);
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /Prompt execution finalization expected session/.test(entry.message)));
    assert.ok(readPersistedPromptCommandRuntimeState().activePromptRequest?.worktreePath === executionBasePath);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies successful closure merges from `base-path` even when end-of-session timing already moved the persisted replacement context off the worktree session.
 * @details Simulates real pi session-end timing such as automatic compaction or other CLI housekeeping that can advance the live replacement-session context back to the original base session before the `agent_end` lifecycle hook executes. The persisted command-capable context is forced to report the original base session and to reject any attempt to reattach the execution session. The test proves prompt-end closure must restore `base-path` and merge directly from `base-path` using persisted execution artifacts instead of failing on a best-effort reactivation of the worktree session.
 * @return {Promise<void>} Promise resolved after closure assertions complete.
 * @throws {AssertionError} Throws when closure attempts an execution-session reattach or skips the merge plus cleanup.
 * @satisfies REQ-208, REQ-209, REQ-282, TST-094
 */
test("worktree-backed closure merges from base-path when end-of-session timing already moved the persisted context", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_ENABLED: "enable",
      DEBUG_PROMPTS_LOG_PATH: "debug-logs",
      DEBUG_STATUS_CHANGES: "enable",
      DEBUG_WORKFLOW_EVENTS: "enable",
      DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
      DEBUG_ENABLED_PROMPTS: ["req-change"],
    });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const commandCtx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, commandCtx);

    const originalSessionFile = commandCtx.sessionManager.getSessionFile() ?? "";
    await pi.commands.get("req-change")!.handler("Adjust docs", commandCtx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = commandCtx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");

    await pi.emit("before_agent_start", {}, commandCtx);
    await pi.emit("agent_start", {}, commandCtx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "base-merge.ts"), "export const BASE_MERGE = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/base-merge.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const worktreeCommit = spawnSync("git", ["commit", "-m", "base merge"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    const persistedContext = readPersistedPromptCommandSessionContext(executionSessionFile) as any;
    assert.ok(persistedContext);
    persistedContext.cwd = projectBase;
    persistedContext.sessionManager.getSessionFile = () => originalSessionFile;
    persistedContext.sessionManager.getSessionDir = () => path.dirname(originalSessionFile);
    persistedContext.sessionManager.getCwd = () => projectBase;
    persistedContext.switchSession = async (sessionPath: string) => {
      if (path.resolve(sessionPath) !== path.resolve(originalSessionFile)) {
        throw new Error(`Unexpected execution-session reattach: ${sessionPath}`);
      }
      process.chdir(projectBase);
      return { cancelled: false };
    };

    const eventCtx = createFakeCtx(projectBase);
    eventCtx.sessionManager.getSessionFile = () => originalSessionFile;
    eventCtx.sessionManager.getSessionDir = () => path.dirname(originalSessionFile);
    eventCtx.sessionManager.getCwd = () => projectBase;
    eventCtx.cwd = projectBase;
    delete eventCtx.switchSession;
    process.chdir(projectBase);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, eventCtx);
    await pi.emit("agent_settled", {}, eventCtx);

    const debugLogFiles = fs.readdirSync(path.join(projectBase, "debug-logs")).filter((fileName) => fileName.endsWith("-req-change-debug.json"));
    assert.equal(debugLogFiles.length, 1);
    const debugLog = JSON.parse(fs.readFileSync(path.join(projectBase, "debug-logs", debugLogFiles[0]!), "utf8"));
    assert.ok(debugLog.some((entry: any) => entry.action === "workflow_restore" && entry.result?.success === true));
    assert.ok(debugLog.some((entry: any) => entry.action === "merge" && entry.result?.success === true));
    assert.equal(process.cwd(), projectBase);
    assert.equal(eventCtx.cwd, projectBase);
    assert.ok(fs.existsSync(path.join(projectBase, "src", "base-merge.ts")));
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(eventCtx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies matched successful closure ignores stale session-switch errors after restored base-path verification.
 * @details Simulates the real pi runtime behavior observed in `/tmp/debug.json`, where switching the persisted command-capable replacement-session context back to the original session completes the base-path reattachment but still surfaces the stale-extension-context error from the invalidated execution-session closure. The test proves prompt-end closure MUST treat that stale switch error as ignorable after the restored base session verifies successfully, then continue the fast-forward merge plus worktree deletion.
 * @return {Promise<void>} Promise resolved after restored-base verification, merge, and cleanup assertions complete.
 * @throws {AssertionError} Throws when the stale restore-switch error prevents merge plus cleanup.
 * @satisfies REQ-208, REQ-276, REQ-280, REQ-282
 */
 test("worktree-backed closure ignores stale restore-switch errors after base-path verification", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_ENABLED: "enable",
      DEBUG_PROMPTS_LOG_PATH: "debug-logs",
      DEBUG_STATUS_CHANGES: "enable",
      DEBUG_WORKFLOW_EVENTS: "enable",
      DEBUG_LOG_ON_STATUS: [...DEBUG_WORKFLOW_STATES],
      DEBUG_ENABLED_PROMPTS: ["req-change"],
    });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const commandCtx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, commandCtx);

    const originalSessionFile = commandCtx.sessionManager.getSessionFile() ?? "";
    await pi.commands.get("req-change")!.handler("Adjust docs", commandCtx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    const worktreeName = worktreeMatch?.[1] ?? "";
    const executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = commandCtx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");

    await pi.emit("before_agent_start", {}, commandCtx);
    await pi.emit("agent_start", {}, commandCtx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "stale-restore.ts"), "export const STALE_RESTORE = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/stale-restore.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    const worktreeCommit = spawnSync("git", ["commit", "-m", "stale restore"], { cwd: executionBasePath, encoding: "utf8" });
    assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

    const persistedContext = readPersistedPromptCommandSessionContext(executionSessionFile) as any;
    assert.ok(persistedContext);
    persistedContext.cwd = projectBase;
    persistedContext.sessionManager.getSessionFile = () => originalSessionFile;
    persistedContext.sessionManager.getSessionDir = () => path.dirname(originalSessionFile);
    persistedContext.sessionManager.getCwd = () => projectBase;
    persistedContext.switchSession = async (sessionPath: string) => {
      assert.equal(path.resolve(sessionPath), path.resolve(originalSessionFile));
      process.chdir(projectBase);
      persistedContext.cwd = projectBase;
      throw new Error("This extension ctx is stale after session replacement or reload.");
    };

    const eventCtx = createFakeCtx(projectBase);
    eventCtx.sessionManager.getSessionFile = () => originalSessionFile;
    eventCtx.sessionManager.getSessionDir = () => path.dirname(originalSessionFile);
    eventCtx.sessionManager.getCwd = () => projectBase;
    eventCtx.cwd = projectBase;
    delete eventCtx.switchSession;
    process.chdir(projectBase);

    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, eventCtx);
    await pi.emit("agent_settled", {}, eventCtx);

    const debugLogFiles = fs.readdirSync(path.join(projectBase, "debug-logs")).filter((fileName) => fileName.endsWith("-req-change-debug.json"));
    assert.equal(debugLogFiles.length, 1);
    const debugLog = JSON.parse(fs.readFileSync(path.join(projectBase, "debug-logs", debugLogFiles[0]!), "utf8"));
    assert.ok(debugLog.some((entry: any) => entry.action === "workflow_restore" && entry.result?.success === true));
    assert.ok(debugLog.some((entry: any) => entry.action === "merge" && entry.result?.success === true));
    assert.equal(process.cwd(), projectBase);
    assert.equal(eventCtx.cwd, projectBase);
    assert.equal(fs.existsSync(executionBasePath), false);
    assert.equal(fs.existsSync(path.join(projectBase, "src", "stale-restore.ts")), true);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${worktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(eventCtx.__state.notifications.filter((entry: { message: string; level: string }) => entry.level === "error").length, 0);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("worktree-backed prompt commands abort before prompt dispatch when post-create verification fails", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const originalExistsSync = fs.existsSync;
  let failedWorktreeName = "";
  let failedWorktreePath = "";
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    setPromptCommandPostCreateHookForTests(({ worktreeDir, worktreeRootPath, worktreePath }) => {
      failedWorktreeName = worktreeDir;
      failedWorktreePath = worktreePath;
      fs.existsSync = ((candidatePath: Parameters<typeof fs.existsSync>[0]) => {
        const normalizedPath = typeof candidatePath === "string" ? candidatePath : String(candidatePath);
        if (normalizedPath === worktreePath || normalizedPath === worktreeRootPath) {
          return false;
        }
        return originalExistsSync(candidatePath);
      }) as typeof fs.existsSync;
    });

    await assert.rejects(
      pi.commands.get("req-change")!.handler("Adjust docs", ctx),
      /ERROR: Worktree verification failed/,
    );

    assert.equal(pi.sentUserMessages.length, 0);
    fs.existsSync = originalExistsSync;
    assert.equal(fs.existsSync(failedWorktreePath), false);
    assert.notEqual(failedWorktreeName, "");
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${failedWorktreeName}`], {
        cwd: projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) => /Worktree verification failed/.test(entry.message)));
  } finally {
    fs.existsSync = originalExistsSync;
    setPromptCommandPostCreateHookForTests(undefined);
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies req-<prompt> commands keep working when non-required custom tools are removed and fail closed when workflow-required tools are unregistered or disabled.
 * @satisfies TST-066, REQ-220, REQ-1071, REQ-1072
 */
test("prompt commands remain functional when non-required custom tools are removed and reject fail-closed when workflow-required tools are missing", async () => {
  clearPersistedPromptCommandRuntimeState();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_ENABLED: "disable" });
    const requiredAnalyzeTools = new Set([
      "req-search",
      "req-files-search",
      "req-srs-lookup",
      "req-trace",
      "req-srs-lint",
      "req-result-json-validator",
    ]);

    // (a) Removing all non-required custom tools keeps req-analyze working
    const pi = createFakePi();
    piUsereqExtension(pi);
    for (let i = pi.tools.length - 1; i >= 0; i -= 1) {
      if (!requiredAnalyzeTools.has(pi.tools[i]!.name)) {
        pi.tools.splice(i, 1);
      }
    }
    const ctx = createFakeCtx(projectBase);

    await pi.commands.get("req-analyze")!.handler("Inspect src/index.ts", ctx);

    assert.equal(pi.sentUserMessages.length, 1);
    assert.match(String(pi.sentUserMessages[0]?.content ?? ""), /Inspect src\/index\.ts/);

    // (b) Removing a workflow-required custom tool rejects fail-closed with ReqError
    clearPersistedPromptCommandRuntimeState();
    const piMissingRequired = createFakePi();
    piUsereqExtension(piMissingRequired);
    const validatorIdx = piMissingRequired.tools.findIndex((tool: { name: string }) => tool.name === "req-result-json-validator");
    assert.ok(validatorIdx >= 0, "expected req-result-json-validator in registered tools");
    piMissingRequired.tools.splice(validatorIdx, 1);
    const ctxMissing = createFakeCtx(projectBase);

    await assert.rejects(
      async () => {
        await piMissingRequired.commands.get("req-analyze")!.handler("Inspect src/index.ts", ctxMissing);
      },
      /ERROR: Required tools are not registered or accessible! Missing or disabled: .*req-result-json-validator/,
    );
    assert.equal(piMissingRequired.sentUserMessages.length, 0);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("embedded pi CLI tool inventory covers powershell, codemode, and tool_search with codemode default-enabled and tool_search default-disabled", () => {
  const expectedEmbeddedToolNames = [
    "read",
    "bash",
    "powershell",
    "edit",
    "write",
    "grep",
    "find",
    "ls",
    "codemode",
    "tool_search",
  ];
  const expectedDefaultEmbeddedToolNames = [
    "read",
    "bash",
    "powershell",
    "edit",
    "write",
    "grep",
    "find",
    "ls",
    "codemode",
  ];

  assert.deepEqual([...PI_USEREQ_EMBEDDED_TOOL_NAMES], expectedEmbeddedToolNames);
  assert.deepEqual([...PI_USEREQ_DEFAULT_EMBEDDED_TOOL_NAMES], expectedDefaultEmbeddedToolNames);
  assert.deepEqual(
    PI_USEREQ_STARTUP_TOOL_NAMES.filter((toolName) => (PI_USEREQ_EMBEDDED_TOOL_NAMES as readonly string[]).includes(toolName)),
    expectedEmbeddedToolNames,
  );
  assert.ok((PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES as readonly string[]).includes("codemode"));
  assert.ok(!(PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES as readonly string[]).includes("tool_search"));
  assert.deepEqual(normalizeEnabledPiUsereqTools(undefined), [...PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES]);
  assert.deepEqual(normalizeEnabledPiUsereqTools(["tool_search"]), ["tool_search"]);
  assert.ok(comparePiUsereqStartupToolNames("codemode", "tool_search") < 0);
  for (const defaultEmbeddedToolName of PI_USEREQ_DEFAULT_EMBEDDED_TOOL_NAMES) {
    assert.ok(comparePiUsereqStartupToolNames(defaultEmbeddedToolName, "tool_search") < 0);
  }
});

test("legacy shipped default enabled-tools selections resolve to the current default-enabled selection while customized selections stay verbatim", () => {
  for (const legacySelection of PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTIONS) {
    assert.deepEqual(normalizeEnabledPiUsereqTools([...legacySelection]), [...PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES]);
    assert.deepEqual(
      normalizeEnabledPiUsereqTools([...legacySelection].sort().reverse()),
      [...PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES],
    );
  }
  assert.deepEqual(
    normalizeEnabledPiUsereqTools([...PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES]),
    [...PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES],
  );
  assert.deepEqual(normalizeEnabledPiUsereqTools([]), []);
  assert.deepEqual(normalizeEnabledPiUsereqTools(["tool_search"]), ["tool_search"]);
  assert.deepEqual(normalizeEnabledPiUsereqTools(["req-files-tokens", "req-static-check"]), [
    "req-files-tokens",
    "req-static-check",
  ]);

  const legacyCwd = createTempDir("pi-usereq-legacy-tools-");
  try {
    const legacyConfig = getDefaultConfig(legacyCwd);
    legacyConfig["enabled-tools"] = [...PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTIONS.at(-1)!];
    saveFixtureConfigs(legacyCwd, legacyConfig);
    assert.deepEqual(loadConfig(legacyCwd)["enabled-tools"], [...PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES]);
  } finally {
    fs.rmSync(legacyCwd, { recursive: true, force: true });
  }
});

test("session_start applies configured pi-usereq startup tools", async () => {
  const cwd = createTempDir("pi-usereq-tools-startup-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  saveFixtureConfigs(cwd, {
    ...getDefaultConfig(cwd),
    "enabled-tools": ["req-files-tokens", "req-static-check"],
  });

  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);
  await pi.emit("session_start", { reason: "startup" }, ctx);

  const activeTools = new Set(pi.getActiveTools());
  assert.deepEqual([...activeTools].sort(), ["req-files-tokens", "req-static-check"]);
  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 0,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
    }),
  );
});

/**
 * @brief Verifies the status bar prepends runtime extension identity before the `status` field.
 * @details Emits `session_start`, reads the rendered footer text, and asserts the prefix starts with the runtime package name plus `v<version>` before `status:` using the same accent-label and warning-value markers used by other non-error status fields. Runtime is O(1). Side effects are limited to temporary filesystem mutation and in-memory status capture.
 * @return {Promise<void>} Promise resolved after the status-prefix assertion completes.
 * @throws {AssertionError} Throws when the footer omits or misorders the runtime extension identity prefix.
 * @satisfies TST-031, TST-033, TST-049
 */
test("session_start status bar prepends runtime extension identity before status", async () => {
  const cwd = createTempDir("pi-usereq-extension-identity-status-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);

  await pi.emit("session_start", { reason: "startup" }, ctx);

  const statusText = ctx.__state.statuses.get("pi-usereq") ?? "";
  const expectedPrefix = `${buildExpectedFakeExtensionIdentityStatusField()}${formatFakeThemeForeground("dim", " • ")}${formatFakeThemeForeground("accent", "status:")}`;
  assert.ok(statusText.startsWith(expectedPrefix));
});

test("session_start renders the 0-percent context icon when context usage is empty", async () => {
  const cwd = createTempDir("pi-usereq-context-empty-status-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd, { selects: [] }, {
    getContextUsage: () => ({ tokens: 0, contextWindow: 1000, percent: 0 }),
  });

  await pi.emit("session_start", { reason: "startup" }, ctx);

  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 0,
      contextPercent: 0,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
    }),
  );
});

/**
 * @brief Verifies direct status renders refresh context usage before drawing the footer.
 * @details Exercises `renderPiUsereqStatus(...)` without going through an intercepted lifecycle hook, then mutates the fake `getContextUsage()` result to simulate a post-compaction context reset. The test proves direct rerender call sites must fetch fresh context usage so the `context:` gauge updates immediately instead of reusing stale controller state.
 * @return {void} No return value.
 * @throws {AssertionError} Throws when a direct render ignores the live `getContextUsage()` snapshot or fails to clear the gauge after context reset.
 * @satisfies REQ-118, REQ-119, REQ-122, REQ-284
 */
test("direct status rerenders refresh the context gauge after context reset", () => {
  const cwd = createTempDir("pi-usereq-context-direct-render-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const controller = createPiUsereqStatusController();
  setPiUsereqStatusConfig(controller, getDefaultConfig(cwd));
  const contextUsage: { tokens: number | null; contextWindow: number; percent: number | null } = {
    tokens: 910,
    contextWindow: 1000,
    percent: 91,
  };
  const ctx = createFakeCtx(cwd, { selects: [] }, {
    getContextUsage: () => ({ ...contextUsage }),
  });

  renderPiUsereqStatus(controller, ctx);
  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 10,
      contextPercent: 91,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
    }),
  );

  contextUsage.tokens = null;
  contextUsage.percent = null;
  renderPiUsereqStatus(controller, ctx);
  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 0,
      contextPercent: null,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
    }),
  );
});

/**
 * @brief Verifies stale replacement contexts do not break workflow-state rendering.
 * @details Simulates the guarded pi runtime error thrown when an extension context is accessed after session replacement or reload. The test proves workflow-state updates must preserve internal state while suppressing stale-context render failures instead of surfacing extension errors.
 * @return {void} No return value.
 * @throws {AssertionError} Throws when stale-context rendering escapes or leaves the stale context cached for later renders.
 * @satisfies REQ-280, TST-092
 */
test("stale replacement contexts do not break workflow-state rendering", () => {
  const cwd = createTempDir("pi-usereq-stale-render-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const controller = createPiUsereqStatusController();
  setPiUsereqStatusConfig(controller, getDefaultConfig(cwd));
  const staleCtx = createFakeCtx(cwd);
  Object.defineProperty(staleCtx, "ui", {
    configurable: true,
    get() {
      throw new Error("This extension instance is stale after session replacement or reload. Use the provided replacement-session context instead.");
    },
  });

  assert.doesNotThrow(() => {
    setPiUsereqWorkflowState(controller, "running", staleCtx);
  });
  assert.equal(controller.state.workflowState, "running");
  assert.equal(controller.latestContext, undefined);
});

/**
 * @brief Verifies a disposed status controller never restarts its ticker after the post-handoff `running` transition.
 * @details Reproduces the live pi runtime defect reported for `/tmp/PI-useReq/shellScripts-work-20261127101212-req-fix`: `ctx.switchSession(...)` delivers a switch-triggered `session_shutdown` that disposes the initiating controller, while the still-running command handler records the post-handoff `running` transition on that controller through the valid replacement-session context. Before the fix that transition restarted the disposed controller's 1-second ticker, which kept re-rendering `<prompt> ➔ running` with growing elapsed timers every second and overwrote the terminal `error` status bar the replacement controller rendered at `agent_settled` for the `result` "error" closure. The test drives the exact sequence at the unit level — in-flight `checking` transition, disposal, post-handoff `running` transition, direct render — and asserts the ticker stays stopped while the one-shot renders still emit, the workflow state still advances to `running`, and the process-scoped store still receives it for the replacement controller. Runtime is O(1) plus one git branch probe per render. Side effects are limited to temporary directory creation and process-scoped state mutation.
 * @return {void} No return value.
 * @throws {AssertionError} Throws when the disposed controller restarts its ticker, stops rendering or persisting the post-handoff transition, or leaves the workflow state unchanged.
 * @satisfies REQ-837, REQ-838, REQ-839, TST-271
 */
test("disposed status controller never restarts its ticker after the post-handoff running transition", () => {
  const cwd = createTempDir("pi-usereq-disposed-controller-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  clearPersistedPromptCommandRuntimeState();
  const controller = createPiUsereqStatusController();
  setPiUsereqStatusConfig(controller, getDefaultConfig(cwd));
  const ctx = createFakeCtx(cwd, { selects: [] });
  const renderedStatuses: string[] = [];
  const originalSetStatus = ctx.ui.setStatus.bind(ctx.ui);
  ctx.ui.setStatus = (key: string, value?: string) => {
    if (key === "pi-usereq" && value !== undefined) {
      renderedStatuses.push(value);
    }
    originalSetStatus(key, value);
  };

  // Arrange: the initiating controller enters the in-flight `checking` state before
  // ctx.switchSession(...) tears its extension instance down.
  setPiUsereqWorkflowState(controller, "checking", ctx);
  assert.equal(controller.state.workflowState, "checking");
  assert.notEqual(controller.tickHandle, undefined);

  // Act: the switch-triggered session_shutdown disposes the controller, then the
  // still-running command handler records the post-handoff `running` transition on
  // that disposed controller through the valid replacement-session context.
  disposePiUsereqStatusController(controller);
  assert.equal(controller.disposed, true);
  assert.equal(controller.tickHandle, undefined);
  const statusCountAfterDisposal = renderedStatuses.length;
  setPiUsereqWorkflowState(controller, "running", ctx);
  renderPiUsereqStatus(controller, ctx);

  // Assert: no ticker restarts on the disposed controller, while the one-shot renders
  // still emit, the state advances to `running`, and the transition reaches the
  // process-scoped store so the replacement-session controller adopts it.
  assert.equal(controller.tickHandle, undefined);
  assert.ok(renderedStatuses.length > statusCountAfterDisposal);
  assert.equal(controller.latestContext, ctx);
  assert.equal(controller.state.workflowState, "running");
  assert.equal(readPersistedPromptCommandRuntimeState().workflowState, "running");
  clearPersistedPromptCommandRuntimeState();
  fs.rmSync(cwd, { recursive: true, force: true });
});

test("extension registers wrappers for all pi-usereq status hooks", () => {
  const pi = createFakePi();
  piUsereqExtension(pi);

  assert.deepEqual(
    [...pi.eventHandlers.keys()].sort(),
    [
      "after_provider_response",
      "agent_end",
      "agent_settled",
      "agent_start",
      "before_agent_start",
      "before_provider_request",
      "context",
      "input",
      "message_end",
      "message_start",
      "message_update",
      "model_select",
      "resources_discover",
      "session_before_compact",
      "session_before_fork",
      "session_before_switch",
      "session_before_tree",
      "session_compact",
      "session_shutdown",
      "session_start",
      "session_tree",
      "tool_call",
      "tool_execution_end",
      "tool_execution_start",
      "tool_execution_update",
      "tool_result",
      "turn_end",
      "turn_start",
      "user_bash",
    ],
  );
});

test("context hook refreshes context usage and rounds progress cells upward", async () => {
  const cwd = createTempDir("pi-usereq-context-status-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const contextUsage = { tokens: 0, contextWindow: 1000, percent: 0 };
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd, { selects: [] }, {
    getContextUsage: () => ({ ...contextUsage }),
  });

  await pi.emit("session_start", { reason: "startup" }, ctx);
  contextUsage.tokens = 191;
  contextUsage.percent = 19.1;
  await pi.emit("context", { messages: [] }, ctx);

  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 2,
      contextPercent: 19.1,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
    }),
  );
});

/**
 * @brief Verifies context-gauge icon cutovers below the error range.
 * @details Replays deterministic context percentages at documented threshold boundaries below `90%` so the status bar proves the `▕▂▏`, `▕▄▏`, `▕▆▏`, and `▕█▏` transitions while rendering every non-error band with the same warning-token color used by the `status` value. Runtime is O(n) in case count. Side effects are limited to in-memory status updates.
 * @return {Promise<void>} Promise resolved after all threshold assertions complete.
 * @throws {AssertionError} Throws when any threshold renders the wrong icon or low-band color.
 * @satisfies REQ-122, REQ-126, TST-096
 */
test("context hook applies warning-colored quarter-threshold gauge icons below the error range", async () => {
  const cwd = createTempDir("pi-usereq-context-threshold-status-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const contextUsage = { tokens: 0, contextWindow: 1000, percent: 0 };
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd, { selects: [] }, {
    getContextUsage: () => ({ ...contextUsage }),
  });

  await pi.emit("session_start", { reason: "startup" }, ctx);

  for (const percent of [24.9, 25, 49.9, 50, 74.9, 75, 89.9]) {
    contextUsage.tokens = Math.round(percent * 10);
    contextUsage.percent = percent;
    await pi.emit("context", { messages: [] }, ctx);

    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        basePath: buildExpectedFakeBasePath(cwd),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: Math.ceil(percent / 10),
        contextPercent: percent,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      }),
      `unexpected context icon at ${percent}%`,
    );
  }
});

test("context hook renders the error full context icon when usage exceeds ninety percent", async () => {
  const cwd = createTempDir("pi-usereq-context-full-status-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const contextUsage = { tokens: 910, contextWindow: 1000, percent: 91 };
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd, { selects: [] }, {
    getContextUsage: () => ({ ...contextUsage }),
  });

  await pi.emit("session_start", { reason: "startup" }, ctx);
  await pi.emit("context", { messages: [] }, ctx);

  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 10,
      contextPercent: 91,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
    }),
  );
});

test("status overflow-threshold context icon uses only CLI-supported theme tokens", async () => {
  const cwd = createTempDir("pi-usereq-context-theme-contract-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const usedColors = new Set<string>();
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd, { selects: [] }, {
    getContextUsage: () => ({ tokens: 1000, contextWindow: 1000, percent: 100 }),
    theme: {
      fg(color: string, text: string) {
        assert.ok(["accent", "warning", "dim", "error"].includes(color));
        usedColors.add(color);
        return formatFakeThemeForeground(color, text);
      },
      bgFromFg(color: string, text: string) {
        assert.ok(["accent", "warning"].includes(color));
        return formatFakeThemeBackgroundFromForeground(color, text);
      },
      bold(text: string) {
        return `<bold>${text}</bold>`;
      },
    },
  });

  await pi.emit("session_start", { reason: "startup" }, ctx);
  await pi.emit("context", { messages: [] }, ctx);

  assert.ok(usedColors.has("error"));
  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 10,
      contextPercent: 100,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
    }),
  );
});

test("orchestration elapsed timers tick live, restart per orchestration, and accumulate per context and session", async () => {
  // REQ-803/REQ-805/REQ-807/REQ-808/REQ-810/TST-255: the three elapsed timers start at zero
  // together, tick concurrently through one shared live update logic while an orchestration is
  // in flight, restart `running_timer` from zero on every new orchestration, keep
  // `context_timer` counting across orchestrations launched on an already-present context,
  // accumulate `session_timer` without reset, and absorb aborted orchestrations into the
  // accumulators (REQ-159).
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, { GIT_WORKTREE_ENABLED: "disable" });
  const originalDateNow = Date.now;
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  let nowMs = 0;
  const intervalCallbacks: Array<() => void> = [];
  const clearedHandles: Array<number> = [];
  Date.now = () => nowMs;
  globalThis.setInterval = ((callback: TimerHandler) => {
    intervalCallbacks.push(callback as () => void);
    return intervalCallbacks.length;
  }) as unknown as typeof setInterval;
  globalThis.clearInterval = ((handle: ReturnType<typeof setInterval>) => {
    clearedHandles.push(Number(handle));
  }) as unknown as typeof clearInterval;

  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(cwd);

    await pi.emit("session_start", { reason: "startup" }, ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00<\/warning>/,
    );

    // First orchestration on the empty context: the three timers count in unison.
    await pi.commands.get("req-analyze")!.handler("Inspect src", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 61_000;
    intervalCallbacks[0]!();
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 1:01 ⌚︎1:01 ⌛︎1:01<\/warning>/,
    );

    await pi.emit("agent_start", {}, ctx);
    nowMs = 65_000;
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Completed.") }],
        },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 1:05 ⌚︎1:05 ⌛︎1:05",
      }),
    );

    // Second orchestration on the already-present context: `running_timer` restarts from zero
    // while `context_timer` keeps counting and `session_timer` accumulates without reset.
    ctx.sessionManager.appendMessage({ role: "user", content: "Continue with the change." });
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 0:00 ⌚︎1:05 ⌛︎1:05<\/warning>/,
    );

    nowMs = 125_000;
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "aborted",
          content: [],
        },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 1:00 ⌚︎2:05 ⌛︎2:05",
      }),
    );
    assert.ok(clearedHandles.length >= 2);
  } finally {
    Date.now = originalDateNow;
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("new agentic flow after /new restarts the context timer from zero on the empty context", async () => {
  // REQ-805/REQ-806/TST-255: after `/new` (session_start reason `new`) rebinds the runtime on
  // a fresh empty session while the process-scoped store still carries the previous context's
  // accumulated orchestration durations, the first orchestration launched on that empty
  // context must detect the empty session-entry surface and restart `context_timer` from zero
  // while `session_timer` keeps its process-lifetime accumulation.
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, { GIT_WORKTREE_ENABLED: "disable" });
  const originalDateNow = Date.now;
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  let nowMs = 0;
  const intervalCallbacks: Array<() => void> = [];
  Date.now = () => nowMs;
  globalThis.setInterval = ((callback: TimerHandler) => {
    intervalCallbacks.push(callback as () => void);
    return intervalCallbacks.length;
  }) as unknown as typeof setInterval;
  globalThis.clearInterval = ((handle: ReturnType<typeof setInterval>) => {
    void handle;
  }) as unknown as typeof clearInterval;

  try {
    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(cwd);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);
    await firstPi.commands.get("req-analyze")!.handler("Inspect src", firstCtx);
    nowMs = 61_000;
    await firstPi.emit("agent_start", {}, firstCtx);
    await firstPi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Completed.") }],
        },
      ],
    }, firstCtx);
    await firstPi.emit("agent_settled", {}, firstCtx);
    assert.match(
      firstCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 1:01 ⌚︎1:01 ⌛︎1:01<\/warning>/,
    );

    // `/new` rebinds the runtime on a fresh empty session; the process-scoped store keeps the
    // previous context's accumulated durations visible until the next orchestration starts.
    const newPi = createFakePi();
    piUsereqExtension(newPi);
    const newCtx = createFakeCtx(cwd);
    await newPi.emit("session_start", {
      reason: "new",
      previousSessionFile: "/tmp/previous-session.jsonl",
    }, newCtx);
    assert.match(
      newCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 1:01 ⌚︎1:01 ⌛︎1:01<\/warning>/,
    );

    // First orchestration on the empty context: `context_timer` must restart from zero while
    // `session_timer` keeps accumulating the process-lifetime total.
    await newPi.commands.get("req-analyze")!.handler("Inspect src again", newCtx);
    await newPi.emit("agent_start", {}, newCtx);
    nowMs = 62_000;
    intervalCallbacks[1]!();
    assert.match(
      newCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 0:01 ⌚︎0:01 ⌛︎1:02<\/warning>/,
    );

    nowMs = 122_000;
    await newPi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Completed.") }],
        },
      ],
    }, newCtx);
    await newPi.emit("agent_settled", {}, newCtx);
    assert.equal(
      newCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 1:01 ⌚︎1:01 ⌛︎2:02",
      }),
    );
  } finally {
    Date.now = originalDateNow;
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("new agentic flow after /new resets the context timer even when the command-time entry probe misreports", async () => {
  // REQ-805/REQ-806/TST-255: the `/new` session replacement is the authoritative boundary that
  // starts a new, empty context. The first orchestration launched after it must restart
  // `context_timer` from zero even when the live command-time session-entry probe cannot report
  // the fresh-session emptiness (for example a stale session-manager surface resolved through
  // the command context), because the context-timer accumulator otherwise carries the previous
  // context's total into the new context forever.
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, { GIT_WORKTREE_ENABLED: "disable" });
  const originalDateNow = Date.now;
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  let nowMs = 0;
  const intervalCallbacks: Array<() => void> = [];
  Date.now = () => nowMs;
  globalThis.setInterval = ((callback: TimerHandler) => {
    intervalCallbacks.push(callback as () => void);
    return intervalCallbacks.length;
  }) as unknown as typeof setInterval;
  globalThis.clearInterval = ((handle: ReturnType<typeof setInterval>) => {
    void handle;
  }) as unknown as typeof clearInterval;

  try {
    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(cwd);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);
    await firstPi.commands.get("req-analyze")!.handler("Inspect src", firstCtx);
    nowMs = 61_000;
    await firstPi.emit("agent_start", {}, firstCtx);
    await firstPi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Completed.") }],
        },
      ],
    }, firstCtx);
    await firstPi.emit("agent_settled", {}, firstCtx);
    assert.match(
      firstCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 1:01 ⌚︎1:01 ⌛︎1:01<\/warning>/,
    );

    // `/new` rebinds the runtime on a fresh empty session, but the command context handed to
    // the first flow misreports the session-entry surface as already-populated.
    const newPi = createFakePi();
    piUsereqExtension(newPi);
    const newCtx = createFakeCtx(cwd);
    newCtx.sessionManager.getEntries = () => [
      { id: "stale-entry", type: "message", message: { role: "user", content: "stale" } },
    ];
    await newPi.emit("session_start", {
      reason: "new",
      previousSessionFile: "/tmp/previous-session.jsonl",
    }, newCtx);

    // First orchestration on the empty context: the `/new` boundary fact must force the
    // `context_timer` restart while `session_timer` keeps accumulating.
    await newPi.commands.get("req-analyze")!.handler("Inspect src again", newCtx);
    await newPi.emit("agent_start", {}, newCtx);
    nowMs = 62_000;
    intervalCallbacks[1]!();
    assert.match(
      newCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 0:01 ⌚︎0:01 ⌛︎1:02<\/warning>/,
    );
  } finally {
    Date.now = originalDateNow;
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("elapsed timers persist across new-session rebinding and reload closes in-flight orchestrations", async () => {
  // REQ-807/REQ-809/REQ-217/TST-063: elapsed accumulators survive `/new` rebinding because the
  // process-scoped store restores them, `session_timer` never resets during the process
  // lifetime, and `reload` closes an in-flight orchestration by freezing `running_timer` and
  // absorbing its duration into `context_timer` plus `session_timer` instead of resetting any
  // timer.
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, { GIT_WORKTREE_ENABLED: "disable" });
  const originalDateNow = Date.now;
  let nowMs = 0;
  Date.now = () => nowMs;

  try {
    const firstPi = createFakePi();
    piUsereqExtension(firstPi);
    const firstCtx = createFakeCtx(cwd);
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);
    await firstPi.commands.get("req-analyze")!.handler("Inspect src", firstCtx);
    await firstPi.emit("agent_start", {}, firstCtx);
    nowMs = 61_000;
    await firstPi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Completed.") }],
        },
      ],
    }, firstCtx);
    await firstPi.emit("agent_settled", {}, firstCtx);
    assert.match(
      firstCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 1:01 ⌚︎1:01 ⌛︎1:01<\/warning>/,
    );
    await firstPi.emit("session_shutdown", {}, firstCtx);

    const newPi = createFakePi();
    piUsereqExtension(newPi);
    const newCtx = createFakeCtx(cwd);
    await newPi.emit("session_start", {
      reason: "new",
      previousSessionFile: "/tmp/previous-session.jsonl",
    }, newCtx);
    assert.match(
      newCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 1:01 ⌚︎1:01 ⌛︎1:01<\/warning>/,
    );

    // In-flight orchestration on the replacement: `reload` must close it and keep every timer
    // monotonic instead of resetting any accumulator.
    await newPi.commands.get("req-change")!.handler("Adjust docs", newCtx);
    await newPi.emit("agent_start", {}, newCtx);
    nowMs = 120_000;
    const reloadPi = createFakePi();
    piUsereqExtension(reloadPi);
    const reloadCtx = createFakeCtx(cwd);
    await reloadPi.emit("session_start", { reason: "reload" }, reloadCtx);
    assert.match(
      reloadCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 0:59 ⌚︎0:59 ⌛︎2:00<\/warning>/,
    );
  } finally {
    Date.now = originalDateNow;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("rebound runtime freezes elapsed timers adopted from a terminal orchestration closed by another instance", async () => {
  // REQ-803/REQ-804/REQ-808/REQ-159/REQ-809: when the initiating runtime closes the
  // orchestration at its terminal workflow transition, a replacement runtime bound while the
  // orchestration was in flight must stop its live ticking by adopting the frozen
  // process-scoped timer facts, keep the accumulated durations intact, and resume counting
  // only when a new orchestration starts.
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, { GIT_WORKTREE_ENABLED: "disable" });
  const originalDateNow = Date.now;
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  let nowMs = 0;
  const intervalCallbacks: Array<() => void> = [];
  const clearedHandles: Array<number> = [];
  Date.now = () => nowMs;
  globalThis.setInterval = ((callback: TimerHandler) => {
    intervalCallbacks.push(callback as () => void);
    return intervalCallbacks.length;
  }) as unknown as typeof setInterval;
  globalThis.clearInterval = ((handle: ReturnType<typeof setInterval>) => {
    clearedHandles.push(Number(handle));
  }) as unknown as typeof clearInterval;

  try {
    const initiatingPi = createFakePi();
    piUsereqExtension(initiatingPi);
    const initiatingCtx = createFakeCtx(cwd);
    await initiatingPi.emit("session_start", { reason: "startup" }, initiatingCtx);
    await initiatingPi.commands.get("req-analyze")!.handler("Inspect src", initiatingCtx);
    nowMs = 61_000;
    await initiatingPi.emit("agent_start", {}, initiatingCtx);

    // Replacement runtime binds while the orchestration is in flight: it restores the
    // in-flight start timestamp and keeps ticking.
    const reboundPi = createFakePi();
    piUsereqExtension(reboundPi);
    const reboundCtx = createFakeCtx(cwd);
    await reboundPi.emit("session_start", { reason: "new" }, reboundCtx);

    // The initiating runtime terminates the orchestration: `running_timer` freezes at the
    // executed duration and the duration is absorbed into the context plus session
    // accumulators.
    nowMs = 65_000;
    await initiatingPi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Completed.") }],
        },
      ],
    }, initiatingCtx);
    await initiatingPi.emit("agent_settled", {}, initiatingCtx);

    // The rebound runtime observes the persisted terminal transition on its next non-
    // session_start hook: its live timers must freeze at the closed values instead of
    // ticking past the orchestration end.
    nowMs = 125_000;
    await reboundPi.emit("context", {}, reboundCtx);
    assert.equal(
      reboundCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 1:05 ⌚︎1:05 ⌛︎1:05",
      }),
    );
    // The initiating runtime's ticker is cleared at the terminal transition; the rebound
    // runtime must not keep (or start) a live ticker for the adopted terminal workflow state.
    assert.ok(clearedHandles.length >= 1, "rebound live ticker must stop after orchestration end");

    // A new orchestration on the rebound runtime resumes counting: `running_timer` restarts
    // from zero while the context and session accumulators carry the closed duration.
    reboundCtx.sessionManager.appendMessage({ role: "user", content: "Continue with the change." });
    await reboundPi.commands.get("req-change")!.handler("Adjust docs", reboundCtx);
    assert.match(
      reboundCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>time:<\/accent><warning>⏱︎ 0:00 ⌚︎1:05 ⌛︎1:05<\/warning>/,
    );
  } finally {
    Date.now = originalDateNow;
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies terminal workflow-state adoptions freeze stale in-flight elapsed timers.
 * @details Seeds one initiating orchestration whose shared elapsed record is still in flight, persists a terminal prompt-command transition without closing that record, and drives the two terminal-adoption surfaces: a rebound `session_start` that adopts the persisted terminal state while restoring the in-flight record, and a non-session_start hook whose `resynchronizePersistedTerminalWorkflowState` adoption runs while the controller still holds the restored in-flight start. Both adoptions must freeze `running_timer` at the absorbed duration, keep the context plus session accumulators consistent, and never start a live ticker for the terminal workflow state, so the elapsed timers stop advancing after the orchestration terminated.
 * @return {void} No return value.
 * @throws {AssertionError} Throws when a terminal-adopted controller keeps a live ticker or renders growing elapsed timers.
 * @satisfies REQ-803, REQ-804, REQ-808
 */
test("terminal workflow adoptions freeze stale in-flight elapsed timers and stop the live ticker", async () => {
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, { GIT_WORKTREE_ENABLED: "disable" });
  const originalDateNow = Date.now;
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  let nowMs = 0;
  const intervalCallbacks: Array<() => void> = [];
  Date.now = () => nowMs;
  globalThis.setInterval = ((callback: TimerHandler) => {
    intervalCallbacks.push(callback as () => void);
    return intervalCallbacks.length;
  }) as unknown as typeof setInterval;
  globalThis.clearInterval = ((handle: ReturnType<typeof setInterval>) => {
    void handle;
  }) as unknown as typeof clearInterval;

  try {
    // Seed the shared state: one initiating orchestration in flight since `nowMs === 0`.
    const initiatingPi = createFakePi();
    piUsereqExtension(initiatingPi);
    const initiatingCtx = createFakeCtx(cwd);
    await initiatingPi.emit("session_start", { reason: "startup" }, initiatingCtx);
    await initiatingPi.commands.get("req-analyze")!.handler("Inspect src", initiatingCtx);

    // Divergence seed: the initiating instance persists the terminal prompt-command
    // transition while the shared elapsed record is still in flight (start `0`).
    nowMs = 122_000;
    writePersistedPromptCommandRuntimeState({
      workflowState: "done",
      workflowRequest: "analyze",
      pendingPromptRequest: undefined,
      activePromptRequest: undefined,
    });
    const tickerCountBeforeRebound = intervalCallbacks.length;

    // Scenario A: a rebound `session_start` adopts the persisted terminal state while
    // restoring the still-in-flight elapsed record; the adopted controller must freeze
    // at the absorbed duration and must not start a live ticker.
    const reboundPi = createFakePi();
    piUsereqExtension(reboundPi);
    const reboundCtx = createFakeCtx(cwd);
    await reboundPi.emit("session_start", { reason: "fork" }, reboundCtx);
    assert.equal(
      reboundCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 2:02 ⌚︎2:02 ⌛︎2:02",
      }),
    );
    assert.equal(
      intervalCallbacks.length,
      tickerCountBeforeRebound,
      "terminal-adopted session_start must not start a live ticker",
    );
    nowMs = 183_000;
    await reboundPi.emit("context", {}, reboundCtx);
    assert.equal(
      reboundCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 2:02 ⌚︎2:02 ⌛︎2:02",
      }),
    );

    // Scenario B: a rebound runtime restores the in-flight record on `session_start`
    // (terminal transition not yet persisted), then adopts the persisted terminal state
    // on a later non-session_start hook; the adoption must freeze the record and stop
    // ticking instead of advancing the elapsed timers past the orchestration end.
    const seedingPi = createFakePi();
    piUsereqExtension(seedingPi);
    const seedingCtx = createFakeCtx(cwd);
    await seedingPi.emit("session_start", { reason: "startup" }, seedingCtx);
    nowMs = 244_000;
    await seedingPi.commands.get("req-analyze")!.handler("Inspect src again", seedingCtx);
    const tickerCountBeforeAdoption = intervalCallbacks.length;
    const latePi = createFakePi();
    piUsereqExtension(latePi);
    const lateCtx = createFakeCtx(cwd);
    await latePi.emit("session_start", { reason: "resume" }, lateCtx);
    writePersistedPromptCommandRuntimeState({
      workflowState: "done",
      workflowRequest: "analyze",
      pendingPromptRequest: undefined,
      activePromptRequest: undefined,
    });
    nowMs = 366_000;
    await latePi.emit("context", {}, lateCtx);
    assert.equal(
      lateCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 2:02 ⌚︎2:02 ⌛︎2:02",
      }),
    );
    nowMs = 427_000;
    await latePi.emit("context", {}, lateCtx);
    assert.equal(
      lateCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 2:02 ⌚︎2:02 ⌛︎2:02",
      }),
    );
    assert.equal(
      intervalCallbacks.length,
      tickerCountBeforeAdoption,
      "terminal adoption must not start a live ticker",
    );
  } finally {
    Date.now = originalDateNow;
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("session_start enables all configurable tools by default", async () => {
  const cwd = createTempDir("pi-usereq-default-tools-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);

  await pi.emit("session_start", { reason: "startup" }, createFakeCtx(cwd));

  const activeTools = new Set(pi.getActiveTools());
  for (const toolName of PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES) {
    assert.ok(activeTools.has(toolName), `missing default active tool ${toolName}`);
  }
  assert.equal(activeTools.has("req-search"), true);
  assert.equal(activeTools.has("req-files-search"), true);
  assert.equal(activeTools.has("find"), true);
  assert.equal(activeTools.has("grep"), true);
  assert.equal(activeTools.has("ls"), true);
});

test("default configuration applies the documented static-check, debug, notify, sound, and pushover defaults", () => {
  const cwd = createTempDir("pi-usereq-default-notify-");
  const config = getDefaultConfig(cwd);
  saveFixtureConfigs(cwd, config);

  assert.equal(config.AUTO_GIT_COMMIT, "enable");
  assert.deepEqual(Object.keys(config["static-check"]).length, 23);
  assert.deepEqual(config["static-check"].C, createStaticCheckLanguageConfig([
    {
      module: "Command",
      cmd: "cppcheck",
      params: [
        "--error-exitcode=1",
        "--enable=warning,style,performance,portability",
        "--std=c11",
        "--quiet",
        "--template='{file}:{line}:{column}: {severity}: {message} [{id}]'",
        "--template-location='{file}:{line}:{column}: note: {info}'",
      ],
      "scan-by-dir": true,
    },
    {
      module: "Command",
      cmd: "clang-format",
      params: ["--dry-run", "--Werror", "--fno-color-diagnostics", "--ferror-limit=0", "--fail-on-incomplete-format"],
    },
    {
      module: "Command",
      cmd: "clang-tidy",
      params: ["--checks='-*,clang-analyzer-*,cert-*'", "--quiet", "--use-color=false"],
    },
    {
      module: "Command",
      cmd: "flawfinder",
      params: ["--minlevel=3", "--error-level=3", "--singleline", "--columns", "--quiet", "--dataonly", "--omittime"],
    },
  ], "enable"));
  assert.deepEqual(config["static-check"]["C++"], createStaticCheckLanguageConfig([
    {
      module: "Command",
      cmd: "cppcheck",
      params: [
        "--error-exitcode=1",
        "--enable=warning,style,performance,portability",
        "--std=c++20",
        "--quiet",
        "--template='{file}:{line}:{column}: {severity}: {message} [{id}]'",
        "--template-location='{file}:{line}:{column}: note: {info}'",
      ],
      "scan-by-dir": true,
    },
    {
      module: "Command",
      cmd: "clang-format",
      params: ["--dry-run", "--Werror", "--fno-color-diagnostics", "--ferror-limit=0", "--fail-on-incomplete-format"],
    },
    {
      module: "Command",
      cmd: "clang-tidy",
      params: ["--checks='-*,clang-analyzer-*,cert-*'", "--quiet", "--use-color=false"],
    },
    {
      module: "Command",
      cmd: "flawfinder",
      params: ["--minlevel=3", "--error-level=3", "--singleline", "--columns", "--quiet", "--dataonly", "--omittime"],
    },
  ], "enable"));
  assert.deepEqual(config["static-check"].Python, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "pyright", params: ["--outputjson"] },
    { module: "Command", cmd: "ruff", params: ["check", "--output-format", "concise", "--no-fix"], "scan-by-dir": true },
    { module: "Command", cmd: "bandit", params: ["-q", "-r", "-f", "custom", "--msg-template", "'{abspath}:{line}:{col}: {severity} [{test_id}] (confidence={confidence}) {msg}'"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].JavaScript, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "node", params: ["--check"] },
    { module: "Command", cmd: "eslint", params: ["--format", "stylish", "--no-color"], "scan-by-dir": true },
  ], "enable"));
  assert.deepEqual(config["static-check"].TypeScript, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "eslint", params: ["--format", "stylish", "--no-color"], "scan-by-dir": true },
    {
      module: "Command",
      cmd: "tsc",
      params: ["--noEmit", "--pretty", "false"],
      "config-scan-args": ["-p", "tsconfig.json"],
      "config-fallback-args": ["--ignoreConfig", "--types", "node", "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "es2022", "--skipLibCheck"],
      "scan-by-config": true,
    },
  ], "enable"));
  assert.deepEqual(config["static-check"].Rust, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "cargo", params: ["clippy", "--quiet", "--color", "never", "--message-format=short", "--", "-D", "warnings"], "scan-by-crate": true },
    { module: "Command", cmd: "cargo", params: ["geiger", "--locked", "--quiet", "--output-format", "GitHubMarkdown", "--color", "never", "2>&1", "|", "awk", "'1; tolower($0) ~ /error/ && tolower($0) !~ /^error: found [0-9]+ warnings?$/ {e=1} END {exit e}'"], "scan-by-crate": true },
  ], "enable"));
  assert.deepEqual(config["static-check"]["C#"], createStaticCheckLanguageConfig([
    {
      module: "Command",
      cmd: "dotnet",
      params: [
        "build",
        "--no-restore",
        "--nologo",
        "--verbosity",
        "quiet",
        "--tl:off",
        "-p:RunAnalyzers=true",
        "-p:GenerateFullPaths=true",
        "-clp:NoSummary",
      ],
      "scan-by-crate": true,
    },
  ], "enable"));
  assert.deepEqual(config["static-check"].Elixir, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "mix", params: ["credo", "suggest", "--strict", "--format", "flycheck"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Go, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "staticcheck", params: ["-f", "text"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Haskell, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "hlint", params: ["--no-summary"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Java, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "pmd", params: ["check", "--format", "text", "--no-progress", "--rulesets", "rulesets/java/quickstart.xml", "--dir"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Kotlin, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "detekt", params: ["--input"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Lua, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "luacheck", params: ["--formatter", "plain", "--no-color", "--codes", "--no-cache"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Perl, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "perlcritic", params: ["--verbose", "'%f:%l:%c: severity=%s [%p] %m\\n'"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].PHP, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "phpstan", params: ["analyse", "--level=5", "--error-format=raw", "--no-progress", "--no-ansi"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Ruby, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "rubocop", params: ["--format", "simple", "--no-color"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Scala, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "scala-cli", params: ["compile", "--server=false", "-O", "-deprecation", "-O", "-unchecked", "-O", "-color", "-O", "never"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Shell, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "shellcheck", params: ["--format=gcc", "--color=never"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Swift, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "swiftlint", params: ["lint", "--quiet", "--reporter", "xcode"] },
  ], "enable"));
  assert.deepEqual(config["static-check"].Zig, createStaticCheckLanguageConfig([
    { module: "Command", cmd: "zig", params: ["ast-check"] },
  ], "enable"));
  assert.equal(config.DEBUG_ENABLED, "disable");
  assert.equal(Object.hasOwn(config, "DEBUG_LOG_FILE"), false);
  assert.equal(config.DEBUG_TOOL_COMMANDS_ENABLED, DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED);
  assert.equal(config.DEBUG_WORKFLOW_EVENTS, DEFAULT_DEBUG_WORKFLOW_EVENTS);
  assert.deepEqual(config.DEBUG_LOG_ON_STATUS, [...DEBUG_WORKFLOW_STATES]);
  assert.deepEqual([...DEFAULT_DEBUG_LOG_ON_STATUS], [...DEBUG_WORKFLOW_STATES]);
  assert.deepEqual(config.DEBUG_ENABLED_TOOLS, []);
  assert.deepEqual(config.DEBUG_ENABLED_PROMPTS, []);
  assert.equal(config["notify-enabled"], false);
  assert.equal(config["notify-on-completed"], true);
  assert.equal(config["notify-on-interrupted"], false);
  assert.equal(config["notify-on-failed"], false);
  assert.equal(config["notify-sound"], "none");
  assert.equal(config["notify-sound-on-completed"], true);
  assert.equal(config["notify-sound-on-interrupted"], false);
  assert.equal(config["notify-sound-on-failed"], false);
  assert.equal(config["notify-pushover-enabled"], false);
  assert.equal(config["notify-pushover-on-completed"], true);
  assert.equal(config["notify-pushover-on-interrupted"], false);
  assert.equal(config["notify-pushover-on-failed"], false);
  assert.equal(config.PI_NOTIFY_CMD, 'notify-send -i %%INSTALLATION_PATH%%/resources/images/pi.dev.png -a "PI-useReq" "%%PROMT%% @ %%BASE%% [%%TIME%%]" "%%RESULT%%"');
  assert.equal(config["notify-pushover-text"], "%%RESULT%%\n%%OUTPUT%%");

  const globalConfig = readGlobalConfigJson();
  assert.deepEqual(globalConfig, expectedGlobalConfig(cwd));
  assert.deepEqual(readProjectConfigJson(cwd), expectedLocalConfig(cwd));
  assert.equal(fs.existsSync(path.join(cwd, ".pi-usereq.json")), false);
  assert.equal(config["static-check"].Python.enabled, "enable");
  assert.equal(config["static-check"].Rust.enabled, "enable");
  assert.equal(config["static-check"].Ruby.enabled, "enable");
  assert.equal(config.DEBUG_ENABLED, "disable");
  assert.equal(config.DEBUG_TOOL_COMMANDS_ENABLED, DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED);
  assert.deepEqual(config["static-check"].Python.checkers, [
    { module: "Command", cmd: "pyright", params: ["--outputjson"] },
    { module: "Command", cmd: "ruff", params: ["check", "--output-format", "concise", "--no-fix"], "scan-by-dir": true },
    { module: "Command", cmd: "bandit", params: ["-q", "-r", "-f", "custom", "--msg-template", "'{abspath}:{line}:{col}: {severity} [{test_id}] (confidence={confidence}) {msg}'"] },
  ]);
  assert.deepEqual(config["static-check"].JavaScript.checkers, [
    { module: "Command", cmd: "node", params: ["--check"] },
    { module: "Command", cmd: "eslint", params: ["--format", "stylish", "--no-color"], "scan-by-dir": true },
  ]);
  assert.deepEqual(config["static-check"].Rust.checkers, [
    { module: "Command", cmd: "cargo", params: ["clippy", "--quiet", "--color", "never", "--message-format=short", "--", "-D", "warnings"], "scan-by-crate": true },
    { module: "Command", cmd: "cargo", params: ["geiger", "--locked", "--quiet", "--output-format", "GitHubMarkdown", "--color", "never", "2>&1", "|", "awk", "'1; tolower($0) ~ /error/ && tolower($0) !~ /^error: found [0-9]+ warnings?$/ {e=1} END {exit e}'"], "scan-by-crate": true },
  ]);
  assert.deepEqual(config["static-check"].Ruby.checkers, [
    { module: "Command", cmd: "rubocop", params: ["--format", "simple", "--no-color"] },
  ]);
  assert.deepEqual(config["static-check"]["C#"].checkers, [
    {
      module: "Command",
      cmd: "dotnet",
      params: [
        "build",
        "--no-restore",
        "--nologo",
        "--verbosity",
        "quiet",
        "--tl:off",
        "-p:RunAnalyzers=true",
        "-p:GenerateFullPaths=true",
        "-clp:NoSummary",
      ],
      "scan-by-crate": true,
    },
  ]);
  assert.equal(config.AUTO_GIT_COMMIT, "enable");
  assert.equal(config.GIT_WORKTREE_ENABLED, "enable");
  assert.equal(config["notify-enabled"], false);
  assert.equal(Object.hasOwn(globalConfig, "DEBUG_LOG_FILE"), false);
  assert.deepEqual(config["enabled-tools"], PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES);
});

test("configuration menu orders tool toggles and can disable embedded builtin tools", async () => {
  const cwd = createTempDir("pi-usereq-menu-embedded-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: ["Enable tools", "Enable tools", "grep", "Save and close", "Save and close"],
  });

  await command!.handler("", ctx);

  const config = readGlobalConfigJson();
  assert.deepEqual(ctx.__state.selectCalls[2]?.items ?? [], [
    "req-compress",
    "req-references",
    "req-release",
    "req-result-json-validator",
    "req-search",
    "req-srs-lint",
    "req-srs-lookup",
    "req-static-check",
    "req-summarize",
    "req-test",
    "req-tokens",
    "req-trace",
    "req-verification",
    "req-files-compress",
    "req-files-search",
    "req-files-static-check",
    "req-files-summarize",
    "req-files-tokens",
    "bash",
    "codemode",
    "edit",
    "find",
    "grep",
    "ls",
    "powershell",
    "read",
    "write",
    "tool_search",
    "Reset defaults",
  ]);
  assert.ok(!(config as { "enabled-tools": string[] })["enabled-tools"].includes("grep"));
  assert.ok(!pi.getActiveTools().includes("grep"));
});

test("configuration menu can disable configurable active tools", async () => {
  const cwd = createTempDir("pi-usereq-menu-tools-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);

  await command!.handler(
    "",
    createFakeCtx(cwd, {
      selects: ["Enable tools", "Disable all configurable tools", "Save and close", "Save and close"],
    }),
  );

  const config = readGlobalConfigJson();
  assert.deepEqual(config["enabled-tools"], []);
  assert.deepEqual(pi.getActiveTools().filter((toolName: string) => PI_USEREQ_STARTUP_TOOL_NAMES.includes(toolName as never)), []);
});

test("enable-all persists the full configurable tool selection and Enable tools reset persists the default-enabled enabled-tools tuple", async () => {
  const cwd = createTempDir("pi-usereq-menu-tools-prune-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const customizedConfig = getDefaultConfig(cwd);
  customizedConfig["enabled-tools"] = ["req-search"];
  saveFixtureConfigs(cwd, customizedConfig);
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);

  await command!.handler("", createFakeCtx(cwd, {
    selects: ["Enable tools", "Enable all configurable tools", "Save and close", "Save and close"],
  }));

  let globalConfig = readGlobalConfigJson();
  assert.deepEqual(globalConfig["enabled-tools"], [
    ...PI_USEREQ_CUSTOM_TOOL_NAMES,
    ...PI_USEREQ_EMBEDDED_TOOL_NAMES,
  ].sort(comparePiUsereqStartupToolNames));
  assert.equal(globalConfig.AUTO_GIT_COMMIT, "enable");
  assert.equal(loadConfig(cwd).AUTO_GIT_COMMIT, "enable");
  assert.ok(pi.getActiveTools().includes("req-search"));

  await command!.handler("", createFakeCtx(cwd, {
    selects: ["Enable tools", "Disable all configurable tools", "Save and close", "Save and close"],
  }));
  globalConfig = readGlobalConfigJson();
  assert.deepEqual(globalConfig["enabled-tools"], []);

  await command!.handler("", createFakeCtx(cwd, {
    selects: ["Enable tools", "Reset defaults", "Approve reset", "Save and close", "Save and close"],
  }));
  globalConfig = readGlobalConfigJson();
  assert.deepEqual(globalConfig["enabled-tools"], [...PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES]);
  const activeTools = new Set(pi.getActiveTools());
  for (const toolName of PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES) {
    assert.ok(activeTools.has(toolName), `missing default active tool ${toolName}`);
  }
  assert.equal(fs.existsSync(getProjectConfigPath(cwd)), true);
  assert.equal(fs.existsSync(path.join(cwd, ".pi-usereq.json")), false);
});

test("static-check reset persists restored-default per-language enabled flags and checker arrays in the local .usereq.conf", async () => {
  const cwd = createTempDir("pi-usereq-menu-static-prune-");
  const customizedConfig = getDefaultConfig(cwd);
  customizedConfig["static-check"].Python.checkers.push({ module: "Command", cmd: "custom-checker" });
  customizedConfig["static-check"].Ruby.enabled = "disable";
  saveFixtureConfigs(cwd, customizedConfig);
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);

  await command!.handler("", createFakeCtx(cwd, {
    selects: ["Language static code checkers", "Reset defaults", "Approve reset", "Save and close", "Save and close"],
  }));

  const localConfig = readProjectConfigJson(cwd);
  assert.deepEqual(localConfig, expectedLocalConfig(cwd));
  assert.deepEqual(localConfig["static-check"], expectedLocalConfig(cwd)["static-check"]);
  assert.equal((localConfig["static-check"] as Record<string, any>).Python.checkers.length, getDefaultConfig(cwd)["static-check"].Python.checkers.length);
  const globalConfig = readGlobalConfigJson();
  assert.equal(Object.hasOwn(globalConfig, "static-check"), false);
  assert.equal(Object.hasOwn(globalConfig, "docs-dir"), false);
  assert.equal(loadConfig(cwd).AUTO_GIT_COMMIT, "enable");
});

test("configuration menu can persist notify and boot-sound settings without changing runtime sound", async () => {
  const cwd = createTempDir("pi-usereq-menu-notify-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: [
      "notifications",
      "Enable notification",
      "Notification events",
      "Prompt failed",
      "Save and close",
      "Enable sound (boot value)",
      "high",
      "Sound events",
      "Prompt interrupted",
      "Save and close",
      "Sound toggle hotkey bind",
      "Notify command",
      "Sound command (low vol.)",
      "Sound command (mid vol.)",
      "Sound command (high vol.)",
      "Save and close",
      "Save and close",
    ],
    inputs: [
      "alt+shift+s",
      "notify-send -i %%INSTALLATION_PATH%%/resources/images/pi.dev.png -a \"PI-useReq\" \"%%PROMT%% @ %%BASE%% [%%TIME%%]\" \"%%RESULT%%\"",
      "echo low %%INSTALLATION_PATH%%",
      "echo mid %%INSTALLATION_PATH%%",
      "echo high %%INSTALLATION_PATH%%",
    ],
  });

  await pi.emit("session_start", { reason: "startup" }, ctx);
  await command!.handler("", ctx);

  const config = readGlobalConfigJson();
  const effectiveConfig = loadConfig(cwd);
  assert.equal(config["notify-enabled"], true);
  assert.equal(config["notify-on-completed"], true);
  assert.equal(config["notify-on-interrupted"], false);
  assert.equal(config["notify-on-failed"], true);
  assert.equal(config["notify-sound"], "high");
  assert.equal(config["notify-sound-on-completed"], true);
  assert.equal(config["notify-sound-on-interrupted"], true);
  assert.equal(config["notify-sound-on-failed"], false);
  assert.equal(config["notify-sound-toggle-shortcut"], "alt+shift+s");
  assert.equal(config.PI_NOTIFY_CMD, getDefaultConfig(cwd).PI_NOTIFY_CMD);
  assert.equal(config.PI_NOTIFY_SOUND_LOW_CMD, "echo low %%INSTALLATION_PATH%%");
  assert.equal(config.PI_NOTIFY_SOUND_MID_CMD, "echo mid %%INSTALLATION_PATH%%");
  assert.equal(config.PI_NOTIFY_SOUND_HIGH_CMD, "echo high %%INSTALLATION_PATH%%");
  assert.equal(effectiveConfig["notify-on-completed"], true);
  assert.equal(effectiveConfig["notify-on-interrupted"], false);
  assert.equal(effectiveConfig["notify-sound-on-completed"], true);
  assert.equal(effectiveConfig["notify-sound-on-failed"], false);
  assert.equal(effectiveConfig.PI_NOTIFY_CMD, "notify-send -i %%INSTALLATION_PATH%%/resources/images/pi.dev.png -a \"PI-useReq\" \"%%PROMT%% @ %%BASE%% [%%TIME%%]\" \"%%RESULT%%\"");
  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 0,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      sound: "none",
    }),
  );
});

test("configuration menu can persist pushover settings", async () => {
  const cwd = createTempDir("pi-usereq-menu-pushover-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: [
      "notifications",
      "Pushover User Key/Delivery Group Key",
      "Pushover Token/API Token Key",
      "Enable pushover",
      "Pushover events",
      "Prompt failed",
      "Save and close",
      "Pushover priority",
      "High",
      "Pushover title",
      "Pushover text",
      "Save and close",
      "Save and close",
    ],
    inputs: [
      "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
      "ah6bf5u2sj63mcvou6qamiabeoubbe",
      "%%PROMT%% @ %%BASE%% [%%TIME%%]",
      "%%OUTPUT%%",
    ],
  });

  await command!.handler("", ctx);

  const config = readGlobalConfigJson();
  const effectiveConfig = loadConfig(cwd);
  assert.equal(config["notify-pushover-enabled"], true);
  assert.equal(config["notify-pushover-on-completed"], true);
  assert.equal(config["notify-pushover-on-interrupted"], false);
  assert.equal(config["notify-pushover-on-failed"], true);
  assert.equal(config["notify-pushover-user-key"], "gzfjjvp1xxmhibqwzh9m7i1zwvf83j");
  assert.equal(config["notify-pushover-api-token"], "ah6bf5u2sj63mcvou6qamiabeoubbe");
  assert.equal(config["notify-pushover-priority"], 1);
  assert.equal(config["notify-pushover-title"], getDefaultConfig(cwd)["notify-pushover-title"]);
  assert.equal(config["notify-pushover-text"], "%%OUTPUT%%");
  assert.equal(effectiveConfig["notify-pushover-on-completed"], true);
  assert.equal(effectiveConfig["notify-pushover-on-interrupted"], false);
  assert.equal(effectiveConfig["notify-pushover-title"], "%%PROMT%% @ %%BASE%% [%%TIME%%]");
  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 0,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      sound: "none",
    }),
  );
});

test("notifications menu escapes pushover text and locks pushover enablement until credentials exist", async () => {
  const cwd = createTempDir("pi-usereq-menu-pushover-display-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  saveFixtureConfigs(cwd, {
    ...getDefaultConfig(cwd),
    "notify-pushover-text": "first line\nsecond line",
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: ["notifications", "Pushover text", "Save and close", "Save and close"],
  });

  await command!.handler("", ctx);

  const renderedNotificationsMenu = (ctx.__state.customRenderLines[2] ?? []).join("\n");
  assert.match(renderedNotificationsMenu, /first line\\nsecond line/);
  assert.match(renderedNotificationsMenu, /<dim>Enable pushover/);
  assert.match(renderedNotificationsMenu, /<dim>configure user\/token keys first<\/dim>/);
});

test("agent_end pushover delivery survives mid-run run-timer loss and reuses live prompt state", async () => {
  // Fault injection, not a lifecycle reproduction: a non-resetting rebind between `agent_start`
  // and `agent_end` clears the in-memory run timer while the active prompt request survives,
  // exercising the state-loss class observed on one long-lived host. The historical incident's
  // exact trigger was never identified, and a real pi session switch aborts the active run
  // before rebinding, so this test injects the fault directly. The pushed `%%TIME%%` must report
  // the ended run's own six-hour duration recovered from the process-scoped run record instead
  // of a zero or a previous run's duration (REQ-166, REQ-184, REQ-186, REQ-187, REQ-443).
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, {
    GIT_WORKTREE_ENABLED: "disable",
    "notify-pushover-enabled": true,
    "notify-pushover-on-completed": true,
    "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
    "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
    "notify-pushover-priority": 0,
    "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
    "notify-pushover-text": "%%RESULT%%\n%%OUTPUT%%",
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);
  const recorder = recordPiNotifyPushoverRequests();
  const originalDateNow = Date.now;
  let nowMs = 0;
  Date.now = () => nowMs;
  try {
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-analyze")!.handler("Inspect src", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 10_800_000;
    // Inject the observed fault class: a non-resetting session rebind between `agent_start` and
    // `agent_end` clears the run timer while the active prompt request survives.
    await pi.emit("session_start", { reason: "resume" }, ctx);
    nowMs = 21_600_000;
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Final agent report after timer loss.") }],
        },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(recorder.requests.length, 1);
    const params = new URLSearchParams(recorder.requests[0]?.body ?? "");
    assert.equal(params.get("message"), `${buildExpectedNotifyResult("stop")}\nFinal agent report after timer loss.`);
    assert.equal(params.get("title"), `analyze @ ${buildExpectedNotifyBasePath(cwd)} [360:00]`);
  } finally {
    recorder.restore();
    Date.now = originalDateNow;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("agent_end pushover reports the ended run's own duration after mid-run run-timer loss", async () => {
  // Reproduces the cross-run duration defect: run A completes normally in two minutes, then
  // run B loses the in-memory run timer mid-run. The timer-loss fallback read `lastRunDurationMs`,
  // so run B was notified with run A's two-minute duration. The pushed `%%TIME%%` must report
  // run B's own five-minute duration recovered from the process-scoped run record (REQ-187).
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, {
    GIT_WORKTREE_ENABLED: "disable",
    "notify-pushover-enabled": true,
    "notify-pushover-on-completed": true,
    "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
    "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
    "notify-pushover-priority": 0,
    "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
    "notify-pushover-text": "%%RESULT%%\n%%OUTPUT%%",
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);
  const recorder = recordPiNotifyPushoverRequests();
  const originalDateNow = Date.now;
  let nowMs = 0;
  Date.now = () => nowMs;
  try {
    await pi.emit("session_start", { reason: "startup" }, ctx);
    // Run A: two minutes, completed normally.
    await pi.commands.get("req-analyze")!.handler("Inspect src", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 120_000;
    await pi.emit("agent_end", {
      messages: [
        { role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Run A report.") }] },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    // Run B: five minutes with the in-memory run timer cleared mid-run.
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 150_000;
    await pi.emit("session_start", { reason: "resume" }, ctx);
    nowMs = 420_000;
    await pi.emit("agent_end", {
      messages: [
        { role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Run B report.") }] },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(recorder.requests.length, 2);
    const runAParams = new URLSearchParams(recorder.requests[0]?.body ?? "");
    assert.equal(runAParams.get("title"), `analyze @ ${buildExpectedNotifyBasePath(cwd)} [2:00]`);
    assert.equal(runAParams.get("message"), `${buildExpectedNotifyResult("stop")}\nRun A report.`);
    const runBParams = new URLSearchParams(recorder.requests[1]?.body ?? "");
    assert.equal(runBParams.get("title"), `change @ ${buildExpectedNotifyBasePath(cwd)} [5:00]`);
    assert.equal(runBParams.get("message"), `${buildExpectedNotifyResult("stop")}\nRun B report.`);
  } finally {
    recorder.restore();
    Date.now = originalDateNow;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("prompt-end pushover renders unbounded minute durations for long uninterrupted runs", async () => {
  // Pushed titles keep minutes unbounded above 59: a six-hour orchestration must render
  // `360:00` and a 24-hour orchestration `1440:00` in the pushed title (REQ-187), while the
  // status bar renders the same durations as `HH:MM:SS` at 60 minutes or above (REQ-124,
  // REQ-125), with both durations accumulated into the context plus session timers across
  // orchestrations launched on the already-present context (REQ-159, REQ-803, REQ-805).
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, {
    GIT_WORKTREE_ENABLED: "disable",
    "notify-pushover-enabled": true,
    "notify-pushover-on-completed": true,
    "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
    "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
    "notify-pushover-priority": 0,
    "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
    "notify-pushover-text": "%%RESULT%%",
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);
  const recorder = recordPiNotifyPushoverRequests();
  const originalDateNow = Date.now;
  let nowMs = 0;
  Date.now = () => nowMs;
  try {
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-analyze")!.handler("Inspect src", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 21_600_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recorder.requests.length, 1);
    assert.equal(
      new URLSearchParams(recorder.requests[0]?.body ?? "").get("title"),
      `analyze @ ${buildExpectedNotifyBasePath(cwd)} [360:00]`,
    );
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 06:00:00 ⌚︎06:00:00 ⌛︎06:00:00",
      }),
    );

    // The second orchestration launches on the already-present context, so `context_timer`
    // keeps counting from the first orchestration while `running_timer` restarts from zero.
    ctx.sessionManager.appendMessage({ role: "user", content: "Continue with the change." });
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 108_000_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recorder.requests.length, 2);
    assert.equal(
      new URLSearchParams(recorder.requests[1]?.body ?? "").get("title"),
      `change @ ${buildExpectedNotifyBasePath(cwd)} [1440:00]`,
    );
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "done",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 24:00:00 ⌚︎30:00:00 ⌛︎30:00:00",
      }),
    );
  } finally {
    recorder.restore();
    Date.now = originalDateNow;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("agent_end pushover recovers the run duration and prompt state on a fresh controller after mid-run rebinding", async () => {
  // Supported-rebind recovery: a second extension instance receives `session_start` with reason
  // `resume` for the same execution session while the run is still in flight, then handles
  // `agent_end`. The prompt request is restored from process-scoped persistence and the ended
  // run's duration is recovered from the process-scoped run record, so the notification reports
  // the run's own seven-minute elapsed time instead of a previous run's counter (REQ-187,
  // REQ-279).
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, {
    GIT_WORKTREE_ENABLED: "disable",
    "notify-pushover-enabled": true,
    "notify-pushover-on-completed": true,
    "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
    "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
    "notify-pushover-priority": 0,
    "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
    "notify-pushover-text": "%%RESULT%%\n%%OUTPUT%%",
  });
  const firstPi = createFakePi();
  piUsereqExtension(firstPi);
  const firstCtx = createFakeCtx(cwd);
  const executionSessionFile = firstCtx.sessionManager.getSessionFile() ?? "";
  const recorder = recordPiNotifyPushoverRequests();
  const originalDateNow = Date.now;
  let nowMs = 0;
  Date.now = () => nowMs;
  try {
    await firstPi.emit("session_start", { reason: "startup" }, firstCtx);
    await firstPi.commands.get("req-analyze")!.handler("Inspect src", firstCtx);
    await firstPi.emit("agent_start", {}, firstCtx);
    // Rebind: the old runtime is torn down (disposing its controller and live ticker) and a
    // fresh extension instance takes over the same execution session mid-run.
    nowMs = 60_000;
    await firstPi.emit("session_shutdown", {
      reason: "resume",
      targetSessionFile: executionSessionFile,
    }, firstCtx);
    const reboundPi = createFakePi();
    piUsereqExtension(reboundPi);
    const reboundCtx = createFakeCtx(cwd);
    reboundCtx.sessionManager.getSessionFile = () => executionSessionFile;
    await reboundPi.emit("session_start", {
      reason: "resume",
      previousSessionFile: executionSessionFile,
    }, reboundCtx);
    nowMs = 420_000;
    await reboundPi.emit("agent_end", {
      messages: [
        { role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Rebound run report.") }] },
      ],
    }, reboundCtx);
    await reboundPi.emit("agent_settled", {}, reboundCtx);

    assert.equal(recorder.requests.length, 1);
    const params = new URLSearchParams(recorder.requests[0]?.body ?? "");
    assert.equal(params.get("title"), `analyze @ ${buildExpectedNotifyBasePath(cwd)} [7:00]`);
    assert.equal(params.get("message"), `${buildExpectedNotifyResult("stop")}\nRebound run report.`);
  } finally {
    recorder.restore();
    Date.now = originalDateNow;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("agent_end pushover reports the aborted orchestration elapsed and keeps timers accumulating", async () => {
  // Orchestration A completes in two minutes and populates the elapsed timers. Orchestration B
  // is aborted one minute after the in-memory orchestration timer is lost mid-run: the pushed
  // notification must report orchestration B's own `1:00` elapsed with the `aborted` result
  // token, while the escape-triggered cancellation still accumulates into `context_timer` plus
  // `session_timer` because every executed workflow counts (REQ-125, REQ-159, REQ-187,
  // REQ-199, REQ-803).
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, {
    GIT_WORKTREE_ENABLED: "disable",
    "notify-pushover-enabled": true,
    "notify-pushover-on-completed": true,
    "notify-pushover-on-interrupted": true,
    "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
    "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
    "notify-pushover-priority": 0,
    "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
    "notify-pushover-text": "%%RESULT%%\n%%OUTPUT%%",
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);
  const recorder = recordPiNotifyPushoverRequests();
  const originalDateNow = Date.now;
  let nowMs = 0;
  Date.now = () => nowMs;
  try {
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-analyze")!.handler("Inspect src", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 120_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recorder.requests.length, 1);
    // Run B: aborted with the in-memory run timer lost mid-run.
    // Run B launches on the already-present context, so `context_timer` keeps counting from
    // run A's completed duration (REQ-805).
    ctx.sessionManager.appendMessage({ role: "user", content: "Continue with the change." });
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 150_000;
    await pi.emit("session_start", { reason: "resume" }, ctx);
    nowMs = 180_000;
    await pi.emit("agent_end", {
      messages: [
        { role: "assistant", stopReason: "aborted", content: [{ type: "text", text: "Interrupted mid-run." }] },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(recorder.requests.length, 2);
    const abortedParams = new URLSearchParams(recorder.requests[1]?.body ?? "");
    assert.equal(abortedParams.get("title"), `change @ ${buildExpectedNotifyBasePath(cwd)} [1:00]`);
    assert.equal(abortedParams.get("message"), `${buildExpectedNotifyResult("aborted")}\nInterrupted mid-run.`);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "change",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 1:00 ⌚︎3:00 ⌛︎3:00",
      }),
    );
  } finally {
    recorder.restore();
    Date.now = originalDateNow;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("agent_end pushover suppresses unassociated prompt ends from pending, duplicate, and retained requests", async () => {
  // Notification gating must not treat prompt state as proof that an `agent_end` belongs to it:
  // a pending request whose agent run never started, a duplicate terminal delivery after a
  // completed run, and an error-retained worktree request followed by an unrelated agent run
  // must all stay silent for command-notify and Pushover (REQ-166, REQ-168, REQ-184).
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, {
    GIT_WORKTREE_ENABLED: "disable",
    "notify-pushover-enabled": true,
    "notify-pushover-on-completed": true,
    "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
    "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
    "notify-pushover-priority": 0,
    "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
    "notify-pushover-text": "%%RESULT%%",
  });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);
  const recorder = recordPiNotifyPushoverRequests();
  const originalDateNow = Date.now;
  const previousCwd = process.cwd();
  let nowMs = 0;
  let retainedWorktreePath = "";
  Date.now = () => nowMs;
  try {
    await pi.emit("session_start", { reason: "startup" }, ctx);
    // Pending prompt whose agent run never started: the terminal event belongs to no prompt run.
    await pi.commands.get("req-analyze")!.handler("Inspect src", ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    assert.equal(recorder.requests.length, 0);
    // The abandoned pending plan stays in the process-scoped prompt store (closure never ran);
    // clear it so the next startup reset is not undone by session-matched restoration.
    clearPersistedPromptCommandRuntimeState();

    // Reset and complete one full run: exactly one notification.
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 5_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recorder.requests.length, 1);
    // A duplicate terminal delivery of the already completed run must not push twice.
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    assert.equal(recorder.requests.length, 1);

    // Error-retained worktree request: the failed run's own notification fires once, and a later
    // unrelated agent run in the retained worktree session must not notify for it again.
    writeProjectConfigOverrides(cwd, {
      GIT_WORKTREE_ENABLED: "enable",
      "notify-pushover-enabled": true,
      "notify-pushover-on-completed": true,
      "notify-pushover-on-failed": true,
      "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
      "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
      "notify-pushover-priority": 0,
      "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
      "notify-pushover-text": "%%RESULT%%",
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-fix")!.handler("Fix defect", ctx);
    const promptText = String(pi.sentUserMessages.at(-1)?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    retainedWorktreePath = worktreeMatch?.[2] ?? "";
    const eventCtx = createFakeCtx(retainedWorktreePath);
    eventCtx.sessionManager.getSessionFile = () => ctx.sessionManager.getSessionFile() ?? "";
    eventCtx.sessionManager.getSessionDir = () => path.dirname(ctx.sessionManager.getSessionFile() ?? "");
    eventCtx.sessionManager.getCwd = () => retainedWorktreePath;
    eventCtx.cwd = retainedWorktreePath;
    delete eventCtx.switchSession;
    await pi.emit("before_agent_start", {}, eventCtx);
    await pi.emit("agent_start", {}, eventCtx);
    nowMs = 10_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, eventCtx);
    // REQ-463/REQ-464: settle the failed worktree-backed run so prompt-run ownership
    // clears before the unrelated follow-up agent run, keeping command-notify and
    // Pushover silent for unassociated terminal events.
    await pi.emit("agent_settled", {}, eventCtx);
    assert.equal(recorder.requests.length, 2);
    // Unrelated follow-up agent run in the retained worktree session.
    await pi.emit("agent_start", {}, eventCtx);
    nowMs = 15_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, eventCtx);
    assert.equal(recorder.requests.length, 2);
  } finally {
    recorder.restore();
    Date.now = originalDateNow;
    process.chdir(previousCwd);
    if (retainedWorktreePath !== "") {
      fs.rmSync(retainedWorktreePath, { recursive: true, force: true });
    }
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("agent_settled pushover reports the shared orchestration elapsed once across retried agent segments", async () => {
  // Overflow compact-and-retry restarts the agent run after `agent_end`: both segments belong
  // to one still-running orchestration, so the single `%%TIME%%` report dispatched at the
  // terminal `agent_settled` event carries the shared orchestration elapsed instead of a
  // per-segment duration, no prompt-end effect fires at the intermediate `agent_end`, and
  // matched-success closure runs at settlement (REQ-159, REQ-187, REQ-354, REQ-803, REQ-808,
  // REQ-881, REQ-883).
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      GIT_WORKTREE_ENABLED: "enable",
      "notify-pushover-enabled": true,
      "notify-pushover-on-completed": true,
      "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
      "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
      "notify-pushover-priority": 0,
      "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
      "notify-pushover-text": "%%RESULT%%",
    });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    const recorder = recordPiNotifyPushoverRequests();
    const originalDateNow = Date.now;
    let nowMs = 0;
    Date.now = () => nowMs;
    try {
      await pi.emit("session_start", { reason: "startup" }, ctx);
      await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
      const promptText = String(pi.sentUserMessages[0]?.content ?? "");
      const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
      assert.ok(worktreeMatch, promptText);
      const executionBasePath = worktreeMatch?.[2] ?? "";
      const eventCtx = createFakeCtx(executionBasePath);
      eventCtx.sessionManager.getSessionFile = () => ctx.sessionManager.getSessionFile() ?? "";
      eventCtx.sessionManager.getSessionDir = () => path.dirname(ctx.sessionManager.getSessionFile() ?? "");
      eventCtx.sessionManager.getCwd = () => executionBasePath;
      eventCtx.cwd = executionBasePath;
      delete eventCtx.switchSession;

      // Segment 1: one minute, ends with a length-style stop that schedules compact-and-retry.
      await pi.emit("before_agent_start", {}, eventCtx);
      await pi.emit("agent_start", {}, eventCtx);
      nowMs = 60_000;
      await pi.emit("agent_end", {
        messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
      }, eventCtx);
      // REQ-883: the intermediate segment end dispatches no prompt-end effect.
      assert.equal(recorder.requests.length, 0);

      // Segment 2: the retried agent run restarts without a new pending request, and the
      // orchestration elapsed keeps counting across the restart boundary.
      await pi.emit("agent_start", {}, eventCtx);
      nowMs = 150_000;
      await pi.emit("agent_end", {
        messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
      }, eventCtx);
      assert.equal(recorder.requests.length, 0);

      // Settlement dispatches the single prompt-end effect with the shared elapsed and
      // finalizes the deferred matched-success closure.
      await pi.emit("agent_settled", {}, eventCtx);
      assert.equal(process.cwd(), projectBase);
      assert.equal(fs.existsSync(executionBasePath), false);
      assert.equal(recorder.requests.length, 1);
      assert.equal(
        new URLSearchParams(recorder.requests[0]?.body ?? "").get("title"),
        `change @ ${buildExpectedNotifyBasePath(projectBase)} [2:30]`,
      );
      assert.equal(
        new URLSearchParams(recorder.requests[0]?.body ?? "").get("message"),
        buildExpectedNotifyResult("stop"),
      );
    } finally {
      recorder.restore();
      Date.now = originalDateNow;
    }
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("prompt-end pushover requests honor global enable, event toggles, credentials, priority, and templates", async () => {
  // The first block persists the default Pushover text template so the pushed body carries the
  // terminal outcome plus the final assistant output. The later blocks persist a distinct
  // user-configured template and verify it is delivered unchanged.
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  const writeConfig = (overrides: Record<string, unknown>) => {
    writeProjectConfigOverrides(cwd, {
      GIT_WORKTREE_ENABLED: "disable",
      ...overrides,
    });
  };
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);
  const originalDateNow = Date.now;
  const recordedRequests: Array<{ url: string; options: Record<string, unknown>; body: string }> = [];
  let nowMs = 0;
  setPiNotifyHttpsRequestForTests(((url: URL, options: Record<string, unknown>, callback?: (response: any) => void) => {
    const record = { url: url.toString(), options, body: "" };
    recordedRequests.push(record);
    const fakeResponse = {
      on(_eventName: string, _handler: (...args: any[]) => void) {
        return fakeResponse;
      },
      resume() {
        return undefined;
      },
    };
    callback?.(fakeResponse);
    const fakeRequest = {
      on(_eventName: string, _handler: (...args: any[]) => void) {
        return fakeRequest;
      },
      end(body?: string) {
        record.body = body ?? "";
      },
    };
    return fakeRequest as unknown as ReturnType<typeof import("node:https").request>;
  }) as typeof import("node:https").request);
  Date.now = () => nowMs;

  try {
    writeConfig({
      "notify-pushover-enabled": true,
      "notify-pushover-on-completed": true,
      "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
      "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
      "notify-pushover-priority": 1,
      "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
      "notify-pushover-text": "%%RESULT%%\n%%OUTPUT%%",
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedRequests.length = 0;
    nowMs = 0;
    await pi.commands.get("req-analyze")!.handler("Inspect src/index.ts", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 5_000;
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Final agent report from req-analyze.") }],
        },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(recordedRequests.length, 1);
    assert.equal(recordedRequests[0]?.url, "https://api.pushover.net/1/messages.json");
    const successParams = new URLSearchParams(recordedRequests[0]?.body ?? "");
    assert.equal(successParams.get("token"), "ah6bf5u2sj63mcvou6qamiabeoubbe");
    assert.equal(successParams.get("user"), "gzfjjvp1xxmhibqwzh9m7i1zwvf83j");
    assert.equal(successParams.get("priority"), "1");
    assert.equal(successParams.get("message"), `${buildExpectedNotifyResult("stop")}\nFinal agent report from req-analyze.`);
    assert.equal(successParams.get("title"), `analyze @ ${buildExpectedNotifyBasePath(cwd)} [0:05]`);

    recordedRequests.length = 0;
    nowMs = 10_000;
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 14_000;
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "aborted",
          content: [],
        },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedRequests.length, 0);

    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedRequests.length = 0;
    nowMs = 20_000;
    await pi.commands.get("req-create")!.handler("Create docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 23_000;
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "error",
          content: [],
        },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedRequests.length, 0);

    writeConfig({
      "notify-pushover-enabled": true,
      "notify-pushover-on-interrupted": true,
      "notify-pushover-on-failed": true,
      "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
      "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
      "notify-pushover-priority": 1,
      "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
      "notify-pushover-text": "%%RESULT%% | %%ARGS%%",
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedRequests.length = 0;
    nowMs = 30_000;
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 32_000;
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "aborted",
          content: [],
        },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedRequests.length, 1);
    const abortedParams = new URLSearchParams(recordedRequests[0]?.body ?? "");
    assert.equal(abortedParams.get("title"), `change @ ${buildExpectedNotifyBasePath(cwd)} [0:02]`);
    assert.equal(abortedParams.get("message"), `${buildExpectedNotifyResult("aborted")} | Adjust docs`);

    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedRequests.length = 0;
    nowMs = 40_000;
    await pi.commands.get("req-write")!.handler("Write docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 42_000;
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "error",
          content: [],
        },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedRequests.length, 1);
    const errorParams = new URLSearchParams(recordedRequests[0]?.body ?? "");
    assert.equal(errorParams.get("title"), `write @ ${buildExpectedNotifyBasePath(cwd)} [0:02]`);
    assert.equal(errorParams.get("message"), `${buildExpectedNotifyResult("error")} | Write docs`);

    writeConfig({
      "notify-pushover-enabled": true,
      "notify-pushover-on-completed": true,
      "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
      "notify-pushover-api-token": "",
      "notify-pushover-priority": 1,
      "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
      "notify-pushover-text": "%%RESULT%%\n%%ARGS%%",
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedRequests.length = 0;
    nowMs = 50_000;
    await pi.commands.get("req-check")!.handler("Check docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 53_000;
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Completed.") }],
        },
      ],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedRequests.length, 0);
  } finally {
    setPiNotifyHttpsRequestForTests(undefined);
    Date.now = originalDateNow;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("pushover global enable controls status and suppresses delivery when disabled", async () => {
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: [
      "notifications",
      "Pushover User Key/Delivery Group Key",
      "Pushover Token/API Token Key",
      "Save and close",
      "Save and close",
    ],
    inputs: [
      "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
      "ah6bf5u2sj63mcvou6qamiabeoubbe",
    ],
  });

  await command!.handler("", ctx);
  writeProjectConfigOverrides(cwd, { GIT_WORKTREE_ENABLED: "disable" });

  const config = readGlobalConfigJson();
  const effectiveConfig = loadConfig(cwd);
  assert.equal(config["notify-pushover-enabled"], false);
  assert.equal(config["notify-pushover-on-completed"], true);
  assert.equal(effectiveConfig["notify-pushover-enabled"], false);
  assert.equal(effectiveConfig["notify-pushover-on-completed"], true);
  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 0,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      sound: "none",
    }),
  );

  const recordedRequests: string[] = [];
  setPiNotifyHttpsRequestForTests(((url: URL, options: Record<string, unknown>, callback?: (response: any) => void) => {
    void options;
    recordedRequests.push(url.toString());
    const fakeResponse = {
      on(_eventName: string, _handler: (...args: any[]) => void) {
        return fakeResponse;
      },
      resume() {
        return undefined;
      },
    };
    callback?.(fakeResponse);
    const fakeRequest = {
      on(_eventName: string, _handler: (...args: any[]) => void) {
        return fakeRequest;
      },
      end(_body?: string) {
        return undefined;
      },
    };
    return fakeRequest as unknown as ReturnType<typeof import("node:https").request>;
  }) as typeof import("node:https").request);

  try {
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-analyze")!.handler("Inspect src/index.ts", ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{ type: "text", text: buildFinalOutputText("Completed.") }],
        },
      ],
    }, ctx);
    assert.deepEqual(recordedRequests, []);
  } finally {
    setPiNotifyHttpsRequestForTests(undefined);
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("command notify routes through PI_NOTIFY_CMD placeholders and per-event toggles", async () => {
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  const writeConfig = (overrides: Record<string, unknown>) => {
    writeProjectConfigOverrides(cwd, {
      GIT_WORKTREE_ENABLED: "disable",
      ...overrides,
    });
  };
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);
  const originalDateNow = Date.now;
  const recordedCommands: string[] = [];
  let nowMs = 0;
  setPiNotifySpawnForTests(((command: string, args?: readonly string[] | undefined, _options?: Record<string, unknown>) => {
    void command;
    recordedCommands.push(String(args && args.length > 0 ? args[args.length - 1] : ""));
    const fakeChild = {
      once(_eventName: string, _handler: (...handlerArgs: unknown[]) => void) {
        return fakeChild;
      },
      unref() {
        return undefined;
      },
    };
    return fakeChild as unknown as ReturnType<typeof import("node:child_process").spawn>;
  }) as typeof import("node:child_process").spawn);
  Date.now = () => nowMs;

  try {
    writeConfig({
      "notify-enabled": true,
      "notify-on-completed": true,
      "notify-on-interrupted": false,
      "notify-on-failed": true,
      "notify-sound": "none",
      PI_NOTIFY_CMD: 'notify-send "%%PROMT%% @ %%BASE%% [%%TIME%%]" "%%RESULT%%"',
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedCommands.length = 0;
    nowMs = 0;
    await pi.commands.get("req-analyze")!.handler("Inspect src/index.ts", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 5_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.equal(recordedCommands.length, 1);
    assert.match(
      recordedCommands[0] ?? "",
      new RegExp(`analyze @ ${buildExpectedNotifyBasePath(cwd).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\[0:05\\]`),
    );
    assert.match(recordedCommands[0] ?? "", new RegExp(buildExpectedNotifyResult("stop")));

    recordedCommands.length = 0;
    nowMs = 10_000;
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 12_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "aborted", content: [] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedCommands.length, 0);

    writeConfig({
      "notify-enabled": true,
      "notify-on-completed": true,
      "notify-on-interrupted": true,
      "notify-on-failed": true,
      "notify-sound": "none",
      PI_NOTIFY_CMD: 'notify-send "%%PROMT%% @ %%BASE%% [%%TIME%%]" "%%RESULT%%"',
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedCommands.length = 0;
    nowMs = 20_000;
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 22_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "aborted", content: [] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedCommands.length, 1);
    assert.match(
      recordedCommands[0] ?? "",
      new RegExp(`change @ ${buildExpectedNotifyBasePath(cwd).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\[0:02\\]`),
    );
    assert.match(recordedCommands[0] ?? "", new RegExp(buildExpectedNotifyResult("aborted")));

    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedCommands.length = 0;
    nowMs = 30_000;
    await pi.commands.get("req-write")!.handler("Write docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    nowMs = 33_000;
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedCommands.length, 1);
    assert.match(
      recordedCommands[0] ?? "",
      new RegExp(`write @ ${buildExpectedNotifyBasePath(cwd).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\[0:03\\]`),
    );
    assert.match(recordedCommands[0] ?? "", new RegExp(buildExpectedNotifyResult("error")));
  } finally {
    setPiNotifySpawnForTests(undefined);
    Date.now = originalDateNow;
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("sound routing honors the selected sound state and per-event toggles", async () => {
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  const writeConfig = (overrides: Record<string, unknown>) => {
    writeProjectConfigOverrides(cwd, {
      GIT_WORKTREE_ENABLED: "disable",
      ...overrides,
    });
  };
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(cwd);
  const recordedCommands: string[] = [];
  setPiNotifySpawnForTests(((command: string, args?: readonly string[] | undefined, _options?: Record<string, unknown>) => {
    void command;
    recordedCommands.push(String(args && args.length > 0 ? args[args.length - 1] : ""));
    const fakeChild = {
      once(_eventName: string, _handler: (...handlerArgs: unknown[]) => void) {
        return fakeChild;
      },
      unref() {
        return undefined;
      },
    };
    return fakeChild as unknown as ReturnType<typeof import("node:child_process").spawn>;
  }) as typeof import("node:child_process").spawn);

  try {
    writeConfig({
      "notify-enabled": false,
      "notify-sound": "none",
      "notify-sound-on-completed": true,
      PI_NOTIFY_SOUND_HIGH_CMD: "echo high %%INSTALLATION_PATH%%",
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedCommands.length = 0;
    await pi.commands.get("req-analyze")!.handler("Inspect src/index.ts", ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Completed.") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.deepEqual(recordedCommands, []);

    writeConfig({
      "notify-enabled": false,
      "notify-sound": "high",
      "notify-sound-on-completed": false,
      "notify-sound-on-interrupted": true,
      "notify-sound-on-failed": false,
      PI_NOTIFY_SOUND_HIGH_CMD: "echo high %%INSTALLATION_PATH%%",
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedCommands.length = 0;
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "aborted", content: [] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedCommands.length, 1);

    writeConfig({
      "notify-enabled": false,
      "notify-sound": "high",
      "notify-sound-on-completed": false,
      "notify-sound-on-interrupted": false,
      "notify-sound-on-failed": true,
      PI_NOTIFY_SOUND_HIGH_CMD: "echo high %%INSTALLATION_PATH%%",
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    recordedCommands.length = 0;
    await pi.commands.get("req-write")!.handler("Write docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedCommands.length, 1);
  } finally {
    setPiNotifySpawnForTests(undefined);
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

test("sound toggle shortcut cycles active runtime pi-notify sound levels without persisting boot config", async () => {
  const cwd = createTempDir("pi-usereq-shortcut-notify-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const persistedConfig = getDefaultConfig(cwd);
  saveFixtureConfigs(cwd, persistedConfig);
  const persistedGlobalConfigText = fs.readFileSync(getGlobalConfigPath(), "utf8");
  const previousCwd = process.cwd();
  const pi = createFakePi();
  process.chdir(cwd);
  try {
    piUsereqExtension(pi);
  } finally {
    process.chdir(previousCwd);
  }

  const shortcut = pi.shortcuts.get("alt+s");
  assert.ok(shortcut);
  const ctx = createFakeCtx(cwd);
  await pi.emit("session_start", { reason: "startup" }, ctx);

  for (const expectedSound of ["low", "mid", "high", "none"]) {
    await shortcut!.handler(ctx);
    assert.equal(fs.readFileSync(getGlobalConfigPath(), "utf8"), persistedGlobalConfigText);
    assert.equal(
      ctx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        basePath: buildExpectedFakeBasePath(cwd),
        docsDir: DOCS_DIR,
        testsDir: "tests",
        srcDir: ["src"],
        contextFilledCells: 0,
        et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
        sound: expectedSound,
      }),
    );
  }
});

test("session_start loads the active runtime sound from persisted boot config", async () => {
  const cwd = createTempDir("pi-usereq-session-start-sound-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const persistedConfig = getDefaultConfig(cwd);
  persistedConfig["notify-sound"] = "mid";
  saveFixtureConfigs(cwd, persistedConfig);
  const previousCwd = process.cwd();
  const pi = createFakePi();
  process.chdir(cwd);
  try {
    piUsereqExtension(pi);
  } finally {
    process.chdir(previousCwd);
  }

  const ctx = createFakeCtx(cwd);
  await pi.emit("session_start", { reason: "startup" }, ctx);

  assert.equal(
    ctx.__state.statuses.get("pi-usereq"),
    buildExpectedFakeStatusText({
      basePath: buildExpectedFakeBasePath(cwd),
      docsDir: DOCS_DIR,
      testsDir: "tests",
      srcDir: ["src"],
      contextFilledCells: 0,
      et: "⏱︎ 0:00 ⌚︎0:00 ⌛︎0:00",
      sound: "mid",
    }),
  );
});

test("static-check exposes the supported programming languages", () => {
  const supported = getSupportedStaticCheckLanguageSupport();
  assert.equal(supported.length, 23);
  assert.deepEqual(supported.find((entry) => entry.language === "Python"), { language: "Python", extensions: [".py"] });
  assert.deepEqual(supported.find((entry) => entry.language === "JavaScript"), {
    language: "JavaScript",
    extensions: [".js", ".mjs"],
  });
});

test("configuration menu omits removed static-check raw-spec and reference actions", async () => {
  const cwd = createTempDir("pi-usereq-menu-sc-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: ["static-check"],
  });

  await command!.handler("", ctx);

  const renderedStaticCheckMenu = (ctx.__state.customRenderLines[1] ?? []).join("\n");
  const staticCheckItems = ctx.__state.selectCalls[1]?.items ?? [];
  assert.match(renderedStaticCheckMenu, /Add static code checker/);
  assert.match(renderedStaticCheckMenu, /View static code checker/);
  assert.match(renderedStaticCheckMenu, /Remove static code checker/);
  assert.match(renderedStaticCheckMenu, /Reset static code checker/);
  assert.deepEqual(staticCheckItems.slice(0, 4), [
    "Add static code checker",
    "View static code checker",
    "Remove static code checker",
    "Reset static code checker",
  ]);
  assert.deepEqual(
    staticCheckItems.slice(4, 27),
    getSupportedStaticCheckLanguageSupport().map((entry) => entry.language),
  );
  assert.deepEqual(staticCheckItems.slice(-1), ["Reset defaults"]);
  assert.doesNotMatch(renderedStaticCheckMenu, /Add entry from LANG=MODULE\[,CMD\[,PARAM\.\.\.\]\]/);
  assert.doesNotMatch(renderedStaticCheckMenu, /Show supported languages/);
});

test("configuration menu hides removed static-check modules from user-facing actions", async () => {
  const cwd = createTempDir("pi-usereq-menu-sc-hidden-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);
  const ctx = createFakeCtx(cwd, {
    selects: ["static-check"],
  });

  await command!.handler("", ctx);

  const renderedStaticCheckMenu = (ctx.__state.customRenderLines[1] ?? []).join("\n");
  assert.match(renderedStaticCheckMenu, /Add static code checker/);
  assert.doesNotMatch(renderedStaticCheckMenu, /Pylance/);
  assert.doesNotMatch(renderedStaticCheckMenu, /Ruff/);
});

test("configuration menu can toggle per-language static-check enablement", async () => {
  const cwd = createTempDir("pi-usereq-menu-sc-toggle-");
  fs.mkdirSync(path.dirname(path.join(cwd, ".pi-usereq.json")), { recursive: true });
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);

  await command!.handler(
    "",
    createFakeCtx(cwd, {
      selects: ["static-check", "Python", "Save and close", "Save and close"],
    }),
  );

  const localConfig = readProjectConfigJson(cwd);
  assert.ok(localConfig, "expected .usereq.conf to persist the static-check toggle");
  assert.equal((localConfig["static-check"] as Record<string, any>).Python.enabled, "disable");
  assert.deepEqual((localConfig["static-check"] as Record<string, any>).Python.checkers, getDefaultConfig(cwd)["static-check"].Python.checkers);
  assert.equal(Object.hasOwn(readGlobalConfigJson(), "static-check"), false);
  assert.equal(fs.existsSync(path.join(cwd, ".pi-usereq.json")), false);
});

test("configuration menu can add guided static-check entries for explicit supported languages", async () => {
  const cwd = createTempDir("pi-usereq-menu-sc-guided-");
  const pi = createFakePi();
  piUsereqExtension(pi);
  const command = pi.commands.get("pi-usereq");
  assert.ok(command);

  await command!.handler(
    "",
    createFakeCtx(cwd, {
      selects: [
        "static-check",
        "Add static code checker",
        "Ruby",
        "Save and close",
        "Save and close",
      ],
      inputs: ["true", ""],
    }),
  );

  const localConfig = readProjectConfigJson(cwd);
  assert.ok(localConfig, "expected .usereq.conf to persist guided static-check entry");
  assert.equal((localConfig["static-check"] as Record<string, any>).Ruby.enabled, "enable");
  assert.deepEqual((localConfig["static-check"] as Record<string, any>).Ruby.checkers, [
    { module: "Command", cmd: "rubocop", params: ["--format", "simple", "--no-color"] },
    { module: "Command", cmd: "true" },
  ]);
  assert.equal(Object.hasOwn(readGlobalConfigJson(), "static-check"), false);
  assert.equal(fs.existsSync(path.join(cwd, ".pi-usereq.json")), false);
});

/**
 * @brief Renders the expected fake workflow-state value token.
 * @details Maps `error` and `warning` to the blinking `error` theme token shared by REQ-223 and REQ-590 and renders every other state with the standard non-error `warning` value token. Runtime is O(1). No external state is mutated.
 * @param[in] workflowState {string} Workflow state rendered inside the `status` field.
 * @param[in] workflowRequest {string | undefined} Active orchestration request token without the `req-` prefix.
 * @return {string} Encoded fake workflow-state value.
 */
function buildExpectedFakeWorkflowStateValue(workflowState: string, workflowRequest?: string): string {
  const valueText = workflowRequest !== undefined
    ? `${workflowRequest} ➔ ${workflowState}`
    : workflowState;
  return workflowState === "error" || workflowState === "warning"
    ? formatFakeThemeForeground("error", `\u001b[5m${valueText}\u001b[25m`)
    : formatFakeThemeForeground("warning", valueText);
}

/**
 * @brief Describes one completion-marker run harness over a worktree-backed prompt command.
 * @details Bundles the fake runtime, both lifecycle contexts, the generated worktree facts, the recorded status-bar renders, and the terminal-event plus cleanup closures so status-marker closure tests assert merge, retention, and workflow-state behavior without duplicating fixture orchestration. The alias is compile-time only and introduces no runtime cost.
 */
type StatusMarkerClosureRun = {
  pi: FakePi;
  commandCtx: any;
  eventCtx: any;
  projectBase: string;
  worktreeName: string;
  executionBasePath: string;
  recordedStatuses: string[];
  emitAgentEnd: (messages: Array<Record<string, unknown>>) => Promise<void>;
  cleanup: () => void;
};

/**
 * @brief Starts one worktree-backed `req-change` run prepared for terminal-marker assertions.
 * @details Creates a temporary git project, activates the extension through the fake runtime, records every single-line status render on both the command and event contexts, starts a worktree-backed `req-change` execution, builds the lifecycle event context bound to the forked execution session without `switchSession`, emits `before_agent_start` plus `agent_start`, and commits one worktree change so closure has a mergeable artifact. Runtime is dominated by temporary git worktree setup and prompt preflight. Side effects are limited to temporary repository mutation, temporary session-file writes, process-cwd mutation, and in-memory fake UI records.
 * @param[in] worktreeFileName {string} Unique worktree file name committed before the terminal event.
 * @return {Promise<StatusMarkerClosureRun>} Prepared run harness with terminal-event and cleanup closures.
 */
async function startStatusMarkerClosureRun(worktreeFileName: string): Promise<StatusMarkerClosureRun> {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const recordedStatuses: string[] = [];
  const recordStatusRenders = (ctx: any): void => {
    const originalSetStatus = ctx.ui.setStatus.bind(ctx.ui);
    ctx.ui.setStatus = (key: string, value?: string) => {
      if (key === "pi-usereq" && value !== undefined) {
        recordedStatuses.push(value);
      }
      originalSetStatus(key, value);
    };
  };

  const pi = createFakePi();
  piUsereqExtension(pi);
  const commandCtx = createFakeCtx(projectBase);
  recordStatusRenders(commandCtx);
  await pi.emit("session_start", { reason: "startup" }, commandCtx);

  await pi.commands.get("req-change")!.handler("Adjust docs", commandCtx);
  const promptText = String(pi.sentUserMessages[0]?.content ?? "");
  const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
  assert.ok(worktreeMatch, promptText);
  const worktreeName = worktreeMatch?.[1] ?? "";
  const executionBasePath = worktreeMatch?.[2] ?? "";
  const executionSessionFile = commandCtx.sessionManager.getSessionFile() ?? "";
  assert.notEqual(executionSessionFile, "");

  const eventCtx = createFakeCtx(executionBasePath);
  recordStatusRenders(eventCtx);
  eventCtx.sessionManager.getSessionFile = () => executionSessionFile;
  eventCtx.sessionManager.getSessionDir = () => path.dirname(executionSessionFile);
  eventCtx.sessionManager.getCwd = () => executionBasePath;
  eventCtx.cwd = executionBasePath;
  delete eventCtx.switchSession;

  await pi.emit("before_agent_start", {}, eventCtx);
  await pi.emit("agent_start", {}, eventCtx);
  fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
  fs.writeFileSync(
    path.join(executionBasePath, "src", worktreeFileName),
    `export const STATUS_MARKER_WORK = "${worktreeFileName}";\n`,
    "utf8",
  );
  assert.equal(
    spawnSync("git", ["add", `src/${worktreeFileName}`], { cwd: executionBasePath, encoding: "utf8" }).status,
    0,
  );
  const worktreeCommit = spawnSync("git", ["commit", "-m", `status marker ${worktreeFileName}`], {
    cwd: executionBasePath,
    encoding: "utf8",
  });
  assert.equal(worktreeCommit.status, 0, worktreeCommit.stderr);

  return {
    pi,
    commandCtx,
    eventCtx,
    projectBase,
    worktreeName,
    executionBasePath,
    recordedStatuses,
    async emitAgentEnd(messages: Array<Record<string, unknown>>): Promise<void> {
      await pi.emit("agent_end", { messages }, eventCtx);
    },
    cleanup(): void {
      process.chdir(previousCwd);
      clearPersistedPromptCommandRuntimeState();
      clearPersistedPromptCommandFinalizationSnapshot();
      fs.rmSync(projectBase, { recursive: true, force: true });
      fs.rmSync(executionBasePath, { recursive: true, force: true });
    },
  };
}

/**
 * @brief Verifies intermediate reports remain unpublished until settlement.
 * @details Emits a valid intermediate report followed by an invalid terminal report and asserts that neither report nor commands leak into process-scoped capture. Runtime is dominated by the temporary worktree fixture. Side effects include isolated fixture and process-scoped state mutation.
 * @return {Promise<void>} Promise resolved after terminal capture assertions.
 * @throws {AssertionError} When an intermediate report becomes visible.
 * @satisfies REQ-463, REQ-653, REQ-656
 */
test("intermediate agent output remains unpublished before and after invalid settlement", async () => {
  resetNextWorkflowStateForTests();
  const run = await startStatusMarkerClosureRun("intermediate-capture.ts");
  try {
    await run.emitAgentEnd([{
      role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Intermediate.", [
        { command: "req-fix", text: "Intermediate command" },
      ]) }],
    }]);
    assert.equal(getCapturedAgentFinalOutputReport(), undefined);
    assert.deepEqual(getNextWorkflowCommands(), []);
    await run.pi.emit("agent_start", {}, run.eventCtx);
    await run.emitAgentEnd([{
      role: "assistant", stopReason: "stop", content: [{ type: "text", text: "Invalid terminal output" }],
    }]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);
    assert.equal(getCapturedAgentFinalOutputReport(), undefined);
    assert.deepEqual(getNextWorkflowCommands(), []);
  } finally {
    run.cleanup();
    resetNextWorkflowStateForTests();
  }
  const failedRun = await startStatusMarkerClosureRun("intermediate-failed.ts");
  try {
    await failedRun.emitAgentEnd([{
      role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Intermediate.", [
        { command: "req-fix", text: "Intermediate command" },
      ]) }],
    }]);
    await failedRun.pi.emit("agent_start", {}, failedRun.eventCtx);
    await failedRun.emitAgentEnd([{
      role: "assistant", stopReason: "error", content: [{ type: "text", text: "Provider failure" }],
    }]);
    await failedRun.pi.emit("agent_settled", {}, failedRun.eventCtx);
    assert.equal(getCapturedAgentFinalOutputReport(), undefined);
    assert.deepEqual(getNextWorkflowCommands(), []);
  } finally {
    failedRun.cleanup();
    resetNextWorkflowStateForTests();
  }
});

/**
 * @brief Builds the expected encoded `status` fragment of one rendered workflow state.
 * @details Reuses the fake theme encoder so assertions target the rendered `status:` field without reconstructing unrelated branch, context, elapsed, or sound fields. Runtime is O(1). No external state is mutated.
 * @param[in] workflowState {string} Workflow state expected in the rendered status bar.
 * @param[in] workflowRequest {string | undefined} Active orchestration request token without the `req-` prefix.
 * @return {string} Encoded `status:` fragment.
 */
function buildExpectedFakeStatusFieldFragment(workflowState: string, workflowRequest?: string): string {
  return `${formatFakeThemeForeground("accent", "status:")}${buildExpectedFakeWorkflowStateValue(workflowState, workflowRequest)}`;
}

/**
 * @brief Verifies a completed worktree-backed run reporting final-output JSON `result` `ok` merges and cleans up.
 * @details Starts one worktree-backed `req-change` execution, commits a worktree change, emits an `agent_end` whose final assistant text block is one final-output JSON with `result` `ok`, and settles the orchestration. The test proves the parsed gate permits the stash-assisted fast-forward merge from restored `base-path`, deletes the worktree plus branch, leaves the merged file in `base-path`, renders workflow state `idle`, and raises no error notification. Runtime is dominated by temporary git worktree setup, commit creation, and prompt finalization. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after merge and cleanup assertions complete.
 * @throws {AssertionError} Throws when the `result` `ok` closure skips the merge, retains the worktree, or renders a non-idle workflow state.
 * @satisfies REQ-584, REQ-585, TST-185
 */
test("status-marker closure merges and deletes the worktree plus branch for a result ok final message", async () => {
  const run = await startStatusMarkerClosureRun("status-ok.ts");
  try {
    await run.emitAgentEnd([
      {
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "text", text: buildFinalOutputText("Merged.") }],
      },
    ]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.equal(process.cwd(), run.projectBase);
    assert.ok(fs.existsSync(path.join(run.projectBase, "src", "status-ok.ts")));
    assert.equal(fs.existsSync(run.executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${run.worktreeName}`], {
        cwd: run.projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("done", "change"))),
      "expected a rendered idle workflow state after result ok closure",
    );
    assert.equal(
      run.eventCtx.__state.notifications.filter((entry: { level: string }) => entry.level === "error").length,
      0,
    );
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies a completed worktree-backed run carrying final-output JSON `result` `error` retains the worktree in `error`.
 * @details Starts one worktree-backed `req-change` execution, emits an `agent_end` whose final assistant text block is one final-output JSON with `result` `error`, and settles the orchestration. The test proves the parsed gate blocks merge and worktree deletion, keeps the worktree directory plus branch and the execution-session context visible, renders the blinking error workflow state, and emits one worktree-retention blocked-gate notification naming the JSON result without the host `Error: ` prefix. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after retention assertions complete.
 * @throws {AssertionError} Throws when the `result` `error` closure merges, deletes the worktree, or hides the error state.
 * @satisfies REQ-584, REQ-586, REQ-587, REQ-796, TST-186
 */
test("status-marker closure retains the worktree and parks error for a result error final message", async () => {
  const run = await startStatusMarkerClosureRun("status-error.ts");
  try {
    await run.emitAgentEnd([
      {
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "text", text: JSON.stringify({ result: "error", summary: "Blocked.", next_commands: [] }) }],
      },
    ]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.equal(fs.existsSync(run.executionBasePath), true);
    assert.equal(fs.existsSync(path.join(run.projectBase, "src", "status-error.ts")), false);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${run.worktreeName}`], {
        cwd: run.projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("error", "change"))),
      "expected a rendered blinking error workflow state after result error closure",
    );
    assert.match(
      run.eventCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><error>/,
    );
    assert.ok(
      run.eventCtx.__state.notifications.some(
        (entry: { message: string; level: string }) => entry.level === "info"
          && /retained worktree/.test(entry.message)
          && /JSON result "error"/.test(entry.message),
      ),
      "expected one worktree-retention blocked-gate notification naming the JSON result error gate",
    );
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies a `result` `error` closure captures the mandated `next_commands` and prints the Next-Workflow table, the retention line, and the `/req-continue` command table in the blocked-gate notification.
 * @details Starts one worktree-backed `req-change` execution, emits an `agent_end` whose final assistant text block is one final-output JSON with `result` `error` plus one `/req-change` entry carrying input text, and settles the orchestration. The test proves the parsed gate blocks merge and worktree deletion, the mandated entry reaches the process-scoped Next-Workflow array as one command plus input-text pair, and the single blocked-gate `info` notification carries the Next-Workflow table row with the full input text, the context-usage retention line, and the `/req-continue` command table positioned before the intense-red terminal diagnostic in the REQ-719/REQ-657 order. Runtime is dominated by the temporary worktree fixture. Side effects include isolated fixture and worktree directories.
 * @return {Promise<void>} Promise resolved after capture and notification assertions complete.
 * @throws {AssertionError} Throws when the mandated entry is dropped, a table or the retention line is missing, or any segment precedes the diagnostic out of the mandated order.
 * @satisfies REQ-587, REQ-653, REQ-654, REQ-656, REQ-657, REQ-712, REQ-716, REQ-719, REQ-733, REQ-796, TST-186
 */
test("status-marker closure captures next_commands and prints the Next-Workflow table for a result error final message", async () => {
  resetNextWorkflowStateForTests();
  const run = await startStatusMarkerClosureRun("status-error-commands.ts");
  try {
    await run.emitAgentEnd([
      {
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: JSON.stringify({
            result: "error",
            summary: "Blocked.",
            next_commands: [{ command: "/req-change", text: "Revise REQ-1 to allow the fix." }],
          }),
        }],
      },
    ]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.deepEqual(getNextWorkflowCommands(), [
      { command: "req-change", inputText: "Revise REQ-1 to allow the fix.", status: "pending" },
    ]);
    const blockedNotifications = run.eventCtx.__state.notifications.filter(
      (entry: { message: string; level: string }) => entry.level === "info"
        && /JSON result "error"/.test(entry.message),
    );
    assert.equal(blockedNotifications.length, 1);
    const blockedMessage = blockedNotifications[0].message as string;
    assert.match(blockedMessage, /Next Workflow/);
    assert.match(blockedMessage, /CHANGE/);
    assert.match(blockedMessage, /Revise REQ-1 to allow the fix\./);
    assert.ok(
      blockedMessage.indexOf("Next Workflow") < blockedMessage.indexOf("ERROR: Prompt closure"),
      "expected the Next-Workflow table before the terminal diagnostic",
    );
    // REQ-719: the blocked-gate diagnostic must position after the context-usage percentage
    // line and the `/req-continue` command table; REQ-657 pins the continue table right after
    // the retention line, so both print between the Next-Workflow table and the diagnostic.
    assert.match(blockedMessage, /Context retained\./);
    assert.match(blockedMessage, /\/req-continue 1/);
    assert.ok(
      blockedMessage.indexOf("Next Workflow") < blockedMessage.indexOf("Context retained."),
      "expected the context-usage retention line after the Next-Workflow table",
    );
    assert.ok(
      blockedMessage.indexOf("Context retained.") < blockedMessage.indexOf("/req-continue 1"),
      "expected the /req-continue command table after the retention line per REQ-657",
    );
    assert.ok(
      blockedMessage.indexOf("/req-continue 1") < blockedMessage.indexOf("ERROR: Prompt closure"),
      "expected the /req-continue command table before the terminal diagnostic per REQ-719",
    );
  } finally {
    run.cleanup();
    resetNextWorkflowStateForTests();
  }
});

/**
 * @brief Verifies the settle blocked-gate park reaches `error` even when UI notification delivery throws.
 * @details Starts one worktree-backed `req-change` execution, breaks the event-context UI notification channel, emits an `agent_end` whose final assistant text block is one valid final-output JSON with `result` `error`, then settles the orchestration. The test proves the terminal `error` workflow-state park, the pending-finalization clears, and the snapshot clear complete before notification delivery is attempted, so a throwing `ctx.ui.notify` never aborts the park nor leaves the orchestration `running`. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after exception-safe park assertions complete.
 * @throws {AssertionError} Throws when a throwing notification channel blocks the `error` park.
 * @satisfies REQ-209, REQ-587, REQ-588, REQ-796
 */
test("settle blocked-gate park reaches error even when notification delivery throws", async () => {
  const run = await startStatusMarkerClosureRun("settle-notify-throw.ts");
  try {
    run.eventCtx.ui.notify = () => {
      throw new Error("ui surface broken");
    };
    await run.emitAgentEnd([
      {
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "text", text: JSON.stringify({ result: "error", summary: "Blocked.", next_commands: [] }) }],
      },
    ]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.equal(fs.existsSync(run.executionBasePath), true);
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("error", "change"))),
      "expected the error park to complete despite the throwing notification channel",
    );
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies a completed worktree-backed run without one valid final-output JSON parks `error` with the diagnostic.
 * @details Starts one worktree-backed `req-change` execution, emits an `agent_end` whose final assistant text block carries no valid final-output JSON, and settles the orchestration. The test proves the invalid output blocks merge and worktree deletion, retains the worktree directory plus branch, renders the blinking error workflow state through the shared error theme token, and emits one worktree-retention blocked-gate notification carrying the JSON-contract diagnostic without the host `Error: ` prefix. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after invalid-output retention assertions complete.
 * @throws {AssertionError} Throws when an invalid-output closure merges, deletes the worktree, or renders a non-error state.
 * @satisfies REQ-584, REQ-586, REQ-588, REQ-590, REQ-796, TST-187
 */
test("status-marker closure retains the worktree and parks error when the final output is not one valid JSON object", async () => {
  const run = await startStatusMarkerClosureRun("status-missing.ts");
  try {
    await run.emitAgentEnd([
      {
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "text", text: "Report without a final-output JSON object." }],
      },
    ]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.equal(fs.existsSync(run.executionBasePath), true);
    assert.equal(fs.existsSync(path.join(run.projectBase, "src", "status-missing.ts")), false);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${run.worktreeName}`], {
        cwd: run.projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("error", "change"))),
      "expected a rendered blinking error workflow state when the final output is not one valid JSON object",
    );
    assert.match(
      run.eventCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><error>/,
    );
    assert.ok(
      run.eventCtx.__state.notifications.some(
        (entry: { message: string; level: string }) => entry.level === "info"
          && /retained worktree/.test(entry.message)
          && /not exactly one valid JSON object/.test(entry.message),
      ),
      "expected one worktree-retention blocked-gate notification carrying the JSON-contract diagnostic",
    );
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies a terminal worktree-backed run without text content stays merge-eligible.
 * @details Starts one worktree-backed `req-change` execution and emits an `agent_end` whose final assistant message carries only a `thinking` content block, then settles the orchestration. The test proves the empty inspected text keeps the run merge-eligible, so closure merges from restored `base-path`, deletes the worktree plus branch, leaves the merged file in `base-path`, and renders workflow state `idle`. Runtime is dominated by temporary git worktree setup plus prompt finalization. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after merge-eligibility assertions complete.
 * @throws {AssertionError} Throws when a text-less terminal message blocks the merge or retains the worktree.
 * @satisfies REQ-589, TST-188
 */
test("status-marker closure retains the worktree and parks error when the final assistant message exposes no text block", async () => {
  const run = await startStatusMarkerClosureRun("status-no-text.ts");
  try {
    await run.emitAgentEnd([
      {
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "thinking", thinking: "internal reasoning only" }],
      },
    ]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.equal(fs.existsSync(run.executionBasePath), true);
    assert.equal(fs.existsSync(path.join(run.projectBase, "src", "status-no-text.ts")), false);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${run.worktreeName}`], {
        cwd: run.projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("error", "change"))),
      "expected error workflow state for a text-less terminal message without valid final-output JSON",
    );
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies one final-output JSON with an invalid `result` domain parks `error`.
 * @details Starts one worktree-backed `req-change` execution and emits an `agent_end` whose final assistant text is one JSON object whose `result` carries the out-of-domain value `warn`. The test proves the mandatory `result` validation rejects the payload, retains the worktree, and renders the blinking error workflow state instead of merging. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after invalid-domain assertions complete.
 * @throws {AssertionError} Throws when the out-of-domain `result` permits the merge.
 * @satisfies REQ-584, REQ-588, REQ-678
 */
test("status-marker closure rejects one final-output JSON with an invalid result domain", async () => {
  const run = await startStatusMarkerClosureRun("status-dual.ts");
  try {
    await run.emitAgentEnd([
      {
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: JSON.stringify({ result: "warn", summary: "Invalid result domain.", next_commands: [] }),
        }],
      },
    ]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.equal(fs.existsSync(run.executionBasePath), true);
    assert.equal(fs.existsSync(path.join(run.projectBase, "src", "status-dual.ts")), false);
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("error", "change"))),
      "expected the invalid result domain to select the error gate",
    );
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies the terminal marker candidate follows the last `agent_end` run before settling.
 * @details Runs two worktree-backed `req-change` scenarios. The first emits one `result` `ok` final-output JSON and then one invalid follow-up run before `agent_settled`, proving the later run replaces the earlier candidate and retains the worktree in `error`. The second emits one `result` `error` final-output JSON and then one retried `result` `ok` run, proving the later gate makes closure merge, delete the worktree plus branch, and render `idle`. Runtime is dominated by two temporary git worktree fixtures plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after both overwrite directions are asserted.
 * @throws {AssertionError} Throws when the recorded candidate is not overwritten by the later run.
 * @satisfies REQ-463, REQ-584, REQ-585, REQ-588
 */
test("status-marker closure lets the last agent_end run overwrite the recorded marker candidate", async () => {
  const errorAfterOk = await startStatusMarkerClosureRun("status-overwrite-error.ts");
  try {
    await errorAfterOk.emitAgentEnd([
      { role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("First attempt.") }] },
    ]);
    await errorAfterOk.emitAgentEnd([
      { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "Follow-up attempt without one valid JSON object." }] },
    ]);
    await errorAfterOk.pi.emit("agent_settled", {}, errorAfterOk.eventCtx);

    assert.equal(fs.existsSync(errorAfterOk.executionBasePath), true);
    assert.ok(
      errorAfterOk.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("error", "change"))),
      "expected the later invalid run to replace the earlier result ok candidate",
    );
  } finally {
    errorAfterOk.cleanup();
  }

  const okAfterError = await startStatusMarkerClosureRun("status-overwrite-ok.ts");
  try {
    await okAfterError.emitAgentEnd([
      { role: "assistant", stopReason: "stop", content: [{ type: "text", text: JSON.stringify({ result: "error", summary: "First attempt.", next_commands: [] }) }] },
    ]);
    await okAfterError.emitAgentEnd([
      { role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Retried attempt.") }] },
    ]);
    await okAfterError.pi.emit("agent_settled", {}, okAfterError.eventCtx);

    assert.equal(process.cwd(), okAfterError.projectBase);
    assert.ok(fs.existsSync(path.join(okAfterError.projectBase, "src", "status-overwrite-ok.ts")));
    assert.equal(fs.existsSync(okAfterError.executionBasePath), false);
    assert.ok(
      okAfterError.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("done", "change"))),
      "expected the later result ok run to replace the earlier result error candidate",
    );
  } finally {
    okAfterError.cleanup();
  }
});

/**
 * @brief Verifies an earlier assistant message of the same run is not inspected for the marker.
 * @details Starts one worktree-backed `req-change` execution and emits an `agent_end` whose `messages` array carries an earlier assistant message containing one `result` `ok` final-output JSON followed by the final assistant message without one valid JSON object. The test proves the inspection uses only the final assistant message, so closure treats the output as invalid, retains the worktree, and renders the blinking error workflow state. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after final-message inspection assertions complete.
 * @throws {AssertionError} Throws when an earlier-message final-output JSON permits the merge.
 * @satisfies REQ-584, REQ-588
 */
test("status-marker closure inspects only the final assistant message of the terminal run", async () => {
  const run = await startStatusMarkerClosureRun("status-earlier-message.ts");
  try {
    await run.emitAgentEnd([
      { role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Tool phase.") }] },
      { role: "assistant", stopReason: "stop", content: [{ type: "text", text: "Closing note without one valid JSON object." }] },
    ]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.equal(fs.existsSync(run.executionBasePath), true);
    assert.equal(fs.existsSync(path.join(run.projectBase, "src", "status-earlier-message.ts")), false);
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("error", "change"))),
      "expected an earlier-message final-output JSON to remain uninspected",
    );
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies the closure consumes a final-output JSON delivered before a thinking-only terminal assistant message.
 * @details Starts one worktree-backed `req-change` execution, emits an `agent_end` whose earlier assistant message carries one valid final-output JSON with `result` `ok` plus one `next_commands` entry while the terminal assistant message exposes only a `thinking` content block, and settles the orchestration. The test proves the final-output inspection falls back to the latest text-bearing assistant message of the run so the parsed report and the Next-Workflow commands are captured (REQ-653, REQ-654) while the empty terminal-message text keeps the run merge-eligible (REQ-589): closure merges from restored `base-path`, deletes the worktree plus branch, renders workflow state `done`, and the captured array plus captured report expose the earlier JSON payload. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation, temporary session-file writes, and process-scoped capture mutation.
 * @return {Promise<void>} Promise resolved after capture and merge assertions complete.
 * @throws {AssertionError} Throws when the thinking-only terminal message discards the earlier final-output JSON or blocks the merge.
 * @satisfies REQ-653, REQ-654, REQ-589
 */
test("status-marker closure captures the earlier final-output JSON when the terminal assistant message is thinking-only", async () => {
  resetNextWorkflowStateForTests();
  const run = await startStatusMarkerClosureRun("status-earlier-json.ts");
  try {
    await run.emitAgentEnd([
      {
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: buildFinalOutputText("Delivered before the thinking-only terminal message.", [
            { command: "req-fix", text: "Repair the occupancy alert threshold helper" },
          ]),
        }],
      },
      {
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "thinking", thinking: "final internal reasoning without report text" }],
      },
    ]);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.equal(process.cwd(), run.projectBase);
    assert.ok(fs.existsSync(path.join(run.projectBase, "src", "status-earlier-json.ts")));
    assert.equal(fs.existsSync(run.executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${run.worktreeName}`], {
        cwd: run.projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("done", "change"))),
      "expected a rendered done workflow state after the thinking-only terminal message closure",
    );
    const capturedCommands = getNextWorkflowCommands();
    assert.equal(capturedCommands.length, 1, "expected the earlier final-output JSON next_commands entry to be captured");
    assert.equal(capturedCommands[0]?.command, "req-fix");
    assert.equal(capturedCommands[0]?.inputText, "Repair the occupancy alert threshold helper");
    assert.equal(
      getCapturedAgentFinalOutputReport()?.summary,
      "Delivered before the thinking-only terminal message.",
      "expected the earlier final-output JSON report to be captured",
    );
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies a terminal `agent_end` payload without a `messages` array stays merge-eligible.
 * @details Starts one worktree-backed `req-change` execution and emits an `agent_end` payload that omits the `messages` array entirely, then settles the orchestration. The test proves the missing array degrades to empty inspected text without throwing: outcome classification treats the payload as `completed`, the empty text keeps the run merge-eligible (REQ-589), `%%OUTPUT%%` resolves to the empty string (REQ-444), closure merges from restored `base-path`, deletes the worktree plus branch, renders workflow state `done`, and no final-output report or Next-Workflow command is captured. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after merge-eligibility assertions complete.
 * @throws {AssertionError} Throws when the missing `messages` array aborts closure handling or captures stale state.
 * @satisfies REQ-444, REQ-589
 */
test("status-marker closure retains the worktree and parks error when the agent_end payload carries no messages array", async () => {
  resetNextWorkflowStateForTests();
  const run = await startStatusMarkerClosureRun("status-no-messages.ts");
  try {
    await run.pi.emit("agent_end", {}, run.eventCtx);
    await run.pi.emit("agent_settled", {}, run.eventCtx);

    assert.equal(fs.existsSync(run.executionBasePath), true);
    assert.equal(fs.existsSync(path.join(run.projectBase, "src", "status-no-messages.ts")), false);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${run.worktreeName}`], {
        cwd: run.projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("error", "change"))),
      "expected a rendered error workflow state for a messages-less terminal payload without valid JSON",
    );
    assert.equal(getNextWorkflowCommands().length, 0, "expected no captured Next-Workflow command");
    assert.equal(getCapturedAgentFinalOutputReport(), undefined, "expected no captured final-output report");
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies `agent_settled` closure recovers finalization state lost to extension rebinding.
 * @details Starts one worktree-backed `req-change` execution, emits a `result` `ok` terminal `agent_end` on the originating runtime, then simulates the pi extension rebind by activating the extension on one fresh fake runtime whose in-memory controller starts empty while the process-scoped persistence survives, emits `session_start` with reason `fork` bound to the execution session so prompt-command state is restored, and settles the orchestration on the rebound runtime. The test proves the settle handler recovers the persisted finalization snapshot keyed by the execution-session file, so closure transitions through `merging` into the merge-and-delete finalization, restores `base-path`, deletes the worktree plus branch, and renders workflow state `done` even though the in-memory `pendingFinalization*` fields were lost. Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation, temporary session-file writes, and process-scoped persistence mutation.
 * @return {Promise<void>} Promise resolved after rebound closure assertions complete.
 * @throws {AssertionError} Throws when the rebound `agent_settled` handling skips closure or leaves the workflow `running`.
 * @satisfies REQ-279, REQ-463, REQ-464
 */
test("agent_settled closure recovers finalization state lost to extension rebinding", async () => {
  resetNextWorkflowStateForTests();
  const run = await startStatusMarkerClosureRun("status-rebound.ts");
  try {
    await run.emitAgentEnd([
      {
        role: "assistant",
        stopReason: "stop",
        content: [{ type: "text", text: buildFinalOutputText("Rebound finalization.") }],
      },
    ]);

    const reboundPi = createFakePi();
    piUsereqExtension(reboundPi);
    const reboundCtx = createFakeCtx(run.executionBasePath);
    const executionSessionFile = run.commandCtx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");
    reboundCtx.sessionManager.getSessionFile = () => executionSessionFile;
    reboundCtx.sessionManager.getSessionDir = () => path.dirname(executionSessionFile);
    reboundCtx.sessionManager.getCwd = () => run.executionBasePath;
    reboundCtx.cwd = run.executionBasePath;
    delete reboundCtx.switchSession;
    await reboundPi.emit("session_start", { reason: "fork", previousSessionFile: executionSessionFile }, reboundCtx);
    await reboundPi.emit("agent_settled", {}, reboundCtx);

    assert.equal(process.cwd(), run.projectBase);
    assert.ok(fs.existsSync(path.join(run.projectBase, "src", "status-rebound.ts")));
    assert.equal(fs.existsSync(run.executionBasePath), false);
    assert.notEqual(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${run.worktreeName}`], {
        cwd: run.projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(
      run.recordedStatuses.some((status) => status.includes(buildExpectedFakeStatusFieldFragment("done", "change"))),
      "expected the rebound runtime closure to render the done workflow state",
    );
    assert.equal(reboundCtx.__state.notifications.filter((entry: { level: string }) => entry.level === "error").length, 0);
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies `req-continue` registers outside the bundled prompt inventory, dispatches from `idle` and `done` with a numeric ordinal whenever the Next-Workflow array holds commands, and rejects empty arrays and invalid ordinals without state transitions.
 * @details Activates the extension on a no-source fixture, asserts the dedicated registration description, dispatches the first captured entry from the `idle` bootstrap state through a recording spy using the mandatory `1` ordinal while the workflow state stays `idle` (REQ-660, REQ-662), rejects the empty-array parameterized invocation with a deterministic error plus no operation and no workflow-state transition, reaches `done` through the no-source `req-workflow` placeholder path, and rejects the empty array plus out-of-range and non-numeric ordinals while preserving `done`. Runtime is dominated by temporary project setup plus handler dispatch. Side effects are limited to temporary filesystem mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after delegation and rejection-path assertions complete.
 * @throws {AssertionError} Throws when `req-continue` fails to dispatch from `idle` with a captured array and ordinal, mutates the workflow state on a validation error, or accepts an invalid ordinal.
 * @satisfies REQ-659, REQ-660, REQ-661, REQ-662, TST-218
 */
test("req-continue registers as a dedicated command, dispatches from idle with an ordinal, and rejects empty arrays and invalid ordinals", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const continueCommand = pi.commands.get("req-continue");
    assert.ok(continueCommand, "missing req-continue registration");
    assert.equal(continueCommand?.description, REQ_CONTINUE_COMMAND_DESCRIPTION);
    assert.ok(PROMPT_COMMAND_NAMES.every((promptName) => `req-${promptName}` !== "req-continue"));

    // REQ-660: `idle` stays runnable whenever the Next-Workflow array holds commands.
    captureTestNextWorkflowCommands([
      { command: "/req-check" },
      { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
    ]);
    const idleDelegationArgs: string[] = [];
    registerNextWorkflowCommandHandler("req-check", async (args) => {
      idleDelegationArgs.push(args);
    });
    await continueCommand!.handler("1", ctx);
    assert.deepEqual(idleDelegationArgs, [""]);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>idle<\/warning>/,
    );
    assert.equal(pi.sentUserMessages.length, 0);

    clearNextWorkflowCommands();
    await assert.rejects(
      continueCommand!.handler("1", ctx),
      /found no captured Next-Workflow command/,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>idle<\/warning>/,
    );

    captureTestNextWorkflowCommands([
      { command: "/req-check" },
      { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
    ]);
    await pi.commands.get("req-workflow")!.handler("", ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>workflow ➔ done<\/warning>/,
    );

    clearNextWorkflowCommands();
    await assert.rejects(
      continueCommand!.handler("1", ctx),
      /found no captured Next-Workflow command/,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>workflow ➔ done<\/warning>/,
    );

    captureTestNextWorkflowCommands([
      { command: "/req-check" },
      { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
    ]);
    await assert.rejects(
      continueCommand!.handler("3", ctx),
      /outside the captured Next-Workflow range 1\.\.2/,
    );
    await assert.rejects(
      continueCommand!.handler("abc", ctx),
      /requires a numeric ordinal/,
    );
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>workflow ➔ done<\/warning>/,
    );
    assert.equal(pi.sentUserMessages.length, 0);
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `req-continue` delegates the one-based ordinal-selected entry through the registered handler with the captured input text.
 * @details Reaches `done` through the no-source `req-workflow` placeholder path, captures two Next-Workflow entries, replaces the `req-check` and `req-fix` registry handlers with recording spies, and asserts the mandatory `1` ordinal dispatches the first entry, the `2` ordinal dispatches the second entry with the exact captured input text, and the shared workflow state stays untouched because the delegated command owns every transition. Runtime is dominated by temporary project setup plus spy dispatch. Side effects are limited to temporary filesystem mutation and in-memory spy records.
 * @return {Promise<void>} Promise resolved after delegation assertions complete.
 * @throws {AssertionError} Throws when selection order, forwarded arguments, or forwarded context deviate from a manual user invocation.
 * @satisfies REQ-662, REQ-663, REQ-664, TST-217
 */
test("req-continue delegates the ordinal-selected entry through the registered handler", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    captureTestNextWorkflowCommands([
      { command: "/req-check" },
      { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
    ]);
    await pi.commands.get("req-workflow")!.handler("", ctx);

    const checkCalls: Array<{ args: string; ctx: unknown }> = [];
    const fixCalls: Array<{ args: string; ctx: unknown }> = [];
    registerNextWorkflowCommandHandler("req-check", async (args, delegatedCtx) => {
      checkCalls.push({ args, ctx: delegatedCtx });
    });
    registerNextWorkflowCommandHandler("req-fix", async (args, delegatedCtx) => {
      fixCalls.push({ args, ctx: delegatedCtx });
    });

    await pi.commands.get("req-continue")!.handler("1", ctx);
    assert.deepEqual(checkCalls.map((call) => call.args), [""]);
    assert.equal(checkCalls[0]?.ctx, ctx);
    assert.equal(fixCalls.length, 0);

    await pi.commands.get("req-continue")!.handler("2", ctx);
    assert.deepEqual(fixCalls.map((call) => call.args), ["Fix the flaky retry path in the orchestrator loop"]);
    assert.equal(fixCalls[0]?.ctx, ctx);
    assert.equal(checkCalls.length, 1);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>workflow ➔ done<\/warning>/,
    );
    assert.equal(pi.sentUserMessages.length, 0);
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies parameter-less `req-continue` delivers the Next-Workflow table as one notification from every workflow state without side effects.
 * @details Activates the extension on a no-source fixture, asserts the empty-array parameter-less invocation delivers the documented placeholder as exactly one info notification from `idle` with an empty editor, captures two entries whose long input text stays untruncated in the full-text table, asserts the parameter-less invocation delivers the exact `N.`, `Next Workflow`, and `Text` rounded table as exactly one info notification from `idle` with no dispatch and no sent user message, reaches `done` through the no-source `req-workflow` placeholder path and delivers the same table from `done` without state change, parks the workflow state in `error` through a dirty `req-references` validation and delivers the same table from `error` without state change or array mutation. Runtime is dominated by temporary project setup plus handler dispatch. Side effects are limited to temporary filesystem mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after notification-delivery and state-preservation assertions complete.
 * @throws {AssertionError} Throws when the parameter-less print dispatches a workflow, truncates or reorders table cells, emits a different notification payload or count, mutates the workflow state, or mutates the captured Next-Workflow array.
 * @satisfies REQ-738, REQ-739, REQ-740, REQ-741, REQ-911, REQ-912, TST-235, TST-236
 */
test("req-continue delivers the Next-Workflow table without a parameter from every workflow state", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    const notificationsAfterStartup = ctx.__state.notifications.length;
    const continueCommand = pi.commands.get("req-continue");
    assert.ok(continueCommand, "missing req-continue registration");

    // REQ-741, REQ-911: the empty array delivers the documented placeholder as exactly
    // one notification while the editor text stays empty.
    await continueCommand!.handler("", ctx);
    assert.equal(ctx.__state.notifications.length, notificationsAfterStartup + 1);
    assert.equal(ctx.__state.notifications.at(-1)!.message, NEXT_WORKFLOW_EMPTY_LIST_TEXT);
    assert.equal(ctx.__state.notifications.at(-1)!.level, "info");
    assert.equal(ctx.__state.editorText, "");
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>idle<\/warning>/,
    );

    const fullInputText = "Fix the flaky retry path in the orchestrator loop and verify every regression suite stays green";
    const captureParse = parseAgentFinalOutput(buildFinalOutputText("Test summary.", [
      { command: "/req-fix", text: fullInputText },
      { command: "/req-check" },
    ]));
    captureNextWorkflowCommands(captureParse);
    const expectedTable = formatNextWorkflowCommandTable([
      { command: "req-fix", inputText: fullInputText },
      { command: "req-check", inputText: "" },
    ]);
    assert.ok(expectedTable.includes(fullInputText.slice(0, 20)), "the printed table keeps the untruncated head of the input text");
    assert.ok(!expectedTable.includes(" .. "), "the printed table keeps the full text instead of the condensed citation");
    const notificationsBeforeIdlePrint = ctx.__state.notifications.length;

    // REQ-738, REQ-739, REQ-740, REQ-911, REQ-912: the parameter-less print runs from
    // `idle` and emits exactly one info notification carrying the Next-Workflow section
    // table syntax while the editor text stays empty.
    await continueCommand!.handler("", ctx);
    assert.equal(ctx.__state.notifications.length, notificationsBeforeIdlePrint + 1);
    assert.equal(ctx.__state.notifications.at(-1)!.message, expectedTable);
    assert.equal(ctx.__state.notifications.at(-1)!.level, "info");
    assert.equal(ctx.__state.editorText, "");
    assert.equal(pi.sentUserMessages.length, 0);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>idle<\/warning>/,
    );
    assert.deepEqual(
      getNextWorkflowCommands().map((entry) => entry.command),
      ["req-fix", "req-check"],
    );

    // REQ-740: runnable from the `done` terminal state without transitions.
    await pi.commands.get("req-workflow")!.handler("", ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>workflow ➔ done<\/warning>/,
    );
    captureNextWorkflowCommands(captureParse);
    const notificationsBeforeDonePrint = ctx.__state.notifications.length;
    await continueCommand!.handler("", ctx);
    assert.equal(ctx.__state.notifications.length, notificationsBeforeDonePrint + 1);
    assert.equal(ctx.__state.notifications.at(-1)!.message, expectedTable);
    assert.equal(ctx.__state.notifications.at(-1)!.level, "info");
    assert.equal(ctx.__state.editorText, "");
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>workflow ➔ done<\/warning>/,
    );

    // REQ-740: runnable from the `error` state without transitions; the captured array
    // survives the failing `req-references` git validation unchanged (REQ-739).
    fs.writeFileSync(path.join(projectBase, "dirty.txt"), "dirty\n");
    await assert.rejects(
      pi.commands.get("req-references")!.handler("", ctx),
      /Git status unclear/,
    );
    const notificationsAfterError = ctx.__state.notifications.length;
    assert.ok(notificationsAfterError > notificationsBeforeDonePrint);
    await continueCommand!.handler("", ctx);
    assert.equal(ctx.__state.notifications.length, notificationsAfterError + 1);
    assert.equal(ctx.__state.notifications.at(-1)!.message, expectedTable);
    assert.equal(ctx.__state.notifications.at(-1)!.level, "info");
    assert.equal(ctx.__state.editorText, "");
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><error>\u001b\[5mreferences ➔ error\u001b\[25m<\/error>/,
    );
    assert.deepEqual(
      getNextWorkflowCommands().map((entry) => entry.command),
      ["req-fix", "req-check"],
    );
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies a completed prompt run captures the Next-Workflow commands and renders the report plus retention tables inside the final retention notification.
 * @details Runs one no-worktree `req-change` orchestration until workflow state becomes `running`, emits `agent_end` whose final assistant text is one final-output JSON whose `next_commands` array carries a purged `/new` entry plus two pi-usereq command entries, and asserts the terminal `done` state, the markdown report sections plus the full-text Next-Workflow command table rendered before the `Context retained.` retention line, the `/req-continue` command table carrying only the condensed citations rendered one blank line after the retention line, and the subsequent `/req-continue` ordinal delegation carrying the exact captured input text. Runtime is dominated by temporary project setup plus fake lifecycle dispatch. Side effects are limited to temporary filesystem mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after capture and retention assertions complete.
 * @throws {AssertionError} Throws when the capture skips the terminal output, the retention notification omits or misrenders the report or the list, or the ordinal delegation forwards the wrong input text.
 * @satisfies REQ-653, REQ-654, REQ-655, REQ-656, REQ-657, REQ-658, REQ-681, REQ-682, REQ-683, REQ-684, TST-216
 */
test("completed prompt run captures next-workflow commands and renders the report plus retention tables", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo();
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_ENABLED: "disable" });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-change")!.handler("Improve the retry handling path", ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ running<\/warning>/,
    );

    const fixSpyArgs: string[] = [];
    registerNextWorkflowCommandHandler("req-fix", async (args) => {
      fixSpyArgs.push(args);
    });
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: buildFinalOutputText(
            "Retry handling improved.",
            [
              { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
              { command: "/req-check", text: "" },
            ],
            {
              outcome: "Retry handling hardened.",
              next_workflow: "Continue with the captured commands.",
            },
          ),
        }],
      }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ done<\/warning>/,
    );
    const retentionNotifications = ctx.__state.notifications.filter(
      (entry: { message: string; level: string }) => entry.level === "info"
        && entry.message.includes("Context retained."),
    );
    assert.equal(retentionNotifications.length, 1);
    assert.equal(
      retentionNotifications[0]?.message,
      [
        "\u001b[93m╭─────────╮\u001b[0m",
        "\u001b[93m│ Summary │\u001b[0m",
        "\u001b[93m╰─────────╯\u001b[0m",
        "\u001b[97mRetry handling improved.\u001b[0m",
        "",
        "\u001b[93m╭─────────╮\u001b[0m",
        "\u001b[93m│ Outcome │\u001b[0m",
        "\u001b[93m╰─────────╯\u001b[0m",
        "Retry handling hardened.",
        "",
        "\u001b[93m╭───────────────╮\u001b[0m",
        "\u001b[93m│ Next Workflow │\u001b[0m",
        "\u001b[93m╰───────────────╯\u001b[0m",
        "Continue with the captured commands.",
        "",
        "╭────┬───────────────┬─────────────────────────────────╮",
        "│ N. │ Next Workflow │ Text                            │",
        "╞════╪═══════════════╪═════════════════════════════════╡",
        "│  1 │ FIX           │ Fix the flaky retry path in the │",
        "│    │               │ orchestrator loop               │",
        "├────┼───────────────┼─────────────────────────────────┤",
        "│  2 │ CHECK         │ N/A                             │",
        "╰────┴───────────────┴─────────────────────────────────╯",
        "",
        "Context retained. Start a new session with a clean context (/new) before the next /req-* command.",
        "",
        "╭──────────────────┬──────────┬────────────────────────────────────╮",
        "│ Continue command │ Workflow │ Text                               │",
        "╞══════════════════╪══════════╪════════════════════════════════════╡",
        "│ /req-continue 1  │ FIX      │ Fix the flaky retry  .. rator loop │",
        "├──────────────────┼──────────┼────────────────────────────────────┤",
        "│ /req-continue 2  │ CHECK    │ N/A                                │",
        "╰──────────────────┴──────────┴────────────────────────────────────╯",
      ].join("\n"),
    );
    assert.ok(!retentionNotifications[0]?.message.includes("3. /new"));

    await pi.commands.get("req-continue")!.handler("1", ctx);
    assert.deepEqual(fixSpyArgs, ["Fix the flaky retry path in the orchestrator loop"]);
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies worktree-backed closure binds Next-Workflow actions to the original base session so `/req-continue` succeeds after restoring back from the execution session.
 * @details Starts a worktree-backed `req-change` run from base session `S_orig`, switches execution to a distinct worktree session `S_exec`, settles with `result: "ok"` and one `/req-check` Next-Workflow entry while `eventCtx` reports `S_exec`, then invokes `/req-continue 1` from a context reporting `S_orig` and asserts delegation succeeds with the captured input text instead of rejecting with a cross-session mismatch.
 * @return {Promise<void>} Promise resolved after worktree closure and `/req-continue` delegation assertions complete.
 * @throws {AssertionError} Throws when closure binds `S_exec` instead of `S_orig` or `/req-continue` fails with a session mismatch error.
 * @satisfies REQ-654, REQ-656, REQ-663, TST-217
 */
test("req-continue succeeds on base session after worktree closure settled in execution session", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  let executionBasePath = "";
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const baseCtx = createFakeCtx(projectBase);
    const originalSessionFile = baseCtx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(originalSessionFile, "");

    await pi.emit("session_start", { reason: "startup" }, baseCtx);
    await pi.commands.get("req-change")!.handler("Adjust docs", baseCtx);

    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    executionBasePath = worktreeMatch?.[2] ?? "";
    const executionSessionFile = baseCtx.sessionManager.getSessionFile() ?? "";
    assert.notEqual(executionSessionFile, "");
    assert.notEqual(
      path.resolve(executionSessionFile),
      path.resolve(originalSessionFile),
      "execution session must differ from base session to reproduce worktree closure",
    );

    const eventCtx = createFakeCtx(executionBasePath);
    eventCtx.sessionManager.getSessionFile = () => executionSessionFile;
    eventCtx.sessionManager.getSessionDir = () => path.dirname(executionSessionFile);
    eventCtx.sessionManager.getCwd = () => executionBasePath;
    eventCtx.cwd = executionBasePath;
    delete eventCtx.switchSession;

    await pi.emit("before_agent_start", {}, eventCtx);
    await pi.emit("agent_start", {}, eventCtx);
    fs.mkdirSync(path.join(executionBasePath, "src"), { recursive: true });
    fs.writeFileSync(path.join(executionBasePath, "src", "wt-continue-check.ts"), "export const OK = true;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/wt-continue-check.ts"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);
    assert.equal(spawnSync("git", ["commit", "-m", "wt continue check"], { cwd: executionBasePath, encoding: "utf8" }).status, 0);

    await pi.emit("agent_end", {
      messages: [
        {
          role: "assistant",
          stopReason: "stop",
          content: [{
            type: "text",
            text: buildFinalOutputText("Merged worktree.", [
              { command: "/req-check", text: "Verify after merge." },
            ]),
          }],
        },
      ],
    }, eventCtx);
    await pi.emit("agent_settled", {}, eventCtx);

    const checkSpyArgs: string[] = [];
    registerNextWorkflowCommandHandler("req-check", async (args) => {
      checkSpyArgs.push(args);
    });

    const restoredBaseCtx = createFakeCtx(projectBase);
    restoredBaseCtx.sessionManager.getSessionFile = () => originalSessionFile;
    restoredBaseCtx.sessionManager.getSessionDir = () => path.dirname(originalSessionFile);
    restoredBaseCtx.sessionManager.getCwd = () => projectBase;
    restoredBaseCtx.cwd = projectBase;

    await pi.commands.get("req-continue")!.handler("1", restoredBaseCtx);
    assert.deepEqual(checkSpyArgs, ["Verify after merge."]);
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    clearPersistedPromptCommandRuntimeState();
    clearPersistedPromptCommandFinalizationSnapshot();
    fs.rmSync(projectBase, { recursive: true, force: true });
    if (executionBasePath !== "") {
      fs.rmSync(executionBasePath, { recursive: true, force: true });
    }
  }
});

/**
 * @brief Verifies `req-continue` recovers the persisted terminal workflow state on a replacement runtime bound before the terminal transition persisted.
 * @details Reproduces the production pi `switchSession` rebind ordering that left a replacement extension runtime parked on the bootstrap `idle` state: one orchestrating runtime persists the in-flight `merging` prompt-command state whose execution session targets a different session file, a replacement runtime binds and receives `session_start` with reason `resume` while the persisted state is still non-terminal so both restore branches skip it, the orchestrating runtime then persists the terminal `done` transition plus the captured Next-Workflow array exactly like the initiating instance does after the base-session restoration, and the `/req-continue` dispatch on the replacement runtime must resynchronize the persisted terminal state, delegate the first captured entry through the registered handler with the captured input text, render the recovered `change ➔ done` status value, and keep the workflow state untouched by `req-continue` itself. Runtime is dominated by temporary project setup plus handler dispatch. Side effects are limited to temporary filesystem mutation and in-memory spy records.
 * @return {Promise<void>} Promise resolved after recovery and delegation assertions complete.
 * @throws {AssertionError} Throws when the replacement runtime rejects `/req-continue` with the idle diagnostic, delegates the wrong entry or input text, or mutates the workflow state on the `req-continue` path.
 * @satisfies REQ-656, REQ-660, REQ-662, REQ-663, REQ-664, TST-218
 */
test("req-continue recovers the persisted terminal state on a replacement runtime bound before the terminal transition", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    // Production restore-back ordering: the orchestrating instance is inside the closure
    // (persisted in-flight `merging`) whose execution session targets a different session
    // file than the restored base session the replacement runtime is about to bind.
    const executionPlan: PromptCommandExecutionPlan = {
      promptName: "change",
      promptArgs: "",
      gitPath: projectBase,
      branchName: "work",
      basePath: projectBase,
      contextPath: projectBase,
      parentPath: path.dirname(projectBase),
      baseDir: path.basename(projectBase),
      originalSessionFile: createFakeSessionFile(projectBase),
      executionSessionFile: path.join(projectBase, "exec-session.jsonl"),
      originalModel: undefined,
      originalThinkingLevel: undefined,
    };
    writePersistedPromptCommandRuntimeState({
      workflowState: "merging",
      workflowRequest: "change",
      pendingPromptRequest: undefined,
      activePromptRequest: executionPlan,
    });

    // pi switchSession: teardownCurrent("resume") plus createRuntime(...) rebinds a fresh
    // extension runtime and fires session_start reason "resume" BEFORE the initiating
    // instance persists its terminal transition, so every restore branch skips here.
    const replacementPi = createFakePi();
    piUsereqExtension(replacementPi);
    const replacementCtx = createFakeCtx(projectBase);
    await replacementPi.emit("session_start", { reason: "resume" }, replacementCtx);
    assert.match(
      replacementCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>idle<\/warning>/,
    );

    // The initiating instance completes the closure afterwards: terminal `done` plus the
    // captured Next-Workflow array reach the process-scoped persistence exactly like the
    // production `setPiUsereqWorkflowState` plus capture sequence after base-path restore.
    writePersistedPromptCommandRuntimeState({
      workflowState: "done",
      workflowRequest: "change",
      pendingPromptRequest: undefined,
      activePromptRequest: undefined,
    });
    captureTestNextWorkflowCommands([
      { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
    ]);

    const fixSpyArgs: string[] = [];
    registerNextWorkflowCommandHandler("req-fix", async (args) => {
      fixSpyArgs.push(args);
    });

    // The replacement runtime owns the active session, so pi dispatches /req-continue to it.
    await replacementPi.commands.get("req-continue")!.handler("1", replacementCtx);
    assert.deepEqual(fixSpyArgs, ["Fix the flaky retry path in the orchestrator loop"]);
    assert.match(
      replacementCtx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>change ➔ done<\/warning>/,
    );
    assert.equal(replacementPi.sentUserMessages.length, 0);
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies the Next-Workflow wipe placement: preserved on failed pre-checks and REQ-224 auto-recovery, wiped immediately before a `new` agentic flow dispatch.
 * @details Seeds two captured Next-Workflow entries, fails one `req-change` preflight through a staged uncommitted change, and asserts the array survives the failed pre-checks; fails one further `req-change` invocation from the parked `error` state so its auto-recovery boundary is crossed while the array still survives, proving auto-recovery preserves the captured commands; then cleans the repository, samples the process-scoped array inside the prompt-delivery fallback, and asserts the dispatch-time sample is empty, proving the wipe runs immediately before the `new` agentic session starts after every pre-check succeeded. Runtime is dominated by temporary project setup plus handler dispatch. Side effects are limited to temporary filesystem mutation, temporary repository mutation, and fake UI notifications.
 * @return {Promise<void>} Promise resolved after wipe-placement assertions complete.
 * @throws {AssertionError} Throws when a failed pre-check or auto-recovery drops the captured array, or the prompt dispatch observes a non-empty array.
 * @satisfies REQ-656, REQ-669, REQ-670, TST-221, TST-263
 */
test("next-workflow wipe runs right before a new flow dispatch and survives failed pre-checks plus auto-recovery", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo();
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_ENABLED: "disable" });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    captureTestNextWorkflowCommands([
      { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
      { command: "/req-check" },
    ]);
    assert.equal(getNextWorkflowCommands().length, 2);

    // REQ-669: failed slash-command pre-checks preserve the captured array.
    fs.writeFileSync(path.join(projectBase, "uncommitted.txt"), "dirty\n", "utf8");
    assert.equal(spawnSync("git", ["add", "uncommitted.txt"], { cwd: projectBase, encoding: "utf8" }).status, 0);
    await assert.rejects(
      pi.commands.get("req-change")!.handler("Adjust docs", ctx),
      /Git status unclear/,
    );
    assert.equal(getNextWorkflowCommands().length, 2);

    // REQ-670/REQ-224: auto-recovery preserves the captured array across the `error`
    // park recovery boundary while the second failed pre-check parks `error` again.
    await assert.rejects(
      pi.commands.get("req-change")!.handler("Adjust docs again", ctx),
      /Git status unclear/,
    );
    assert.equal(getNextWorkflowCommands().length, 2);
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) =>
      entry.level === "info" && /Auto-reset: recovered the error workflow state/.test(entry.message)));

    // REQ-669: the wipe runs immediately before the `new` agentic flow dispatch.
    fs.rmSync(path.join(projectBase, "uncommitted.txt"), { force: true });
    assert.equal(spawnSync("git", ["reset", "--quiet"], { cwd: projectBase, encoding: "utf8" }).status, 0);
    const dispatchSamples: number[] = [];
    const originalSendUserMessage = pi.sendUserMessage.bind(pi);
    pi.sendUserMessage = (content: unknown, options?: unknown) => {
      dispatchSamples.push(getNextWorkflowCommands().length);
      originalSendUserMessage(content, options);
    };
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    assert.deepEqual(dispatchSamples, [0]);
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `req-print-result` reprints the emitted retention notification identically from every workflow state and rejects deterministically without retention.
 * @details Activates the extension on a no-source fixture, asserts the missing-retention invocation emits the deterministic error notification and rejects from `idle` without state change, seeds one captured final-output report plus a two-entry Next-Workflow array, completes the no-source `req-workflow` flow so its terminal retention notification becomes the retained message, and asserts the invocation redelivers that exact notification with info severity from `done` with no dispatch, no sent user message, no workflow-state change, and no captured-state mutation; parks the workflow state in `error` through a dirty `req-references` validation and reprints the identical notification from `error`, and asserts `/req-continue` delegation reaches the registered `req-print-result` handler with the identical reprint. Runtime is dominated by temporary project setup plus handler dispatch. Side effects are limited to temporary filesystem mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after reprint and rejection assertions complete.
 * @throws {AssertionError} Throws when the reprint differs from the emitted retention notification, emits the wrong severity, mutates workflow state or captured state, or the missing-retention rejection changes state.
 * @satisfies REQ-771, REQ-776, REQ-777, REQ-778, REQ-779, REQ-780, TST-244
 */
test("req-print-result reprints the emitted retention notification identically from every workflow state", async () => {
  resetNextWorkflowStateForTests();
  resetResultRetentionStateForTests();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    const printResultCommand = pi.commands.get("req-print-result");
    assert.ok(printResultCommand, "missing req-print-result registration");
    assert.equal(printResultCommand!.description, REQ_PRINT_RESULT_COMMAND_DESCRIPTION);
    assert.equal(NEXT_WORKFLOW_COMMAND_NAMES.includes("req-print-result"), false);

    // REQ-779: no retained message yet, so the invocation emits the deterministic
    // `ERROR: `-prefixed diagnostic at `info` severity (REQ-797), rejects, and mutates
    // no workflow state.
    const notificationsAfterStartup = ctx.__state.notifications.length;
    await assert.rejects(
      printResultCommand!.handler("", ctx),
      /no retained final-output notification/,
    );
    const emptyStateNotification = ctx.__state.notifications.at(-1)!;
    assert.equal(emptyStateNotification.level, "info");
    assert.match(emptyStateNotification.message, /^ERROR: \/req-print-result/);
    assert.equal(ctx.__state.notifications.length, notificationsAfterStartup + 1);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>idle<\/warning>/,
    );

    // Seed the captured agentic-flow outcome, then let the no-source `req-workflow`
    // completion emit and capture its terminal retention notification (REQ-771).
    const fullInputText = "Fix the flaky retry path in the orchestrator loop and verify every regression suite stays green";
    const captureParse = parseAgentFinalOutput(buildFinalOutputText("Test summary.", [
      { command: "/req-fix", text: fullInputText },
      { command: "/req-check" },
    ], { outcome: "All changes verified." }));
    captureAgentFinalOutputReport(captureParse);
    captureNextWorkflowCommands(captureParse);
    await pi.commands.get("req-workflow")!.handler("", ctx);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>workflow ➔ done<\/warning>/,
    );
    const retainedMessage = getRetainedResultMessage();
    assert.ok(retainedMessage, "the no-source completion must retain its terminal notification");
    assert.ok(retainedMessage.includes("Test summary."), "the retained message carries the captured report");
    assert.ok(retainedMessage.includes(fullInputText.slice(0, 20)), "the retained message carries the Next-Workflow table");
    const notificationsAfterCompletion = ctx.__state.notifications.length;

    // REQ-777, REQ-778: the reprint redelivers the exact retained message with info
    // severity from `done` and mutates no workflow state or captured state.
    await printResultCommand!.handler("", ctx);
    const firstReprint = ctx.__state.notifications.at(-1)!;
    assert.equal(ctx.__state.notifications.length, notificationsAfterCompletion + 1);
    assert.equal(firstReprint.level, "info");
    assert.equal(firstReprint.message, retainedMessage);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><warning>workflow ➔ done<\/warning>/,
    );
    assert.equal(pi.sentUserMessages.length, 0);
    assert.equal(getRetainedResultMessage(), retainedMessage);
    assert.deepEqual(
      getNextWorkflowCommands().map((entry) => entry.command),
      ["req-fix", "req-check"],
    );

    // REQ-778: runnable from the `error` state without transitions.
    fs.writeFileSync(path.join(projectBase, "dirty.txt"), "dirty\n");
    await assert.rejects(
      pi.commands.get("req-references")!.handler("", ctx),
      /Git status unclear/,
    );
    const notificationsAfterError = ctx.__state.notifications.length;
    await printResultCommand!.handler("", ctx);
    const errorReprint = ctx.__state.notifications.at(-1)!;
    assert.equal(ctx.__state.notifications.length, notificationsAfterError + 1);
    assert.equal(errorReprint.level, "info");
    assert.equal(errorReprint.message, retainedMessage);
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><error>\u001b\[5mreferences ➔ error\u001b\[25m<\/error>/,
    );

    // REQ-780 / TST-244: req-print-result is excluded from model-allowed `/req-continue` delegation.
    clearNextWorkflowCommands();
    captureTestNextWorkflowCommands([{ command: "/req-print-result", text: "" }]);
    assert.deepEqual(getNextWorkflowCommands(), []);
  } finally {
    resetNextWorkflowStateForTests();
    resetResultRetentionStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies the retained-message wipe placement mirrors the Next-Workflow array lifetime.
 * @details Seeds one retained message plus two captured Next-Workflow entries, fails one `req-change` preflight through a staged uncommitted change, and asserts both captures survive the failed pre-checks; fails one further `req-change` invocation from the parked `error` state so its REQ-224 auto-recovery boundary is crossed while both captures still survive; then cleans the repository and samples the process-scoped retention store inside the prompt-delivery fallback, asserting the dispatch-time sample is `undefined` while the array sample is empty, proving the wipe runs immediately before the `new` agentic session starts after every pre-check succeeded. Runtime is dominated by temporary project setup plus handler dispatch. Side effects are limited to temporary filesystem mutation, temporary repository mutation, and fake UI notifications.
 * @return {Promise<void>} Promise resolved after wipe-placement assertions complete.
 * @throws {AssertionError} Throws when a failed pre-check or auto-recovery drops the retained message, or the prompt dispatch observes a retained message.
 * @satisfies REQ-772, REQ-773, REQ-774, REQ-775, TST-245
 */
test("retained-result wipe runs right before a new flow dispatch and survives failed pre-checks plus auto-recovery", async () => {
  resetNextWorkflowStateForTests();
  resetResultRetentionStateForTests();
  const { projectBase } = initFixtureRepo();
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_ENABLED: "disable" });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    captureRetainedResultMessage("Context retained. Current context usage: 13%.");
    captureTestNextWorkflowCommands([
      { command: "/req-fix", text: "Fix the flaky retry path in the orchestrator loop" },
      { command: "/req-check" },
    ]);
    assert.equal(getRetainedResultMessage(), "Context retained. Current context usage: 13%.");

    // REQ-775: failed slash-command pre-checks preserve the retained message.
    fs.writeFileSync(path.join(projectBase, "uncommitted.txt"), "dirty\n", "utf8");
    assert.equal(spawnSync("git", ["add", "uncommitted.txt"], { cwd: projectBase, encoding: "utf8" }).status, 0);
    await assert.rejects(
      pi.commands.get("req-change")!.handler("Adjust docs", ctx),
      /Git status unclear/,
    );
    assert.equal(getRetainedResultMessage(), "Context retained. Current context usage: 13%.");
    assert.equal(getNextWorkflowCommands().length, 2);

    // REQ-775/REQ-224: auto-recovery preserves the retained message across the `error`
    // park recovery boundary while the second failed pre-check parks `error` again.
    await assert.rejects(
      pi.commands.get("req-change")!.handler("Adjust docs again", ctx),
      /Git status unclear/,
    );
    assert.equal(getRetainedResultMessage(), "Context retained. Current context usage: 13%.");
    assert.equal(getNextWorkflowCommands().length, 2);
    assert.ok(ctx.__state.notifications.some((entry: { message: string; level: string }) =>
      entry.level === "info" && /Auto-reset: recovered the error workflow state/.test(entry.message)));

    // REQ-774: the wipe runs immediately before the `new` agentic flow dispatch,
    // mirroring the captured Next-Workflow array lifetime.
    fs.rmSync(path.join(projectBase, "uncommitted.txt"), { force: true });
    assert.equal(spawnSync("git", ["reset", "--quiet"], { cwd: projectBase, encoding: "utf8" }).status, 0);
    const dispatchSamples: Array<string | undefined> = [];
    const originalSendUserMessage = pi.sendUserMessage.bind(pi);
    pi.sendUserMessage = (content: unknown, options?: unknown) => {
      dispatchSamples.push(getRetainedResultMessage());
      originalSendUserMessage(content, options);
    };
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    assert.deepEqual(dispatchSamples, [undefined]);
    assert.equal(getRetainedResultMessage(), undefined);
    assert.equal(getNextWorkflowCommands().length, 0);
  } finally {
    resetNextWorkflowStateForTests();
    resetResultRetentionStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies a completed orchestration carrying final-output JSON `result` `error` refreshes the captured report and Next-Workflow entries with the executed flow outcome.
 * @details Runs one no-worktree `req-change` flow that completes with `result` `ok` (summary `Alpha flow completed.` plus one `/req-fix` follow-up), then runs a second flow whose terminal output carries `result` `error` with its own summary and `/req-check` follow-up. Asserts the executed flow's error printout pairs its own report summary with its own Next-Workflow table, the process-scoped Next-Workflow array holds the executed flow entries, and `/req-continue 1` delegates the executed flow's captured entry. Runtime is dominated by temporary project setup plus fake lifecycle dispatch. Side effects are limited to temporary filesystem mutation and fake UI notifications.
 * @return {Promise<void>} Promise resolved after capture and continuation assertions complete.
 * @throws {AssertionError} Throws when a `result` `error` terminal keeps the antecedent flow report or Next-Workflow entries in any captured-state surface consumed by `/req-continue`.
 * @satisfies REQ-584, REQ-587, REQ-653, REQ-654, REQ-655, REQ-656, REQ-712, REQ-772
 */
test("result error orchestration refreshes the captured report and Next-Workflow entries", async () => {
  resetNextWorkflowStateForTests();
  resetResultRetentionStateForTests();
  const { projectBase } = initFixtureRepo();
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, { GIT_WORKTREE_ENABLED: "disable" });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    const fixSpyArgs: string[] = [];
    const checkSpyArgs: string[] = [];
    registerNextWorkflowCommandHandler("req-fix", async (args) => {
      fixSpyArgs.push(args);
    });
    registerNextWorkflowCommandHandler("req-check", async (args) => {
      checkSpyArgs.push(args);
    });

    // Flow A completes with `result` `ok` and seeds the captured state surfaces.
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: buildFinalOutputText("Alpha flow completed.", [
            { command: "/req-fix", text: "Fix the antecedent flow follow-up" },
          ]),
        }],
      }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.deepEqual(
      getNextWorkflowCommands().map((entry) => entry.command),
      ["req-fix"],
    );

    // Flow B completes with the workflow-mandated `result` `error` outcome carrying
    // its own report summary and follow-up commands; every captured-state surface
    // must switch to the executed flow instead of keeping the antecedent flow state.
    await pi.commands.get("req-change")!.handler("Adjust docs again", ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: JSON.stringify({
            result: "error",
            summary: "Beta flow failed.",
            next_commands: [
              { command: "/req-check", text: "Check the failing static analysis gate" },
            ],
          }),
        }],
      }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /<accent>status:<\/accent><error>\u001b\[5mchange ➔ error\u001b\[25m<\/error>/,
    );
    assert.deepEqual(
      getNextWorkflowCommands().map((entry) => entry.command),
      ["req-check"],
    );
    const errorPrintout = ctx.__state.notifications.filter(
      (entry: { level: string; message: string }) => entry.level === "info"
        && entry.message.includes("Beta flow failed."),
    ).at(-1);
    assert.ok(errorPrintout, "missing the executed flow error report notification");
    assert.ok(errorPrintout!.message.includes("CHECK"), "the error printout must pair the executed flow Next-Workflow table");
    assert.ok(errorPrintout!.message.includes("Check the failing static analysis"), "the error printout must carry the executed flow entry text");
    assert.ok(!errorPrintout!.message.includes("Fix the antecedent flow follow-up"), "the error printout must not pair the antecedent flow table");

    // `/req-continue` consumes the executed flow's captured entries (REQ-656).
    await pi.commands.get("req-continue")!.handler("1", ctx);
    assert.deepEqual(checkSpyArgs, ["Check the failing static analysis gate"]);
    assert.deepEqual(fixSpyArgs, []);
  } finally {
    resetNextWorkflowStateForTests();
    resetResultRetentionStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies a `result` "error" park freezes the elapsed timers a rebound runtime restored in flight.
 * @details Seeds one initiating non-worktree orchestration in flight since the mocked clock origin, then persists the terminal `result` "error" workflow transition on the process-scoped prompt-command store while the shared elapsed record stays in flight (the cross-instance park/restore persist race of a rebound runtime). The rebound runtime bound to the same execution session restores the still-in-flight elapsed record at `session_start`, and its next per-hook prompt-state restore adopts the persisted terminal `error` transition without driving the elapsed lifecycle, so the terminal workflow state ends up over a still-set in-flight start. Every later hook render must keep the elapsed timers frozen at the absorbed duration instead of advancing them past the orchestration end, must never start a live ticker, and must re-freeze the process-scoped store so a later extension instance restores frozen facts. Runtime is dominated by fake lifecycle dispatch with a mocked clock and interval capture. Side effects are limited to temporary repository setup plus process-scoped state mutation.
 * @return {Promise<void>} Promise resolved after frozen-timer assertions complete.
 * @throws {AssertionError} Throws when the terminal `result` "error" park keeps advancing the rendered elapsed timers, keeps a live ticker, or leaves the shared elapsed record in flight.
 * @satisfies REQ-803, REQ-804, REQ-808, REQ-809, REQ-587
 */
test("result error park freezes elapsed timers a rebound runtime restores in flight", async () => {
  const { projectBase: cwd } = initFixtureRepo({ fixtures: [] });
  writeProjectConfigOverrides(cwd, { GIT_WORKTREE_ENABLED: "disable" });
  const previousCwd = process.cwd();
  const originalDateNow = Date.now;
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  let nowMs = 0;
  const intervalCallbacks: Array<() => void> = [];
  Date.now = () => nowMs;
  globalThis.setInterval = ((callback: TimerHandler) => {
    intervalCallbacks.push(callback as () => void);
    return intervalCallbacks.length;
  }) as unknown as typeof setInterval;
  globalThis.clearInterval = ((handle: ReturnType<typeof setInterval>) => {
    void handle;
  }) as unknown as typeof clearInterval;

  try {
    // Seed the shared state: one initiating orchestration in flight since `nowMs === 0`.
    const initiatingPi = createFakePi();
    piUsereqExtension(initiatingPi);
    const initiatingCtx = createFakeCtx(cwd);
    await initiatingPi.emit("session_start", { reason: "startup" }, initiatingCtx);
    await initiatingPi.commands.get("req-analyze")!.handler("Inspect src", initiatingCtx);
    // The real `result` "error" park retains the active request for REQ-224 auto-recovery
    // (REQ-209/REQ-587); capture the executed plan so the seeded park keeps it.
    const executedPlan = readPersistedPromptCommandRuntimeState().activePromptRequest
      ?? readPersistedPromptCommandRuntimeState().pendingPromptRequest;

    // A rebound runtime bound to the SAME execution session while the persisted state is
    // still `running` restores the still-in-flight elapsed record and the running prompt
    // state; no terminal adoption freeze runs at `session_start` yet.
    nowMs = 61_000;
    const reboundPi = createFakePi();
    piUsereqExtension(reboundPi);
    const executionSessionFile = initiatingCtx.sessionManager.getSessionFile() ?? "";
    const reboundCtx = createFakeCtx(cwd);
    reboundCtx.sessionManager.getSessionFile = () => executionSessionFile;
    reboundCtx.sessionManager.getSessionDir = () => path.dirname(executionSessionFile);
    reboundCtx.sessionManager.getCwd = () => cwd;
    reboundCtx.cwd = cwd;
    await reboundPi.emit("session_start", { reason: "resume" }, reboundCtx);
    const tickerCountAfterRebound = intervalCallbacks.length;

    // The initiating runtime persists the `result` "error" terminal park between the
    // rebound bind and the rebound runtime's next hook, while the elapsed record that the
    // rebound runtime restored is still in flight (start `0`).
    nowMs = 122_000;
    writePersistedPromptCommandRuntimeState({
      workflowState: "error",
      workflowRequest: "analyze",
      pendingPromptRequest: undefined,
      activePromptRequest: executedPlan,
    });

    // First post-park hook: the per-hook prompt-state restore adopts the persisted
    // terminal `error` transition without driving the elapsed lifecycle; the render must
    // show the timers frozen at the orchestration end.
    nowMs = 183_000;
    await reboundPi.emit("context", {}, reboundCtx);
    assert.equal(
      reboundCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 3:03 ⌚︎3:03 ⌛︎3:03",
      }),
    );

    // Core defect assertion: later hooks must never advance the timers of the terminated
    // orchestration past the frozen park boundary.
    nowMs = 244_000;
    await reboundPi.emit("context", {}, reboundCtx);
    assert.equal(
      reboundCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 3:03 ⌚︎3:03 ⌛︎3:03",
      }),
      "the result error park must freeze the elapsed timers instead of counting past the orchestration end",
    );
    assert.equal(
      intervalCallbacks.length,
      tickerCountAfterRebound,
      "the terminal result error park must not start a live ticker",
    );

    // A later extension instance must restore frozen facts from the process-scoped store.
    nowMs = 305_000;
    const laterPi = createFakePi();
    piUsereqExtension(laterPi);
    const laterCtx = createFakeCtx(cwd);
    await laterPi.emit("session_start", { reason: "resume" }, laterCtx);
    assert.equal(
      laterCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 3:03 ⌚︎3:03 ⌛︎3:03",
      }),
    );
    nowMs = 366_000;
    await laterPi.emit("context", {}, laterCtx);
    assert.equal(
      laterCtx.__state.statuses.get("pi-usereq"),
      buildExpectedFakeStatusText({
        workflowState: "error",
        workflowRequest: "analyze",
        basePath: buildExpectedFakeBasePath(cwd),
        contextFilledCells: 0,
        et: "⏱︎ 3:03 ⌚︎3:03 ⌛︎3:03",
      }),
      "the re-frozen store must keep the elapsed timers frozen for later extension instances",
    );
    assert.equal(
      intervalCallbacks.length,
      tickerCountAfterRebound,
      "the frozen store must not start a live ticker for later extension instances",
    );
  } finally {
    Date.now = originalDateNow;
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
    clearPersistedPromptCommandRuntimeState();
    process.chdir(previousCwd);
    fs.rmSync(cwd, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies `req-audit` audits configured static checkers anchored to the live project base via the notification channel without an LLM session or worktree.
 * @details Activates the extension on a fixture repository, asserts the dedicated registration and its `/req-continue` eligibility, confirms `--prj-base` and `--base` arguments are rejected, dispatches the parameter-less handler anchored to the live bootstrap cwd project base, and verifies the audit table is delivered as one info notification carrying the `language`, `static-check`, and `installed` columns naming the live project base plus one `installed` verification row for every configured `Command` checker of the shipped default inventory (`tsc`, `bandit`, `clang-tidy`, and `flawfinder` included) while the editor text stays empty, the workflow status parks `audit ➔ done`, the outcome notification reports the audited configured-checker and missing-executable counts at info severity, and no new LLM session is created. Runtime is dominated by executable resolution probing. Side effects are limited to temporary filesystem mutation and fake UI state.
 * @return {Promise<void>} Promise resolved after the handler assertions complete.
 * @throws {AssertionError} Throws when the report notification payload, workflow status, outcome notification, editor emptiness, or session invariants diverge.
 * @satisfies REQ-842, REQ-843, REQ-844, REQ-845, REQ-846, REQ-847, REQ-848, REQ-911, REQ-912, TST-274, TST-275, TST-276
 */
test("req-audit audits configured static checkers via the notification channel without an LLM session or worktree", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    const auditCommand = pi.commands.get("req-audit");
    assert.ok(auditCommand, "missing req-audit registration");
    assert.equal(auditCommand!.description, REQ_AUDIT_COMMAND_DESCRIPTION);
    assert.equal(NEXT_WORKFLOW_COMMAND_NAMES.includes("req-audit"), false);

    await assert.rejects(
      () => Promise.resolve(auditCommand!.handler(`--prj-base ${projectBase}`, ctx)),
      /accepts no arguments/,
    );
    await assert.rejects(
      () => Promise.resolve(auditCommand!.handler(`--base=${projectBase}`, ctx)),
      /accepts no arguments/,
    );
    await auditCommand!.handler("", ctx);

    const reportNotification = ctx.__state.notifications
      .filter((entry: { message: string }) => entry.message.includes(projectBase))
      .at(-1);
    assert.ok(reportNotification, "missing req-audit report notification");
    assert.equal(reportNotification!.level, "info");
    assert.match(reportNotification!.message, /language/, "report notification renders the language column");
    assert.match(reportNotification!.message, /installed/, "report notification renders the installed column");
    assert.ok(reportNotification!.message.includes(projectBase), "report notification names the live cwd project base");
    for (const defaultCheckerRow of ["tsc --noEmit", "bandit", "clang-tidy", "flawfinder"]) {
      assert.ok(
        reportNotification!.message.includes(defaultCheckerRow),
        `audit table missing shipped default checker row '${defaultCheckerRow}'`,
      );
    }
    assert.equal(ctx.__state.editorText, "", "the audit must not write into the editor");
    assert.match(
      ctx.__state.statuses.get("pi-usereq") ?? "",
      /audit ➔ done/,
    );
    const outcome = ctx.__state.notifications.filter((entry: { message: string }) =>
      entry.message.startsWith("req-audit:"),
    ).at(-1);
    assert.ok(outcome, "missing req-audit outcome notification");
    assert.equal(outcome!.level, "info");
    assert.match(
      outcome!.message,
      /req-audit: \d+ configured checker\(s\) audited; \d+ missing executable\(s\)\./,
    );
    assert.equal(ctx.__state.newSessions.length, 0, "the audit must not create a replacement LLM session");
  } finally {
    process.chdir(previousCwd);
  }
});

/**
 * @brief Verifies `req-audit` leaves the merged audit report as the final info notification.
 * @details Activates the extension on a fixture repository, dispatches `req-audit` anchored to the live bootstrap cwd project base, and asserts the last info notification carries the audit table (`language`, `static-check`, and `installed` columns naming the live project base) merged with the outcome counts line, because the pi CLI renders back-to-back info notifications through one collapsing status line keeping only the last message visible so earlier audit emissions would never reach the transcript. Runtime is dominated by executable resolution probing. Side effects are limited to temporary filesystem mutation and fake UI state.
 * @return {Promise<void>} Promise resolved after the handler assertions complete.
 * @throws {AssertionError} Throws when the final info notification does not carry the audit table plus the outcome counts line.
 * @satisfies REQ-846, REQ-847, REQ-912
 */
test("req-audit leaves the merged audit report as the final info notification for the collapsing status line", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-audit")!.handler("", ctx);
    const finalInfoNotification = ctx.__state.notifications
      .filter((entry: { level: string }) => entry.level === "info")
      .at(-1);
    assert.ok(finalInfoNotification, "missing final info notification");
    assert.match(finalInfoNotification!.message, /language/, "final info notification renders the language column");
    assert.match(finalInfoNotification!.message, /installed/, "final info notification renders the installed column");
    assert.ok(
      finalInfoNotification!.message.includes(projectBase),
      "final info notification names the live cwd project base",
    );
    assert.match(
      finalInfoNotification!.message,
      /req-audit: \d+ configured checker\(s\) audited; \d+ missing executable\(s\)\./,
      "final info notification carries the outcome counts line",
    );
  } finally {
    process.chdir(previousCwd);
  }
});

/**
 * @brief Verifies no `/req-*` or `/debug-*` command writes the editor text.
 * @details Activates the extension with debug tool wrapper commands enabled, runs parameter-less `req-continue` on an empty Next-Workflow array, rejects `req-print-result` without retained output, audits the fixture project base through `req-audit`, and invokes `debug-tokens`, asserting each command delivers its generated output exclusively as notifications while the editor text stays empty after every invocation. Runtime is dominated by tool execution plus temporary fixture setup. Side effects are limited to temporary filesystem mutation, notification capture, and process cwd changes.
 * @return {Promise<void>} Promise resolved when the verification completes.
 * @throws {AssertionError} Throws when any exercised command writes the editor text or skips its notification-channel delivery.
 * @satisfies REQ-911, REQ-912, TST-304
 */
test("no req-* or debug-* command writes the editor text", async () => {
  resetNextWorkflowStateForTests();
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      DEBUG_TOOL_COMMANDS_ENABLED: "enable",
    });
    process.chdir(projectBase);
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    const notificationsAfterStartup = ctx.__state.notifications.length;

    await pi.commands.get("req-continue")!.handler("", ctx);
    assert.equal(ctx.__state.notifications.length, notificationsAfterStartup + 1);
    assert.equal(ctx.__state.notifications.at(-1)!.message, NEXT_WORKFLOW_EMPTY_LIST_TEXT);
    assert.equal(ctx.__state.editorText, "");

    const notificationsBeforePrintResult = ctx.__state.notifications.length;
    await assert.rejects(pi.commands.get("req-print-result")!.handler("", ctx));
    assert.equal(ctx.__state.notifications.length, notificationsBeforePrintResult + 1);
    assert.equal(ctx.__state.editorText, "");

    const notificationsBeforeAudit = ctx.__state.notifications.length;
    await pi.commands.get("req-audit")!.handler("", ctx);
    assert.equal(ctx.__state.notifications.length, notificationsBeforeAudit + 2);
    assert.match(
      ctx.__state.notifications.at(-1)!.message,
      /req-audit: \d+ configured checker\(s\) audited; \d+ missing executable\(s\)\./,
    );
    const auditReport = ctx.__state.notifications
      .filter((entry: { message: string }) => entry.message.includes(projectBase))
      .at(-1);
    assert.ok(auditReport, "the audit report notification names the audited project base");
    assert.equal(ctx.__state.editorText, "");

    const tokensToolResult = await executeRegisteredTool(pi, "req-tokens", projectBase, {}) as {
      content?: Array<{ type: string; text?: string }>;
    };
    const debugCtx = createFakeCtx(projectBase);
    await pi.commands.get("debug-tokens")!.handler("", debugCtx);
    assert.deepEqual(debugCtx.__state.notifications, [
      { message: tokensToolResult.content?.[0]?.text ?? "", level: "info" },
    ]);
    assert.equal(debugCtx.__state.editorText, "");
    assert.equal(ctx.__state.editorText, "");
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies a non-worktree-backed run stays `running` without prompt-end effects at an intermediate error `agent_end` and completes at `agent_settled`.
 * @details Starts one non-worktree `req-change` execution with command-notify enabled for completed plus failed outcomes and a recording spawn fake, emits an `agent_end` whose last assistant message carries `stopReason` `error` (the provider connection failure class the pi host auto-retries), and asserts the workflow still renders `change ➔ running` with zero recorded notify commands (REQ-461, REQ-462, REQ-883). Restarts the agent run with a retried `stop` outcome, asserts the second intermediate end still dispatches nothing, settles the orchestration, and asserts exactly one `successed` notify command plus the `change ➔ done` terminal state (REQ-881, REQ-883). Runtime is dominated by temporary project setup plus fake lifecycle dispatch. Side effects are limited to temporary filesystem mutation and in-memory fake records.
 * @return {Promise<void>} Promise resolved after the terminal assertions complete.
 * @throws {AssertionError} Throws when the intermediate error parks `error`, dispatches a prompt-end effect, or when settlement skips the single completed effect.
 * @satisfies REQ-461, REQ-462, REQ-463, REQ-464, REQ-881, REQ-883
 */
test("non-worktree run stays running without prompt-end effects at an intermediate error agent_end and completes at agent_settled", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const pi = createFakePi();
  piUsereqExtension(pi);
  const ctx = createFakeCtx(projectBase);
  const recordedCommands: string[] = [];
  setPiNotifySpawnForTests(((_command: string, args?: readonly string[] | undefined) => {
    recordedCommands.push(String(args && args.length > 0 ? args[args.length - 1] : ""));
    const fakeChild = {
      once(_eventName: string, _handler: (...handlerArgs: unknown[]) => void) {
        return fakeChild;
      },
      unref() {
        return undefined;
      },
    };
    return fakeChild as unknown as ReturnType<typeof import("node:child_process").spawn>;
  }) as typeof import("node:child_process").spawn);
  try {
    writeProjectConfigOverrides(projectBase, {
      GIT_WORKTREE_ENABLED: "disable",
      "notify-enabled": true,
      "notify-on-completed": true,
      "notify-on-failed": true,
      "notify-sound": "none",
      PI_NOTIFY_CMD: 'notify-send "%%PROMT%%" "%%RESULT%%"',
    });
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    await pi.emit("agent_start", {}, ctx);

    // Act: an in-flight provider connection error that the pi host auto-retries.
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", errorMessage: "Connection error.", content: [] }],
    }, ctx);
    assert.ok(
      (ctx.__state.statuses.get("pi-usereq") ?? "").includes(buildExpectedFakeStatusFieldFragment("running", "change")),
      "expected the intermediate error agent_end to keep the workflow running",
    );
    assert.equal(recordedCommands.length, 0);

    // Act: the retried agent run completes; this second agent_end is still non-terminal.
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Recovered.") }] }],
    }, ctx);
    assert.ok(
      (ctx.__state.statuses.get("pi-usereq") ?? "").includes(buildExpectedFakeStatusFieldFragment("running", "change")),
      "expected the retried agent_end to keep the workflow running until agent_settled",
    );
    assert.equal(recordedCommands.length, 0);

    // Act: the terminal agent event consumes the recorded completed candidate exactly once.
    await pi.emit("agent_settled", {}, ctx);
    assert.equal(recordedCommands.length, 1);
    assert.match(recordedCommands[0] ?? "", new RegExp(buildExpectedNotifyResult("stop")));
    assert.ok(
      (ctx.__state.statuses.get("pi-usereq") ?? "").includes(buildExpectedFakeStatusFieldFragment("done", "change")),
      "expected the settled orchestration to render change ➔ done",
    );
  } finally {
    setPiNotifySpawnForTests(undefined);
    process.chdir(previousCwd);
    clearPersistedPromptCommandRuntimeState();
    clearPersistedPromptCommandFinalizationSnapshot();
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies a worktree-backed run dispatches prompt-end effects once at `agent_settled` from the recorded candidate.
 * @details Starts one worktree-backed `req-change` execution with Pushover enabled for completed plus failed outcomes and the deterministic HTTPS recorder, emits an `agent_end` whose last assistant message carries `stopReason` `error`, and asserts zero Pushover requests plus the `change ➔ running` render at that intermediate end (REQ-464, REQ-883). Settles the orchestration and asserts exactly one `failed` Pushover request, the retained worktree plus branch, and the `change ➔ error` park (REQ-209, REQ-881). Runtime is dominated by temporary git worktree setup plus fake lifecycle dispatch. Side effects are limited to temporary repository mutation and in-memory transport records.
 * @return {Promise<void>} Promise resolved after the settlement assertions complete.
 * @throws {AssertionError} Throws when the intermediate end dispatches an effect or settlement dispatches anything but one failed request.
 * @satisfies REQ-209, REQ-463, REQ-464, REQ-881, REQ-882, REQ-883
 */
test("worktree-backed run dispatches prompt-end effects once at agent_settled from the recorded candidate", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  let executionBasePath = "";
  const recorder = recordPiNotifyPushoverRequests();
  try {
    writeProjectConfigOverrides(projectBase, {
      GIT_WORKTREE_ENABLED: "enable",
      "notify-pushover-enabled": true,
      "notify-pushover-on-completed": true,
      "notify-pushover-on-failed": true,
      "notify-pushover-user-key": "gzfjjvp1xxmhibqwzh9m7i1zwvf83j",
      "notify-pushover-api-token": "ah6bf5u2sj63mcvou6qamiabeoubbe",
      "notify-pushover-priority": 0,
      "notify-pushover-title": "%%PROMT%% @ %%BASE%% [%%TIME%%]",
      "notify-pushover-text": "%%RESULT%%",
    });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    await pi.commands.get("req-change")!.handler("Adjust docs", ctx);
    const promptText = String(pi.sentUserMessages[0]?.content ?? "");
    const worktreeMatch = promptText.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(worktreeMatch, promptText);
    executionBasePath = worktreeMatch?.[2] ?? "";
    const eventCtx = createFakeCtx(executionBasePath);
    eventCtx.sessionManager.getSessionFile = () => ctx.sessionManager.getSessionFile() ?? "";
    eventCtx.sessionManager.getSessionDir = () => path.dirname(ctx.sessionManager.getSessionFile() ?? "");
    eventCtx.sessionManager.getCwd = () => executionBasePath;
    eventCtx.cwd = executionBasePath;
    delete eventCtx.switchSession;

    // Act: the intermediate failed run end records the candidate without any prompt-end effect.
    await pi.emit("before_agent_start", {}, eventCtx);
    await pi.emit("agent_start", {}, eventCtx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "error", content: [] }],
    }, eventCtx);
    assert.equal(recorder.requests.length, 0);
    assert.ok(
      (ctx.__state.statuses.get("pi-usereq") ?? "").includes(buildExpectedFakeStatusFieldFragment("running", "change")),
      "expected the intermediate failed agent_end to keep the workflow running",
    );

    // Act: the terminal agent event dispatches the recorded failed outcome exactly once.
    await pi.emit("agent_settled", {}, eventCtx);
    assert.equal(recorder.requests.length, 1);
    assert.equal(
      new URLSearchParams(recorder.requests[0]?.body ?? "").get("message"),
      buildExpectedNotifyResult("error"),
    );
    assert.equal(fs.existsSync(executionBasePath), true);
    assert.ok(
      (eventCtx.__state.statuses.get("pi-usereq") ?? "").includes(buildExpectedFakeStatusFieldFragment("error", "change")),
      "expected the settled failed run to park change ➔ error",
    );
  } finally {
    recorder.restore();
    process.chdir(previousCwd);
    clearPersistedPromptCommandRuntimeState();
    clearPersistedPromptCommandFinalizationSnapshot();
    fs.rmSync(projectBase, { recursive: true, force: true });
    if (executionBasePath !== "") {
      fs.rmSync(executionBasePath, { recursive: true, force: true });
    }
  }
});

/**
 * @brief Verifies `agent_settled` with `aborted` `true` classifies a recorded completed candidate as interrupted and retains the worktree.
 * @details Starts one worktree-backed `req-change` execution with a committed worktree change, emits an `agent_end` whose final assistant text block is one `result` `ok` final-output JSON, then emits `agent_settled` carrying `aborted` `true`. The test proves the pi CLI settlement flag overrides the recorded `stop` outcome (REQ-884): the closure parks `error`, retains the worktree directory plus branch, and emits the `interrupted` retention diagnostic instead of merging (REQ-209). Runtime is dominated by the temporary worktree fixture. Side effects are limited to temporary repository mutation and temporary session-file writes.
 * @return {Promise<void>} Promise resolved after the aborted-settlement assertions complete.
 * @throws {AssertionError} Throws when the aborted settlement merges the worktree or renders a non-`error` state.
 * @satisfies REQ-209, REQ-463, REQ-884
 */
test("agent_settled aborted classifies a completed candidate as interrupted and retains the worktree", async () => {
  const run = await startStatusMarkerClosureRun("aborted-settle.ts");
  try {
    await run.emitAgentEnd([{
      role: "assistant",
      stopReason: "stop",
      content: [{ type: "text", text: buildFinalOutputText("Done before the abort flag.") }],
    }]);
    await run.pi.emit("agent_settled", { aborted: true }, run.eventCtx);

    assert.equal(fs.existsSync(run.executionBasePath), true);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${run.worktreeName}`], {
        cwd: run.projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.ok(
      (run.eventCtx.__state.statuses.get("pi-usereq") ?? "").includes(buildExpectedFakeStatusFieldFragment("error", "change")),
      "expected the aborted settlement to park change ➔ error",
    );
    assert.ok(run.eventCtx.__state.notifications.some((entry: { message: string; level: string }) =>
      entry.level === "info"
      && /Prompt closure retained worktree .* after interrupted outcome\./.test(entry.message)));
  } finally {
    run.cleanup();
  }
});

/**
 * @brief Verifies a lost `agent_settled` keeps the workflow `running` without timer-driven transitions or notifications.
 * @details Starts one worktree-backed `req-change` execution with a committed worktree change, emits an `agent_end` whose final assistant text block is one `result` `ok` final-output JSON plus one mandated Next-Workflow entry, never emits `agent_settled`, and waits a bounded interval. The test proves agent lifecycle handling leaves `running` only at the terminal agent event (REQ-881): the status bar still renders `change ➔ running`, the worktree plus branch stay untouched, no merge or retention notification happens, and the terminal report plus Next-Workflow captures stay unpublished (REQ-463, REQ-882). Runtime is dominated by the temporary worktree fixture plus the bounded wait. Side effects are limited to temporary repository mutation and process-scoped capture state.
 * @return {Promise<void>} Promise resolved after the lost-settlement assertions complete.
 * @throws {AssertionError} Throws when the lost settlement transitions the workflow, merges the worktree, notifies, or publishes captures.
 * @satisfies REQ-461, REQ-463, REQ-881, REQ-882
 */
test("lost agent_settled keeps the workflow running without timer-driven transitions", async () => {
  resetNextWorkflowStateForTests();
  const run = await startStatusMarkerClosureRun("lost-settle.ts");
  try {
    await run.emitAgentEnd([{
      role: "assistant",
      stopReason: "stop",
      content: [{
        type: "text",
        text: buildFinalOutputText("Unsettled.", [{ command: "/req-check", text: "Check the static analysis gate." }]),
      }],
    }]);
    await new Promise((resolve) => setTimeout(resolve, 50));

    assert.ok(
      (run.eventCtx.__state.statuses.get("pi-usereq") ?? "").includes(buildExpectedFakeStatusFieldFragment("running", "change")),
      "expected the lost settlement to keep the workflow running",
    );
    assert.equal(fs.existsSync(run.executionBasePath), true);
    assert.equal(
      spawnSync("git", ["show-ref", "--verify", "--quiet", `refs/heads/${run.worktreeName}`], {
        cwd: run.projectBase,
        encoding: "utf8",
      }).status,
      0,
    );
    assert.equal(
      run.eventCtx.__state.notifications.filter((entry: { message: string }) => /retained worktree|Context retained\./.test(entry.message)).length,
      0,
    );
    assert.equal(getCapturedAgentFinalOutputReport(), undefined);
    assert.deepEqual(getNextWorkflowCommands(), []);
  } finally {
    run.cleanup();
    resetNextWorkflowStateForTests();
  }
});

/**
 * @brief Verifies nested-project worktree lifecycle (new + reused) uses worktreeRootPath for registration/cleanliness and catches dirty files outside packages/app.
 * @satisfies REQ-206, REQ-208, REQ-209, REQ-270, REQ-282, REQ-825, REQ-826, REQ-827, REQ-829, REQ-959, TST-081, TST-265, TST-318
 */
test("nested packages/app project succeeds for new and reused worktrees and rejects dirty files outside nested subdir without premature base restore", async () => {
  const { projectBase: repoRoot } = initFixtureRepo({ fixtures: [] });
  const nestedBase = path.join(repoRoot, "packages", "app");
  const previousCwd = process.cwd();
  try {
    fs.mkdirSync(path.join(nestedBase, DOCS_DIR), { recursive: true });
    fs.mkdirSync(path.join(nestedBase, "src"), { recursive: true });
    fs.mkdirSync(path.join(nestedBase, "tests"), { recursive: true });
    fs.writeFileSync(path.join(nestedBase, "src", "index.ts"), "export const BASE = 0;\n", "utf8");
    fs.writeFileSync(path.join(nestedBase, DOCS_DIR, "REQUIREMENTS.md"), "# SRS\n- **REQ-001**: System MUST work.\n", "utf8");
    fs.writeFileSync(path.join(nestedBase, DOCS_DIR, "WORKFLOW.md"), "# Workflow\n", "utf8");
    fs.writeFileSync(path.join(nestedBase, DOCS_DIR, "REFERENCES.md"), "# References\n", "utf8");
    fs.writeFileSync(path.join(nestedBase, ".usereq.conf"), JSON.stringify({
      AUTO_GIT_COMMIT: "enable",
      GIT_WORKTREE_ENABLED: "enable",
    }), "utf8");
    assert.equal(spawnSync("git", ["add", "-A"], { cwd: repoRoot, encoding: "utf8" }).status, 0);
    const initCommit = spawnSync("git", ["commit", "-m", "add nested packages/app project"], { cwd: repoRoot, encoding: "utf8" });
    assert.equal(initCommit.status, 0, initCommit.stderr);

    // 1. New worktree for nested packages/app completes cleanly, merges, and removes worktree
    const pi1 = createFakePi();
    piUsereqExtension(pi1);
    const ctx1 = createFakeCtx(nestedBase);
    await pi1.emit("session_start", { reason: "startup" }, ctx1);
    await pi1.commands.get("req-change")!.handler("Update nested app", ctx1);
    const prompt1 = String(pi1.sentUserMessages[0]?.content ?? "");
    const match1 = prompt1.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(match1, prompt1);
    const wtDir1 = match1?.[1] ?? "";
    const wtPath1 = match1?.[2] ?? "";
    assert.ok(wtPath1.endsWith(path.join(wtDir1, "packages", "app")));

    await pi1.emit("before_agent_start", {}, ctx1);
    await pi1.emit("agent_start", {}, ctx1);
    fs.writeFileSync(path.join(wtPath1, "src", "nested-ok.ts"), "export const NESTED_OK = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "src/nested-ok.ts"], { cwd: wtPath1, encoding: "utf8" }).status, 0);
    assert.equal(spawnSync("git", ["commit", "-m", "nested change"], { cwd: wtPath1, encoding: "utf8" }).status, 0);
    await pi1.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Nested change merged.") }] }],
    }, ctx1);
    await pi1.emit("agent_settled", {}, ctx1);

    assert.equal(path.resolve(process.cwd()), path.resolve(nestedBase));
    assert.equal(path.resolve(ctx1.cwd), path.resolve(nestedBase));
    assert.equal(fs.existsSync(path.join(nestedBase, "src", "nested-ok.ts")), true);
    assert.equal(fs.existsSync(path.join(path.dirname(repoRoot), wtDir1)), false);

    // 2. Dirty file OUTSIDE nested packages/app subdir (at worktreeRootPath) must fail closure WITHOUT prematurely restoring base-path,
    // retaining error state + recoverable activePromptRequest, and then a reused run cleans up and merges cleanly!
    const pi2 = createFakePi();
    piUsereqExtension(pi2);
    const ctx2 = createFakeCtx(nestedBase);
    await pi2.emit("session_start", { reason: "startup" }, ctx2);
    await pi2.commands.get("req-change")!.handler("Second nested change", ctx2);
    const prompt2 = String(pi2.sentUserMessages[0]?.content ?? "");
    const match2 = prompt2.match(/created worktree-dir `([^`]+)` and prepared context-path `([^`]+)`\./);
    assert.ok(match2, prompt2);
    const wtDir2 = match2?.[1] ?? "";
    const wtPath2 = match2?.[2] ?? "";
    const wtRoot2 = path.join(path.dirname(repoRoot), wtDir2);

    await pi2.emit("before_agent_start", {}, ctx2);
    await pi2.emit("agent_start", {}, ctx2);
    // Write uncommitted dirty file at worktree root OUTSIDE packages/app
    fs.writeFileSync(path.join(wtRoot2, "root-uncommitted.txt"), "dirty at root\n", "utf8");
    await pi2.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Left dirty root file.") }] }],
    }, ctx2);
    await pi2.emit("agent_settled", {}, ctx2);

    // Must NOT restore base-path prematurely; must stay in error with recoverable activePromptRequest
    assert.equal(path.resolve(process.cwd()), path.resolve(wtPath2));
    assert.equal(path.resolve(ctx2.cwd), path.resolve(wtPath2));
    assert.equal(fs.existsSync(wtRoot2), true);
    assert.match(ctx2.__state.statuses.get("pi-usereq") ?? "", /<accent>status:<\/accent><error>/);
    assert.ok(ctx2.__state.notifications.some((e: { message: string }) => /contains uncommitted changes/.test(e.message)));
    assert.equal(readPersistedPromptCommandRuntimeState().activePromptRequest?.worktreeDir, wtDir2);

    // 3. Reused worktree for nested packages/app cleans the root file, commits, and merges cleanly
    await pi2.commands.get("req-change")!.handler("Clean root file and finish", ctx2);
    assert.match(String(pi2.sentUserMessages[1]?.content ?? ""), /reused the retained worktree-dir/);
    await pi2.emit("before_agent_start", {}, ctx2);
    await pi2.emit("agent_start", {}, ctx2);
    fs.rmSync(path.join(wtRoot2, "root-uncommitted.txt"));
    fs.writeFileSync(path.join(wtPath2, "src", "nested-reused.ts"), "export const REUSED = 2;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "packages/app/src/nested-reused.ts"], { cwd: wtRoot2, encoding: "utf8" }).status, 0);
    assert.equal(spawnSync("git", ["commit", "-m", "nested reused change"], { cwd: wtRoot2, encoding: "utf8" }).status, 0);
    await pi2.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Reused nested merged.") }] }],
    }, ctx2);
    await pi2.emit("agent_settled", {}, ctx2);

    assert.equal(path.resolve(process.cwd()), path.resolve(nestedBase));
    assert.equal(path.resolve(ctx2.cwd), path.resolve(nestedBase));
    assert.equal(fs.existsSync(path.join(nestedBase, "src", "nested-reused.ts")), true);
    assert.equal(fs.existsSync(wtRoot2), false);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies restore failure on a completed non-worktree run preserves `error` state (never overwritten with `done`) and recoverable activePromptRequest.
 * @satisfies REQ-229
 */
test("restore failure on completed non-worktree run preserves error state and recoverable activePromptRequest", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    writeProjectConfigOverrides(projectBase, {
      AUTO_GIT_COMMIT: "disable",
      GIT_WORKTREE_ENABLED: "disable",
    });
    const pi = createFakePi();
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    await pi.commands.get("req-analyze")!.handler("Inspect codebase", ctx);
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Analysis complete.") }] }],
    }, ctx);

    // Force Reflect.set(ctx, "cwd", basePath) inside restorePromptCommandExecution to throw a non-stale error
    Object.defineProperty(ctx, "cwd", {
      get: () => projectBase,
      set: () => {
        throw new Error("Simulated non-worktree restore failure");
      },
      configurable: true,
    });
    await pi.emit("agent_settled", {}, ctx);

    const statusText = ctx.__state.statuses.get("pi-usereq") ?? "";
    assert.ok(statusText.includes(buildExpectedFakeStatusFieldFragment("error", "analyze")), statusText);
    assert.doesNotMatch(statusText, /analyze ➔ done/);
    assert.ok(ctx.__state.notifications.some((e: { message: string }) => /Simulated non-worktree restore failure/.test(e.message)));
    assert.equal(readPersistedPromptCommandRuntimeState().activePromptRequest?.promptName, "analyze");
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies Wave 4 U-C4 single-copy sendMessage + UI-only summary + decoupled reusable prompt context after /req-audit, and U-C3 literalArgs / sibling retention.
 * @satisfies DES-016, REQ-335, REQ-649, REQ-656, REQ-663, REQ-783
 */
test("Wave 4 U-C3/U-C4: single LLM sendMessage copy, first prompt after /req-audit runs as new, and /req-continue passes literalArgs without @file expansion", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  const secretDir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-secret-arg-"));
  const secretFile = path.join(secretDir, "secret-prompt-file.txt");
  fs.writeFileSync(secretFile, "SECRET_CONTENT_MUST_NOT_EXPAND\n", "utf8");
  try {
    writeProjectConfigOverrides(projectBase, {
      AUTO_GIT_COMMIT: "disable",
      GIT_WORKTREE_ENABLED: "disable",
    });
    const pi = createFakePi();
    const sentMessages: Array<{ customType: string; content: string; display: boolean }> = [];
    const appendedEntries: Array<{ customType: string; data: unknown }> = [];
    (pi as unknown as Record<string, unknown>).sendMessage = (
      message: { customType: string; content: string; display: boolean },
    ) => {
      sentMessages.push(message);
    };
    (pi as unknown as Record<string, unknown>).appendEntry = (customType: string, data: unknown) => {
      appendedEntries.push({ customType, data });
    };
    piUsereqExtension(pi);
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);

    // 1. Run native /req-audit -> sets workflowState to `done`, WITHOUT creating reusable LLM prompt context
    await pi.commands.get("req-audit")!.handler("", ctx);
    assert.match(ctx.__state.statuses.get("pi-usereq") ?? "", /audit ➔ done/);

    // 2. First prompt command (/req-analyze) after /req-audit MUST run as `new` with docs injected and EXACTLY ONE sendMessage!
    const uniqueToken = "UNIQUE_REQ_PAYLOAD_TOKEN_550K_SIM";
    await pi.commands.get("req-analyze")!.handler(uniqueToken, ctx);
    assert.equal(sentMessages.length, 1, "sendMessage MUST be called exactly once (no duplicate summary message)");
    assert.equal(sentMessages[0]?.display, false);
    assert.equal(sentMessages[0]?.content.split(uniqueToken).length - 1, 1, "user request MUST appear exactly once in LLM payload");
    assert.ok(sentMessages[0]?.content.includes("<file name="), "first prompt after /req-audit MUST inject docs as new flow");
    assert.ok(
      appendedEntries.some((entry) => entry.customType === "pi-usereq-prompt-command"),
      "command invocation summary MUST be emitted via UI-only appendEntry",
    );

    // 3. Complete run with two sibling next_commands including an `@secretFile` payload
    await pi.emit("agent_start", {}, ctx);
    await pi.emit("agent_end", {
      messages: [{
        role: "assistant",
        stopReason: "stop",
        content: [{
          type: "text",
          text: buildFinalOutputText("Done", [
            { command: "/req-change", text: `@${secretFile}` },
            { command: "/req-check", text: "Second sibling" },
          ]),
        }],
      }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);

    // 4. Execute sibling 1 via /req-continue 1 -> `@secretFile` MUST stay literal, and sibling 2 MUST remain pending!
    sentMessages.length = 0;
    await pi.commands.get("req-continue")!.handler("1", ctx);
    assert.equal(sentMessages.length, 1);
    assert.ok(sentMessages[0]?.content.includes(`@${secretFile}`), "model-delegated @file must stay literal");
    assert.equal(sentMessages[0]?.content.includes("SECRET_CONTENT_MUST_NOT_EXPAND"), false, "model-delegated @file MUST NOT expand");
    const afterSibling1 = getNextWorkflowCommands();
    assert.equal(afterSibling1.length, 2);
    assert.equal(afterSibling1[0]?.status, "consumed");
    assert.equal(afterSibling1[1]?.status, "pending");
    // Re-running already-consumed ordinal 1 must fail deterministically
    await assert.rejects(pi.commands.get("req-continue")!.handler("1", ctx), /already been consumed/);
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(secretDir, { recursive: true, force: true });
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies Wave 4 U-C5 req-verification tool registration, AUTO_GIT_COMMIT=disable on /req-references, read-only guard on /req-analyze, and U-C6 tracked stash OID preserving unrelated stashes.
 * @satisfies REQ-291, REQ-301, REQ-736, REQ-960, REQ-989
 */
test("Wave 4 U-C5/U-C6: req-verification tool, AUTO_GIT_COMMIT=disable on /req-references, read-only violation block, and tracked stash OID", async () => {
  const { projectBase } = initFixtureRepo({ fixtures: [] });
  const previousCwd = process.cwd();
  try {
    // 1. req-verification tool is registered and executes status action
    const pi = createFakePi();
    piUsereqExtension(pi);
    assert.ok(
      pi.tools.some((tool: { name: string }) => tool.name === "req-verification"),
      "req-verification tool must be registered",
    );
    const verifStatus = await executeRegisteredTool(pi, "req-verification", projectBase, { action: "status" }) as {
      content?: Array<{ type: string; text?: string }>;
      details?: { execution: { code: number } };
    };
    assert.equal(verifStatus.details?.execution.code, 0);
    assert.match(verifStatus.content?.[0]?.text ?? "", /"workflow"/);

    // 2. AUTO_GIT_COMMIT=disable on /req-references writes REFERENCES.md without staging or committing
    writeProjectConfigOverrides(projectBase, {
      AUTO_GIT_COMMIT: "disable",
      GIT_WORKTREE_ENABLED: "disable",
    });
    const ctx = createFakeCtx(projectBase);
    await pi.emit("session_start", { reason: "startup" }, ctx);
    const headBeforeRef = spawnSync("git", ["rev-parse", "HEAD"], { cwd: projectBase, encoding: "utf8" }).stdout.trim();
    await pi.commands.get("req-references")!.handler("", ctx);
    const headAfterRef = spawnSync("git", ["rev-parse", "HEAD"], { cwd: projectBase, encoding: "utf8" }).stdout.trim();
    assert.equal(headAfterRef, headBeforeRef, "AUTO_GIT_COMMIT=disable must not create a commit on /req-references");
    assert.equal(
      spawnSync("git", ["diff", "--cached", "--name-only"], { cwd: projectBase, encoding: "utf8" }).stdout.trim(),
      "",
      "AUTO_GIT_COMMIT=disable must leave git index clean",
    );
    // Clean unstaged REFERENCES.md produced by step 2 before testing read-only /req-analyze
    spawnSync("git", ["checkout", "--", "."], { cwd: projectBase, encoding: "utf8" });

    // 3. Read-only /req-analyze blocks closure in `error` if unexpected repo modifications occurred
    await pi.commands.get("req-analyze")!.handler("Read-only check", ctx);
    await pi.emit("agent_start", {}, ctx);
    fs.writeFileSync(path.join(projectBase, "unexpected-write.txt"), "dirty\n", "utf8");
    await pi.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("All good") }] }],
    }, ctx);
    await pi.emit("agent_settled", {}, ctx);
    assert.match(ctx.__state.statuses.get("pi-usereq") ?? "", /analyze ➔ error/);
    assert.ok(ctx.__state.notifications.some((e: { message: string }) => /Read-only workflow \/req-analyze modified repository files/.test(e.message)));
    fs.rmSync(path.join(projectBase, "unexpected-write.txt"), { force: true });

    // 4. Tracked explicit stash OID preserves pre-existing unrelated stash untouched during worktree closure
    const trackedFile = path.join(projectBase, "tracked-stash.txt");
    fs.writeFileSync(trackedFile, "initial\n", "utf8");
    spawnSync("git", ["add", "tracked-stash.txt"], { cwd: projectBase, encoding: "utf8" });
    spawnSync("git", ["commit", "-m", "add tracked file"], { cwd: projectBase, encoding: "utf8" });
    // Create an UNRELATED pre-existing stash
    fs.writeFileSync(trackedFile, "unrelated-stash-content\n", "utf8");
    assert.equal(spawnSync("git", ["stash", "push", "-m", "UNRELATED_USER_STASH"], { cwd: projectBase, encoding: "utf8" }).status, 0);
    const unrelatedStashOid = spawnSync("git", ["rev-parse", "refs/stash"], { cwd: projectBase, encoding: "utf8" }).stdout.trim();

    writeProjectConfigOverrides(projectBase, {
      AUTO_GIT_COMMIT: "enable",
      GIT_WORKTREE_ENABLED: "enable",
    });
    const pi2 = createFakePi();
    piUsereqExtension(pi2);
    const ctx2 = createFakeCtx(projectBase);
    await pi2.emit("session_start", { reason: "startup" }, ctx2);
    await pi2.commands.get("req-change")!.handler("Worktree change", ctx2);
    await pi2.emit("before_agent_start", {}, ctx2);
    await pi2.emit("agent_start", {}, ctx2);
    // Dirty base-path tracked file so closure uses tracked stash OID
    fs.writeFileSync(trackedFile, "live-base-edit\n", "utf8");
    await pi2.emit("agent_end", {
      messages: [{ role: "assistant", stopReason: "stop", content: [{ type: "text", text: buildFinalOutputText("Merged cleanly") }] }],
    }, ctx2);
    await pi2.emit("agent_settled", {}, ctx2);

    // Pre-existing UNRELATED_USER_STASH MUST still be intact at the top of stash list!
    const stashListAfter = spawnSync("git", ["stash", "list", "--format=%H %s"], { cwd: projectBase, encoding: "utf8" }).stdout;
    assert.ok(stashListAfter.includes(unrelatedStashOid), `unrelated stash ${unrelatedStashOid} must remain untouched: ${stashListAfter}`);
    assert.equal(fs.readFileSync(trackedFile, "utf8"), "live-base-edit\n");
  } finally {
    resetNextWorkflowStateForTests();
    process.chdir(previousCwd);
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

/**
 * @brief Verifies executeHostCommitForClosure requires commit_message, respects AUTO_GIT_COMMIT=disable, and isolates nested subproject dirty paths.
 * @satisfies REQ-213, REQ-357, REQ-959, TST-318
 */
test("executeHostCommitForClosure honors commit_message requirement, AUTO_GIT_COMMIT=disable, and nested subproject isolation", () => {
  const { projectBase: repoRoot } = initFixtureRepo({ fixtures: [] });
  try {
    const nestedBase = path.join(repoRoot, "packages", "app");
    fs.mkdirSync(path.join(nestedBase, "src"), { recursive: true });
    fs.writeFileSync(path.join(nestedBase, "src", "app.ts"), "export const V = 1;\n", "utf8");
    assert.equal(spawnSync("git", ["add", "-A"], { cwd: repoRoot, encoding: "utf8" }).status, 0);
    assert.equal(spawnSync("git", ["commit", "-m", "init nested app"], { cwd: repoRoot, encoding: "utf8" }).status, 0);

    const makePlan = (overrides: Partial<PromptCommandExecutionPlan> = {}): PromptCommandExecutionPlan => ({
      promptName: "change",
      promptArgs: "Update app",
      gitPath: repoRoot,
      branchName: "main",
      basePath: repoRoot,
      contextPath: repoRoot,
      parentPath: path.dirname(repoRoot),
      baseDir: path.basename(repoRoot),
      originalSessionFile: path.join(repoRoot, ".session-orig.jsonl"),
      executionSessionFile: path.join(repoRoot, ".session-exec.jsonl"),
      hostCommitEnabled: true,
      ...overrides,
    });

    const config = getDefaultConfig(repoRoot);
    config.AUTO_GIT_COMMIT = "enable";

    // 1. Missing/empty commit_message skips commit without fabricating a synthetic fallback message
    fs.writeFileSync(path.join(repoRoot, "dirty-no-msg.txt"), "dirty\n", "utf8");
    const headBeforeNoMsg = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim();
    const noMsgResult = executeHostCommitForClosure(makePlan(), undefined, config);
    assert.deepEqual(noMsgResult, { ok: true, committed: false });
    const blankMsgResult = executeHostCommitForClosure(
      makePlan(),
      { result: "ok", summary: "ok", outcome: "ok", evidence: "ok", assumptions: "none", next_workflow: "none", next_commands: [], commit_message: "   " },
      config,
    );
    assert.deepEqual(blankMsgResult, { ok: true, committed: false });
    assert.equal(spawnSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim(), headBeforeNoMsg);

    // 2. AUTO_GIT_COMMIT=disable skips commit even when commit_message is provided
    const disabledConfig = { ...config, AUTO_GIT_COMMIT: "disable" as const };
    const disabledResult = executeHostCommitForClosure(
      makePlan(),
      { result: "ok", summary: "ok", outcome: "ok", evidence: "ok", assumptions: "none", next_workflow: "none", next_commands: [], commit_message: "change(core): test" },
      disabledConfig,
    );
    assert.deepEqual(disabledResult, { ok: true, committed: false });
    assert.equal(spawnSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim(), headBeforeNoMsg);

    // 3. Explicit commit_message commits dirty files and appends [useReq] suffix
    const commitResult = executeHostCommitForClosure(
      makePlan(),
      { result: "ok", summary: "ok", outcome: "ok", evidence: "ok", assumptions: "none", next_workflow: "none", next_commands: [], commit_message: "change(core): add file" },
      config,
    );
    assert.deepEqual(commitResult, { ok: true, committed: true });
    assert.equal(
      spawnSync("git", ["log", "-1", "--pretty=%s"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim(),
      "change(core): add file [useReq]",
    );

    // 4. Nested subproject with worktreeRootPath + out-of-project dirty path skips partial commit (defers to REQ-959 closure check)
    fs.writeFileSync(path.join(repoRoot, "outside-dirty.txt"), "outside\n", "utf8");
    fs.writeFileSync(path.join(nestedBase, "src", "inside-dirty.ts"), "export const IN = 1;\n", "utf8");
    const headBeforeNestedWt = spawnSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim();
    const nestedWtResult = executeHostCommitForClosure(
      makePlan({
        basePath: nestedBase,
        contextPath: nestedBase,
        worktreeRootPath: repoRoot,
        worktreePath: nestedBase,
      }),
      { result: "ok", summary: "ok", outcome: "ok", evidence: "ok", assumptions: "none", next_workflow: "none", next_commands: [], commit_message: "change(app): nested wt" },
      config,
    );
    assert.deepEqual(nestedWtResult, { ok: true, committed: false });
    assert.equal(spawnSync("git", ["rev-parse", "HEAD"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim(), headBeforeNestedWt);

    // 5. Nested subproject without worktree stages/commits ONLY in-project dirty files and leaves out-of-project dirty files untouched
    const nestedDirectResult = executeHostCommitForClosure(
      makePlan({
        basePath: nestedBase,
        contextPath: nestedBase,
        worktreeRootPath: undefined,
        worktreePath: undefined,
      }),
      { result: "ok", summary: "ok", outcome: "ok", evidence: "ok", assumptions: "none", next_workflow: "none", next_commands: [], commit_message: "change(app): nested direct [useReq]" },
      config,
    );
    assert.deepEqual(nestedDirectResult, { ok: true, committed: true });
    assert.equal(
      spawnSync("git", ["log", "-1", "--pretty=%s"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim(),
      "change(app): nested direct [useReq]",
    );
    const committedFiles = spawnSync("git", ["show", "--name-only", "--pretty="], { cwd: repoRoot, encoding: "utf8" }).stdout.trim();
    assert.equal(committedFiles, "packages/app/src/inside-dirty.ts");
    const remainingStatus = spawnSync("git", ["status", "--porcelain"], { cwd: repoRoot, encoding: "utf8" }).stdout.trim();
    assert.equal(remainingStatus, "?? outside-dirty.txt");
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});
