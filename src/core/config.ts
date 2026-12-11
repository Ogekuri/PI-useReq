/**
 * @file
 * @brief Loads, normalizes, merges, and persists split local and global pi-usereq configuration.
 * @details Defines the effective configuration schema, split project-local (`<base-path>/.usereq.config`) and global (`~/.config/pi-usereq/config.json`) persistence contracts with default-transparent pruning across every parameter, JSON serialization helpers, and prompt placeholder expansion paths. Runtime is dominated by filesystem reads and writes plus linear normalization over configured entries. Side effects include config-file persistence and default-pruned cleanup under `<base-path>/.usereq.config` and `~/.config/pi-usereq/config.json`.
 */

import fs from "node:fs";
import path from "node:path";
import { ReqError } from "./errors.js";
import { getStaticCheckDefaultConfig } from "./static-check-default-config.js";
import {
  buildRuntimePathContext,
  buildRuntimePathFacts,
  formatRuntimePathForDisplay,
  getGlobalConfigPath as resolveGlobalConfigPath,
  getProjectConfigPath as resolveProjectConfigPath,
  normalizeRelativeDirContract,
} from "./path-context.js";
import {
  DEFAULT_PI_NOTIFY_CMD,
  DEFAULT_PI_NOTIFY_PUSHOVER_TEXT,
  DEFAULT_PI_NOTIFY_PUSHOVER_TITLE,
  DEFAULT_PI_NOTIFY_SOUND_HIGH_CMD,
  DEFAULT_PI_NOTIFY_SOUND_LOW_CMD,
  DEFAULT_PI_NOTIFY_SOUND_MID_CMD,
  DEFAULT_PI_NOTIFY_SOUND_TOGGLE_SHORTCUT,
  hasPiNotifyPushoverCredentials,
  normalizePiNotifyCommand,
  normalizePiNotifyPushoverCredential,
  normalizePiNotifyPushoverPriority,
  normalizePiNotifyShortcut,
  normalizePiNotifySoundLevel,
  normalizePiNotifyTemplateValue,
} from "./pi-notify.js";
import {
  DEFAULT_DEBUG_ENABLED,
  DEFAULT_DEBUG_LOG_ON_STATUS,
  DEFAULT_DEBUG_PROMPTS_ENABLED,
  DEFAULT_DEBUG_PROMPTS_LOG_PATH,
  DEFAULT_DEBUG_STATUS_CHANGES,
  DEFAULT_DEBUG_TOOL_COMMANDS_ENABLED,
  DEFAULT_DEBUG_WORKFLOW_EVENTS,
  normalizeDebugEnabled,
  normalizeDebugEnabledPrompts,
  normalizeDebugEnabledTools,
  normalizeDebugLogOnStatus,
  normalizeDebugPromptsEnabled,
  normalizeDebugPromptsLogPath,
  normalizeDebugStatusChanges,
  normalizeDebugToolCommandsEnabled,
  normalizeDebugWorkflowEvents,
  type DebugLogOnStatus,
  type DebugPromptsEnabled,
  type DebugToolCommandsEnabled,
} from "./debug-runtime.js";
import { PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES, normalizeEnabledPiUsereqTools } from "./pi-usereq-tools.js";
import { supportsStaticCheckConfigScan, supportsStaticCheckCrateScan, supportsStaticCheckDirScan } from "./static-check.js";
import { makeRelativeIfContainsProject } from "./utils.js";

/**
 * @brief Describes one static-check module configuration entry.
 * @details Each record identifies the checker module, optional command or parameter list, the optional `scan-by-dir` flag selecting recursive directory-scan execution over per-file execution, the optional `scan-by-crate` flag selecting single crate-level execution over per-file execution, the optional `scan-by-config` flag selecting project config-file scan execution over every other dispatch mode used during per-language static analysis dispatch, and the optional `config-scan-args` plus `config-fallback-args` string arrays overriding the command contract default config-file scan and batched fallback arguments. The interface is type-only and has no runtime cost.
 * @satisfies REQ-694, REQ-849, REQ-869, REQ-931
 */
export interface StaticCheckEntry {
  module: string;
  cmd?: string;
  params?: string[];
  "scan-by-dir"?: boolean;
  "scan-by-crate"?: boolean;
  "scan-by-config"?: boolean;
  /** Config-file scan arguments appended after params during scan-by-config execution; overrides the command contract defaults. */
  "config-scan-args"?: string[];
  /** Fallback arguments appended after params during batched fallback execution when the command config file is missing; overrides the command contract defaults. */
  "config-fallback-args"?: string[];
}

/**
 * @brief Represents the persisted per-language static-check enable flag.
 * @details Narrows persisted per-language enablement to the documented `enable|disable` domain reused by configuration loading, menu toggles, and static-check dispatch. The alias is compile-time only and introduces no runtime cost.
 */
export type StaticCheckEnabled = "enable" | "disable";

/**
 * @brief Describes one persisted per-language static-check configuration object.
 * @details Couples the per-language enable flag with the ordered checker-entry list so menu toggles, config serialization, and execution dispatch can distinguish configured-but-disabled languages from enabled active checker lists. The interface is compile-time only and introduces no runtime cost.
 */
export interface StaticCheckLanguageConfig {
  enabled: StaticCheckEnabled;
  checkers: StaticCheckEntry[];
}

/**
 * @brief Defines the project-local persisted configuration subset.
 * @details Captures the project-scoped directory (`docs-dir`, `tests-dir`, `src-dir`) and `static-check` configuration persisted in `<base-path>/.usereq.config`. The interface is compile-time only and introduces no runtime side effects.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-955
 */
export interface UseReqLocalConfig {
  "docs-dir": string;
  "tests-dir": string;
  "src-dir": string[];
  "static-check": Record<string, StaticCheckLanguageConfig>;
}

/**
 * @brief Defines the cross-project global persisted configuration subset.
 * @details Captures every non-project-local configuration key persisted in `~/.config/pi-usereq/config.json`, excluding `docs-dir`, `tests-dir`, `src-dir`, and `static-check`. The interface is compile-time only and introduces no runtime side effects.
 * @satisfies CTN-018, REQ-955
 */
export interface UseReqGlobalConfig {
  "context-files-requirements": boolean;
  "context-files-references": boolean;
  "context-files-workflow": boolean;
  "enabled-tools": string[];
  AUTO_GIT_COMMIT: "enable" | "disable";
  GIT_WORKTREE_ENABLED: "enable" | "disable";
  GIT_WORKTREE_PREFIX: string;
  DEBUG_ENABLED: "enable" | "disable";
  DEBUG_PROMPTS_ENABLED: DebugPromptsEnabled;
  DEBUG_PROMPTS_LOG_PATH: string;
  DEBUG_STATUS_CHANGES: "enable" | "disable";
  DEBUG_WORKFLOW_EVENTS: "enable" | "disable";
  DEBUG_TOOL_COMMANDS_ENABLED: DebugToolCommandsEnabled;
  DEBUG_LOG_ON_STATUS: DebugLogOnStatus;
  DEBUG_ENABLED_TOOLS: string[];
  DEBUG_ENABLED_PROMPTS: string[];
  "notify-enabled": boolean;
  "notify-on-completed": boolean;
  "notify-on-interrupted": boolean;
  "notify-on-failed": boolean;
  "notify-sound": "none" | "low" | "mid" | "high";
  "notify-sound-on-completed": boolean;
  "notify-sound-on-interrupted": boolean;
  "notify-sound-on-failed": boolean;
  "notify-sound-toggle-shortcut": string;
  "notify-pushover-enabled": boolean;
  "notify-pushover-on-completed": boolean;
  "notify-pushover-on-interrupted": boolean;
  "notify-pushover-on-failed": boolean;
  "notify-pushover-user-key": string;
  "notify-pushover-api-token": string;
  "notify-pushover-priority": 0 | 1;
  "notify-pushover-title": string;
  "notify-pushover-text": string;
  PI_NOTIFY_CMD: string;
  PI_NOTIFY_SOUND_LOW_CMD: string;
  PI_NOTIFY_SOUND_MID_CMD: string;
  PI_NOTIFY_SOUND_HIGH_CMD: string;
}

/**
 * @brief Defines the effective merged pi-usereq configuration schema.
 * @details Combines the project-local `<base-path>/.usereq.config` subset (`docs-dir`, `tests-dir`, `src-dir`, `static-check`) and the cross-project global `~/.config/pi-usereq/config.json` subset while excluding runtime-derived path metadata. The interface is compile-time only and introduces no runtime side effects.
 * @satisfies CTN-001, CTN-018, REQ-955
 */
export interface UseReqConfig extends UseReqLocalConfig, UseReqGlobalConfig {}

/**
 * @brief Defines the default documentation directory relative to the project root.
 * @details Used when no persisted `docs-dir` value exists or normalization yields an empty string. Lookup complexity is O(1).
 * @satisfies CTN-001
 */
export const DEFAULT_DOCS_DIR = "usereq/docs";
/**
 * @brief Defines the default tests directory relative to the project root.
 * @details Used when no persisted `tests-dir` value exists or normalization yields an empty string. Lookup complexity is O(1).
 */
export const DEFAULT_TESTS_DIR = "tests";
/**
 * @brief Defines the default set of source directories relative to the project root.
 * @details The array seeds newly created configs and repairs invalid persisted source selections. Access complexity is O(1).
 */
export const DEFAULT_SRC_DIRS = ["src"];
/**
 * @brief Defines the default value for every persisted context-file injection flag.
 * @details Each `%%CONTEXT_FILES%%` injection toggle defaults to enabled so the bundled canonical documents enter the prompt context on new projects unless the user explicitly disables one. Lookup complexity is O(1).
 * @satisfies REQ-328
 */
export const DEFAULT_CONTEXT_FILES_FLAG = true;

/**
 * @brief Normalizes one persisted context-file injection flag.
 * @details Returns the documented default (`true`) for missing or non-boolean values and preserves only explicit boolean input, so any malformed persisted entry keeps context-file injection enabled. Runtime is O(1). No external state is mutated.
 * @param[in] value {unknown} Candidate persisted context-file flag.
 * @return {boolean} Normalized context-file injection flag.
 * @satisfies REQ-328
 */
export function normalizeContextFilesFlag(value: unknown): boolean {
  return typeof value === "boolean" ? value : DEFAULT_CONTEXT_FILES_FLAG;
}
/**
 * @brief Holds the static-check default configuration loaded from the bundled external resource at module bootstrap.
 * @details Binds once to the shared `static-check-default-config.json` payload loaded during module bootstrap from `<installation-path>/resources`; the module stores the documented default static-check language inventory and every default per-language checker entry in that distributed external JSON file and derives all default-config management logic from it. Runtime is O(1). No external state is mutated.
 * @satisfies REQ-927, REQ-928
 */
const STATIC_CHECK_DEFAULT_CONFIG = getStaticCheckDefaultConfig();

/**
 * @brief Defines the canonical supported static-check language order loaded at bootstrap from the bundled external resource.
 * @details The array lists every supported user-configurable language exactly once in the order persisted by the distributed `static-check-default-config.json` payload so default config builders and config serializers can emit deterministic per-language records. Access complexity is O(1).
 * @satisfies REQ-927, REQ-928
 */
export const DEFAULT_STATIC_CHECK_LANGUAGES: readonly string[] = STATIC_CHECK_DEFAULT_CONFIG.languages;

/**
 * @brief Holds the default static-check entries per language loaded at bootstrap from the bundled external resource.
 * @details Binds the documented default Command checker lists distributed in `static-check-default-config.json` for every canonical supported language while languages omitted from the map default to empty checker lists. Directory-scan-capable shipped checkers (`cppcheck`, `ruff`, `eslint`) carry `scan-by-dir: true`; crate-level shipped checkers (`cargo clippy`, `cargo geiger`, `dotnet build`) carry `scan-by-crate: true`; the config-file-scan-capable shipped `tsc` compiler checker carries `scan-by-config: true`; every other shipped entry defaults to `false`. Access complexity is O(1).
 * @satisfies REQ-250, REQ-251, REQ-340, REQ-699, REQ-853, REQ-855, REQ-857, REQ-858, REQ-859, REQ-900, REQ-901, REQ-904, REQ-905, REQ-906, REQ-907, REQ-908, REQ-909, REQ-913, REQ-914, REQ-915, REQ-916, REQ-917, REQ-918, REQ-919, REQ-920, REQ-921, REQ-922, REQ-923, REQ-924, REQ-925, REQ-926, REQ-927, REQ-928
 */
const DEFAULT_STATIC_CHECK_CHECKERS: Record<string, StaticCheckEntry[]> = STATIC_CHECK_DEFAULT_CONFIG.checkers;

/**
 * @brief Clones one static-check entry into its persisted shape.
 * @details Copies only the stable module, cmd, params, `scan-by-dir`, `scan-by-crate`, `scan-by-config`, `config-scan-args`, and `config-fallback-args` fields, trimming blank parameter and scan-argument tokens, so runtime-only or unknown metadata never leaks into persisted configuration payloads. Runtime is O(p) in parameter count. No external state is mutated.
 * @param[in] entry {StaticCheckEntry} Source static-check entry.
 * @return {StaticCheckEntry} Persistable static-check entry clone.
 * @satisfies REQ-933
 */
function cloneStaticCheckEntry(entry: StaticCheckEntry): StaticCheckEntry {
  const params = Array.isArray(entry.params)
    ? entry.params.map((value) => String(value)).filter((value) => value.trim().length > 0)
    : [];
  const configScanArgs = Array.isArray(entry["config-scan-args"])
    ? entry["config-scan-args"].map((value) => String(value)).filter((value) => value.trim().length > 0)
    : [];
  const configFallbackArgs = Array.isArray(entry["config-fallback-args"])
    ? entry["config-fallback-args"].map((value) => String(value)).filter((value) => value.trim().length > 0)
    : [];
  return {
    module: String(entry.module ?? ""),
    ...(typeof entry.cmd === "string" && entry.cmd.trim() ? { cmd: entry.cmd.trim() } : {}),
    ...(params.length > 0 ? { params } : {}),
    ...(typeof entry["scan-by-dir"] === "boolean" ? { "scan-by-dir": entry["scan-by-dir"] } : {}),
    ...(typeof entry["scan-by-crate"] === "boolean" ? { "scan-by-crate": entry["scan-by-crate"] } : {}),
    ...(typeof entry["scan-by-config"] === "boolean" ? { "scan-by-config": entry["scan-by-config"] } : {}),
    ...(configScanArgs.length > 0 ? { "config-scan-args": configScanArgs } : {}),
    ...(configFallbackArgs.length > 0 ? { "config-fallback-args": configFallbackArgs } : {}),
  };
}

/**
 * @brief Builds one per-language static-check configuration object.
 * @details Clones the supplied checker entries, derives `enabled` from the explicit argument or checker-list emptiness, and preserves checker order for menu and dispatch determinism. Runtime is O(c + p). No external state is mutated.
 * @param[in] checkers {StaticCheckEntry[]} Ordered checker entries.
 * @param[in] enabled {StaticCheckEnabled | undefined} Optional explicit enable flag.
 * @return {StaticCheckLanguageConfig} Normalized per-language config object.
 */
export function createStaticCheckLanguageConfig(
  checkers: StaticCheckEntry[],
  enabled?: StaticCheckEnabled,
): StaticCheckLanguageConfig {
  const normalizedCheckers = checkers.map(cloneStaticCheckEntry);
  return {
    enabled: enabled ?? (normalizedCheckers.length > 0 ? "enable" : "disable"),
    checkers: normalizedCheckers,
  };
}

/**
 * @brief Returns the documented default static-check configuration derived from the bundled external resource.
 * @details Emits one per-language object for every language of the bootstrap-loaded `static-check-default-config.json` payload, coupling the distributed Command checker entries with the derived enable flag (`enable` when the checker list is non-empty, otherwise `disable`) so defaults, persisted normalization, and reset actions share the single external-file source. Runtime is O(l + c). No external state is mutated.
 * @return {Record<string, StaticCheckLanguageConfig>} Fresh default per-language static-check config.
 * @satisfies REQ-249, REQ-250, REQ-251, REQ-316, REQ-853, REQ-927, REQ-928
 */
export function getDefaultStaticCheckConfig(): Record<string, StaticCheckLanguageConfig> {
  return Object.fromEntries(DEFAULT_STATIC_CHECK_LANGUAGES.map((language) => [
    language,
    createStaticCheckLanguageConfig(DEFAULT_STATIC_CHECK_CHECKERS[language] ?? []),
  ]));
}

/**
 * @brief Normalizes one persisted per-language static-check enable flag.
 * @details Accepts only the documented `enable|disable` values and falls back to the supplied default when the candidate is absent or invalid. Runtime is O(1). No external state is mutated.
 * @param[in] value {unknown} Candidate persisted enable flag.
 * @param[in] defaultValue {StaticCheckEnabled} Fallback enable flag.
 * @return {StaticCheckEnabled} Canonical per-language enable flag.
 * @satisfies REQ-249
 */
export function normalizeStaticCheckEnabled(
  value: unknown,
  defaultValue: StaticCheckEnabled,
): StaticCheckEnabled {
  return value === "enable" || value === "disable" ? value : defaultValue;
}

/**
 * @brief Resolves the active checker list for one language.
 * @details Returns the persisted checker list only when the language is enabled; disabled or missing languages yield an empty list without mutating the source config. Runtime is O(c). No external state is mutated.
 * @param[in] staticCheckConfig {Record<string, StaticCheckLanguageConfig>} Effective static-check config.
 * @param[in] language {string} Canonical language name.
 * @return {StaticCheckEntry[]} Active checker list for the language.
 * @satisfies REQ-019
 */
export function getActiveStaticCheckEntries(
  staticCheckConfig: Record<string, StaticCheckLanguageConfig>,
  language: string,
): StaticCheckEntry[] {
  const languageConfig = staticCheckConfig[language];
  if (!languageConfig || languageConfig.enabled !== "enable") {
    return [];
  }
  return languageConfig.checkers.map(cloneStaticCheckEntry);
}

/**
 * @brief Defines the default automatic git-commit prompt mode.
 * @details New global configs enable bundled commit-instruction injection unless the persisted cross-project config explicitly disables it. Access complexity is O(1).
 * @satisfies CTN-018, REQ-212
 */
export const DEFAULT_AUTO_GIT_COMMIT = "enable" as const;
/**
 * @brief Normalizes one persisted automatic git-commit mode value.
 * @details Accepts only the documented `enable|disable` values and falls back to `DEFAULT_AUTO_GIT_COMMIT` for all other payloads. Runtime is O(1). No side effects occur.
 * @param[in] value {unknown} Candidate persisted automatic git-commit payload.
 * @return {"enable" | "disable"} Canonical automatic git-commit mode.
 * @satisfies REQ-212
 */
export function normalizeAutoGitCommit(value: unknown): "enable" | "disable" {
  return value === "disable" ? "disable" : DEFAULT_AUTO_GIT_COMMIT;
}
/**
 * @brief Defines the default worktree orchestration mode.
 * @details New global configs enable prompt-command worktree orchestration unless the persisted cross-project config explicitly disables it. Access complexity is O(1).
 * @satisfies CTN-018, REQ-204
 */
export const DEFAULT_GIT_WORKTREE_ENABLED = "enable" as const;
/**
 * @brief Normalizes one persisted worktree-enable flag value.
 * @details Accepts only the documented `enable|disable` values and falls back to `DEFAULT_GIT_WORKTREE_ENABLED` for all other payloads. Runtime is O(1). No side effects occur.
 * @param[in] value {unknown} Candidate persisted worktree-enable payload.
 * @return {"enable" | "disable"} Canonical persisted worktree-enable mode.
 * @satisfies REQ-204
 */
export function normalizeGitWorktreeEnabled(value: unknown): "enable" | "disable" {
  return value === "disable" ? "disable" : DEFAULT_GIT_WORKTREE_ENABLED;
}
/**
 * @brief Resolves the effective worktree mode after automatic-commit policy is applied.
 * @details Forces `disable` whenever `AUTO_GIT_COMMIT` is disabled; otherwise preserves the normalized persisted worktree flag. Runtime is O(1). No side effects occur.
 * @param[in] autoGitCommit {"enable" | "disable"} Effective automatic git-commit mode.
 * @param[in] gitWorktreeEnabled {"enable" | "disable"} Normalized persisted worktree-enable mode.
 * @return {"enable" | "disable"} Effective worktree mode used by menus, persistence, and prompt execution.
 * @satisfies REQ-204, REQ-215
 */
export function resolveEffectiveGitWorktreeEnabled(
  autoGitCommit: "enable" | "disable",
  gitWorktreeEnabled: "enable" | "disable",
): "enable" | "disable" {
  return autoGitCommit === "disable" ? "disable" : gitWorktreeEnabled;
}
/**
 * @brief Defines the default static prefix used by generated prompt-command worktree names.
 * @details The prefix is concatenated verbatim ahead of the repository basename inside slash-command-owned worktree-name generation and is persisted in global configuration. Access complexity is O(1).
 * @satisfies CTN-018, REQ-205
 */
export const DEFAULT_GIT_WORKTREE_PREFIX = "PI-useReq-";
/**
 * @brief Normalizes one persisted worktree-name prefix value.
 * @details Accepts only non-empty strings, trims surrounding whitespace, and falls back to `DEFAULT_GIT_WORKTREE_PREFIX` when the candidate is absent or blank. Runtime is O(n) in prefix length. No side effects occur.
 * @param[in] value {unknown} Candidate persisted prefix payload.
 * @return {string} Canonical worktree-name prefix.
 * @satisfies REQ-205
 */
export function normalizeGitWorktreePrefix(value: unknown): string {
  if (typeof value !== "string") {
    return DEFAULT_GIT_WORKTREE_PREFIX;
  }
  const trimmedValue = value.trim();
  return trimmedValue === "" ? DEFAULT_GIT_WORKTREE_PREFIX : trimmedValue;
}
/**
 * @brief Computes the per-project local config file path.
 * @details Joins the resolved project base with `.usereq.config` through the shared runtime path helper so CLI and extension code use one canonical project-local persistence location. Time complexity is O(p) in path length. No I/O side effects occur.
 * @param[in] projectBase {string} Absolute or relative project base path.
 * @return {string} Absolute project-local config file path (`<base-path>/.usereq.config`).
 * @satisfies CTN-001, REQ-030
 */
export function getProjectConfigPath(projectBase: string): string {
  return resolveProjectConfigPath(projectBase);
}

/**
 * @brief Computes the cross-project global config file path.
 * @details Resolves `~/.config/pi-usereq/config.json` through the shared runtime path helper so CLI and extension code use one canonical global persistence location. Time complexity is O(1). No I/O side effects occur.
 * @return {string} Absolute global config file path.
 * @satisfies CTN-018, REQ-317
 */
export function getGlobalConfigPath(): string {
  return resolveGlobalConfigPath();
}

/**
 * @brief Normalizes one persisted relative-directory string.
 * @details Returns the trailing-slash-free relative form for non-empty string input and the empty string otherwise so callers can substitute the documented default. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] value {unknown} Candidate persisted directory value.
 * @return {string} Normalized relative directory, or the empty string.
 * @satisfies REQ-104, CTN-014
 */
function normalizePersistedDir(value: unknown): string {
  return typeof value === "string" ? normalizeRelativeDirContract(value) : "";
}

/**
 * @brief Normalizes one persisted string-array directory list.
 * @details Keeps only string entries, normalizes every entry into trailing-slash-free relative form, and drops empty results while preserving persisted order. Runtime is O(s * p) in entry count and path length. No external state is mutated.
 * @param[in] value {unknown} Candidate persisted directory array.
 * @return {string[]} Normalized relative directory list; empty for non-array payloads.
 * @satisfies REQ-104, CTN-014
 */
function normalizePersistedDirArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is string => typeof item === "string")
    .map((item) => normalizeRelativeDirContract(item))
    .filter((item) => item !== "");
}

/**
 * @brief Normalizes one raw persisted project-local configuration payload.
 * @details Normalizes `docs-dir`, `tests-dir`, `src-dir`, and `static-check` from the supplied `<base-path>/.usereq.config` payload, defaulting absent or invalid fields to documented defaults and ignoring any non-local keys without migration. Runtime is O(l + c + p). No external state is mutated.
 * @param[in] data {Record<string, unknown>} Raw persisted local configuration payload.
 * @return {UseReqLocalConfig} Normalized local configuration.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-316, REQ-955
 */
function normalizeLocalConfigPayload(data: Record<string, unknown>): UseReqLocalConfig {
  const srcDir = normalizePersistedDirArray(data["src-dir"]);
  return {
    "docs-dir": normalizePersistedDir(data["docs-dir"]) || DEFAULT_DOCS_DIR,
    "tests-dir": normalizePersistedDir(data["tests-dir"]) || DEFAULT_TESTS_DIR,
    "src-dir": srcDir.length > 0 ? srcDir : [...DEFAULT_SRC_DIRS],
    "static-check": normalizeStaticCheckConfig(data["static-check"]),
  };
}

/**
 * @brief Normalizes one raw persisted global configuration payload.
 * @details Normalizes context-file, tool, git, debug, and notification fields from `~/.config/pi-usereq/config.json`, resolves effective worktree disablement when automatic git commit is off, disables Pushover until both credentials are populated, and ignores any project-local keys (`docs-dir`, `tests-dir`, `src-dir`, `static-check`) without migration. Runtime is O(n) in payload size. No external state is mutated.
 * @param[in] data {Record<string, unknown>} Raw persisted global configuration payload.
 * @return {UseReqGlobalConfig} Normalized global configuration.
 * @satisfies CTN-013, CTN-018, CTN-019, REQ-066, REQ-137, REQ-146, REQ-163, REQ-174, REQ-178, REQ-184, REQ-185, REQ-196, REQ-204, REQ-205, REQ-212, REQ-215, REQ-234, REQ-235, REQ-236, REQ-237, REQ-238, REQ-239, REQ-254, REQ-277, REQ-315, REQ-328, REQ-413, REQ-414, REQ-426, REQ-955
 */
function normalizeGlobalConfigPayload(data: Record<string, unknown>): UseReqGlobalConfig {
  const autoGitCommit = normalizeAutoGitCommit(data.AUTO_GIT_COMMIT);
  const pushoverUserKey = normalizePiNotifyPushoverCredential(data["notify-pushover-user-key"]);
  const pushoverApiToken = normalizePiNotifyPushoverCredential(data["notify-pushover-api-token"]);
  const pushoverEnabled = data["notify-pushover-enabled"] === true
    && hasPiNotifyPushoverCredentials({
      "notify-pushover-user-key": pushoverUserKey,
      "notify-pushover-api-token": pushoverApiToken,
    });
  return {
    "context-files-requirements": normalizeContextFilesFlag(data["context-files-requirements"]),
    "context-files-references": normalizeContextFilesFlag(data["context-files-references"]),
    "context-files-workflow": normalizeContextFilesFlag(data["context-files-workflow"]),
    "enabled-tools": normalizeEnabledPiUsereqTools(data["enabled-tools"]),
    AUTO_GIT_COMMIT: autoGitCommit,
    GIT_WORKTREE_ENABLED: resolveEffectiveGitWorktreeEnabled(
      autoGitCommit,
      normalizeGitWorktreeEnabled(data.GIT_WORKTREE_ENABLED),
    ),
    GIT_WORKTREE_PREFIX: normalizeGitWorktreePrefix(data.GIT_WORKTREE_PREFIX),
    DEBUG_ENABLED: normalizeDebugEnabled(data.DEBUG_ENABLED),
    DEBUG_PROMPTS_ENABLED: normalizeDebugPromptsEnabled(data.DEBUG_PROMPTS_ENABLED),
    DEBUG_PROMPTS_LOG_PATH: normalizeDebugPromptsLogPath(data.DEBUG_PROMPTS_LOG_PATH),
    DEBUG_STATUS_CHANGES: normalizeDebugStatusChanges(data.DEBUG_STATUS_CHANGES),
    DEBUG_WORKFLOW_EVENTS: normalizeDebugWorkflowEvents(data.DEBUG_WORKFLOW_EVENTS),
    DEBUG_TOOL_COMMANDS_ENABLED: normalizeDebugToolCommandsEnabled(data.DEBUG_TOOL_COMMANDS_ENABLED),
    DEBUG_LOG_ON_STATUS: normalizeDebugLogOnStatus(data.DEBUG_LOG_ON_STATUS),
    DEBUG_ENABLED_TOOLS: normalizeDebugEnabledTools(data.DEBUG_ENABLED_TOOLS),
    DEBUG_ENABLED_PROMPTS: normalizeDebugEnabledPrompts(data.DEBUG_ENABLED_PROMPTS),
    "notify-enabled": data["notify-enabled"] === true,
    "notify-on-completed": data["notify-on-completed"] !== false,
    "notify-on-interrupted": data["notify-on-interrupted"] === true,
    "notify-on-failed": data["notify-on-failed"] === true,
    "notify-sound": normalizePiNotifySoundLevel(data["notify-sound"]),
    "notify-sound-on-completed": data["notify-sound-on-completed"] !== false,
    "notify-sound-on-interrupted": data["notify-sound-on-interrupted"] === true,
    "notify-sound-on-failed": data["notify-sound-on-failed"] === true,
    "notify-sound-toggle-shortcut": normalizePiNotifyShortcut(data["notify-sound-toggle-shortcut"]),
    "notify-pushover-enabled": pushoverEnabled,
    "notify-pushover-on-completed": data["notify-pushover-on-completed"] !== false,
    "notify-pushover-on-interrupted": data["notify-pushover-on-interrupted"] === true,
    "notify-pushover-on-failed": data["notify-pushover-on-failed"] === true,
    "notify-pushover-user-key": pushoverUserKey,
    "notify-pushover-api-token": pushoverApiToken,
    "notify-pushover-priority": normalizePiNotifyPushoverPriority(data["notify-pushover-priority"]),
    "notify-pushover-title": normalizePiNotifyTemplateValue(
      data["notify-pushover-title"],
      DEFAULT_PI_NOTIFY_PUSHOVER_TITLE,
    ),
    "notify-pushover-text": normalizePiNotifyTemplateValue(
      data["notify-pushover-text"],
      DEFAULT_PI_NOTIFY_PUSHOVER_TEXT,
    ),
    PI_NOTIFY_CMD: normalizePiNotifyCommand(data.PI_NOTIFY_CMD, DEFAULT_PI_NOTIFY_CMD),
    PI_NOTIFY_SOUND_LOW_CMD: normalizePiNotifyCommand(data.PI_NOTIFY_SOUND_LOW_CMD, DEFAULT_PI_NOTIFY_SOUND_LOW_CMD),
    PI_NOTIFY_SOUND_MID_CMD: normalizePiNotifyCommand(data.PI_NOTIFY_SOUND_MID_CMD, DEFAULT_PI_NOTIFY_SOUND_MID_CMD),
    PI_NOTIFY_SOUND_HIGH_CMD: normalizePiNotifyCommand(data.PI_NOTIFY_SOUND_HIGH_CMD, DEFAULT_PI_NOTIFY_SOUND_HIGH_CMD),
  };
}

/**
 * @brief Builds the default effective configuration.
 * @details Merges empty local and global payloads so every field resolves to its documented default including `docs-dir=usereq/docs`, `tests-dir=tests`, `src-dir=["src"]`, and the derived static-check enable flags. Time complexity is O(l + c). No filesystem side effects occur.
 * @param[in] _projectBase {string} Unused project base path retained for call-site shape.
 * @return {UseReqConfig} Fresh default effective configuration object.
 * @satisfies CTN-001, CTN-012, CTN-013, CTN-018, CTN-019, REQ-066, REQ-137, REQ-146, REQ-163, REQ-174, REQ-178, REQ-184, REQ-185, REQ-196, REQ-204, REQ-205, REQ-212, REQ-236, REQ-237, REQ-238, REQ-239, REQ-249, REQ-250, REQ-251, REQ-277, REQ-315, REQ-316, REQ-328, REQ-413, REQ-414, REQ-853
 */
export function getDefaultConfig(_projectBase: string): UseReqConfig {
  return {
    ...normalizeLocalConfigPayload({}),
    ...normalizeGlobalConfigPayload({}),
  };
}

/**
 * @brief Normalizes one raw checker-entry array from persisted config.
 * @details Accepts only object entries with a non-empty module string, trims optional command text, filters blank params, preserves explicit persisted `scan-by-dir`, `scan-by-crate`, and `scan-by-config` booleans, preserves persisted `config-scan-args` and `config-fallback-args` string arrays, defaults absent `scan-by-dir` flags to `true` for directory-scan-capable commands (`cppcheck`, `ruff`, `eslint`, `gosec`), defaults absent `scan-by-crate` flags to `true` for the crate-level-capable commands (`cargo`, `dotnet`), defaults absent `scan-by-config` flags to `true` for the config-file-scan-capable command (`tsc`), defaults all three to FALSE otherwise, and drops malformed records without applying any legacy schema migrations. Runtime is O(c + p). No external state is mutated.
 * @param[in] value {unknown} Candidate persisted checker array.
 * @return {StaticCheckEntry[]} Normalized checker-entry vector.
 * @satisfies REQ-694, REQ-695, REQ-849, REQ-850, REQ-869, REQ-870, REQ-933
 */
function normalizeStaticCheckEntries(value: unknown): StaticCheckEntry[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const entries: StaticCheckEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const entry = item as Record<string, unknown>;
    if (typeof entry.module !== "string" || entry.module.trim() === "") {
      continue;
    }
    entries.push(cloneStaticCheckEntry({
      module: entry.module,
      ...(typeof entry.cmd === "string" ? { cmd: entry.cmd } : {}),
      ...(Array.isArray(entry.params) ? { params: entry.params.map(String) } : {}),
      ...(typeof entry["scan-by-dir"] === "boolean"
        ? { "scan-by-dir": entry["scan-by-dir"] }
        : (supportsStaticCheckDirScan(typeof entry.cmd === "string" ? entry.cmd : undefined)
          ? { "scan-by-dir": true }
          : {})),
      ...(typeof entry["scan-by-crate"] === "boolean"
        ? { "scan-by-crate": entry["scan-by-crate"] }
        : (supportsStaticCheckCrateScan(typeof entry.cmd === "string" ? entry.cmd : undefined)
          ? { "scan-by-crate": true }
          : {})),
      ...(typeof entry["scan-by-config"] === "boolean"
        ? { "scan-by-config": entry["scan-by-config"] }
        : (supportsStaticCheckConfigScan(typeof entry.cmd === "string" ? entry.cmd : undefined)
          ? { "scan-by-config": true }
          : {})),
      ...(Array.isArray(entry["config-scan-args"]) ? { "config-scan-args": entry["config-scan-args"].map(String) } : {}),
      ...(Array.isArray(entry["config-fallback-args"]) ? { "config-fallback-args": entry["config-fallback-args"].map(String) } : {}),
    }));
  }
  return entries;
}

/**
 * @brief Reads and validates one persisted config payload.
 * @details Returns `undefined` when the target file does not exist. Otherwise parses UTF-8 JSON, rejects array or primitive payloads, and surfaces deterministic `ReqError` diagnostics keyed by the exact path. Exported for configuration CLI raw-payload readers that must distinguish persisted keys from effective defaults. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] configPath {string} Absolute config file path.
 * @return {Record<string, unknown> | undefined} Parsed object payload or `undefined` when the file is absent.
 * @throws {ReqError} Throws with exit code `11` when the config file contains invalid JSON or a non-object payload.
 */
export function readConfigPayload(configPath: string): Record<string, unknown> | undefined {
  if (!fs.existsSync(configPath)) {
    return undefined;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(fs.readFileSync(configPath, "utf8"));
  } catch {
    throw new ReqError(`Error: invalid ${configPath}`, 11);
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ReqError(`Error: invalid ${configPath}`, 11);
  }
  return payload as Record<string, unknown>;
}

/**
 * @brief Normalizes the persisted static-check map.
 * @details Starts from documented defaults for every supported language, accepts only object-valued language entries, replaces the checker list only when a `checkers` array is persisted, and normalizes the enable flag with the checker-derived default (`enable` when the resulting checker list is non-empty, otherwise `disable`) when the flag is absent or invalid. Runtime is O(l + c + p). No external state is mutated.
 * @param[in] value {unknown} Candidate persisted static-check payload.
 * @return {Record<string, StaticCheckLanguageConfig>} Normalized per-language static-check map.
 * @satisfies REQ-249, REQ-250, REQ-251, REQ-316
 */
function normalizeStaticCheckConfig(value: unknown): Record<string, StaticCheckLanguageConfig> {
  const config = getDefaultStaticCheckConfig();
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return config;
  }
  for (const [language, languageValue] of Object.entries(value as Record<string, unknown>)) {
    if (!languageValue || typeof languageValue !== "object" || Array.isArray(languageValue)) {
      continue;
    }
    const languageRecord = languageValue as Record<string, unknown>;
    const checkers = Array.isArray(languageRecord.checkers)
      ? normalizeStaticCheckEntries(languageRecord.checkers)
      : config[language]?.checkers ?? [];
    config[language] = createStaticCheckLanguageConfig(
      checkers,
      normalizeStaticCheckEnabled(languageRecord.enabled, checkers.length > 0 ? "enable" : "disable"),
    );
  }
  return config;
}

/**
 * @brief Loads and sanitizes the persisted project-local configuration.
 * @details Returns local defaults when `<base-path>/.usereq.config` is absent. Otherwise parses the local JSON payload and normalizes `docs-dir`, `tests-dir`, `src-dir`, and `static-check`. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] projectBase {string} Absolute or relative project base path.
 * @return {UseReqLocalConfig} Sanitized project-local configuration.
 * @throws {ReqError} Throws with exit code `11` when `.usereq.config` contains invalid JSON or a non-object payload.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-955
 */
function loadLocalConfig(projectBase: string): UseReqLocalConfig {
  return normalizeLocalConfigPayload(readConfigPayload(getProjectConfigPath(projectBase)) ?? {});
}

/**
 * @brief Loads and sanitizes the persisted global configuration.
 * @details Returns global defaults when `~/.config/pi-usereq/config.json` is absent. Otherwise parses the global JSON payload and normalizes context-file, tool, git, debug, and notification fields while ignoring any misplaced project-local keys. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @return {UseReqGlobalConfig} Sanitized global configuration.
 * @throws {ReqError} Throws with exit code `11` when the global file contains invalid JSON or a non-object payload.
 * @satisfies CTN-013, CTN-018, CTN-019, REQ-254, REQ-277, REQ-328, REQ-413, REQ-414, REQ-426, REQ-955
 */
function loadGlobalConfig(): UseReqGlobalConfig {
  return normalizeGlobalConfigPayload(readConfigPayload(getGlobalConfigPath()) ?? {});
}

/**
 * @brief Loads and sanitizes the effective merged configuration for one project base.
 * @details Reads project-local directory and static-check overrides from `<base-path>/.usereq.config` and cross-project settings from `~/.config/pi-usereq/config.json`, returning their sanitized composition. Runtime is O(n) in combined local and global config size. Side effects are limited to filesystem reads.
 * @param[in] projectBase {string} Absolute or relative project base path anchoring `.usereq.config`.
 * @return {UseReqConfig} Sanitized effective configuration.
 * @throws {ReqError} Throws with exit code `11` when either persisted file contains invalid JSON or a non-object payload.
 * @satisfies CTN-001, CTN-012, CTN-013, CTN-018, CTN-019, REQ-955
 */
export function loadConfig(projectBase: string): UseReqConfig {
  return {
    ...loadLocalConfig(projectBase),
    ...loadGlobalConfig(),
  };
}

/**
 * @brief Builds the complete project-local configuration payload before default pruning.
 * @details Copies only project-scoped directory (`docs-dir`, `tests-dir`, `src-dir`) and `static-check` fields in canonical persisted key order and normalizes directories into trailing-slash-free relative form. Runtime is O(n) in local config size. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective configuration object.
 * @return {UseReqLocalConfig} Complete project-local configuration payload.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-955
 */
function buildPersistedLocalConfig(config: UseReqConfig): UseReqLocalConfig {
  const normalizedSrcDir = config["src-dir"]
    .map((entry) => normalizeRelativeDirContract(entry))
    .filter((entry) => entry !== "");
  return {
    "docs-dir": normalizeRelativeDirContract(config["docs-dir"]) || DEFAULT_DOCS_DIR,
    "tests-dir": normalizeRelativeDirContract(config["tests-dir"]) || DEFAULT_TESTS_DIR,
    "src-dir": normalizedSrcDir.length > 0 ? normalizedSrcDir : [...DEFAULT_SRC_DIRS],
    "static-check": Object.fromEntries(
      Object.entries(config["static-check"]).map(([language, languageConfig]) => [
        language,
        createStaticCheckLanguageConfig(
          languageConfig.checkers,
          normalizeStaticCheckEnabled(
            languageConfig.enabled,
            languageConfig.checkers.length > 0 ? "enable" : "disable",
          ),
        ),
      ]),
    ),
  };
}

/**
 * @brief Builds the complete cross-project global configuration payload before default pruning.
 * @details Copies only cross-project keys in canonical persisted key order, excluding project-local `docs-dir`, `tests-dir`, `src-dir`, and `static-check`, forces persisted worktree disablement when automatic git commit is disabled, and forces persisted Pushover disablement until both credentials are populated. Runtime is O(n) in global config size. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective configuration object.
 * @return {UseReqGlobalConfig} Complete global configuration payload.
 * @satisfies CTN-012, CTN-013, CTN-018, CTN-019, REQ-137, REQ-146, REQ-163, REQ-174, REQ-178, REQ-184, REQ-196, REQ-204, REQ-205, REQ-212, REQ-234, REQ-236, REQ-238, REQ-239, REQ-254, REQ-277, REQ-315, REQ-328, REQ-413, REQ-414, REQ-426, REQ-955
 */
function buildPersistedGlobalConfig(config: UseReqConfig): UseReqGlobalConfig {
  const autoGitCommit = normalizeAutoGitCommit(config.AUTO_GIT_COMMIT);
  return {
    "context-files-requirements": normalizeContextFilesFlag(config["context-files-requirements"]),
    "context-files-references": normalizeContextFilesFlag(config["context-files-references"]),
    "context-files-workflow": normalizeContextFilesFlag(config["context-files-workflow"]),
    "enabled-tools": normalizeEnabledPiUsereqTools(config["enabled-tools"]),
    AUTO_GIT_COMMIT: autoGitCommit,
    GIT_WORKTREE_ENABLED: resolveEffectiveGitWorktreeEnabled(
      autoGitCommit,
      config.GIT_WORKTREE_ENABLED,
    ),
    GIT_WORKTREE_PREFIX: normalizeGitWorktreePrefix(config.GIT_WORKTREE_PREFIX),
    DEBUG_ENABLED: normalizeDebugEnabled(config.DEBUG_ENABLED),
    DEBUG_PROMPTS_ENABLED: normalizeDebugPromptsEnabled(config.DEBUG_PROMPTS_ENABLED),
    DEBUG_PROMPTS_LOG_PATH: normalizeDebugPromptsLogPath(config.DEBUG_PROMPTS_LOG_PATH),
    DEBUG_STATUS_CHANGES: normalizeDebugStatusChanges(config.DEBUG_STATUS_CHANGES),
    DEBUG_WORKFLOW_EVENTS: normalizeDebugWorkflowEvents(config.DEBUG_WORKFLOW_EVENTS),
    DEBUG_TOOL_COMMANDS_ENABLED: normalizeDebugToolCommandsEnabled(config.DEBUG_TOOL_COMMANDS_ENABLED),
    DEBUG_LOG_ON_STATUS: normalizeDebugLogOnStatus(config.DEBUG_LOG_ON_STATUS),
    DEBUG_ENABLED_TOOLS: normalizeDebugEnabledTools(config.DEBUG_ENABLED_TOOLS),
    DEBUG_ENABLED_PROMPTS: normalizeDebugEnabledPrompts(config.DEBUG_ENABLED_PROMPTS),
    "notify-enabled": config["notify-enabled"],
    "notify-on-completed": config["notify-on-completed"],
    "notify-on-interrupted": config["notify-on-interrupted"],
    "notify-on-failed": config["notify-on-failed"],
    "notify-sound": config["notify-sound"],
    "notify-sound-on-completed": config["notify-sound-on-completed"],
    "notify-sound-on-interrupted": config["notify-sound-on-interrupted"],
    "notify-sound-on-failed": config["notify-sound-on-failed"],
    "notify-sound-toggle-shortcut": config["notify-sound-toggle-shortcut"],
    "notify-pushover-enabled": config["notify-pushover-enabled"] && hasPiNotifyPushoverCredentials(config),
    "notify-pushover-on-completed": config["notify-pushover-on-completed"],
    "notify-pushover-on-interrupted": config["notify-pushover-on-interrupted"],
    "notify-pushover-on-failed": config["notify-pushover-on-failed"],
    "notify-pushover-user-key": config["notify-pushover-user-key"],
    "notify-pushover-api-token": config["notify-pushover-api-token"],
    "notify-pushover-priority": config["notify-pushover-priority"],
    "notify-pushover-title": config["notify-pushover-title"],
    "notify-pushover-text": config["notify-pushover-text"],
    PI_NOTIFY_CMD: config.PI_NOTIFY_CMD,
    PI_NOTIFY_SOUND_LOW_CMD: config.PI_NOTIFY_SOUND_LOW_CMD,
    PI_NOTIFY_SOUND_MID_CMD: config.PI_NOTIFY_SOUND_MID_CMD,
    PI_NOTIFY_SOUND_HIGH_CMD: config.PI_NOTIFY_SOUND_HIGH_CMD,
  };
}

/**
 * @brief Writes one normalized config payload to disk.
 * @details Creates the parent directory when required, formats JSON with two-space indentation, and terminates the file with a newline. Runtime is O(n) in serialized payload size. Side effects include directory creation and file overwrite.
 * @param[in] configPath {string} Absolute destination config path.
 * @param[in] payload {object} Persistable config payload.
 * @return {void} No return value.
 */
function writeConfigFile(configPath: string, payload: object): void {
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
}

/**
 * @brief Builds the complete project-local configuration payload for external readers and writers.
 * @details Exposes the complete normalized local projection (`docs-dir`, `tests-dir`, `src-dir`, `static-check`) consumed by configuration CLI schema defaults and projections. Runtime is O(n) in local config size. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective configuration object.
 * @return {Record<string, unknown>} Complete project-local configuration payload.
 * @satisfies CTN-001, REQ-533, REQ-561, REQ-955
 */
export function getPersistedLocalConfigPayload(config: UseReqConfig): Record<string, unknown> {
  return { ...buildPersistedLocalConfig(config) };
}

/**
 * @brief Builds the complete global configuration payload for external readers and writers.
 * @details Exposes the complete normalized global projection (excluding local directory and static-check keys) consumed by configuration CLI schema defaults and projections. Runtime is O(n) in global config size. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective configuration object.
 * @return {Record<string, unknown>} Complete global configuration payload.
 * @satisfies CTN-018, REQ-533, REQ-561, REQ-955
 */
export function getPersistedGlobalConfigPayload(config: UseReqConfig): Record<string, unknown> {
  return { ...buildPersistedGlobalConfig(config) };
}

/**
 * @brief Tests whether two JSON-compatible configuration values render identical JSON text.
 * @details Compares `JSON.stringify(...)` renderings so arrays and objects compare structurally while `undefined` equals only `undefined`. Runtime is O(n) in serialized size. No external state is mutated.
 * @param[in] left {unknown} First persisted configuration value.
 * @param[in] right {unknown} Second persisted configuration value.
 * @return {boolean} `true` when both values render identical JSON text.
 */
function isSamePersistedConfigValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * @brief Deletes every `static-check` entry equal to its documented default from one persisted payload.
 * @details Removes per-language `static-check` entries whose projected value deep-equals the documented default, deletes the whole `static-check` container when it already equals the default subtree or becomes empty, and preserves every other payload key. Runtime is O(n) in static-check entry size. Side effects include in-place payload mutation.
 * @param[in,out] payload {Record<string, unknown>} Persisted payload to prune.
 * @param[in] defaultPayload {Record<string, unknown>} Schema-projected default payload supplying the documented default subtree.
 * @return {void} No return value.
 * @satisfies REQ-249, REQ-835, REQ-836, REQ-954
 */
function pruneStaticCheckDefaultsFromPayload(payload: Record<string, unknown>, defaultPayload: Record<string, unknown>): void {
  const persisted = payload["static-check"];
  if (persisted === undefined) {
    return;
  }
  const defaults = defaultPayload["static-check"];
  if (isSamePersistedConfigValue(persisted, defaults)) {
    delete payload["static-check"];
    return;
  }
  if (typeof persisted !== "object" || persisted === null || Array.isArray(persisted)) {
    return;
  }
  if (typeof defaults !== "object" || defaults === null || Array.isArray(defaults)) {
    return;
  }
  const persistedEntries = persisted as Record<string, unknown>;
  const defaultEntries = defaults as Record<string, unknown>;
  for (const language of Object.keys(persistedEntries)) {
    if (isSamePersistedConfigValue(persistedEntries[language], defaultEntries[language])) {
      delete persistedEntries[language];
    }
  }
  if (Object.keys(persistedEntries).length === 0) {
    delete payload["static-check"];
  }
}

/**
 * @brief Prunes every key equal to its documented default from a projected scope payload.
 * @details Compares each top-level key against its documented default (with per-language pruning for `static-check` and set-equality pruning for `enabled-tools`) and deletes every default-equal key so persisted configuration files store only non-default overrides. Runtime is O(n) in payload size. Side effects include in-place payload mutation.
 * @param[in,out] payload {Record<string, unknown>} Mutable projected scope payload to prune.
 * @param[in] defaultPayload {Record<string, unknown>} Projected default payload for the same scope.
 * @return {Record<string, unknown>} Mutated pruned payload containing only non-default overrides.
 * @satisfies REQ-104, REQ-249, REQ-831, REQ-832, REQ-834, REQ-835, REQ-836, REQ-954
 */
function pruneDefaultConfigValues(
  payload: Record<string, unknown>,
  defaultPayload: Record<string, unknown>,
): Record<string, unknown> {
  if (Object.hasOwn(payload, "static-check")) {
    pruneStaticCheckDefaultsFromPayload(payload, defaultPayload);
  }
  if (Object.hasOwn(payload, "enabled-tools")) {
    const enabledTools = normalizeEnabledPiUsereqTools(payload["enabled-tools"]);
    const enabledToolsMatchDefault = enabledTools.length === PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES.length
      && enabledTools.every((toolName) => (PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES as readonly string[]).includes(toolName));
    if (enabledToolsMatchDefault) {
      delete payload["enabled-tools"];
    }
  }
  for (const key of Object.keys(payload)) {
    if (key === "static-check" || key === "enabled-tools") {
      continue;
    }
    if (isSamePersistedConfigValue(payload[key], defaultPayload[key])) {
      delete payload[key];
    }
  }
  return payload;
}

/**
 * @brief Builds the default-pruned project-local payload ready for `<base-path>/.usereq.config`.
 * @details Projects the local configuration subset (`docs-dir`, `tests-dir`, `src-dir`, `static-check`) and prunes every key or per-language static-check entry equal to its documented default. Runtime is O(n) in local config size. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective configuration object.
 * @return {Record<string, unknown>} Pruned local payload holding only non-default overrides.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-835, REQ-836, REQ-954, REQ-955
 */
export function buildPrunedLocalConfigPayload(config: UseReqConfig): Record<string, unknown> {
  const defaultConfig = getDefaultConfig("");
  return pruneDefaultConfigValues(
    getPersistedLocalConfigPayload(config),
    getPersistedLocalConfigPayload(defaultConfig),
  );
}

/**
 * @brief Builds the default-pruned global payload ready for `~/.config/pi-usereq/config.json`.
 * @details Projects the global configuration subset (excluding local directory and static-check keys) and prunes every key equal to its documented default. Runtime is O(n) in global config size. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective configuration object.
 * @return {Record<string, unknown>} Pruned global payload holding only non-default overrides.
 * @satisfies CTN-018, REQ-831, REQ-832, REQ-834, REQ-954, REQ-955
 */
export function buildPrunedGlobalConfigPayload(config: UseReqConfig): Record<string, unknown> {
  const defaultConfig = getDefaultConfig("");
  return pruneDefaultConfigValues(
    getPersistedGlobalConfigPayload(config),
    getPersistedGlobalConfigPayload(defaultConfig),
  );
}

/**
 * @brief Persists project-local directory and static-check overrides to `<base-path>/.usereq.config`.
 * @details Prunes every key or per-language static-check entry equal to its documented default. When the pruned local payload is empty, removes an existing `<base-path>/.usereq.config` without creating a default-only file; otherwise writes the pruned JSON payload. Runtime is O(n) in serialized config size. Side effects include conditional file write or file deletion.
 * @param[in] projectBase {string} Absolute or relative project base path.
 * @param[in] config {UseReqConfig} Effective configuration object to persist.
 * @return {void} No return value.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-835, REQ-836, REQ-954, REQ-955, REQ-956
 */
export function saveLocalConfig(projectBase: string, config: UseReqConfig): void {
  const localPath = getProjectConfigPath(projectBase);
  const prunedLocal = buildPrunedLocalConfigPayload(config);
  if (Object.keys(prunedLocal).length === 0) {
    if (fs.existsSync(localPath)) {
      fs.rmSync(localPath, { force: true });
    }
    return;
  }
  writeConfigFile(localPath, prunedLocal);
}

/**
 * @brief Persists non-default cross-project global settings to `~/.config/pi-usereq/config.json`.
 * @details Excludes project-local directory and static-check keys, prunes every key equal to its documented default, and writes the pruned global JSON payload (`{}` when every global setting equals its default). Runtime is O(n) in serialized config size. Side effects include directory creation and global file overwrite.
 * @param[in] config {UseReqConfig} Effective configuration object to persist.
 * @return {void} No return value.
 * @satisfies CTN-012, CTN-018, REQ-137, REQ-146, REQ-315, REQ-831, REQ-832, REQ-834, REQ-954, REQ-955
 */
export function saveGlobalConfig(config: UseReqConfig): void {
  writeConfigFile(getGlobalConfigPath(), buildPrunedGlobalConfigPayload(config));
}

/**
 * @brief Persists both project-local and global configuration scopes with default-transparent pruning.
 * @details Persists non-default `docs-dir`, `tests-dir`, `src-dir`, and `static-check` overrides into `<base-path>/.usereq.config` (removing the file when empty) and persists non-default cross-project global settings into `~/.config/pi-usereq/config.json`. Runtime is O(n) in config size. Side effects include local and global configuration writes or local cleanup.
 * @param[in] projectBase {string} Absolute or relative project base path anchoring `.usereq.config`.
 * @param[in] config {UseReqConfig} Effective configuration object to persist.
 * @return {void} No return value.
 * @satisfies CTN-001, CTN-018, REQ-104, REQ-249, REQ-831, REQ-832, REQ-833, REQ-834, REQ-835, REQ-836, REQ-954, REQ-955, REQ-956
 */
export function saveConfigWithDefaultPruning(projectBase: string, config: UseReqConfig): void {
  saveLocalConfig(projectBase, config);
  saveGlobalConfig(config);
}

/**
 * @brief Normalizes persisted directory fields to project-relative forms.
 * @details Rewrites docs, tests, and source directories using project containment heuristics, strips trailing separators, and restores defaults for empty results. Runtime is O(n) in configured path count plus path-length processing. No filesystem writes occur.
 * @param[in] projectBase {string} Absolute project root path.
 * @param[in] config {UseReqConfig} Configuration object to normalize.
 * @return {UseReqConfig} Normalized configuration copy.
 */
export function normalizeConfigPaths(projectBase: string, config: UseReqConfig): UseReqConfig {
  const docsDir = normalizeRelativeDirContract(
    makeRelativeIfContainsProject(config["docs-dir"], projectBase),
  ) || DEFAULT_DOCS_DIR;
  const testsDir = normalizeRelativeDirContract(
    makeRelativeIfContainsProject(config["tests-dir"], projectBase),
  ) || DEFAULT_TESTS_DIR;
  const srcDirs = config["src-dir"]
    .map((value) => normalizeRelativeDirContract(
      makeRelativeIfContainsProject(value, projectBase),
    ))
    .filter((value) => value !== "");
  return {
    ...config,
    "docs-dir": docsDir,
    "tests-dir": testsDir,
    "src-dir": srcDirs.length > 0 ? srcDirs : [...DEFAULT_SRC_DIRS],
  };
}

/**
 * @brief Builds placeholder replacements for bundled prompt rendering.
 * @details Computes runtime path context from the execution path, derives installation-owned template and guideline paths, enumerates visible guideline files from the installed resource tree, and returns the token map consumed by prompt templates. Runtime is O(g log g + s) where g is guideline count and s is source-directory count. Side effects are limited to filesystem reads.
 * @param[in] projectBase {string} Absolute project root path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {Record<string, string>} Placeholder-to-string replacement map including runtime path tokens.
 * @satisfies REQ-002, REQ-103, REQ-106, REQ-107, CTN-011
 */
export function buildPromptReplacementPaths(
  basePath: string,
  contextPath: string,
  config: UseReqConfig,
): Record<string, string> {
  const runtimePathContext = buildRuntimePathContext(basePath, contextPath, config);
  const runtimePathFacts = buildRuntimePathFacts(runtimePathContext);
  const guidelineEntries = fs.existsSync(runtimePathContext.guidelinesPath)
    ? fs.readdirSync(runtimePathContext.guidelinesPath)
        .filter((entry) => !entry.startsWith("."))
        .map((entry) => formatRuntimePathForDisplay(path.join(runtimePathContext.guidelinesPath, entry)))
        .sort((left, right) => left.localeCompare(right))
    : [];

  const normalizedDocsDir = normalizeRelativeDirContract(config["docs-dir"])
    || DEFAULT_DOCS_DIR;
  const normalizedTestsDir = normalizeRelativeDirContract(config["tests-dir"])
    || DEFAULT_TESTS_DIR;
  const normalizedSrcDir = config["src-dir"]
    .map((value) => normalizeRelativeDirContract(value))
    .filter((value) => value !== "");
  const effectiveSrcDir = normalizedSrcDir.length > 0
    ? normalizedSrcDir
    : [...DEFAULT_SRC_DIRS];
  const srcValue = effectiveSrcDir.map((value) => `\`${value}/\``).join(", ");
  const testValue = `\`${normalizedTestsDir}/\``;
  const guidelinesValue = guidelineEntries.length > 0
    ? guidelineEntries.map((entry) => `\`${entry}\``).join(", ")
    : `\`${runtimePathFacts.guidelines_path}\``;

  return {
    "%%DOC_PATH%%": normalizedDocsDir,
    "%%GUIDELINES_FILES%%": guidelinesValue,
    "%%GUIDELINES_PATH%%": runtimePathFacts.guidelines_path,
    "%%TEMPLATE_PATH%%": runtimePathFacts.template_path,
    "%%SRC_PATHS%%": srcValue,
    "%%TEST_PATH%%": testValue,
    "%%PROJECT_BASE%%": runtimePathFacts.base_path,
    "%%CONTEXT_PATH%%": runtimePathFacts.context_path,
    "%%INSTALLATION_PATH%%": runtimePathFacts.installation_path,
    "%%CONFIG_PATH%%": runtimePathFacts.config_path,
  };
}
