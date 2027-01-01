/**
 * @file
 * @brief Implements the dedicated non-agentic `/req-renumber` slash-command workflow.
 * @details Enforces REQ-201 required-document presence (`REQUIREMENTS.md`, `WORKFLOW.md`, `REFERENCES.md`), builds a complete in-memory renumbering plan across the SRS and comment-only `@satisfies` tags in `src-dir` and `tests-dir` before writing any byte to disk, preserves YAML front matter, fenced code blocks, string literals, regex literals, and binary files, refreshes `REFERENCES.md`, stages and commits strictly scoped paths when `AUTO_GIT_COMMIT=enable`, and rolls back only touched files and index entries on any failure without starting an LLM session or creating a worktree.
 * @satisfies DES-052, REQ-201, REQ-357, REQ-972, REQ-973
 */

import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { DOCS_DIR, SRC_DIR, TESTS_DIR, type UseReqConfig } from "./config.js";
import { ReqError } from "./errors.js";
import { validatePromptGitState } from "./prompt-command-runtime.js";
import { parseSrsDocument, resolveRequirementsDocPath } from "./srs-tools.js";
import { collectSourceFiles, runReferences } from "./tool-runner.js";

/**
 * @brief Declares the fixed slash-command description for `req-renumber`.
 * @satisfies REQ-972
 */
export const REQ_RENUMBER_COMMAND_DESCRIPTION =
  "Deterministically renumber SRS requirement IDs per prefix and sync @satisfies traceability";

/**
 * @brief Declares the fixed git commit message used by `req-renumber`.
 * @satisfies REQ-972
 */
export const REQ_RENUMBER_COMMIT_MESSAGE =
  "docs(renumber): Renumber SRS requirement IDs and sync traceability. [useReq]";

/**
 * @brief Describes the prepared execution facts for one `req-renumber` run.
 * @satisfies REQ-201, REQ-972
 */
export interface ReqRenumberCommandPlan {
  basePath: string;
  gitPath: string;
  requirementsPath: string;
  workflowPath: string;
  referencesPath: string;
  commitMessage: string;
}

/**
 * @brief Describes one old-to-new requirement ID mapping entry.
 * @satisfies REQ-972
 */
export interface ReqRenumberMappingEntry {
  oldId: string;
  newId: string;
}

/**
 * @brief Describes the pure renumbering result over `REQUIREMENTS.md` text.
 * @satisfies REQ-972
 */
export interface SrsRenumberResult {
  updatedContent: string;
  mappings: ReqRenumberMappingEntry[];
  changedCount: number;
}

/**
 * @brief Describes the full execution result of one `/req-renumber` command run.
 * @satisfies REQ-972
 */
export interface ReqRenumberCommandExecutionResult {
  requirementsPath: string;
  mappings: ReqRenumberMappingEntry[];
  changedRequirementsCount: number;
  updatedTraceabilityFiles: string[];
  commitMessage: string;
  commitCreated: boolean;
}

const REQ_ID_TOKEN_PATTERN = /\b([A-Z]{2,6}(?:-[A-Z]{2,6})*)-(\d+)\b/g;

const C_LIKE_COMMENT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".c",
  ".h",
  ".cc",
  ".cpp",
  ".cxx",
  ".hpp",
  ".hh",
  ".hxx",
  ".java",
  ".go",
  ".rs",
  ".cs",
  ".kt",
  ".kts",
  ".swift",
  ".dart",
  ".scala",
  ".php",
  ".css",
  ".scss",
  ".less",
  ".v",
  ".vh",
  ".sv",
  ".svh",
]);

const HDL_EXTENSIONS = new Set([
  ".v",
  ".vh",
  ".sv",
  ".svh",
]);

const JS_TS_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
]);

const HASH_COMMENT_EXTENSIONS = new Set([
  ".py",
  ".pyi",
  ".sh",
  ".bash",
  ".zsh",
  ".rb",
  ".pl",
  ".pm",
  ".r",
  ".yaml",
  ".yml",
  ".toml",
  ".ex",
  ".exs",
  ".mk",
  ".conf",
  ".ini",
  ".cfg",
  ".dockerfile",
]);

const HASH_COMMENT_BASENAMES = new Set(["Makefile", "Dockerfile", "GNUmakefile"]);

const DASH_COMMENT_EXTENSIONS = new Set([".hs", ".lua", ".sql", ".vhd", ".vhdl"]);

const VHDL_EXTENSIONS = new Set([".vhd", ".vhdl"]);

const REGEX_PRECEDING_KEYWORDS = new Set([
  "return",
  "case",
  "throw",
  "in",
  "of",
  "typeof",
  "void",
  "delete",
  "new",
  "yield",
  "await",
  "else",
  "do",
]);

type CommentFamily = "c-like" | "hash" | "dash" | "none";

interface TextSpan {
  start: number;
  end: number;
}

function runCapture(command: string[], cwd: string): SpawnSyncReturns<string> {
  return spawnSync(command[0]!, command.slice(1), {
    cwd,
    encoding: "utf8",
  });
}

/**
 * @brief Applies a single-pass collision-free ID substitution map to text.
 * @param[in] text {string} Input text.
 * @param[in] map {ReadonlyMap<string, string>} Old-ID to new-ID map.
 * @return {string} Substituted text.
 * @satisfies REQ-972
 */
export function applySinglePassIdMap(text: string, map: ReadonlyMap<string, string>): string {
  if (map.size === 0) {
    return text;
  }
  return text.replace(REQ_ID_TOKEN_PATTERN, (matched) => map.get(matched) ?? matched);
}

/**
 * @brief Rewrites requirement IDs across SRS text while skipping YAML front matter and fenced code blocks.
 * @details Preserves exact line endings, YAML front matter (`---` ... `---`/`...`), and CommonMark fenced code blocks (`` ``` `` and `~~~` with matching closing length) verbatim so example IDs inside metadata or code examples are never modified. Runtime is O(n) in document length.
 * @param[in] content {string} Raw UTF-8 SRS document text.
 * @param[in] idMap {ReadonlyMap<string, string>} Old-to-new requirement ID map.
 * @return {string} Updated SRS text with protected regions intact.
 * @satisfies REQ-972
 */
function applyIdMapToSrsDocument(content: string, idMap: ReadonlyMap<string, string>): string {
  if (idMap.size === 0) {
    return content;
  }
  const chunks = content.split(/(?<=\n)/);
  let inFrontMatter = false;
  let activeFenceChar: "`" | "~" | undefined;
  let activeFenceLen = 0;

  return chunks
    .map((chunk, index) => {
      const lineWithoutEol = chunk.replace(/\r?\n$/, "");
      const trimmed = lineWithoutEol.trim();

      if (index === 0 && trimmed === "---") {
        inFrontMatter = true;
        return chunk;
      }
      if (inFrontMatter) {
        if (trimmed === "---" || trimmed === "...") {
          inFrontMatter = false;
        }
        return chunk;
      }
      if (activeFenceChar !== undefined) {
        const closeMatch = lineWithoutEol.match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/);
        if (
          closeMatch?.[1]
          && closeMatch[1][0] === activeFenceChar
          && closeMatch[1].length >= activeFenceLen
        ) {
          activeFenceChar = undefined;
          activeFenceLen = 0;
        }
        return chunk;
      }
      const openMatch = lineWithoutEol.match(/^[ \t]{0,3}(`{3,}|~{3,})(.*)$/);
      if (openMatch?.[1]) {
        const marker = openMatch[1];
        const info = openMatch[2] ?? "";
        if (marker[0] === "~" || !info.includes("`")) {
          activeFenceChar = marker[0] as "`" | "~";
          activeFenceLen = marker.length;
          return chunk;
        }
      }

      return applySinglePassIdMap(chunk, idMap);
    })
    .join("");
}

/**
 * @brief Deterministically renumbers every requirement prefix independently in document order.
 * @details Preserves all text, headings, YAML front matter, fenced code blocks (`` ``` `` and `~~~`), and ordering; rejects duplicate definitions or broken internal cross-references before producing output; and rewrites all ID definitions and internal cross-references outside protected blocks in one collision-free pass. Runtime is O(n) in document length.
 * @param[in] content {string} Raw UTF-8 text of `REQUIREMENTS.md`.
 * @return {SrsRenumberResult} Updated SRS text plus ordered old→new ID mapping.
 * @throws {ReqError} Throws when duplicate requirement IDs or broken internal cross-references exist.
 * @satisfies REQ-972
 */
export function renumberSrsContent(content: string): SrsRenumberResult {
  const parsed = parseSrsDocument(content);
  if (parsed.duplicateIds.length > 0) {
    const summary = parsed.duplicateIds.map((dup) => `${dup.id} (L${dup.lines.join(",")})`).join("; ");
    throw new ReqError(`ERROR: Cannot renumber REQUIREMENTS.md with duplicate IDs: ${summary}`, 1);
  }
  const definedPrefixes = new Set(parsed.requirements.map((req) => req.prefix));
  const brokenRefs: string[] = [];
  for (const req of parsed.requirements) {
    for (const refMatch of req.text.matchAll(REQ_ID_TOKEN_PATTERN)) {
      const refId = refMatch[0];
      const refPrefix = refMatch[1] ?? "";
      if (refId !== req.id && definedPrefixes.has(refPrefix) && !parsed.byId.has(refId)) {
        brokenRefs.push(`L${req.line} (${req.id} -> ${refId})`);
      }
    }
  }
  if (brokenRefs.length > 0) {
    throw new ReqError(
      `ERROR: Cannot renumber REQUIREMENTS.md with broken internal cross-references: ${brokenRefs.slice(0, 10).join(", ")}`,
      1,
    );
  }

  const countsByPrefix = new Map<string, number>();
  const widthByPrefix = new Map<string, number>();
  for (const req of parsed.requirements) {
    countsByPrefix.set(req.prefix, (countsByPrefix.get(req.prefix) ?? 0) + 1);
    widthByPrefix.set(req.prefix, Math.max(widthByPrefix.get(req.prefix) ?? 3, req.width));
  }
  for (const [prefix, total] of countsByPrefix.entries()) {
    widthByPrefix.set(prefix, Math.max(widthByPrefix.get(prefix) ?? 3, String(total).length));
  }

  const nextOrdinalByPrefix = new Map<string, number>();
  const idMap = new Map<string, string>();
  const mappings: ReqRenumberMappingEntry[] = [];
  let changedCount = 0;

  for (const req of parsed.requirements) {
    const ordinal = (nextOrdinalByPrefix.get(req.prefix) ?? 0) + 1;
    nextOrdinalByPrefix.set(req.prefix, ordinal);
    const width = widthByPrefix.get(req.prefix) ?? 3;
    const newId = `${req.prefix}-${String(ordinal).padStart(width, "0")}`;
    mappings.push({ oldId: req.id, newId });
    if (newId !== req.id) {
      idMap.set(req.id, newId);
      changedCount += 1;
    }
  }

  const updatedContent = changedCount === 0 ? content : applyIdMapToSrsDocument(content, idMap);
  return { updatedContent, mappings, changedCount };
}

/**
 * @brief Classifies one file path into its source-comment lexer family.
 * @details Maps known source/script extensions and basenames to `c-like`, `hash`, `dash`, or `none` (data-only files with no source comment syntax). Runtime is O(1).
 * @param[in] filePath {string} Candidate source or test file path.
 * @return {CommentFamily} Comment syntax family for lexical scanning.
 */
function classifyCommentFamily(filePath: string): CommentFamily {
  const baseName = path.basename(filePath);
  if (HASH_COMMENT_BASENAMES.has(baseName)) {
    return "hash";
  }
  const ext = path.extname(filePath).toLowerCase();
  if (C_LIKE_COMMENT_EXTENSIONS.has(ext)) {
    return "c-like";
  }
  if (HASH_COMMENT_EXTENSIONS.has(ext)) {
    return "hash";
  }
  if (DASH_COMMENT_EXTENSIONS.has(ext)) {
    return "dash";
  }
  return "none";
}

/**
 * @brief Tests whether a `/` token in JS/TS starts a regular-expression literal based on the previous lexical token.
 * @details Tracks whether the last significant non-whitespace token was an operator, delimiter, or regex-introducing keyword so regex literals like `/@satisfies REQ-001/` are never mistaken for division or comment starts. Runtime is O(1).
 * @param[in] lastTokenKind {string} Classification of the preceding non-whitespace token.
 * @param[in] lastWord {string} Last identifier or keyword token when `lastTokenKind === "word"`.
 * @return {boolean} `true` when `/` starts a regex literal.
 */
function canStartJsRegexLiteral(lastTokenKind: string, lastWord: string): boolean {
  if (lastTokenKind === "start" || lastTokenKind === "op" || lastTokenKind === "open") {
    return true;
  }
  if (lastTokenKind === "word" && REGEX_PRECEDING_KEYWORDS.has(lastWord)) {
    return true;
  }
  return false;
}

/**
 * @brief Extracts all real source-comment character spans from C-like / JS / TS / Go / Rust source code.
 * @details Lexes string literals, JS/TS template literals (including nested `${...}` expressions), JS/TS regex literals, Go raw strings, Rust raw strings and char literals, `//` line comments, and `/* ... *\/` block comments. Fails closed with `ReqError` if an unclosed block comment is encountered in a file containing `@satisfies`. Runtime is O(n) in content length.
 * @param[in] content {string} Source file UTF-8 text.
 * @param[in] ext {string} Lowercase file extension.
 * @param[in] filePath {string} File path for diagnostics.
 * @return {TextSpan[]} Ordered non-overlapping comment spans.
 * @throws {ReqError} Throws when an ambiguous unclosed block comment is encountered.
 */
function extractCLikeCommentSpans(content: string, ext: string, filePath: string): TextSpan[] {
  const spans: TextSpan[] = [];
  const isJsTs = JS_TS_EXTENSIONS.has(ext);
  const isGo = ext === ".go";
  const isRust = ext === ".rs";
  const isCSharp = ext === ".cs";
  const isHdl = HDL_EXTENSIONS.has(ext);
  const len = content.length;
  let i = 0;
  let lastTokenKind = "start";
  let lastWord = "";
  const templateBraceDepths: number[] = [];
  let braceDepth = 0;

  while (i < len) {
    const ch = content[i]!;
    const next = i + 1 < len ? content[i + 1]! : "";

    // Resume template literal after closing `}` of `${...}`
    if (
      isJsTs
      && ch === "}"
      && templateBraceDepths.length > 0
      && braceDepth === templateBraceDepths[templateBraceDepths.length - 1]
    ) {
      templateBraceDepths.pop();
      braceDepth -= 1;
      i += 1;
      // Scan remainder of template literal until closing `` ` `` or next `${`
      while (i < len) {
        const tch = content[i]!;
        if (tch === "\\") {
          i += 2;
          continue;
        }
        if (tch === "`") {
          i += 1;
          lastTokenKind = "value";
          break;
        }
        if (tch === "$" && content[i + 1] === "{") {
          braceDepth += 1;
          templateBraceDepths.push(braceDepth);
          i += 2;
          lastTokenKind = "open";
          break;
        }
        i += 1;
      }
      continue;
    }

    // Line comment `//`
    if (ch === "/" && next === "/") {
      const start = i;
      i += 2;
      while (i < len && content[i] !== "\n") {
        i += 1;
      }
      spans.push({ start, end: i });
      continue;
    }

    // Block comment `/* ... */`
    if (ch === "/" && next === "*") {
      const start = i;
      i += 2;
      let closed = false;
      while (i + 1 < len) {
        if (content[i] === "*" && content[i + 1] === "/") {
          i += 2;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) {
        throw new ReqError(
          `ERROR: Ambiguous unclosed block comment in ${filePath}; refusing unsafe @satisfies rewrite.`,
          1,
        );
      }
      spans.push({ start, end: i });
      continue;
    }

    // JS/TS regex literal `/pattern/flags`
    if (isJsTs && ch === "/" && canStartJsRegexLiteral(lastTokenKind, lastWord)) {
      i += 1;
      let inCharClass = false;
      while (i < len) {
        const rch = content[i]!;
        if (rch === "\\") {
          i += 2;
          continue;
        }
        if (rch === "[") {
          inCharClass = true;
          i += 1;
          continue;
        }
        if (rch === "]") {
          inCharClass = false;
          i += 1;
          continue;
        }
        if (rch === "/" && !inCharClass) {
          i += 1;
          while (i < len && /[a-z]/i.test(content[i]!)) {
            i += 1;
          }
          break;
        }
        if (rch === "\n") {
          break;
        }
        i += 1;
      }
      lastTokenKind = "value";
      lastWord = "";
      continue;
    }

    // Rust raw string literal `r"..."` or `r#"..."#`
    if (isRust && ch === "r" && (next === '"' || next === "#")) {
      let j = i + 1;
      let hashes = 0;
      while (j < len && content[j] === "#") {
        hashes += 1;
        j += 1;
      }
      if (j < len && content[j] === '"') {
        j += 1;
        const closeSeq = `"${"#".repeat(hashes)}`;
        const closeIdx = content.indexOf(closeSeq, j);
        i = closeIdx >= 0 ? closeIdx + closeSeq.length : len;
        lastTokenKind = "value";
        lastWord = "";
        continue;
      }
    }

    // C# verbatim string `@"..."`
    if (isCSharp && ch === "@" && next === '"') {
      i += 2;
      while (i < len) {
        if (content[i] === '"') {
          if (content[i + 1] === '"') {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
      lastTokenKind = "value";
      lastWord = "";
      continue;
    }

    // Double-quoted string literal `"..."`
    if (ch === '"') {
      i += 1;
      while (i < len) {
        const sch = content[i]!;
        if (sch === "\\") {
          i += 2;
          continue;
        }
        if (sch === '"') {
          i += 1;
          break;
        }
        i += 1;
      }
      lastTokenKind = "value";
      lastWord = "";
      continue;
    }

    // Single-quoted string/char literal `'...'` (guard Rust lifetimes like `'a` and HDL apostrophe literals like `8'hFF` / `'0`)
    if (ch === "'") {
      if (isHdl) {
        i += 1;
        continue;
      }
      if (isRust) {
        const charLiteralMatch = content.slice(i, i + 12).match(/^'(?:\\(?:u\{[0-9a-fA-F]+\}|x[0-9a-fA-F]{2}|.)|[^'\\])'/);
        if (charLiteralMatch) {
          i += charLiteralMatch[0].length;
          lastTokenKind = "value";
          lastWord = "";
          continue;
        }
        i += 1;
        continue;
      }
      i += 1;
      while (i < len) {
        const sch = content[i]!;
        if (sch === "\\") {
          i += 2;
          continue;
        }
        if (sch === "'") {
          i += 1;
          break;
        }
        i += 1;
      }
      lastTokenKind = "value";
      lastWord = "";
      continue;
    }

    // Template literal (JS/TS) or raw string literal (Go)
    if (ch === "`" && (isJsTs || isGo)) {
      i += 1;
      while (i < len) {
        const tch = content[i]!;
        if (isJsTs && tch === "\\") {
          i += 2;
          continue;
        }
        if (tch === "`") {
          i += 1;
          lastTokenKind = "value";
          lastWord = "";
          break;
        }
        if (isJsTs && tch === "$" && content[i + 1] === "{") {
          braceDepth += 1;
          templateBraceDepths.push(braceDepth);
          i += 2;
          lastTokenKind = "open";
          lastWord = "";
          break;
        }
        i += 1;
      }
      continue;
    }

    // Whitespace
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Identifiers / keywords
    if (/[A-Za-z_$]/.test(ch)) {
      const wordStart = i;
      i += 1;
      while (i < len && /[A-Za-z0-9_$]/.test(content[i]!)) {
        i += 1;
      }
      lastTokenKind = "word";
      lastWord = content.slice(wordStart, i);
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      i += 1;
      while (i < len && /[0-9a-zA-Z_.]/.test(content[i]!)) {
        i += 1;
      }
      lastTokenKind = "value";
      lastWord = "";
      continue;
    }

    // Braces & punctuation tracking
    if (ch === "{") {
      braceDepth += 1;
      lastTokenKind = "open";
      lastWord = "";
      i += 1;
      continue;
    }
    if (ch === "}") {
      braceDepth = Math.max(0, braceDepth - 1);
      lastTokenKind = "close";
      lastWord = "";
      i += 1;
      continue;
    }
    if (ch === "(" || ch === "[") {
      lastTokenKind = "open";
      lastWord = "";
      i += 1;
      continue;
    }
    if (ch === ")" || ch === "]") {
      lastTokenKind = "value";
      lastWord = "";
      i += 1;
      continue;
    }
    lastTokenKind = "op";
    lastWord = "";
    i += 1;
  }

  return spans;
}

/**
 * @brief Extracts all real `#` source-comment spans from Python, Shell, YAML, Ruby, Perl, or Elixir files.
 * @details Skips single-, double-, and triple-quoted string literals so `# @satisfies ...` inside string literals is preserved verbatim. Runtime is O(n) in content length.
 * @param[in] content {string} Source file UTF-8 text.
 * @param[in] ext {string} Lowercase file extension.
 * @return {TextSpan[]} Ordered non-overlapping comment spans.
 */
function extractHashCommentSpans(content: string, ext: string): TextSpan[] {
  const spans: TextSpan[] = [];
  const supportsTripleQuotes = ext === ".py" || ext === ".pyi" || ext === ".ex" || ext === ".exs" || ext === ".toml";
  const len = content.length;
  let i = 0;

  while (i < len) {
    const ch = content[i]!;

    if (ch === "#") {
      const start = i;
      while (i < len && content[i] !== "\n") {
        i += 1;
      }
      spans.push({ start, end: i });
      continue;
    }

    if (supportsTripleQuotes && (ch === '"' || ch === "'") && content[i + 1] === ch && content[i + 2] === ch) {
      const delim = ch.repeat(3);
      i += 3;
      while (i < len) {
        if (content[i] === "\\") {
          i += 2;
          continue;
        }
        if (content.startsWith(delim, i)) {
          i += 3;
          break;
        }
        i += 1;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < len) {
        const sch = content[i]!;
        if (sch === "\\" && (quote === '"' || ext !== ".sh" && ext !== ".bash" && ext !== ".zsh")) {
          i += 2;
          continue;
        }
        if (sch === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    i += 1;
  }

  return spans;
}

/**
 * @brief Extracts all real `--`, `{- ... -}`, and `/* ... *\/` comment spans from Haskell, Lua, or SQL files.
 * @details Skips string literals before scanning line or block comments. Fails closed on unclosed block comments. Runtime is O(n) in content length.
 * @param[in] content {string} Source file UTF-8 text.
 * @param[in] ext {string} Lowercase file extension.
 * @param[in] filePath {string} File path for diagnostics.
 * @return {TextSpan[]} Ordered non-overlapping comment spans.
 * @throws {ReqError} Throws when an unclosed block comment is encountered.
 */
function extractDashCommentSpans(content: string, ext: string, filePath: string): TextSpan[] {
  const spans: TextSpan[] = [];
  const len = content.length;
  let i = 0;

  while (i < len) {
    const ch = content[i]!;
    const next = i + 1 < len ? content[i + 1]! : "";

    if (ch === "-" && next === "-") {
      const start = i;
      i += 2;
      while (i < len && content[i] !== "\n") {
        i += 1;
      }
      spans.push({ start, end: i });
      continue;
    }

    if (ext === ".hs" && ch === "{" && next === "-") {
      const start = i;
      i += 2;
      let depth = 1;
      while (i + 1 < len && depth > 0) {
        if (content[i] === "{" && content[i + 1] === "-") {
          depth += 1;
          i += 2;
        } else if (content[i] === "-" && content[i + 1] === "}") {
          depth -= 1;
          i += 2;
        } else {
          i += 1;
        }
      }
      if (depth !== 0) {
        throw new ReqError(
          `ERROR: Ambiguous unclosed block comment in ${filePath}; refusing unsafe @satisfies rewrite.`,
          1,
        );
      }
      spans.push({ start, end: i });
      continue;
    }

    if ((ext === ".sql" || VHDL_EXTENSIONS.has(ext)) && ch === "/" && next === "*") {
      const start = i;
      i += 2;
      let closed = false;
      while (i + 1 < len) {
        if (content[i] === "*" && content[i + 1] === "/") {
          i += 2;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) {
        throw new ReqError(
          `ERROR: Ambiguous unclosed block comment in ${filePath}; refusing unsafe @satisfies rewrite.`,
          1,
        );
      }
      spans.push({ start, end: i });
      continue;
    }

    if (VHDL_EXTENSIONS.has(ext)) {
      if (ch === '"') {
        i += 1;
        while (i < len) {
          if (content[i] === '"') {
            if (i + 1 < len && content[i + 1] === '"') {
              i += 2;
              continue;
            }
            i += 1;
            break;
          }
          i += 1;
        }
        continue;
      }
      if (ch === "\\") {
        i += 1;
        while (i < len && content[i] !== "\n") {
          if (content[i] === "\\") {
            if (i + 1 < len && content[i + 1] === "\\") {
              i += 2;
              continue;
            }
            i += 1;
            break;
          }
          i += 1;
        }
        continue;
      }
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < len) {
        if (content[i] === "\\") {
          i += 2;
          continue;
        }
        if (content[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }

    i += 1;
  }

  return spans;
}

/**
 * @brief Rewrites `@satisfies` requirement IDs within one extracted source-comment text block.
 * @details Rewrites only ID tokens inside `@satisfies` tag payloads (ignoring inline backtick-quoted `` `@satisfies` `` prose mentions) using single-pass collision-free substitution while preserving all unrelated comment text and formatting. Runtime is O(n) in comment length.
 * @param[in] commentText {string} Raw source comment span text.
 * @param[in] idMap {ReadonlyMap<string, string>} Old-to-new requirement ID map.
 * @return {string} Comment text with `@satisfies` IDs updated.
 */
function rewriteSatisfiesInCommentBlock(
  commentText: string,
  idMap: ReadonlyMap<string, string>,
): string {
  if (!commentText.includes("satisfies")) {
    return commentText;
  }
  const chunks = commentText.split(/(?<=\n)/);
  return chunks
    .map((line) => {
      if (!line.includes("@satisfies") && !line.includes("\\satisfies")) {
        return line;
      }
      // Track inline backtick ranges so prose like `` `@satisfies REQ-001` `` is preserved untouched.
      const backtickRanges: Array<[number, number]> = [];
      let tickStart = -1;
      for (let idx = 0; idx < line.length; idx += 1) {
        if (line[idx] === "`") {
          if (tickStart === -1) {
            tickStart = idx;
          } else {
            backtickRanges.push([tickStart, idx + 1]);
            tickStart = -1;
          }
        }
      }
      const isInBackticks = (pos: number): boolean =>
        backtickRanges.some(([start, end]) => pos >= start && pos < end);

      const tagPattern = /([@\\]satisfies)(?=\s|$)/g;
      let match: RegExpExecArray | null;
      let result = "";
      let cursor = 0;
      while ((match = tagPattern.exec(line)) !== null) {
        const tagStart = match.index;
        if (isInBackticks(tagStart)) {
          continue;
        }
        const payloadStart = tagStart + match[0].length;
        // Stop payload before any subsequent Doxygen tag outside backticks or closing `*/`
        let payloadEnd = line.length;
        const closeBlockIdx = line.indexOf("*/", payloadStart);
        if (closeBlockIdx >= 0 && closeBlockIdx < payloadEnd) {
          payloadEnd = closeBlockIdx;
        }
        const nextTagPattern = /(?<=\s)[@\\][a-zA-Z]+/g;
        nextTagPattern.lastIndex = payloadStart;
        let nextTagMatch: RegExpExecArray | null;
        while ((nextTagMatch = nextTagPattern.exec(line)) !== null) {
          if (!isInBackticks(nextTagMatch.index) && nextTagMatch.index < payloadEnd) {
            payloadEnd = nextTagMatch.index;
            break;
          }
        }
        result += line.slice(cursor, payloadStart);
        result += applySinglePassIdMap(line.slice(payloadStart, payloadEnd), idMap);
        cursor = payloadEnd;
      }
      if (cursor === 0) {
        return line;
      }
      result += line.slice(cursor);
      return result;
    })
    .join("");
}

/**
 * @brief Computes comment-only `@satisfies` rewrites for one source or test text buffer without writing to disk.
 * @details Skips binary buffers containing NUL bytes, fails closed on invalid UTF-8 in recognized source files, extracts real language-native comment spans (line `//`, block `/* ... *\/` / JSDoc, `#`, `--`), and rewrites `@satisfies` payloads strictly inside those spans while preserving string literals, regex literals, test fixtures, and unrelated text. Runtime is O(n) in file size.
 * @param[in] rawBuffer {Buffer} Raw file bytes read from disk.
 * @param[in] filePath {string} Absolute file path used for extension detection and diagnostics.
 * @param[in] idMap {ReadonlyMap<string, string>} Old-to-new requirement ID map.
 * @return {string | undefined} Updated UTF-8 content when changes occurred, or `undefined` when unchanged or binary.
 * @throws {ReqError} Throws when a recognized source file is not valid UTF-8 or has an ambiguous unclosed block comment.
 * @satisfies REQ-972
 */
export function rewriteSatisfiesTagsInBuffer(
  rawBuffer: Buffer,
  filePath: string,
  idMap: ReadonlyMap<string, string>,
): string | undefined {
  if (idMap.size === 0 || rawBuffer.includes(0)) {
    return undefined;
  }
  const family = classifyCommentFamily(filePath);
  if (family === "none") {
    return undefined;
  }
  let original: string;
  try {
    original = new TextDecoder("utf-8", { fatal: true }).decode(rawBuffer);
  } catch (error) {
    throw new ReqError(
      `ERROR: Unable to decode UTF-8 source file ${filePath}: ${error instanceof Error ? error.message : String(error)}`,
      1,
    );
  }
  if (!original.includes("@satisfies") && !original.includes("\\satisfies")) {
    return undefined;
  }

  const ext = path.extname(filePath).toLowerCase();
  const commentSpans = family === "c-like"
    ? extractCLikeCommentSpans(original, ext, filePath)
    : family === "hash"
      ? extractHashCommentSpans(original, ext)
      : extractDashCommentSpans(original, ext, filePath);

  if (commentSpans.length === 0) {
    return undefined;
  }

  let updated = "";
  let cursor = 0;
  let changed = false;
  for (const span of commentSpans) {
    updated += original.slice(cursor, span.start);
    const originalComment = original.slice(span.start, span.end);
    const rewrittenComment = rewriteSatisfiesInCommentBlock(originalComment, idMap);
    if (rewrittenComment !== originalComment) {
      changed = true;
    }
    updated += rewrittenComment;
    cursor = span.end;
  }
  updated += original.slice(cursor);
  return changed ? updated : undefined;
}

/**
 * @brief Collects regular test files recursively under `rootDir` while failing closed on scan errors.
 * @details Treats a missing optional test directory (`ENOENT`) as an empty inventory, while throwing `ReqError` if an existing path is not a directory or any directory read fails so inventory errors are never silently swallowed. Runtime is O(n log n) in file count.
 * @param[in] rootDir {string} Absolute configured tests root directory.
 * @return {string[]} Sorted absolute file paths excluding `fixtures/` and `node_modules/`.
 * @throws {ReqError} Throws when an existing test root is not a directory or a directory read fails.
 */
function collectRenumberTestFiles(rootDir: string): string[] {
  let rootStat: fs.Stats;
  try {
    rootStat = fs.statSync(rootDir);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException | undefined)?.code;
    if (code === "ENOENT") {
      return [];
    }
    throw new ReqError(
      `ERROR: Failed to inspect tests directory ${rootDir}: ${error instanceof Error ? error.message : String(error)}`,
      1,
    );
  }
  if (!rootStat.isDirectory()) {
    throw new ReqError(`ERROR: Tests directory ${rootDir} is not a directory.`, 1);
  }
  const results: string[] = [];
  const skipDirs = new Set(["fixtures", "fixtures_attended_results", "node_modules", ".git"]);
  const walk = (dirPath: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch (error) {
      throw new ReqError(
        `ERROR: Failed to scan tests directory ${dirPath}: ${error instanceof Error ? error.message : String(error)}`,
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
 * @brief Prepares the non-agentic `/req-renumber` execution plan.
 * @details Runs slash-command-owned git validation and enforces REQ-201 by verifying that all three canonical documents (`REQUIREMENTS.md`, `WORKFLOW.md`, and `REFERENCES.md`) exist as regular files before any renumbering can run. Runtime is dominated by git validation plus three stat probes.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] config {UseReqConfig} Effective configuration.
 * @return {ReqRenumberCommandPlan} Validated execution plan.
 * @throws {ReqError} Throws when git validation fails or any of `REQUIREMENTS.md`, `WORKFLOW.md`, or `REFERENCES.md` is missing.
 * @satisfies REQ-201, REQ-972
 */
export function prepareReqRenumberCommandExecution(
  projectBase: string,
  config: UseReqConfig,
): ReqRenumberCommandPlan {
  const basePath = path.resolve(projectBase);
  const gitPath = validatePromptGitState(basePath, config);
  const requirementsPath = resolveRequirementsDocPath(basePath, config);
  const workflowPath = path.join(basePath, DOCS_DIR, "WORKFLOW.md");
  const referencesPath = path.join(basePath, DOCS_DIR, "REFERENCES.md");

  const requiredDocs: Array<{ filePath: string; promptCommand: string }> = [
    { filePath: requirementsPath, promptCommand: "/req-write" },
    { filePath: workflowPath, promptCommand: "/req-workflow" },
    { filePath: referencesPath, promptCommand: "/req-references" },
  ];
  for (const requiredDoc of requiredDocs) {
    if (!fs.existsSync(requiredDoc.filePath) || !fs.statSync(requiredDoc.filePath).isFile()) {
      throw new ReqError(
        `ERROR: File ${requiredDoc.filePath} does not exist, generate it with the ${requiredDoc.promptCommand} prompt!`,
        1,
      );
    }
  }

  return {
    basePath,
    gitPath,
    requirementsPath,
    workflowPath,
    referencesPath,
    commitMessage: REQ_RENUMBER_COMMIT_MESSAGE,
  };
}

/**
 * @brief Executes the deterministic `/req-renumber` workflow with upfront planning, scoped staging, and exact transactional rollback.
 * @details Enforces REQ-201 document presence, collects source and test files without swallowing inventory errors, plans all SRS and comment-only `@satisfies` rewrites in memory before writing a single byte to disk, writes planned updates, regenerates `REFERENCES.md` against the candidate state, stages and commits strictly the touched paths when `AUTO_GIT_COMMIT=enable` (with REQ-357 empty-diff guard), and on any write, references, staging, or commit failure rolls back strictly the files and git index entries touched by this operation while preserving any concurrent unrelated modifications. Runtime is O(F + S) plus git execution cost.
 * @param[in] plan {ReqRenumberCommandPlan} Prepared execution plan.
 * @param[in] config {UseReqConfig} Effective configuration.
 * @return {ReqRenumberCommandExecutionResult} Renumbering counts, synced files, and commit outcome.
 * @throws {ReqError} Throws on missing docs, duplicate IDs, broken references, inventory/read/write errors, references refresh failure, or git failure.
 * @satisfies REQ-201, REQ-357, REQ-972
 */
export function executeReqRenumberCommandExecution(
  plan: ReqRenumberCommandPlan,
  config: UseReqConfig,
): ReqRenumberCommandExecutionResult {
  const requiredDocs: Array<{ filePath: string; promptCommand: string }> = [
    { filePath: plan.requirementsPath, promptCommand: "/req-write" },
    { filePath: plan.workflowPath, promptCommand: "/req-workflow" },
    { filePath: plan.referencesPath, promptCommand: "/req-references" },
  ];
  for (const requiredDoc of requiredDocs) {
    if (!fs.existsSync(requiredDoc.filePath) || !fs.statSync(requiredDoc.filePath).isFile()) {
      throw new ReqError(
        `ERROR: File ${requiredDoc.filePath} does not exist, generate it with the ${requiredDoc.promptCommand} prompt!`,
        1,
      );
    }
  }

  let originalSrsBuffer: Buffer;
  let originalReferencesBuffer: Buffer;
  try {
    originalSrsBuffer = fs.readFileSync(plan.requirementsPath);
  } catch (error) {
    throw new ReqError(
      `ERROR: Unable to read ${plan.requirementsPath}: ${error instanceof Error ? error.message : String(error)}`,
      1,
    );
  }
  try {
    originalReferencesBuffer = fs.readFileSync(plan.referencesPath);
  } catch (error) {
    throw new ReqError(
      `ERROR: Unable to read ${plan.referencesPath}: ${error instanceof Error ? error.message : String(error)}`,
      1,
    );
  }

  const originalSrs = originalSrsBuffer.toString("utf8");
  const renumbered = renumberSrsContent(originalSrs);
  if (renumbered.changedCount === 0) {
    return {
      requirementsPath: plan.requirementsPath,
      mappings: renumbered.mappings,
      changedRequirementsCount: 0,
      updatedTraceabilityFiles: [],
      commitMessage: plan.commitMessage,
      commitCreated: false,
    };
  }

  const idMap = new Map<string, string>();
  for (const entry of renumbered.mappings) {
    if (entry.oldId !== entry.newId) {
      idMap.set(entry.oldId, entry.newId);
    }
  }

  // Phase 1: Full inventory and in-memory rewrite plan BEFORE writing any byte to disk.
  const srcFiles = collectSourceFiles([SRC_DIR], plan.basePath);
  const testsRoot = path.join(plan.basePath, TESTS_DIR);
  const testFiles = collectRenumberTestFiles(testsRoot);
  const candidateFiles = [...new Set([...srcFiles, ...testFiles])].sort();

  const plannedWrites: Array<{
    filePath: string;
    relPath: string;
    originalBuffer: Buffer;
    nextContent: string;
  }> = [];

  for (const candidate of candidateFiles) {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(candidate);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | undefined)?.code;
      if (code === "ENOENT") {
        // Tracked file deleted from working tree (reported by git ls-files).
        continue;
      }
      throw new ReqError(
        `ERROR: Unable to inspect file ${candidate}: ${error instanceof Error ? error.message : String(error)}`,
        1,
      );
    }
    if (!stat.isFile()) {
      continue;
    }
    let rawBuffer: Buffer;
    try {
      rawBuffer = fs.readFileSync(candidate);
    } catch (error) {
      throw new ReqError(
        `ERROR: Unable to read file ${candidate}: ${error instanceof Error ? error.message : String(error)}`,
        1,
      );
    }
    const nextContent = rewriteSatisfiesTagsInBuffer(rawBuffer, candidate, idMap);
    if (nextContent !== undefined) {
      plannedWrites.push({
        filePath: candidate,
        relPath: path.relative(plan.basePath, candidate).split(path.sep).join("/"),
        originalBuffer: rawBuffer,
        nextContent,
      });
    }
  }

  // Phase 2: Transactional apply with scoped rollback (restores ONLY touched files & index entries).
  const writtenOriginals: Array<{ filePath: string; originalBuffer: Buffer }> = [];
  let stagedRelTargets: string[] = [];

  const rollbackTouchedState = (): void => {
    for (let idx = writtenOriginals.length - 1; idx >= 0; idx -= 1) {
      const item = writtenOriginals[idx]!;
      try {
        fs.writeFileSync(item.filePath, item.originalBuffer);
      } catch {
        // Continue restoring remaining touched files.
      }
    }
    if (stagedRelTargets.length > 0) {
      runCapture(["git", "reset", "-q", "HEAD", "--", ...stagedRelTargets], plan.gitPath);
    }
  };

  try {
    writtenOriginals.push({ filePath: plan.requirementsPath, originalBuffer: originalSrsBuffer });
    fs.writeFileSync(plan.requirementsPath, renumbered.updatedContent, "utf8");

    for (const writeOp of plannedWrites) {
      writtenOriginals.push({ filePath: writeOp.filePath, originalBuffer: writeOp.originalBuffer });
      fs.writeFileSync(writeOp.filePath, writeOp.nextContent, "utf8");
    }

    writtenOriginals.push({ filePath: plan.referencesPath, originalBuffer: originalReferencesBuffer });
    runReferences(plan.basePath, config);

    const updatedTraceabilityFiles = plannedWrites.map((item) => item.relPath);
    let commitCreated = false;
    if (config.AUTO_GIT_COMMIT === "enable") {
      const filesToStage = [
        plan.requirementsPath,
        ...plannedWrites.map((item) => item.filePath),
        plan.referencesPath,
      ];
      const relTargets = [...new Set(
        filesToStage.map((absPath) => {
          const rel = path.relative(plan.gitPath, absPath);
          return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)
            ? rel.split(path.sep).join("/")
            : absPath;
        }),
      )];
      const addResult = runCapture(["git", "add", "--", ...relTargets], plan.gitPath);
      if (addResult.error || addResult.status !== 0) {
        throw new ReqError(
          `ERROR: git add failed during req-renumber: ${(addResult.stderr ?? "").trim() || addResult.error?.message || "unknown error"}`,
          1,
        );
      }
      stagedRelTargets = relTargets;

      const diffResult = runCapture(["git", "diff", "--cached", "--quiet", "--", ...relTargets], plan.gitPath);
      if (diffResult.error || (diffResult.status !== 0 && diffResult.status !== 1)) {
        throw new ReqError(
          `ERROR: git diff --cached failed during req-renumber: ${(diffResult.stderr ?? "").trim() || diffResult.error?.message || "unknown error"}`,
          1,
        );
      }
      if (diffResult.status === 1) {
        const commitResult = runCapture(
          ["git", "commit", "--only", "-m", plan.commitMessage, "--", ...relTargets],
          plan.gitPath,
        );
        if (commitResult.error || commitResult.status !== 0) {
          throw new ReqError(
            `ERROR: git commit failed during req-renumber: ${(commitResult.stderr ?? "").trim() || commitResult.error?.message || "unknown error"}`,
            1,
          );
        }
        commitCreated = true;
      }
    }

    return {
      requirementsPath: plan.requirementsPath,
      mappings: renumbered.mappings,
      changedRequirementsCount: renumbered.changedCount,
      updatedTraceabilityFiles,
      commitMessage: plan.commitMessage,
      commitCreated,
    };
  } catch (error) {
    rollbackTouchedState();
    if (error instanceof ReqError) {
      throw error;
    }
    throw new ReqError(
      `ERROR: req-renumber failed and rolled back touched files: ${error instanceof Error ? error.message : String(error)}`,
      1,
    );
  }
}
