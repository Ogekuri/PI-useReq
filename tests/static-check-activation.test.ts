/**
 * @file
 * @brief Verifies complete external-command activation coverage of project and explicit-file static-check across every supported language.
 * @details HDT Generator-mode suite. UUT list: `executeReqAuditCommand` (Level 0 installed-audit probe over explicit-path executable resolution), `checkDefaultCheckersAvailability` (Level 1, composed over `resolveCheckerExecutable`), `runProjectStaticCheck` (Level 1, composed over git collection, fixture filtering, and the four dispatch modes), and `runFilesStaticCheck` (Level 1, composed over extension resolution and per-file dispatch). Call graph: `runProjectStaticCheck` -> `collectSourceFiles` -> `getActiveStaticCheckEntries` -> {`dispatchStaticCheckForFile`, `dispatchStaticCheckForDirectories`, `dispatchStaticCheckForCrate`, `dispatchStaticCheckForConfig`}; `runFilesStaticCheck` -> `dispatchStaticCheckForFile`; `executeReqAuditCommand` -> `resolveCheckerExecutable` -> `findExecutable` -> `isExecutableFile`. External dependencies are isolated through one temporary git repository per scenario and command-logging fake checker scripts addressed by explicit absolute path whose script basenames (`ruff`, `cargo`, `tsc`) drive the scan-mode capability classification; no real checker, network, or clock dependence. Runtime is dominated by git subprocesses plus one fake-checker spawn per expected invocation (62 project, 42 explicit-file). Side effects are limited to temporary files, one temporary git repository per scenario, and fake-checker child processes. Error and block-shape contracts remain owned by `tests/static-check-output.test.ts` and `tests/static-check-config-scan.test.ts`; this suite owns cross-language activation coverage only.
 * @satisfies TST-297, TST-298, TST-299, TST-300
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  createStaticCheckLanguageConfig,
  type StaticCheckEntry,
  type StaticCheckLanguageConfig,
  type UseReqConfig,
} from "../src/core/config.js";
import { checkDefaultCheckersAvailability } from "../src/core/static-check.js";
import { executeReqAuditCommand } from "../src/core/req-audit-command.js";
import { runFilesStaticCheck, runProjectStaticCheck } from "../src/core/tool-runner.js";
import { initFixtureRepo, writeExecutableScript } from "./helpers.js";

/**
 * @brief Lists every canonical static-check language with its activation fixture extension.
 * @details Covers all twenty-two canonical static-check languages so every language row of the fixture triggers configured checker activation; the extension set matches `STATIC_CHECK_EXT_TO_LANG` one-to-one. Access complexity is O(1).
 * @satisfies TST-297
 */
const ACTIVATION_LANGUAGES: ReadonlyArray<{ language: string; extension: string }> = [
  { language: "Python", extension: "py" },
  { language: "C", extension: "c" },
  { language: "C++", extension: "cpp" },
  { language: "C#", extension: "cs" },
  { language: "Rust", extension: "rs" },
  { language: "JavaScript", extension: "js" },
  { language: "TypeScript", extension: "ts" },
  { language: "Java", extension: "java" },
  { language: "Go", extension: "go" },
  { language: "Ruby", extension: "rb" },
  { language: "PHP", extension: "php" },
  { language: "Swift", extension: "swift" },
  { language: "Kotlin", extension: "kt" },
  { language: "Scala", extension: "scala" },
  { language: "Lua", extension: "lua" },
  { language: "Shell", extension: "sh" },
  { language: "Perl", extension: "pl" },
  { language: "Haskell", extension: "hs" },
  { language: "Zig", extension: "zig" },
  { language: "Elixir", extension: "ex" },
  { language: "Verilog", extension: "v" },
  { language: "SystemVerilog", extension: "sv" },
  { language: "VHDL", extension: "vhd" },
];

/** @brief Total configured checker entries: two per language plus the Rust crate-scan and TypeScript config-scan entries. */
const EXPECTED_CONFIGURED_CHECKERS = 48;

/** @brief Total executed external commands in the project scenario: 46 per-file, 23 scan-by-dir, 1 scan-by-crate, 1 scan-by-config. */
const EXPECTED_PROJECT_INVOCATIONS = 71;

/** @brief Total executed external commands in the explicit-file scenario: one invocation per configured entry per targeted file language. */
const EXPECTED_FILES_INVOCATIONS = 48;

/** @brief Invocation-record label of the Rust crate-scan checker. */
const CRATE_LABEL = "Rust/cargo";

/** @brief Invocation-record label of the TypeScript config-scan checker. */
const CONFIG_LABEL = "TypeScript/tsc";

/**
 * @brief Describes the shared all-language activation fixture consumed by every scenario.
 * @details Carries the temporary project base, the effective multi-language configuration, the shared invocation log, and per-language path accessors. The interface is compile-time only and introduces no runtime cost.
 */
interface ActivationFixture {
  /** Absolute temporary project root hosting `src`, `tests`, and `bin` checker scripts. */
  projectBase: string;
  /** Effective configuration enabling every configured checker entry of every language. */
  config: UseReqConfig;
  /** Absolute shared log file receiving one `checker|<label>|<args>` record per fake-checker invocation. */
  logPath: string;
  /** Returns the absolute `src` fixture file path of one canonical language. */
  srcFile(language: string): string;
  /** Returns the absolute `tests` fixture file path of one canonical language. */
  testsFile(language: string): string;
  /** Returns the absolute per-file-mode checker script path of one canonical language. */
  perFileScript(language: string): string;
  /** Returns the absolute scan-by-dir-mode checker script path of one canonical language. */
  dirScanScript(language: string): string;
  /** Absolute crate-scan checker script path (Rust only). */
  crateScript: string;
  /** Absolute config-scan checker script path (TypeScript only). */
  configScript: string;
}

/**
 * @brief Describes one parsed fake-checker invocation record.
 * @details Pairs the deterministic checker label with the exact forwarded argument string captured from the shared invocation log. The interface is compile-time only and introduces no runtime cost.
 */
interface CheckerInvocationRecord {
  /** Deterministic label identifying the invoked fake checker script. */
  label: string;
  /** Exact argument string forwarded to the fake checker executable. */
  args: string;
}

/**
 * @brief Resolves the fixture extension of one canonical activation language.
 * @details Looks the canonical language name up in `ACTIVATION_LANGUAGES` and fails the current test deterministically for unknown names so path construction never silently produces `undefined` segments. Runtime is O(n) in language count. No side effects occur.
 * @param[in] language {string} Canonical static-check language name.
 * @return {string} Fixture file extension without the leading dot.
 */
function extensionFor(language: string): string {
  const entry = ACTIVATION_LANGUAGES.find((candidate) => candidate.language === language);
  assert.ok(entry, `unknown activation language: ${language}`);
  return entry.extension;
}

/**
 * @brief Returns the deterministic invocation-record label of one per-file checker.
 * @details Composes `<language>/perfile` so shared-log records and stdout evidence lines identify the owning language and dispatch mode without path-derived ambiguity. Runtime is O(1). No side effects occur.
 * @param[in] language {string} Canonical static-check language name.
 * @return {string} Per-file checker label.
 */
function perFileLabel(language: string): string {
  return `${language}/perfile`;
}

/**
 * @brief Returns the deterministic invocation-record label of one scan-by-dir checker.
 * @details Composes `<language>/ruff` so the `ruff` script basename keeps the directory-scan capability classification while the label retains the owning language. Runtime is O(1). No side effects occur.
 * @param[in] language {string} Canonical static-check language name.
 * @return {string} Scan-by-dir checker label.
 */
function dirScanLabel(language: string): string {
  return `${language}/ruff`;
}

/**
 * @brief Creates one command-logging fake checker script inside one activation fixture project.
 * @details Writes an owner-executable POSIX `/bin/sh` script — never `bash`, whose non-interactive startup can source the user `~/.bashrc` and pollute captured stderr — that appends one `checker|<label>|<args>` record per invocation into the shared log, prints one `evidence:<label>` line on stdout, and exits zero so each scenario counts every external-command execution deterministically while the script basename drives the scan-mode capability classification. Runtime is O(1). Side effects include file writes and permission changes.
 * @param[in] scriptPath {string} Absolute destination path; the basename selects the dispatch-mode capability.
 * @param[in] logPath {string} Absolute shared invocation-log destination.
 * @param[in] label {string} Deterministic label embedded in log records and stdout evidence lines.
 * @return {string} Absolute fake checker script path.
 */
function createLoggingChecker(scriptPath: string, logPath: string, label: string): string {
  const escapedLogPath = logPath.replace(/'/g, "'\\''");
  return writeExecutableScript(
    scriptPath,
    [
      "#!/bin/sh",
      "set -u",
      `printf '%s\\n' "checker|${label}|$*" >> '${escapedLogPath}'`,
      `printf '%s\\n' 'evidence:${label}'`,
      "exit 0",
      "",
    ].join("\n"),
  );
}

/**
 * @brief Initializes the all-language activation fixture with directory and per-file targets plus the complete checker configuration.
 * @details Creates one temporary git repository, seeds one `src` and one `tests` source file for every canonical language, installs the per-file and scan-by-dir fake checker per language plus the Rust crate-scan and TypeScript config-scan checkers with the project-managed `tsconfig.json`, and enables every configured entry so activation coverage spans per-file, scan-by-dir, scan-by-crate, and scan-by-config dispatch modes. Registers scenario-scoped cleanup removing the repository. Runtime is O(l) in language count plus the fixture-repository git cost. Side effects include temporary files, one temporary git repository, and registered cleanup.
 * @param[in] t {import("node:test").TestContext} Test context owning the cleanup callback.
 * @return {ActivationFixture} Fixture facts shared by the pre-flight and dispatch scenarios.
 * @satisfies TST-297
 */
function initActivationFixture(t: import("node:test").TestContext): ActivationFixture {
  const repo = initFixtureRepo({ fixtures: [] });
  t.after(() => fs.rmSync(repo.projectBase, { recursive: true, force: true }));
  const logPath = path.join(repo.projectBase, "activation-checkers.log");
  const crateScript = createLoggingChecker(
    path.join(repo.projectBase, "bin", "Rust", "cargo"),
    logPath,
    CRATE_LABEL,
  );
  const configScript = createLoggingChecker(
    path.join(repo.projectBase, "bin", "TypeScript", "tsc"),
    logPath,
    CONFIG_LABEL,
  );
  fs.writeFileSync(path.join(repo.projectBase, "tsconfig.json"), "{}\n", "utf8");
  const perFileScriptByLanguage = new Map<string, string>();
  const dirScanScriptByLanguage = new Map<string, string>();
  const staticCheckConfig: Record<string, StaticCheckLanguageConfig> = {};
  for (const { language, extension } of ACTIVATION_LANGUAGES) {
    fs.writeFileSync(path.join(repo.projectBase, "src", `sample.${extension}`), `sample ${language} source\n`, "utf8");
    fs.writeFileSync(path.join(repo.projectBase, "tests", `sample.${extension}`), `sample ${language} test source\n`, "utf8");
    const perFileCmd = createLoggingChecker(
      path.join(repo.projectBase, "bin", language, "perfile"),
      logPath,
      perFileLabel(language),
    );
    const dirScanCmd = createLoggingChecker(
      path.join(repo.projectBase, "bin", language, "ruff"),
      logPath,
      dirScanLabel(language),
    );
    perFileScriptByLanguage.set(language, perFileCmd);
    dirScanScriptByLanguage.set(language, dirScanCmd);
    const entries: StaticCheckEntry[] = [
      { module: "Command", cmd: perFileCmd, params: ["--perfile"] },
      { module: "Command", cmd: dirScanCmd, params: ["check"], "scan-by-dir": true },
    ];
    if (language === "Rust") {
      entries.push({
        module: "Command",
        cmd: crateScript,
        params: ["clippy", "--", "-D", "warnings"],
        "scan-by-crate": true,
      });
    }
    if (language === "TypeScript") {
      entries.push({
        module: "Command",
        cmd: configScript,
        params: ["--noEmit"],
        "scan-by-config": true,
      });
    }
    staticCheckConfig[language] = createStaticCheckLanguageConfig(entries, "enable");
  }
  const config: UseReqConfig = {
    ...repo.config,
    "static-check": staticCheckConfig,
  };
  return {
    projectBase: repo.projectBase,
    config,
    logPath,
    srcFile: (language) => path.join(repo.projectBase, "src", `sample.${extensionFor(language)}`),
    testsFile: (language) => path.join(repo.projectBase, "tests", `sample.${extensionFor(language)}`),
    perFileScript: (language) => perFileScriptByLanguage.get(language)!,
    dirScanScript: (language) => dirScanScriptByLanguage.get(language)!,
    crateScript,
    configScript,
  };
}

/**
 * @brief Reads every fake-checker invocation record from the shared invocation log.
 * @details Splits the log into lines, keeps the `checker|` records, and decomposes each record into the deterministic label plus the exact forwarded argument string so scenarios assert per-checker execution counts and argument vectors. Runtime is O(n) in log size. Side effects are limited to filesystem reads.
 * @param[in] logPath {string} Absolute shared invocation-log path.
 * @return {CheckerInvocationRecord[]} Parsed invocation records in execution order.
 */
function readInvocationRecords(logPath: string): CheckerInvocationRecord[] {
  return fs
    .readFileSync(logPath, "utf8")
    .split("\n")
    .filter((line) => line.startsWith("checker|"))
    .map((line) => {
      const segments = line.split("|");
      return { label: segments[1] ?? "", args: segments.slice(2).join("|") };
    });
}

/**
 * @brief Collects the forwarded argument strings of one labeled checker.
 * @details Filters the parsed invocation records by label and projects the argument strings so scenarios compare per-checker execution vectors without ordering noise from unrelated checkers. Runtime is O(n) in record count. No side effects occur.
 * @param[in] records {CheckerInvocationRecord[]} Parsed invocation records in execution order.
 * @param[in] label {string} Deterministic checker label to project.
 * @return {string[]} Forwarded argument strings of the labeled checker in execution order.
 */
function invocationArgs(records: CheckerInvocationRecord[], label: string): string[] {
  return records.filter((record) => record.label === label).map((record) => record.args);
}

/**
 * @brief Counts non-overlapping occurrences of one substring.
 * @details Splits the text on the needle and returns the segment-count delta so scenarios assert per-checker stdout evidence coverage without regular-expression escaping. Runtime is O(n) in text length. No side effects occur.
 * @param[in] text {string} Captured static-check stdout text.
 * @param[in] needle {string} Literal substring to count.
 * @return {number} Non-overlapping occurrence count.
 */
function countOccurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

test("pre-flight audit reports every configured multi-language checker as installed", (t) => {
  // Arrange: the all-language fixture with every configured checker entry enabled.
  const fixture = initActivationFixture(t);

  // Act: run the req-audit verification over the fixture configuration before any dispatch scenario.
  const audit = executeReqAuditCommand(fixture.projectBase, fixture.config, { terminalColumns: 400 });

  // Assert: every configured checker resolves as installed, all twenty languages are covered, and the
  // availability probe used at dispatch time reports no missing command.
  assert.equal(audit.missingCount, 0);
  assert.equal(audit.configuredCount, EXPECTED_CONFIGURED_CHECKERS);
  assert.equal(audit.rows.length, EXPECTED_CONFIGURED_CHECKERS);
  assert.deepEqual(
    [...new Set(audit.rows.map((row) => row.language))].sort(),
    ACTIVATION_LANGUAGES.map(({ language }) => language).sort(),
  );
  for (const row of audit.rows) {
    assert.equal(row.installed, "yes");
  }
  assert.deepEqual(checkDefaultCheckersAvailability(fixture.config), []);
});

test("project static-check activates every configured checker across the src and tests directories", (t) => {
  // Arrange: the all-language fixture covering per-file, scan-by-dir, scan-by-crate, and scan-by-config modes.
  const fixture = initActivationFixture(t);

  // Act: run the project static-check over the configured src and tests selection directories.
  const result = runProjectStaticCheck(fixture.projectBase, fixture.config);

  // Assert: every configured checker executed with the expected argument vectors and block coverage.
  assert.equal(result.code, 0);
  assert.equal(result.stderr, "");
  const records = readInvocationRecords(fixture.logPath);
  assert.equal(records.length, EXPECTED_PROJECT_INVOCATIONS);
  const srcDir = path.join(fixture.projectBase, "src");
  const testsDir = path.join(fixture.projectBase, "tests");
  for (const { language } of ACTIVATION_LANGUAGES) {
    const perFileTargets = [fixture.srcFile(language), fixture.testsFile(language)]
      .map((filePath) => `--perfile ${filePath}`)
      .sort();
    assert.deepEqual(
      invocationArgs(records, perFileLabel(language)).sort(),
      perFileTargets,
      `per-file checker activation for ${language}`,
    );
    assert.deepEqual(
      invocationArgs(records, dirScanLabel(language)),
      [`check ${srcDir} ${testsDir}`],
      `scan-by-dir checker activation for ${language}`,
    );
    assert.equal(
      countOccurrences(result.stdout, `evidence:${perFileLabel(language)}`),
      2,
      `per-file stdout evidence for ${language}`,
    );
    assert.equal(
      countOccurrences(result.stdout, `evidence:${dirScanLabel(language)}`),
      1,
      `scan-by-dir stdout evidence for ${language}`,
    );
  }
  assert.deepEqual(invocationArgs(records, CRATE_LABEL), ["clippy -- -D warnings"]);
  assert.deepEqual(invocationArgs(records, CONFIG_LABEL), ["--noEmit -p tsconfig.json"]);
  assert.equal(countOccurrences(result.stdout, `evidence:${CRATE_LABEL}`), 1);
  assert.equal(countOccurrences(result.stdout, `evidence:${CONFIG_LABEL}`), 1);
  const crateIndex = records.findIndex((record) => record.label === CRATE_LABEL);
  const configIndex = records.findIndex((record) => record.label === CONFIG_LABEL);
  const dirScanIndexes = records
    .map((record, index) => (record.label.endsWith("/ruff") ? index : -1))
    .filter((index) => index >= 0);
  assert.ok(Math.max(...dirScanIndexes) < crateIndex, "crate-scan executes after every scan-by-dir invocation");
  assert.ok(crateIndex < configIndex, "config-scan executes after the crate-scan invocation");
  assert.equal(configIndex, records.length - 1, "config-scan is the final executed invocation");
  const headers = result.stdout.split("\n").filter((line) => line.startsWith("# Static-Check(Command["));
  assert.equal(headers.length, EXPECTED_PROJECT_INVOCATIONS);
  assert.equal(countOccurrences(result.stdout, "Result: OK"), EXPECTED_PROJECT_INVOCATIONS);
  assert.equal(result.stdout.includes("Result: ERROR"), false);
});

test("explicit-file static-check activates every configured checker of each targeted file language", (t) => {
  // Arrange: the all-language fixture with one explicit src target per language.
  const fixture = initActivationFixture(t);
  const targets = ACTIVATION_LANGUAGES.map(({ language }) => fixture.srcFile(language));

  // Act: run the explicit-file static-check over the twenty per-language targets.
  const result = runFilesStaticCheck(targets, fixture.projectBase, fixture.config);

  // Assert: every configured checker entry of each targeted language executed exactly once for its file,
  // with scan-by-dir and scan-by-config staying per-file per REQ-700 and REQ-876.
  assert.equal(result.code, 0);
  assert.equal(result.stderr, "");
  const records = readInvocationRecords(fixture.logPath);
  assert.equal(records.length, EXPECTED_FILES_INVOCATIONS);
  for (const { language } of ACTIVATION_LANGUAGES) {
    const target = fixture.srcFile(language);
    assert.deepEqual(
      invocationArgs(records, perFileLabel(language)),
      [`--perfile ${target}`],
      `per-file checker activation for ${language}`,
    );
    assert.deepEqual(
      invocationArgs(records, dirScanLabel(language)),
      [`check ${target}`],
      `scan-by-dir checker per-file activation for ${language}`,
    );
    assert.equal(
      countOccurrences(result.stdout, `evidence:${perFileLabel(language)}`),
      1,
      `per-file stdout evidence for ${language}`,
    );
    assert.equal(
      countOccurrences(result.stdout, `evidence:${dirScanLabel(language)}`),
      1,
      `scan-by-dir stdout evidence for ${language}`,
    );
  }
  assert.deepEqual(invocationArgs(records, CRATE_LABEL), ["clippy -- -D warnings"]);
  assert.deepEqual(invocationArgs(records, CONFIG_LABEL), [`--noEmit ${fixture.srcFile("TypeScript")}`]);
  const headers = result.stdout.split("\n").filter((line) => line.startsWith("# Static-Check(Command["));
  assert.equal(headers.length, EXPECTED_FILES_INVOCATIONS);
  assert.equal(countOccurrences(result.stdout, "Result: OK"), EXPECTED_FILES_INVOCATIONS);
  assert.equal(result.stdout.includes("Result: ERROR"), false);
});
