/**
 * @file
 * @brief Verifies project static-check config-file scan execution, missing-config fallback, and dispatch-mode priority.
 * @details HDT Generator-mode suite over `runProjectStaticCheck` config-scan dispatch. UUT list: `supportsStaticCheckConfigScan` (Level 0), `getStaticCheckConfigScanFileName` (Level 0), `resolveStaticCheckConfigScanFile` (Level 0), `runProjectStaticCheck` (Level 1, composed over git collection, config loading, checker dispatch, and stdout capture). Every dispatch scenario asserts the exact printed command block — `# Static-Check(...)` header naming the executed command and its complete argument vector, the captured stdout plus stderr when non-empty fenced between three-backtick lines between the header and the `Result: OK` or `Result: ERROR` result line, and one trailing empty line. External dependencies isolated through temporary git repositories and a command-logging fake `tsc` executable; no real `tsc`, network, or clock dependence. Runtime is dominated by git subprocesses and one fake-checker spawn per scenario. Side effects are limited to temporary files, temporary git repositories, and child processes.
 * @satisfies REQ-886, REQ-891, REQ-893, TST-280, TST-281, TST-282, TST-291, TST-292
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createStaticCheckLanguageConfig, type UseReqConfig } from "../src/core/config.js";
import {
  getStaticCheckConfigScanFileName,
  resolveStaticCheckConfigScanFile,
  supportsStaticCheckConfigScan,
} from "../src/core/static-check.js";
import { runProjectStaticCheck } from "../src/core/tool-runner.js";
import { initFixtureRepo, saveFixtureConfigs, writeExecutableScript } from "./helpers.js";

/** @brief Common config-file scan fallback argument vector mandated for `tsc`. */
const TSC_FALLBACK_ARGS = [
  "--types",
  "node",
  "--module",
  "nodenext",
  "--moduleResolution",
  "nodenext",
  "--target",
  "es2022",
  "--skipLibCheck",
];

/**
 * @brief Creates a command-logging fake `tsc` executable inside one fixture project.
 * @details Writes an owner-executable `tsc` script that appends one `tsc-log|<args>` invocation record per run into the provided log file, optionally prints one evidence line, and exits with the requested status so the normalized command basename classifies as config-scan capable. Runtime is O(n) in script size. Side effects include file writes and permission changes.
 * @param[in] projectBase {string} Fixture project root receiving the `bin/tsc` script.
 * @param[in] logPath {string} Absolute log-file destination for invocation records.
 * @param[in] options {{ exitStatus?: number; evidence?: string }} Optional exit status and stdout evidence line.
 * @return {string} Absolute fake-checker script path usable as a static-check `cmd`.
 */
function createLoggingTscScript(
  projectBase: string,
  logPath: string,
  options: { exitStatus?: number; evidence?: string } = {},
): string {
  const escapedLogPath = logPath.replace(/'/g, "'\\''");
  const evidenceLine = options.evidence ? `printf '%s\\n' '${options.evidence}'\n` : "";
  return writeExecutableScript(
    path.join(projectBase, "bin", "tsc"),
    [
      "#!/bin/sh",
      "set -u",
      `printf '%s\\n' "tsc-log|$*" >> '${escapedLogPath}'`,
      evidenceLine,
      `exit ${options.exitStatus ?? 0}`,
      "",
    ].join("\n"),
  );
}

/**
 * @brief Creates one TypeScript fixture project with the supplied config-file presence and fake checker.
 * @details Initializes a temporary git repository, writes a command-logging fake `tsc`, two source `.ts` files, one excluded fixture `.ts` file, optionally the project-managed `tsconfig.json`, and persists the split local/global static-check configuration through `saveFixtureConfigs` so a real config load applies capability defaulting. Runtime is dominated by git initialization. Side effects include temporary repository creation, configuration writes, and git subprocess execution.
 * @param[in] options {{ withTsConfig: boolean; logPath: string; exitStatus?: number; evidence?: string }} Repository options where `withTsConfig` materializes the project-managed `tsconfig.json` and the remaining fields configure the fake checker.
 * @return {{ projectBase: string; cmd: string; sourceFiles: string[] }} Fixture project descriptor with the configured checker path and the sorted expected TypeScript file targets.
 */
function createTypeScriptFixtureProject(options: {
  withTsConfig: boolean;
  logPath: string;
  exitStatus?: number;
  evidence?: string;
}): { projectBase: string; cmd: string; sourceFiles: string[] } {
  const repo = initFixtureRepo({ fixtures: [] });
  const cmd = createLoggingTscScript(repo.projectBase, options.logPath, {
    exitStatus: options.exitStatus,
    evidence: options.evidence,
  });
  const sourceFiles = [
    path.join(repo.projectBase, "src", "a.ts"),
    path.join(repo.projectBase, "src", "b.ts"),
  ].sort();
  for (const filePath of sourceFiles) {
    fs.writeFileSync(filePath, "export const value: number = 1;\n", "utf8");
  }
  fs.mkdirSync(path.join(repo.projectBase, "tests", "fixtures"), { recursive: true });
  fs.writeFileSync(
    path.join(repo.projectBase, "tests", "fixtures", "broken.ts"),
    "export const broken: number = 2;\n",
    "utf8",
  );
  if (options.withTsConfig) {
    fs.writeFileSync(
      path.join(repo.projectBase, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { strict: true, noEmit: true }, include: ["src/**/*.ts"] }, null, 2),
      "utf8",
    );
  }
  saveFixtureConfigs(repo.projectBase, {
    ...repo.config,
    "static-check": {
      TypeScript: createStaticCheckLanguageConfig([
        { module: "Command", cmd, params: ["--noEmit"] },
      ], "enable"),
    },
  });
  return { projectBase: repo.projectBase, cmd, sourceFiles };
}

test("config-scan capability resolves only tsc commands and their project config file", () => {
  assert.equal(supportsStaticCheckConfigScan("tsc"), true);
  assert.equal(supportsStaticCheckConfigScan("/opt/tools/tsc"), true);
  assert.equal(supportsStaticCheckConfigScan("cppcheck"), false);
  assert.equal(supportsStaticCheckConfigScan("eslint"), false);
  assert.equal(supportsStaticCheckConfigScan(undefined), false);
  assert.equal(supportsStaticCheckConfigScan(""), false);
  assert.equal(getStaticCheckConfigScanFileName("tsc"), "tsconfig.json");
  assert.equal(getStaticCheckConfigScanFileName("eslint"), undefined);
});

test("config-scan config file resolution reports existing and missing project configuration", () => {
  const projectBase = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-config-scan-probe-"));
  try {
    assert.equal(resolveStaticCheckConfigScanFile("tsc", projectBase), undefined);
    const configFilePath = path.join(projectBase, "tsconfig.json");
    fs.writeFileSync(configFilePath, "{}\n", "utf8");
    assert.equal(resolveStaticCheckConfigScanFile("tsc", projectBase), configFilePath);
    assert.equal(resolveStaticCheckConfigScanFile("eslint", projectBase), undefined);
  } finally {
    fs.rmSync(projectBase, { recursive: true, force: true });
  }
});

test("project static-check executes a config-scan entry exactly once through the project tsconfig.json", () => {
  const logPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-config-scan-log-")), "invocations.log");
  try {
    const repo = createTypeScriptFixtureProject({ withTsConfig: true, logPath });
    const result = runProjectStaticCheck(repo.projectBase);
    const logContent = fs.readFileSync(logPath, "utf8");
    assert.deepEqual(logContent.trim().split(/\r?\n/), ["tsc-log|--noEmit -p tsconfig.json"]);
    assert.equal(result.code, 0);
    assert.equal(result.stderr, "");
    assert.equal(
      result.stdout,
      `# Static-Check(Command[${repo.cmd}] (scan-by-config)): ${repo.cmd} --noEmit -p tsconfig.json\nResult: OK\n\n`,
    );
    assert.ok(!logContent.includes("broken.ts"));
  } finally {
    fs.rmSync(path.dirname(logPath), { recursive: true, force: true });
  }
});

test("a missing config file emits one deterministic warning and one batched fallback invocation", () => {
  const logPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-config-scan-fallback-")), "invocations.log");
  try {
    const repo = createTypeScriptFixtureProject({ withTsConfig: false, logPath });
    const result = runProjectStaticCheck(repo.projectBase);
    const [firstSource, secondSource] = repo.sourceFiles;
    const logContent = fs.readFileSync(logPath, "utf8");
    assert.deepEqual(logContent.trim().split(/\r?\n/), [
      `tsc-log|--noEmit ${TSC_FALLBACK_ARGS.join(" ")} ${firstSource} ${secondSource}`,
    ]);
    assert.equal(result.code, 0);
    assert.equal(
      result.stderr,
      `  Warning: static-check config file 'tsconfig.json' not found for checker '${repo.cmd}' in language 'TypeScript'; falling back to per-file scan.`,
    );
    assert.equal(
      result.stdout,
      `# Static-Check(Command[${repo.cmd}] (scan-by-file)): ${repo.cmd} --noEmit ${TSC_FALLBACK_ARGS.join(" ")} ${firstSource} ${secondSource}\nResult: OK\n\n`,
    );
    assert.ok(!logContent.includes("broken.ts"));
  } finally {
    fs.rmSync(path.dirname(logPath), { recursive: true, force: true });
  }
});

test("a failing batched fallback invocation propagates exit status and evidence", () => {
  const logPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-config-scan-fail-")), "invocations.log");
  try {
    const repo = createTypeScriptFixtureProject({
      withTsConfig: false,
      logPath,
      exitStatus: 1,
      evidence: "synthetic tsc failure",
    });
    const result = runProjectStaticCheck(repo.projectBase);
    const [firstSource, secondSource] = repo.sourceFiles;
    assert.equal(result.code, 1);
    assert.equal(
      result.stdout,
      `# Static-Check(Command[${repo.cmd}] (scan-by-file)): ${repo.cmd} --noEmit ${TSC_FALLBACK_ARGS.join(" ")} ${firstSource} ${secondSource}\n\`\`\`\nsynthetic tsc failure\n\`\`\`\nResult: ERROR\n\n`,
    );
    assert.equal(
      result.stderr,
      `  Warning: static-check config file 'tsconfig.json' not found for checker '${repo.cmd}' in language 'TypeScript'; falling back to per-file scan.`,
    );
  } finally {
    fs.rmSync(path.dirname(logPath), { recursive: true, force: true });
  }
});

test("a persisted scan-by-config FALSE override keeps per-file dispatch without config-file execution", () => {
  const logPath = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-config-scan-override-")), "invocations.log");
  try {
    const repo = initFixtureRepo({ fixtures: [] });
    const cmd = createLoggingTscScript(repo.projectBase, logPath);
    const sourceFiles = [
      path.join(repo.projectBase, "src", "a.ts"),
      path.join(repo.projectBase, "src", "b.ts"),
    ].sort();
    for (const filePath of sourceFiles) {
      fs.writeFileSync(filePath, "export const value: number = 1;\n", "utf8");
    }
    const config: UseReqConfig = {
      ...repo.config,
      "static-check": {
        TypeScript: createStaticCheckLanguageConfig([
          { module: "Command", cmd, params: ["--noEmit"], "scan-by-config": false },
        ], "enable"),
      },
    };
    const result = runProjectStaticCheck(repo.projectBase, config);
    const logContent = fs.readFileSync(logPath, "utf8");
    assert.deepEqual(logContent.trim().split(/\r?\n/), sourceFiles.map((filePath) => `tsc-log|--noEmit ${filePath}`));
    assert.equal(result.code, 0);
    assert.equal(result.stderr, "");
    assert.equal(
      result.stdout,
      sourceFiles
        .map((filePath) => `# Static-Check(Command[${cmd}]): ${cmd} --noEmit ${filePath}\nResult: OK\n\n`)
        .join(""),
    );
    const loggedTokens = logContent.trim().split(/\r?\n/).flatMap((line) => line.split(" "));
    assert.ok(!loggedTokens.includes("-p"));
    assert.ok(!loggedTokens.includes("--skipLibCheck"));
  } finally {
    fs.rmSync(path.dirname(logPath), { recursive: true, force: true });
  }
});
