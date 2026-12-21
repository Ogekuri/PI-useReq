/**
 * @file
 * @brief Implements SRS-native agent tools: `req-srs-lookup`, `req-trace`, `req-srs-lint`, and `req-test`.
 * @details Provides deterministic requirement lookup, live bidirectional SRS-to-source-to-test traceability, mechanical SRS linting, and bounded test execution so agents can operate on large SRS repositories without loading monolithic documents into context.
 * @satisfies DES-051, REQ-968, REQ-969, REQ-970, REQ-971
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadConfig, type UseReqConfig } from "./config.js";
import { ReqError } from "./errors.js";
import { collectSourceSymbolTraceability } from "./generate-markdown.js";
import { collectSourceFiles, type ToolResult } from "./tool-runner.js";

/**
 * @brief Represents one parsed requirement bullet from `REQUIREMENTS.md`.
 * @satisfies REQ-968, REQ-970
 */
export interface ParsedSrsRequirement {
  id: string;
  prefix: string;
  number: number;
  width: number;
  text: string;
  section: string;
  line: number;
  rawLine: string;
  tombstoned?: boolean;
}

/**
 * @brief Represents the parsed structure of `REQUIREMENTS.md`.
 * @satisfies REQ-968, REQ-970
 */
export interface ParsedSrsDocument {
  requirements: ParsedSrsRequirement[];
  activeRequirements: ParsedSrsRequirement[];
  byId: Map<string, ParsedSrsRequirement>;
  duplicateIds: Array<{ id: string; lines: number[] }>;
  nextIdsByPrefix: Record<string, string>;
}

const REQUIREMENT_BULLET_PATTERN = /^[ \t]*-[ \t]+\*\*([A-Z]{2,6}(?:-[A-Z]{2,6})*)-(\d+)\*\*:[ \t]*(.*)$/;
const TOMBSTONED_BULLET_PATTERN = /^[ \t]*-[ \t]+\*\*([A-Z]{2,6}(?:-[A-Z]{2,6})*)-(\d+)\*\*[ \t]+\[(?:REMOVED|DEPRECATED)\]:[ \t]*(.*)$/i;
const MALFORMED_BULLET_ID_PATTERN = /^[ \t]*-[ \t]+\*\*([A-Za-z0-9_-]+)\*\*:/;
const RFC2119_KEYWORD_PATTERN = /\b(?:MUST NOT|SHOULD NOT|MUST|SHOULD|MAY)\b/;
const FORBIDDEN_SHALL_PATTERN = /\bshall\b/i;
const REQ_ID_TOKEN_PATTERN = /\b([A-Z]{2,6}(?:-[A-Z]{2,6})*)-(\d+)\b/g;
const DEFAULT_TEST_TIMEOUT_MS = 120_000;
const DEFAULT_MAX_TEST_OUTPUT_CHARS = 16_000;

/**
 * @brief Resolves the absolute `<docs-dir>/REQUIREMENTS.md` path for one project base.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] config {UseReqConfig} Effective configuration.
 * @return {string} Absolute path to `REQUIREMENTS.md`.
 */
export function resolveRequirementsDocPath(projectBase: string, config: UseReqConfig): string {
  const docsDir = config["docs-dir"].replace(/[/\\]+$/, "");
  return path.join(path.resolve(projectBase), docsDir, "REQUIREMENTS.md");
}

/**
 * @brief Parses all requirement bullets, section headings, duplicates, and next IDs from `REQUIREMENTS.md`.
 * @param[in] content {string} Raw UTF-8 text of `REQUIREMENTS.md`.
 * @return {ParsedSrsDocument} Structured requirement inventory.
 * @satisfies REQ-968, REQ-970
 */
export function parseSrsDocument(content: string): ParsedSrsDocument {
  const lines = content.split(/\r?\n/);
  const requirements: ParsedSrsRequirement[] = [];
  const byId = new Map<string, ParsedSrsRequirement>();
  const linesById = new Map<string, number[]>();
  const maxByPrefix = new Map<string, { maxNum: number; width: number }>();
  let currentSection = "(root)";
  let inFrontMatter = false;
  let activeFenceChar: "`" | "~" | undefined;
  let activeFenceLen = 0;

  for (let index = 0; index < lines.length; index += 1) {
    const rawLine = lines[index] ?? "";
    const lineNum = index + 1;
    const trimmed = rawLine.trim();

    if (index === 0 && trimmed === "---") {
      inFrontMatter = true;
      continue;
    }
    if (inFrontMatter) {
      if (trimmed === "---" || trimmed === "...") {
        inFrontMatter = false;
      }
      continue;
    }
    if (activeFenceChar !== undefined) {
      const closeMatch = rawLine.match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch?.[1] && closeMatch[1][0] === activeFenceChar && closeMatch[1].length >= activeFenceLen) {
        activeFenceChar = undefined;
        activeFenceLen = 0;
      }
      continue;
    }
    const openMatch = rawLine.match(/^[ \t]{0,3}(`{3,}|~{3,})(.*)$/);
    if (openMatch?.[1]) {
      const marker = openMatch[1];
      const info = openMatch[2] ?? "";
      if (marker[0] === "~" || !info.includes("`")) {
        activeFenceChar = marker[0] as "`" | "~";
        activeFenceLen = marker.length;
        continue;
      }
    }

    const headingMatch = rawLine.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch?.[2]) {
      currentSection = headingMatch[2].trim();
      continue;
    }

    const tombMatch = rawLine.match(TOMBSTONED_BULLET_PATTERN);
    const reqMatch = tombMatch ?? rawLine.match(REQUIREMENT_BULLET_PATTERN);
    if (!reqMatch) {
      continue;
    }
    const prefix = reqMatch[1]!;
    const numStr = reqMatch[2]!;
    const id = `${prefix}-${numStr}`;
    const num = Number.parseInt(numStr, 10);
    const width = Math.max(3, numStr.length);
    const rawText = (reqMatch[3] ?? "").trim();
    const tombstoned = tombMatch !== null || /^\[(?:REMOVED|DEPRECATED)\]/i.test(rawText);
    const entry: ParsedSrsRequirement = {
      id,
      prefix,
      number: num,
      width,
      text: rawText,
      section: currentSection,
      line: lineNum,
      rawLine,
      tombstoned,
    };
    requirements.push(entry);
    if (!byId.has(id)) {
      byId.set(id, entry);
    }
    const existingLines = linesById.get(id) ?? [];
    existingLines.push(lineNum);
    linesById.set(id, existingLines);

    const prevMax = maxByPrefix.get(prefix);
    if (!prevMax || num > prevMax.maxNum) {
      maxByPrefix.set(prefix, { maxNum: num, width: Math.max(prevMax?.width ?? 3, width) });
    }
  }

  const duplicateIds: Array<{ id: string; lines: number[] }> = [];
  for (const [id, idLines] of linesById.entries()) {
    if (idLines.length > 1) {
      duplicateIds.push({ id, lines: idLines });
    }
  }

  const nextIdsByPrefix: Record<string, string> = {};
  for (const prefix of [...maxByPrefix.keys()].sort()) {
    const info = maxByPrefix.get(prefix)!;
    nextIdsByPrefix[prefix] = `${prefix}-${String(info.maxNum + 1).padStart(info.width, "0")}`;
  }

  const activeRequirements = requirements.filter((req) => !req.tombstoned);
  return { requirements, activeRequirements, byId, duplicateIds, nextIdsByPrefix };
}

/**
 * @brief Expands caller-supplied ID tokens and `PREFIX-A..PREFIX-B` ranges into a filter predicate.
 * @param[in] rawIds {readonly string[]} Explicit ID or range tokens.
 * @return {(req: ParsedSrsRequirement) => boolean} Filter predicate matching requested requirements.
 */
function buildIdFilter(rawIds: readonly string[]): (req: ParsedSrsRequirement) => boolean {
  const exact = new Set<string>();
  const ranges: Array<{ prefix: string; start: number; end: number }> = [];
  for (const token of rawIds) {
    const trimmed = token.trim().toUpperCase();
    if (!trimmed) continue;
    const rangeMatch = trimmed.match(/^([A-Z]{2,6}(?:-[A-Z]{2,6})*)-(\d+)\.\.(?:([A-Z]{2,6}(?:-[A-Z]{2,6})*)-)?(\d+)$/);
    if (rangeMatch) {
      const prefix = rangeMatch[1]!;
      const endPrefix = rangeMatch[3] ?? prefix;
      if (endPrefix === prefix) {
        const start = Number.parseInt(rangeMatch[2]!, 10);
        const end = Number.parseInt(rangeMatch[4]!, 10);
        ranges.push({ prefix, start: Math.min(start, end), end: Math.max(start, end) });
        continue;
      }
    }
    exact.add(trimmed);
  }
  return (req: ParsedSrsRequirement): boolean => {
    if (exact.has(req.id)) return true;
    return ranges.some((range) => req.prefix === range.prefix && req.number >= range.start && req.number <= range.end);
  };
}

/**
 * @brief Parameters accepted by `req-srs-lookup`.
 * @satisfies REQ-968
 */
export interface SrsLookupParams {
  ids?: string[];
  prefix?: string;
  section?: string;
  query?: string;
  include_next_ids?: boolean;
  limit?: number;
}

/**
 * @brief Executes `req-srs-lookup` against `<docs-dir>/REQUIREMENTS.md`.
 * @details Filters requirements by exact IDs/ranges, prefix, section substring, and regex/text query without loading the full SRS into model context, and optionally reports the next available ID per prefix. Runtime is O(n) in SRS lines.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] params {SrsLookupParams} Lookup filter parameters.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @return {ToolResult} Compact markdown lookup result.
 * @throws {ReqError} Throws when `REQUIREMENTS.md` is missing or `query` is an invalid regex.
 * @satisfies REQ-968
 */
export function runSrsLookup(
  projectBase: string,
  params: SrsLookupParams = {},
  config?: UseReqConfig,
): ToolResult {
  const base = path.resolve(projectBase);
  const effectiveConfig = config ?? loadConfig(base);
  const srsPath = resolveRequirementsDocPath(base, effectiveConfig);
  if (!fs.existsSync(srsPath) || !fs.statSync(srsPath).isFile()) {
    throw new ReqError(`Error: REQUIREMENTS.md not found at ${srsPath}.`, 1);
  }
  const parsed = parseSrsDocument(fs.readFileSync(srsPath, "utf8"));
  let matches = [...parsed.requirements];

  if (Array.isArray(params.ids) && params.ids.length > 0) {
    const idFilter = buildIdFilter(params.ids);
    matches = matches.filter(idFilter);
  }
  if (typeof params.prefix === "string" && params.prefix.trim() !== "") {
    const prefix = params.prefix.trim().toUpperCase().replace(/-$/, "");
    matches = matches.filter((req) => req.prefix === prefix);
  }
  if (typeof params.section === "string" && params.section.trim() !== "") {
    const needle = params.section.trim().toLowerCase();
    matches = matches.filter((req) => req.section.toLowerCase().includes(needle));
  }
  if (typeof params.query === "string" && params.query.trim() !== "") {
    let regex: RegExp;
    try {
      regex = new RegExp(params.query.trim(), "i");
    } catch (error) {
      throw new ReqError(`Error: invalid query regex '${params.query}': ${error instanceof Error ? error.message : String(error)}`, 1);
    }
    matches = matches.filter((req) => regex.test(req.id) || regex.test(req.text) || regex.test(req.section));
  }

  const limit = typeof params.limit === "number" && Number.isInteger(params.limit) && params.limit > 0
    ? params.limit
    : 100;
  const totalMatched = matches.length;
  const displayed = matches.slice(0, limit);

  const lines: string[] = [
    `# SRS Lookup (${totalMatched} matched / ${parsed.requirements.length} total)`,
    `> Source: \`${path.relative(base, srsPath).split(path.sep).join("/")}\``,
  ];
  if (params.include_next_ids !== false) {
    const nextSummary = Object.entries(parsed.nextIdsByPrefix)
      .map(([prefix, nextId]) => `${prefix}: \`${nextId}\``)
      .join(", ");
    if (nextSummary) {
      lines.push(`> Next IDs: ${nextSummary}`);
    }
  }
  lines.push("");

  if (displayed.length === 0) {
    lines.push("No matching requirements found.");
  } else {
    let lastSection = "";
    for (const req of displayed) {
      if (req.section !== lastSection) {
        lines.push(`## ${req.section}`);
        lastSection = req.section;
      }
      lines.push(`- **${req.id}** (L${req.line}): ${req.text}`);
    }
    if (totalMatched > displayed.length) {
      lines.push("");
      lines.push(`> Truncated: showing ${displayed.length} of ${totalMatched} matches. Refine filters or pass a higher \`limit\`.`);
    }
  }

  return { stdout: `${lines.join("\n")}\n`, stderr: "", code: 0 };
}

/**
 * @brief Recursively collects regular text/source files under a test directory.
 * @details Treats an absent optional test directory (`ENOENT`) as an empty inventory, while failing closed with `ReqError` when the root exists as a non-directory or any directory read fails. Runtime is O(n log n) in collected test-file count.
 * @param[in] rootDir {string} Absolute test root directory.
 * @return {string[]} Sorted absolute file paths excluding `fixtures/` and `node_modules/`.
 * @throws {ReqError} Throws when an existing test root is not a directory or a directory scan fails.
 */
function collectTestFiles(rootDir: string): string[] {
  let rootStat: fs.Stats;
  try {
    rootStat = fs.statSync(rootDir);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code === "ENOENT") {
      return [];
    }
    throw new ReqError(
      `Error: failed to inspect test directory '${rootDir}': ${error instanceof Error ? error.message : String(error)}`,
      1,
    );
  }
  if (!rootStat.isDirectory()) {
    throw new ReqError(`Error: configured tests-dir '${rootDir}' is not a directory.`, 1);
  }
  const results: string[] = [];
  const skipDirs = new Set(["fixtures", "fixtures_attended_results", "node_modules", ".git"]);
  const walk = (dirPath: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch (error) {
      throw new ReqError(
        `Error: failed to scan test directory '${dirPath}': ${error instanceof Error ? error.message : String(error)}`,
        1,
      );
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) {
          walk(path.join(dirPath, entry.name));
        }
      } else if (entry.isFile()) {
        results.push(path.join(dirPath, entry.name));
      }
    }
  };
  walk(rootDir);
  return results.sort();
}

/**
 * @brief Parameters accepted by `req-trace`.
 * @satisfies REQ-969
 */
export interface SrsTraceParams {
  ids?: string[];
  file?: string;
  mode?: "summary" | "full" | "uncovered" | "orphans";
}

/**
 * @brief Executes `req-trace` producing live bidirectional SRS ↔ source ↔ test traceability.
 * @details Cross-references `REQUIREMENTS.md` IDs with `@satisfies` symbols extracted from `src-dir` and requirement-ID references in `tests-dir`. Runtime is O(F + S).
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] params {SrsTraceParams} Trace filtering options.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @return {ToolResult} Structured markdown traceability report.
 * @throws {ReqError} Throws when `REQUIREMENTS.md` is missing.
 * @satisfies REQ-969
 */
export function runSrsTrace(
  projectBase: string,
  params: SrsTraceParams = {},
  config?: UseReqConfig,
): ToolResult {
  const base = path.resolve(projectBase);
  const effectiveConfig = config ?? loadConfig(base);
  const srsPath = resolveRequirementsDocPath(base, effectiveConfig);
  if (!fs.existsSync(srsPath) || !fs.statSync(srsPath).isFile()) {
    throw new ReqError(`Error: REQUIREMENTS.md not found at ${srsPath}.`, 1);
  }
  const parsed = parseSrsDocument(fs.readFileSync(srsPath, "utf8"));
  if (parsed.activeRequirements.length === 0) {
    throw new ReqError(`Error: REQUIREMENTS.md at ${srsPath} contains 0 active requirements.`, 1);
  }
  const srsIdSet = new Set(parsed.activeRequirements.map((req) => req.id));

  const srcFiles = collectSourceFiles(effectiveConfig["src-dir"], base);
  const srcEntries = collectSourceSymbolTraceability(srcFiles, base, { failOnReadError: true });

  const reqToSrc = new Map<string, string[]>();
  const srcFileToReqs = new Map<string, Set<string>>();
  for (const entry of srcEntries) {
    for (const reqId of entry.satisfies) {
      const pointer = `\`${entry.filePath}#${entry.symbolName} (${entry.lines})\``;
      const list = reqToSrc.get(reqId) ?? [];
      if (!list.includes(pointer)) list.push(pointer);
      reqToSrc.set(reqId, list);
      const fileSet = srcFileToReqs.get(entry.filePath) ?? new Set<string>();
      fileSet.add(reqId);
      srcFileToReqs.set(entry.filePath, fileSet);
    }
  }

  const testsDir = path.join(base, effectiveConfig["tests-dir"].replace(/[/\\]+$/, ""));
  const testFiles = collectTestFiles(testsDir);
  const reqToTests = new Map<string, string[]>();
  for (const testFile of testFiles) {
    let content: string;
    try {
      content = fs.readFileSync(testFile, "utf8");
    } catch (error) {
      throw new ReqError(
        `Error: failed to read test file '${testFile}': ${error instanceof Error ? error.message : String(error)}`,
        1,
      );
    }
    const relTestPath = path.relative(base, testFile).split(path.sep).join("/");
    const seen = new Set<string>();
    for (const match of content.matchAll(REQ_ID_TOKEN_PATTERN)) {
      const id = match[0];
      if (!seen.has(id) && (srsIdSet.has(id) || reqToSrc.has(id))) {
        seen.add(id);
        const list = reqToTests.get(id) ?? [];
        list.push(`\`${relTestPath}\``);
        reqToTests.set(id, list);
      }
    }
  }

  const allCodeIds = new Set<string>([...reqToSrc.keys()]);
  const uncovered = [...srsIdSet]
    .filter((id) => !reqToSrc.has(id) && !reqToTests.has(id))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const untested = [...srsIdSet]
    .filter((id) => !reqToTests.has(id))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const orphans = [...allCodeIds]
    .filter((id) => !srsIdSet.has(id))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const out: string[] = [
    "# Requirement Traceability Report",
    `- Total SRS requirements: ${srsIdSet.size}`,
    `- Mapped in \`src/\`: ${[...srsIdSet].filter((id) => reqToSrc.has(id)).length}`,
    `- Referenced in \`tests/\`: ${[...srsIdSet].filter((id) => reqToTests.has(id)).length}`,
    `- Uncovered (neither \`src/\` nor \`tests/\`): ${uncovered.length}`,
    `- Orphan \`@satisfies\` IDs in \`src/\`: ${orphans.length}`,
    "",
  ];

  if (typeof params.file === "string" && params.file.trim() !== "") {
    const normalizedFilter = params.file.trim().split(path.sep).join("/").replace(/^\.\//, "");
    const matchingFiles = [...srcFileToReqs.keys()].filter(
      (filePath) => filePath === normalizedFilter || filePath.includes(normalizedFilter),
    );
    out.push(`## File Impact Filter (\`${normalizedFilter}\`)`);
    if (matchingFiles.length === 0) {
      out.push("No `@satisfies` links found for matching files.");
    } else {
      for (const filePath of matchingFiles.sort()) {
        const ids = [...(srcFileToReqs.get(filePath) ?? [])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
        out.push(`- \`${filePath}\`: ${ids.map((id) => `\`${id}\``).join(", ")}`);
      }
    }
    return { stdout: `${out.join("\n")}\n`, stderr: "", code: 0 };
  }

  if (Array.isArray(params.ids) && params.ids.length > 0) {
    const idFilter = buildIdFilter(params.ids);
    const selectedIds = parsed.requirements.filter(idFilter).map((req) => req.id);
    for (const rawId of params.ids) {
      const normalized = rawId.trim().toUpperCase();
      if (/^[A-Z]{2,6}(?:-[A-Z]{2,6})*-\d+$/.test(normalized) && !selectedIds.includes(normalized)) {
        selectedIds.push(normalized);
      }
    }
    out.push("| Requirement | Status | Source Symbols | Test Files |");
    out.push("|---|---|---|---|");
    for (const id of selectedIds) {
      const inSrs = srsIdSet.has(id);
      const srcLinks = reqToSrc.get(id) ?? [];
      const testLinks = reqToTests.get(id) ?? [];
      const status = !inSrs ? "ORPHAN" : srcLinks.length > 0 || testLinks.length > 0 ? "MAPPED" : "UNCOVERED";
      out.push(`| \`${id}\` | ${status} | ${srcLinks.join(", ") || "—"} | ${testLinks.join(", ") || "—"} |`);
    }
    return { stdout: `${out.join("\n")}\n`, stderr: "", code: 0 };
  }

  const mode = params.mode ?? "summary";
  if (mode === "orphans") {
    out.push(`## Orphan \`@satisfies\` IDs (${orphans.length})`);
    if (orphans.length === 0) {
      out.push("None.");
    } else {
      for (const id of orphans) {
        out.push(`- \`${id}\`: ${(reqToSrc.get(id) ?? []).join(", ")}`);
      }
    }
  } else if (mode === "uncovered") {
    out.push(`## Uncovered Requirements (${uncovered.length})`);
    out.push(uncovered.length > 0 ? uncovered.map((id) => `\`${id}\``).join(", ") : "None.");
    out.push("");
    out.push(`## Untested Requirements (${untested.length})`);
    out.push(untested.length > 0 ? untested.map((id) => `\`${id}\``).join(", ") : "None.");
  } else if (mode === "full") {
    out.push("| Requirement | Source Symbols | Test Files |");
    out.push("|---|---|---|");
    for (const req of parsed.activeRequirements) {
      out.push(`| \`${req.id}\` | ${(reqToSrc.get(req.id) ?? []).join(", ") || "—"} | ${(reqToTests.get(req.id) ?? []).join(", ") || "—"} |`);
    }
  } else {
    if (orphans.length > 0) {
      out.push("## Orphan `@satisfies` IDs");
      for (const id of orphans) {
        out.push(`- \`${id}\`: ${(reqToSrc.get(id) ?? []).join(", ")}`);
      }
      out.push("");
    }
    out.push(`## Uncovered Sample (${Math.min(uncovered.length, 50)} / ${uncovered.length})`);
    out.push(uncovered.length > 0 ? uncovered.slice(0, 50).map((id) => `\`${id}\``).join(", ") : "None.");
  }

  return { stdout: `${out.join("\n")}\n`, stderr: "", code: 0 };
}

/**
 * @brief Executes deterministic `req-srs-lint` validation on `<docs-dir>/REQUIREMENTS.md`.
 * @details Checks duplicate IDs, forbidden `"shall"`, missing RFC 2119 keywords, >35-word bullets, malformed ID prefixes, and broken internal ID cross-references in milliseconds without LLM calls. Runtime is O(n) in SRS size.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @return {ToolResult} Deterministic markdown lint report.
 * @throws {ReqError} Throws when `REQUIREMENTS.md` is missing.
 * @satisfies REQ-970
 */
export function runSrsLint(projectBase: string, config?: UseReqConfig): ToolResult {
  const base = path.resolve(projectBase);
  const effectiveConfig = config ?? loadConfig(base);
  const srsPath = resolveRequirementsDocPath(base, effectiveConfig);
  if (!fs.existsSync(srsPath) || !fs.statSync(srsPath).isFile()) {
    throw new ReqError(`Error: REQUIREMENTS.md not found at ${srsPath}.`, 1);
  }
  const content = fs.readFileSync(srsPath, "utf8");
  const parsed = parseSrsDocument(content);
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const dup of parsed.duplicateIds) {
    errors.push(`Duplicate requirement ID \`${dup.id}\` at lines ${dup.lines.join(", ")}.`);
  }
  if (parsed.activeRequirements.length === 0) {
    errors.push("Empty SRS: 0 active requirements parsed from REQUIREMENTS.md.");
  }

  const lines = content.split(/\r?\n/);
  let inFrontMatter = false;
  let activeFenceChar: "`" | "~" | undefined;
  let activeFenceLen = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const trimmed = line.trim();
    if (index === 0 && trimmed === "---") {
      inFrontMatter = true;
      continue;
    }
    if (inFrontMatter) {
      if (trimmed === "---" || trimmed === "...") inFrontMatter = false;
      continue;
    }
    if (activeFenceChar !== undefined) {
      const closeMatch = line.match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/);
      if (closeMatch?.[1] && closeMatch[1][0] === activeFenceChar && closeMatch[1].length >= activeFenceLen) {
        activeFenceChar = undefined;
        activeFenceLen = 0;
      }
      continue;
    }
    const openMatch = line.match(/^[ \t]{0,3}(`{3,}|~{3,})(.*)$/);
    if (openMatch?.[1]) {
      const marker = openMatch[1];
      const info = openMatch[2] ?? "";
      if (marker[0] === "~" || !info.includes("`")) {
        activeFenceChar = marker[0] as "`" | "~";
        activeFenceLen = marker.length;
        continue;
      }
    }

    const malformed = line.match(MALFORMED_BULLET_ID_PATTERN);
    if (malformed?.[1] && !REQUIREMENT_BULLET_PATTERN.test(line)) {
      const candidate = malformed[1];
      if (/[0-9]/.test(candidate) && candidate.includes("-")) {
        errors.push(`L${index + 1}: Malformed requirement ID \`${candidate}\` (expected \`<UPPERCASE-PREFIX>-<DIGITS>\`).`);
      }
    }
  }

  const definedPrefixes = new Set(parsed.requirements.map((req) => req.prefix));
  for (const req of parsed.activeRequirements) {
    const proseWithoutInlineCode = req.text.replace(/`[^`]*`/g, " ");
    if (FORBIDDEN_SHALL_PATTERN.test(proseWithoutInlineCode)) {
      errors.push(`L${req.line} (${req.id}): Contains forbidden RFC 2119 term "shall".`);
    }
    if (!RFC2119_KEYWORD_PATTERN.test(req.text)) {
      errors.push(`L${req.line} (${req.id}): Missing RFC 2119 keyword (MUST, MUST NOT, SHOULD, SHOULD NOT, MAY).`);
    }
    const wordCount = req.text.split(/\s+/).filter(Boolean).length;
    if (wordCount > 35) {
      warnings.push(`L${req.line} (${req.id}): Exceeds 35-word target (${wordCount} words).`);
    }
    for (const refMatch of req.text.matchAll(REQ_ID_TOKEN_PATTERN)) {
      const refId = refMatch[0];
      const refPrefix = refMatch[1] ?? "";
      if (refId !== req.id && definedPrefixes.has(refPrefix) && !parsed.byId.has(refId)) {
        errors.push(`L${req.line} (${req.id}): Broken internal cross-reference to \`${refId}\`.`);
      }
    }
  }

  const verdict = errors.length === 0 ? "OK" : "FAIL";
  const out: string[] = [
    `# SRS Lint Verdict: ${verdict}`,
    `- File: \`${path.relative(base, srsPath).split(path.sep).join("/")}\``,
    `- Requirements parsed: ${parsed.activeRequirements.length}`,
    `- Errors: ${errors.length}`,
    `- Warnings (>35 words): ${warnings.length}`,
    "",
  ];
  if (errors.length > 0) {
    out.push("## Errors");
    for (const err of errors.slice(0, 100)) {
      out.push(`- ${err}`);
    }
    if (errors.length > 100) {
      out.push(`- ... (${errors.length - 100} additional errors omitted)`);
    }
    out.push("");
  }
  if (warnings.length > 0) {
    out.push("## Warnings");
    for (const warn of warnings.slice(0, 50)) {
      out.push(`- ${warn}`);
    }
    if (warnings.length > 50) {
      out.push(`- ... (${warnings.length - 50} additional warnings omitted)`);
    }
  }

  return { stdout: `${out.join("\n")}\n`, stderr: "", code: 0 };
}

/**
 * @brief Parameters accepted by `req-test`.
 * @satisfies REQ-971
 */
export interface RunProjectTestsParams {
  command?: string;
  pattern?: string;
  timeout_ms?: number;
  max_output_chars?: number;
}

/**
 * @brief Auto-detects the default unit-test command vector for a project root.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] pattern {string | undefined} Optional test file or pattern filter.
 * @return {{ cmd: string; args: string[]; display: string } | undefined} Resolved command vector or `undefined` when undetected.
 * @satisfies REQ-971
 */
/**
 * @brief Tokenizes a command string into an argument vector supporting single quotes, double quotes, and backslash escapes.
 * @details Parses shell-style quoted strings without invoking a shell, rejecting empty commands or unterminated quotes deterministically. Runtime is O(n) in command length.
 * @param[in] command {string} Raw command string.
 * @return {string[]} Tokenized argument vector `[cmd, ...args]`.
 * @throws {ReqError} Throws when the command is empty or contains an unterminated quote.
 * @satisfies REQ-971
 */
export function tokenizeCommandArgs(command: string): string[] {
  const tokens: string[] = [];
  let current = "";
  let inToken = false;
  let quote: "'" | '"' | undefined;
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i]!;
    if (quote === "'") {
      if (ch === "'") {
        quote = undefined;
      } else {
        current += ch;
      }
      continue;
    }
    if (quote === '"') {
      if (ch === "\\") {
        const next = command[i + 1];
        if (next === '"' || next === "\\" || next === "$" || next === "`") {
          current += next;
          i += 1;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        quote = undefined;
      } else {
        current += ch;
      }
      continue;
    }
    if (/\s/.test(ch)) {
      if (inToken) {
        tokens.push(current);
        current = "";
        inToken = false;
      }
      continue;
    }
    if (!inToken && (ch === "'" || ch === '"')) {
      inToken = true;
      quote = ch;
      continue;
    }
    if (inToken && (ch === "'" || ch === '"') && current.endsWith("=")) {
      quote = ch;
      continue;
    }
    inToken = true;
    if (ch === "\\") {
      const next = command[i + 1];
      if (next !== undefined) {
        current += next;
        i += 1;
      } else {
        current += ch;
      }
    } else {
      current += ch;
    }
  }
  if (quote !== undefined) {
    throw new ReqError(`Error: unterminated ${quote === "'" ? "single" : "double"} quote in test command.`, 1);
  }
  if (inToken) {
    tokens.push(current);
  }
  if (tokens.length === 0) {
    throw new ReqError("Error: test command must not be empty.", 1);
  }
  return tokens;
}

/**
 * @brief Detects Python `unittest` test files under the configured tests directory when present.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] testsDirRel {string} Relative tests directory path.
 * @return {{ hasTestPrefix: boolean; hasTestSuffix: boolean }} Presence flags for `test_*.py` and `*_test.py`.
 */
function detectPythonUnittestFiles(
  projectBase: string,
  testsDirRel: string,
): { hasTestPrefix: boolean; hasTestSuffix: boolean } {
  const testsRoot = path.join(projectBase, testsDirRel);
  if (!fs.existsSync(testsRoot) || !fs.statSync(testsRoot).isDirectory()) {
    return { hasTestPrefix: false, hasTestSuffix: false };
  }
  let hasTestPrefix = false;
  let hasTestSuffix = false;
  const testFiles = collectTestFiles(testsRoot);
  for (const filePath of testFiles) {
    const baseName = path.basename(filePath);
    if (!baseName.endsWith(".py")) {
      continue;
    }
    if (baseName.startsWith("test_")) {
      hasTestPrefix = true;
    }
    if (baseName.endsWith("_test.py")) {
      hasTestSuffix = true;
    }
  }
  return { hasTestPrefix, hasTestSuffix };
}

/**
 * @brief Auto-detects the default unit-test command vector for a project root.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] pattern {string | undefined} Optional test file or pattern filter.
 * @param[in] config {UseReqConfig | undefined} Optional project config supplying `tests-dir`.
 * @return {{ cmd: string; args: string[]; display: string } | undefined} Resolved command vector or `undefined` when undetected.
 * @satisfies REQ-971
 */
function detectDefaultTestCommand(
  projectBase: string,
  pattern?: string,
  config?: UseReqConfig,
): { cmd: string; args: string[]; display: string } | undefined {
  const pkgPath = path.join(projectBase, "package.json");
  if (fs.existsSync(pkgPath) && fs.statSync(pkgPath).isFile()) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as { scripts?: Record<string, string> };
      const testScript = pkg.scripts?.test;
      if (typeof testScript === "string" && testScript.trim() !== "") {
        if (pattern && testScript.includes("node") && testScript.includes("--test")) {
          const args = testScript.includes("tsx")
            ? ["--import", "tsx", "--test", pattern]
            : ["--test", pattern];
          return { cmd: "node", args, display: `node ${args.join(" ")}` };
        }
        const args = pattern ? ["test", "--", pattern] : ["test"];
        return { cmd: "npm", args, display: `npm ${args.join(" ")}` };
      }
    } catch {
      // Ignore malformed package.json and try next ecosystem.
    }
  }
  if (fs.existsSync(path.join(projectBase, "Cargo.toml"))) {
    const args = pattern ? ["test", pattern] : ["test"];
    return { cmd: "cargo", args, display: `cargo ${args.join(" ")}` };
  }
  if (fs.existsSync(path.join(projectBase, "go.mod"))) {
    const args = pattern ? ["test", "-run", pattern, "./..."] : ["test", "./..."];
    return { cmd: "go", args, display: `go ${args.join(" ")}` };
  }
  if (
    fs.existsSync(path.join(projectBase, "pyproject.toml"))
    || fs.existsSync(path.join(projectBase, "pytest.ini"))
  ) {
    const venvPytest = path.join(projectBase, ".venv", "bin", "pytest");
    const cmd = fs.existsSync(venvPytest) ? venvPytest : "pytest";
    const args = pattern ? ["-k", pattern] : [];
    return { cmd, args, display: [cmd, ...args].join(" ") };
  }
  const configuredTestsDir = (config?.["tests-dir"] ?? "tests").replace(/[/\\]+$/, "") || "tests";
  const unittestFiles = detectPythonUnittestFiles(projectBase, configuredTestsDir);
  if (unittestFiles.hasTestPrefix || unittestFiles.hasTestSuffix) {
    const venvPython = path.join(projectBase, ".venv", "bin", "python");
    const cmd = fs.existsSync(venvPython) ? venvPython : "python3";
    const defaultGlob = unittestFiles.hasTestPrefix ? "test_*.py" : "*_test.py";
    const args = pattern
      ? (pattern.includes("*")
        ? ["-m", "unittest", "discover", "-s", configuredTestsDir, "-p", pattern]
        : ["-m", "unittest", pattern])
      : ["-m", "unittest", "discover", "-s", configuredTestsDir, "-p", defaultGlob];
    return { cmd, args, display: [cmd, ...args].join(" ") };
  }
  return undefined;
}

/**
 * @brief Executes `req-test` with finite timeout and bounded output truncation.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] params {RunProjectTestsParams} Optional command override, pattern, timeout, and output cap.
 * @param[in] config {UseReqConfig | undefined} Optional preloaded configuration.
 * @return {ToolResult} Structured markdown test execution report.
 * @throws {ReqError} Throws when no test command can be detected or command quoting is invalid.
 * @satisfies REQ-971
 */
export function runProjectTests(
  projectBase: string,
  params: RunProjectTestsParams = {},
  config?: UseReqConfig,
): ToolResult {
  const base = path.resolve(projectBase);
  const timeoutMs = typeof params.timeout_ms === "number" && Number.isFinite(params.timeout_ms) && params.timeout_ms > 0
    ? Math.min(params.timeout_ms, 600_000)
    : DEFAULT_TEST_TIMEOUT_MS;
  const maxChars = typeof params.max_output_chars === "number" && Number.isInteger(params.max_output_chars) && params.max_output_chars > 256
    ? params.max_output_chars
    : DEFAULT_MAX_TEST_OUTPUT_CHARS;

  let displayCommand: string;
  let spawnResult: ReturnType<typeof spawnSync>;

  if (typeof params.command === "string" && params.command.trim() !== "") {
    const tokens = tokenizeCommandArgs(params.command);
    const cmd = tokens[0]!;
    const args = tokens.slice(1);
    if (params.pattern && params.pattern.trim() !== "") {
      args.push(params.pattern.trim());
    }
    displayCommand = [cmd, ...args].join(" ");
    spawnResult = spawnSync(cmd, args, {
      cwd: base,
      encoding: "utf8",
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024,
    });
  } else {
    let effectiveConfig = config;
    if (effectiveConfig === undefined) {
      try {
        effectiveConfig = loadConfig(base);
      } catch {
        effectiveConfig = undefined;
      }
    }
    const detected = detectDefaultTestCommand(base, params.pattern?.trim() || undefined, effectiveConfig);
    if (!detected) {
      throw new ReqError(
        "Error: unable to auto-detect a project test command; supply an explicit `command` parameter.",
        1,
      );
    }
    displayCommand = detected.display;
    spawnResult = spawnSync(detected.cmd, detected.args, {
      cwd: base,
      encoding: "utf8",
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024,
    });
  }

  const timedOut = (spawnResult.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT";
  const exitCode = spawnResult.status ?? (timedOut ? 124 : 1);
  const combinedOutput = [spawnResult.stdout ?? "", spawnResult.stderr ?? ""]
    .filter((chunk) => chunk.length > 0)
    .join("\n")
    .trim();
  const truncated = combinedOutput.length > maxChars;
  const displayedOutput = truncated
    ? `${combinedOutput.slice(0, Math.floor(maxChars / 2))}\n... [truncated ${combinedOutput.length - maxChars} chars] ...\n${combinedOutput.slice(-Math.floor(maxChars / 2))}`
    : combinedOutput;

  const verdict = exitCode === 0 && !spawnResult.error ? "PASS" : timedOut ? "TIMEOUT" : "FAIL";
  const out: string[] = [
    `# Test Execution: ${verdict}`,
    `- Command: \`${displayCommand}\``,
    `- Exit code: ${exitCode}`,
  ];
  if (spawnResult.error && !timedOut) {
    out.push(`- Error: ${spawnResult.error.message}`);
  }
  if (displayedOutput) {
    out.push("", "```text", displayedOutput, "```");
  }

  return {
    stdout: `${out.join("\n")}\n`,
    stderr: "",
    code: exitCode === 0 && !spawnResult.error ? 0 : 1,
  };
}
