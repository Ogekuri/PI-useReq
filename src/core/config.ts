/**
 * @file
 * @brief Loads, normalizes, and persists the single global pi-usereq configuration.
 * @details Defines the effective configuration schema, the single global-file persistence contract, JSON serialization helpers, and prompt placeholder expansion paths. Runtime is dominated by filesystem reads and writes plus linear normalization over configured entries. Side effects include config-file persistence under `~/.config/pi-usereq/config.json`.
 */

import fs from "node:fs";
import path from "node:path";
import { ReqError } from "./errors.js";
import {
  buildRuntimePathContext,
  buildRuntimePathFacts,
  formatRuntimePathForDisplay,
  getGlobalConfigPath as resolveGlobalConfigPath,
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
 * @details Each record identifies the checker module, optional command or parameter list, the optional `scan-by-dir` flag selecting recursive directory-scan execution over per-file execution, the optional `scan-by-crate` flag selecting single crate-level execution over per-file execution, and the optional `scan-by-config` flag selecting project config-file scan execution over every other dispatch mode used during per-language static analysis dispatch. The interface is type-only and has no runtime cost.
 * @satisfies REQ-694, REQ-849, REQ-869
 */
export interface StaticCheckEntry {
  module: string;
  cmd?: string;
  params?: string[];
  "scan-by-dir"?: boolean;
  "scan-by-crate"?: boolean;
  "scan-by-config"?: boolean;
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
 * @brief Defines the effective and persisted pi-usereq configuration schema.
 * @details Captures the single global configuration persisted at `~/.config/pi-usereq/config.json` and shared by every project, including documentation paths, source/test directory selection, context-file injection flags, per-language static-check enablement plus checker configuration, prompt-command worktree settings, enabled startup tools, and notification settings while excluding runtime-derived path metadata. The interface is compile-time only and introduces no runtime side effects.
 * @satisfies CTN-001, CTN-018
 */
export interface UseReqConfig {
  "docs-dir": string;
  "tests-dir": string;
  "src-dir": string[];
  "context-files-requirements": boolean;
  "context-files-references": boolean;
  "context-files-workflow": boolean;
  "static-check": Record<string, StaticCheckLanguageConfig>;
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
 * @brief Defines the canonical supported static-check language order used by default config serialization.
 * @details The array lists every supported user-configurable language exactly once so default config builders and config serializers can emit deterministic per-language records. Access complexity is O(1).
 */
export const DEFAULT_STATIC_CHECK_LANGUAGES = [
  "C",
  "C#",
  "C++",
  "Elixir",
  "Go",
  "Haskell",
  "Java",
  "JavaScript",
  "Kotlin",
  "Lua",
  "Perl",
  "PHP",
  "Python",
  "Ruby",
  "Rust",
  "Scala",
  "Shell",
  "Swift",
  "TypeScript",
  "Zig",
] as const;

/**
 * @brief Defines the default static-check entries per language.
 * @details Seeds the documented default Command checker lists for every canonical supported language while languages omitted from the map default to empty checker lists. Directory-scan-capable shipped checkers (`cppcheck`, `ruff`, `eslint`) default to `scan-by-dir: true`; crate-level shipped checkers (`cargo clippy`, `cargo geiger`, `dotnet build`) default to `scan-by-crate: true`; the shipped `ruff` entry carries `check --output-format concise --no-fix` so persisted fix settings can neither mutate the source nor mask the concise one-line violations, and the shipped `cargo geiger` entry carries `geiger --locked --quiet --output-format GitHubMarkdown --color never` with no shell operator so the original process exit status stays observable; the config-file-scan-capable shipped `tsc` compiler checker defaults to `scan-by-config: true` with the common `["--noEmit", "--pretty", "false"]` params shared by its config-file execution and its batched per-file fallback; every other shipped entry, including the PATH-resolved security checkers `clang-tidy`, `flawfinder`, and `bandit`, defaults to `false`. The shipped checker parameters are fixed: the C and C++ `cppcheck` entries carry `--quiet` plus the single-quoted atomic `--template='{file}:{line}:{column}: {severity}: {message} [{id}]'` and `--template-location='{file}:{line}:{column}: note: {info}'` diagnostic templates, the C and C++ `clang-tidy` entries carry the quoted `--checks="-*,clang-analyzer-*,cert-*"` filter plus `--quiet --use-color=false`, the C and C++ `clang-format` entries carry `--dry-run --Werror --fno-color-diagnostics --ferror-limit=0 --fail-on-incomplete-format`, `flawfinder` carries `--minlevel=3 --error-level=3 --singleline --columns --quiet --dataonly --omittime`, `bandit` carries `-q -r -f custom --msg-template "{abspath}:{line}:{col}: {severity} [{test_id}] (confidence={confidence}) {msg}"`, and the `JavaScript` and `TypeScript` `eslint` entries carry `--format stylish --no-color` while the `JavaScript` language seeds `node --check`. The C# `dotnet` entry carries `build --no-restore --nologo --verbosity quiet --tl:off -p:RunAnalyzers=true -p:GenerateFullPaths=true -clp:NoSummary`, the Java `pmd` entry carries `check --format text --no-progress --rulesets rulesets/java/quickstart.xml --dir`, the Go `staticcheck` entry carries `-f text`, the Ruby `rubocop` entry carries `--format simple --no-color`, the PHP `phpstan` entry carries `analyse --level=5 --error-format=raw --no-progress --no-ansi`, the Swift `swiftlint` entry carries `lint --quiet --reporter xcode`, the Kotlin `detekt` entry carries `--input`, the Scala `scala-cli` entry carries `compile --server=false -O -deprecation -O -unchecked -O -color -O never`, the Lua `luacheck` entry carries `--formatter plain --no-color --codes --no-cache`, the Shell `shellcheck` entry carries `--format=gcc --color=never`, the Perl `perlcritic` entry carries `--verbose "%f:%l:%c: severity=%s [%p] %m\n"`, the Haskell `hlint` entry carries `--no-summary`, the Zig `zig` entry carries `ast-check`, and the Elixir `mix` entry carries `credo suggest --strict --format flycheck`. The new-language entries `pmd`, `staticcheck`, `rubocop`, `phpstan`, `swiftlint`, `detekt`, `scala-cli`, `luacheck`, `shellcheck`, `perlcritic`, `hlint`, `zig`, and `mix` carry no scan flag so REQ-696 dispatches them once per collected file path. Quote-bearing shipped tokens stay shell-balanced: REQ-902 routes vectors whose tokens carry shell control operators, double quotes, or whitespace through system-shell mode, and REQ-910 renders double-quote-bearing and single-quote-bearing tokens verbatim per stored token so the shell strips the protective quotes before the executable observes them. Operator-free shipped vectors such as `cargo clippy` keep direct argv execution per REQ-903. Access complexity is O(1).
 * @satisfies REQ-250, REQ-251, REQ-340, REQ-699, REQ-853, REQ-855, REQ-857, REQ-858, REQ-859, REQ-900, REQ-901, REQ-904, REQ-905, REQ-906, REQ-907, REQ-908, REQ-909, REQ-913, REQ-914, REQ-915, REQ-916, REQ-917, REQ-918, REQ-919, REQ-920, REQ-921, REQ-922, REQ-923, REQ-924, REQ-925, REQ-926
 */
const DEFAULT_STATIC_CHECK_CHECKERS: Record<string, StaticCheckEntry[]> = {
  C: [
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
      params: ["--checks=\"-*,clang-analyzer-*,cert-*\"", "--quiet", "--use-color=false"],
    },
    {
      module: "Command",
      cmd: "flawfinder",
      params: ["--minlevel=3", "--error-level=3", "--singleline", "--columns", "--quiet", "--dataonly", "--omittime"],
    },
  ],
  "C++": [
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
      params: ["--checks=\"-*,clang-analyzer-*,cert-*\"", "--quiet", "--use-color=false"],
    },
    {
      module: "Command",
      cmd: "flawfinder",
      params: ["--minlevel=3", "--error-level=3", "--singleline", "--columns", "--quiet", "--dataonly", "--omittime"],
    },
  ],
  Python: [
    {
      module: "Command",
      cmd: "pyright",
      params: ["--outputjson"],
    },
    {
      module: "Command",
      cmd: "ruff",
      params: ["check", "--output-format", "concise", "--no-fix"],
      "scan-by-dir": true,
    },
    {
      module: "Command",
      cmd: "bandit",
      params: ["-q", "-r", "-f", "custom", "--msg-template", "\"{abspath}:{line}:{col}: {severity} [{test_id}] (confidence={confidence}) {msg}\""],
    },
  ],
  JavaScript: [
    {
      module: "Command",
      cmd: "node",
      params: ["--check"],
    },
    {
      module: "Command",
      cmd: "eslint",
      params: ["--format", "stylish", "--no-color"],
      "scan-by-dir": true,
    },
  ],
  TypeScript: [
    {
      module: "Command",
      cmd: "eslint",
      params: ["--format", "stylish", "--no-color"],
      "scan-by-dir": true,
    },
    {
      module: "Command",
      cmd: "tsc",
      params: ["--noEmit", "--pretty", "false"],
      "scan-by-config": true,
    },
  ],
  Rust: [
    {
      module: "Command",
      cmd: "cargo",
      params: ["clippy", "--quiet", "--color", "never", "--message-format=short", "--", "-D", "warnings"],
      "scan-by-crate": true,
    },
    {
      module: "Command",
      cmd: "cargo",
      params: ["geiger", "--locked", "--quiet", "--output-format", "GitHubMarkdown", "--color", "never"],
      "scan-by-crate": true,
    },
  ],
  "C#": [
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
  ],
  Elixir: [
    {
      module: "Command",
      cmd: "mix",
      params: ["credo", "suggest", "--strict", "--format", "flycheck"],
    },
  ],
  Go: [
    {
      module: "Command",
      cmd: "staticcheck",
      params: ["-f", "text"],
    },
  ],
  Haskell: [
    {
      module: "Command",
      cmd: "hlint",
      params: ["--no-summary"],
    },
  ],
  Java: [
    {
      module: "Command",
      cmd: "pmd",
      params: ["check", "--format", "text", "--no-progress", "--rulesets", "rulesets/java/quickstart.xml", "--dir"],
    },
  ],
  Kotlin: [
    {
      module: "Command",
      cmd: "detekt",
      params: ["--input"],
    },
  ],
  Lua: [
    {
      module: "Command",
      cmd: "luacheck",
      params: ["--formatter", "plain", "--no-color", "--codes", "--no-cache"],
    },
  ],
  Perl: [
    {
      module: "Command",
      cmd: "perlcritic",
      params: ["--verbose", "%f:%l:%c: severity=%s [%p] %m\\n"],
    },
  ],
  PHP: [
    {
      module: "Command",
      cmd: "phpstan",
      params: ["analyse", "--level=5", "--error-format=raw", "--no-progress", "--no-ansi"],
    },
  ],
  Ruby: [
    {
      module: "Command",
      cmd: "rubocop",
      params: ["--format", "simple", "--no-color"],
    },
  ],
  Scala: [
    {
      module: "Command",
      cmd: "scala-cli",
      params: ["compile", "--server=false", "-O", "-deprecation", "-O", "-unchecked", "-O", "-color", "-O", "never"],
    },
  ],
  Shell: [
    {
      module: "Command",
      cmd: "shellcheck",
      params: ["--format=gcc", "--color=never"],
    },
  ],
  Swift: [
    {
      module: "Command",
      cmd: "swiftlint",
      params: ["lint", "--quiet", "--reporter", "xcode"],
    },
  ],
  Zig: [
    {
      module: "Command",
      cmd: "zig",
      params: ["ast-check"],
    },
  ],
};

/**
 * @brief Clones one static-check entry into its persisted shape.
 * @details Copies only the stable module, cmd, params, `scan-by-dir`, `scan-by-crate`, and `scan-by-config` fields so runtime-only or unknown metadata never leaks into persisted configuration payloads. Runtime is O(p) in parameter count. No external state is mutated.
 * @param[in] entry {StaticCheckEntry} Source static-check entry.
 * @return {StaticCheckEntry} Persistable static-check entry clone.
 */
function cloneStaticCheckEntry(entry: StaticCheckEntry): StaticCheckEntry {
  const params = Array.isArray(entry.params)
    ? entry.params.map((value) => String(value)).filter((value) => value.trim().length > 0)
    : [];
  return {
    module: String(entry.module ?? ""),
    ...(typeof entry.cmd === "string" && entry.cmd.trim() ? { cmd: entry.cmd.trim() } : {}),
    ...(params.length > 0 ? { params } : {}),
    ...(typeof entry["scan-by-dir"] === "boolean" ? { "scan-by-dir": entry["scan-by-dir"] } : {}),
    ...(typeof entry["scan-by-crate"] === "boolean" ? { "scan-by-crate": entry["scan-by-crate"] } : {}),
    ...(typeof entry["scan-by-config"] === "boolean" ? { "scan-by-config": entry["scan-by-config"] } : {}),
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
 * @brief Returns the documented default static-check configuration.
 * @details Emits one per-language object for every supported language, coupling the documented Command checker entries with the derived enable flag (`enable` when the checker list is non-empty, otherwise `disable`) so defaults, persisted normalization, and reset actions share one source. Runtime is O(l + c). No external state is mutated.
 * @return {Record<string, StaticCheckLanguageConfig>} Fresh default per-language static-check config.
 * @satisfies REQ-249, REQ-250, REQ-251, REQ-316, REQ-853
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
 * @brief Computes the cross-project global config file path.
 * @details Resolves `~/.config/pi-usereq/config.json` through the shared runtime path helper so CLI and extension code use one canonical global persistence location. Time complexity is O(1). No I/O side effects occur.
 * @return {string} Absolute global config file path.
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
 * @brief Normalizes one raw persisted global configuration payload into the effective configuration.
 * @details Normalizes directory, context-file, static-check, tool, git, debug, and notification fields from the supplied payload, resolves effective worktree disablement when automatic git commit is off, and disables Pushover until both credentials are populated; every absent or invalid field resolves to its documented default, so an empty payload yields the default configuration. Runtime is O(l + c + p). No external state is mutated.
 * @param[in] data {Record<string, unknown>} Raw persisted global configuration payload.
 * @return {UseReqConfig} Normalized effective configuration.
 * @satisfies CTN-013, CTN-019, REQ-066, REQ-104, REQ-137, REQ-146, REQ-163, REQ-174, REQ-178, REQ-184, REQ-185, REQ-196, REQ-204, REQ-205, REQ-212, REQ-215, REQ-234, REQ-235, REQ-236, REQ-237, REQ-238, REQ-239, REQ-249, REQ-254, REQ-277, REQ-315, REQ-316, REQ-328, REQ-413, REQ-414, REQ-426
 */
function normalizeGlobalConfigPayload(data: Record<string, unknown>): UseReqConfig {
  const autoGitCommit = normalizeAutoGitCommit(data.AUTO_GIT_COMMIT);
  const pushoverUserKey = normalizePiNotifyPushoverCredential(data["notify-pushover-user-key"]);
  const pushoverApiToken = normalizePiNotifyPushoverCredential(data["notify-pushover-api-token"]);
  const pushoverEnabled = data["notify-pushover-enabled"] === true
    && hasPiNotifyPushoverCredentials({
      "notify-pushover-user-key": pushoverUserKey,
      "notify-pushover-api-token": pushoverApiToken,
    });
  const srcDir = normalizePersistedDirArray(data["src-dir"]);
  return {
    "docs-dir": normalizePersistedDir(data["docs-dir"]) || DEFAULT_DOCS_DIR,
    "tests-dir": normalizePersistedDir(data["tests-dir"]) || DEFAULT_TESTS_DIR,
    "src-dir": srcDir.length > 0 ? srcDir : [...DEFAULT_SRC_DIRS],
    "context-files-requirements": normalizeContextFilesFlag(data["context-files-requirements"]),
    "context-files-references": normalizeContextFilesFlag(data["context-files-references"]),
    "context-files-workflow": normalizeContextFilesFlag(data["context-files-workflow"]),
    "static-check": normalizeStaticCheckConfig(data["static-check"]),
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
 * @details Normalizes an empty payload, so every field resolves to its documented default including `docs-dir=usereq/docs`, `tests-dir=tests`, `src-dir=["src"]`, and the derived static-check enable flags. Time complexity is O(l + c). No filesystem side effects occur.
 * @param[in] _projectBase {string} Unused; the global configuration is project-independent and the parameter is retained for call-site shape.
 * @return {UseReqConfig} Fresh default effective configuration object.
 * @satisfies CTN-001, CTN-012, CTN-013, CTN-018, CTN-019, REQ-066, REQ-137, REQ-146, REQ-163, REQ-174, REQ-178, REQ-184, REQ-185, REQ-196, REQ-204, REQ-205, REQ-212, REQ-236, REQ-237, REQ-238, REQ-239, REQ-249, REQ-250, REQ-251, REQ-277, REQ-315, REQ-316, REQ-328, REQ-413, REQ-414, REQ-853
 */
export function getDefaultConfig(_projectBase: string): UseReqConfig {
  return normalizeGlobalConfigPayload({});
}

/**
 * @brief Normalizes one raw checker-entry array from persisted config.
 * @details Accepts only object entries with a non-empty module string, trims optional command text, filters blank params, preserves explicit persisted `scan-by-dir`, `scan-by-crate`, and `scan-by-config` booleans, defaults absent `scan-by-dir` flags to `true` for directory-scan-capable commands (`cppcheck`, `ruff`, `eslint`, `gosec`), defaults absent `scan-by-crate` flags to `true` for the crate-level-capable commands (`cargo`, `dotnet`), defaults absent `scan-by-config` flags to `true` for the config-file-scan-capable command (`tsc`), defaults all three to FALSE otherwise, and drops malformed records without applying any legacy schema migrations. Runtime is O(c + p). No external state is mutated.
 * @param[in] value {unknown} Candidate persisted checker array.
 * @return {StaticCheckEntry[]} Normalized checker-entry vector.
 * @satisfies REQ-694, REQ-695, REQ-849, REQ-850, REQ-869, REQ-870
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
 * @brief Loads and sanitizes the persisted global configuration.
 * @details Returns defaults when `~/.config/pi-usereq/config.json` is absent. Otherwise parses the global JSON payload and normalizes directory, context-file, static-check, tool, git, debug, and notification fields. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @return {UseReqConfig} Sanitized global configuration.
 * @throws {ReqError} Throws with exit code `11` when the global file contains invalid JSON or a non-object payload.
 * @satisfies CTN-001, CTN-013, CTN-018, CTN-019, REQ-104, REQ-249, REQ-254, REQ-277, REQ-328, REQ-413, REQ-414, REQ-426
 */
function loadGlobalConfig(): UseReqConfig {
  return normalizeGlobalConfigPayload(readConfigPayload(getGlobalConfigPath()) ?? {});
}

/**
 * @brief Loads and sanitizes the effective global configuration.
 * @details Loads the global configuration from `~/.config/pi-usereq/config.json` and returns its sanitized payload; no project-local configuration source is consulted. Runtime is O(n) in config size. Side effects are limited to filesystem reads.
 * @param[in] _projectBase {string} Unused; the global configuration is project-independent and the parameter is retained for call-site shape.
 * @return {UseReqConfig} Sanitized effective configuration.
 * @throws {ReqError} Throws with exit code `11` when the global file contains invalid JSON or a non-object payload.
 * @satisfies CTN-001, CTN-012, CTN-013, CTN-018, CTN-019
 */
export function loadConfig(_projectBase: string): UseReqConfig {
  return loadGlobalConfig();
}

/**
 * @brief Builds the persisted global configuration payload.
 * @details Copies every schema key into a fresh object in persisted-key order, normalizes directory fields into trailing-slash-free relative form, persists each static-check language with both its normalized enable flag and its checker list, forces persisted worktree disablement when automatic git commit is disabled, and forces persisted Pushover disablement until both credentials are populated. Runtime is O(n) in config size. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective configuration object.
 * @return {UseReqConfig} Persistable global configuration payload.
 * @satisfies CTN-001, CTN-012, CTN-013, CTN-018, CTN-019, REQ-104, REQ-137, REQ-146, REQ-163, REQ-174, REQ-178, REQ-184, REQ-196, REQ-204, REQ-205, REQ-212, REQ-234, REQ-236, REQ-238, REQ-239, REQ-249, REQ-254, REQ-277, REQ-315, REQ-316, REQ-328, REQ-413, REQ-414, REQ-426
 */
function buildPersistedGlobalConfig(config: UseReqConfig): UseReqConfig {
  const autoGitCommit = normalizeAutoGitCommit(config.AUTO_GIT_COMMIT);
  const normalizedSrcDir = config["src-dir"]
    .map((entry) => normalizeRelativeDirContract(entry))
    .filter((entry) => entry !== "");
  return {
    "docs-dir": normalizeRelativeDirContract(config["docs-dir"]) || DEFAULT_DOCS_DIR,
    "tests-dir": normalizeRelativeDirContract(config["tests-dir"]) || DEFAULT_TESTS_DIR,
    "src-dir": normalizedSrcDir.length > 0 ? normalizedSrcDir : [...DEFAULT_SRC_DIRS],
    "context-files-requirements": normalizeContextFilesFlag(config["context-files-requirements"]),
    "context-files-references": normalizeContextFilesFlag(config["context-files-references"]),
    "context-files-workflow": normalizeContextFilesFlag(config["context-files-workflow"]),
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
 * @brief Builds the persisted global configuration payload for external writers.
 * @details Exposes the same complete projection used by `saveGlobalConfig(...)` so additive CLI persistence layers can write an identical global JSON payload through their own atomic-write path without duplicating the schema mapping. Runtime is O(n) in config size. No external state is mutated.
 * @param[in] config {UseReqConfig} Effective configuration object.
 * @return {Record<string, unknown>} Persistable global configuration payload.
 * @satisfies CTN-001, REQ-533, REQ-561
 */
export function getPersistedGlobalConfigPayload(config: UseReqConfig): Record<string, unknown> {
  return { ...buildPersistedGlobalConfig(config) };
}

/**
 * @brief Persists the configuration to the global config file.
 * @details Serializes every schema field into `~/.config/pi-usereq/config.json` with normalized JSON formatting; no project-local configuration file is ever written. Runtime is O(n) in serialized config size. Side effects include directory creation and file overwrite.
 * @param[in] config {UseReqConfig} Effective configuration object to persist.
 * @return {void} No return value.
 * @satisfies CTN-001, CTN-012, CTN-018, REQ-104, REQ-137, REQ-146, REQ-315
 */
export function saveGlobalConfig(config: UseReqConfig): void {
  writeConfigFile(getGlobalConfigPath(), buildPersistedGlobalConfig(config));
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
 * @satisfies REQ-835, REQ-836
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
 * @brief Persists the global configuration while pruning default-equal tool and static-check entries.
 * @details Projects the effective configuration into the global payload, deletes the `enabled-tools` entry when the normalized effective enabled-tool set equals the default-enabled set, deletes every `static-check` entry equal to its documented default, and writes the global file with the pruning result so absence re-selects the documented defaults on later loads while every other persisted key is preserved. Runtime is O(n) in config size. Side effects include one global configuration write.
 * @param[in] config {UseReqConfig} Effective configuration object to persist.
 * @return {void} No return value.
 * @satisfies CTN-001, REQ-831, REQ-832, REQ-833, REQ-834, REQ-835, REQ-836
 */
export function saveConfigWithDefaultPruning(config: UseReqConfig): void {
  const defaultConfig = getDefaultConfig("");
  const globalPayload = getPersistedGlobalConfigPayload(config);
  const enabledTools = normalizeEnabledPiUsereqTools(config["enabled-tools"]);
  const enabledToolsMatchDefault = enabledTools.length === PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES.length
    && enabledTools.every((toolName) => (PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES as readonly string[]).includes(toolName));
  if (enabledToolsMatchDefault) {
    delete globalPayload["enabled-tools"];
  }
  pruneStaticCheckDefaultsFromPayload(globalPayload, getPersistedGlobalConfigPayload(defaultConfig));
  writeConfigFile(getGlobalConfigPath(), globalPayload);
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
