/**
 * @file
 * @brief Removes comments and redundant whitespace from source code while preserving semantic structure.
 * @details Provides extension-based language detection and language-aware source compression backed by analyzer language specs. Runtime is linear in processed source size. Side effects are limited to filesystem reads in file-based helpers.
 */

import fs from "node:fs";
import path from "node:path";
import { buildLanguageSpecs } from "./source-analyzer.js";

/**
 * @brief Maps filename extensions to compression language identifiers.
 * @details Used by `detectLanguage`, `compressFile`, and `compressFileDetailed` to route files into the correct comment-stripping rules. Lookup complexity is O(1).
 */
const EXT_LANG_MAP: Record<string, string> = {
  ".py": "python",
  ".js": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".jsx": "javascript",
  ".ts": "typescript",
  ".tsx": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".rs": "rust",
  ".go": "go",
  ".c": "c",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".cxx": "cpp",
  ".h": "c",
  ".hpp": "cpp",
  ".java": "java",
  ".rb": "ruby",
  ".php": "php",
  ".swift": "swift",
  ".kt": "kotlin",
  ".scala": "scala",
  ".lua": "lua",
  ".sh": "shell",
  ".bash": "shell",
  ".zsh": "shell",
  ".pl": "perl",
  ".hs": "haskell",
  ".zig": "zig",
  ".ex": "elixir",
  ".exs": "elixir",
  ".cs": "csharp",
  ".v": "verilog",
  ".vh": "verilog",
  ".sv": "systemverilog",
  ".svh": "systemverilog",
  ".vhd": "vhdl",
  ".vhdl": "vhdl",
};

/**
 * @brief Identifies languages whose indentation must be preserved during compression.
 * @details These languages encode block structure via indentation, so whitespace normalization keeps leading indentation intact. Membership checks are O(1).
 */
const INDENT_SIGNIFICANT = new Set(["python", "haskell", "elixir"]);

/**
 * @brief Caches analyzer language specifications for reuse.
 * @details Lazy initialization avoids rebuilding the large language-spec table on every compression request. Access complexity is O(1) after first load.
 */
let specsCache: ReturnType<typeof buildLanguageSpecs> | undefined;

/**
 * @brief Describes one structured compressed output line.
 * @details Separates source coordinates, output order, raw compressed text, and rendered display text so downstream JSON payloads can expose line facts without reparsing prefixed strings. `display_text` always carries the `<source_line_number>: ` prefix. The interface is compile-time only and introduces no runtime cost.
 */
export interface CompressedLineEntry {
  compressed_line_number: number;
  source_line_number: number;
  text: string;
  display_text: string;
}

/**
 * @brief Describes one structured compression result.
 * @details Exposes language identity, source line metrics, removed-line totals, structured compressed lines, and the final rendered excerpt text so CLI and agent-tool layers can share one canonical compression model. Every rendered excerpt line is prefixed with its original source line number. The interface is compile-time only and introduces no runtime cost.
 */
export interface CompressedSourceResult {
  language_id: string;
  source_line_count: number;
  source_start_line_number: number;
  source_end_line_number: number;
  source_line_range: [number, number];
  compressed_line_count: number;
  removed_line_count: number;
  compressed_lines: CompressedLineEntry[];
  compressed_source_text: string;
}

/**
 * @brief Returns the cached language specification table.
 * @details Initializes the cache on first access by calling `buildLanguageSpecs`, then reuses the result for all subsequent calls. Time complexity is O(1) after cold start. Mutates module-local cache state only.
 * @return {ReturnType<typeof buildLanguageSpecs>} Cached language specification map.
 */
function getSpecs() {
  specsCache ??= buildLanguageSpecs();
  return specsCache;
}

/**
 * @brief Infers a compression language from a file path extension.
 * @details Lowercases the file extension and looks it up in `EXT_LANG_MAP`. Time complexity is O(1). No I/O side effects occur.
 * @param[in] filePath {string} Source file path.
 * @return {string | undefined} Canonical compression language identifier, or `undefined` when unsupported.
 */
export function detectLanguage(filePath: string): string | undefined {
  return EXT_LANG_MAP[path.extname(filePath).toLowerCase()];
}

/**
 * @brief Counts logical lines in one text payload.
 * @details Counts newline separators while treating a trailing newline as line termination instead of an extra empty logical line. Runtime is O(n) in text length. No side effects occur.
 * @param[in] content {string} Source text.
 * @return {number} Logical line count; `0` for empty content.
 */
function countLogicalLines(content: string): number {
  if (content.length === 0) {
    return 0;
  }
  const newlineCount = content.match(/\r\n|\r|\n/g)?.length ?? 0;
  return /(?:\r\n|\r|\n)$/.test(content) ? newlineCount : newlineCount + 1;
}

/**
 * @brief Tests whether a character position falls inside a string literal.
 * @details Scans the line left-to-right while tracking active string delimiters and escaped quote characters. Runtime is O(n) in inspected prefix length. No side effects occur.
 * @param[in] line {string} Source line to inspect.
 * @param[in] pos {number} Zero-based character position.
 * @param[in] stringDelimiters {string[]} Supported string delimiters for the language.
 * @return {boolean} `true` when the position is inside a string literal.
 */
function isInString(line: string, pos: number, stringDelimiters: string[]): boolean {
  let inString: string | undefined;
  let i = 0;
  const sortedDelimiters = [...stringDelimiters].sort((a, b) => b.length - a.length);
  while (i < pos) {
    if (inString) {
      if (line.slice(i).startsWith(inString)) {
        if (inString.length === 1 && i > 0 && line[i - 1] === "\\") {
          let backslashes = 0;
          let j = i - 1;
          while (j >= 0 && line[j] === "\\") {
            backslashes += 1;
            j -= 1;
          }
          if (backslashes % 2 === 1) {
            i += 1;
            continue;
          }
        }
        i += inString.length;
        inString = undefined;
        continue;
      }
      i += 1;
    } else {
      const matched = sortedDelimiters.find((delimiter) => line.slice(i).startsWith(delimiter));
      if (matched) {
        inString = matched;
        i += matched.length;
      } else {
        i += 1;
      }
    }
  }
  return inString !== undefined;
}

/**
 * @brief Removes a trailing single-line comment from a source line.
 * @details Scans the line while respecting string literals so comment markers inside strings are preserved. Runtime is O(n) in line length. No external state is mutated.
 * @param[in] line {string} Source line to strip.
 * @param[in] singleComment {string | undefined} Language single-line comment marker.
 * @param[in] stringDelimiters {string[]} Supported string delimiters for the language.
 * @return {string} Line content before the first real comment marker.
 */
function removeInlineComment(line: string, singleComment: string | undefined, stringDelimiters: string[]): string {
  if (!singleComment) return line;
  const sortedDelimiters = [...stringDelimiters].sort((a, b) => b.length - a.length);
  let inString: string | undefined;
  let i = 0;
  while (i < line.length) {
    if (inString) {
      if (line.slice(i).startsWith(inString)) {
        if (inString.length === 1 && i > 0 && line[i - 1] === "\\") {
          let backslashes = 0;
          let j = i - 1;
          while (j >= 0 && line[j] === "\\") {
            backslashes += 1;
            j -= 1;
          }
          if (backslashes % 2 === 1) {
            i += 1;
            continue;
          }
        }
        i += inString.length;
        inString = undefined;
      } else {
        i += 1;
      }
      continue;
    }

    if (line.slice(i, i + singleComment.length) === singleComment) {
      return line.slice(0, i);
    }
    const matched = sortedDelimiters.find((delimiter) => line.slice(i).startsWith(delimiter));
    if (matched) {
      inString = matched;
      i += matched.length;
    } else {
      i += 1;
    }
  }
  return line;
}

/**
 * @brief Builds one rendered compressed line entry.
 * @details Materializes both the raw compressed text and the display text prefixed with the original source line number. Runtime is O(n) in line length. No side effects occur.
 * @param[in] text {string} Compressed source text for one retained line.
 * @param[in] sourceLineNumber {number} Original source line number.
 * @param[in] compressedLineNumber {number} One-based output line number inside the compressed excerpt.
 * @return {CompressedLineEntry} Structured compressed line entry whose `display_text` always carries the `<sourceLineNumber>: ` prefix.
 * @satisfies REQ-012
 */
function buildCompressedLineEntry(
  text: string,
  sourceLineNumber: number,
  compressedLineNumber: number,
): CompressedLineEntry {
  return {
    compressed_line_number: compressedLineNumber,
    source_line_number: sourceLineNumber,
    text,
    display_text: `${sourceLineNumber}: ${text}`,
  };
}

/**
 * @brief Formats compressed line entries as newline-delimited text.
 * @details Joins pre-rendered display lines without adding headers, fences, or other presentation artifacts. Runtime is O(n) in entry count and aggregate content length. No side effects occur.
 * @param[in] entries {CompressedLineEntry[]} Structured compressed line entries.
 * @return {string} Final compressed source text.
 */
function formatCompressedSourceText(entries: CompressedLineEntry[]): string {
  return entries.map((entry) => entry.display_text).join("\n");
}

/**
 * @brief Normalizes one retained source line while preserving requested indentation semantics.
 * @details Preserves the full leading whitespace prefix for indentation-significant languages and for any other line whose leading indentation contains at least one tab, while trimming leading whitespace for space-only indentation in other languages. Runtime is O(n) in line length. No external state is mutated.
 * @param[in] line {string} Candidate source line after comment removal.
 * @param[in] preserveIndent {boolean} Whether the language requires full indentation preservation.
 * @return {string} Normalized retained line, or an empty string when no content remains.
 */
function normalizeRetainedLineIndentation(line: string, preserveIndent: boolean): string {
  const content = line.trim();
  if (!content) {
    return "";
  }

  const leading = line.slice(0, line.length - line.trimStart().length);
  if (preserveIndent || leading.includes("\t")) {
    return `${leading}${content}`;
  }

  return content;
}

/**
 * @brief Determines whether a `/` at `pos` in a JS/TS line begins a regular-expression literal.
 * @details Inspects the preceding non-whitespace token: expression-opening punctuation or unary/control keywords permit a regex literal, whereas identifiers, numbers, and closing delimiters indicate division. Runtime is O(n) in prefix length.
 * @param[in] line {string} Source line being scanned.
 * @param[in] pos {number} Index of the candidate `/` character.
 * @return {boolean} `true` when `/` begins a regex literal.
 * @satisfies REQ-012
 */
function canStartJsRegexLiteral(line: string, pos: number): boolean {
  const before = line.slice(0, pos).trimEnd();
  if (before === "") {
    return true;
  }
  const lastChar = before[before.length - 1]!;
  if ("([=,;:!?&|+-*~^%{}<>".includes(lastChar)) {
    return true;
  }
  const wordMatch = before.match(/(?:^|[^\w$])([A-Za-z_$][\w$]*)$/);
  if (!wordMatch) {
    return false;
  }
  return [
    "return",
    "case",
    "throw",
    "in",
    "of",
    "typeof",
    "void",
    "delete",
    "await",
    "yield",
    "new",
    "else",
    "do",
  ].includes(wordMatch[1]!);
}

/**
 * @brief Strips JS/TS single-line and multi-line comments from one line while tracking regex and template literals.
 * @details Preserves code inside single-quoted strings, double-quoted strings, multi-line backtick template literals, and regex literals (including `[...]` character classes and escaped slashes) so `/*` or `//` inside them never corrupt or swallow executable code. Runtime is O(n) in line length.
 * @param[in] line {string} Raw source line.
 * @param[in] state {{ inMultiComment: boolean; inTemplateLiteral: boolean }} Persistent cross-line lexer state.
 * @return {{ text: string; inMultiComment: boolean; inTemplateLiteral: boolean }} Comment-stripped line text and updated lexer state.
 * @satisfies REQ-012
 */
function stripJsTsCommentsFromLine(
  line: string,
  state: { inMultiComment: boolean; inTemplateLiteral: boolean },
): { text: string; inMultiComment: boolean; inTemplateLiteral: boolean } {
  let inMultiComment = state.inMultiComment;
  let inTemplateLiteral = state.inTemplateLiteral;
  let out = "";
  let i = 0;

  while (i < line.length) {
    if (inMultiComment) {
      const endIdx = line.indexOf("*/", i);
      if (endIdx === -1) {
        return { text: out, inMultiComment: true, inTemplateLiteral };
      }
      i = endIdx + 2;
      inMultiComment = false;
      continue;
    }

    if (inTemplateLiteral) {
      const ch = line[i]!;
      if (ch === "\\" && i + 1 < line.length) {
        out += line.slice(i, i + 2);
        i += 2;
        continue;
      }
      out += ch;
      if (ch === "`") {
        inTemplateLiteral = false;
      }
      i += 1;
      continue;
    }

    const ch = line[i]!;
    const next = line[i + 1];

    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < line.length) {
        const cur = line[i]!;
        if (cur === "\\" && i + 1 < line.length) {
          out += line.slice(i, i + 2);
          i += 2;
          continue;
        }
        out += cur;
        i += 1;
        if (cur === quote) {
          break;
        }
      }
      continue;
    }

    if (ch === "`") {
      out += ch;
      inTemplateLiteral = true;
      i += 1;
      continue;
    }

    if (ch === "/" && next === "/") {
      break;
    }

    if (ch === "/" && next === "*") {
      inMultiComment = true;
      i += 2;
      continue;
    }

    if (ch === "/" && canStartJsRegexLiteral(out, out.length)) {
      out += ch;
      i += 1;
      let inCharClass = false;
      while (i < line.length) {
        const cur = line[i]!;
        if (cur === "\\" && i + 1 < line.length) {
          out += line.slice(i, i + 2);
          i += 2;
          continue;
        }
        out += cur;
        i += 1;
        if (cur === "[") {
          inCharClass = true;
        } else if (cur === "]") {
          inCharClass = false;
        } else if (cur === "/" && !inCharClass) {
          while (i < line.length && /[a-zA-Z]/.test(line[i]!)) {
            out += line[i]!;
            i += 1;
          }
          break;
        }
      }
      continue;
    }

    out += ch;
    i += 1;
  }

  return { text: out, inMultiComment, inTemplateLiteral };
}

/**
 * @brief Strips VHDL single-line (`--`) and VHDL-2008 multi-line (`/* ... *\/`) comments from one line.
 * @details Preserves double-quoted string literals (with `""` escaping), extended identifiers (`\...\`), single-quote character literals (`'0'`, `'Z'`), qualified expressions (`std_logic'('1')`), and tick attributes (`clk'event`, `sig'range`) without treating apostrophes or backslashes inside strings as delimiters. Runtime is O(n) in line length.
 * @param[in] line {string} Raw VHDL source line.
 * @param[in] state {{ inMultiComment: boolean }} Persistent cross-line block-comment state.
 * @return {{ text: string; inMultiComment: boolean }} Comment-stripped line text and updated block-comment state.
 * @satisfies REQ-012
 */
function stripVhdlCommentsFromLine(
  line: string,
  state: { inMultiComment: boolean },
): { text: string; inMultiComment: boolean } {
  let inMultiComment = state.inMultiComment;
  let out = "";
  let i = 0;

  while (i < line.length) {
    if (inMultiComment) {
      const endIdx = line.indexOf("*/", i);
      if (endIdx === -1) {
        return { text: out, inMultiComment: true };
      }
      i = endIdx + 2;
      inMultiComment = false;
      continue;
    }

    const ch = line[i]!;
    const next = line[i + 1];

    if (ch === '"') {
      out += ch;
      i += 1;
      while (i < line.length) {
        const cur = line[i]!;
        out += cur;
        i += 1;
        if (cur === '"') {
          if (i < line.length && line[i] === '"') {
            out += '"';
            i += 1;
            continue;
          }
          break;
        }
      }
      continue;
    }

    if (ch === "\\") {
      out += ch;
      i += 1;
      while (i < line.length) {
        const cur = line[i]!;
        out += cur;
        i += 1;
        if (cur === "\\") {
          if (i < line.length && line[i] === "\\") {
            out += "\\";
            i += 1;
            continue;
          }
          break;
        }
      }
      continue;
    }

    if (ch === "-" && next === "-") {
      break;
    }

    if (ch === "/" && next === "*") {
      inMultiComment = true;
      i += 2;
      continue;
    }

    out += ch;
    i += 1;
  }

  return { text: out, inMultiComment };
}

/**
 * @brief Compresses in-memory source text into the structured compression model.
 * @details Removes blank lines and comments, preserves shebangs, respects string-literal, JS/TS regex-literal, and multi-line template-literal boundaries, retains full leading indentation for indentation-significant languages, preserves leading-tab indentation for other languages, and emits both structured line entries and a rendered text excerpt whose every line is prefixed with its original source line number. Runtime is O(n) in source length. No external state is mutated.
 * @param[in] source {string} Raw source text.
 * @param[in] language {string} Canonical compression language identifier.
 * @return {CompressedSourceResult} Structured compression result.
 * @throws {Error} Throws when the language is unsupported.
 * @satisfies REQ-012
 */
export function compressSourceDetailed(source: string, language: string): CompressedSourceResult {
  const specs = getSpecs();
  const langKey = language.toLowerCase().trim().replace(/^\./, "");
  const spec = specs[langKey];
  if (!spec) {
    throw new Error(`Unsupported language: ${language}`);
  }

  const preserveIndent = INDENT_SIGNIFICANT.has(langKey);
  const lines = source.split("\n");
  const retainedEntries: Array<[number, string]> = [];

  if (
    langKey === "javascript"
    || langKey === "js"
    || langKey === "typescript"
    || langKey === "ts"
  ) {
    let lexerState = { inMultiComment: false, inTemplateLiteral: false };
    for (let index = 0; index < lines.length; index += 1) {
      const rawLine = lines[index] ?? "";
      if (index === 0 && rawLine.trim().startsWith("#!")) {
        retainedEntries.push([1, rawLine.trim()]);
        continue;
      }
      const result = stripJsTsCommentsFromLine(rawLine, lexerState);
      lexerState = {
        inMultiComment: result.inMultiComment,
        inTemplateLiteral: result.inTemplateLiteral,
      };
      const normalized = normalizeRetainedLineIndentation(result.text, preserveIndent).replace(/[ \t]+$/g, "");
      if (normalized) {
        retainedEntries.push([index + 1, normalized]);
      }
    }
    const compressedLines = retainedEntries.map(([sourceLineNumber, text], outputIndex) =>
      buildCompressedLineEntry(text, sourceLineNumber, outputIndex + 1),
    );
    const sourceLineCount = countLogicalLines(source);
    const sourceStartLineNumber = compressedLines[0]?.source_line_number ?? 0;
    const sourceEndLineNumber = compressedLines[compressedLines.length - 1]?.source_line_number ?? 0;
    return {
      language_id: langKey,
      source_line_count: sourceLineCount,
      source_start_line_number: sourceStartLineNumber,
      source_end_line_number: sourceEndLineNumber,
      source_line_range: [sourceStartLineNumber, sourceEndLineNumber],
      compressed_line_count: compressedLines.length,
      removed_line_count: Math.max(sourceLineCount - compressedLines.length, 0),
      compressed_lines: compressedLines,
      compressed_source_text: formatCompressedSourceText(compressedLines),
    };
  }

  if (langKey === "vhdl" || langKey === "vhd") {
    let vhdlState = { inMultiComment: false };
    for (let index = 0; index < lines.length; index += 1) {
      const rawLine = lines[index] ?? "";
      const result = stripVhdlCommentsFromLine(rawLine, vhdlState);
      vhdlState = { inMultiComment: result.inMultiComment };
      const normalized = normalizeRetainedLineIndentation(result.text, preserveIndent).replace(/[ \t]+$/g, "");
      if (normalized) {
        retainedEntries.push([index + 1, normalized]);
      }
    }
    const compressedLines = retainedEntries.map(([sourceLineNumber, text], outputIndex) =>
      buildCompressedLineEntry(text, sourceLineNumber, outputIndex + 1),
    );
    const sourceLineCount = countLogicalLines(source);
    const sourceStartLineNumber = compressedLines[0]?.source_line_number ?? 0;
    const sourceEndLineNumber = compressedLines[compressedLines.length - 1]?.source_line_number ?? 0;
    return {
      language_id: langKey,
      source_line_count: sourceLineCount,
      source_start_line_number: sourceStartLineNumber,
      source_end_line_number: sourceEndLineNumber,
      source_line_range: [sourceStartLineNumber, sourceEndLineNumber],
      compressed_line_count: compressedLines.length,
      removed_line_count: Math.max(sourceLineCount - compressedLines.length, 0),
      compressed_lines: compressedLines,
      compressed_source_text: formatCompressedSourceText(compressedLines),
    };
  }

  let inMultiComment = false;
  const multiCommentStart = spec.multiCommentStart;
  const multiCommentEnd = spec.multiCommentEnd;
  const stringDelimiters = spec.stringDelimiters;

  const isPython = langKey === "python";
  let inPythonDocstring = false;
  let pythonDocstringDelimiter: string | undefined;

  let index = 0;
  while (index < lines.length) {
    let line = lines[index] ?? "";

    if (inMultiComment) {
      if (multiCommentEnd && line.includes(multiCommentEnd)) {
        const endPos = line.indexOf(multiCommentEnd) + multiCommentEnd.length;
        const remainder = line.slice(endPos);
        inMultiComment = false;
        if (remainder.trim()) {
          lines[index] = remainder;
          continue;
        }
      }
      index += 1;
      continue;
    }

    if (isPython && inPythonDocstring) {
      if (pythonDocstringDelimiter && line.includes(pythonDocstringDelimiter)) {
        const endPos = line.indexOf(pythonDocstringDelimiter) + pythonDocstringDelimiter.length;
        const remainder = line.slice(endPos);
        inPythonDocstring = false;
        pythonDocstringDelimiter = undefined;
        if (remainder.trim()) {
          lines[index] = remainder;
          continue;
        }
      }
      index += 1;
      continue;
    }

    const stripped = line.trim();
    if (!stripped) {
      index += 1;
      continue;
    }

    if (multiCommentStart) {
      if (isPython) {
        let dropped = false;
        for (const quote of ['"""', "'''"]) {
          if (!stripped.startsWith(quote)) continue;
          if (stripped.endsWith(quote) && stripped.length >= 6 && stripped.split(quote).length - 1 >= 2) {
            const codeBefore = line.slice(0, line.indexOf(quote)).trim();
            if (!codeBefore) {
              dropped = true;
              break;
            }
          } else if ((stripped.match(new RegExp(quote.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"))?.length ?? 0) === 1) {
            const codeBefore = line.slice(0, line.indexOf(quote)).trim();
            if (!codeBefore) {
              inPythonDocstring = true;
              pythonDocstringDelimiter = quote;
              dropped = true;
              break;
            }
          }
        }
        if (dropped) {
          index += 1;
          continue;
        }
      } else {
        const multiCommentPos = stripped.indexOf(multiCommentStart);
        if (multiCommentPos !== -1) {
          const fullPos = line.indexOf(multiCommentStart);
          if (!isInString(line, fullPos, stringDelimiters)) {
            const afterStart = line.slice(fullPos + multiCommentStart.length);
            const closePos = multiCommentEnd ? afterStart.indexOf(multiCommentEnd) : -1;
            if (closePos !== -1 && multiCommentStart !== multiCommentEnd) {
              line = line.slice(0, fullPos) + afterStart.slice(closePos + multiCommentEnd!.length);
              if (!line.trim()) {
                index += 1;
                continue;
              }
              lines[index] = line;
              continue;
            }
            const before = line.slice(0, fullPos);
            inMultiComment = true;
            if (before.trim()) {
              line = before;
            } else {
              index += 1;
              continue;
            }
          }
        }
      }
    }

    if (spec.singleComment && stripped.startsWith(spec.singleComment)) {
      if (stripped.startsWith("#!") && index === 0) {
        retainedEntries.push([index + 1, stripped]);
      }
      index += 1;
      continue;
    }

    if (spec.singleComment) {
      line = removeInlineComment(line, spec.singleComment, stringDelimiters);
    }

    line = normalizeRetainedLineIndentation(line, preserveIndent);
    if (!line) {
      index += 1;
      continue;
    }

    line = line.replace(/[ \t]+$/g, "");
    if (line) {
      retainedEntries.push([index + 1, line]);
    }
    index += 1;
  }

  const compressedLines = retainedEntries.map(([sourceLineNumber, text], outputIndex) =>
    buildCompressedLineEntry(text, sourceLineNumber, outputIndex + 1),
  );
  const sourceLineCount = countLogicalLines(source);
  const sourceStartLineNumber = compressedLines[0]?.source_line_number ?? 0;
  const sourceEndLineNumber = compressedLines[compressedLines.length - 1]?.source_line_number ?? 0;

  return {
    language_id: langKey,
    source_line_count: sourceLineCount,
    source_start_line_number: sourceStartLineNumber,
    source_end_line_number: sourceEndLineNumber,
    source_line_range: [sourceStartLineNumber, sourceEndLineNumber],
    compressed_line_count: compressedLines.length,
    removed_line_count: Math.max(sourceLineCount - compressedLines.length, 0),
    compressed_lines: compressedLines,
    compressed_source_text: formatCompressedSourceText(compressedLines),
  };
}

/**
 * @brief Compresses in-memory source text for one language.
 * @details Delegates to `compressSourceDetailed(...)` and returns only the rendered compressed source text so CLI and markdown-oriented paths keep their established numbered text contract. Runtime is O(n) in source length. No external state is mutated.
 * @param[in] source {string} Raw source text.
 * @param[in] language {string} Canonical compression language identifier.
 * @return {string} Compressed source text whose lines carry original source line-number prefixes.
 * @throws {Error} Throws when the language is unsupported.
 * @satisfies REQ-012
 */
export function compressSource(source: string, language: string): string {
  return compressSourceDetailed(source, language).compressed_source_text;
}

/**
 * @brief Compresses one source file from disk into the structured compression model.
 * @details Detects the language when not supplied, reads the file as UTF-8, and delegates to `compressSourceDetailed(...)`. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] filePath {string} Source file path.
 * @param[in] language {string | undefined} Optional explicit language override.
 * @return {CompressedSourceResult} Structured compression result whose rendered lines carry original source line-number prefixes.
 * @throws {Error} Throws when the language cannot be detected or the file cannot be read.
 * @satisfies REQ-012
 */
export function compressFileDetailed(filePath: string, language?: string): CompressedSourceResult {
  const detectedLanguage = language ?? detectLanguage(filePath);
  if (!detectedLanguage) {
    throw new Error(`Cannot detect language for '${filePath}'. Use --lang to specify explicitly.`);
  }
  const source = fs.readFileSync(filePath, "utf8");
  return compressSourceDetailed(source, detectedLanguage);
}

/**
 * @brief Compresses one source file from disk.
 * @details Delegates to `compressFileDetailed(...)` and returns only the rendered compressed source text so CLI and markdown emitters can retain their established numbered text contract. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] filePath {string} Source file path.
 * @param[in] language {string | undefined} Optional explicit language override.
 * @return {string} Compressed source text whose lines carry original source line-number prefixes.
 * @throws {Error} Throws when the language cannot be detected or the file cannot be read.
 * @satisfies REQ-012
 */
export function compressFile(filePath: string, language?: string): string {
  return compressFileDetailed(filePath, language).compressed_source_text;
}
