/**
 * @file
 * @brief Implements the executable back-end for pi-usereq CLI analysis and static-check commands.
 * @details Centralizes project discovery, git-backed source-file collection, documentation token generation, compression, construct lookup, and static-check dispatch. Runtime depends on the selected command and may include filesystem reads, config writes, and process spawning.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ReqError } from "./errors.js";
import {
  getActiveStaticCheckEntries,
  loadConfig,
  normalizeConfigPaths,
  saveConfig,
  type StaticCheckEntry,
  type UseReqConfig,
} from "./config.js";
import { countFilesMetrics, formatPackSummary } from "./token-counter.js";
import { compressFiles } from "./compress-files.js";
import { searchConstructsInFiles } from "./find-constructs.js";
import { generateCompactReferencesMarkdown, generateMarkdown } from "./generate-markdown.js";
import {
  STATIC_CHECK_EXT_TO_LANG,
  buildStaticCheckEntryIdentity,
  dispatchStaticCheckForConfig,
  dispatchStaticCheckForCrate,
  dispatchStaticCheckForDirectories,
  dispatchStaticCheckForFile,
  dispatchStaticCheckForFiles,
  getStaticCheckConfigScanFileName,
  isStaticCheckEntryExecutableAvailable,
  resolveStaticCheckConfigScanFile,
  supportsStaticCheckConfigScan,
  supportsStaticCheckCrateScan,
  supportsStaticCheckDirScan,
} from "./static-check.js";
import { makeRelativeIfContainsProject } from "./utils.js";
import { hasAnalyzableSourceFiles, NO_SOURCE_STATIC_CHECK_RESULT, writeNoSourcePlaceholderDocument } from "./source-presence.js";

/**
 * @brief Represents the normalized output contract for a tool invocation.
 * @details Every tool emits stdout, stderr, and a numeric exit code so CLI and extension front-ends can handle results uniformly. The interface is compile-time only and adds no runtime cost.
 */
export type StaticCheckExecutionStatus = "pass" | "fail" | "incomplete" | "no_source_code_detected";

export interface ToolResult {
  stdout: string;
  stderr: string;
  code: number;
  status?: StaticCheckExecutionStatus;
  executedCheckers?: string[];
  skippedCheckers?: string[];
  missingCheckers?: string[];
}

/**
 * @brief Lists directory names excluded during source-file collection.
 * @details The set is currently empty but remains configurable as a centralized filter point for future exclusions. Membership checks are O(1).
 */
export const EXCLUDED_DIRS = new Set<string>();
/**
 * @brief Lists source-file extensions accepted by collection and tool workflows.
 * @details Derived from static-check language support so every collected source file can be mapped to a canonical language. Membership checks are O(1).
 */
export const SUPPORTED_EXTENSIONS = new Set([
  ...Object.keys(STATIC_CHECK_EXT_TO_LANG),
  ".h",
  ".hpp",
  ".cc",
  ".cxx",
  ".tsx",
  ".jsx",
  ".cjs",
  ".mts",
  ".cts",
  ".exs",
  ".bash",
  ".zsh",
  ".vh",
  ".svh",
]);

/**
 * @brief Creates a successful tool result payload.
 * @details Wraps stdout and stderr text with exit code `0`. Runtime is O(1). No side effects occur.
 * @param[in] stdout {string} Standard-output text.
 * @param[in] stderr {string} Standard-error text.
 * @return {ToolResult} Successful result object.
 */
function ok(stdout = "", stderr = ""): ToolResult {
  return { stdout, stderr, code: 0 };
}

/**
 * @brief Throws a `ReqError` populated with tool-result stream content.
 * @details Creates a structured failure object, attaches optional stdout and stderr payloads, and throws immediately. Runtime is O(1). Side effect: throws an exception.
 * @param[in] message {string} Primary failure message.
 * @param[in] code {number} Exit code to attach. Defaults to `1`.
 * @param[in] stdout {string} Optional stdout payload.
 * @param[in] stderr {string} Optional stderr payload. Defaults to `message` when omitted.
 * @return {never} This function never returns.
 * @throws {ReqError} Always throws.
 */
function fail(message: string, code = 1, stdout = "", stderr = ""): never {
  const error = new ReqError(message, code);
  (error as ReqError & { stdout?: string; stderr?: string }).stdout = stdout;
  (error as ReqError & { stdout?: string; stderr?: string }).stderr = stderr || message;
  throw error;
}

/**
 * @brief Executes a subprocess synchronously and captures its output.
 * @details Delegates to `spawnSync`, passes through an optional working directory, and forces UTF-8 decoding. Runtime is dominated by external process execution. Side effects include process spawning.
 * @param[in] command {string[]} Executable plus argument vector.
 * @param[in] options {{ cwd?: string }} Optional process-spawn settings.
 * @return {ReturnType<typeof spawnSync>} Captured subprocess result.
 */
function runCapture(command: string[], options: { cwd?: string } = {}) {
  return spawnSync(command[0]!, command.slice(1), {
    cwd: options.cwd,
    encoding: "utf8",
  });
}

/**
 * @brief Collects tracked and untracked source files from configured source directories.
 * @details Uses `git ls-files -z` with NUL-delimited output to enumerate candidate files without octal escaping or whitespace trimming, filters them by configured source roots, excluded directories, and supported extensions, and returns sorted absolute paths. Runtime is O(n log n) in collected file count plus git execution cost. Side effects include process spawning.
 * @param[in] srcDirs {string[]} Configured source-directory roots.
 * @param[in] projectBase {string} Absolute project root.
 * @return {string[]} Sorted absolute source-file paths.
 * @throws {ReqError} Throws when `git ls-files` fails.
 */
export function collectSourceFiles(srcDirs: string[], projectBase: string): string[] {
  const result = runCapture(
    ["git", "-C", projectBase, "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: projectBase },
  );
  if (result.error || result.status !== 0) {
    fail("Error: failed to collect source files with `git ls-files` in project root.", 1);
  }
  const normalizedSrcDirs = srcDirs.map((srcDir) => makeRelativeIfContainsProject(srcDir, projectBase).split(path.sep).join("/").replace(/^\.?\/?/, "").replace(/\/+$/, ""));
  const collected = new Set<string>();
  for (const relPathRaw of result.stdout.split("\0")) {
    if (relPathRaw === "") continue;
    const relPath = relPathRaw.replace(/^\.\//, "");
    if (!relPath) continue;
    if (
      !normalizedSrcDirs.some(
        (srcDir) => srcDir === "" || srcDir === "." || relPath === srcDir || relPath.startsWith(`${srcDir}/`),
      )
    ) {
      continue;
    }
    const relObj = relPath.split("/");
    if (relObj.slice(0, -1).some((part) => EXCLUDED_DIRS.has(part))) continue;
    const ext = path.extname(relPath).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(ext)) continue;
    collected.add(path.resolve(projectBase, relPath));
  }
  return [...collected].sort();
}

/**
 * @brief Builds an ASCII tree from relative file paths.
 * @details Materializes a nested object tree and renders it using box-drawing characters for markdown display. Runtime is O(n log n) in path count due to sorting. No side effects occur.
 * @param[in] paths {string[]} Relative POSIX-style file paths.
 * @return {string} Rendered ASCII tree.
 */
function buildAsciiTree(paths: string[]): string {
  const tree: Record<string, Record<string, unknown> | null> = {};
  for (const relPath of [...paths].sort()) {
    let node = tree;
    const parts = relPath.split("/");
    parts.forEach((part, index) => {
      const isLeaf = index === parts.length - 1;
      if (isLeaf) {
        node[part] ??= null;
      } else {
        node[part] = (node[part] as Record<string, unknown> | null) ?? {};
        node = node[part] as Record<string, Record<string, unknown> | null>;
      }
    });
  }
  const lines = ["."];
  const emit = (branch: Record<string, Record<string, unknown> | null>, prefix = "") => {
    const entries = Object.entries(branch).sort(([a], [b]) => a.localeCompare(b));
    entries.forEach(([name, child], index) => {
      const last = index === entries.length - 1;
      lines.push(`${prefix}${last ? "└── " : "├── "}${name}`);
      if (child && Object.keys(child).length > 0) {
        emit(child as Record<string, Record<string, unknown> | null>, `${prefix}${last ? "    " : "│   "}`);
      }
    });
  };
  emit(tree);
  return lines.join("\n");
}

/**
 * @brief Formats the collected file structure as markdown.
 * @details Converts absolute file paths to project-relative POSIX paths, renders an ASCII tree, and wraps the result in a fenced markdown block. Runtime is O(n log n) in file count. No side effects occur.
 * @param[in] files {string[]} Absolute file paths.
 * @param[in] projectBase {string} Absolute project root.
 * @return {string} Markdown section describing the file structure.
 */
function formatFilesStructureMarkdown(files: string[], projectBase: string): string {
  const relativePaths = files.map((filePath) => path.relative(projectBase, filePath).split(path.sep).join("/"));
  return `# Files Structure\n\`\`\`\n${buildAsciiTree(relativePaths)}\n\`\`\``;
}

/**
 * @brief Resolves and validates the project base directory.
 * @details Uses the supplied path or the current working directory, normalizes it to an absolute path, and verifies that it exists. Runtime is O(1) plus one filesystem existence check. Side effects are limited to filesystem reads.
 * @param[in] projectBase {string | undefined} Optional project-root override.
 * @return {string} Absolute validated project root.
 * @throws {ReqError} Throws when the resolved path does not exist.
 */
export function resolveProjectBase(projectBase?: string): string {
  const base = projectBase ? path.resolve(projectBase) : process.cwd();
  if (!fs.existsSync(base)) {
    fail(`Error: PROJECT_BASE '${base}' does not exist`, 2);
  }
  return base;
}

/**
 * @brief Resolves the project base and effective source-directory list.
 * @details Loads configuration when not supplied, validates that at least one source directory exists in config, and returns both the absolute base path and source-directory array. Runtime is O(s). Side effects are limited to config reads.
 * @param[in] projectBase {string} Candidate project root.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @return {[string, string[]]} Tuple of absolute project base and configured source directories.
 * @throws {ReqError} Throws when no source directories are configured.
 */
export function resolveProjectSrcDirs(projectBase: string, config?: UseReqConfig): [string, string[]] {
  const base = resolveProjectBase(projectBase);
  const effectiveConfig = config ?? loadConfig(base);
  const srcDirs = effectiveConfig["src-dir"];
  if (!Array.isArray(srcDirs) || srcDirs.length === 0) {
    fail("Error: no source directories configured.", 1);
  }
  return [base, srcDirs];
}

/**
 * @brief Loads the merged configuration and persists the complete normalized local and global payloads.
 * @details Resolves the base path, normalizes persisted docs/tests/source directories into project-relative form, writes the complete local payload to `<base-path>/.usereq.conf` plus the complete global payload to `~/.config/pi-usereq/config.json` so absent parameters materialize from documented defaults and default-equal values stay persisted, and returns the in-memory result without persisting runtime-derived path metadata. Runtime is dominated by config I/O. Side effects include complete config persistence.
 * @param[in] projectBase {string} Candidate project root.
 * @return {UseReqConfig} Normalized effective configuration.
 * @satisfies CTN-001, CTN-012, REQ-146, REQ-954, REQ-955, REQ-956
 */
export function loadAndRepairConfig(projectBase: string): UseReqConfig {
  const base = resolveProjectBase(projectBase);
  const config = normalizeConfigPaths(base, loadConfig(base));
  saveConfig(base, config);
  return config;
}

/**
 * @brief Counts tokens and characters for explicit files.
 * @details Filters missing files into stderr warnings, counts metrics for valid files, and returns a formatted summary. Runtime is O(F + S). Side effects are limited to filesystem reads.
 * @param[in] files {string[]} Explicit file paths.
 * @return {ToolResult} Tool result containing the formatted summary and warnings.
 * @throws {ReqError} Throws when no valid files are provided.
 */
export function runFilesTokens(files: string[]): ToolResult {
  const validFiles: string[] = [];
  const stderrLines: string[] = [];
  files.forEach((filePath) => {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      stderrLines.push(`  Warning: skipping (not found): ${filePath}`);
    } else {
      validFiles.push(filePath);
    }
  });
  if (validFiles.length === 0) fail("Error: no valid files provided.", 1, "", stderrLines.join("\n"));
  return ok(`${formatPackSummary(countFilesMetrics(validFiles))}\n`, stderrLines.join("\n"));
}

/**
 * @brief Generates the monolithic summary markdown for explicit files.
 * @details Delegates to `generateMarkdown(...)`, keeps output paths relative to the caller cwd, and returns the Python-compatible summary markdown document through stdout. Runtime is O(F + S). Side effects are limited to filesystem reads and optional stderr logging.
 * @param[in] files {string[]} Explicit file paths.
 * @param[in] cwd {string} Base directory used for relative output paths. Defaults to `process.cwd()`.
 * @param[in] verbose {boolean} When `true`, emit per-file progress diagnostics to stderr.
 * @return {ToolResult} Successful tool result containing monolithic markdown.
 * @satisfies REQ-011, REQ-076, REQ-077, REQ-078, REQ-079
 */
export function runFilesSummarize(files: string[], cwd = process.cwd(), verbose = false): ToolResult {
  try {
    return ok(`${generateMarkdown(files, verbose, cwd)}\n`);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error), 1);
  }
}

/**
 * @brief Compresses explicit files into compact source excerpts.
 * @details Delegates to `compressFiles` using the caller working directory as the relative-output base by default. Runtime is O(F + S). Side effects are limited to filesystem reads and optional stderr logging.
 * @param[in] files {string[]} Explicit file paths.
 * @param[in] cwd {string} Base directory for relative output formatting. Defaults to `process.cwd()`.
 * @param[in] verbose {boolean} When `true`, emit per-file diagnostics to stderr.
 * @return {ToolResult} Successful tool result containing line-numbered compressed output.
 * @satisfies REQ-012, REQ-083
 */
export function runFilesCompress(files: string[], cwd = process.cwd(), verbose = false): ToolResult {
  return ok(`${compressFiles(files, verbose, cwd)}\n`);
}

/**
 * @brief Searches named constructs in explicit files.
 * @details Expects `[TAG, PATTERN, ...FILES]`, validates minimum arity, and delegates to `searchConstructsInFiles`. Runtime is O(F + S + M). Side effects are limited to filesystem reads and optional stderr logging.
 * @param[in] argsList {string[]} Positional argument list containing tag filter, regex pattern, and files.
 * @param[in] verbose {boolean} When `true`, emit diagnostics to stderr.
 * @return {ToolResult} Successful tool result containing construct markdown with as-is numbered excerpts.
 * @throws {ReqError} Throws when required arguments are missing.
 * @satisfies REQ-013, REQ-092
 */
export function runFilesSearch(argsList: string[], verbose = false): ToolResult {
  if (argsList.length < 3) {
    fail("Error: --files-find requires at least TAG, PATTERN, and one FILE.", 1);
  }
  const [tagFilter, pattern, ...files] = argsList;
  return ok(`${searchConstructsInFiles(files, tagFilter!, pattern!, verbose)}\n`);
}

/**
 * @brief Generates the monolithic summary markdown for configured source directories.
 * @details Resolves the project base, collects configured source files, prepends the repository file-structure markdown block, and returns the Python-compatible summary document through stdout. Runtime is O(F log F + S). Side effects are limited to filesystem reads and optional stderr logging.
 * @param[in] projectBase {string} Candidate project root.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @param[in] verbose {boolean} When `true`, emit per-file diagnostics to stderr.
 * @return {ToolResult} Successful tool result containing monolithic markdown.
 * @throws {ReqError} Throws when no source files are found or no file can be analyzed.
 * @satisfies REQ-014, REQ-076, REQ-077, REQ-078, REQ-079
 */
export function runSummarize(projectBase: string, config?: UseReqConfig, verbose = false): ToolResult {
  const [base, srcDirs] = resolveProjectSrcDirs(projectBase, config);
  const files = collectSourceFiles(srcDirs, base);
  if (files.length === 0) fail("Error: no source files found in configured directories.", 1);
  try {
    const filesStructure = formatFilesStructureMarkdown(files, base);
    const markdown = generateMarkdown(files, verbose, base);
    return ok(`${filesStructure}\n\n${markdown}\n`);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error), 1);
  }
}

/**
 * @brief Writes configured project references markdown to the canonical docs file.
 * @details Probes the configured `src-dir` git file inventory through `hasAnalyzableSourceFiles(...)` before reference extraction: when no supported source file exists, overwrites `<docs-dir>/REFERENCES.md` with the exact declared `NO_SOURCE_REFERENCES_PLACEHOLDER` payload through `writeNoSourcePlaceholderDocument(...)` and returns the status-only stdout `success` without invoking source extraction, matching the `/req-references` no-source branch; otherwise reuses `runSummarize(...)` to generate the same file-structure-plus-summary markdown, resolves `<docs-dir>/REFERENCES.md` from the effective project configuration, overwrites the target file, and returns the status-only stdout `success`. Runtime is O(F log F + S) plus one `git ls-files` probe and one file write. Side effects include subprocess creation and filesystem writes.
 * @param[in] projectBase {string} Candidate project root.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @param[in] verbose {boolean} When `true`, emit per-file diagnostics to stderr during summary generation.
 * @return {ToolResult} Successful tool result containing the status-only stdout payload for both the generated and the no-source placeholder outcomes.
 * @throws {ReqError} Throws when the git file inventory cannot be collected, when summary generation fails for a non-empty inventory, or when the placeholder or generated file write fails.
 * @satisfies REQ-293, REQ-294, REQ-300, REQ-620, REQ-622
 */
export function runReferences(projectBase: string, config?: UseReqConfig, verbose = false): ToolResult {
  const base = resolveProjectBase(projectBase);
  const effectiveConfig = config ?? loadConfig(base);
  if (!hasAnalyzableSourceFiles(base, effectiveConfig)) {
    writeNoSourcePlaceholderDocument(base, effectiveConfig, "REFERENCES.md");
    return ok("success\n");
  }
  const [resolvedBase, srcDirs] = resolveProjectSrcDirs(base, effectiveConfig);
  const files = collectSourceFiles(srcDirs, resolvedBase);
  if (files.length === 0) {
    writeNoSourcePlaceholderDocument(base, effectiveConfig, "REFERENCES.md");
    return ok("success\n");
  }
  const docsDir = effectiveConfig["docs-dir"].replace(/[/\\]+$/, "");
  const referencesPath = path.join(base, docsDir, "REFERENCES.md");
  const requirementsPath = path.join(base, docsDir, "REQUIREMENTS.md");
  try {
    const filesStructure = formatFilesStructureMarkdown(files, resolvedBase);
    const compactMarkdown = generateCompactReferencesMarkdown(files, verbose, resolvedBase, requirementsPath);
    fs.writeFileSync(referencesPath, `${filesStructure}\n\n${compactMarkdown}\n`, "utf8");
    return ok("success\n");
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error), 1);
  }
}

/**
 * @brief Compresses all source files from configured source directories.
 * @details Resolves the project base, collects source files, and delegates to `compressFiles`. Runtime is O(F + S). Side effects are limited to filesystem reads and optional stderr logging.
 * @param[in] projectBase {string} Candidate project root.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @param[in] verbose {boolean} When `true`, emit per-file diagnostics to stderr.
 * @return {ToolResult} Successful tool result containing line-numbered compressed output.
 * @throws {ReqError} Throws when no source files are found.
 * @satisfies REQ-012, REQ-015, REQ-083
 */
export function runCompress(projectBase: string, config?: UseReqConfig, verbose = false): ToolResult {
  const [base, srcDirs] = resolveProjectSrcDirs(projectBase, config);
  const files = collectSourceFiles(srcDirs, base);
  if (files.length === 0) fail("Error: no source files found in configured directories.", 1);
  return ok(`${compressFiles(files, verbose, base)}\n`);
}

/**
 * @brief Searches named constructs across configured project source files.
 * @details Resolves the project base, collects source files, delegates to `searchConstructsInFiles`, and converts thrown search errors into structured `ReqError` failures. Runtime is O(F + S + M). Side effects are limited to filesystem reads and optional stderr logging.
 * @param[in] projectBase {string} Candidate project root.
 * @param[in] tagFilter {string} Pipe-delimited tag filter.
 * @param[in] pattern {string} Regular expression applied to construct names.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @param[in] verbose {boolean} When `true`, emit diagnostics to stderr.
 * @return {ToolResult} Successful tool result containing construct markdown with as-is numbered excerpts.
 * @throws {ReqError} Throws when no source files are found or the search fails.
 * @satisfies REQ-013, REQ-016, REQ-092
 */
export function runSearch(projectBase: string, tagFilter: string, pattern: string, config?: UseReqConfig, verbose = false): ToolResult {
  const [base, srcDirs] = resolveProjectSrcDirs(projectBase, config);
  const files = collectSourceFiles(srcDirs, base);
  if (files.length === 0) fail("Error: no source files found in configured directories.", 1);
  try {
    return ok(`${searchConstructsInFiles(files, tagFilter, pattern, verbose)}\n`);
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error), 1);
  }
}

/**
 * @brief Counts tokens for canonical documentation files.
 * @details Loads the configured docs directory, selects `REQUIREMENTS.md`, `WORKFLOW.md`, and `REFERENCES.md` when present, and delegates to `runFilesTokens`. Runtime is O(F + S). Side effects are limited to filesystem reads.
 * @param[in] projectBase {string} Candidate project root.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @return {ToolResult} Tool result containing documentation token metrics.
 * @throws {ReqError} Throws when no canonical docs files exist.
 */
export function runTokens(projectBase: string, config?: UseReqConfig): ToolResult {
  const base = resolveProjectBase(projectBase);
  const effectiveConfig = config ?? loadConfig(base);
  const docsDir = effectiveConfig["docs-dir"].replace(/[/\\]+$/, "");
  const docsPath = path.join(base, docsDir);
  const canonicalNames = ["REQUIREMENTS.md", "WORKFLOW.md", "REFERENCES.md"];
  const files = canonicalNames.map((name) => path.join(docsPath, name)).filter((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
  if (files.length === 0) fail("Error: no canonical docs files found in --docs-dir.", 1);
  return runFilesTokens(files);
}

/**
 * @brief Runs configured static checks for explicit files.
 * @details Loads the effective static-check config, resolves the active checker list per file-extension language through the per-language enable flag, skips configured `Command` entries whose executable is unavailable with at most one deterministic stderr diagnostic per entry before continuing with the next configured entry, captures the printed command block of every dispatched entry — the `# Static-Check(...)` header naming the executed command and its file target, the captured stdout plus stderr when non-empty, the `Result: OK` or `Result: ERROR` result line, and one trailing empty line — in execution order, and aggregates stderr warnings for invalid paths. Runtime is O(F * C) plus availability probing and external checker cost. Side effects include filesystem reads, stdout interception, and process spawning.
 * @param[in] files {string[]} Explicit file paths.
 * @param[in] projectBase {string} Candidate project root.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @return {ToolResult} Aggregated static-check result.
 * @satisfies REQ-700, REQ-865, REQ-866, REQ-867, REQ-868, REQ-885, REQ-886, REQ-887, REQ-888, REQ-891
 */
export function runFilesStaticCheck(files: string[], projectBase: string, config?: UseReqConfig): ToolResult {
  const base = resolveProjectBase(projectBase);
  const effectiveConfig = config ?? loadConfig(base);
  const scConfig = effectiveConfig["static-check"] ?? {};
  let stderr = "";
  let overall = 0;
  let stdout = "";
  const warnedUnavailableIdentities = new Set<string>();
  const executedCheckers = new Set<string>();
  const skippedCheckers = new Set<string>();
  const missingCheckers = new Set<string>();
  let matchedSupportedFile = false;
  for (const rawPath of files) {
    if (!fs.existsSync(rawPath) || !fs.statSync(rawPath).isFile()) {
      stderr += `${stderr ? "\n" : ""}  Warning: skipping (not found or not a file): ${rawPath}`;
      continue;
    }
    const filePath = path.resolve(rawPath);
    const lang = STATIC_CHECK_EXT_TO_LANG[path.extname(filePath).toLowerCase()];
    if (!lang) continue;
    matchedSupportedFile = true;
    const langConfigs = getActiveStaticCheckEntries(scConfig, lang);
    for (const langConfig of langConfigs) {
      const checkerLabel = `${lang}:${typeof langConfig.cmd === "string" && langConfig.cmd.trim() !== "" ? langConfig.cmd.trim() : langConfig.module}`;
      if (!isStaticCheckEntryExecutableAvailable(langConfig)) {
        const identity = buildStaticCheckEntryIdentity(lang, langConfig);
        skippedCheckers.add(checkerLabel);
        missingCheckers.add(checkerLabel);
        if (!warnedUnavailableIdentities.has(identity)) {
          warnedUnavailableIdentities.add(identity);
          stderr = recordUnavailableStaticCheckerSkip(stderr, lang, langConfig);
        }
        continue;
      }
      executedCheckers.add(checkerLabel);
      stdout += captureStaticCheckOutput(() => {
        const rc = dispatchStaticCheckForFile(filePath, langConfig, {
          projectBase: base,
        });
        if (rc !== 0) overall = 1;
      });
    }
  }
  const status: StaticCheckExecutionStatus = !matchedSupportedFile
    ? "no_source_code_detected"
    : overall !== 0
      ? "fail"
      : missingCheckers.size > 0 || executedCheckers.size === 0
        ? "incomplete"
        : "pass";
  return {
    stdout,
    stderr,
    code: overall,
    status,
    executedCheckers: [...executedCheckers],
    skippedCheckers: [...skippedCheckers],
    missingCheckers: [...missingCheckers],
  };
}

/**
 * @brief Captures stdout text emitted by one static-check dispatch callback.
 * @details Temporarily replaces `process.stdout.write` with an accumulating shim so checker output joins the aggregated tool stdout without leaking to the console. Runtime is O(n) in captured output size. Side effect: temporarily mutates `process.stdout.write`.
 * @param[in] operation {() => void} Checker dispatch callback whose console output is captured.
 * @return {string} Captured stdout text.
 */
function captureStaticCheckOutput(operation: () => void): string {
  const previousWrite = process.stdout.write.bind(process.stdout);
  let captured = "";
  (process.stdout.write as unknown as (chunk: string | Uint8Array) => boolean) = ((chunk: string | Uint8Array) => {
    captured += typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
    return true;
  }) as unknown as typeof process.stdout.write;
  try {
    operation();
  } finally {
    process.stdout.write = previousWrite;
  }
  return captured;
}

/**
 * @brief Resolves the directory-scan target roots for project static-check execution.
 * @details Resolves every configured selection directory (`src-dir` entries plus `tests-dir`) against the project base in configured order, deduplicates absolute paths, and keeps only directories that contain at least one selected file so recursive checker invocations never target empty or unrelated roots. Runtime is O(d * f) in selection-directory and selected-file count. Side effects are limited to filesystem reads.
 * @param[in] selectionDirs {string[]} Configured selection-directory roots.
 * @param[in] files {string[]} Absolute selected file paths after fixture exclusion.
 * @param[in] base {string} Absolute project root.
 * @return {string[]} Deduplicated absolute directory-scan target paths in configured order.
 */
function resolveStaticCheckDirScanTargets(selectionDirs: string[], files: string[], base: string): string[] {
  const targets: string[] = [];
  for (const selectionDir of selectionDirs) {
    const absoluteDir = path.resolve(base, selectionDir);
    if (targets.includes(absoluteDir)) {
      continue;
    }
    if (!fs.existsSync(absoluteDir) || !fs.statSync(absoluteDir).isDirectory()) {
      continue;
    }
    if (files.some((filePath) => filePath === absoluteDir || filePath.startsWith(`${absoluteDir}${path.sep}`))) {
      targets.push(absoluteDir);
    }
  }
  return targets;
}

/**
 * @brief Appends one unavailable-checker skip diagnostic to aggregated static-check stderr.
 * @details Emits the deterministic residual line `  Warning: skipping unavailable static checker '<cmd>' for language '<language>'.` joined to prior stderr by a single newline so `details.execution` records at most one diagnostic per skipped checker entry per run. Runtime is O(1). No external state is mutated.
 * @param[in] stderr {string} Aggregated stderr text accumulated so far.
 * @param[in] language {string} Canonical language name whose configured entry is skipped.
 * @param[in] langConfig {StaticCheckEntry} Skipped static-check configuration entry supplying the unavailable command.
 * @return {string} Aggregated stderr text including the new skip diagnostic.
 * @satisfies REQ-866, REQ-868
 */
function recordUnavailableStaticCheckerSkip(stderr: string, language: string, langConfig: StaticCheckEntry): string {
  const cmd = typeof langConfig.cmd === "string" ? langConfig.cmd.trim() : "";
  const line = `  Warning: skipping unavailable static checker '${cmd}' for language '${language}'.`;
  return `${stderr ? `${stderr}\n` : ""}${line}`;
}

/**
 * @brief Appends one missing-config-file fallback warning to aggregated static-check stderr.
 * @details Emits the deterministic residual line `  Warning: static-check config file '<config-file>' not found for checker '<cmd>' in language '<language>'; falling back to per-file scan.` joined to prior stderr by a single newline so `details.execution` records at most one diagnostic per fallback checker entry per run. Runtime is O(1). No external state is mutated.
 * @param[in] stderr {string} Aggregated stderr text accumulated so far.
 * @param[in] language {string} Canonical language name whose configured entry falls back.
 * @param[in] langConfig {StaticCheckEntry} Fallback static-check configuration entry supplying the command.
 * @return {string} Aggregated stderr text including the new fallback warning.
 * @satisfies REQ-874
 */
function recordMissingConfigScanFallbackWarning(
  stderr: string,
  language: string,
  langConfig: StaticCheckEntry,
): string {
  const cmd = typeof langConfig.cmd === "string" ? langConfig.cmd.trim() : "";
  const configFile = getStaticCheckConfigScanFileName(cmd) ?? "tsconfig.json";
  const line = `  Warning: static-check config file '${configFile}' not found for checker '${cmd}' in language '${language}'; falling back to per-file scan.`;
  return `${stderr ? `${stderr}\n` : ""}${line}`;
}

/**
 * @brief Runs configured static checks for project source and test directories.
 * @details Collects source and test files, excludes fixture roots, then dispatches each enabled checker by descending priority: entries with effective `scan-by-config` TRUE and a config-file-scan-capable command either execute exactly once from the project base through `dispatchStaticCheckForConfig` appending the command contract's config-file arguments when the project manages the configuration file, or fall back to one batched per-file invocation through `dispatchStaticCheckForFiles` appending the command contract's fallback arguments with one deterministic missing-config warning when the file is absent, entries with effective `scan-by-crate` TRUE and a crate-level-capable command execute exactly once from the project base through `dispatchStaticCheckForCrate` with fixture-root evidence filtering, entries with effective `scan-by-dir` TRUE and a directory-scan-capable command execute once over the selection directories through `dispatchStaticCheckForDirectories` with checker-native fixture-root exclusion arguments, and every other entry keeps per-file dispatch through `dispatchStaticCheckForFile`. Entries whose `Command` executable is unavailable are skipped before dispatch-mode selection with at most one deterministic stderr diagnostic per entry, so unavailability never fails the run and executed checkers alone determine the aggregate exit status. Every executed checker invocation prints one command block — the `# Static-Check(...)` header naming the executed command with its path or file targets, the captured stdout plus stderr when non-empty, the `Result: OK` or `Result: ERROR` result line, and one trailing empty line — appended in execution order: all per-file results first, then directory-scan, crate-scan, config-file scan, and batched fallback invocations in first-encountered language and checker order. Returns the declared `NO_SOURCE_STATIC_CHECK_RESULT` payload with exit code 0 and dispatches no checker when the fixture-filtered selection holds no supported source file. Runtime is O(F * C + D) plus availability probing and external checker cost. Side effects include filesystem reads, stdout interception, and process spawning.
 * @param[in] projectBase {string} Candidate project root.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @return {ToolResult} Aggregated static-check result, or the declared no-source success payload with exit code 0 when the selection holds no supported source file.
 * @throws {ReqError} Throws when the project base or the effective configuration cannot be resolved.
 * @satisfies REQ-696, REQ-697, REQ-698, REQ-813, REQ-814, REQ-851, REQ-852, REQ-865, REQ-866, REQ-867, REQ-868, REQ-871, REQ-872, REQ-874, REQ-875, REQ-885, REQ-886, REQ-887, REQ-888, REQ-891
 */
export function runProjectStaticCheck(projectBase: string, config?: UseReqConfig): ToolResult {
  const base = resolveProjectBase(projectBase);
  const effectiveConfig = config ?? loadConfig(base);
  const selectionDirs = [...effectiveConfig["src-dir"], effectiveConfig["tests-dir"]];
  let files = collectSourceFiles(selectionDirs, base);
  const testsDirRel = makeRelativeIfContainsProject(effectiveConfig["tests-dir"], base).split(path.sep).join("/").replace(/^\.?\/?/, "").replace(/\/+$/, "");
  const fixtureRoots = new Set(["tests/fixtures", testsDirRel ? `${testsDirRel}/fixtures` : "fixtures"]);
  files = files.filter((filePath) => {
    const rel = path.relative(base, filePath).split(path.sep).join("/");
    return ![...fixtureRoots].some((fixtureRoot) => rel === fixtureRoot || rel.startsWith(`${fixtureRoot}/`));
  });
  if (files.length === 0) {
    return {
      stdout: NO_SOURCE_STATIC_CHECK_RESULT,
      stderr: "",
      code: 0,
      status: "no_source_code_detected",
      executedCheckers: [],
      skippedCheckers: [],
      missingCheckers: [],
    };
  }
  files = files.map((filePath) => path.resolve(filePath));
  const scConfig = effectiveConfig["static-check"] ?? {};
  const existingFixtureRoots = [...fixtureRoots].filter((fixtureRoot) => {
    const absoluteRoot = path.join(base, fixtureRoot);
    return fs.existsSync(absoluteRoot) && fs.statSync(absoluteRoot).isDirectory();
  });
  const dirScanTargets = resolveStaticCheckDirScanTargets(selectionDirs, files, base);
  const seenDirScanIdentities = new Set<string>();
  const dirScanEntries: Array<{ language: string; langConfig: StaticCheckEntry }> = [];
  const seenCrateScanIdentities = new Set<string>();
  const crateScanEntries: Array<{ language: string; langConfig: StaticCheckEntry }> = [];
  const seenConfigScanIdentities = new Set<string>();
  const configScanEntries: Array<{ language: string; langConfig: StaticCheckEntry }> = [];
  const configScanFallbackIndex = new Map<string, number>();
  const configScanFallbacks: { language: string; langConfig: StaticCheckEntry; filePaths: string[] }[] = [];
  const configScanFilePresence = new Map<string, string | undefined>();
  let stderr = "";
  let overall = 0;
  let stdout = "";
  const warnedUnavailableIdentities = new Set<string>();
  const executedCheckers = new Set<string>();
  const skippedCheckers = new Set<string>();
  const missingCheckers = new Set<string>();
  const formatCheckerLabel = (language: string, entry: StaticCheckEntry): string =>
    `${language}:${typeof entry.cmd === "string" && entry.cmd.trim() !== "" ? entry.cmd.trim() : entry.module}`;
  for (const filePath of files) {
    const lang = STATIC_CHECK_EXT_TO_LANG[path.extname(filePath).toLowerCase()];
    if (!lang) continue;
    const langConfigs = getActiveStaticCheckEntries(scConfig, lang);
    for (const langConfig of langConfigs) {
      const checkerLabel = formatCheckerLabel(lang, langConfig);
      if (!isStaticCheckEntryExecutableAvailable(langConfig)) {
        const identity = buildStaticCheckEntryIdentity(lang, langConfig);
        skippedCheckers.add(checkerLabel);
        missingCheckers.add(checkerLabel);
        if (!warnedUnavailableIdentities.has(identity)) {
          warnedUnavailableIdentities.add(identity);
          stderr = recordUnavailableStaticCheckerSkip(stderr, lang, langConfig);
        }
        continue;
      }
      if (
        langConfig["scan-by-config"] === true
        && typeof langConfig.cmd === "string"
        && supportsStaticCheckConfigScan(langConfig.cmd)
      ) {
        const identity = buildStaticCheckEntryIdentity(lang, langConfig);
        if (!configScanFilePresence.has(identity)) {
          configScanFilePresence.set(identity, resolveStaticCheckConfigScanFile(langConfig.cmd, base));
        }
        if (configScanFilePresence.get(identity)) {
          if (!seenConfigScanIdentities.has(identity)) {
            seenConfigScanIdentities.add(identity);
            configScanEntries.push({ language: lang, langConfig });
          }
        } else {
          const fallbackIndex = configScanFallbackIndex.get(identity);
          if (fallbackIndex === undefined) {
            configScanFallbackIndex.set(identity, configScanFallbacks.length);
            configScanFallbacks.push({ language: lang, langConfig, filePaths: [filePath] });
          } else {
            configScanFallbacks[fallbackIndex]!.filePaths.push(filePath);
          }
        }
        continue;
      }
      if (
        langConfig["scan-by-crate"] === true
        && supportsStaticCheckCrateScan(langConfig.cmd)
      ) {
        const identity = buildStaticCheckEntryIdentity(lang, langConfig);
        if (!seenCrateScanIdentities.has(identity)) {
          seenCrateScanIdentities.add(identity);
          crateScanEntries.push({ language: lang, langConfig });
        }
        continue;
      }
      if (
        langConfig["scan-by-dir"] === true
        && supportsStaticCheckDirScan(langConfig.cmd)
        && dirScanTargets.length > 0
      ) {
        const identity = buildStaticCheckEntryIdentity(lang, langConfig);
        if (!seenDirScanIdentities.has(identity)) {
          seenDirScanIdentities.add(identity);
          dirScanEntries.push({ language: lang, langConfig });
        }
        continue;
      }
      executedCheckers.add(checkerLabel);
      stdout += captureStaticCheckOutput(() => {
        const rc = dispatchStaticCheckForFile(filePath, langConfig, {
          projectBase: base,
        });
        if (rc !== 0) overall = 1;
      });
    }
  }
  for (const { language, langConfig } of dirScanEntries) {
    executedCheckers.add(formatCheckerLabel(language, langConfig));
    stdout += captureStaticCheckOutput(() => {
      const rc = dispatchStaticCheckForDirectories(dirScanTargets, langConfig, {
        projectBase: base,
        excludedDirectoryPaths: existingFixtureRoots,
      });
      if (rc !== 0) overall = 1;
    });
  }
  for (const { language, langConfig } of crateScanEntries) {
    executedCheckers.add(formatCheckerLabel(language, langConfig));
    stdout += captureStaticCheckOutput(() => {
      const rc = dispatchStaticCheckForCrate(langConfig, {
        projectBase: base,
        excludedDirectoryPaths: existingFixtureRoots,
      });
      if (rc !== 0) overall = 1;
    });
  }
  for (const { language, langConfig } of configScanEntries) {
    executedCheckers.add(formatCheckerLabel(language, langConfig));
    stdout += captureStaticCheckOutput(() => {
      const rc = dispatchStaticCheckForConfig(langConfig, {
        projectBase: base,
      });
      if (rc !== 0) overall = 1;
    });
  }
  for (const fallback of configScanFallbacks) {
    executedCheckers.add(formatCheckerLabel(fallback.language, fallback.langConfig));
    stderr = recordMissingConfigScanFallbackWarning(stderr, fallback.language, fallback.langConfig);
    stdout += captureStaticCheckOutput(() => {
      const rc = dispatchStaticCheckForFiles(fallback.filePaths, fallback.langConfig, {
        projectBase: base,
      });
      if (rc !== 0) overall = 1;
    });
  }
  const status: StaticCheckExecutionStatus = overall !== 0
    ? "fail"
    : missingCheckers.size > 0 || executedCheckers.size === 0
      ? "incomplete"
      : "pass";
  return {
    stdout,
    stderr,
    code: overall,
    status,
    executedCheckers: [...executedCheckers],
    skippedCheckers: [...skippedCheckers],
    missingCheckers: [...missingCheckers],
  };
}
