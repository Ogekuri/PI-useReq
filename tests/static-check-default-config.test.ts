/**
 * @file
 * @brief Verifies the bundled external static-check default configuration bootstrap contract.
 * @details HDT Generator-mode suite. UUT list: `parseStaticCheckDefaultConfigPayload` (Level 0, pure parser composed over the internal entry validator), `loadStaticCheckDefaultConfig` (Level 1, composed over `resolveStaticCheckDefaultConfigPath`, filesystem read, JSON parse, and the Level 0 parser), `getStaticCheckDefaultConfig` (Level 1, read-only accessor over the module-bootstrap payload), and `DEFAULT_STATIC_CHECK_LANGUAGES` plus `getDefaultStaticCheckConfig` (Level 2, config-derivation consumers). Call graph: `loadStaticCheckDefaultConfig` -> `resolveStaticCheckDefaultConfigPath` -> `getInstallationPath` (external `import.meta.url` boundary) -> `readStaticCheckDefaultConfigPayload` (external `fs`/`JSON` boundaries) -> `parseStaticCheckDefaultConfigPayload` -> internal entry validator; `getDefaultStaticCheckConfig` -> `createStaticCheckLanguageConfig` -> `cloneStaticCheckEntry`. External dependencies are isolated through one deterministic temporary directory for missing-file and invalid-JSON scenarios; the bundled `static-check-default-config.json` resource is read as repo-owned deterministic fixture data for the bootstrap-derivation contract. No network, clock, or randomness dependence. Side effects are limited to one temporary directory per suite run.
 * @satisfies TST-306, TST-307
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DEFAULT_STATIC_CHECK_LANGUAGES,
  createStaticCheckLanguageConfig,
  getDefaultStaticCheckConfig,
  type StaticCheckEntry,
} from "../src/core/config.js";
import {
  getStaticCheckDefaultConfig,
  loadStaticCheckDefaultConfig,
  parseStaticCheckDefaultConfigPayload,
  resolveStaticCheckDefaultConfigPath,
} from "../src/core/static-check-default-config.js";
import { ReqError } from "../src/core/errors.js";

/**
 * @brief Lists the canonical supported static-check languages in documented default order.
 * @details Expected behavioral contract of the bundled `static-check-default-config.json` language inventory; drives the Level 2 ordering assertion. Access complexity is O(1).
 */
const CANONICAL_LANGUAGES: readonly string[] = [
  "C",
  "C#",
  "C++",
  "Elixir",
  "Go",
  "Haskell",
  "Java",
  "JavaScript",
  "Kotlin",
  "Lua",
  "Perl",
  "PHP",
  "Python",
  "Ruby",
  "Rust",
  "Scala",
  "Shell",
  "Swift",
  "SystemVerilog",
  "TypeScript",
  "Verilog",
  "VHDL",
  "Zig",
];

/**
 * @brief Builds one valid static-check entry with only the supplied known fields.
 * @details Test-data helper that keeps expected entry literals compact and key-order aligned with the persisted entry shape. Runtime is O(1). No external state is mutated.
 * @param[in] entry {StaticCheckEntry} Fully specified expected checker entry.
 * @return {StaticCheckEntry} The supplied entry unchanged.
 */
function entryOf(entry: StaticCheckEntry): StaticCheckEntry {
  return entry;
}

/**
 * @brief Asserts one action raises the canonical invalid-payload ReqError.
 * @details Expects exit code `11` and the exact `Error: invalid <filePath>` diagnostic naming the supplied file path. Runtime is O(1). No external state is mutated.
 * @param[in] action {() => unknown} Action expected to throw.
 * @param[in] filePath {string} Exact file path required inside the diagnostic message.
 * @return {void} No return value; throws an assertion failure on mismatch.
 */
function assertInvalidPayloadError(action: () => unknown, filePath: string): void {
  assert.throws(
    action,
    (error: unknown) =>
      error instanceof ReqError && error.code === 11 && error.message === `Error: invalid ${filePath}`,
  );
}

test("level 0 parser accepts a valid minimal default-config payload", () => {
  // Arrange
  const filePath = "/tmp/static-check-default-config.json";
  const payload = {
    languages: ["Go"],
    checkers: { Go: [entryOf({ module: "Command", cmd: "staticcheck", params: ["-f", "text"] })] },
  };

  // Act
  const parsed = parseStaticCheckDefaultConfigPayload(payload, filePath);

  // Assert
  assert.deepEqual(parsed, {
    languages: ["Go"],
    checkers: { Go: [entryOf({ module: "Command", cmd: "staticcheck", params: ["-f", "text"] })] },
  });
});

test("level 0 parser copies optional entry fields and ignores unknown keys", () => {
  // Arrange
  const filePath = "/tmp/static-check-default-config.json";
  const payload = {
    languages: ["Go", "Zig"],
    checkers: {
      Go: [{ module: "Command", cmd: "staticcheck", extra: "ignored" }],
      Zig: [{ module: "Command" }],
    },
  };

  // Act
  const parsed = parseStaticCheckDefaultConfigPayload(payload, filePath);

  // Assert
  assert.deepEqual(parsed.languages, ["Go", "Zig"]);
  assert.deepEqual(parsed.checkers.Go, [entryOf({ module: "Command", cmd: "staticcheck" })]);
  assert.deepEqual(parsed.checkers.Zig, [entryOf({ module: "Command" })]);
});

test("level 0 parser accepts empty params and explicit scan flags", () => {
  // Arrange
  const filePath = "/tmp/static-check-default-config.json";
  const payload = {
    languages: ["TypeScript"],
    checkers: {
      TypeScript: [
        entryOf({ module: "Command", cmd: "tsc", params: [], "scan-by-config": true }),
        entryOf({ module: "Command", cmd: "eslint", "scan-by-dir": true, "scan-by-crate": false }),
      ],
    },
  };

  // Act
  const parsed = parseStaticCheckDefaultConfigPayload(payload, filePath);

  // Assert
  assert.deepEqual(parsed.checkers.TypeScript, [
    entryOf({ module: "Command", cmd: "tsc", params: [], "scan-by-config": true }),
    entryOf({ module: "Command", cmd: "eslint", "scan-by-dir": true, "scan-by-crate": false }),
  ]);
});

test("level 0 parser rejects non-object payloads", () => {
  // Arrange
  const filePath = "/tmp/static-check-default-config.json";

  // Act + Assert
  for (const payload of [undefined, null, 42, "payload", [], true]) {
    assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(payload, filePath), filePath);
  }
});

test("level 0 parser rejects invalid or duplicate language inventories", () => {
  // Arrange
  const filePath = "/tmp/static-check-default-config.json";

  // Act + Assert
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ checkers: {} }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ languages: [], checkers: {} }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ languages: "Go", checkers: {} }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ languages: ["Go", 7], checkers: {} }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ languages: ["  "], checkers: {} }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ languages: ["Go", "Go"], checkers: {} }, filePath), filePath);
});

test("level 0 parser rejects invalid checker maps and unknown languages", () => {
  // Arrange
  const filePath = "/tmp/static-check-default-config.json";
  const base = { languages: ["Go"] };

  // Act + Assert
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ languages: ["Go"] }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ ...base, checkers: [] }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ ...base, checkers: null }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ ...base, checkers: "checkers" }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ ...base, checkers: { Java: [] } }, filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload({ ...base, checkers: { Go: "staticcheck" } }, filePath), filePath);
});

test("level 0 parser rejects invalid checker entry records", () => {
  // Arrange
  const filePath = "/tmp/static-check-default-config.json";
  const build = (entries: unknown[]): unknown => ({ languages: ["Go"], checkers: { Go: entries } });

  // Act + Assert
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([null]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build(["staticcheck"]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([[]]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ cmd: "staticcheck" }]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ module: 7 }]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ module: "  " }]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ module: "Command", cmd: 7 }]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ module: "Command", cmd: "" }]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ module: "Command", params: "-f" }]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ module: "Command", params: ["-f", 1] }]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ module: "Command", "scan-by-dir": "yes" }]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ module: "Command", "scan-by-crate": 1 }]), filePath), filePath);
  assertInvalidPayloadError(() => parseStaticCheckDefaultConfigPayload(build([{ module: "Command", "scan-by-config": null }]), filePath), filePath);
});

test("level 1 loader reports a missing default-config file with the exact path", () => {
  // Arrange
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "static-check-default-config-missing-"));
  const filePath = path.join(directory, "static-check-default-config.json");

  // Act + Assert
  assert.throws(
    () => loadStaticCheckDefaultConfig(filePath),
    (error: unknown) =>
      error instanceof ReqError && error.code === 11 && error.message === `Error: missing ${filePath}`,
  );

  // Cleanup
  fs.rmSync(directory, { recursive: true, force: true });
});

test("level 1 loader reports invalid JSON with the exact path", () => {
  // Arrange
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "static-check-default-config-broken-"));
  const filePath = path.join(directory, "static-check-default-config.json");
  fs.writeFileSync(filePath, "{ languages: [", "utf8");

  // Act + Assert
  assertInvalidPayloadError(() => loadStaticCheckDefaultConfig(filePath), filePath);

  // Cleanup
  fs.rmSync(directory, { recursive: true, force: true });
});

test("level 1 loader reports a structurally invalid payload with the exact path", () => {
  // Arrange
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "static-check-default-config-invalid-"));
  const filePath = path.join(directory, "static-check-default-config.json");
  fs.writeFileSync(filePath, JSON.stringify({ languages: ["Go", "Go"], checkers: {} }), "utf8");

  // Act + Assert
  assertInvalidPayloadError(() => loadStaticCheckDefaultConfig(filePath), filePath);

  // Cleanup
  fs.rmSync(directory, { recursive: true, force: true });
});

test("level 1 bootstrap payload equals the re-parsed distributed resource file", () => {
  // Arrange
  const resourcePath = resolveStaticCheckDefaultConfigPath();
  const resourceParent = path.basename(path.dirname(resourcePath));
  const raw = JSON.parse(fs.readFileSync(resourcePath, "utf8"));

  // Act
  const reParsed = parseStaticCheckDefaultConfigPayload(raw, resourcePath);
  const bootstrapped = getStaticCheckDefaultConfig();

  // Assert
  assert.equal(resourceParent, "resources");
  assert.equal(path.basename(resourcePath), "static-check-default-config.json");
  assert.deepEqual(bootstrapped, reParsed);
});

test("level 2 default languages equal the twenty-three canonical languages from the bundled file", () => {
  // Arrange
  const expected = CANONICAL_LANGUAGES;

  // Act + Assert
  assert.deepEqual(DEFAULT_STATIC_CHECK_LANGUAGES, expected);
  assert.equal(DEFAULT_STATIC_CHECK_LANGUAGES.length, 23);
  assert.deepEqual(Object.keys(getStaticCheckDefaultConfig().checkers).sort(), [...expected].sort());
});

test("level 2 default config exposes documented C, C++, Python, and TypeScript checker entries", () => {
  // Arrange
  const defaults = getDefaultStaticCheckConfig();

  // Act + Assert
  assert.deepEqual(defaults.C?.checkers, [
    entryOf({
      module: "Command",
      cmd: "cppcheck",
      params: [
        "--error-exitcode=1",
        "--enable=warning,style,performance,portability",
        "--std=c11",
        "--quiet",
        "--template='{file}:{line}:{column}: {severity}: {message} [{id}]'",
        "--template-location='{file}:{line}:{column}: note: {info}'",
      ],
      "scan-by-dir": true,
    }),
    entryOf({
      module: "Command",
      cmd: "clang-format",
      params: ["--dry-run", "--Werror", "--fno-color-diagnostics", "--ferror-limit=0", "--fail-on-incomplete-format"],
    }),
    entryOf({
      module: "Command",
      cmd: "clang-tidy",
      params: ["--checks='-*,clang-analyzer-*,cert-*'", "--quiet", "--use-color=false"],
    }),
    entryOf({
      module: "Command",
      cmd: "flawfinder",
      params: ["--minlevel=3", "--error-level=3", "--singleline", "--columns", "--quiet", "--dataonly", "--omittime"],
    }),
  ]);
  assert.equal(defaults["C++"]?.checkers[0]?.params?.[2], "--std=c++20");
  assert.deepEqual(defaults.Python?.checkers, [
    entryOf({ module: "Command", cmd: "pyright", params: ["--outputjson"] }),
    entryOf({
      module: "Command",
      cmd: "ruff",
      params: ["check", "--output-format", "concise", "--no-fix"],
      "scan-by-dir": true,
    }),
    entryOf({
      module: "Command",
      cmd: "bandit",
      params: [
        "-q",
        "-r",
        "-f",
        "custom",
        "--msg-template",
        "'{abspath}:{line}:{col}: {severity} [{test_id}] (confidence={confidence}) {msg}'",
      ],
    }),
  ]);
  assert.deepEqual(defaults.JavaScript?.checkers, [
    entryOf({ module: "Command", cmd: "node", params: ["--check"] }),
    entryOf({ module: "Command", cmd: "eslint", params: ["--format", "stylish", "--no-color"], "scan-by-dir": true }),
  ]);
  assert.deepEqual(defaults.TypeScript?.checkers, [
    entryOf({ module: "Command", cmd: "eslint", params: ["--format", "stylish", "--no-color"], "scan-by-dir": true }),
    entryOf({
      module: "Command",
      cmd: "tsc",
      params: ["--noEmit", "--pretty", "false"],
      "config-scan-args": ["-p", "tsconfig.json"],
      "config-fallback-args": ["--ignoreConfig", "--types", "node", "--module", "nodenext", "--moduleResolution", "nodenext", "--target", "es2022", "--skipLibCheck"],
      "scan-by-config": true,
    }),
  ]);
});

test("level 2 default config exposes documented Rust and Perl checker entries", () => {
  // Arrange
  const defaults = getDefaultStaticCheckConfig();

  // Act + Assert
  assert.deepEqual(defaults.Rust?.checkers, [
    entryOf({
      module: "Command",
      cmd: "cargo",
      params: ["clippy", "--quiet", "--color", "never", "--message-format=short", "--", "-D", "warnings"],
      "scan-by-crate": true,
    }),
    entryOf({
      module: "Command",
      cmd: "cargo",
      params: ["geiger", "--locked", "--quiet", "--output-format", "GitHubMarkdown", "--color", "never", "2>&1", "|", "awk", "'1; tolower($0) ~ /error/ && tolower($0) !~ /^error: found [0-9]+ warnings?$/ {e=1} END {exit e}'"],
      "scan-by-crate": true,
    }),
  ]);
  assert.deepEqual(defaults.Perl?.checkers, [
    entryOf({ module: "Command", cmd: "perlcritic", params: ["--verbose", "'%f:%l:%c: severity=%s [%p] %m\\n'"] }),
  ]);
});

test("level 2 default config exposes per-file dispatched new-language checker entries", () => {
  // Arrange
  const defaults = getDefaultStaticCheckConfig();
  const expectedCommands: Readonly<Record<string, readonly (readonly [string, readonly string[]])[]>> = {
    "C#": [["dotnet", ["build", "--no-restore", "--nologo", "--verbosity", "quiet", "--tl:off", "-p:RunAnalyzers=true", "-p:GenerateFullPaths=true", "-clp:NoSummary"]]],
    Elixir: [["mix", ["credo", "suggest", "--strict", "--format", "flycheck"]]],
    Go: [["staticcheck", ["-f", "text"]]],
    Haskell: [["hlint", ["--no-summary"]]],
    Java: [["pmd", ["check", "--format", "text", "--no-progress", "--rulesets", "rulesets/java/quickstart.xml", "--dir"]]],
    Kotlin: [["detekt", ["--input"]]],
    Lua: [["luacheck", ["--formatter", "plain", "--no-color", "--codes", "--no-cache"]]],
    PHP: [["phpstan", ["analyse", "--level=5", "--error-format=raw", "--no-progress", "--no-ansi"]]],
    Ruby: [["rubocop", ["--format", "simple", "--no-color"]]],
    Scala: [["scala-cli", ["compile", "--server=false", "-O", "-deprecation", "-O", "-unchecked", "-O", "-color", "-O", "never"]]],
    Shell: [["shellcheck", ["--format=gcc", "--color=never"]]],
    Swift: [["swiftlint", ["lint", "--quiet", "--reporter", "xcode"]]],
    SystemVerilog: [
      ["verilator", ["--lint-only", "-Wall", "-sv", "--relative-includes"]],
      ["verible-verilog-lint", ["--rules_config_search"]],
    ],
    Verilog: [
      ["verilator", ["--lint-only", "-Wall", "--language", "1364-2005", "--relative-includes"]],
      ["verible-verilog-lint", ["--rules_config_search"]],
    ],
    VHDL: [
      ["ghdl", ["-s", "--std=08", "-Wall", "-Werror"]],
      ["vsg", ["-of", "syntastic", "-f"]],
    ],
    Zig: [["zig", ["ast-check"]]],
  };

  // Act + Assert
  for (const [language, expectedEntries] of Object.entries(expectedCommands)) {
    const entries = defaults[language]?.checkers ?? [];
    assert.equal(
      entries.length,
      expectedEntries.length,
      `language ${language} must expose ${expectedEntries.length} default entries`,
    );
    expectedEntries.forEach(([cmd, params], index) => {
      assert.equal(entries[index]?.cmd, cmd, `language ${language} entry ${index} must run ${cmd}`);
      assert.deepEqual(entries[index]?.params, params, `language ${language} entry ${index} params must match`);
      assert.equal(entries[index]?.["scan-by-dir"], undefined, `language ${language} entry ${index} must not scan directories`);
      assert.equal(entries[index]?.["scan-by-config"], undefined, `language ${language} entry ${index} must not scan config files`);
      if (language !== "C#") {
        assert.equal(entries[index]?.["scan-by-crate"], undefined, `language ${language} entry ${index} must stay per-file dispatched`);
      }
    });
  }
  assert.equal(defaults["C#"]?.checkers[0]?.["scan-by-crate"], true);
});

test("level 2 default config enables every language with a non-empty checker list", () => {
  // Arrange
  const defaults = getDefaultStaticCheckConfig();

  // Act
  const derived = Object.fromEntries(
    CANONICAL_LANGUAGES.map((language) => [
      language,
      createStaticCheckLanguageConfig(defaults[language]?.checkers ?? []).enabled,
    ]),
  );

  // Assert
  assert.deepEqual(
    derived,
    Object.fromEntries(CANONICAL_LANGUAGES.map((language) => [language, "enable"])),
  );
});
