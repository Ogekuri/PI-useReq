import test from "node:test";
import assert from "node:assert/strict";
import { ANSI_INTENSE_RED } from "../src/core/ansi-style.js";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDefaultConfig } from "../src/core/config.js";
import {
  CONTEXT_OCCUPANCY_MENU_ALERT_THRESHOLD_PERCENT,
  computeContextDocsConfigKey,
  computeContextDocsFingerprint,
  computeContextOccupancyFacts,
  enforceContextOccupancyLimit,
  formatConfigMenuContextOccupancySuffix,
} from "../src/core/context-file-size.js";
import { resolvePromptContextFlowDecision } from "../src/core/prompts.js";

/**
 * @brief Verifies occupancy facts expose the numeric displayed percentage beside the unchanged known-basis suffix.
 * @details Asserts `percent` equals the numeric form of the rendered one-decimal label while `suffix` keeps the exact plain `[<percent>% context]` shape free of ANSI escape bytes, pinning the known-basis facts contract used by every menu and non-menu consumer. Runtime is O(1). No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when the numeric percentage diverges from the displayed label or the suffix gains styling.
 * @satisfies TST-241, REQ-402, REQ-403
 */
test("occupancy facts expose the displayed numeric percentage with an unchanged known-basis suffix", () => {
  const facts = computeContextOccupancyFacts(360_000, 1_000_000);
  assert.equal(facts.percentLabel, "36");
  assert.equal(facts.percent, 36);
  assert.equal(facts.suffix, "[36% context]");
  assert.equal(facts.suffix.includes("\u001b"), false);
});

/**
 * @brief Verifies fallback-basis occupancy facts keep the starred suffix shape with the numeric displayed percentage.
 * @details Asserts the unknown max-input-context basis renders the `[<percent>%/1.0M* context]` suffix unchanged while `percent` still mirrors the displayed one-decimal label, so the documented fallback contract stays byte-stable. Runtime is O(1). No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when the fallback suffix shape, label, or numeric percentage diverges.
 * @satisfies TST-241, REQ-403
 */
test("fallback-basis occupancy facts keep the starred suffix with the numeric displayed percentage", () => {
  const facts = computeContextOccupancyFacts(400_000, undefined);
  assert.equal(facts.percentLabel, "40");
  assert.equal(facts.percent, 40);
  assert.equal(facts.suffix, "[40%/1.0M* context]");
  assert.equal(facts.suffix.includes("\u001b"), false);
});

/**
 * @brief Verifies the shared menu suffix helper returns the plain suffix at or below the 80-percent threshold.
 * @details Asserts displayed percentages of 79, exactly 80, and raw 80.04 rendered as the displayed `80` label all return the unchanged suffix without ANSI escapes, pinning the strict displayed-value threshold semantics at and below the boundary. Runtime is O(1). No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when a threshold-at-or-below suffix gains styling or changes text.
 * @satisfies TST-242, REQ-768, REQ-769
 */
test("menu suffix helper returns the plain suffix at or below 80 displayed percent", () => {
  assert.equal(CONTEXT_OCCUPANCY_MENU_ALERT_THRESHOLD_PERCENT, 80);
  const below = formatConfigMenuContextOccupancySuffix(computeContextOccupancyFacts(790_000, 1_000_000));
  assert.equal(below, "[79% context]");
  assert.equal(below.includes("\u001b"), false);
  const exact = formatConfigMenuContextOccupancySuffix(computeContextOccupancyFacts(800_000, 1_000_000));
  assert.equal(exact, "[80% context]");
  assert.equal(exact.includes("\u001b"), false);
  const roundedDown = formatConfigMenuContextOccupancySuffix(computeContextOccupancyFacts(800_400, 1_000_000));
  assert.equal(roundedDown, "[80% context]");
  assert.equal(roundedDown.includes("\u001b"), false);
});

/**
 * @brief Verifies the shared menu suffix helper wraps the unchanged suffix in intense-red above the threshold.
 * @details Asserts displayed percentages above 80 return the exact intense-red-wrapped suffix for the known basis, the fallback starred basis, and a fractional label rounded above the threshold, pinning the byte-level alert styling contract. Runtime is O(1). No external state is mutated.
 * @return {void} Promise-less assertions executed synchronously.
 * @throws {AssertionError} Throws when an above-threshold suffix stays unstyled, changes text, or uses different SGR parameters.
 * @satisfies TST-242, REQ-768, REQ-769
 */
test("menu suffix helper wraps the unchanged suffix in intense-red above 80 displayed percent", () => {
  const known = formatConfigMenuContextOccupancySuffix(computeContextOccupancyFacts(900_000, 1_000_000));
  assert.equal(known, `\u001b[${ANSI_INTENSE_RED}m[90% context]\u001b[0m`);
  const fallback = formatConfigMenuContextOccupancySuffix(computeContextOccupancyFacts(1_100_000, undefined));
  assert.equal(fallback, `\u001b[${ANSI_INTENSE_RED}m[110%/1.0M* context]\u001b[0m`);
  const fractional = formatConfigMenuContextOccupancySuffix(computeContextOccupancyFacts(800_600, 1_000_000));
  assert.equal(fractional, `\u001b[${ANSI_INTENSE_RED}m[80.1% context]\u001b[0m`);
});

/**
 * @brief Verifies decoupled reusable LLM prompt context, SHA-256 same-byte-length drift detection, write doc exclusion, and 550k single-copy context budget.
 * @satisfies REQ-329, REQ-408, REQ-409, REQ-649, REQ-652
 */
test("reusable prompt context decouples from native done, detects same-length doc edits, excludes write docs, and fits 550k once", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-uc4-ctx-"));
  try {
    const docsDir = path.join(dir, "usereq", "docs");
    fs.mkdirSync(docsDir, { recursive: true });
    fs.writeFileSync(path.join(docsDir, "REQUIREMENTS.md"), "- **REQ-001**: MUST do AAAA.\n", "utf8");
    fs.writeFileSync(path.join(docsDir, "WORKFLOW.md"), "# Workflow\n", "utf8");
    fs.writeFileSync(path.join(docsDir, "REFERENCES.md"), "# References\n", "utf8");
    const config = getDefaultConfig(dir);

    // 1. After native command (`done`) with NO reusable LLM prompt context -> first prompt command runs as `new` with all docs!
    const afterNativeDone = resolvePromptContextFlowDecision({
      workflowState: "done",
      promptName: "analyze",
      projectBase: dir,
      config,
      sessionId: "sess-1",
      compactionCount: 0,
      reusableContext: undefined,
    });
    assert.equal(afterNativeDone.flowKind, "new");
    assert.deepEqual(afterNativeDone.injectDocFileNames, ["REQUIREMENTS.md", "REFERENCES.md", "WORKFLOW.md"]);

    // 2. Same-byte-length edit to REQUIREMENTS.md triggers re-injection on `continue` via SHA-256 fingerprint
    const savedContext = {
      hasReusablePromptContext: true,
      projectPath: dir,
      sessionId: "sess-1",
      profile: "analyze",
      docsConfigKey: computeContextDocsConfigKey(config),
      docsFingerprint: computeContextDocsFingerprint(dir, config, "analyze"),
      compactionCount: 0,
    };
    const unchangedContinue = resolvePromptContextFlowDecision({
      workflowState: "done",
      promptName: "change",
      projectBase: dir,
      config,
      sessionId: "sess-1",
      compactionCount: 0,
      reusableContext: savedContext,
    });
    assert.equal(unchangedContinue.flowKind, "continue");
    assert.deepEqual(unchangedContinue.injectDocFileNames, []);

    fs.writeFileSync(path.join(docsDir, "REQUIREMENTS.md"), "- **REQ-001**: MUST do BBBB.\n", "utf8");
    const mutatedContinue = resolvePromptContextFlowDecision({
      workflowState: "done",
      promptName: "change",
      projectBase: dir,
      config,
      sessionId: "sess-1",
      compactionCount: 0,
      reusableContext: savedContext,
    });
    assert.equal(mutatedContinue.flowKind, "continue");
    assert.deepEqual(mutatedContinue.injectDocFileNames, ["REQUIREMENTS.md"]);

    // 3. `write` ALWAYS excludes REFERENCES.md and WORKFLOW.md
    const writeDecision = resolvePromptContextFlowDecision({
      workflowState: "idle",
      promptName: "write",
      projectBase: dir,
      config,
      sessionId: "sess-1",
      compactionCount: 0,
      reusableContext: undefined,
    });
    assert.deepEqual(writeDecision.injectDocFileNames, ["REQUIREMENTS.md"]);

    // 4. 550k-token single-copy user request fits inside 1M context window (whereas 2x 550k = 1.1M fails)
    const sizes = {
      "REQUIREMENTS.md": { exists: true, chars: 1000, tokens: 20_000 },
      "REFERENCES.md": { exists: true, chars: 1000, tokens: 20_000 },
      "WORKFLOW.md": { exists: true, chars: 1000, tokens: 10_000 },
    };
    assert.doesNotThrow(() => enforceContextOccupancyLimit(config, sizes, 1_000_000, 550_000 + 50_000));
    assert.throws(() => enforceContextOccupancyLimit(config, sizes, 1_000_000, 1_100_000), /Context occupancy early check failed/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
