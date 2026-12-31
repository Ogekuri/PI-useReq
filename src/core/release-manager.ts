/**
 * @file
 * @brief Implements GAlias-compatible version verification, version updates, changelog generation, and release orchestration.
 * @details Ports GAlias `ver`, `chver`, internal `changelog`, `release` (`patch`/`minor`/`major` with optional `dev`/`develop`/`--dev`/`--develop`, `--include-patch`, and `--resume`), `pre_release_check`, and `build_script` hooks directly into TypeScript with zero extra runtime dependencies and zero reliance on `.galias.conf`. All repository configuration is read exclusively from `.usereq.conf` (`UseReqLocalConfig`). Runtime is dominated by git subprocesses and linear scans over tracked version files and commit history. Side effects include filesystem writes and git history/tag/remote mutations during `chver` and `release` executions.
 * @satisfies DES-080, REQ-1129, REQ-1130, REQ-1132, REQ-1133, REQ-1134, REQ-1135, REQ-1136, REQ-1137, REQ-1138, REQ-1139, REQ-1140, REQ-1141, REQ-1142
 */

import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { UseReqLocalConfig, VersionRule } from "./config.js";
import { ReqError } from "./errors.js";

/**
 * @brief Represents release-flow precondition, argument, hook, or orchestration failures.
 * @details Extends `ReqError` with exit code `1` so CLI, slash-command, and agent-tool layers propagate deterministic failure diagnostics.
 * @satisfies DES-080, REQ-1137, REQ-1138, REQ-1140
 */
export class ReleaseError extends ReqError {
  /**
   * @brief Constructs a `ReleaseError` with an English diagnostic message.
   * @param[in] message {string} Human-readable failure diagnostic.
   * @param[in] exitCode {number} Non-zero exit code (defaults to `1`).
   */
  constructor(message: string, exitCode = 1) {
    super(message, exitCode);
    this.name = "ReleaseError";
  }
}

/**
 * @brief Represents deterministic failures while resolving semantic versions from repository files.
 * @details Extends `ReqError` with exit code `1` for zero-file patterns, invalid regexes, zero matches, and cross-file version mismatches.
 * @satisfies DES-080, REQ-1134
 */
export class VersionDetectionError extends ReqError {
  /**
   * @brief Constructs a `VersionDetectionError` with an English diagnostic message.
   * @param[in] message {string} Human-readable failure diagnostic.
   * @param[in] exitCode {number} Non-zero exit code (defaults to `1`).
   */
  constructor(message: string, exitCode = 1) {
    super(message, exitCode);
    this.name = "VersionDetectionError";
  }
}

/**
 * @brief Supported semantic-version bump levels for release workflows.
 * @satisfies REQ-1139
 */
export type ReleaseLevel = "patch" | "minor" | "major";

/**
 * @brief Options accepted by `runVer(...)`.
 * @satisfies REQ-1134
 */
export interface VerCommandOptions {
  verbose?: boolean;
  debug?: boolean;
}

/**
 * @brief Result returned by `runVer(...)`.
 * @satisfies REQ-1134
 */
export interface VerCommandResult {
  version: string;
  output: string;
}

/**
 * @brief Result returned by `runChver(...)`.
 * @satisfies REQ-1135
 */
export interface ChverCommandResult {
  previousVersion: string;
  version: string;
  changed: boolean;
  action?: "Upgrade" | "Downgrade";
  updatedFiles: string[];
  output: string;
}

/**
 * @brief Options accepted by `generateChangelogDocument(...)`.
 * @satisfies REQ-1136
 */
export interface ChangelogOptions {
  includePatch?: boolean;
  disableHistory?: boolean;
}

/**
 * @brief Options accepted by `runRelease(...)`.
 * @satisfies REQ-1137, REQ-1139, REQ-1141, REQ-1142
 */
export interface ReleaseCommandOptions {
  level?: ReleaseLevel;
  dev?: boolean;
  includePatch?: boolean;
  resume?: boolean;
}

/**
 * @brief Result returned by `runRelease(...)`.
 * @satisfies REQ-1139, REQ-1141, REQ-1142
 */
export interface ReleaseCommandResult {
  mode: "release" | "resume";
  level: ReleaseLevel;
  version: string;
  dev: boolean;
  published: boolean;
  output: string;
}

interface TagInfo {
  name: string;
  isoDate: string;
  objectName: string;
}

interface VersionRuleContext {
  pattern: string;
  expression: string;
  compiledRegex: RegExp;
  files: string[];
  relativeMap: Map<string, string>;
}

const VERSION_CLEANUP_PATTERNS: readonly RegExp[] = [
  /(^|\/)\.git(\/|$)/,
  /(^|\/)\.vscode(\/|$)/,
  /(^|\/)tmp(\/|$)/,
  /(^|\/)temp(\/|$)/,
  /(^|\/)\.cache(\/|$)/,
  /(^|\/)\.pytest_cache(\/|$)/,
  /(^|\/)node_modules\/\.cache(\/|$)/,
];

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)$/;
const SEMVER_TAG_RE = /^v(\d+)\.(\d+)\.(\d+)$/;
const WIP_MESSAGE_RE = /^wip: work in progress\.$/;
const CONVENTIONAL_RE = /^(new|fix|change|implement|refactor|docs|style|revert|misc|cover)(?:\(([^)\r\n]+)\))?(!)?:\s+([\s\S]+)$/i;
const RELEASE_MARKER_RE = /^\s*(?:release version:\s+|release:\s+release version\s+)(\d+\.\d+\.\d+)\s*$/i;

const TAG_FIELD_DELIM = "\x1f";
const LOG_RECORD_DELIM = "\x1e";

const SECTION_EMOJI: Record<string, string> = {
  Features: "⛰️",
  Implementations: "🏗️",
  "Bug Fixes": "🐛",
  Changes: "🚜",
  Refactor: "✨",
  Documentation: "📚",
  Styling: "🎨",
  "Miscellaneous Tasks": "⚙️",
  Revert: "◀️",
  "Cover Requirements": "🎯",
};

const CHANGELOG_SECTION_ORDER: readonly string[] = [
  "Features",
  "Implementations",
  "Bug Fixes",
  "Changes",
  "Cover Requirements",
  "Refactor",
  "Documentation",
  "Styling",
  "Miscellaneous Tasks",
  "Revert",
];

const CONVENTIONAL_TYPE_TO_SECTION: Record<string, string> = {
  new: "Features",
  implement: "Implementations",
  fix: "Bug Fixes",
  change: "Changes",
  cover: "Cover Requirements",
  refactor: "Refactor",
  docs: "Documentation",
  style: "Styling",
  revert: "Revert",
  misc: "Miscellaneous Tasks",
};

/**
 * @brief Tokenizes one command line into argv tokens using POSIX shlex rules without invoking a shell.
 * @details Handles single-quoted literal strings, double-quoted strings with `\"`, `\\`, `\$`, and `` \` `` escapes, unquoted backslash escapes, and whitespace boundaries. Rejects unclosed quotes, trailing unescaped backslashes, and empty command strings fail-closed. Runtime is O(n) in command length. No external state is mutated.
 * @param[in] commandLine {string} Raw command line string.
 * @param[in] configKey {string} Configuration key or context label used in error diagnostics.
 * @return {string[]} Non-empty argv token array.
 * @throws {ReleaseError} Throws on malformed quoting, trailing backslash, or empty command.
 * @satisfies REQ-1137, REQ-1140
 */
export function tokenizeReleaseScript(commandLine: string, configKey: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let hasToken = false;
  let quote: "'" | '"' | undefined;

  for (let index = 0; index < commandLine.length; index += 1) {
    const ch = commandLine[index]!;
    if (quote === "'") {
      if (ch === "'") {
        quote = undefined;
      } else {
        current += ch;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === '"') {
        quote = undefined;
        continue;
      }
      if (ch === "\\") {
        if (index + 1 >= commandLine.length) {
          throw new ReleaseError(`Configured ${configKey} command is invalid: No escaped character.`);
        }
        const next = commandLine[index + 1]!;
        if (next === '"' || next === "\\" || next === "$" || next === "`") {
          current += next;
          index += 1;
        } else {
          current += ch;
        }
        continue;
      }
      current += ch;
      continue;
    }
    if (ch === "\\") {
      if (index + 1 >= commandLine.length) {
        throw new ReleaseError(`Configured ${configKey} command is invalid: No escaped character.`);
      }
      current += commandLine[index + 1]!;
      hasToken = true;
      index += 1;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      hasToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = "";
        hasToken = false;
      }
      continue;
    }
    current += ch;
    hasToken = true;
  }

  if (quote !== undefined) {
    throw new ReleaseError(`Configured ${configKey} command is invalid: No closing quotation.`);
  }
  if (hasToken) {
    tokens.push(current);
  }
  if (tokens.length === 0) {
    throw new ReleaseError(`Configured ${configKey} command is empty.`);
  }
  return tokens;
}

/**
 * @brief Resolves a configured release script key (`pre_release_check` or `build_script`) into an argv array or `null` when empty.
 * @details Treats empty or whitespace-only values as unconfigured (skipping the hook cleanly); tokenizes non-empty values using `tokenizeReleaseScript(...)`. Runtime is O(n). No external state is mutated.
 * @param[in] config {UseReqLocalConfig} Local repository configuration.
 * @param[in] configKey {"pre_release_check" | "build_script"} Hook configuration key.
 * @return {string[] | null} Tokenized argv array or `null` when unconfigured.
 * @throws {ReleaseError} Throws when a non-empty command string has malformed quoting.
 * @satisfies REQ-1137, REQ-1140
 */
function resolveReleaseScriptArgv(
  config: UseReqLocalConfig,
  configKey: "pre_release_check" | "build_script",
): string[] | null {
  const raw = config[configKey];
  const commandLine = typeof raw === "string" ? raw.trim() : "";
  if (!commandLine) {
    return null;
  }
  return tokenizeReleaseScript(commandLine, configKey);
}

/**
 * @brief Normalizes a `ver_rules` pattern to GAlias gitignore(5) matching form.
 * @details Strips surrounding blanks, removes leading `./`, and anchors patterns containing `/` to repository root by prepending `/` when absent. Backslash escapes are preserved verbatim. Runtime is O(n). No external state is mutated.
 * @param[in] pattern {string} Raw pattern string.
 * @return {string} Normalized pattern string or empty string when blank.
 * @satisfies REQ-1133
 */
export function normalizeVersionRulePattern(pattern: string): string {
  const trimmed = (pattern ?? "").trim();
  if (!trimmed) {
    return "";
  }
  let normalized = trimmed.startsWith("./") ? trimmed.slice(2) : trimmed;
  if (normalized.includes("/") && !normalized.startsWith("/")) {
    normalized = `/${normalized}`;
  }
  return normalized;
}

/**
 * @brief Splits a raw `ver_rules` pattern into negation flag and base pattern.
 * @details Recognizes an unescaped leading `!` as a gitignore(5) exclusion rule; `\!` starts with `\` so it stays a positive literal pattern. Runtime is O(1).
 * @param[in] pattern {string} Raw pattern string.
 * @return {{ negated: boolean; base: string }} Negation flag and remaining pattern text.
 * @satisfies REQ-1133
 */
function splitNegationPattern(pattern: string): { negated: boolean; base: string } {
  if (pattern.startsWith("!")) {
    return { negated: true, base: pattern.slice(1) };
  }
  return { negated: false, base: pattern };
}

/**
 * @brief Escapes one literal character for RegExp construction.
 * @param[in] ch {string} Single character.
 * @return {string} RegExp-escaped string.
 */
function escapeRegexChar(ch: string): string {
  return ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * @brief Compiles a normalized gitignore(5) pattern into a JavaScript `RegExp`.
 * @details Supports root-anchored patterns (leading `/`), unanchored arbitrary-depth patterns (no `/`), directory-only patterns (trailing `/`), double-star globstars, `*`, `?`, `[...]` character classes (with `[!...]`/`[^...]` negation), and `\` character escapes. Runtime is O(n) in pattern length. No external state is mutated.
 * @param[in] normalizedPattern {string} Pattern normalized by `normalizeVersionRulePattern(...)`.
 * @return {RegExp} Compiled POSIX-path matcher.
 * @satisfies REQ-1133
 */
export function compileGitignorePattern(normalizedPattern: string): RegExp {
  let pattern = normalizedPattern;
  let anchored = false;
  if (pattern.startsWith("/")) {
    anchored = true;
    pattern = pattern.slice(1);
  }

  let directoryOnly = false;
  if (pattern.endsWith("/") && !pattern.endsWith("\\/")) {
    directoryOnly = true;
    pattern = pattern.slice(0, -1);
  }

  let regexBody = "";
  let index = 0;
  while (index < pattern.length) {
    const ch = pattern[index]!;
    if (ch === "\\") {
      if (index + 1 < pattern.length) {
        regexBody += escapeRegexChar(pattern[index + 1]!);
        index += 2;
      } else {
        regexBody += "\\\\";
        index += 1;
      }
      continue;
    }
    if (ch === "*") {
      if (pattern[index + 1] === "*") {
        const atSegmentStart = index === 0 || pattern[index - 1] === "/";
        const followedBySlash = pattern[index + 2] === "/";
        const atEnd = index + 2 === pattern.length;
        if (atSegmentStart && followedBySlash) {
          regexBody += "(?:.*/)?";
          index += 3;
          continue;
        }
        if (atSegmentStart && atEnd) {
          regexBody += ".*";
          index += 2;
          continue;
        }
        regexBody += ".*";
        index += 2;
        continue;
      }
      regexBody += "[^/]*";
      index += 1;
      continue;
    }
    if (ch === "?") {
      regexBody += "[^/]";
      index += 1;
      continue;
    }
    if (ch === "[") {
      let end = index + 1;
      if (end < pattern.length && (pattern[end] === "!" || pattern[end] === "^")) {
        end += 1;
      }
      if (end < pattern.length && pattern[end] === "]") {
        end += 1;
      }
      while (end < pattern.length && pattern[end] !== "]") {
        if (pattern[end] === "\\" && end + 1 < pattern.length) {
          end += 2;
        } else {
          end += 1;
        }
      }
      if (end >= pattern.length) {
        regexBody += "\\[";
        index += 1;
        continue;
      }
      let content = pattern.slice(index + 1, end);
      if (content.startsWith("!")) {
        content = `^${content.slice(1)}`;
      }
      regexBody += `[${content}]`;
      index = end + 1;
      continue;
    }
    regexBody += escapeRegexChar(ch);
    index += 1;
  }

  const prefix = anchored ? "^" : "(?:^|/)";
  const suffix = directoryOnly ? "/.*$" : "(?:/.*)?$";
  return new RegExp(`${prefix}${regexBody}${suffix}`);
}

/**
 * @brief Evaluates whether one repository-relative POSIX path matches a normalized gitignore(5) pattern.
 * @details Compiles the pattern via `compileGitignorePattern(...)` and tests the slash-normalized path. Runtime is O(n) in path length. No external state is mutated.
 * @param[in] normalizedPattern {string} Normalized gitignore(5) pattern.
 * @param[in] relativePath {string} Repository-relative POSIX path without leading `./`.
 * @return {boolean} `true` when the path matches.
 * @satisfies REQ-1133
 */
export function matchGitignorePattern(normalizedPattern: string, relativePath: string): boolean {
  if (!normalizedPattern) {
    return false;
  }
  const cleanRel = relativePath.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "");
  return compileGitignorePattern(normalizedPattern).test(cleanRel);
}

/**
 * @brief Parses a strict `<major>.<minor>.<patch>` semver string.
 * @param[in] text {string} Candidate semver string.
 * @return {[number, number, number] | null} Numeric tuple or `null`.
 */
function parseSemverTuple(text: string): [number, number, number] | null {
  const match = SEMVER_RE.exec((text ?? "").trim());
  if (!match) {
    return null;
  }
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * @brief Compares two semantic-version tuples numerically.
 * @param[in] left {[number, number, number]} Left version tuple.
 * @param[in] right {[number, number, number]} Right version tuple.
 * @return {number} Negative, zero, or positive ordering result.
 */
function compareSemverTuples(
  left: [number, number, number],
  right: [number, number, number],
): number {
  for (let index = 0; index < 3; index += 1) {
    if (left[index]! !== right[index]!) {
      return left[index]! - right[index]!;
    }
  }
  return 0;
}

/**
 * @brief Executes a subprocess without a shell and captures UTF-8 stdout/stderr.
 * @param[in] argv {readonly string[]} Executable and arguments.
 * @param[in] cwd {string} Working directory.
 * @param[in] input {string | undefined} Optional UTF-8 stdin payload.
 * @return {SpawnSyncReturns<string>} Subprocess execution result.
 */
function execSubprocess(
  argv: readonly string[],
  cwd: string,
  input?: string,
): SpawnSyncReturns<string> {
  return spawnSync(argv[0]!, argv.slice(1), {
    cwd,
    encoding: "utf8",
    shell: false,
    ...(input !== undefined ? { input } : {}),
  });
}

/**
 * @brief Executes a git command and throws an `Error` on non-zero exit when `check` is enabled.
 * @param[in] args {readonly string[]} Git subcommand arguments.
 * @param[in] cwd {string} Repository root working directory.
 * @param[in] options {{ check?: boolean; input?: string }} Execution options.
 * @return {{ status: number; stdout: string; stderr: string }} Captured outputs and exit status.
 * @throws {Error} Throws on spawn failure or non-zero exit when `check !== false`.
 */
function runGit(
  args: readonly string[],
  cwd: string,
  options: { check?: boolean; input?: string } = {},
): { status: number; stdout: string; stderr: string } {
  const result = execSubprocess(["git", ...args], cwd, options.input);
  const check = options.check !== false;
  if (result.error) {
    if (check) {
      throw new Error(`Unable to run git ${args.join(" ")}: ${result.error.message}`);
    }
    return { status: 1, stdout: result.stdout ?? "", stderr: result.error.message };
  }
  const status = result.status ?? 1;
  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  if (check && status !== 0) {
    const detail = stderr.trim() || stdout.trim() || `Command 'git ${args.join(" ")}' failed with exit code ${status}`;
    throw new Error(detail);
  }
  return { status, stdout, stderr };
}

/**
 * @brief Executes a git command and returns trimmed stdout text.
 * @param[in] args {readonly string[]} Git subcommand arguments.
 * @param[in] cwd {string} Repository root working directory.
 * @param[in] check {boolean} Whether non-zero exit throws (defaults to `true`).
 * @return {string} Trimmed stdout text.
 */
function runGitText(args: readonly string[], cwd: string, check = true): string {
  return runGit(args, cwd, { check }).stdout.trim();
}

/**
 * @brief Tests whether a relative path is excluded by GAlias hardcoded cleanup regexes.
 * @param[in] relativePath {string} Normalized repository-relative POSIX path.
 * @return {boolean} `true` when excluded.
 * @satisfies REQ-1133
 */
function isVersionPathExcluded(relativePath: string): boolean {
  return VERSION_CLEANUP_PATTERNS.some((regex) => regex.test(relativePath));
}

/**
 * @brief Builds a deduplicated repository file inventory from `git ls-files`.
 * @details Executes `git ls-files` from `repoRoot`, filters hardcoded cleanup directories, verifies file existence, and deduplicates by resolved real path. Runtime is O(F).
 * @param[in] repoRoot {string} Absolute git repository root.
 * @return {Array<{ absPath: string; relPath: string }>} Ordered tracked file entries.
 * @throws {VersionDetectionError} Throws when `git ls-files` fails.
 * @satisfies REQ-1133
 */
function buildVersionFileInventory(repoRoot: string): Array<{ absPath: string; relPath: string }> {
  let trackedFilesOutput: string;
  try {
    trackedFilesOutput = runGit(["ls-files"], repoRoot, { check: true }).stdout;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new VersionDetectionError(`Unable to list repository files with git ls-files: ${message}`);
  }
  const inventory: Array<{ absPath: string; relPath: string }> = [];
  const seen = new Set<string>();
  for (const rawLine of trackedFilesOutput.split(/\r?\n/)) {
    const normalizedRel = rawLine.replace(/\\/g, "/").trim().replace(/^\.\//, "");
    if (!normalizedRel || isVersionPathExcluded(normalizedRel)) {
      continue;
    }
    const absPath = path.join(repoRoot, normalizedRel);
    let stat: fs.Stats;
    try {
      stat = fs.statSync(absPath);
    } catch {
      continue;
    }
    if (!stat.isFile()) {
      continue;
    }
    let resolved: string;
    try {
      resolved = fs.realpathSync(absPath);
    } catch {
      resolved = path.resolve(absPath);
    }
    if (seen.has(resolved)) {
      continue;
    }
    seen.add(resolved);
    inventory.push({ absPath, relPath: normalizedRel });
  }
  return inventory;
}

/**
 * @brief Prepares compiled rule contexts for version inspection and rewriting.
 * @details Compiles `!` negation patterns into exclusion regexes and resolves matched files plus compiled regex for every inclusion rule. Throws `VersionDetectionError` on zero-file rules or invalid regexes. Runtime is O(R * F).
 * @param[in] repoRoot {string} Absolute repository root.
 * @param[in] rules {readonly VersionRule[]} Configured version rules.
 * @param[in] inventory {Array<{ absPath: string; relPath: string }>} Precomputed tracked-file inventory.
 * @return {VersionRuleContext[]} Inclusion rule contexts in rule order.
 * @throws {VersionDetectionError} Throws on unmatched inclusion pattern or invalid regex.
 * @satisfies REQ-1133, REQ-1134
 */
function prepareVersionRuleContexts(
  repoRoot: string,
  rules: readonly VersionRule[],
  inventory: Array<{ absPath: string; relPath: string }>,
): VersionRuleContext[] {
  const negationMatchers: RegExp[] = [];
  for (const rule of rules) {
    const { negated, base } = splitNegationPattern(rule.pattern);
    if (!negated) {
      continue;
    }
    const normalizedBase = normalizeVersionRulePattern(base);
    if (normalizedBase) {
      negationMatchers.push(compileGitignorePattern(normalizedBase));
    }
  }

  const contexts: VersionRuleContext[] = [];
  for (const rule of rules) {
    const { negated } = splitNegationPattern(rule.pattern);
    if (negated) {
      continue;
    }
    const normalizedPattern = normalizeVersionRulePattern(rule.pattern);
    const matcher = normalizedPattern ? compileGitignorePattern(normalizedPattern) : undefined;
    const files: string[] = [];
    const relativeMap = new Map<string, string>();
    if (matcher) {
      for (const entry of inventory) {
        if (negationMatchers.some((neg) => neg.test(entry.relPath))) {
          continue;
        }
        if (matcher.test(entry.relPath)) {
          files.push(entry.absPath);
          relativeMap.set(entry.absPath, entry.relPath);
        }
      }
    }
    if (files.length === 0) {
      throw new VersionDetectionError(
        `No files matched the version rule pattern '${rule.pattern}'. Only repository files `
        + "reported by git ls-files can be configured in ver_rules.pattern.",
      );
    }
    const expression = rule.regex ?? "";
    if (!expression) {
      throw new VersionDetectionError(
        `Invalid regex '${expression}' for pattern '${rule.pattern}': inclusion regex is required`,
      );
    }
    let compiledRegex: RegExp;
    try {
      compiledRegex = new RegExp(expression, "dg");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new VersionDetectionError(
        `Invalid regex '${expression}' for pattern '${rule.pattern}': ${message}`,
      );
    }
    contexts.push({
      pattern: rule.pattern,
      expression,
      compiledRegex,
      files,
      relativeMap,
    });
  }
  void repoRoot;
  return contexts;
}

/**
 * @brief Reads and caches UTF-8 text of a version-managed file.
 * @param[in] filePath {string} Absolute file path.
 * @param[in,out] textCache {Map<string, string> | undefined} Optional read cache.
 * @return {string | undefined} File contents or `undefined` when unreadable.
 */
function readVersionFileText(
  filePath: string,
  textCache?: Map<string, string>,
): string | undefined {
  if (textCache?.has(filePath)) {
    return textCache.get(filePath);
  }
  try {
    const content = fs.readFileSync(filePath, "utf8");
    textCache?.set(filePath, content);
    return content;
  } catch {
    return undefined;
  }
}

/**
 * @brief Extracts all matched version strings from text for one compiled rule regex.
 * @details Uses the first non-empty capture group when capture groups exist, otherwise the full match `match[0]`. Runtime is O(n).
 * @param[in] text {string} File contents.
 * @param[in] regex {RegExp} Compiled global regex.
 * @return {string[]} Matched version strings in order.
 */
function extractVersionsInText(text: string, regex: RegExp): string[] {
  const matcher = new RegExp(regex.source, "dg");
  const versions: string[] = [];
  for (const match of text.matchAll(matcher)) {
    if (match.length > 1) {
      for (let groupIndex = 1; groupIndex < match.length; groupIndex += 1) {
        const groupValue = match[groupIndex];
        if (groupValue) {
          versions.push(groupValue);
          break;
        }
      }
    } else if (match[0] !== undefined) {
      versions.push(match[0]);
    }
  }
  return versions;
}

/**
 * @brief Replaces version spans in file text using capture group 1 when present, else full match.
 * @details Uses ES2022 `d` (`hasIndices`) match spans to mirror Python `match.span(1)` / `match.span(0)` verbatim. Runtime is O(n). No external state is mutated.
 * @param[in] text {string} Original file content.
 * @param[in] regex {RegExp} Compiled regex with `dg` flags.
 * @param[in] replacement {string} Target semantic version string.
 * @return {{ text: string; count: number }} Rewritten content and replacement count.
 * @satisfies REQ-1135
 */
function replaceVersionsInText(
  text: string,
  regex: RegExp,
  replacement: string,
): { text: string; count: number } {
  const matcher = new RegExp(regex.source, "dg");
  let lastIndex = 0;
  const pieces: string[] = [];
  let count = 0;
  for (const match of text.matchAll(matcher)) {
    const indices = (match as RegExpExecArray & { indices?: Array<[number, number] | undefined> }).indices;
    const span = (match.length > 1 && indices?.[1]) ? indices[1] : indices?.[0];
    if (!span) {
      continue;
    }
    pieces.push(text.slice(lastIndex, span[0]));
    pieces.push(replacement);
    lastIndex = span[1];
    count += 1;
  }
  if (count === 0) {
    return { text, count: 0 };
  }
  pieces.push(text.slice(lastIndex));
  return { text: pieces.join(""), count };
}

/**
 * @brief Evaluates all rule contexts to determine the single canonical project version.
 * @details Emits optional verbose/debug lines matching GAlias formatting and fails closed on zero-match rules or cross-file mismatches. Runtime is O(total_bytes).
 * @param[in] contexts {readonly VersionRuleContext[]} Prepared rule contexts.
 * @param[in] options {{ verbose?: boolean; debug?: boolean; textCache?: Map<string, string>; lines?: string[] }} Evaluation options.
 * @return {string} Canonical semantic version string.
 * @throws {VersionDetectionError} Throws on mismatch or missing match.
 * @satisfies REQ-1134
 */
function determineCanonicalVersion(
  contexts: readonly VersionRuleContext[],
  options: {
    verbose?: boolean;
    debug?: boolean;
    textCache?: Map<string, string>;
    lines?: string[];
  } = {},
): string {
  const verbose = Boolean(options.verbose || options.debug);
  const debug = Boolean(options.debug);
  const outputLines = options.lines ?? [];
  let canonical: string | undefined;
  let canonicalFile: string | undefined;

  for (const context of contexts) {
    if (debug) {
      outputLines.push(`Pattern '${context.pattern}' matched files:`);
      if (context.files.length > 0) {
        for (const filePath of context.files) {
          outputLines.push(`  ${context.relativeMap.get(filePath) ?? filePath}`);
        }
      } else {
        outputLines.push("  (none)");
      }
    }
    let matchedInRule = false;
    for (const filePath of context.files) {
      const text = readVersionFileText(filePath, options.textCache);
      if (text === undefined) {
        continue;
      }
      const versions = extractVersionsInText(text, context.compiledRegex);
      if (verbose) {
        const rel = context.relativeMap.get(filePath) ?? filePath;
        outputLines.push(`Regex match for ${rel}: ${versions.length > 0 ? "yes" : "no"}.`);
      }
      if (versions.length > 0) {
        matchedInRule = true;
      }
      for (const version of versions) {
        if (canonical === undefined) {
          canonical = version;
          canonicalFile = filePath;
        } else if (version !== canonical) {
          throw new VersionDetectionError(
            `Version mismatch between ${canonicalFile} (${canonical}) and ${filePath} (${version})`,
          );
        }
      }
    }
    if (!matchedInRule) {
      throw new VersionDetectionError(
        `No version matches found for rule pattern '${context.pattern}' with regex '${context.expression}'.`,
      );
    }
  }
  if (canonical === undefined) {
    throw new VersionDetectionError("No version string matched the configured rule list.");
  }
  return canonical;
}

/**
 * @brief Verifies semantic version consistency across all files matched by `.usereq.conf` `ver_rules`.
 * @details Mirrors GAlias `ver [--verbose] [--debug]` fail-closed semantics without reading `.galias.conf`. Runtime is O(F + total_bytes). Side effects are limited to read-only git and filesystem reads.
 * @param[in] repoRoot {string} Absolute git repository root.
 * @param[in] config {UseReqLocalConfig} Project-local configuration supplying `ver_rules`.
 * @param[in] options {VerCommandOptions | undefined} Optional verbose/debug flags.
 * @return {VerCommandResult} Canonical version and formatted output lines.
 * @throws {VersionDetectionError} Throws on missing rules, unmatched patterns, invalid regexes, or version mismatches.
 * @satisfies DES-080, REQ-1133, REQ-1134
 */
export function runVer(
  repoRoot: string,
  config: UseReqLocalConfig,
  options: VerCommandOptions = {},
): VerCommandResult {
  const rules = config.ver_rules;
  if (!Array.isArray(rules) || rules.length === 0) {
    throw new VersionDetectionError("No version rules configured.");
  }
  const inventory = buildVersionFileInventory(repoRoot);
  const contexts = prepareVersionRuleContexts(repoRoot, rules, inventory);
  const lines: string[] = [];
  const version = determineCanonicalVersion(contexts, {
    verbose: options.verbose,
    debug: options.debug,
    lines,
  });
  lines.push(version);
  return {
    version,
    output: lines.join("\n"),
  };
}

/**
 * @brief Updates the semantic version across all files matched by `.usereq.conf` `ver_rules`.
 * @details Mirrors GAlias `chver <major.minor.patch>`: validates exact semver, returns a no-op message when unchanged, rewrites group-1 (or full) matches, re-verifies consistency across all rules, and emits `Upgrade|Downgrade completed: version is now <confirmed>.` plus `Updated files:`. Runtime is O(F + total_bytes). Side effects include rewriting matched files on disk.
 * @param[in] repoRoot {string} Absolute git repository root.
 * @param[in] config {UseReqLocalConfig} Project-local configuration supplying `ver_rules`.
 * @param[in] requestedVersion {string} Target semantic version (`<major>.<minor>.<patch>`).
 * @return {ChverCommandResult} Outcome facts, updated relative paths, and formatted output.
 * @throws {ReleaseError | VersionDetectionError} Throws on invalid target, missing rules, zero replacements, or post-write confirmation mismatch.
 * @satisfies DES-080, REQ-1135
 */
export function runChver(
  repoRoot: string,
  config: UseReqLocalConfig,
  requestedVersion: string,
): ChverCommandResult {
  const requested = (requestedVersion ?? "").trim();
  const targetTuple = parseSemverTuple(requested);
  if (!targetTuple) {
    throw new ReleaseError(
      "Please provide the version in the format <major>.<minor>.<patch> (e.g. 1.2.3).",
    );
  }
  const rules = config.ver_rules;
  if (!Array.isArray(rules) || rules.length === 0) {
    throw new ReleaseError("No version rules configured.");
  }
  const textCache = new Map<string, string>();
  const inventory = buildVersionFileInventory(repoRoot);
  const contexts = prepareVersionRuleContexts(repoRoot, rules, inventory);
  let current: string;
  try {
    current = determineCanonicalVersion(contexts, { textCache });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ReleaseError(`Unable to determine the current version: ${message}`);
  }
  const currentTuple = parseSemverTuple(current);
  if (!currentTuple) {
    throw new ReleaseError(`The current version '${current}' is not a valid semantic version.`);
  }
  if (requested === current) {
    return {
      previousVersion: current,
      version: current,
      changed: false,
      updatedFiles: [],
      output: `The project version is already ${current}.`,
    };
  }
  const action: "Upgrade" | "Downgrade" = compareSemverTuples(targetTuple, currentTuple) > 0
    ? "Upgrade"
    : "Downgrade";
  let replacements = 0;
  const updatedFiles: string[] = [];
  for (const context of contexts) {
    for (const filePath of context.files) {
      const text = readVersionFileText(filePath, textCache);
      if (text === undefined) {
        continue;
      }
      const replaced = replaceVersionsInText(text, context.compiledRegex, requested);
      if (replaced.count > 0) {
        try {
          fs.writeFileSync(filePath, replaced.text, "utf8");
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          throw new ReleaseError(`Unable to write ${filePath}: ${message}`);
        }
        textCache.set(filePath, replaced.text);
        updatedFiles.push(context.relativeMap.get(filePath) ?? filePath);
        replacements += replaced.count;
      }
    }
  }
  if (replacements === 0) {
    throw new ReleaseError(
      "No version entries were updated. Ensure ver_rules match the desired files.",
    );
  }
  let confirmed: string;
  try {
    confirmed = determineCanonicalVersion(contexts, { textCache });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ReleaseError(`Fatal error after updating versions: ${message}`);
  }
  if (confirmed !== requested) {
    throw new ReleaseError(
      `Fatal error: the updated files report version ${confirmed} instead of ${requested}.`,
    );
  }
  const outputLines = [
    `${action} completed: version is now ${confirmed}.`,
    "Updated files:",
    ...updatedFiles.map((rel) => `- ${rel}`),
  ];
  return {
    previousVersion: current,
    version: confirmed,
    changed: true,
    action,
    updatedFiles,
    output: outputLines.join("\n"),
  };
}

/**
 * @brief Predicate reporting whether a semver tag represents a minor/major release (`patch === 0 && version >= 0.1.0`).
 * @param[in] tagName {string} Semver tag name (e.g. `v0.1.0`).
 * @return {boolean} `true` for minor/major release tags.
 * @satisfies REQ-1136
 */
function isMinorReleaseTag(tagName: string): boolean {
  const parts = parseSemverTuple(tagName.replace(/^v+/, ""));
  if (!parts) {
    return false;
  }
  const [major, minor, patch] = parts;
  return patch === 0 && (major >= 1 || minor >= 1);
}

/**
 * @brief Finds the chronologically latest non-minor patch tag appearing after `lastMinor`.
 * @param[in] allTags {readonly TagInfo[]} Ascending creator-date sorted tags.
 * @param[in] lastMinor {TagInfo | undefined} Last minor release tag or `undefined`.
 * @return {TagInfo | undefined} Latest patch tag after `lastMinor`, or `undefined`.
 * @satisfies REQ-1136
 */
function latestPatchTagAfter(
  allTags: readonly TagInfo[],
  lastMinor: TagInfo | undefined,
): TagInfo | undefined {
  let candidates: readonly TagInfo[];
  if (!lastMinor) {
    candidates = allTags;
  } else {
    const idx = allTags.findIndex((tag) => tag.name === lastMinor.name);
    candidates = idx >= 0 ? allTags.slice(idx + 1) : [];
  }
  const patchTags = candidates.filter((tag) => !isMinorReleaseTag(tag.name));
  return patchTags.at(-1);
}

/**
 * @brief Lists canonical `v<major>.<minor>.<patch>` repository tags sorted ascending by creator date.
 * @param[in] repoRoot {string} Repository root.
 * @return {TagInfo[]} Sorted semantic tags.
 * @satisfies REQ-1136
 */
function listTagsSortedByDate(repoRoot: string): TagInfo[] {
  const fmt = `%(refname:strip=2)${TAG_FIELD_DELIM}%(creatordate:short)${TAG_FIELD_DELIM}%(objectname)`;
  const output = runGitText(
    ["for-each-ref", "--sort=creatordate", `--format=${fmt}`, "refs/tags"],
    repoRoot,
    false,
  );
  if (!output) {
    return [];
  }
  const tags: TagInfo[] = [];
  for (const line of output.split(/\r?\n/)) {
    const parts = line.split(TAG_FIELD_DELIM);
    if (parts.length !== 3) {
      continue;
    }
    const [name, isoDate, objectName] = parts as [string, string, string];
    if (!SEMVER_TAG_RE.test(name)) {
      continue;
    }
    tags.push({
      name,
      isoDate: isoDate || "unknown-date",
      objectName,
    });
  }
  return tags;
}

/**
 * @brief Lists non-merge full commit messages for a revision range.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] revRange {string} Git revision range.
 * @return {string[]} Non-empty trimmed commit messages.
 * @satisfies REQ-1136
 */
function gitLogSubjects(repoRoot: string, revRange: string): string[] {
  const out = runGitText(
    ["log", "--no-merges", `--pretty=format:%B${LOG_RECORD_DELIM}`, revRange],
    repoRoot,
    false,
  );
  if (!out) {
    return [];
  }
  return out
    .split(LOG_RECORD_DELIM)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/**
 * @brief Extracts a release version from a release-marker commit subject when present.
 * @param[in] subject {string} Commit message or subject line.
 * @return {string | undefined} Semantic version string or `undefined`.
 */
function extractReleaseVersion(subject: string): string | undefined {
  const match = RELEASE_MARKER_RE.exec(subject);
  return match?.[1];
}

/**
 * @brief Formats a conventional-commit description body for GAlias changelog rendering.
 * @details Strips `Co-authored-by:` lines, drops empty lines, preserves continuation text lines, and collapses maximal runs of markdown bullet items into `"; "`-joined lines. Runtime is O(L) in line count.
 * @param[in] desc {string} Parsed commit description text.
 * @return {string[]} Ordered rendered lines.
 * @satisfies REQ-1136
 */
function formatChangelogDescription(desc: string): string[] {
  const cleanedLines = desc
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => !/^Co-authored-by:.*$/.test(line))
    .filter((line) => line.length > 0);
  if (cleanedLines.length === 0) {
    return [];
  }
  const rendered: string[] = [cleanedLines[0]!];
  let bulletItems: string[] = [];
  for (const line of cleanedLines.slice(1)) {
    const marker = /^(?:[-*+]|\d+[.)])\s+/.exec(line);
    if (marker) {
      bulletItems.push(line.slice(marker[0].length).trim());
      continue;
    }
    if (bulletItems.length > 0) {
      rendered.push(bulletItems.join("; "));
      bulletItems = [];
    }
    rendered.push(line);
  }
  if (bulletItems.length > 0) {
    rendered.push(bulletItems.join("; "));
  }
  return rendered;
}

/**
 * @brief Categorizes one conventional commit into a changelog section and formatted markdown entry.
 * @param[in] subject {string} Full commit message.
 * @return {{ section: string | undefined; line: string }} Mapped section and markdown entry.
 * @satisfies REQ-1136
 */
function categorizeCommit(subject: string): { section: string | undefined; line: string } {
  const match = CONVENTIONAL_RE.exec(subject.trim());
  if (!match) {
    return { section: undefined, line: "" };
  }
  const ctype = match[1]!.toLowerCase();
  const scope = match[2];
  const breaking = Boolean(match[3]);
  const desc = match[4]!.trim();
  if (!desc) {
    return { section: undefined, line: "" };
  }
  const descLines = formatChangelogDescription(desc);
  if (descLines.length === 0) {
    return { section: undefined, line: "" };
  }
  if (breaking) {
    descLines[0] = `BREAKING CHANGE: ${descLines[0]}`;
  }
  const scopeText = scope ? ` *(${scope})*` : "";
  let line = `- ${descLines[0]}${scopeText}`;
  if (descLines.length > 1) {
    line = [line, ...descLines.slice(1).map((detail) => `  ${detail}`)].join("\n");
  }
  const section = CONVENTIONAL_TYPE_TO_SECTION[ctype];
  return section ? { section, line } : { section: undefined, line: "" };
}

/**
 * @brief Generates one formatted changelog release section for a git revision range.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] title {string} Section title (linked or bare version).
 * @param[in] dateS {string} ISO short release date.
 * @param[in] revRange {string} Revision range.
 * @param[in] expectedVersion {string | undefined} Expected release version string.
 * @return {string | undefined} Rendered markdown section or `undefined` when no conventional commits matched.
 * @satisfies REQ-1136
 */
function generateSectionForRange(
  repoRoot: string,
  title: string,
  dateS: string,
  revRange: string,
  expectedVersion?: string,
): string | undefined {
  const subjects = gitLogSubjects(repoRoot, revRange);
  const buckets = new Map<string, string[]>();
  for (const subj of subjects) {
    const releaseVersion = extractReleaseVersion(subj);
    if (releaseVersion !== undefined) {
      continue;
    }
    const { section, line } = categorizeCommit(subj);
    if (section && line) {
      const existing = buckets.get(section) ?? [];
      existing.push(line);
      buckets.set(section, existing);
    }
  }
  void expectedVersion;
  if (buckets.size === 0) {
    return undefined;
  }
  const lines: string[] = [`## ${title} - ${dateS}`];
  for (const sec of CHANGELOG_SECTION_ORDER) {
    const entries = buckets.get(sec);
    if (entries && entries.length > 0) {
      const emoji = SECTION_EMOJI[sec] ?? "";
      lines.push(`### ${emoji}  ${sec}`.trimEnd());
      lines.push(...entries);
      lines.push("");
    }
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

/**
 * @brief Extracts `(owner, repo)` from SSH or HTTPS git remote URLs.
 * @param[in] remoteUrl {string} Raw git remote URL.
 * @return {{ owner: string; repo: string } | undefined} Parsed coordinates or `undefined`.
 * @satisfies REQ-1136
 */
function extractOwnerRepo(remoteUrl: string): { owner: string; repo: string } | undefined {
  const value = (remoteUrl ?? "").trim();
  if (!value) {
    return undefined;
  }
  let pathPart: string;
  if (value.startsWith("git@")) {
    const colonIdx = value.indexOf(":");
    if (colonIdx < 0) {
      return undefined;
    }
    pathPart = value.slice(colonIdx + 1);
  } else {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      return undefined;
    }
    if (!["http:", "https:", "ssh:", "git+ssh:"].includes(parsed.protocol) || !parsed.host) {
      return undefined;
    }
    pathPart = parsed.pathname.replace(/^\/+/, "");
  }
  pathPart = pathPart.replace(/\/+$/, "").replace(/\.git$/, "");
  const segments = pathPart.split("/").filter(Boolean);
  if (segments.length !== 2) {
    return undefined;
  }
  return { owner: segments[0]!, repo: segments[1]! };
}

/**
 * @brief Resolves normalized GitHub HTTPS base URL from the configured `master` branch remote.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] masterBranch {string} Configured `master` branch name.
 * @return {string | undefined} Normalized `https://github.com/<owner>/<repo>` URL or `undefined`.
 * @satisfies REQ-1136
 */
function canonicalOriginBase(repoRoot: string, masterBranch: string): string | undefined {
  const remoteName = runGitText(["config", "--get", `branch.${masterBranch}.remote`], repoRoot, false) || "origin";
  const remoteUrl = runGitText(["remote", "get-url", remoteName], repoRoot, false);
  if (!remoteUrl) {
    return undefined;
  }
  const ownerRepo = extractOwnerRepo(remoteUrl);
  if (!ownerRepo) {
    return undefined;
  }
  return `https://github.com/${ownerRepo.owner}/${ownerRepo.repo}`;
}

/**
 * @brief Builds a compare or release-tag URL for one changelog tag entry.
 * @param[in] baseUrl {string | undefined} Canonical GitHub base URL.
 * @param[in] prevTag {string | undefined} Previous tag name.
 * @param[in] tag {string} Target tag name.
 * @return {string | undefined} Compare/tag URL or `undefined`.
 */
function getOriginCompareUrl(
  baseUrl: string | undefined,
  prevTag: string | undefined,
  tag: string,
): string | undefined {
  if (!baseUrl) {
    return undefined;
  }
  return prevTag ? `${baseUrl}/compare/${prevTag}..${tag}` : `${baseUrl}/releases/tag/${tag}`;
}

/**
 * @brief Builds the `# History` markdown section matching GAlias output verbatim.
 * @param[in] originBase {string | undefined} Canonical GitHub base URL.
 * @param[in] tags {readonly TagInfo[]} Included release tags in chronological order.
 * @return {string | undefined} Rendered `# History` block or `undefined` when no GitHub base exists.
 * @satisfies REQ-1136
 */
function buildHistorySection(
  originBase: string | undefined,
  tags: readonly TagInfo[],
): string | undefined {
  if (!originBase) {
    return undefined;
  }
  const lines: string[] = ["# History"];
  if (tags.length > 0) {
    lines.push("");
    for (const tag of tags) {
      lines.push(`- \\[${tag.name.replace(/^v+/, "")}\\]: ${originBase}/releases/tag/${tag.name}`);
    }
    lines.push("");
  }
  let prev: string | undefined;
  for (const tag of tags) {
    const compare = getOriginCompareUrl(originBase, prev, tag.name);
    if (compare) {
      lines.push(`[${tag.name.replace(/^v+/, "")}]: ${compare}`);
    }
    prev = tag.name;
  }
  return `${lines.join("\n").trimEnd()}\n`;
}

/**
 * @brief Generates the full GAlias-compatible `CHANGELOG.md` document from repository tags and commits.
 * @details Groups commits by minor release (`patch === 0 && version >= 0.1.0`) ordered reverse-chronologically, prepends the latest patch release after the last minor when `includePatch` is enabled, strips `Co-authored-by:` trailers, collapses bullet runs, skips release-marker commits, and appends `# History` with GitHub links derived from the `master` remote. Runtime is O(T + C). Side effects are limited to read-only git subprocesses.
 * @param[in] repoRoot {string} Absolute git repository root.
 * @param[in] config {UseReqLocalConfig} Project-local configuration supplying `master` branch name.
 * @param[in] options {ChangelogOptions | undefined} Optional `includePatch` and `disableHistory` flags.
 * @return {string} Complete `CHANGELOG.md` document terminated by a trailing newline.
 * @satisfies DES-080, REQ-1136
 */
export function generateChangelogDocument(
  repoRoot: string,
  config: UseReqLocalConfig,
  options: ChangelogOptions = {},
): string {
  const includePatch = Boolean(options.includePatch);
  const disableHistory = Boolean(options.disableHistory);
  const allTags = listTagsSortedByDate(repoRoot);
  const originBase = canonicalOriginBase(repoRoot, config.master);
  const lines: string[] = ["# Changelog", ""];
  const releaseSections: string[] = [];
  const minorTags = allTags.filter((tag) => isMinorReleaseTag(tag.name));
  const lastMinor = minorTags.at(-1);
  let latestPatch: TagInfo | undefined;

  if (includePatch) {
    latestPatch = latestPatchTagAfter(allTags, lastMinor);
    if (latestPatch) {
      const revRange = lastMinor ? `${lastMinor.name}..${latestPatch.name}` : latestPatch.name;
      const display = latestPatch.name.replace(/^v+/, "");
      const compareUrl = getOriginCompareUrl(originBase, lastMinor?.name, latestPatch.name);
      const title = compareUrl ? `[${display}](${compareUrl})` : display;
      const section = generateSectionForRange(
        repoRoot,
        title,
        latestPatch.isoDate,
        revRange,
        display,
      );
      if (section) {
        lines.push(section);
      }
    }
  }

  let prevIncluded: string | undefined;
  for (const tag of minorTags) {
    const revRange = prevIncluded ? `${prevIncluded}..${tag.name}` : tag.name;
    const display = tag.name.replace(/^v+/, "");
    const compareUrl = getOriginCompareUrl(originBase, prevIncluded, tag.name);
    const title = compareUrl ? `[${display}](${compareUrl})` : display;
    const section = generateSectionForRange(repoRoot, title, tag.isoDate, revRange, display);
    if (section) {
      releaseSections.push(section);
    }
    prevIncluded = tag.name;
  }

  if (releaseSections.length > 0) {
    lines.push(...releaseSections.reverse());
  }

  if (!disableHistory) {
    const historyTags = latestPatch ? [...minorTags, latestPatch] : [...minorTags];
    const history = buildHistorySection(originBase, historyTags);
    if (history) {
      lines.push("");
      lines.push(history);
    }
  }

  return `${lines.join("\n").trimEnd()}\n`;
}

/**
 * @brief Reads porcelain git status lines for working-tree and index checks.
 * @param[in] repoRoot {string} Repository root.
 * @return {string[]} Non-empty porcelain lines.
 */
function gitStatusLines(repoRoot: string): string[] {
  const result = runGit(["status", "--porcelain"], repoRoot, { check: false });
  if (result.status !== 0) {
    return [];
  }
  return result.stdout.split(/\r?\n/).filter((line) => line.length > 0);
}

/**
 * @brief Reports whether porcelain status contains unstaged or untracked changes.
 * @param[in] statusLines {readonly string[]} Porcelain status lines.
 * @return {boolean} `true` when unstaged/untracked changes exist.
 */
function hasUnstagedChanges(statusLines: readonly string[]): boolean {
  for (const line of statusLines) {
    if (!line) {
      continue;
    }
    if (line.startsWith("??")) {
      return true;
    }
    if (line.length > 1 && line[1] !== " ") {
      return true;
    }
  }
  return false;
}

/**
 * @brief Reports whether porcelain status contains staged index changes.
 * @param[in] statusLines {readonly string[]} Porcelain status lines.
 * @return {boolean} `true` when staged changes exist.
 */
function hasStagedChanges(statusLines: readonly string[]): boolean {
  for (const line of statusLines) {
    if (!line || line.startsWith("??")) {
      continue;
    }
    if (line[0] !== " ") {
      return true;
    }
  }
  return false;
}

/**
 * @brief Checks whether a git reference exists locally.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] refName {string} Full git ref name.
 * @return {boolean} `true` when the ref exists.
 */
function refExists(repoRoot: string, refName: string): boolean {
  return runGit(["show-ref", "--verify", "--quiet", refName], repoRoot, { check: false }).status === 0;
}

/**
 * @brief Checks whether a local branch exists.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] branchName {string} Branch name.
 * @return {boolean} `true` when `refs/heads/<branchName>` exists.
 */
function localBranchExists(repoRoot: string, branchName: string): boolean {
  return refExists(repoRoot, `refs/heads/${branchName}`);
}

/**
 * @brief Checks whether a remote-tracking branch exists on `origin`.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] branchName {string} Branch name.
 * @return {boolean} `true` when `refs/remotes/origin/<branchName>` exists.
 */
function remoteBranchExists(repoRoot: string, branchName: string): boolean {
  return refExists(repoRoot, `refs/remotes/origin/${branchName}`);
}

/**
 * @brief Reports whether `origin` is a configured git remote.
 * @param[in] repoRoot {string} Repository root.
 * @return {boolean} `true` when `origin` is configured.
 * @satisfies REQ-1138
 */
function originConfigured(repoRoot: string): boolean {
  return runGitText(["remote"], repoRoot, false).split(/\s+/).includes("origin");
}

/**
 * @brief Reports whether `origin` tracks at least one of the supplied release branch names.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] branchNames {readonly string[]} Release branch names (`master`, `develop`).
 * @return {boolean} `true` when `origin` is configured and tracks at least one branch.
 * @satisfies REQ-1138, REQ-1141, REQ-1142
 */
function originTracksReleaseBranches(repoRoot: string, branchNames: readonly string[]): boolean {
  if (!originConfigured(repoRoot)) {
    return false;
  }
  return branchNames.some((name) => remoteBranchExists(repoRoot, name));
}

/**
 * @brief Resolves the active local branch name, rejecting detached HEAD.
 * @param[in] repoRoot {string} Repository root.
 * @return {string} Active branch name.
 * @throws {ReleaseError} Throws when HEAD is detached.
 * @satisfies REQ-1138
 */
function currentBranchName(repoRoot: string): string {
  const branch = runGitText(["rev-parse", "--abbrev-ref", "HEAD"], repoRoot, true);
  if (!branch || branch === "HEAD") {
    throw new ReleaseError("Release commands require an active branch head.");
  }
  return branch;
}

/**
 * @brief Tests whether `ancestorCommit` is an ancestor of `descendantRef`.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] ancestorCommit {string} Ancestor commit OID or ref.
 * @param[in] descendantRef {string} Descendant ref.
 * @return {boolean} `true` when `ancestorCommit` is reachable from `descendantRef`.
 */
function isCommitAncestor(repoRoot: string, ancestorCommit: string, descendantRef: string): boolean {
  return runGit(
    ["merge-base", "--is-ancestor", ancestorCommit, descendantRef],
    repoRoot,
    { check: false },
  ).status === 0;
}

/**
 * @brief Reports whether `origin/<branch>` has commits ahead of local `<branch>`.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] branch {string} Local branch name.
 * @return {boolean} `true` when remote is ahead.
 * @satisfies REQ-1138
 */
function hasRemoteBranchUpdates(repoRoot: string, branch: string): boolean {
  const counts = runGitText(
    ["rev-list", "--left-right", "--count", `${branch}...origin/${branch}`],
    repoRoot,
    false,
  );
  const parts = counts.split(/\s+/);
  if (parts.length < 2) {
    return false;
  }
  const remoteAhead = Number.parseInt(parts[1]!, 10);
  return Number.isFinite(remoteAhead) && remoteAhead > 0;
}

/**
 * @brief Enforces release prerequisites matching GAlias `_ensure_release_prerequisites(enforce_remote=False)`.
 * @details Validates local `master`, `develop`, and `work` branches exist; refreshes `origin` when configured and enforces both remote branches exist with zero pending remote updates when `origin` tracks at least one of them; requires active branch equal to `work` and a completely clean working tree and index. Runtime is dominated by git queries plus optional `git remote update origin`.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] config {UseReqLocalConfig} Local branch configuration.
 * @return {{ master: string; develop: string; work: string; publish: boolean }} Resolved branch names and remote-publication gate.
 * @throws {ReleaseError} Throws fail-closed on any unmet prerequisite.
 * @satisfies REQ-1138
 */
function ensureReleasePrerequisites(
  repoRoot: string,
  config: UseReqLocalConfig,
): { master: string; develop: string; work: string; publish: boolean } {
  const master = config.master;
  const develop = config.develop;
  const work = config.work;

  const missingLocal = [master, develop, work].filter((name) => !localBranchExists(repoRoot, name));
  if (missingLocal.length > 0) {
    throw new ReleaseError(
      `Unable to run release command: missing local branches ${missingLocal.join(", ")}.`,
    );
  }

  let publish = false;
  if (originConfigured(repoRoot)) {
    const updateResult = runGit(["remote", "update", "origin"], repoRoot, { check: false });
    if (updateResult.status !== 0) {
      throw new ReleaseError(
        "Unable to update remote references from origin. "
        + "Resolve remote access and retry the release command.",
      );
    }
    if (originTracksReleaseBranches(repoRoot, [master, develop])) {
      const missingRemote = [master, develop].filter((name) => !remoteBranchExists(repoRoot, name));
      if (missingRemote.length > 0) {
        throw new ReleaseError(
          `Unable to run release command: missing remote branches ${missingRemote.join(", ")}.`,
        );
      }
      if (hasRemoteBranchUpdates(repoRoot, master)) {
        throw new ReleaseError(
          `Remote branch ${master} has pending updates. Please pull them first.`,
        );
      }
      if (hasRemoteBranchUpdates(repoRoot, develop)) {
        throw new ReleaseError(
          `Remote branch ${develop} has pending updates. Please pull them first.`,
        );
      }
      publish = true;
    }
  }

  const currentBranch = currentBranchName(repoRoot);
  if (currentBranch !== work) {
    throw new ReleaseError(
      `Release commands must be executed from the ${work} branch (current: ${currentBranch}).`,
    );
  }

  const statusLines = gitStatusLines(repoRoot);
  if (hasUnstagedChanges(statusLines)) {
    throw new ReleaseError(
      "Working tree changes detected. Clean or stage them before running a release.",
    );
  }
  if (hasStagedChanges(statusLines)) {
    throw new ReleaseError(
      "Staging area is not empty. Complete or reset pending commits before running a release.",
    );
  }

  return { master, develop, work, publish };
}

/**
 * @brief Bumps a semantic version string by `major`, `minor`, or `patch`.
 * @param[in] currentVersion {string} Current canonical version.
 * @param[in] level {ReleaseLevel} Target bump level.
 * @return {string} Next semantic version.
 * @throws {ReleaseError} Throws on malformed version.
 * @satisfies REQ-1139
 */
function bumpSemverVersion(currentVersion: string, level: ReleaseLevel): string {
  const parts = parseSemverTuple(currentVersion);
  if (!parts) {
    throw new ReleaseError(
      `The current version '${currentVersion}' is not a valid semantic version.`,
    );
  }
  let [major, minor, patch] = parts;
  if (level === "major") {
    major += 1;
    minor = 0;
    patch = 0;
  } else if (level === "minor") {
    minor += 1;
    patch = 0;
  } else {
    patch += 1;
  }
  return `${major}.${minor}.${patch}`;
}

/**
 * @brief Evaluates GAlias WIP-amend eligibility for HEAD before creating the release commit.
 * @details Amends HEAD only when HEAD's commit message matches `^wip: work in progress\.$` and the HEAD commit is not yet contained in configured `develop` or `master`.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] config {UseReqLocalConfig} Local branch configuration.
 * @return {{ amend: boolean; reason: string }} Decision and diagnostic reason.
 * @satisfies REQ-1139
 */
function shouldAmendWipCommit(
  repoRoot: string,
  config: UseReqLocalConfig,
): { amend: boolean; reason: string } {
  const message = runGitText(["log", "-1", "--pretty=%B"], repoRoot, false);
  if (!message || !WIP_MESSAGE_RE.test(message)) {
    return { amend: false, reason: "HEAD is not a WIP commit." };
  }
  const commitHash = runGitText(["rev-parse", "HEAD"], repoRoot, false);
  if (!commitHash) {
    return { amend: false, reason: "Unable to determine the HEAD commit hash." };
  }
  if (localBranchExists(repoRoot, config.develop) && isCommitAncestor(repoRoot, commitHash, `refs/heads/${config.develop}`)) {
    return { amend: false, reason: `The last WIP commit is already contained in ${config.develop}.` };
  }
  if (localBranchExists(repoRoot, config.master) && isCommitAncestor(repoRoot, commitHash, `refs/heads/${config.master}`)) {
    return { amend: false, reason: `The last WIP commit is already contained in ${config.master}.` };
  }
  return { amend: true, reason: "HEAD WIP commit is still pending locally." };
}

/**
 * @brief Creates the initial release commit following GAlias commit-readiness and WIP-amend rules.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] config {UseReqLocalConfig} Local branch configuration.
 * @param[in] targetVersion {string} Release target version.
 * @param[in,out] logLines {string[]} Captured execution output lines.
 * @return {void}
 * @satisfies REQ-1139
 */
function createReleaseCommitForFlow(
  repoRoot: string,
  config: UseReqLocalConfig,
  targetVersion: string,
  logLines: string[],
): void {
  const statusLines = gitStatusLines(repoRoot);
  if (hasUnstagedChanges(statusLines)) {
    throw new ReleaseError("Unable to run git release: unstaged changes are still present.");
  }
  if (!hasStagedChanges(statusLines)) {
    throw new ReleaseError("Unable to run git release: the staging area is empty.");
  }
  const { amend, reason } = shouldAmendWipCommit(repoRoot, config);
  logLines.push(
    amend
      ? `Updating the existing WIP commit (--amend). Reason: ${reason}`
      : `Creating a new commit. Reason: ${reason}`,
  );
  const message = `release: Release version ${targetVersion}`;
  const args = amend ? ["commit", "--amend", "-F", "-"] : ["commit", "-F", "-"];
  runGit(args, repoRoot, { check: true, input: message });
}

/**
 * @brief Executes one external hook script argv without a shell at `repoRoot`.
 * @details Rejects missing executables and non-zero exit codes fail-closed, surfacing combined stderr/stdout diagnostics for GAlias step-failure reporting. Runtime is dominated by hook execution.
 * @param[in] argv {readonly string[]} Tokenized command argv.
 * @param[in] repoRoot {string} Repository root working directory.
 * @param[in,out] logLines {string[]} Captured output lines.
 * @return {void}
 * @throws {Error} Throws on spawn error or non-zero exit status.
 * @satisfies REQ-1137, REQ-1140
 */
function runHookScript(argv: readonly string[], repoRoot: string, logLines: string[]): void {
  const result = execSubprocess(argv, repoRoot);
  const stdout = (result.stdout ?? "").trim();
  const stderr = (result.stderr ?? "").trim();
  if (stdout) {
    logLines.push(stdout);
  }
  if (result.error) {
    throw new Error(`Unable to execute '${argv[0]}': ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = stderr || stdout || `Command '${argv.join(" ")}' failed with exit code ${result.status ?? 1}`;
    throw new Error(detail);
  }
}

/**
 * @brief Executes one named release step with GAlias banner formatting and fail-closed `ReleaseError` wrapping.
 * @param[in] level {ReleaseLevel} Release bump level.
 * @param[in] stepName {string} Human-readable step name.
 * @param[in,out] logLines {string[]} Captured execution log lines.
 * @param[in] action {() => T} Step action callback.
 * @return {T} Action return value.
 * @throws {ReleaseError | VersionDetectionError} Propagates typed errors or wraps failures in GAlias step-failure format.
 * @satisfies REQ-1137, REQ-1139, REQ-1140, REQ-1141
 */
function runReleaseStep<T>(
  level: ReleaseLevel,
  stepName: string,
  logLines: string[],
  action: () => T,
): T {
  const label = `[release:${level}]`;
  try {
    const result = action();
    logLines.push(`\n--- ${label} Step '${stepName}' completed successfully. ---`);
    return result;
  } catch (error) {
    if (error instanceof ReleaseError || error instanceof VersionDetectionError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    throw new ReleaseError(`\n--- ${label} Step '${stepName}' failed: ${message} ---`);
  }
}

/**
 * @brief Formats the GAlias notice replacing skipped remote pushes.
 * @param[in] level {ReleaseLevel} Release level.
 * @param[in] developBranch {string} Configured `develop` branch.
 * @param[in] masterBranch {string} Configured `master` branch.
 * @return {string} Publication-skipped notice line.
 * @satisfies REQ-1141, REQ-1142
 */
function formatPublicationSkippedNotice(
  level: ReleaseLevel,
  developBranch: string,
  masterBranch: string,
): string {
  return (
    `\n--- [release:${level}] Remote publication skipped: origin has no `
    + `${developBranch} or ${masterBranch} remote-tracking branch ---`
  );
}

/**
 * @brief Publishes selected release branch/tag references atomically with GAlias recovery guidance.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] level {ReleaseLevel} Release level.
 * @param[in] version {string} Prepared semantic version.
 * @param[in] branch {string} Target branch name.
 * @param[in] options {{ includeBranch?: boolean; includeTag?: boolean; dev?: boolean }} Push selectors.
 * @return {void}
 * @throws {ReleaseError} Throws with recovery command on push failure.
 * @satisfies REQ-1141, REQ-1142
 */
function pushReleaseRefs(
  repoRoot: string,
  level: ReleaseLevel,
  version: string,
  branch: string,
  options: { includeBranch?: boolean; includeTag?: boolean; dev?: boolean } = {},
): void {
  const includeBranch = options.includeBranch !== false;
  const includeTag = Boolean(options.includeTag);
  const dev = Boolean(options.dev);
  const branchRef = `refs/heads/${branch}`;
  const tagRef = `refs/tags/v${version}`;
  const refspecs: string[] = [];
  if (includeBranch) {
    refspecs.push(`${branchRef}:${branchRef}`);
  }
  if (includeTag) {
    refspecs.push(`${tagRef}:${tagRef}`);
  }
  if (refspecs.length === 0) {
    return;
  }
  const command = ["push", "--no-follow-tags"];
  if (includeTag) {
    command.push("--atomic");
  }
  const scopeTips = dev ? "work/develop" : "work/develop/master";
  const resumeCmd = dev ? `/req-release ${level} --dev --resume` : `/req-release ${level} --resume`;
  const result = runGit([...command, "origin", ...refspecs], repoRoot, { check: false });
  if (result.status !== 0) {
    const detail = result.stderr.trim() || result.stdout.trim();
    const detailLine = detail ? `\n${detail}` : "";
    throw new ReleaseError(
      `Release ${version} is already prepared locally. Push failed.${detailLine}\n`
      + `Verify local and origin refs: ${branchRef}, ${tagRef}; configured ${scopeTips} tips.\n`
      + `Resume safely after resolving the rejection: ${resumeCmd}`,
    );
  }
}

/**
 * @brief Validates and resumes publication of an immutable prepared local release.
 * @details Mirrors GAlias `_resume_release_flow`: requires clean checkout, valid release branch checkout, matching release commit on `work` and integrated branches, matching `ver_rules` version, intact annotated tag `v<version>`, single origin push URL, non-conflicting remote refs, publishes only missing refs, and returns to `work`.
 * @param[in] repoRoot {string} Repository root.
 * @param[in] config {UseReqLocalConfig} Local branch and version-rule configuration.
 * @param[in] options {{ level?: ReleaseLevel; dev?: boolean }} Resume options.
 * @return {ReleaseCommandResult} Resume completion facts and output.
 * @throws {ReleaseError | VersionDetectionError} Throws on invalid local/remote state or push rejection.
 * @satisfies DES-080, REQ-1142
 */
function resumeReleaseFlow(
  repoRoot: string,
  config: UseReqLocalConfig,
  options: { level?: ReleaseLevel; dev?: boolean },
): ReleaseCommandResult {
  const dev = Boolean(options.dev);
  const workBranch = config.work;
  const developBranch = config.develop;
  const masterBranch = config.master;
  const integrated = dev ? [developBranch] : [developBranch, masterBranch];

  if (gitStatusLines(repoRoot).length > 0) {
    throw new ReleaseError("Cannot resume: working tree and index must be clean.");
  }
  const activeBranch = currentBranchName(repoRoot);
  if (![workBranch, ...integrated].includes(activeBranch)) {
    throw new ReleaseError("Cannot resume: checkout a configured release branch first.");
  }

  let commit: string;
  try {
    commit = runGitText(["rev-parse", "--verify", `refs/heads/${workBranch}^{commit}`], repoRoot, true);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new ReleaseError(`Cannot resume: unable to resolve ${workBranch}: ${message}`);
  }
  const subject = runGitText(["show", "-s", "--format=%s", commit], repoRoot, true);
  const version = extractReleaseVersion(subject);
  const parts = parseSemverTuple(version ?? "");
  if (!version || !parts || subject !== `release: Release version ${version}`) {
    throw new ReleaseError("Cannot resume: work tip is not a release commit.");
  }
  if (parts[0] === 0 && parts[1] === 0 && parts[2] === 0) {
    throw new ReleaseError("Cannot resume: release version does not match requested level.");
  }
  const expectedLevel: ReleaseLevel = parts[2] > 0 ? "patch" : parts[1] > 0 ? "minor" : "major";
  if (options.level !== undefined && options.level !== expectedLevel) {
    throw new ReleaseError("Cannot resume: release version does not match requested level.");
  }
  const level: ReleaseLevel = options.level ?? expectedLevel;

  for (const branch of integrated) {
    let branchCommit: string;
    try {
      branchCommit = runGitText(["rev-parse", "--verify", `refs/heads/${branch}^{commit}`], repoRoot, true);
    } catch {
      branchCommit = "";
    }
    if (branchCommit !== commit) {
      throw new ReleaseError(
        `Cannot resume: refs/heads/${branch} differs from work release ${commit}.`,
      );
    }
  }

  const verResult = runVer(repoRoot, config);
  if (verResult.version !== version) {
    throw new ReleaseError("Cannot resume: version files differ from the release commit.");
  }

  const tagRef = `refs/tags/v${version}`;
  let tagObject: string;
  let tagType: string;
  let tagCommit: string;
  try {
    tagObject = runGitText(["rev-parse", "--verify", tagRef], repoRoot, true);
    tagType = runGitText(["cat-file", "-t", tagObject], repoRoot, true);
    tagCommit = runGitText(["rev-parse", "--verify", `${tagRef}^{commit}`], repoRoot, true);
  } catch {
    throw new ReleaseError(
      `Cannot resume: ${tagRef} is not the prepared annotated release tag.`,
    );
  }
  if (tagType !== "tag" || tagCommit !== commit) {
    throw new ReleaseError(
      `Cannot resume: ${tagRef} is not the prepared annotated release tag.`,
    );
  }

  const logLines: string[] = [];
  let published = false;
  if (originTracksReleaseBranches(repoRoot, [masterBranch, developBranch])) {
    const urls = runGitText(["remote", "get-url", "--push", "--all", "origin"], repoRoot, true)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (urls.length !== 1) {
      throw new ReleaseError("Cannot resume: origin must have exactly one push URL.");
    }
    const refs = integrated.map((branch) => `refs/heads/${branch}`);
    const lsRemoteOut = runGitText(
      ["ls-remote", "--", urls[0]!, ...refs, tagRef, `${tagRef}^{}`],
      repoRoot,
      true,
    );
    const remote = new Map<string, string>();
    for (const line of lsRemoteOut.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) {
        continue;
      }
      const [oid, ref] = trimmed.split(/\s+/);
      if (oid && ref) {
        remote.set(ref, oid);
      }
    }
    if (
      remote.has(tagRef)
      && (remote.get(tagRef) !== tagObject || remote.get(`${tagRef}^{}`) !== commit)
    ) {
      throw new ReleaseError(`Cannot resume: remote ${tagRef} conflicts with the local tag.`);
    }
    for (const ref of refs) {
      const remoteOid = remote.get(ref);
      if (!remoteOid || !isCommitAncestor(repoRoot, remoteOid, commit)) {
        throw new ReleaseError(
          `Cannot resume: remote ${ref} is missing or diverges from ${commit}.`,
        );
      }
    }
    if (!dev && remote.get(refs[0]!) !== commit) {
      runReleaseStep(level, "push develop branch", logLines, () => {
        pushReleaseRefs(repoRoot, level, version, integrated[0]!);
      });
    }
    const lastRef = refs.at(-1)!;
    if (remote.get(lastRef) !== commit || !remote.has(tagRef)) {
      runReleaseStep(level, "push release atomically", logLines, () => {
        pushReleaseRefs(repoRoot, level, version, integrated.at(-1)!, {
          includeBranch: remote.get(lastRef) !== commit,
          includeTag: !remote.has(tagRef),
          dev,
        });
      });
    }
    published = true;
  } else {
    logLines.push(formatPublicationSkippedNotice(level, developBranch, masterBranch));
  }

  runReleaseStep(level, "return to work", logLines, () => {
    runGit(["checkout", workBranch], repoRoot, { check: true });
  });
  logLines.push(`Release ${version} publication completed successfully.`);

  return {
    mode: "resume",
    level,
    version,
    dev,
    published,
    output: logLines.join("\n").trim(),
  };
}

/**
 * @brief Executes the full GAlias-compatible release pipeline or `--resume` publication recovery.
 * @details Enforces exact GAlias hook order:
 * 1) Non-empty `pre_release_check` runs FIRST (before prerequisites and before any repository mutation; empty skips cleanly).
 * 2) Release prerequisites gate (`master`/`develop`/`work`, `origin` sync/tracking, `work` checkout, clean tree/index).
 * 3) Version bump + `chver` + `git add --all` + release commit (with GAlias WIP-amend semantics) + temporary tag + `CHANGELOG.md` regeneration + temporary tag deletion.
 * 4) Non-empty `build_script` runs AFTER changelog regeneration and BEFORE release-commit amend (empty skips cleanly and stages `CHANGELOG.md`; non-empty runs hook then stages `--all`).
 * 5) `git commit --amend --no-edit`, `--ff-only` integration into `develop` (and `master` unless `dev`), definitive annotated tag `v<version>`, atomic push when `origin` tracks release branches, checkout `work`, and `git describe`.
 * Runtime is dominated by git operations and configured hooks. Side effects include filesystem, branch, tag, and remote mutations.
 * @param[in] repoRoot {string} Absolute git repository root.
 * @param[in] config {UseReqLocalConfig} Project-local configuration from `.usereq.conf`.
 * @param[in] options {ReleaseCommandOptions} Release level, dev scope, includePatch, or resume options.
 * @return {ReleaseCommandResult} Completed release facts and formatted output log.
 * @throws {ReleaseError | VersionDetectionError} Throws fail-closed on any validation, hook, version, or git failure.
 * @satisfies DES-080, REQ-1137, REQ-1138, REQ-1139, REQ-1140, REQ-1141, REQ-1142
 */
export function runRelease(
  repoRoot: string,
  config: UseReqLocalConfig,
  options: ReleaseCommandOptions,
): ReleaseCommandResult {
  if (options.resume) {
    if (options.includePatch) {
      throw new ReleaseError("Release accepts --resume only alone or with dev/develop (--dev/--develop).");
    }
    return resumeReleaseFlow(repoRoot, config, {
      level: options.level,
      dev: options.dev,
    });
  }
  const level = options.level;
  if (!level) {
    throw new ReleaseError("Release requires a level: patch, minor, or major (or --resume).");
  }
  const dev = Boolean(options.dev);
  const includePatch = level === "patch" || Boolean(options.includePatch);

  const preReleaseCheck = resolveReleaseScriptArgv(config, "pre_release_check");
  const buildScript = resolveReleaseScriptArgv(config, "build_script");
  if (!Array.isArray(config.ver_rules) || config.ver_rules.length === 0) {
    throw new ReleaseError("No version rules configured. Cannot compute the next version.");
  }

  const logLines: string[] = [];

  if (preReleaseCheck) {
    runReleaseStep(level, "run pre-release check script", logLines, () => {
      runHookScript(preReleaseCheck, repoRoot, logLines);
    });
  }

  const branches = ensureReleasePrerequisites(repoRoot, config);
  const currentVersion = runVer(repoRoot, config).version;
  const targetVersion = bumpSemverVersion(currentVersion, level);
  const releaseMessage = `release: Release version ${targetVersion}`;
  const releaseTag = `v${targetVersion}`;

  runReleaseStep(level, "update versions", logLines, () => {
    const chverResult = runChver(repoRoot, config, targetVersion);
    logLines.push(chverResult.output);
  });
  runReleaseStep(level, "stage files", logLines, () => {
    runGit(["add", "--all"], repoRoot, { check: true });
  });
  runReleaseStep(level, "create release commit", logLines, () => {
    createReleaseCommitForFlow(repoRoot, config, targetVersion, logLines);
  });
  runReleaseStep(level, "create temporary changelog tag", logLines, () => {
    runGit(["tag", "-a", "-m", releaseMessage, releaseTag], repoRoot, { check: true });
  });
  runReleaseStep(level, "regenerate changelog", logLines, () => {
    const content = generateChangelogDocument(repoRoot, config, { includePatch });
    const destination = path.join(repoRoot, "CHANGELOG.md");
    fs.writeFileSync(destination, content, "utf8");
    logLines.push(`Generated file: ${destination}`);
  });
  runReleaseStep(level, "delete temporary changelog tag", logLines, () => {
    runGit(["tag", "--delete", releaseTag], repoRoot, { check: true });
  });

  if (buildScript) {
    runReleaseStep(level, "run build script", logLines, () => {
      runHookScript(buildScript, repoRoot, logLines);
    });
    runReleaseStep(level, "stage changelog and build outputs", logLines, () => {
      runGit(["add", "--all"], repoRoot, { check: true });
    });
  } else {
    runReleaseStep(level, "stage changelog", logLines, () => {
      runGit(["add", "CHANGELOG.md"], repoRoot, { check: true });
    });
  }

  runReleaseStep(level, "amend release commit", logLines, () => {
    runGit(["commit", "--amend", "--no-edit"], repoRoot, { check: true });
  });

  runReleaseStep(level, "checkout develop", logLines, () => {
    runGit(["checkout", branches.develop], repoRoot, { check: true });
  });
  runReleaseStep(level, "merge work into develop", logLines, () => {
    runGit(["merge", "--ff-only", branches.work], repoRoot, { check: true });
  });

  if (dev) {
    runReleaseStep(level, "tag release on develop", logLines, () => {
      runGit(["tag", "-a", "-m", releaseMessage, releaseTag], repoRoot, { check: true });
    });
    if (branches.publish) {
      runReleaseStep(level, "push develop with release tag atomically", logLines, () => {
        pushReleaseRefs(repoRoot, level, targetVersion, branches.develop, {
          includeTag: true,
          dev: true,
        });
      });
    } else {
      logLines.push(formatPublicationSkippedNotice(level, branches.develop, branches.master));
    }
  } else {
    runReleaseStep(level, "checkout master", logLines, () => {
      runGit(["checkout", branches.master], repoRoot, { check: true });
    });
    runReleaseStep(level, "merge develop into master", logLines, () => {
      runGit(["merge", "--ff-only", branches.develop], repoRoot, { check: true });
    });
    runReleaseStep(level, "tag release on master", logLines, () => {
      runGit(["tag", "-a", "-m", releaseMessage, releaseTag], repoRoot, { check: true });
    });
    if (branches.publish) {
      runReleaseStep(level, "push develop branch", logLines, () => {
        pushReleaseRefs(repoRoot, level, targetVersion, branches.develop);
      });
      runReleaseStep(level, "push master with release tag atomically", logLines, () => {
        pushReleaseRefs(repoRoot, level, targetVersion, branches.master, { includeTag: true });
      });
    } else {
      logLines.push(formatPublicationSkippedNotice(level, branches.develop, branches.master));
    }
  }

  runReleaseStep(level, "return to work", logLines, () => {
    runGit(["checkout", branches.work], repoRoot, { check: true });
  });
  runReleaseStep(level, "show release details", logLines, () => {
    const described = runGitText(["describe"], repoRoot, true);
    if (described) {
      logLines.push(described);
    }
  });
  logLines.push(`Release ${targetVersion} completed successfully.`);

  return {
    mode: "release",
    level,
    version: targetVersion,
    dev,
    published: branches.publish,
    output: logLines.join("\n").trim(),
  };
}

/**
 * @brief Parses raw `/req-ver` slash-command arguments into `VerCommandOptions`.
 * @details Accepts only optional `--verbose` and `--debug` flags; rejects unknown tokens fail-closed. Runtime is O(n).
 * @param[in] rawArgs {string} Raw slash-command argument text.
 * @return {VerCommandOptions} Parsed options.
 * @throws {ReleaseError} Throws on invalid or unknown flags.
 * @satisfies REQ-1134, REQ-1143
 */
export function parseVerCommandArgs(rawArgs: string): VerCommandOptions {
  const trimmed = (rawArgs ?? "").trim();
  if (!trimmed) {
    return {};
  }
  const tokens = tokenizeReleaseScript(trimmed, "req-ver");
  let verbose = false;
  let debug = false;
  const unknown: string[] = [];
  for (const token of tokens) {
    if (token === "--verbose") {
      verbose = true;
    } else if (token === "--debug") {
      debug = true;
      verbose = true;
    } else {
      unknown.push(token);
    }
  }
  if (unknown.length > 0) {
    throw new ReleaseError(
      `usage: /req-ver [--verbose] [--debug] (unknown arguments: ${unknown.join(", ")})`,
    );
  }
  return { verbose, debug };
}

/**
 * @brief Parses raw `/req-chver` slash-command arguments into a validated semantic version string.
 * @details Requires exactly one `<major>.<minor>.<patch>` operand; rejects missing, extra, or malformed tokens fail-closed. Runtime is O(n).
 * @param[in] rawArgs {string} Raw slash-command argument text.
 * @return {string} Validated `<major>.<minor>.<patch>` string.
 * @throws {ReleaseError} Throws on wrong operand count or invalid semver syntax.
 * @satisfies REQ-1135, REQ-1143
 */
export function parseChverCommandArgs(rawArgs: string): string {
  const trimmed = (rawArgs ?? "").trim();
  if (!trimmed) {
    throw new ReleaseError("usage: /req-chver <major.minor.patch>");
  }
  const tokens = tokenizeReleaseScript(trimmed, "req-chver");
  if (tokens.length !== 1) {
    throw new ReleaseError("usage: /req-chver <major.minor.patch>");
  }
  const version = tokens[0]!.trim();
  if (!parseSemverTuple(version)) {
    throw new ReleaseError(
      "Please provide the version in the format <major>.<minor>.<patch> (e.g. 1.2.3).",
    );
  }
  return version;
}

/**
 * @brief Parses raw `/req-release` slash-command arguments into `ReleaseCommandOptions`.
 * @details Accepts `patch|minor|major` plus optional `dev`/`develop`/`--dev`/`--develop` and `--include-patch`, or `--resume` (optionally with level and/or `dev`/`develop`/`--dev`/`--develop`). Rejects unknown flags (including removed `--exec`), multiple levels, or invalid `--resume` combinations fail-closed. Runtime is O(n).
 * @param[in] rawArgs {string} Raw slash-command argument text.
 * @return {ReleaseCommandOptions} Parsed release options.
 * @throws {ReleaseError} Throws on invalid or missing arguments.
 * @satisfies REQ-1139, REQ-1141, REQ-1142, REQ-1143
 */
export function parseReleaseCommandArgs(rawArgs: string): ReleaseCommandOptions {
  const trimmed = (rawArgs ?? "").trim();
  if (!trimmed) {
    throw new ReleaseError(
      "usage: /req-release <patch|minor|major> [dev|develop|--dev|--develop] [--include-patch] | /req-release [patch|minor|major] [dev|develop|--dev|--develop] --resume",
    );
  }
  const tokens = tokenizeReleaseScript(trimmed, "req-release");
  let level: ReleaseLevel | undefined;
  let dev = false;
  let includePatch = false;
  let resumeCount = 0;
  const unknown: string[] = [];

  for (const token of tokens) {
    if (token === "patch" || token === "minor" || token === "major") {
      if (level !== undefined) {
        throw new ReleaseError(
          `Multiple release levels provided ('${level}' and '${token}'); specify at most one of patch, minor, or major.`,
        );
      }
      level = token;
    } else if (token === "dev" || token === "develop" || token === "--dev" || token === "--develop") {
      dev = true;
    } else if (token === "--include-patch") {
      includePatch = true;
    } else if (token === "--resume") {
      resumeCount += 1;
    } else {
      unknown.push(token);
    }
  }

  if (unknown.length > 0) {
    throw new ReleaseError(
      `/req-release accepts patch|minor|major, dev|develop|--dev|--develop, --include-patch, or --resume (got ${unknown.join(", ")}).`,
    );
  }
  if (resumeCount > 1) {
    throw new ReleaseError("/req-release accepts --resume at most once.");
  }
  if (resumeCount === 1) {
    if (includePatch) {
      throw new ReleaseError(
        "/req-release accepts --resume only alone or with [patch|minor|major] and dev/develop (--dev/--develop).",
      );
    }
    return { ...(level ? { level } : {}), dev, resume: true };
  }
  if (level === undefined) {
    throw new ReleaseError(
      "/req-release requires one of patch, minor, or major (or --resume).",
    );
  }
  return { level, dev, includePatch, resume: false };
}
