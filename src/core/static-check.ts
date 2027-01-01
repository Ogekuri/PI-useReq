/**
 * @file
 * @brief Defines static-check language mappings and checker dispatch implementations.
 * @details Parses Command-only user static-check specifications, resolves file targets, and runs modular command-based analyzers. Runtime is linear in file count plus external tool cost. Side effects include filesystem reads, PATH probing, process spawning, and console output.
 */

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import type { SpawnSyncReturns } from "node:child_process";
import fg from "fast-glob";
import type { StaticCheckEntry, UseReqConfig } from "./config.js";
import { ReqError } from "./errors.js";
import { getInstallationPath } from "./path-context.js";

/**
 * @brief Maps user-facing language aliases to canonical static-check language names.
 * @details Accepts multiple spellings for the same language so config parsing can stay case-insensitive and permissive. Lookup complexity is O(1).
 */
export const STATIC_CHECK_LANG_CANONICAL: Record<string, string> = {
  python: "Python",
  c: "C",
  "c++": "C++",
  cpp: "C++",
  "c#": "C#",
  csharp: "C#",
  rust: "Rust",
  javascript: "JavaScript",
  js: "JavaScript",
  typescript: "TypeScript",
  ts: "TypeScript",
  java: "Java",
  go: "Go",
  ruby: "Ruby",
  php: "PHP",
  swift: "Swift",
  kotlin: "Kotlin",
  scala: "Scala",
  lua: "Lua",
  shell: "Shell",
  sh: "Shell",
  perl: "Perl",
  haskell: "Haskell",
  zig: "Zig",
  elixir: "Elixir",
  verilog: "Verilog",
  v: "Verilog",
  systemverilog: "SystemVerilog",
  sv: "SystemVerilog",
  vhdl: "VHDL",
  vhd: "VHDL",
};

/**
 * @brief Maps file extensions to canonical static-check language names.
 * @details Used by tool runners to decide which configured analyzers apply to a file. Lookup complexity is O(1).
 */
export const STATIC_CHECK_EXT_TO_LANG: Record<string, string> = {
  ".py": "Python",
  ".c": "C",
  ".cpp": "C++",
  ".cs": "C#",
  ".rs": "Rust",
  ".js": "JavaScript",
  ".mjs": "JavaScript",
  ".ts": "TypeScript",
  ".java": "Java",
  ".go": "Go",
  ".rb": "Ruby",
  ".php": "PHP",
  ".swift": "Swift",
  ".kt": "Kotlin",
  ".scala": "Scala",
  ".lua": "Lua",
  ".sh": "Shell",
  ".pl": "Perl",
  ".hs": "Haskell",
  ".zig": "Zig",
  ".ex": "Elixir",
  ".v": "Verilog",
  ".sv": "SystemVerilog",
  ".vhd": "VHDL",
  ".vhdl": "VHDL",
};

/**
 * @brief Lists the user-configurable static-check module identifiers.
 * @details The tuple constrains guided configuration and `--enable-static-check` parsing to the supported user-facing checker implementations. Access complexity is O(1).
 */
export const STATIC_CHECK_MODULES = ["Command"] as const;

/**
 * @brief Describes supported extensions for one canonical static-check language.
 * @details The interface is used for UI rendering and capability reporting only. It is compile-time only and adds no runtime cost.
 */
export interface StaticCheckLanguageSupport {
  language: string;
  extensions: string[];
}

/**
 * @brief Maps case-insensitive user module names to canonical static-check module identifiers.
 * @details Enables permissive Command-only user input while keeping downstream dispatch logic deterministic. Lookup complexity is O(1).
 */
const CANONICAL_MODULES: Record<string, (typeof STATIC_CHECK_MODULES)[number]> = {
  command: "Command",
};

/**
 * @brief Returns the sorted list of canonical languages with extension support.
 * @details Deduplicates the extension map values and sorts them alphabetically for stable UI and error messages. Runtime is O(n log n). No side effects occur.
 * @return {string[]} Sorted canonical language names.
 */
export function getSupportedStaticCheckLanguages(): string[] {
  return [...new Set(Object.values(STATIC_CHECK_EXT_TO_LANG))].sort((left, right) => left.localeCompare(right));
}

/**
 * @brief Returns supported languages paired with their known file extensions.
 * @details Groups extensions by canonical language and emits alphabetically sorted extension lists. Runtime is O(n log n). No external state is mutated.
 * @return {StaticCheckLanguageSupport[]} Sorted language-support descriptors.
 */
export function getSupportedStaticCheckLanguageSupport(): StaticCheckLanguageSupport[] {
  const extensionsByLanguage = new Map<string, string[]>();
  for (const [extension, language] of Object.entries(STATIC_CHECK_EXT_TO_LANG)) {
    const extensions = extensionsByLanguage.get(language) ?? [];
    extensions.push(extension);
    extensionsByLanguage.set(language, extensions);
  }
  return getSupportedStaticCheckLanguages().map((language) => ({
    language,
    extensions: [...(extensionsByLanguage.get(language) ?? [])].sort((left, right) => left.localeCompare(right)),
  }));
}

/**
 * @brief Formats the user-configurable module list for diagnostics.
 * @details Joins `STATIC_CHECK_MODULES` with commas for direct insertion into user-facing error strings. Time complexity is O(n). No side effects occur.
 * @return {string} Comma-delimited user-configurable module names.
 */
function formatStaticCheckModules(): string {
  return STATIC_CHECK_MODULES.join(", ");
}

/**
 * @brief Splits a comma-delimited static-check specification while honoring quotes.
 * @details Performs a single pass over the right-hand side of `LANG=...`, preserving commas inside quoted segments. Runtime is O(n). No side effects occur.
 * @param[in] specRhs {string} Right-hand side of the enable-static-check specification.
 * @return {string[]} Parsed tokens with surrounding whitespace trimmed.
 */
function splitCsvLikeTokens(specRhs: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let activeQuote: string | undefined;
  for (const ch of specRhs) {
    if (!activeQuote) {
      if (ch === '"' || ch === "'") {
        activeQuote = ch;
      } else if (ch === ",") {
        tokens.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    } else if (ch === activeQuote) {
      activeQuote = undefined;
    } else {
      current += ch;
    }
  }
  tokens.push(current.trim());
  return tokens;
}

/**
 * @brief Parses one `LANG=Command,CMD[,PARAM...]` static-check specification.
 * @details Validates the language alias, canonicalizes the Command module name, enforces the required executable argument, and returns a config entry ready for persistence. Runtime is O(n) in specification length. No external state is mutated.
 * @param[in] spec {string} Raw static-check specification string.
 * @return {[string, StaticCheckEntry]} Tuple of canonical language name and normalized checker configuration.
 * @throws {ReqError} Throws for missing separators, unknown languages, non-Command modules, or missing required command arguments.
 */
export function parseEnableStaticCheck(spec: string): [string, StaticCheckEntry] {
  if (!spec.includes("=")) {
    throw new ReqError(
      "Error: --enable-static-check requires format LANG=MODULE[,CMD[,PARAM...]]; missing '=' separator.",
      1,
    );
  }
  const [langRaw, rest] = spec.split(/=(.*)/s, 2) as [string, string];
  const langKey = langRaw.trim().toLowerCase();
  if (!(langKey in STATIC_CHECK_LANG_CANONICAL)) {
    const valid = [...new Set(Object.values(STATIC_CHECK_LANG_CANONICAL))].sort((a, b) => a.localeCompare(b));
    throw new ReqError(
      `Error: unknown language '${langRaw.trim()}' in --enable-static-check. Valid language names (case-insensitive): ${valid.join(", ")}`,
      1,
    );
  }
  const canonicalLang = STATIC_CHECK_LANG_CANONICAL[langKey]!;
  const parts = splitCsvLikeTokens(rest);
  if (parts.length === 0 || !parts[0]?.trim()) {
    throw new ReqError(
      `Error: --enable-static-check requires MODULE after '='. Valid modules (case-insensitive): ${formatStaticCheckModules()}`,
      1,
    );
  }
  const moduleRaw = parts[0]!.trim();
  const moduleKey = moduleRaw.toLowerCase();
  if (!(moduleKey in CANONICAL_MODULES)) {
    throw new ReqError(
      `Error: unknown module '${moduleRaw}' in --enable-static-check. Valid modules (case-insensitive): ${formatStaticCheckModules()}`,
      1,
    );
  }
  const moduleName = CANONICAL_MODULES[moduleKey]!;
  const remaining = parts.slice(1).map((value) => value.trim()).filter(Boolean);
  const config: StaticCheckEntry = { module: moduleName };
  if (moduleName === "Command") {
    if (remaining.length === 0) {
      throw new ReqError(
        "Error: Command module requires a cmd argument in --enable-static-check. Format: LANG=Command,CMD[,PARAM...]",
        1,
      );
    }
    config.cmd = remaining[0]!;
    if (remaining.length > 1) config.params = remaining.slice(1);
  } else if (remaining.length > 0) {
    config.params = remaining;
  }
  return [canonicalLang, config];
}

/**
 * @brief Builds the duplicate-identity token for one static-check entry.
 * @details Canonicalizes the language key, module name, command name, and parameter list into a stable JSON tuple used for merge deduplication. Runtime is O(p) in parameter count. No side effects occur.
 * @param[in] language {string} Canonical or alias language name associated with the entry.
 * @param[in] entry {StaticCheckEntry} Static-check configuration entry to normalize.
 * @return {string} Stable identity token suitable for equality comparison.
 * @satisfies REQ-036
 */
export function buildStaticCheckEntryIdentity(language: string, entry: StaticCheckEntry): string {
  const moduleName = String(entry.module ?? "").trim().toLowerCase();
  const cmd = typeof entry.cmd === "string" ? entry.cmd.trim() : "";
  const params = Array.isArray(entry.params) ? entry.params.map((value) => String(value).trim()) : [];
  return JSON.stringify([language.trim().toLowerCase(), moduleName, cmd, params]);
}

/**
 * @brief Validates pre-persistence invariants for one static-check entry.
 * @details Rejects `Command` entries whose executable cannot be resolved before config writes while leaving non-command modules untouched. Runtime is O(p) in PATH entry count. Side effects are limited to filesystem reads.
 * @param[in] entry {StaticCheckEntry} Static-check configuration entry to validate.
 * @return {void} No return value.
 * @throws {ReqError} Throws when a `Command` entry omits `cmd` or resolves to a non-executable program.
 * @satisfies REQ-037
 */
export function validateStaticCheckEntry(entry: StaticCheckEntry): void {
  if (String(entry.module ?? "").trim().toLowerCase() !== "command") {
    return;
  }
  const cmd = typeof entry.cmd === "string" ? entry.cmd.trim() : "";
  if (!cmd) {
    throw new ReqError("Error: Command module requires a cmd argument in --enable-static-check. Format: LANG=Command,CMD[,PARAM...]", 1);
  }
  if (!resolveCheckerExecutable(cmd)) {
    throw new ReqError(`Error: --enable-static-check Command cmd '${cmd}' is not an executable program on this system.`, 1);
  }
}

/**
 * @brief Resolves explicit files, directories, and glob patterns into absolute file paths.
 * @details Expands glob inputs with `fast-glob`, enumerates direct children for directory inputs, accepts regular files, and warns for invalid entries. Runtime is O(n + m) where m is the total matched path count. Side effects are filesystem reads and warning output to stderr.
 * @param[in] inputs {string[]} Raw file, directory, or glob inputs.
 * @return {string[]} Unique absolute file paths.
 */
function resolveFiles(inputs: string[]): string[] {
  const resolved = new Map<string, true>();
  for (const entry of inputs) {
    if (/[*?[]/.test(entry)) {
      for (const match of fg.sync(entry, { onlyFiles: true, dot: false, unique: true })) {
        resolved.set(path.resolve(match), true);
      }
      continue;
    }
    if (fs.existsSync(entry) && fs.statSync(entry).isDirectory()) {
      for (const child of fs.readdirSync(entry, { withFileTypes: true })) {
        if (child.isFile()) {
          resolved.set(path.resolve(entry, child.name), true);
        }
      }
      continue;
    }
    if (fs.existsSync(entry) && fs.statSync(entry).isFile()) {
      resolved.set(path.resolve(entry), true);
    } else {
      console.error(`  Warning: skipping (not found or not a file): ${entry}`);
    }
  }
  return [...resolved.keys()];
}

/**
 * @brief Maps directory-scan-capable command basenames to their native exclusion-argument builders.
 * @details Each entry pairs one checker executable supporting recursive directory targets with the checker-native flag that excludes the project fixture roots from that recursive scan: `cppcheck -i <root>`, `ruff --exclude <root>`, `eslint --ignore-pattern <root>/**`, and the repeatable `gosec -exclude-dir <root>`. The map keys define the directory-scan-capable command set. Access complexity is O(1).
 * @satisfies REQ-695, REQ-698, REQ-830
 */
const STATIC_CHECK_DIR_SCAN_EXCLUSION_ARG_BUILDERS: Record<string, (root: string) => string[]> = {
  cppcheck: (root) => ["-i", root],
  ruff: (root) => ["--exclude", root],
  eslint: (root) => ["--ignore-pattern", `${root}/**`],
  gosec: (root) => ["-exclude-dir", root],
};

/**
 * @brief Normalizes one checker command for directory-scan capability comparison.
 * @details Strips the `%%INSTALLATION_PATH%%` keyword, reduces the candidate to its basename, and lowercases it so explicit paths and bare command names compare identically. Runtime is O(p) in command length. No side effects occur.
 * @param[in] cmd {string} Configured checker executable name or installation-anchored path.
 * @return {string} Normalized command basename.
 */
function normalizeStaticCheckDirScanCommand(cmd: string): string {
  return path.basename(cmd.split("%%INSTALLATION_PATH%%").join("")).toLowerCase();
}

/**
 * @brief Recognized `tsc` static-check pseudo-parameter selecting project TypeScript-config ignorance.
 * @details `--ignoreConfig` is a pi-usereq-level marker consumed by `StaticCheckCommand` before invocation: it never reaches the `tsc` executable, which rejects unknown compiler options, and marks the check as running on explicit per-file targets whose command-line file arguments make the TypeScript program ignore the target project `tsconfig.json`. Runtime is O(1). No side effects occur.
 * @satisfies REQ-864
 */
const STATIC_CHECK_TSC_IGNORE_CONFIG_PARAM = "--ignoreConfig";

/**
 * @brief Tests whether one configured Command checker targets the `tsc` TypeScript compiler.
 * @details Normalizes the candidate through `normalizeStaticCheckDirScanCommand(...)` — stripping the `%%INSTALLATION_PATH%%` keyword and reducing to the lowercased basename — so bare names, explicit paths, and installation-anchored spellings classify identically. Runtime is O(p) in command length. No side effects occur.
 * @param[in] cmd {string} Configured checker executable name or installation-anchored path.
 * @return {boolean} `true` when the normalized command basename equals `tsc`.
 * @satisfies REQ-864
 */
function isStaticCheckTscCommand(cmd: string): boolean {
  return normalizeStaticCheckDirScanCommand(cmd) === "tsc";
}

/**
 * @brief Describes the project config-file scan contract of one config-scan-capable command.
 * @details Each contract names the project-managed configuration file, the default config-file scan arguments appended to configured params for the primary project invocation, and the default fallback arguments appended to configured params for the batched per-file fallback used when the configuration file is absent; contract values apply only when checker entries omit entry-defined `config-scan-args` and `config-fallback-args`. The interface is compile-time only and introduces no runtime cost.
 */
interface StaticCheckConfigScanContract {
  configFile: string;
  configScanArgs: string[];
  fallbackArgs: string[];
}

/**
 * @brief Maps config-scan-capable command basenames to their project config-file scan contracts.
 * @details The map keys define the config-file-scan-capable command set. `tsc` scans the project through the project-managed `tsconfig.json` with default primary arguments `-p tsconfig.json` and falls back to batched per-file invocation with default arguments `--ignoreConfig --types node --module nodenext --moduleResolution nodenext --target es2022 --skipLibCheck` where `--ignoreConfig` is the recognized pseudo-parameter consumed before execution; contract values are defaults applied only when checker entries omit entry-defined `config-scan-args` and `config-fallback-args`, and the shipped `static-check-default-config.json` `tsc` entry carries its own arguments per REQ-930. Access complexity is O(1).
 * @satisfies REQ-873, REQ-930, REQ-932
 */
const STATIC_CHECK_CONFIG_SCAN_COMMANDS: Record<string, StaticCheckConfigScanContract> = {
  tsc: {
    configFile: "tsconfig.json",
    configScanArgs: ["-p", "tsconfig.json"],
    fallbackArgs: [
      STATIC_CHECK_TSC_IGNORE_CONFIG_PARAM,
      "--types",
      "node",
      "--module",
      "nodenext",
      "--moduleResolution",
      "nodenext",
      "--target",
      "es2022",
      "--skipLibCheck",
    ],
  },
};

/**
 * @brief Returns the project-managed config-file name of one config-scan-capable command.
 * @details Looks the normalized command basename up in `STATIC_CHECK_CONFIG_SCAN_COMMANDS` and returns the contract's `configFile` value. Runtime is O(p) in command length. No side effects occur.
 * @param[in] cmd {string} Configured checker executable name or installation-anchored path.
 * @return {string | undefined} Project-managed config-file name, or `undefined` when the command is not config-scan capable.
 * @satisfies REQ-873, REQ-874
 */
export function getStaticCheckConfigScanFileName(cmd: string): string | undefined {
  return STATIC_CHECK_CONFIG_SCAN_COMMANDS[normalizeStaticCheckDirScanCommand(cmd)]?.configFile;
}

/**
 * @brief Resolves the effective config-file scan arguments of one static-check entry.
 * @details Returns the entry-defined `config-scan-args` array when present so shipped defaults live in `static-check-default-config.json`, otherwise the command contract's default `configScanArgs`; entry-defined arguments always win while contract defaults preserve behavior for entries that omit the field. Runtime is O(a) in argument count. No side effects occur.
 * @param[in] langConfig {StaticCheckEntry} Normalized static-check configuration entry carrying optional `config-scan-args`.
 * @param[in] cmd {string} Configured checker executable name or installation-anchored path.
 * @return {string[]} Effective config-file scan arguments appended after configured params.
 * @satisfies REQ-931, REQ-932
 */
function resolveStaticCheckEntryConfigScanArgs(langConfig: StaticCheckEntry, cmd: string): string[] {
  if (Array.isArray(langConfig["config-scan-args"])) {
    return langConfig["config-scan-args"].map(String);
  }
  return [...(STATIC_CHECK_CONFIG_SCAN_COMMANDS[normalizeStaticCheckDirScanCommand(cmd)]?.configScanArgs ?? [])];
}

/**
 * @brief Resolves the effective batched fallback arguments of one static-check entry.
 * @details Returns the entry-defined `config-fallback-args` array when present so shipped defaults live in `static-check-default-config.json`, otherwise the command contract's default `fallbackArgs`; entry-defined arguments always win while contract defaults preserve behavior for entries that omit the field. Runtime is O(a) in argument count. No side effects occur.
 * @param[in] langConfig {StaticCheckEntry} Normalized static-check configuration entry carrying optional `config-fallback-args`.
 * @param[in] cmd {string} Configured checker executable name or installation-anchored path.
 * @return {string[]} Effective fallback arguments appended after configured params during batched per-file fallback execution.
 * @satisfies REQ-931, REQ-932
 */
function resolveStaticCheckEntryConfigFallbackArgs(langConfig: StaticCheckEntry, cmd: string): string[] {
  if (Array.isArray(langConfig["config-fallback-args"])) {
    return langConfig["config-fallback-args"].map(String);
  }
  return [...(STATIC_CHECK_CONFIG_SCAN_COMMANDS[normalizeStaticCheckDirScanCommand(cmd)]?.fallbackArgs ?? [])];
}

/**
 * @brief Tests whether one Command checker supports project config-file scan execution.
 * @details Accepts exactly the checkers whose normalized command basename maps to a contract in `STATIC_CHECK_CONFIG_SCAN_COMMANDS`; currently only `tsc`, whose project scan runs through the project-managed `tsconfig.json`. Runtime is O(p) in command length. No side effects occur.
 * @param[in] cmd {string} Configured checker executable name, explicit path, or `%%INSTALLATION_PATH%%`-anchored path.
 * @return {boolean} `true` when the command is config-file-scan capable.
 * @satisfies REQ-870
 */
export function supportsStaticCheckConfigScan(cmd: string | undefined): boolean {
  if (typeof cmd !== "string" || cmd.trim() === "") {
    return false;
  }
  return normalizeStaticCheckDirScanCommand(cmd) in STATIC_CHECK_CONFIG_SCAN_COMMANDS;
}

/**
 * @brief Resolves the project-managed config-file path of one config-scan-capable command.
 * @details Joins the command contract's `configFile` name with the project base and probes regular-file existence so callers can select the config-file scan mode only when the project manages the configuration file. Runtime is O(1). Side effects are limited to filesystem reads.
 * @param[in] cmd {string} Configured checker executable name or installation-anchored path.
 * @param[in] projectBase {string} Absolute project root hosting the managed configuration file.
 * @return {string | undefined} Absolute configuration-file path when it exists as a regular file; `undefined` when the command is not config-scan capable or the file is absent.
 * @satisfies REQ-872, REQ-874
 */
export function resolveStaticCheckConfigScanFile(cmd: string, projectBase: string): string | undefined {
  const configFile = getStaticCheckConfigScanFileName(cmd);
  if (!configFile) {
    return undefined;
  }
  const configFilePath = path.resolve(projectBase, configFile);
  return fs.existsSync(configFilePath) && fs.statSync(configFilePath).isFile() ? configFilePath : undefined;
}

/**
 * @brief Strips the recognized `tsc` `--ignoreConfig` pseudo-parameter from one argument vector.
 * @details Filters `--ignoreConfig` out only when the command normalizes to `tsc` so the pseudo-parameter never reaches the executable while non-`tsc` argument vectors stay untouched. Runtime is O(a) in argument count. No side effects occur.
 * @param[in] cmd {string} Configured checker executable name or installation-anchored path.
 * @param[in] args {string[]} Candidate argument vector.
 * @return {string[]} Argument vector without the `tsc` `--ignoreConfig` pseudo-parameter.
 * @satisfies REQ-864
 */
function filterStaticCheckTscIgnoreConfigArgs(cmd: string, args: string[]): string[] {
  return isStaticCheckTscCommand(cmd) ? args.filter((arg) => arg !== STATIC_CHECK_TSC_IGNORE_CONFIG_PARAM) : args;
}

/**
 * @brief Tests whether one Command checker supports recursive directory-scan execution.
 * @details Accepts exactly the checkers that natively accept recursive directory targets and expose a CLI exclusion flag for the project fixture roots: `cppcheck`, `ruff`, `eslint`, and `gosec`. Runtime is O(p) in command length. No side effects occur.
 * @param[in] cmd {string} Configured checker executable name, explicit path, or `%%INSTALLATION_PATH%%`-anchored path.
 * @return {boolean} `true` when the command is directory-scan capable.
 * @note `staticcheck` and `cargo clippy` are deliberately excluded: neither exposes a checker-native directory-exclusion flag (`staticcheck` analyzes Go packages without directory exclusion arguments; `cargo clippy` analyzes the whole crate and ignores directory targets), so they cannot honor the REQ-698 fixture-root exclusion contract; crate-level `cargo` analysis is handled by the `scan-by-crate` mode (`supportsStaticCheckCrateScan`).
 * @satisfies REQ-695
 */
export function supportsStaticCheckDirScan(cmd: string | undefined): boolean {
  if (typeof cmd !== "string" || cmd.trim() === "") {
    return false;
  }
  return normalizeStaticCheckDirScanCommand(cmd) in STATIC_CHECK_DIR_SCAN_EXCLUSION_ARG_BUILDERS;
}

/**
 * @brief Tests whether one Command checker supports crate-level execution.
 * @details Accepts exactly the checkers whose normalized command basename equals `cargo` or `dotnet`: `cargo` subcommand invocations such as `cargo clippy` and `cargo geiger` analyze the whole crate from the manifest directory, and `dotnet build` analyzes the whole project from the project base; neither accepts file or directory targets. Runtime is O(p) in command length. No side effects occur.
 * @param[in] cmd {string} Configured checker executable name, explicit path, or `%%INSTALLATION_PATH%%`-anchored path.
 * @return {boolean} `true` when the command is crate-level capable.
 * @satisfies REQ-850
 */
export function supportsStaticCheckCrateScan(cmd: string | undefined): boolean {
  if (typeof cmd !== "string" || cmd.trim() === "") {
    return false;
  }
  const normalized = normalizeStaticCheckDirScanCommand(cmd);
  return normalized === "cargo" || normalized === "dotnet";
}

/**
 * @brief Provides the shared base implementation for file-oriented static checks.
 * @details Resolves input files once, emits standardized headers, and defines overridable `checkFile` plus `emitLine` hooks used by concrete analyzers. Runtime is O(f) plus subclass checker cost. Side effects include console output.
 */
export class StaticCheckBase {
  static LABEL = "Command";
  protected files: string[];
  protected extraArgs: string[];
  protected label: string;

  /**
   * @brief Initializes a base static-check runner.
   * @details Resolves the input file set once, stores extra arguments, and derives the default label from the concrete class. Runtime is O(f) in resolved input count. Mutates instance fields only.
   * @param[in] inputs {string[]} Raw file, directory, or glob inputs.
   * @param[in] extraArgs {string[] | undefined} Additional checker arguments.
   */
  constructor(inputs: string[], extraArgs?: string[]) {
    this.extraArgs = extraArgs ?? [];
    this.files = resolveFiles(inputs);
    this.label = (this.constructor as typeof StaticCheckBase).LABEL;
  }

  /**
   * @brief Runs the checker against all resolved files.
   * @details Iterates through `this.files`, aggregates a non-zero overall status when any file fails, and terminates every per-file block with exactly one empty line regardless of the file outcome. Runtime is O(f) plus per-file checker cost. Side effects include console output.
   * @return {number} Aggregate exit status where `0` means all files passed.
   * @satisfies REQ-887
   */
  run(): number {
    if (this.files.length === 0) {
      console.error("  Warning: no files resolved for static check.");
      return 0;
    }
    let overall = 0;
    for (const filePath of this.files) {
      const rc = this.checkFile(filePath);
      if (rc !== 0) overall = 1;
      this.emitLine("");
    }
    return overall;
  }

  /**
   * @brief Formats the standard result header for one file.
   * @details Includes the checker label and any extra arguments so diagnostic output remains self-describing. Runtime is O(a) in argument count. No side effects occur.
   * @param[in] filePath {string} File being checked.
   * @return {string} Standardized header line.
   */
  protected headerLine(filePath: string): string {
    const options = this.extraArgs.length > 0 ? ` [${this.extraArgs.join(" ")}]` : "";
    return `# Static-Check(${this.label}): ${filePath}${options}`;
  }

  /**
   * @brief Performs the default no-op successful check.
   * @details Emits the header line followed by `Result: OK` for every file. Concrete subclasses override this method to run real analyzers. Runtime is O(1). Side effects include console output.
   * @param[in] filePath {string} File being checked.
   * @return {number} Always returns `0`.
   * @satisfies REQ-886, REQ-891
   */
  protected checkFile(filePath: string): number {
    this.emitLine(this.headerLine(filePath));
    this.emitLine("Result: OK");
    return 0;
  }

  /**
   * @brief Emits one output line for checker reporting.
   * @details Uses `console.log` so subclasses can override output transport if needed. Runtime is O(n) in line length. Side effect: writes to stdout.
   * @param[in] line {string} Output line to emit.
   * @return {void} No return value.
   */
  protected emitLine(line: string): void {
    console.log(line);
  }
}

/**
 * @brief Runs the user-facing external-command static checker.
 * @details Validates command availability on PATH during construction, consumes the recognized `tsc` `--ignoreConfig` pseudo-parameter from the configured extra arguments before invocation, then invokes the command with the forwarded extra arguments plus one target file at a time. Runtime is dominated by external command execution. Side effects include PATH probing, process spawning, and console output.
 * @satisfies REQ-864
 */
export class StaticCheckCommand extends StaticCheckBase {
  private cmd: string;
  private commandName: string;

  /**
   * @brief Initializes a command-backed checker instance.
   * @details Validates that the executable resolves on the system, consumes the recognized `tsc` `--ignoreConfig` pseudo-parameter from the extra arguments so it never reaches the executable or the emitted header while explicit per-file targets keep the project `tsconfig.json` ignored, then delegates file resolution to the base class and records the configured command name plus the command label. Runtime is O(p + f) where p is PATH entry count and f is resolved input count. Side effects are filesystem reads.
   * @param[in] cmd {string} Executable name.
   * @param[in] inputs {string[]} Raw file inputs.
   * @param[in] extraArgs {string[] | undefined} Extra command arguments; `--ignoreConfig` is consumed when `cmd` normalizes to `tsc`.
   * @throws {ReqError} Throws when the executable cannot be found on PATH.
   * @satisfies REQ-864
   */
  constructor(cmd: string, inputs: string[], extraArgs?: string[]) {
    const forwardedArgs = filterStaticCheckTscIgnoreConfigArgs(cmd, extraArgs ?? []);
    const resolvedCmd = resolveCheckerExecutable(cmd);
    if (!resolvedCmd) {
      throw new ReqError(`Error: external command '${cmd}' not found on PATH.`, 1);
    }
    super(inputs, forwardedArgs);
    this.cmd = resolvedCmd;
    this.commandName = cmd;
    this.label = `Command[${cmd}]`;
  }

  /**
   * @brief Formats the executed command line for one per-file checker invocation.
   * @details Joins the configured command name, the forwarded extra arguments, and the target file with single spaces so the header reproduces the complete executed argument vector. Runtime is O(a) in argument count. No side effects occur.
   * @param[in] filePath {string} File being checked.
   * @return {string} Standardized `# Static-Check(Command[<cmd>]): <cmd> <args> <file>` header line.
   * @satisfies REQ-885
   */
  protected override headerLine(filePath: string): string {
    return `# Static-Check(${this.label}): ${[this.commandName, ...this.extraArgs, filePath].join(" ")}`;
  }

  /**
   * @brief Runs the configured external command for one file.
   * @details Executes the command with extra arguments followed by the target file, emits the executed-command header, then the captured stdout plus stderr when non-empty rendered by `formatStaticCheckEvidence` as one Markdown fenced code block delimited by three-backtick fence lines, then `Result: OK` on a zero exit status or `Result: ERROR` otherwise, covering both non-zero statuses and spawn failures. Runtime is dominated by external command execution. Side effects include process spawning and console output.
   * @param[in] filePath {string} File to analyze.
   * @return {number} `0` on success; `1` on execution or analysis failure.
   * @note Execution routes through `spawnStaticCheckProcess`, selecting system-shell mode when any argument token contains a shell control operator, a double-quote or single-quote character, or whitespace.
   * @satisfies REQ-885, REQ-886, REQ-891, REQ-893, REQ-902, REQ-903
   */
  protected override checkFile(filePath: string): number {
    const result = spawnStaticCheckProcess(this.cmd, [...this.extraArgs, filePath]);
    this.emitLine(this.headerLine(filePath));
    if (result.error) {
      this.emitLine(`  command '${this.cmd}' not found on PATH`);
      this.emitLine("Result: ERROR");
      return 1;
    }
    const renderedEvidence = formatStaticCheckEvidence(`${result.stdout ?? ""}${result.stderr ?? ""}`);
    if (renderedEvidence.length > 0) {
      this.emitLine(renderedEvidence);
    }
    this.emitLine(result.status === 0 ? "Result: OK" : "Result: ERROR");
    return result.status === 0 ? 0 : 1;
  }
}

/**
 * @brief Builds checker-native exclusion arguments for one directory-scan-capable command.
 * @details Maps the normalized command basename onto its native exclusion flag so directory-scan invocations honor the project fixture-root exclusion contract: `cppcheck -i <root>`, `ruff --exclude <root>`, `eslint --ignore-pattern <root>/**`, and `gosec -exclude-dir <root>`. Commands without a native exclusion flag produce no arguments. Runtime is O(r) in exclusion-root count. No side effects occur.
 * @param[in] cmd {string} Configured checker executable name or installation-anchored path.
 * @param[in] excludedDirectoryPaths {string[]} Project-relative fixture-root directories excluded from directory-scan execution.
 * @return {string[]} Ordered exclusion argument tokens appended before directory targets.
 * @satisfies REQ-698, REQ-830
 */
function buildStaticCheckDirScanExclusionArgs(cmd: string, excludedDirectoryPaths: string[]): string[] {
  const builder = STATIC_CHECK_DIR_SCAN_EXCLUSION_ARG_BUILDERS[normalizeStaticCheckDirScanCommand(cmd)];
  if (!builder) {
    return [];
  }
  return excludedDirectoryPaths.flatMap((root) => builder(root));
}

/**
 * @brief Wraps non-empty captured checker evidence in one Markdown fenced code block.
 * @details Trims trailing newline characters, returns the empty string when no evidence remains so empty captured output emits no fence lines, and otherwise joins one three-backtick fence line, the evidence text, and one three-backtick fence line so rendered static-check output obeys Markdown fenced-code semantics. Runtime is O(n) in evidence length. No side effects occur.
 * @param[in] evidence {string} Captured checker stdout plus stderr text.
 * @return {string} The empty string when the trimmed evidence is empty; otherwise one fenced block string with embedded newline separators between fence lines and evidence.
 * @satisfies REQ-893, REQ-886
 */
function formatStaticCheckEvidence(evidence: string): string {
  const trimmedEvidence = evidence.trimEnd();
  if (trimmedEvidence.length === 0) {
    return "";
  }
  return ["```", trimmedEvidence, "```"].join("\n");
}

/**
 * @brief Recognized shell control operator characters triggering shell-mode static-check execution.
 * @details Matches any configured argument token containing a shell control operator `|`, `&`, `;`, `<`, or `>` so operator-bearing command lines such as the shipped `cargo geiger` pipeline `cargo geiger ... --color never 2>&1 | awk ...` execute under the system shell with shell-interpreted `2>&1` stderr redirect and `|` pipe instead of being forwarded as literal argv tokens. Access complexity is O(1).
 * @satisfies REQ-902
 */
const STATIC_CHECK_SHELL_CONTROL_OPERATOR_PATTERN = /[|;&<>]/;

/**
 * @brief Tests whether one static-check argument vector requires system-shell execution.
 * @details Returns `true` when at least one argument token matches `STATIC_CHECK_SHELL_CONTROL_OPERATOR_PATTERN`, contains a double-quote or single-quote character, or contains whitespace, so operator-bearing, quote-bearing, and whitespace-bearing vectors render as shell command lines per REQ-910 while fully plain vectors keep direct argv execution without shell interpretation. Runtime is O(a) in argument count. No side effects occur.
 * @param[in] args {string[]} Candidate argument vector carrying the configured parameters plus appended targets.
 * @return {boolean} `true` when shell-mode execution is required.
 * @satisfies REQ-902, REQ-903
 */
function staticCheckArgumentsRequireShell(args: string[]): boolean {
  return args.some(
    (token) => STATIC_CHECK_SHELL_CONTROL_OPERATOR_PATTERN.test(token) || token.includes('"') || token.includes("'") || /\s/.test(token),
  );
}

/**
 * @brief Renders one shell-mode static-check command line from the executable and its argument vector.
 * @details Emits every double-quote-bearing and single-quote-bearing token verbatim because the stored token already carries its own shell-balanced protective quoting, emits every whitespace-free token verbatim so shell control operators such as the `2>&1` stderr redirect and the `|` pipe stay shell-interpreted by the `shell: true` spawn, wraps every other whitespace-bearing token in double quotes so appended targets and exclusion roots survive shell word splitting, and joins all rendered tokens with single spaces. Runtime is O(n) in total token length. No side effects occur.
 * @param[in] command {string} Resolved or configured executable name or path.
 * @param[in] args {string[]} Complete argument vector rendered into the shell command line.
 * @return {string} Single-space-joined shell command line safe for `shell: true` spawn execution.
 * @warning Double-quote-bearing and single-quote-bearing tokens MUST be shell-balanced in the configuration; the renderer forwards them without validation and the shell strips the protective quotes before the executable observes the arguments.
 * @satisfies REQ-902, REQ-910
 */
function renderStaticCheckShellCommandLine(command: string, args: string[]): string {
  const renderedTokens = [command, ...args].map((token) => {
    if (token.includes('"') || token.includes("'")) {
      return token;
    }
    return /\s/.test(token) ? `"${token}"` : token;
  });
  return renderedTokens.join(" ");
}

/**
 * @brief Spawns one static-check external command selecting direct argv or system-shell execution.
 * @details Delegates plain vectors to `spawnSync` as direct argv with `encoding "utf8"` and the optional working directory; vectors whose tokens carry shell operators, double quotes, single quotes, or whitespace are rendered by `renderStaticCheckShellCommandLine` into one command-line string passed with `shell: true` so shell operators take effect and stored protective quoting is stripped by the shell without the deprecated argv-plus-shell spawn form. Runtime is dominated by external command execution. Side effects include process spawning.
 * @param[in] command {string} Resolved or configured executable name or path.
 * @param[in] args {string[]} Complete argument vector passed to the executable or the shell line.
 * @param[in] options {{ cwd?: string }} Optional execution controls carrying the working directory.
 * @return {SpawnSyncReturns<string>} Spawn result carrying `error`, `status`, `stdout`, and `stderr`.
 * @warning Shell mode forwards double-quote-bearing and single-quote-bearing tokens verbatim per REQ-910; such tokens MUST already be shell-balanced in the configuration.
 * @satisfies REQ-902, REQ-903, REQ-910
 */
function spawnStaticCheckProcess(
  command: string,
  args: string[],
  options: { cwd?: string } = {},
): SpawnSyncReturns<string> {
  const spawnOptions = { encoding: "utf8" as const, ...(options.cwd ? { cwd: options.cwd } : {}) };
  if (staticCheckArgumentsRequireShell(args)) {
    return spawnSync(renderStaticCheckShellCommandLine(command, args), { ...spawnOptions, shell: true });
  }
  return spawnSync(command, args, spawnOptions);
}

/**
 * @brief Emits one executed checker command block for a completed external command invocation.
 * @details Prints the header naming the executed command, then the supplied captured evidence text when non-empty rendered by `formatStaticCheckEvidence` as one Markdown fenced code block delimited by three-backtick fence lines, then the `Result: OK` or `Result: ERROR` result line, and terminates the block with exactly one empty line so every executed checker invocation produces one self-delimiting block regardless of exit status. Runtime is O(n) in emitted text length. Side effect: writes to stdout.
 * @param[in] header {string} Pre-rendered `# Static-Check(...)` header line naming the configured command and its complete executed argument vector.
 * @param[in] failed {boolean} `true` when the command exited non-zero or could not be spawned.
 * @param[in] evidence {string} Captured stdout plus stderr text, or the spawn-failure diagnostic, emitted between the header and the result line.
 * @return {void} No return value.
 * @satisfies REQ-885, REQ-886, REQ-887, REQ-891, REQ-893
 */
function emitStaticCheckCommandBlock(header: string, failed: boolean, evidence: string): void {
  console.log(header);
  const renderedEvidence = formatStaticCheckEvidence(evidence);
  if (renderedEvidence.length > 0) {
    console.log(renderedEvidence);
  }
  console.log(failed ? "Result: ERROR" : "Result: OK");
  console.log("");
}

/**
 * @brief Dispatches one configured static checker over directory roots as a single recursive invocation.
 * @details Resolves the Command executable, appends checker-native exclusion arguments for the supplied fixture roots, executes one process with `[..., params, ...exclusionArgs, ...directoryPaths]` from the project base so checker-native recursive discovery replaces per-file dispatch, and always emits one command block: the `# Static-Check(Command[<cmd>] (scan-by-dir))` header naming the configured command followed by the complete executed argument vector, the captured stdout plus stderr when non-empty, the `Result: OK` or `Result: ERROR` result line, and one trailing empty line. Runtime is dominated by one external command execution. Side effects include PATH probing, process spawning, and console output.
 * @param[in] directoryPaths {string[]} Absolute directory roots passed to the checker.
 * @param[in] langConfig {StaticCheckEntry} Normalized static-check configuration entry carrying `scan-by-dir: true`.
 * @param[in] options {{ projectBase?: string; excludedDirectoryPaths?: string[] }} Optional execution controls.
 * @return {number} Checker exit status where `0` means success and non-zero means failure.
 * @throws {ReqError} Throws for non-Command modules, missing `cmd`, missing directories, or unresolvable executables.
 * @note Execution routes through `spawnStaticCheckProcess`, selecting system-shell mode when any argument token contains a shell control operator, a double-quote or single-quote character, or whitespace.
 * @satisfies REQ-697, REQ-698, REQ-885, REQ-886, REQ-887, REQ-891, REQ-902, REQ-903
 */
export function dispatchStaticCheckForDirectories(
  directoryPaths: string[],
  langConfig: StaticCheckEntry,
  options: { projectBase?: string; excludedDirectoryPaths?: string[] } = {},
): number {
  const moduleName = String(langConfig.module ?? "");
  if (moduleName.toLowerCase() !== "command") {
    throw new ReqError(`Error: static-check module '${moduleName}' does not support scan-by-dir execution.`, 1);
  }
  const cmd = typeof langConfig.cmd === "string" ? langConfig.cmd : undefined;
  if (!cmd) {
    throw new ReqError("Error: Command module requires 'cmd' in static-check config for scan-by-dir execution.", 1);
  }
  const targets = directoryPaths.filter((dir) => fs.existsSync(dir) && fs.statSync(dir).isDirectory());
  if (targets.length === 0) {
    throw new ReqError("Error: no directories resolved for scan-by-dir static check.", 1);
  }
  const resolvedCmd = resolveCheckerExecutable(cmd);
  if (!resolvedCmd) {
    throw new ReqError(`Error: external command '${cmd}' not found on PATH.`, 1);
  }
  const params = Array.isArray(langConfig.params) ? langConfig.params.map(String) : [];
  const excludedDirectoryPaths = (options.excludedDirectoryPaths ?? []).filter((value) => value.trim().length > 0);
  const args = [...params, ...buildStaticCheckDirScanExclusionArgs(cmd, excludedDirectoryPaths), ...targets];
  const header = `# Static-Check(Command[${cmd}] (scan-by-dir)): ${[cmd, ...args].join(" ")}`;
  const result = spawnStaticCheckProcess(resolvedCmd, args, { cwd: options.projectBase });
  if (result.error) {
    emitStaticCheckCommandBlock(header, true, `  command '${cmd}' not found on PATH`);
    return 1;
  }
  emitStaticCheckCommandBlock(
    header,
    result.status !== 0,
    `${result.stdout ?? ""}${result.stderr ?? ""}`.trimEnd(),
  );
  return result.status === 0 ? 0 : 1;
}

/**
 * @brief Dispatches one configured static checker as a single project config-file scan invocation.
 * @details Resolves the Command executable, appends the effective config-file scan arguments resolved from entry-defined `config-scan-args` or the command contract defaults to the configured params, executes one process from the project base so the project-managed configuration file drives checker-native project discovery, and always emits one command block: the `# Static-Check(Command[<cmd>] (scan-by-config))` header naming the configured command followed by the complete executed argument vector, the captured stdout plus stderr when non-empty, the `Result: OK` or `Result: ERROR` result line, and one trailing empty line. Runtime is dominated by one external command execution. Side effects include PATH probing, process spawning, and console output.
 * @param[in] langConfig {StaticCheckEntry} Normalized static-check configuration entry carrying effective `scan-by-config` TRUE.
 * @param[in] options {{ projectBase?: string }} Optional execution controls.
 * @return {number} Checker exit status where `0` means success and non-zero means failure.
 * @throws {ReqError} Throws for non-Command modules, missing `cmd`, non-config-scan-capable commands, or unresolvable executables.
 * @note Execution routes through `spawnStaticCheckProcess`, selecting system-shell mode when any argument token contains a shell control operator, a double-quote or single-quote character, or whitespace.
 * @satisfies REQ-872, REQ-873, REQ-930, REQ-931, REQ-932, REQ-885, REQ-886, REQ-887, REQ-891, REQ-902, REQ-903
 */
export function dispatchStaticCheckForConfig(
  langConfig: StaticCheckEntry,
  options: { projectBase?: string } = {},
): number {
  const moduleName = String(langConfig.module ?? "");
  if (moduleName.toLowerCase() !== "command") {
    throw new ReqError(`Error: static-check module '${moduleName}' does not support scan-by-config execution.`, 1);
  }
  const cmd = typeof langConfig.cmd === "string" ? langConfig.cmd : undefined;
  if (!cmd) {
    throw new ReqError("Error: Command module requires 'cmd' in static-check config for scan-by-config execution.", 1);
  }
  const contract = STATIC_CHECK_CONFIG_SCAN_COMMANDS[normalizeStaticCheckDirScanCommand(cmd)];
  if (!contract) {
    throw new ReqError(`Error: command '${cmd}' does not support scan-by-config execution.`, 1);
  }
  const resolvedCmd = resolveCheckerExecutable(cmd);
  if (!resolvedCmd) {
    throw new ReqError(`Error: external command '${cmd}' not found on PATH.`, 1);
  }
  const params = Array.isArray(langConfig.params) ? langConfig.params.map(String) : [];
  const scanArgs = resolveStaticCheckEntryConfigScanArgs(langConfig, cmd);
  const projectBase = options.projectBase ?? process.cwd();
  const header = `# Static-Check(Command[${cmd}] (scan-by-config)): ${[cmd, ...params, ...scanArgs].join(" ")}`;
  const result = spawnStaticCheckProcess(resolvedCmd, [...params, ...scanArgs], { cwd: projectBase });
  if (result.error) {
    emitStaticCheckCommandBlock(header, true, `  command '${cmd}' not found on PATH`);
    return 1;
  }
  emitStaticCheckCommandBlock(
    header,
    result.status !== 0,
    `${result.stdout ?? ""}${result.stderr ?? ""}`.trimEnd(),
  );
  return result.status === 0 ? 0 : 1;
}

/**
 * @brief Dispatches one configured static checker as one batched per-file invocation over explicit file targets.
 * @details Resolves the Command executable, strips the recognized `tsc` `--ignoreConfig` pseudo-parameter, appends the effective fallback arguments resolved from entry-defined `config-fallback-args` or the command contract defaults to the configured params, executes one process carrying every supplied file path from the project base so the batched `{} +`-style fallback invocation replaces one-process-per-file dispatch when the project-managed configuration file is absent, and always emits one command block: the `# Static-Check(Command[<cmd>] (scan-by-file))` header naming the configured command followed by the complete executed argument vector, the captured stdout plus stderr when non-empty, the `Result: OK` or `Result: ERROR` result line, and one trailing empty line. Runtime is dominated by one external command execution. Side effects include PATH probing, process spawning, and console output.
 * @param[in] filePaths {string[]} Absolute file targets collected for the checker language.
 * @param[in] langConfig {StaticCheckEntry} Normalized static-check configuration entry carrying effective `scan-by-config` TRUE with an absent command config file.
 * @param[in] options {{ projectBase?: string }} Optional execution controls.
 * @return {number} Checker exit status where `0` means success and non-zero means failure.
 * @throws {ReqError} Throws for non-Command modules, missing `cmd`, empty file targets, non-config-scan-capable commands, or unresolvable executables.
 * @note Execution routes through `spawnStaticCheckProcess`, selecting system-shell mode when any argument token contains a shell control operator, a double-quote or single-quote character, or whitespace.
 * @satisfies REQ-864, REQ-875, REQ-931, REQ-932, REQ-885, REQ-886, REQ-887, REQ-891, REQ-902, REQ-903
 */
export function dispatchStaticCheckForFiles(
  filePaths: string[],
  langConfig: StaticCheckEntry,
  options: { projectBase?: string } = {},
): number {
  const moduleName = String(langConfig.module ?? "");
  if (moduleName.toLowerCase() !== "command") {
    throw new ReqError(`Error: static-check module '${moduleName}' does not support batched per-file execution.`, 1);
  }
  const cmd = typeof langConfig.cmd === "string" ? langConfig.cmd : undefined;
  if (!cmd) {
    throw new ReqError("Error: Command module requires 'cmd' in static-check config for batched per-file execution.", 1);
  }
  const contract = STATIC_CHECK_CONFIG_SCAN_COMMANDS[normalizeStaticCheckDirScanCommand(cmd)];
  if (!contract) {
    throw new ReqError(`Error: command '${cmd}' does not support batched per-file fallback execution.`, 1);
  }
  if (filePaths.length === 0) {
    throw new ReqError("Error: no files resolved for batched per-file static check.", 1);
  }
  const resolvedCmd = resolveCheckerExecutable(cmd);
  if (!resolvedCmd) {
    throw new ReqError(`Error: external command '${cmd}' not found on PATH.`, 1);
  }
  const params = Array.isArray(langConfig.params) ? langConfig.params.map(String) : [];
  const fallbackArgs = resolveStaticCheckEntryConfigFallbackArgs(langConfig, cmd);
  const projectBase = options.projectBase ?? process.cwd();
  const args = [
    ...filterStaticCheckTscIgnoreConfigArgs(cmd, [...params, ...fallbackArgs]),
    ...filePaths,
  ];
  const header = `# Static-Check(Command[${cmd}] (scan-by-file)): ${[cmd, ...args].join(" ")}`;
  const result = spawnStaticCheckProcess(resolvedCmd, args, { cwd: projectBase });
  if (result.error) {
    emitStaticCheckCommandBlock(header, true, `  command '${cmd}' not found on PATH`);
    return 1;
  }
  emitStaticCheckCommandBlock(
    header,
    result.status !== 0,
    `${result.stdout ?? ""}${result.stderr ?? ""}`.trimEnd(),
  );
  return result.status === 0 ? 0 : 1;
}

/**
 * @brief Filters captured crate-level checker evidence lines that reference excluded fixture roots.
 * @details Splits the captured checker output into lines and drops every line containing an excluded fixture-root token in absolute or project-relative form, with path separators normalized to `/`, because crate-level commands such as `cargo clippy` and `cargo geiger` expose no checker-native directory-exclusion flags. Runtime is O(l * r) in evidence-line and exclusion-token count. No side effects occur.
 * @param[in] evidence {string} Captured checker stdout plus stderr text.
 * @param[in] excludedDirectoryPaths {string[]} Fixture-root directories, absolute or project-relative.
 * @param[in] projectBase {string} Absolute project root used to resolve relative roots.
 * @return {string} Evidence text with fixture-referencing lines removed.
 * @satisfies REQ-852
 */
function filterCrateEvidenceLines(
  evidence: string,
  excludedDirectoryPaths: string[],
  projectBase: string,
): string {
  const tokens = excludedDirectoryPaths
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
    .flatMap((root) => {
      const absoluteRoot = path.isAbsolute(root) ? root : path.resolve(projectBase, root);
      return [absoluteRoot, path.relative(projectBase, absoluteRoot)];
    })
    .map((token) => token.split(path.sep).join("/"))
    .filter((token) => token.length > 0);
  if (tokens.length === 0) {
    return evidence;
  }
  return evidence
    .split("\n")
    .filter((line) => {
      const normalizedLine = line.split("\\").join("/");
      return !tokens.some((token) => normalizedLine.includes(token));
    })
    .join("\n");
}

/**
 * @brief Dispatches one configured static checker as a single crate-level invocation.
 * @details Resolves the Command executable, executes one process carrying only the configured params from the project base without file or directory targets, filters captured evidence through `filterCrateEvidenceLines` so fixture-root references never reach the report, and always emits one command block: the `# Static-Check(Command[<cmd>] (scan-by-crate))` header naming the configured command followed by its params, the filtered captured output when non-empty, the `Result: OK` or `Result: ERROR` result line, and one trailing empty line. A missing crate manifest surfaces as a `Result: ERROR` block carrying the cargo diagnostic. Runtime is dominated by one external command execution. Side effects include PATH probing, process spawning, and console output.
 * @param[in] langConfig {StaticCheckEntry} Normalized static-check configuration entry carrying effective `scan-by-crate` TRUE.
 * @param[in] options {{ projectBase?: string; excludedDirectoryPaths?: string[] }} Optional execution controls.
 * @return {number} Checker exit status where `0` means success and non-zero means failure.
 * @throws {ReqError} Throws for non-Command modules, missing `cmd`, or unresolvable executables.
 * @note Execution routes through `spawnStaticCheckProcess`, selecting system-shell mode when any argument token contains a shell control operator, a double-quote or single-quote character, or whitespace.
 * @satisfies REQ-851, REQ-852, REQ-885, REQ-886, REQ-887, REQ-891, REQ-902, REQ-903
 */
export function dispatchStaticCheckForCrate(
  langConfig: StaticCheckEntry,
  options: { projectBase?: string; excludedDirectoryPaths?: string[] } = {},
): number {
  const moduleName = String(langConfig.module ?? "");
  if (moduleName.toLowerCase() !== "command") {
    throw new ReqError(`Error: static-check module '${moduleName}' does not support scan-by-crate execution.`, 1);
  }
  const cmd = typeof langConfig.cmd === "string" ? langConfig.cmd : undefined;
  if (!cmd) {
    throw new ReqError("Error: Command module requires 'cmd' in static-check config for scan-by-crate execution.", 1);
  }
  const resolvedCmd = resolveCheckerExecutable(cmd);
  if (!resolvedCmd) {
    throw new ReqError(`Error: external command '${cmd}' not found on PATH.`, 1);
  }
  const params = Array.isArray(langConfig.params) ? langConfig.params.map(String) : [];
  const projectBase = options.projectBase ?? process.cwd();
  const header = `# Static-Check(Command[${cmd}] (scan-by-crate)): ${[cmd, ...params].join(" ")}`;
  const result = spawnStaticCheckProcess(resolvedCmd, params, { cwd: projectBase });
  if (result.error) {
    emitStaticCheckCommandBlock(header, true, `  command '${cmd}' not found on PATH`);
    return 1;
  }
  emitStaticCheckCommandBlock(
    header,
    result.status !== 0,
    filterCrateEvidenceLines(
      `${result.stdout ?? ""}${result.stderr ?? ""}`,
      options.excludedDirectoryPaths ?? [],
      projectBase,
    ).trimEnd(),
  );
  return result.status === 0 ? 0 : 1;
}

/**
 * @brief Tests whether one filesystem path is executable.
 * @details Requires the candidate to exist, be a regular file, and pass `X_OK` access checks. Runtime is O(1). Side effects are limited to filesystem reads.
 * @param[in] candidate {string} Absolute or relative path to inspect.
 * @return {boolean} `true` when the candidate is executable by the current process.
 */
function isExecutableFile(candidate: string): boolean {
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    return false;
  }
  try {
    fs.accessSync(candidate, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * @brief Locates an executable by scanning the current PATH.
 * @details Checks each PATH directory for an executable file named exactly as the requested command. Runtime is O(p) in PATH entry count. Side effects are filesystem reads.
 * @param[in] cmd {string} Executable name to locate.
 * @return {string | undefined} Absolute executable path, or `undefined` when not found.
 */
export function findExecutable(cmd: string): string | undefined {
  if (cmd.includes(path.sep)) {
    return isExecutableFile(cmd) ? path.resolve(cmd) : undefined;
  }
  const pathValue = process.env.PATH ?? "";
  for (const dir of pathValue.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, cmd);
    if (isExecutableFile(candidate)) return candidate;
  }
  return undefined;
}

/**
 * @brief Resolves one checker executable across installation-keyword, explicit-path, and PATH locations.
 * @details Substitutes the `%%INSTALLATION_PATH%%` keyword with the runtime installation path and verifies the resulting explicit path when present, then delegates every other candidate to the `PATH` scan so default configuration resolves user-system executables without probing installation-owned `node_modules/.bin` directories. Runtime is O(p) in PATH entry count plus bounded filesystem metadata checks. Side effects are limited to filesystem reads.
 * @param[in] cmd {string} Executable name, explicit path, or `%%INSTALLATION_PATH%%`-anchored path to resolve.
 * @return {string | undefined} Absolute executable path, or `undefined` when not found in any probed location.
 * @satisfies REQ-023, REQ-037, DES-018, DES-019, REQ-350, REQ-351, REQ-865, REQ-866
 */
export function resolveCheckerExecutable(cmd: string): string | undefined {
  if (cmd.includes("%%INSTALLATION_PATH%%")) {
    const installationPath = getInstallationPath();
    const resolvedPath = cmd.split("%%INSTALLATION_PATH%%").join(installationPath);
    return isExecutableFile(resolvedPath) ? path.resolve(resolvedPath) : undefined;
  }
  return findExecutable(cmd);
}

/**
 * @brief Determines which enabled static-check executables are missing from the runtime environment.
 * @details Iterates every enabled language checker entry in the effective config, resolves each `Command` entry executable through `resolveCheckerExecutable`, and collects the missing command names so the caller can surface one consolidated warning. Runtime is O(l * c * p) where l is language count, c is checker count, and p is PATH entry count. Side effects are limited to filesystem reads.
 * @param[in] config {UseReqConfig} Effective merged configuration.
 * @return {string[]} Unique command names that are enabled but unresolvable.
 * @satisfies REQ-341, REQ-343, REQ-344
 */
export function checkDefaultCheckersAvailability(config: UseReqConfig): string[] {
  const missing = new Set<string>();
  for (const languageConfig of Object.values(config["static-check"] ?? {})) {
    if (languageConfig.enabled !== "enable") {
      continue;
    }
    for (const entry of languageConfig.checkers) {
      if (String(entry.module ?? "").trim().toLowerCase() !== "command") {
        continue;
      }
      const cmd = typeof entry.cmd === "string" ? entry.cmd.trim() : "";
      if (!cmd) {
        continue;
      }
      if (!resolveCheckerExecutable(cmd)) {
        missing.add(cmd);
      }
    }
  }
  return [...missing];
}

/**
 * @brief Reports whether one configured static-check entry has an available executable.
 * @details Gates only `Command` entries carrying a non-empty `cmd`; those resolve through the shared `resolveCheckerExecutable` probe covering `%%INSTALLATION_PATH%%`-anchored paths, explicit paths, and `PATH`. Non-`Command` modules and entries without `cmd` report available so configuration defects surface at dispatch instead of being silently skipped. Runtime is O(p) in PATH entry count. Side effects are limited to filesystem reads.
 * @param[in] langConfig {StaticCheckEntry} Normalized static-check configuration entry.
 * @return {boolean} `true` when the entry is dispatchable or its `Command` executable resolves on the system; `false` when the configured `Command` executable is unavailable.
 * @satisfies REQ-023, REQ-865, REQ-866
 */
export function isStaticCheckEntryExecutableAvailable(langConfig: StaticCheckEntry): boolean {
  if (String(langConfig.module ?? "").trim().toLowerCase() !== "command") {
    return true;
  }
  const cmd = typeof langConfig.cmd === "string" ? langConfig.cmd.trim() : "";
  if (!cmd) {
    return true;
  }
  return resolveCheckerExecutable(cmd) !== undefined;
}

/**
 * @brief Dispatches one configured static checker for a single file.
 * @details Selects the user-facing `Command` implementation by module name, normalizes parameter arrays, and runs exactly one checker instance against the target file; `Command` entries carrying `scan-by-crate: true` and a crate-level-capable command dispatch crate-level execution without the file target. Runtime is dominated by the selected checker. Side effects include console output and possible process spawning.
 * @param[in] filePath {string} Absolute or relative file path to check.
 * @param[in] langConfig {StaticCheckEntry} Normalized static-check configuration entry.
 * @param[in] options {{ projectBase?: string }} Optional execution controls.
 * @return {number} Checker exit status where `0` means success and non-zero means failure.
 * @throws {ReqError} Throws when configuration is incomplete or names an unknown module.
 * @satisfies REQ-854, REQ-885, REQ-886, REQ-887, REQ-891
 */
export function dispatchStaticCheckForFile(
  filePath: string,
  langConfig: StaticCheckEntry,
  options: { projectBase?: string } = {},
): number {
  const moduleName = String(langConfig.module ?? "");
  const params = Array.isArray(langConfig.params) ? langConfig.params.map(String) : [];
  const cmd = typeof langConfig.cmd === "string" ? langConfig.cmd : undefined;
  switch (moduleName.toLowerCase()) {
    case "command":
      if (!cmd) {
        throw new ReqError(`Error: Command module requires 'cmd' in static-check config for '${filePath}'.`, 1);
      }
      if (langConfig["scan-by-crate"] === true && supportsStaticCheckCrateScan(cmd)) {
        return dispatchStaticCheckForCrate(langConfig, options);
      }
      return new StaticCheckCommand(cmd, [filePath], params).run();
    default:
      throw new ReqError(
        `Error: unknown static-check module '${moduleName}'. Valid modules: ${formatStaticCheckModules()}`,
        1,
      );
  }
}

/**
 * @brief Runs the standalone static-check test driver.
 * @details Dispatches the user-facing `command` subcommand without consulting project configuration. Runtime is O(n) in argument count plus checker cost. Side effects include console output and external process spawning.
 * @param[in] argv {string[]} Raw static-check subcommand arguments.
 * @return {number} Checker exit status where `0` means success.
 * @throws {ReqError} Throws when no subcommand is provided, the subcommand is unknown, or required arguments are missing.
 */
export function runStaticCheck(argv: string[]): number {
  if (argv.length === 0) {
    throw new ReqError("Error: --test-static-check requires a subcommand: command.", 1);
  }
  const [subcommand, ...rest] = argv;
  switch (subcommand) {
    case "command": {
      if (rest.length === 0) {
        throw new ReqError("Error: --test-static-check command requires a <cmd> argument.", 1);
      }
      const [cmd, ...files] = rest;
      if (!resolveCheckerExecutable(cmd!)) {
        throw new ReqError(`Error: external command '${cmd}' not found on PATH.`, 1);
      }
      return new StaticCheckCommand(cmd!, files).run();
    }
    default:
      throw new ReqError(
        `Error: unknown --test-static-check subcommand '${subcommand}'. Valid subcommands: command.`,
        1,
      );
  }
}
