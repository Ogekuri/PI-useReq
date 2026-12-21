/**
 * @file
 * @brief Verifies the printed executed-command block contract of project and explicit-file static-check.
 * @details HDT Generator-mode suite over `runFilesStaticCheck` and `runProjectStaticCheck` (Level 1, composed over git collection, configuration loading, checker dispatch, and stdout capture). External dependencies are isolated through temporary git repositories and command-logging fake checker scripts addressed by explicit path; no real checker, network, or clock dependence. Runtime is dominated by git subprocesses and one fake-checker spawn per scenario. Side effects are limited to temporary files, temporary git repositories, and child processes.
 * @satisfies REQ-885, REQ-886, REQ-887, REQ-888, REQ-891, REQ-893, TST-291, TST-292
 */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createStaticCheckLanguageConfig, type UseReqConfig } from "../src/core/config.js";
import { runFilesStaticCheck, runProjectStaticCheck } from "../src/core/tool-runner.js";
import { initFixtureRepo, writeExecutableScript } from "./helpers.js";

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
 * @brief Creates one command-logging fake checker script inside one fixture project.
 * @details Writes an owner-executable POSIX `/bin/sh` script — never `bash`, whose non-interactive startup can source the user `~/.bashrc` and pollute captured stderr — that appends one `checker|<args>` invocation record per run into the provided log file, optionally prints one evidence line, and exits with the requested status so each scenario controls the captured block shape deterministically while the script basename drives the scan-mode capability classification. Runtime is O(1). Side effects include file writes and permission changes.
 * @param[in] projectBase {string} Fixture project root receiving the `bin/` script.
 * @param[in] fileName {string} Script file name whose basename selects the scan-mode capability.
 * @param[in] logPath {string} Absolute log-file destination for invocation records.
 * @param[in] options {{ exitStatus?: number; evidence?: string }} Optional exit status and evidence line.
 * @return {string} Absolute fake checker script path.
 */
function createLoggingChecker(
  projectBase: string,
  fileName: string,
  logPath: string,
  options: { exitStatus?: number; evidence?: string } = {},
): string {
  const escapedLogPath = logPath.replace(/'/g, "'\\''");
  const evidenceLine = options.evidence ? `printf '%s\\n' '${options.evidence}'\n` : "";
  return writeExecutableScript(
    path.join(projectBase, "bin", fileName),
    [
      "#!/bin/sh",
      "set -u",
      `printf '%s\\n' "checker|$*" >> '${escapedLogPath}'`,
      evidenceLine,
      `exit ${options.exitStatus ?? 0}`,
      "",
    ].join("\n"),
  );
}

/**
 * @brief Removes one fixture project after its scenario completes.
 * @details Registers a test-scoped cleanup callback that force-removes the temporary repository so no scenario leaks state into later tests. Runtime is O(1). Side effect: registers a cleanup callback.
 * @param[in] t {import("node:test").TestContext} Test context owning the cleanup.
 * @param[in] projectBase {string} Absolute fixture project root to remove.
 * @return {void} No return value.
 */
function removeFixtureRepo(t: import("node:test").TestContext, projectBase: string): void {
  t.after(() => fs.rmSync(projectBase, { recursive: true, force: true }));
}

test("explicit-file static-check prints one OK command block naming the executed command", (t) => {
  // Arrange: one Python file checked by one successful explicit-path command checker.
  const repo = initFixtureRepo({ fixtures: [] });
  removeFixtureRepo(t, repo.projectBase);
  const logPath = path.join(repo.projectBase, "files-ok.log");
  const script = createLoggingChecker(repo.projectBase, "check-ok.sh", logPath);
  const filePath = path.join(repo.projectBase, "src", "sample.py");
  fs.writeFileSync(filePath, "value = 1\n", "utf8");
  const config: UseReqConfig = {
    ...repo.config,
    "static-check": {
      Python: createStaticCheckLanguageConfig([
        { module: "Command", cmd: script, params: ["--check"] },
      ], "enable"),
    },
  };

  // Act: run the explicit-file static-check for the single file.
  const result = runFilesStaticCheck([filePath], repo.projectBase, config);

  // Assert: one block carrying the header, the OK result, and one trailing empty line.
  assert.equal(
    result.stdout,
    `# Static-Check(Command[${script}]): ${script} --check ${filePath}\nResult: OK\n\n`,
  );
  assert.equal(result.stderr, "");
  assert.equal(result.code, 0);
  assert.equal(fs.readFileSync(logPath, "utf8").trim(), `checker|--check ${filePath}`);
});

test("explicit-file static-check prints one ERROR command block with captured output and exits non-zero", (t) => {
  // Arrange: one Python file checked by one failing explicit-path command checker.
  const repo = initFixtureRepo({ fixtures: [] });
  removeFixtureRepo(t, repo.projectBase);
  const logPath = path.join(repo.projectBase, "files-fail.log");
  const script = createLoggingChecker(repo.projectBase, "check-fail.sh", logPath, {
    exitStatus: 1,
    evidence: "synthetic failure evidence",
  });
  const filePath = path.join(repo.projectBase, "src", "sample.py");
  fs.writeFileSync(filePath, "value = 1\n", "utf8");
  const config: UseReqConfig = {
    ...repo.config,
    "static-check": {
      Python: createStaticCheckLanguageConfig([{ module: "Command", cmd: script }], "enable"),
    },
  };

  // Act: run the explicit-file static-check for the single file.
  const result = runFilesStaticCheck([filePath], repo.projectBase, config);

  // Assert: one block carrying the header, the fenced captured output, the ERROR result, and one trailing empty line.
  assert.equal(
    result.stdout,
    `# Static-Check(Command[${script}]): ${script} ${filePath}\n\`\`\`\nsynthetic failure evidence\n\`\`\`\nResult: ERROR\n\n`,
  );
  assert.equal(result.stderr, "");
  assert.equal(result.code, 1);
});

test("project static-check prints per-file, scan-by-dir, scan-by-crate, and scan-by-config blocks in execution order", (t) => {
  // Arrange: three languages whose checkers select every dispatch mode, all successful.
  const repo = initFixtureRepo({ fixtures: [] });
  removeFixtureRepo(t, repo.projectBase);
  const logPath = path.join(repo.projectBase, "project.log");
  const perFileChecker = createLoggingChecker(repo.projectBase, "pyright", logPath);
  const dirScanChecker = createLoggingChecker(repo.projectBase, "ruff", logPath);
  const crateScanChecker = createLoggingChecker(repo.projectBase, "cargo", logPath);
  const configScanChecker = createLoggingChecker(repo.projectBase, "tsc", logPath);
  const pythonFile = path.join(repo.projectBase, "src", "a.py");
  const rustFile = path.join(repo.projectBase, "src", "lib.rs");
  const typescriptFile = path.join(repo.projectBase, "src", "b.ts");
  fs.writeFileSync(pythonFile, "value = 1\n", "utf8");
  fs.writeFileSync(rustFile, "pub fn value() -> u32 { 1 }\n", "utf8");
  fs.writeFileSync(typescriptFile, "export const value: number = 1;\n", "utf8");
  fs.writeFileSync(path.join(repo.projectBase, "tsconfig.json"), "{}\n", "utf8");
  const config: UseReqConfig = {
    ...repo.config,
    "static-check": {
      Python: createStaticCheckLanguageConfig([
        { module: "Command", cmd: perFileChecker, params: ["--outputjson"] },
        { module: "Command", cmd: dirScanChecker, params: ["check"], "scan-by-dir": true },
      ], "enable"),
      Rust: createStaticCheckLanguageConfig([
        {
          module: "Command",
          cmd: crateScanChecker,
          params: ["clippy", "--", "-D", "warnings"],
          "scan-by-crate": true,
        },
      ], "enable"),
      TypeScript: createStaticCheckLanguageConfig([
        { module: "Command", cmd: configScanChecker, params: ["--noEmit"], "scan-by-config": true },
      ], "enable"),
    },
  };

  // Act: run the project static-check over the configured source and test directories.
  const result = runProjectStaticCheck(repo.projectBase, config);

  // Assert: four blocks in execution order, each with its OK result and one trailing empty line.
  const srcDir = path.join(repo.projectBase, "src");
  assert.equal(
    result.stdout,
    [
      `# Static-Check(Command[${perFileChecker}]): ${perFileChecker} --outputjson ${pythonFile}`,
      "Result: OK",
      "",
      `# Static-Check(Command[${dirScanChecker}] (scan-by-dir)): ${dirScanChecker} check ${srcDir}`,
      "Result: OK",
      "",
      `# Static-Check(Command[${crateScanChecker}] (scan-by-crate)): ${crateScanChecker} clippy -- -D warnings`,
      "Result: OK",
      "",
      `# Static-Check(Command[${configScanChecker}] (scan-by-config)): ${configScanChecker} --noEmit -p tsconfig.json`,
      "Result: OK",
      "",
    ].join("\n") + "\n",
  );
  assert.equal(result.stderr, "");
  assert.equal(result.code, 0);
  assert.deepEqual(fs.readFileSync(logPath, "utf8").trim().split(/\r?\n/), [
    `checker|--outputjson ${pythonFile}`,
    `checker|check ${srcDir}`,
    "checker|clippy -- -D warnings",
    "checker|--noEmit -p tsconfig.json",
  ]);
});

test("project static-check prints the batched fallback ERROR block with captured output when the config file is absent", (t) => {
  // Arrange: one failing config-scan-capable checker without a project tsconfig.json.
  const repo = initFixtureRepo({ fixtures: [] });
  removeFixtureRepo(t, repo.projectBase);
  const logPath = path.join(repo.projectBase, "fallback.log");
  const checker = createLoggingChecker(repo.projectBase, "tsc", logPath, {
    exitStatus: 1,
    evidence: "synthetic tsc failure",
  });
  const sourceFile = path.join(repo.projectBase, "src", "b.ts");
  fs.writeFileSync(sourceFile, "export const value: number = 1;\n", "utf8");
  const config: UseReqConfig = {
    ...repo.config,
    "static-check": {
      TypeScript: createStaticCheckLanguageConfig([
        { module: "Command", cmd: checker, params: ["--noEmit"], "scan-by-config": true },
      ], "enable"),
    },
  };

  // Act: run the project static-check without the managed configuration file.
  const result = runProjectStaticCheck(repo.projectBase, config);

  // Assert: one batched FAIL block naming the fallback argument vector and the fenced captured evidence.
  assert.equal(
    result.stdout,
    `# Static-Check(Command[${checker}] (scan-by-file)): ${checker} --noEmit ${TSC_FALLBACK_ARGS.join(" ")} ${sourceFile}\n\`\`\`\nsynthetic tsc failure\n\`\`\`\nResult: ERROR\n\n`,
  );
  assert.equal(
    result.stderr,
    `  Warning: static-check config file 'tsconfig.json' not found for checker '${checker}' in language 'TypeScript'; falling back to per-file scan.`,
  );
  assert.equal(result.code, 1);
});

test("project static-check prints nothing and exits 0 when the configured checker is unavailable", (t) => {
  // Arrange: one enabled checker whose executable exists nowhere on the system.
  const repo = initFixtureRepo({ fixtures: [] });
  removeFixtureRepo(t, repo.projectBase);
  fs.writeFileSync(path.join(repo.projectBase, "src", "a.py"), "value = 1\n", "utf8");
  const config: UseReqConfig = {
    ...repo.config,
    "static-check": {
      Python: createStaticCheckLanguageConfig(
        [{ module: "Command", cmd: "pi-usereq-unavailable-checker-xyz" }],
        "enable",
      ),
    },
  };

  // Act: run the project static-check with no executable checker.
  const result = runProjectStaticCheck(repo.projectBase, config);

  // Assert: no command block is printed, skip diagnostic emitted, and status is explicitly `incomplete` (NEVER `pass`!).
  assert.equal(result.stdout, "");
  assert.equal(result.code, 0);
  assert.equal(result.status, "incomplete");
  assert.deepEqual(result.executedCheckers, []);
  assert.deepEqual(result.missingCheckers, ["Python:pi-usereq-unavailable-checker-xyz"]);
  assert.equal(
    result.stderr,
    "  Warning: skipping unavailable static checker 'pi-usereq-unavailable-checker-xyz' for language 'Python'.",
  );
});

test("explicit-file static-check prints captured checker output fenced between the header and Result: OK", (t) => {
  // Arrange: one Python file checked by one successful checker that prints one output line.
  const repo = initFixtureRepo({ fixtures: [] });
  removeFixtureRepo(t, repo.projectBase);
  const logPath = path.join(repo.projectBase, "files-ok-output.log");
  const script = createLoggingChecker(repo.projectBase, "check-ok-output.sh", logPath, {
    evidence: "checker report line",
  });
  const filePath = path.join(repo.projectBase, "src", "sample.py");
  fs.writeFileSync(filePath, "value = 1\n", "utf8");
  const config: UseReqConfig = {
    ...repo.config,
    "static-check": {
      Python: createStaticCheckLanguageConfig([{ module: "Command", cmd: script }], "enable"),
    },
  };

  // Act: run the explicit-file static-check for the single file.
  const result = runFilesStaticCheck([filePath], repo.projectBase, config);

  // Assert: one block carrying the header, the fenced captured output, the OK result, and one trailing empty line.
  assert.equal(
    result.stdout,
    `# Static-Check(Command[${script}]): ${script} ${filePath}\n\`\`\`\nchecker report line\n\`\`\`\nResult: OK\n\n`,
  );
  assert.equal(result.stderr, "");
  assert.equal(result.code, 0);
});
