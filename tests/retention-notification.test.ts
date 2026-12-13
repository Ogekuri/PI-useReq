import test from "node:test";
import assert from "node:assert/strict";
import { type AgentFinalOutputReport } from "../src/core/agent-final-output.js";
import { ANSI_INTENSE_WHITE, ANSI_INTENSE_YELLOW } from "../src/core/ansi-style.js";
import {
  buildAgentFinalOutputAnsiPrintout,
  buildAgentFinalOutputBlockedGateMessage,
  buildContextRetentionLine,
  buildContextRetentionNotificationMessage,
} from "../src/core/retention-notification.js";

/**
 * @brief Builds one synthetic final-output report fixture for retention-notification tests.
 * @details Returns one valid `AgentFinalOutputReport` with `result` `ok`, fixed `summary` and `outcome` strings, and one mandated `/req-workflow` follow-up command so the ANSI renderer, the command table, and the numbered list all have deterministic content. Runtime is O(1). No external state is mutated.
 * @return {AgentFinalOutputReport} Deterministic report fixture.
 */
function buildReportFixture(): AgentFinalOutputReport {
  return {
    result: "ok",
    summary: "Implementation complete.",
    outcome: "ok. The defect fix passed every gate.",
    next_commands: [{ command: "req-workflow", text: "" }],
  };
}

/**
 * @brief Builds one synthetic Next-Workflow entry fixture with one input-text case and one empty case.
 * @details Returns two entries in deterministic order: one command without input text and one command with a short input text below the condensation limit, so both table renderings exercise both cell shapes. Runtime is O(1). No external state is mutated.
 * @return {{command: string; inputText: string}[]} Deterministic entry fixtures.
 */
function buildEntryFixtures(): { command: string; inputText: string }[] {
  return [
    { command: "req-workflow", inputText: "" },
    { command: "req-fix", inputText: "short text" },
  ];
}

/**
 * @brief Verifies the retention line renders the intense-white sentence with the intense-yellow percentage segment.
 * @details Asserts the exact ANSI-styled concatenation for one finite percentage so the byte-level styling contract of the retention sentence stays pinned. Runtime is O(1). No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when the styled segments or their order differ.
 * @satisfies REQ-716, REQ-717
 */
test("retention line styles the sentence in intense white with the percentage in intense yellow", () => {
  const line = buildContextRetentionLine(33);
  const expected = [
    `\u001b[${ANSI_INTENSE_WHITE}mContext retained. Current context usage: \u001b[0m`,
    `\u001b[${ANSI_INTENSE_YELLOW}m33%\u001b[0m`,
    `\u001b[${ANSI_INTENSE_WHITE}m. Start a new session with a clean context (/new) before the next /req-* command.\u001b[0m`,
  ].join("");
  assert.equal(line, expected);
});

/**
 * @brief Verifies the retention line falls back to the unstyled sentence when no finite percentage exists.
 * @details Asserts the exact plain sentence for `undefined`, `NaN`, and `Infinity` percentages, each free of ANSI escape bytes, so absent context-usage snapshots never emit partial styling. Runtime is O(1). No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when a fallback line carries ANSI escapes or the wrong sentence.
 * @satisfies REQ-716, REQ-363
 */
test("retention line without a finite percentage stays plain", () => {
  const expected = "Context retained. Start a new session with a clean context (/new) before the next /req-* command.";
  for (const percent of [undefined, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.equal(buildContextRetentionLine(percent), expected);
  }
});

/**
 * @brief Verifies the ANSI printout composes the boxed report and the Next-Workflow command table.
 * @details Asserts the printout contains the rounded section-title box with intense-yellow wrapping, the rounded table with the double-line header separator, right-aligned ordinals, prefix-free uppercase commands, and the `N/A` placeholder, in report-before-table order. Runtime is O(n) in printout length. No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when the box, the table, or their order is missing.
 * @satisfies REQ-712, REQ-713, REQ-714, REQ-720, REQ-722, REQ-723, REQ-724
 */
test("ANSI printout composes boxed report sections and the next-workflow command table", () => {
  const printout = buildAgentFinalOutputAnsiPrintout(buildReportFixture(), buildEntryFixtures());
  const boxIndex = printout.indexOf("╭");
  const tableIndex = printout.search(/╞═+╪═+╪═+╡/);
  assert.ok(printout.includes(`\u001b[${ANSI_INTENSE_YELLOW}m╭`), "box lines must print in intense yellow");
  assert.ok(printout.includes(`│ Summary │`), "summary heading must render as a box line");
  assert.ok(printout.includes("│  1 │ WORKFLOW      │ N/A        │"), "right-aligned ordinal, uppercase prefix-free command, and N/A cell must render");
  assert.ok(printout.includes("│  2 │ FIX           │ short text │"), "full input-text cell must render");
  assert.ok(boxIndex !== -1 && tableIndex !== -1 && boxIndex < tableIndex, "report must precede the table");
  assert.ok(!printout.includes("## **"), "plain markdown headings must never survive ANSI rendering");
});

/**
 * @brief Verifies the ANSI printout degenerates to the table when no report is captured.
 * @details Asserts the undefined-report case with captured entries returns exactly the table printout and the empty-entry case with a captured report returns exactly the ANSI report. Runtime is O(n) in printout length. No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when either degenerate case leaks the other payload or returns a non-empty result for empty inputs.
 * @satisfies REQ-712, REQ-722
 */
test("ANSI printout degenerates to the sole available payload", () => {
  assert.equal(buildAgentFinalOutputAnsiPrintout(undefined, []), "");
  const tableOnly = buildAgentFinalOutputAnsiPrintout(undefined, buildEntryFixtures());
  assert.ok(/╞═+╪═+╪═+╡/.test(tableOnly) && !tableOnly.includes("│ Summary │"));
  const reportOnly = buildAgentFinalOutputAnsiPrintout(buildReportFixture(), []);
  assert.ok(reportOnly.includes("│ Summary │") && !/╞═+╪═+╪═+╡/.test(reportOnly));
});

/**
 * @brief Verifies the merged retention notification carries report, table, colored retention line, and `/req-continue` command table in one message.
 * @details Asserts one message contains the boxed ANSI report, the full-text command table, the exact styled retention line, and the `/req-continue` command table carrying only the condensed citations in the mandated order (report, table, retention line, blank line, `/req-continue` table) with no plain-markdown duplicate of the report. Runtime is O(n) in message length. No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when any segment is missing, misordered, duplicated as plain markdown, or when the message is empty.
 * @satisfies REQ-360, REQ-361, REQ-362, REQ-657, REQ-658, REQ-681, REQ-682, REQ-683, REQ-712, REQ-713, REQ-716, REQ-717, REQ-722, REQ-733, REQ-734
 */
test("retention notification merges report, table, retention line, and continue table into one message", () => {
  const message = buildContextRetentionNotificationMessage(
    33,
    buildReportFixture(),
    buildEntryFixtures(),
  );
  const boxIndex = message.indexOf("╭");
  const tableIndex = message.search(/╞═+╪═+╪═+╡/);
  const retentionIndex = message.indexOf("Context retained.");
  const continueTableIndex = message.indexOf("/req-continue 1");
  assert.ok(boxIndex !== -1, "boxed report must be present");
  assert.ok(tableIndex !== -1, "command table must be present");
  assert.ok(retentionIndex !== -1, "retention sentence must be present");
  assert.ok(continueTableIndex !== -1, "/req-continue command table must be present");
  assert.ok(boxIndex < tableIndex, "report must precede the table");
  assert.ok(tableIndex < retentionIndex, "table must precede the retention line");
  assert.ok(retentionIndex < continueTableIndex, "/req-continue table must follow the retention line");
  assert.ok(
    message.includes(`\u001b[${ANSI_INTENSE_YELLOW}m33%\u001b[0m`),
    "percentage segment must print in intense yellow",
  );
  assert.ok(message.includes("\u001b[0m\n\n╭──────────────────┬"), "the /req-continue table must follow one blank line after the retention line");
  assert.ok(message.includes("│ /req-continue 2  │ FIX      │ short text │"), "the citation row must carry the invokable command and workflow name");
  assert.equal(message.split("│ Summary │").length - 1, 1, "the report must appear exactly once");
  assert.ok(!message.includes("## **"), "no plain-markdown report duplicate may survive");
});

/**
 * @brief Verifies the merged retention notification degenerates to the retention payload when no report and no entries exist.
 * @details Asserts the no-capture case returns exactly the styled retention line and the no-report case with entries renders both command tables around the retention line without any report payload. Runtime is O(n) in message length. No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when stale report or table content leaks into the degenerate messages.
 * @satisfies REQ-361, REQ-657, REQ-684, REQ-712, REQ-733
 */
test("retention notification without captures prints only the retention payload", () => {
  const retentionOnly = buildContextRetentionNotificationMessage(33, undefined, []);
  assert.ok(retentionOnly.includes("Context retained.") && retentionOnly.includes("33%"));
  assert.ok(!retentionOnly.includes("╭") && !/╞═+╪═+╪═+╡/.test(retentionOnly));
  const tablesOnly = buildContextRetentionNotificationMessage(undefined, undefined, buildEntryFixtures());
  assert.ok(tablesOnly.startsWith("╭────┬"));
  assert.ok(tablesOnly.includes("Context retained. Start a new session"));
  assert.ok(tablesOnly.includes("│ /req-continue 1  │ WORKFLOW │ N/A        │"));
  assert.ok(!tablesOnly.includes("│ Summary │"));
});

/**
 * @brief Verifies the blocked-gate message merges the retention payload and appends the intense-red diagnostic last.
 * @details Asserts one message carries the boxed ANSI report, the Next-Workflow command table, the styled retention line, the `/req-continue` command table, and the caller-supplied diagnostic in the REQ-719 order (report, table, retention line, blank line, `/req-continue` table, blank line, diagnostic), plus the styled percentage segment and the absence of any plain-markdown report duplicate. Runtime is O(n) in message length. No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when any segment is missing, misordered, styled wrongly, or the diagnostic is not the message tail.
 * @satisfies REQ-657, REQ-716, REQ-717, REQ-719, REQ-722, REQ-733, REQ-796
 */
test("blocked-gate message merges the retention payload and appends the diagnostic last", () => {
  const message = buildAgentFinalOutputBlockedGateMessage(
    33,
    buildReportFixture(),
    buildEntryFixtures(),
    "ERROR: blocked.",
  );
  const boxIndex = message.indexOf("╭");
  const tableIndex = message.search(/╞═+╪═+╪═+╡/);
  const retentionIndex = message.indexOf("Context retained.");
  const continueTableIndex = message.indexOf("/req-continue 1");
  const diagnosticIndex = message.indexOf("ERROR: blocked.");
  assert.ok(boxIndex !== -1, "boxed report must be present");
  assert.ok(tableIndex !== -1, "Next-Workflow command table must be present");
  assert.ok(retentionIndex !== -1, "retention sentence must be present");
  assert.ok(continueTableIndex !== -1, "/req-continue command table must be present");
  assert.ok(diagnosticIndex !== -1, "terminal diagnostic must be present");
  assert.ok(boxIndex < tableIndex, "report must precede the Next-Workflow table");
  assert.ok(tableIndex < retentionIndex, "the Next-Workflow table must precede the retention line");
  assert.ok(retentionIndex < continueTableIndex, "the /req-continue table must follow the retention line per REQ-657");
  assert.ok(continueTableIndex < diagnosticIndex, "the diagnostic must follow the /req-continue table per REQ-719");
  assert.ok(message.endsWith("ERROR: blocked."), "the diagnostic must terminate the message byte-identically");
  assert.ok(message.includes(`\u001b[${ANSI_INTENSE_YELLOW}m33%\u001b[0m`), "the percentage segment must print in intense yellow");
  assert.ok(!message.includes("## **"), "no plain-markdown report duplicate may survive");
});
