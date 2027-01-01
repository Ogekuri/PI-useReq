/**
 * @file
 * @brief Loads, normalizes, merges, and persists split local and global pi-usereq configuration.
 * @details Defines the effective configuration schema, split project-local (`<base-path>/.usereq.conf`) and global (`~/.config/pi-usereq/config.json`) persistence contracts that persist every parameter on each save (materializing absent parameters from documented defaults and never pruning default-equal values), JSON serialization helpers, and prompt placeholder expansion paths. Runtime is dominated by filesystem reads and writes plus linear normalization over configured entries. Side effects include complete config-file persistence under `<base-path>/.usereq.conf` and `~/.config/pi-usereq/config.json`.
 * @satisfies REQ-954, REQ-956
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
  PROJECT_CONFIG_FILENAME,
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
import { normalizeEnabledPiUsereqTools } from "./pi-usereq-tools.js";
import { supportsStaticCheckConfigScan, supportsStaticCheckCrateScan, supportsStaticCheckDirScan } from "./static-check.js";
import { normalizeRelativeDirContract } from "./path-context.js";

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
 * @brief Describes one version-rule entry pairing a gitignore(5) file selector with an optional version regex.
 * @details Non-negated inclusion patterns require a valid regular expression; `!`-prefixed exclusion patterns may omit `regex`. Compile-time only.
 * @satisfies CTN-001, REQ-1129, REQ-1130
 */
export interface VersionRule {
  pattern: string;
  regex?: string;
}

/**
 * @brief Default primary release branch name persisted in `.usereq.conf`.
 * @satisfies REQ-1129
 */
export const DEFAULT_MASTER_BRANCH = "master";

/**
 * @brief Default integration branch name persisted in `.usereq.conf`.
 * @satisfies REQ-1129
 */
export const DEFAULT_DEVELOP_BRANCH = "develop";

/**
 * @brief Default working branch name persisted in `.usereq.conf`.
 * @satisfies REQ-1129
 */
export const DEFAULT_WORK_BRANCH = "work";

/**
 * @brief Default release build command persisted in `.usereq.conf` (empty skips the step).
 * @satisfies REQ-1129
 */
export const DEFAULT_BUILD_SCRIPT = "";

/**
 * @brief Default pre-release readiness check command persisted in `.usereq.conf` (empty skips the step).
 * @satisfies REQ-1129
 */
export const DEFAULT_PRE_RELEASE_CHECK = "";

/**
 * @brief Default GAlias-compatible version rules persisted in `.usereq.conf`.
 * @satisfies REQ-1129
 */
export const DEFAULT_VER_RULES: readonly VersionRule[] = [
  { pattern: "README.md", regex: "\\s*\\((\\d+\\.\\d+\\.\\d+)\\)\\n" },
  { pattern: "src/**/*.py", regex: "__version__\\s*=\\s*[\"']?(\\d+\\.\\d+\\.\\d+)[\"']?" },
  { pattern: "pyproject.toml", regex: "\\bversion\\s*=\\s*\"(\\d+\\.\\d+\\.\\d+)\"" },
];

/**
 * @brief Defines the project-local persisted configuration subset.
 * @details Captures the project-scoped `static-check` and release-management keys persisted in `<base-path>/.usereq.conf`. Project directories are hardcoded to `DOCS_DIR = "usereq/docs"`, `TESTS_DIR = "tests"`, and `SRC_DIR = "src"`. The interface is compile-time only and introduces no runtime side effects.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-955, REQ-1129
 */
export interface UseReqLocalConfig {
  "static-check": Record<string, StaticCheckLanguageConfig>;
  master: string;
  develop: string;
  work: string;
  ver_rules: VersionRule[];
  build_script: string;
  pre_release_check: string;
}

/**
 * @brief Defines the cross-project global persisted configuration subset.
 * @details Captures every non-project-local configuration key persisted in `~/.config/pi-usereq/config.json`, excluding `static-check` and removed directory keys. The interface is compile-time only and introduces no runtime side effects.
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
 * @details Combines the project-local `<base-path>/.usereq.conf` subset (`static-check`) and the cross-project global `~/.config/pi-usereq/config.json` subset while excluding runtime-derived path metadata. The interface is compile-time only and introduces no runtime side effects.
 * @satisfies CTN-001, CTN-018, REQ-955
 */
export interface UseReqConfig extends UseReqLocalConfig, UseReqGlobalConfig {}

/**
 * @brief Hardcoded documentation directory relative to the project root.
 * @details Replaces removed `docs-dir` configuration key. Lookup complexity is O(1).
 * @satisfies CTN-001
 */
export const DOCS_DIR = "usereq/docs";
/**
 * @brief Hardcoded unit-test directory relative to the project root.
 * @details Replaces removed `tests-dir` configuration key. Lookup complexity is O(1).
 * @satisfies CTN-001
 */
export const TESTS_DIR = "tests";
/**
 * @brief Hardcoded single source directory relative to the project root.
 * @details Replaces removed `src-dir` configuration key. Lookup complexity is O(1).
 * @satisfies CTN-001
 */
export const SRC_DIR = "src";
/**
 * @brief Canonical project configuration keys owned by `<base-path>/.usereq.conf`.
 * @details Includes `static-check` and the 6 GAlias-interoperable release keys; directory keys are hardcoded.
 * @satisfies CTN-001, REQ-955, REQ-1129
 */
export const PROJECT_CONFIG_KEYS = [
  "static-check",
  "master",
  "develop",
  "work",
  "ver_rules",
  "build_script",
  "pre_release_check",
] as const;
/**
 * @brief Removed project configuration keys rejected fail-closed in `.usereq.conf` and CLI paths.
 * @details Exact interoperability contract with `CLI-useReq`.
 * @satisfies CTN-001, REQ-104, REQ-955
 */
export const REMOVED_PROJECT_CONFIG_KEYS = ["docs-dir", "tests-dir", "src-dir"] as const;

/**
 * @brief Returns removed directory keys present as own properties in a payload.
 * @details Preserves canonical `REMOVED_PROJECT_CONFIG_KEYS` ordering for deterministic diagnostics. Runtime is O(1). No external state is mutated.
 * @param[in] payload {Record<string, unknown>} Parsed JSON object payload.
 * @return {string[]} Ordered list of removed keys present in `payload`.
 * @satisfies CTN-001, REQ-104, REQ-955
 */
export function findRemovedProjectConfigKeys(payload: Record<string, unknown>): string[] {
  return REMOVED_PROJECT_CONFIG_KEYS.filter((key) => Object.prototype.hasOwnProperty.call(payload, key));
}

/**
 * @brief Builds the canonical file-level fail-closed error message for removed `.usereq.conf` keys.
 * @details Matches `CLI-useReq` commit `7803d7e` error text verbatim. Runtime is O(1). No external state is mutated.
 * @param[in] keys {readonly string[]} Removed keys detected in canonical order.
 * @param[in] configPath {string | undefined} Optional offending `.usereq.conf` path.
 * @return {string} Canonical fail-closed error message.
 * @satisfies CTN-001, REQ-104, REQ-955
 */
export function formatRemovedProjectConfigKeysError(
  keys: readonly string[],
  configPath?: string,
): string {
  const found = keys.map((key) => `'${key}'`).join(", ");
  const target = configPath !== undefined ? ` '${configPath}'` : "";
  return (
    `Error: removed project configuration key(s) ${found} are not allowed in `
    + `.usereq.conf${target}; project directories are hardcoded to `
    + `docs='${DOCS_DIR}', tests='${TESTS_DIR}', and src='${SRC_DIR}'. `
    + "Remove these keys from .usereq.conf."
  );
}

/**
 * @brief Builds the canonical path-level fail-closed error message for removed directory keys.
 * @details Matches `CLI-useReq` commit `7803d7e` error text verbatim. Runtime is O(1). No external state is mutated.
 * @param[in] token {string} Removed key token (`docs-dir`, `tests-dir`, or `src-dir`).
 * @param[in] configPath {string} Full canonical CLI path supplied by the user.
 * @return {string} Canonical fail-closed error message.
 * @satisfies CTN-001, REQ-104, REQ-955
 */
export function formatRemovedProjectConfigKeyPathError(token: string, configPath: string): string {
  return (
    `Error: removed project configuration key '${token}' is not allowed in `
    + `path '${configPath}'; project directories are hardcoded to `
    + `docs='${DOCS_DIR}', tests='${TESTS_DIR}', and src='${SRC_DIR}'.`
  );
}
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
 * @details Joins the resolved project base with `.usereq.conf` through the shared runtime path helper so CLI and extension code use one canonical project-local persistence location. Time complexity is O(p) in path length. No I/O side effects occur.
 * @param[in] projectBase {string} Absolute or relative project base path.
 * @return {string} Absolute project-local config file path (`<base-path>/.usereq.conf`).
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
 * @brief Validates one `ver_rules` object entry fail-closed.
 * @details Requires a plain object containing only `pattern` (required non-empty string) and optional `regex` (required valid regular expression for non-`!` inclusion patterns; optional for `!` negation patterns). Runtime is O(len(regex)). No external state is mutated.
 * @param[in] entry {unknown} Candidate rule entry.
 * @param[in] label {string} Diagnostic path label.
 * @param[in] exitCode {number} Exit code assigned to thrown `ReqError` (defaults to `11`).
 * @return {VersionRule} Validated cloned version rule.
 * @throws {ReqError} Throws when the entry shape, keys, pattern, or regular expression is invalid.
 * @satisfies REQ-1130
 */
export function validateVersionRuleEntry(entry: unknown, label: string, exitCode = 11): VersionRule {
  if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
    throw new ReqError(`Error: invalid value for "${label}": expected a JSON object.`, exitCode);
  }
  const record = entry as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key !== "pattern" && key !== "regex") {
      throw new ReqError(`Error: unknown field "${key}" for "${label}".`, exitCode);
    }
  }
  const rawPattern = record.pattern;
  if (typeof rawPattern !== "string" || rawPattern.trim() === "") {
    throw new ReqError(`Error: "${label}:pattern" must be a non-empty string.`, exitCode);
  }
  const isNegation = rawPattern.trim().startsWith("!");
  const rawRegex = record.regex;
  if (rawRegex === undefined) {
    if (!isNegation) {
      throw new ReqError(`Error: "${label}": pattern and inclusion regex are required.`, exitCode);
    }
    return { pattern: rawPattern };
  }
  if (typeof rawRegex !== "string" || rawRegex.trim() === "") {
    throw new ReqError(`Error: "${label}:regex" must be a non-empty string.`, exitCode);
  }
  try {
    new RegExp(rawRegex);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ReqError(`Error: "${label}:regex" is not a valid regular expression: ${message}`, exitCode);
  }
  return { pattern: rawPattern, regex: rawRegex };
}

/**
 * @brief Clones the default `ver_rules` list.
 * @details Returns a fresh mutable array of cloned `VersionRule` objects. Runtime is O(n). No external state is mutated.
 * @return {VersionRule[]} Detached default version rules.
 * @satisfies REQ-1129
 */
export function getDefaultVerRules(): VersionRule[] {
  return DEFAULT_VER_RULES.map((rule) => ({ ...rule }));
}

/**
 * @brief Normalizes and validates one persisted `ver_rules` array fail-closed.
 * @details Returns cloned defaults when `value` is `undefined`; otherwise requires an array where every element passes `validateVersionRuleEntry(...)`. Runtime is O(n). No external state is mutated.
 * @param[in] value {unknown} Candidate persisted `ver_rules` value.
 * @return {VersionRule[]} Validated version rules array.
 * @throws {ReqError} Throws with exit code `11` on malformed array or rule entry.
 * @satisfies REQ-1129, REQ-1130
 */
function normalizeVerRules(value: unknown): VersionRule[] {
  if (value === undefined) {
    return getDefaultVerRules();
  }
  if (!Array.isArray(value)) {
    throw new ReqError('Error: invalid "ver_rules" in .usereq.conf: expected a JSON array.', 11);
  }
  return value.map((entry, index) => validateVersionRuleEntry(entry, `ver_rules:${index}`, 11));
}

/**
 * @brief Normalizes one persisted local release branch key fail-closed.
 * @details Returns `defaultValue` when `value` is `undefined`; otherwise requires a non-empty string. Runtime is O(1). No external state is mutated.
 * @param[in] value {unknown} Candidate branch name value.
 * @param[in] key {string} Configuration key name for diagnostics.
 * @param[in] defaultValue {string} Default branch name.
 * @return {string} Validated branch name.
 * @throws {ReqError} Throws with exit code `11` when present and not a non-empty string.
 * @satisfies REQ-1129
 */
function normalizeLocalBranchName(value: unknown, key: string, defaultValue: string): string {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== "string" || value.trim() === "") {
    throw new ReqError(`Error: invalid "${key}" in .usereq.conf: expected a non-empty string.`, 11);
  }
  return value;
}

/**
 * @brief Normalizes one persisted local release script command key fail-closed.
 * @details Returns `defaultValue` when `value` is `undefined`; otherwise requires a string (empty permitted) and strips surrounding whitespace. Runtime is O(n) in command length. No external state is mutated.
 * @param[in] value {unknown} Candidate script command string.
 * @param[in] key {string} Configuration key name for diagnostics.
 * @param[in] defaultValue {string} Default script command string.
 * @return {string} Normalized script command string.
 * @throws {ReqError} Throws with exit code `11` when present and not a string.
 * @satisfies REQ-1129
 */
function normalizeLocalScriptCommand(value: unknown, key: string, defaultValue: string): string {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== "string") {
    throw new ReqError(`Error: invalid "${key}" in .usereq.conf: expected a string.`, 11);
  }
  return value.trim();
}

/**
 * @brief Normalizes one raw persisted project-local configuration payload.
 * @details Rejects removed directory keys (`docs-dir`, `tests-dir`, `src-dir`) fail-closed and normalizes `static-check`, `master`, `develop`, `work`, `ver_rules`, `build_script`, and `pre_release_check` from `<base-path>/.usereq.conf`. Runtime is O(l + c + p). No external state is mutated.
 * @param[in] data {Record<string, unknown>} Raw persisted local configuration payload.
 * @return {UseReqLocalConfig} Normalized local configuration.
 * @throws {ReqError} Throws with exit code `11` when removed directory keys or invalid release keys are present.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-316, REQ-955, REQ-1129, REQ-1130
 */
function normalizeLocalConfigPayload(data: Record<string, unknown>): UseReqLocalConfig {
  const removed = findRemovedProjectConfigKeys(data);
  if (removed.length > 0) {
    throw new ReqError(formatRemovedProjectConfigKeysError(removed), 11);
  }
  return {
    "static-check": normalizeStaticCheckConfig(data["static-check"]),
    master: normalizeLocalBranchName(data.master, "master", DEFAULT_MASTER_BRANCH),
    develop: normalizeLocalBranchName(data.develop, "develop", DEFAULT_DEVELOP_BRANCH),
    work: normalizeLocalBranchName(data.work, "work", DEFAULT_WORK_BRANCH),
    ver_rules: normalizeVerRules(data.ver_rules),
    build_script: normalizeLocalScriptCommand(data.build_script, "build_script", DEFAULT_BUILD_SCRIPT),
    pre_release_check: normalizeLocalScriptCommand(
      data.pre_release_check,
      "pre_release_check",
      DEFAULT_PRE_RELEASE_CHECK,
    ),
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
 * @details Merges empty local and global payloads so every field resolves to its documented default including the derived static-check enable flags. Time complexity is O(l + c). No filesystem side effects occur.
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
  const record = payload as Record<string, unknown>;
  if (path.basename(configPath) === PROJECT_CONFIG_FILENAME) {
    const removed = findRemovedProjectConfigKeys(record);
    if (removed.length > 0) {
      throw new ReqError(formatRemovedProjectConfigKeysError(removed, configPath), 11);
    }
  }
  return record;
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
 * @details Returns local defaults when `<base-path>/.usereq.conf` is absent. Otherwise parses the local JSON payload and normalizes `docs-dir`, `tests-dir`, `src-dir`, and `static-check`. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] projectBase {string} Absolute or relative project base path.
 * @return {UseReqLocalConfig} Sanitized project-local configuration.
 * @throws {ReqError} Throws with exit code `11` when `.usereq.conf` contains invalid JSON or a non-object payload.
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
 * @details Reads project-local directory and static-check overrides from `<base-path>/.usereq.conf` and cross-project settings from `~/.config/pi-usereq/config.json`, returning their sanitized composition. Runtime is O(n) in combined local and global config size. Side effects are limited to filesystem reads.
 * @param[in] projectBase {string} Absolute or relative project base path anchoring `.usereq.conf`.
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
 * @brief Builds the complete project-local configuration payload.
 * @details Copies all 7 canonical project-scoped keys (`static-check`, `master`, `develop`, `work`, `ver_rules`, `build_script`, `pre_release_check`) in persisted key order. Runtime is O(n) in local config size. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective configuration object.
 * @return {UseReqLocalConfig} Complete project-local configuration payload.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-955, REQ-1129, REQ-1130
 */
function buildPersistedLocalConfig(config: UseReqConfig): UseReqLocalConfig {
  return {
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
    master: normalizeLocalBranchName(config.master, "master", DEFAULT_MASTER_BRANCH),
    develop: normalizeLocalBranchName(config.develop, "develop", DEFAULT_DEVELOP_BRANCH),
    work: normalizeLocalBranchName(config.work, "work", DEFAULT_WORK_BRANCH),
    ver_rules: normalizeVerRules(config.ver_rules),
    build_script: normalizeLocalScriptCommand(config.build_script, "build_script", DEFAULT_BUILD_SCRIPT),
    pre_release_check: normalizeLocalScriptCommand(
      config.pre_release_check,
      "pre_release_check",
      DEFAULT_PRE_RELEASE_CHECK,
    ),
  };
}

/**
 * @brief Builds the complete cross-project global configuration payload.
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
 * @brief Persists the complete project-local configuration to `<base-path>/.usereq.conf`.
 * @details Projects all 7 canonical local keys (`static-check`, `master`, `develop`, `work`, `ver_rules`, `build_script`, `pre_release_check`), preserves any existing unknown top-level third-party keys on disk for bidirectional `CLI-useReq` interoperability, rejects removed directory keys fail-closed, creates the file even when every value equals its documented default, and never deletes default-equal keys or the file itself. Runtime is O(n) in serialized config size. Side effects include directory creation and file overwrite.
 * @param[in] projectBase {string} Absolute or relative project base path.
 * @param[in] config {UseReqConfig} Effective configuration object to persist.
 * @return {void} No return value.
 * @satisfies CTN-001, REQ-104, REQ-249, REQ-835, REQ-836, REQ-954, REQ-955, REQ-956, REQ-1132
 */
export function saveLocalConfig(projectBase: string, config: UseReqConfig): void {
  const configPath = getProjectConfigPath(projectBase);
  const removed = findRemovedProjectConfigKeys(config as unknown as Record<string, unknown>);
  if (removed.length > 0) {
    throw new ReqError(formatRemovedProjectConfigKeysError(removed, configPath), 11);
  }
  const existingPayload = readConfigPayload(configPath);
  const mergedPayload: Record<string, unknown> = {
    ...(existingPayload ? structuredClone(existingPayload) : {}),
    ...getPersistedLocalConfigPayload(config),
  };
  writeConfigFile(configPath, mergedPayload);
}

/**
 * @brief Persists the complete cross-project global configuration to `~/.config/pi-usereq/config.json`.
 * @details Excludes project-local directory and static-check keys and writes the complete normalized global JSON payload, including every value equal to its documented default. Runtime is O(n) in serialized config size. Side effects include directory creation and global file overwrite.
 * @param[in] config {UseReqConfig} Effective configuration object to persist.
 * @return {void} No return value.
 * @satisfies CTN-012, CTN-018, REQ-137, REQ-146, REQ-315, REQ-831, REQ-832, REQ-834, REQ-954, REQ-955
 */
export function saveGlobalConfig(config: UseReqConfig): void {
  writeConfigFile(getGlobalConfigPath(), getPersistedGlobalConfigPayload(config));
}

/**
 * @brief Persists both project-local and global configuration scopes completely.
 * @details Writes the complete `docs-dir`, `tests-dir`, `src-dir`, and `static-check` payload into `<base-path>/.usereq.conf` and the complete cross-project global payload into `~/.config/pi-usereq/config.json`, so absent parameters materialize from documented defaults and default-equal values stay persisted. Runtime is O(n) in config size. Side effects include local and global configuration writes.
 * @param[in] projectBase {string} Absolute or relative project base path anchoring `.usereq.conf`.
 * @param[in] config {UseReqConfig} Effective configuration object to persist.
 * @return {void} No return value.
 * @satisfies CTN-001, CTN-018, REQ-104, REQ-249, REQ-831, REQ-832, REQ-833, REQ-834, REQ-835, REQ-836, REQ-954, REQ-955, REQ-956
 */
export function saveConfig(projectBase: string, config: UseReqConfig): void {
  saveLocalConfig(projectBase, config);
  saveGlobalConfig(config);
}

const GUIDELINE_FILE_LANGUAGES: Record<string, readonly string[]> = {
  "Google_C++_Style_Guide.md": ["C", "C++"],
  "Google_Go_Style_Guide.md": ["Go"],
  "Google_Python_Style_Guide.md": ["Python"],
  "Google_Rust_Style_Guide.md": ["Rust"],
  "Google_TypeScript_Style_Guide.md": ["TypeScript", "JavaScript"],
  "lowRISC_Verilog_Coding_Style_Guide.md": ["Verilog", "SystemVerilog"],
  "lowRISC_SystemVerilog_DV_Coding_Style_Guide.md": ["SystemVerilog"],
  "VHDL_Style_Guide.md": ["VHDL"],
};

const SOURCE_EXT_TO_GUIDELINE_LANGUAGE: Record<string, string> = {
  ".c": "C",
  ".h": "C",
  ".cpp": "C++",
  ".cc": "C++",
  ".cxx": "C++",
  ".hpp": "C++",
  ".go": "Go",
  ".py": "Python",
  ".rs": "Rust",
  ".ts": "TypeScript",
  ".tsx": "TypeScript",
  ".mts": "TypeScript",
  ".cts": "TypeScript",
  ".js": "JavaScript",
  ".jsx": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".v": "Verilog",
  ".vh": "Verilog",
  ".sv": "SystemVerilog",
  ".svh": "SystemVerilog",
  ".vhd": "VHDL",
  ".vhdl": "VHDL",
};

/**
 * @brief Detects which guideline-mapped languages are present under hardcoded `src`.
 * @details Performs a bounded recursive directory scan skipping `.git` and `node_modules` so `%%GUIDELINES_FILES%%` can include only relevant language style guides without introducing circular dependencies on `tool-runner.ts`. Runtime is O(F) in scanned file count.
 * @param[in] basePath {string} Absolute project base directory.
 * @param[in] srcDir {string} Hardcoded source directory path relative to `basePath`.
 * @return {Set<string>} Set of detected canonical language names.
 * @satisfies REQ-967
 */
function detectSourceGuidelineLanguages(basePath: string, srcDir: string): Set<string> {
  const detected = new Set<string>();
  const skipDirs = new Set([".git", "node_modules", "dist", "build", "target", ".venv"]);
  const walk = (dirPath: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) {
          walk(path.join(dirPath, entry.name));
        }
      } else if (entry.isFile()) {
        const lang = SOURCE_EXT_TO_GUIDELINE_LANGUAGE[path.extname(entry.name).toLowerCase()];
        if (lang) {
          detected.add(lang);
        }
      }
    }
  };
  const absDir = path.isAbsolute(srcDir) ? srcDir : path.join(basePath, srcDir);
  if (fs.existsSync(absDir) && fs.statSync(absDir).isDirectory()) {
    walk(absDir);
  }
  return detected;
}

/**
 * @brief Builds placeholder replacements for bundled prompt rendering.
 * @details Computes runtime path context from the execution path, derives installation-owned template and guideline paths, enumerates visible guideline files from the installed resource tree, and returns the active runtime token map consumed by prompt templates (omitting removed directory placeholders). Runtime is O(g log g + s) where g is guideline count and s is scanned source-file count. Side effects are limited to filesystem reads.
 * @param[in] basePath {string} Absolute project root path.
 * @param[in] contextPath {string} Absolute execution context path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {Record<string, string>} Placeholder-to-string replacement map including active runtime path tokens.
 * @satisfies REQ-002, REQ-103, REQ-106, REQ-107, CTN-011
 */
export function buildPromptReplacementPaths(
  basePath: string,
  contextPath: string,
  config: UseReqConfig,
): Record<string, string> {
  const runtimePathContext = buildRuntimePathContext(basePath, contextPath, config);
  const runtimePathFacts = buildRuntimePathFacts(runtimePathContext);
  const detectedLanguages = detectSourceGuidelineLanguages(basePath, SRC_DIR);
  const guidelineEntries = fs.existsSync(runtimePathContext.guidelinesPath)
    ? fs.readdirSync(runtimePathContext.guidelinesPath)
        .filter((entry) => !entry.startsWith("."))
        .filter((entry) => {
          const mappedLanguages = GUIDELINE_FILE_LANGUAGES[entry];
          if (!mappedLanguages) {
            return true;
          }
          if (detectedLanguages.size > 0) {
            return mappedLanguages.some((language) => detectedLanguages.has(language));
          }
          return mappedLanguages.some(
            (language) => config["static-check"][language]?.enabled === "enable",
          );
        })
        .map((entry) => formatRuntimePathForDisplay(path.join(runtimePathContext.guidelinesPath, entry)))
        .sort((left, right) => left.localeCompare(right))
    : [];
  const guidelinesValue = guidelineEntries.length > 0
    ? guidelineEntries.map((entry) => `\`${entry}\``).join(", ")
    : `\`${runtimePathFacts.guidelines_path}\``;

  return {
    "%%GUIDELINES_FILES%%": guidelinesValue,
    "%%GUIDELINES_PATH%%": runtimePathFacts.guidelines_path,
    "%%TEMPLATE_PATH%%": runtimePathFacts.template_path,
    "%%PROJECT_BASE%%": runtimePathFacts.base_path,
    "%%CONTEXT_PATH%%": runtimePathFacts.context_path,
    "%%INSTALLATION_PATH%%": runtimePathFacts.installation_path,
    "%%CONFIG_PATH%%": runtimePathFacts.config_path,
  };
}
