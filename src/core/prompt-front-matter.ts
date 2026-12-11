/**
 * @file
 * @brief Parses the leading YAML front-matter block of bundled prompt markdown.
 * @details Provides pure, filesystem-free extraction of the `---`-delimited front-matter block, top-level `key: value` scalar parsing with surrounding quote stripping, first-body-heading extraction, and the prompt-command description fallback chain consumed by extension command registration. Runtime is O(n) in prompt length per call. The module performs no I/O and mutates no external state.
 */

/**
 * @brief Matches the leading YAML front-matter block of one bundled prompt.
 * @details Captures the block content between an opening `---` line anchored at text start and the first closing `---` line that ends its own line; lazy matching stops at the first closing delimiter, and optional horizontal whitespace plus CR are tolerated on both delimiter lines. Application complexity is O(n) in prompt length.
 */
const PROMPT_FRONT_MATTER_BLOCK_PATTERN = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * @brief Matches one top-level front-matter scalar line.
 * @details Captures an unindented key of `[A-Za-z0-9_-]+` characters followed by a colon and an optional value separated by at least one horizontal-whitespace character; indented lines, list items, and `key:value` plain scalars never match, so nested mappings are excluded from the scalar map. Application complexity is O(l) in line length.
 */
const FRONT_MATTER_SCALAR_LINE_PATTERN = /^([A-Za-z0-9_-]+):(?:[ \t]+(.*?))?[ \t]*$/;

/**
 * @brief Matches YAML block-scalar indicators occupying a whole scalar value.
 * @details Matches `|` or `>` followed by an optional `+`/`-` chomping indicator, optional explicit indentation digit, and optional trailing `+`/`-` chomping indicator so folded and literal block scalars such as `>`, `|-`, or `|2-` are excluded from the scalar map; their indented content lines are already excluded by the scalar-line pattern. Application complexity is O(l) in value length.
 */
const FRONT_MATTER_BLOCK_SCALAR_INDICATOR_PATTERN = /^[|>][+-]?[0-9]*[+-]?$/;

/**
 * @brief Matches the first Markdown level-one heading of one prompt body.
 * @details Captures the heading payload after `# ` from a line start, excludes trailing horizontal whitespace from the capture, and restricts the result to the first occurrence through non-global application. Application complexity is O(n) in body length.
 */
const PROMPT_BODY_HEADING_PATTERN = /^# (.+?)[ \t]*$/m;

/**
 * @brief Describes the parsed YAML front matter of one bundled prompt.
 * @details `present` reports whether a leading `---`-delimited block was found, `raw` stores the block content without delimiter lines, and `scalars` maps every top-level scalar key to its unquoted value with first-occurrence precedence; nested mappings, block scalars, and empty-valued container keys are omitted. The interface is compile-time only and introduces no runtime side effects.
 */
export interface PromptFrontMatter {
  present: boolean;
  raw: string;
  scalars: Readonly<Record<string, string>>;
}

/**
 * @brief Strips one surrounding quote pair from a front-matter scalar value.
 * @details Removes a leading plus trailing `"` pair while unescaping `\"` and `\\`, or a leading plus trailing `'` pair while unescaping `''`; every other value returns unchanged. Runtime is O(v) in value length. No external state is mutated.
 * @param[in] value {string} Raw scalar value after outer-whitespace trimming.
 * @return {string} Unquoted scalar value.
 */
function stripFrontMatterScalarQuotes(value: string): string {
  if (value.length >= 2 && value.startsWith("\"") && value.endsWith("\"")) {
    return value.slice(1, -1).replace(/\\(["\\])/g, "$1");
  }
  if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
    return value.slice(1, -1).replace(/''/g, "'");
  }
  return value;
}

/**
 * @brief Parses one front-matter line into a top-level scalar key-value pair.
 * @details Applies the scalar-line pattern, trims the raw value, cuts unquoted values at the first ` #` inline-comment opener, strips one surrounding quote pair, and yields `undefined` for block-scalar indicator values, empty-valued container keys, and non-scalar lines. Runtime is O(l) in line length. No external state is mutated.
 * @param[in] line {string} Single front-matter line without its line terminator.
 * @return {[string, string] | undefined} Key plus unquoted value, or `undefined` for non-scalar lines.
 */
function parseFrontMatterScalarLine(line: string): [string, string] | undefined {
  const match = FRONT_MATTER_SCALAR_LINE_PATTERN.exec(line);
  if (!match) {
    return undefined;
  }
  let value = (match[2] ?? "").trim();
  if (value === "" || FRONT_MATTER_BLOCK_SCALAR_INDICATOR_PATTERN.test(value)) {
    return undefined;
  }
  if (value[0] !== "\"" && value[0] !== "'") {
    const commentIndex = value.indexOf(" #");
    if (commentIndex >= 0) {
      value = value.slice(0, commentIndex).trim();
    }
    if (value === "") {
      return undefined;
    }
  }
  return [match[1], stripFrontMatterScalarQuotes(value)];
}

/**
 * @brief Builds the generated command-description label used when a bundled prompt exposes neither a front-matter `description` scalar nor a level-one heading.
 * @details Prefixes the prompt name with the fixed `Run pi-usereq prompt ` label so command registration always receives a non-empty description. Runtime is O(p) in prompt-name length. No external state is mutated.
 * @param[in] promptName {string} Bundled prompt name without the `req-` prefix.
 * @return {string} Generated description label.
 */
function formatGeneratedPromptDescription(promptName: string): string {
  return `Run pi-usereq prompt ${promptName}`;
}

/**
 * @brief Parses the leading YAML front-matter block of one prompt text.
 * @details Matches the block pattern at text start, splits the captured content on line terminators, and reduces every top-level scalar line into the scalar map with first-occurrence precedence for duplicate keys; an absent block yields `present: false`, an empty `raw`, and an empty `scalars` map. Nested mappings, block scalars, and empty-valued container keys are skipped. Runtime is O(n) in prompt length. No external state is mutated.
 * @param[in] text {string} Raw bundled prompt markdown.
 * @return {PromptFrontMatter} Parsed front matter.
 * @satisfies REQ-943
 */
export function parsePromptFrontMatter(text: string): PromptFrontMatter {
  const match = PROMPT_FRONT_MATTER_BLOCK_PATTERN.exec(text);
  if (!match) {
    return { present: false, raw: "", scalars: {} };
  }
  const raw = match[1];
  const scalars: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const parsed = parseFrontMatterScalarLine(line);
    if (parsed && !(parsed[0] in scalars)) {
      scalars[parsed[0]] = parsed[1];
    }
  }
  return { present: true, raw, scalars };
}

/**
 * @brief Removes the leading YAML front-matter block from one prompt text.
 * @details Replaces the first block-pattern match with the empty string and returns the input unchanged when no leading block exists. Runtime is O(n) in prompt length. No external state is mutated.
 * @param[in] text {string} Raw bundled prompt markdown.
 * @return {string} Prompt body without the front-matter block.
 */
export function stripPromptFrontMatter(text: string): string {
  return text.replace(PROMPT_FRONT_MATTER_BLOCK_PATTERN, "");
}

/**
 * @brief Reads one top-level scalar from the leading YAML front matter.
 * @details Parses the front matter and returns the requested unquoted scalar value, or the empty string when the block or the key is absent. Runtime is O(n) in prompt length. No external state is mutated.
 * @param[in] text {string} Raw bundled prompt markdown.
 * @param[in] key {string} Top-level scalar key.
 * @return {string} Unquoted scalar value or the empty string.
 */
export function readPromptFrontMatterScalar(text: string, key: string): string {
  return parsePromptFrontMatter(text).scalars[key] ?? "";
}

/**
 * @brief Extracts the first Markdown level-one heading payload from the prompt body.
 * @details Strips the leading front-matter block so `#` YAML comment lines inside the block never match, applies the body-heading pattern, and trims the captured payload; returns the empty string when the body has no level-one heading. Runtime is O(n) in prompt length. No external state is mutated.
 * @param[in] text {string} Raw bundled prompt markdown.
 * @return {string} First `# ` heading payload of the body, or the empty string.
 */
export function readPromptBodyHeading(text: string): string {
  const headingMatch = stripPromptFrontMatter(text).match(PROMPT_BODY_HEADING_PATTERN);
  return headingMatch?.[1]?.trim() ?? "";
}

/**
 * @brief Resolves the slash-command description for one bundled prompt text.
 * @details Applies the fixed fallback chain: the front-matter `description` scalar, then the first body `# ` heading, then the generated `Run pi-usereq prompt <prompt>` label; every candidate is pre-trimmed and empty candidates fall through to the next source. Runtime is O(n) in prompt length. No external state is mutated.
 * @param[in] text {string} Raw bundled prompt markdown.
 * @param[in] promptName {string} Bundled prompt name without the `req-` prefix.
 * @return {string} Non-empty command description.
 * @satisfies REQ-004, REQ-944
 */
export function resolvePromptDescription(text: string, promptName: string): string {
  return readPromptFrontMatterScalar(text, "description")
    || readPromptBodyHeading(text)
    || formatGeneratedPromptDescription(promptName);
}
