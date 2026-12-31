/**
 * @file
 * @brief Unit and integration tests for GAlias-derived release management, `.usereq.conf` schema, slash commands, and `req-release` agent tool.
 * @details Covers Level 0 atomic parsers/validators/gitignore matching, Level 1 `ver`/`chver`/`changelog`/`release`/`--resume` and hook script ordering in isolated temporary git repositories, and Level 2 extension registration, CLI config management, durable `command-report` entries, and prompt contract verification.
 * @satisfies CTN-001, CTN-018, DES-002, DES-080, DES-081, REQ-533, REQ-736, REQ-737, REQ-954, REQ-955, REQ-956, REQ-978, REQ-1113, REQ-1129, REQ-1130, REQ-1131, REQ-1132, REQ-1133, REQ-1134, REQ-1135, REQ-1136, REQ-1137, REQ-1138, REQ-1139, REQ-1140, REQ-1141, REQ-1142, REQ-1143, REQ-1144, REQ-1145, REQ-1146, TST-332, TST-333, TST-334, TST-335, TST-336, TST-337
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import piUsereqExtension from "../src/index.js";
import {
  DEFAULT_BUILD_SCRIPT,
  DEFAULT_DEVELOP_BRANCH,
  DEFAULT_MASTER_BRANCH,
  DEFAULT_PRE_RELEASE_CHECK,
  DEFAULT_VER_RULES,
  DEFAULT_WORK_BRANCH,
  getDefaultConfig,
  getProjectConfigPath,
  loadConfig,
  saveLocalConfig,
  validateVersionRuleEntry,
} from "../src/core/config.js";
import { runConfigCli } from "../src/core/config-cli.js";
import { COMMAND_REPORT_ENTRY_TYPE, type CommandReportEntryData } from "../src/core/command-report-entry.js";
import {
  PI_USEREQ_CUSTOM_TOOL_NAMES,
  PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES,
  PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTIONS,
  normalizeEnabledPiUsereqTools,
} from "../src/core/pi-usereq-tools.js";
import {
  FORBIDDEN_MODEL_NEXT_WORKFLOW_COMMAND_NAMES,
  MODEL_ALLOWED_NEXT_WORKFLOW_COMMAND_NAMES,
  UI_SPECIALIZED_COMMAND_NAMES,
} from "../src/core/prompt-command-catalog.js";
import { ALLOWED_TOOLS } from "../src/core/prompts-builder.js";
import { verifyPromptsContract } from "../src/core/prompts-contract-verifier.js";
import {
  ReleaseError,
  VersionDetectionError,
  generateChangelogDocument,
  matchGitignorePattern,
  normalizeVersionRulePattern,
  parseChverCommandArgs,
  parseReleaseCommandArgs,
  parseVerCommandArgs,
  runChver,
  runRelease,
  runVer,
  tokenizeReleaseScript,
} from "../src/core/release-manager.js";
import { executeReqReleaseTool } from "../src/core/req-release-command.js";
import { RecordingCommandContext, RecordingExtensionAPI } from "../scripts/lib/recording-extension-api.js";

function git(cwd: string, args: string[]): string {
  const res = spawnSync("git", args, { cwd, encoding: "utf8", shell: false });
  if (res.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed in ${cwd}: ${res.stderr || res.stdout}`);
  }
  return res.stdout.trim();
}

function createTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function initReleaseFixtureRepo(options: {
  version?: string;
  withRemote?: boolean;
  remoteUrl?: string;
} = {}): { repoDir: string; bareDir?: string; cleanup: () => void } {
  const rootTmp = createTempDir("pi-usereq-release-");
  const repoDir = path.join(rootTmp, "repo");
  fs.mkdirSync(repoDir, { recursive: true });
  const version = options.version ?? "0.1.0";

  git(repoDir, ["init", "-b", "master"]);
  git(repoDir, ["config", "user.name", "Test User"]);
  git(repoDir, ["config", "user.email", "test@example.com"]);

  fs.mkdirSync(path.join(repoDir, "src", "pkg"), { recursive: true });
  fs.mkdirSync(path.join(repoDir, "vendor"), { recursive: true });
  fs.mkdirSync(path.join(repoDir, ".cache"), { recursive: true });

  fs.writeFileSync(path.join(repoDir, "README.md"), `# Demo (${version})\n\nSample project.\n`, "utf8");
  fs.writeFileSync(path.join(repoDir, "src", "pkg", "app.py"), `__version__ = "${version}"\n`, "utf8");
  fs.writeFileSync(path.join(repoDir, "pyproject.toml"), `[project]\nname = "demo"\nversion = "${version}"\n`, "utf8");
  fs.writeFileSync(path.join(repoDir, "vendor", "lib.py"), `__version__ = "9.9.9"\n`, "utf8");
  fs.writeFileSync(path.join(repoDir, ".cache", "cached.py"), `__version__ = "8.8.8"\n`, "utf8");

  git(repoDir, ["add", "--all"]);
  git(repoDir, ["commit", "-m", "new(core): initial setup"]);
  git(repoDir, ["tag", "-a", "-m", `release: Release version ${version}`, `v${version}`]);
  git(repoDir, ["branch", "develop"]);
  git(repoDir, ["branch", "work"]);
  git(repoDir, ["checkout", "work"]);

  let bareDir: string | undefined;
  if (options.withRemote) {
    bareDir = path.join(rootTmp, "origin.git");
    fs.mkdirSync(bareDir, { recursive: true });
    git(bareDir, ["init", "--bare"]);
    git(repoDir, ["remote", "add", "origin", bareDir]);
    git(repoDir, ["push", "-u", "origin", "master", "develop", `v${version}`]);
  } else if (options.remoteUrl) {
    git(repoDir, ["remote", "add", "origin", options.remoteUrl]);
  }

  return {
    repoDir,
    bareDir,
    cleanup: () => fs.rmSync(rootTmp, { recursive: true, force: true }),
  };
}

function withIsolatedHome<T>(fn: (homeDir: string) => T): T {
  const prevHome = process.env.HOME;
  const homeDir = createTempDir("pi-usereq-home-");
  process.env.HOME = homeDir;
  try {
    return fn(homeDir);
  } finally {
    if (prevHome === undefined) {
      delete process.env.HOME;
    } else {
      process.env.HOME = prevHome;
    }
    fs.rmSync(homeDir, { recursive: true, force: true });
  }
}

function captureStdout<T>(fn: () => T): { result: T; stdout: string } {
  const chunks: string[] = [];
  const originalWrite = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array): boolean => {
    chunks.push(typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8"));
    return true;
  }) as typeof process.stdout.write;
  try {
    const result = fn();
    return { result, stdout: chunks.join("") };
  } finally {
    process.stdout.write = originalWrite;
  }
}

/** @satisfies CTN-001, CTN-018, REQ-533, REQ-954, REQ-955, REQ-956, REQ-1129, REQ-1130, REQ-1131, REQ-1132, TST-332 */
test("local .usereq.conf release defaults, validation, scope isolation, third-party key preservation, and CLI commands", () => {
  withIsolatedHome((homeDir) => {
    const projectDir = createTempDir("pi-usereq-cfg-");
    try {
      const defaults = loadConfig(projectDir);
      assert.equal(defaults.master, DEFAULT_MASTER_BRANCH);
      assert.equal(defaults.develop, DEFAULT_DEVELOP_BRANCH);
      assert.equal(defaults.work, DEFAULT_WORK_BRANCH);
      assert.equal(defaults.build_script, DEFAULT_BUILD_SCRIPT);
      assert.equal(defaults.pre_release_check, DEFAULT_PRE_RELEASE_CHECK);
      assert.deepEqual(defaults.ver_rules, DEFAULT_VER_RULES);

      // Global config ignores local release keys
      const globalConfigPath = path.join(homeDir, ".config", "pi-usereq", "config.json");
      fs.mkdirSync(path.dirname(globalConfigPath), { recursive: true });
      fs.writeFileSync(
        globalConfigPath,
        JSON.stringify({ master: "from-global", build_script: "evil.sh", pre_release_check: "bad.sh" }, null, 2),
        "utf8",
      );
      const afterGlobal = loadConfig(projectDir);
      assert.equal(afterGlobal.master, "master");
      assert.equal(afterGlobal.build_script, "");
      assert.equal(afterGlobal.pre_release_check, "");

      // Preserve unknown third-party keys on saveLocalConfig
      const localPath = getProjectConfigPath(projectDir);
      fs.writeFileSync(
        localPath,
        JSON.stringify({ "third-party-cli-key": "keep-me", master: "main" }, null, 2),
        "utf8",
      );
      const loaded = loadConfig(projectDir);
      assert.equal(loaded.master, "main");
      loaded.work = "feature";
      saveLocalConfig(projectDir, loaded);
      const persisted = JSON.parse(fs.readFileSync(localPath, "utf8")) as Record<string, unknown>;
      assert.equal(persisted["third-party-cli-key"], "keep-me");
      assert.equal(persisted.master, "main");
      assert.equal(persisted.work, "feature");
      assert.equal(persisted.build_script, "");
      assert.equal(persisted.pre_release_check, "");
      assert.ok(Array.isArray(persisted.ver_rules));
      assert.ok(!fs.existsSync(path.join(projectDir, ".galias.conf")));

      // Validate ver_rules fail-closed
      assert.deepEqual(validateVersionRuleEntry({ pattern: "!vendor/**" }, "test"), { pattern: "!vendor/**" });
      assert.throws(() => validateVersionRuleEntry({ pattern: "README.md" }, "test"), /inclusion regex/);
      assert.throws(() => validateVersionRuleEntry({ pattern: "README.md", regex: "[" }, "test"), /valid regular expression/);
      assert.throws(() => validateVersionRuleEntry({ pattern: "README.md", regex: "(\\d+)", extra: 1 }, "test"), /unknown field/);

      // CLI --get / --set / --unset / --print / --info / --write-config on new Local keys
      const prevCliCwd = process.cwd();
      process.chdir(projectDir);
      try {
        assert.equal(runConfigCli(["--set", "Local:develop", "integration"]), 0);
        assert.equal(runConfigCli(["--set", "Local:build_script", "  scripts/build.sh  "]), 0);
        assert.equal(runConfigCli(["--set", "Local:pre_release_check", "scripts/pre-release-check.sh"]), 0);
        assert.equal(runConfigCli(["--set", "Local:ver_rules:+", '{"pattern":"!vendor/**"}']), 0);
        assert.equal(
          runConfigCli(["--set", "Local:ver_rules:insert:0", '{"pattern":"VERSION","regex":"(\\\\d+\\\\.\\\\d+\\\\.\\\\d+)"}']),
          0,
        );

        const getBuild = captureStdout(() => runConfigCli(["--get", "Local:build_script"]));
        assert.equal(JSON.parse(getBuild.stdout), "scripts/build.sh");
        const getPre = captureStdout(() => runConfigCli(["--get", "Local:pre_release_check"]));
        assert.equal(JSON.parse(getPre.stdout), "scripts/pre-release-check.sh");
        const getRule0 = captureStdout(() => runConfigCli(["--get", "Local:ver_rules:0:pattern"]));
        assert.equal(JSON.parse(getRule0.stdout), "VERSION");

        // Invalid regex and unsetting inclusion regex fail closed
        assert.equal(runConfigCli(["--set", "Local:ver_rules:0:regex", "["]), 1);
        assert.equal(runConfigCli(["--unset", "Local:ver_rules:0:regex"]), 1);

        // Delete inserted row and reset build_script
        assert.equal(runConfigCli(["--unset", "Local:ver_rules:0"]), 0);
        assert.equal(runConfigCli(["--unset", "Local:build_script"]), 0);
        const afterUnset = captureStdout(() => runConfigCli(["--get", "Local:build_script"]));
        assert.equal(JSON.parse(afterUnset.stdout), "");

        // --print and --info render all 6 new Local keys
        const printed = captureStdout(() => runConfigCli(["--print", "Local"])).stdout;
        for (const key of ["master", "develop", "work", "ver_rules", "build_script", "pre_release_check"]) {
          assert.ok(printed.includes(key), `--print Local missing ${key}`);
        }
        const info = captureStdout(() => runConfigCli(["--info", "Local"])).stdout;
        assert.ok(info.includes("scripts/build.sh"));
        assert.ok(info.includes("scripts/pre-release-check.sh"));
      } finally {
        process.chdir(prevCliCwd);
      }
    } finally {
      fs.rmSync(projectDir, { recursive: true, force: true });
    }
  });
});

/** @satisfies REQ-1133, REQ-1134, REQ-1135, REQ-1137, REQ-1140, TST-333, TST-335 */
test("gitignore(5) matcher, script tokenizer, and slash-command argument parsers handle valid and invalid cases", () => {
  assert.equal(normalizeVersionRulePattern("src/**/*.py"), "/src/**/*.py");
  assert.equal(normalizeVersionRulePattern("./README.md"), "README.md");

  assert.equal(matchGitignorePattern(normalizeVersionRulePattern("README.md"), "README.md"), true);
  assert.equal(matchGitignorePattern(normalizeVersionRulePattern("README.md"), "docs/README.md"), true);
  assert.equal(matchGitignorePattern(normalizeVersionRulePattern("/README.md"), "README.md"), true);
  assert.equal(matchGitignorePattern(normalizeVersionRulePattern("/README.md"), "docs/README.md"), false);
  assert.equal(matchGitignorePattern(normalizeVersionRulePattern("src/**/*.py"), "src/pkg/app.py"), true);
  assert.equal(matchGitignorePattern(normalizeVersionRulePattern("src/**/*.py"), "src/app.py"), true);
  assert.equal(matchGitignorePattern(normalizeVersionRulePattern("src/**/*.py"), "other/src/app.py"), false);
  assert.equal(matchGitignorePattern(normalizeVersionRulePattern("\\!literal.txt"), "!literal.txt"), true);
  assert.equal(matchGitignorePattern(normalizeVersionRulePattern("foo\\[1\\].txt"), "foo[1].txt"), true);

  assert.deepEqual(
    tokenizeReleaseScript(`scripts/check.sh --flag "two words" 'raw\\value'`, "pre_release_check"),
    ["scripts/check.sh", "--flag", "two words", "raw\\value"],
  );
  assert.throws(() => tokenizeReleaseScript(`"unclosed`, "build_script"), ReleaseError);
  assert.throws(() => tokenizeReleaseScript(`trailing\\`, "build_script"), ReleaseError);
  assert.throws(() => tokenizeReleaseScript("   ", "build_script"), ReleaseError);

  assert.deepEqual(parseVerCommandArgs(""), {});
  assert.deepEqual(parseVerCommandArgs("--verbose"), { verbose: true, debug: false });
  assert.deepEqual(parseVerCommandArgs("--debug"), { verbose: true, debug: true });
  assert.throws(() => parseVerCommandArgs("--unknown"), ReleaseError);

  assert.equal(parseChverCommandArgs("1.2.3"), "1.2.3");
  assert.throws(() => parseChverCommandArgs(""), ReleaseError);
  assert.throws(() => parseChverCommandArgs("v1.2.3"), ReleaseError);
  assert.throws(() => parseChverCommandArgs("1.2.3 1.2.4"), ReleaseError);

  assert.deepEqual(parseReleaseCommandArgs("patch"), { level: "patch", dev: false, includePatch: false, resume: false });
  assert.deepEqual(parseReleaseCommandArgs("minor dev"), { level: "minor", dev: true, includePatch: false, resume: false });
  assert.deepEqual(parseReleaseCommandArgs("minor --develop --include-patch"), { level: "minor", dev: true, includePatch: true, resume: false });
  assert.deepEqual(parseReleaseCommandArgs("--resume"), { dev: false, resume: true });
  assert.deepEqual(parseReleaseCommandArgs("major --dev --resume"), { level: "major", dev: true, resume: true });
  assert.throws(() => parseReleaseCommandArgs("--resume --include-patch"), ReleaseError);
  assert.throws(() => parseReleaseCommandArgs("patch --exec foo"), ReleaseError);
  assert.throws(() => parseReleaseCommandArgs("patch minor"), ReleaseError);
});

/** @satisfies DES-080, REQ-1133, REQ-1134, REQ-1135, REQ-1136, TST-333 */
test("runVer, runChver, and generateChangelogDocument match GAlias semantics in isolated git repo", () => {
  const fixture = initReleaseFixtureRepo({ version: "0.1.0", remoteUrl: "git@github.com:Ogekuri/DemoRepo.git" });
  try {
    const config = getDefaultConfig(fixture.repoDir);
    config.ver_rules = [
      ...config.ver_rules,
      { pattern: "!vendor/**" },
    ];

    const verRes = runVer(fixture.repoDir, config, { debug: true });
    assert.equal(verRes.version, "0.1.0");
    assert.ok(verRes.output.includes("Pattern 'src/**/*.py' matched files:"));
    assert.ok(verRes.output.includes("Regex match for src/pkg/app.py: yes."));
    assert.ok(!verRes.output.includes("vendor/lib.py"));
    assert.ok(!verRes.output.includes(".cache/cached.py"));

    // chver upgrade, no-op, downgrade
    const up = runChver(fixture.repoDir, config, "0.2.0");
    assert.equal(up.changed, true);
    assert.equal(up.action, "Upgrade");
    assert.equal(up.version, "0.2.0");
    assert.ok(up.output.includes("Upgrade completed: version is now 0.2.0."));
    assert.ok(up.output.includes("Updated files:"));
    assert.ok(up.updatedFiles.includes("README.md"));
    assert.ok(up.updatedFiles.includes("src/pkg/app.py"));
    assert.ok(up.updatedFiles.includes("pyproject.toml"));

    const noop = runChver(fixture.repoDir, config, "0.2.0");
    assert.equal(noop.changed, false);
    assert.equal(noop.output, "The project version is already 0.2.0.");

    const down = runChver(fixture.repoDir, config, "0.1.0");
    assert.equal(down.changed, true);
    assert.equal(down.action, "Downgrade");
    assert.ok(down.output.includes("Downgrade completed: version is now 0.1.0."));

    // Mismatch aborts fail-closed
    fs.writeFileSync(path.join(fixture.repoDir, "pyproject.toml"), '[project]\nname = "demo"\nversion = "9.9.9"\n', "utf8");
    assert.throws(() => runVer(fixture.repoDir, config), VersionDetectionError);
    fs.writeFileSync(path.join(fixture.repoDir, "pyproject.toml"), '[project]\nname = "demo"\nversion = "0.1.0"\n', "utf8");

    // Changelog generation with breaking change, bullet collapsing, Co-authored-by stripping, and # History
    fs.writeFileSync(path.join(fixture.repoDir, "feature.txt"), "x\n", "utf8");
    git(fixture.repoDir, ["add", "feature.txt"]);
    git(fixture.repoDir, [
      "commit",
      "-m",
      "new(api)!: add release endpoint\n\n- item one\n- item two\n\nCo-authored-by: Bot <bot@example.com>",
    ]);
    git(fixture.repoDir, ["tag", "-a", "-m", "release: Release version 0.2.0", "v0.2.0"]);

    fs.writeFileSync(path.join(fixture.repoDir, "fix.txt"), "y\n", "utf8");
    git(fixture.repoDir, ["add", "fix.txt"]);
    git(fixture.repoDir, ["commit", "-m", "fix(cli): resolve edge case"]);
    git(fixture.repoDir, ["tag", "-a", "-m", "release: Release version 0.2.1", "v0.2.1"]);

    const minorOnly = generateChangelogDocument(fixture.repoDir, config, { includePatch: false });
    assert.ok(minorOnly.includes("# Changelog"));
    assert.ok(minorOnly.includes("BREAKING CHANGE: add release endpoint *(api)*"));
    assert.ok(minorOnly.includes("  item one; item two"));
    assert.ok(!minorOnly.includes("Co-authored-by:"));
    assert.ok(!minorOnly.includes("resolve edge case"));
    assert.ok(minorOnly.includes("### ⛰️  Features"));
    assert.ok(minorOnly.includes("# History"));
    assert.ok(minorOnly.includes("https://github.com/Ogekuri/DemoRepo/compare/v0.1.0..v0.2.0"));

    const withPatch = generateChangelogDocument(fixture.repoDir, config, { includePatch: true });
    assert.ok(withPatch.includes("resolve edge case *(cli)*"));
    assert.ok(withPatch.includes("### 🐛  Bug Fixes"));
    assert.ok(withPatch.includes("https://github.com/Ogekuri/DemoRepo/compare/v0.2.0..v0.2.1"));
  } finally {
    fixture.cleanup();
  }
});

/** @satisfies DES-080, REQ-1137, REQ-1138, REQ-1139, REQ-1140, REQ-1141, REQ-1142, TST-334, TST-335 */
test("runRelease executes local patch/minor/major/dev releases, WIP-amend, hooks order, bare-remote push, and --resume", () => {
  // 1) Local-only patch, minor dev, major, and WIP-amend
  const localFixture = initReleaseFixtureRepo({ version: "0.1.0", withRemote: false });
  try {
    const config = getDefaultConfig(localFixture.repoDir);
    config.ver_rules = [...config.ver_rules, { pattern: "!vendor/**" }];

    // Add a WIP commit on work that should be amended by the release commit
    fs.writeFileSync(path.join(localFixture.repoDir, "wip.txt"), "wip\n", "utf8");
    git(localFixture.repoDir, ["add", "wip.txt"]);
    git(localFixture.repoDir, ["commit", "-m", "wip: work in progress."]);
    const commitCountBefore = Number(git(localFixture.repoDir, ["rev-list", "--count", "HEAD"]));

    const patchRes = runRelease(localFixture.repoDir, config, { level: "patch" });
    assert.equal(patchRes.version, "0.1.1");
    assert.equal(patchRes.published, false);
    assert.ok(patchRes.output.includes("Remote publication skipped"));
    assert.ok(patchRes.output.includes("Release 0.1.1 completed successfully."));
    assert.equal(git(localFixture.repoDir, ["rev-parse", "--abbrev-ref", "HEAD"]), "work");
    assert.equal(Number(git(localFixture.repoDir, ["rev-list", "--count", "HEAD"])), commitCountBefore);
    assert.equal(git(localFixture.repoDir, ["rev-parse", "master"]), git(localFixture.repoDir, ["rev-parse", "work"]));
    assert.equal(git(localFixture.repoDir, ["rev-parse", "v0.1.1^{commit}"]), git(localFixture.repoDir, ["rev-parse", "master"]));
    assert.ok(fs.existsSync(path.join(localFixture.repoDir, "CHANGELOG.md")));

    // minor dev leaves master untouched
    const masterBeforeDev = git(localFixture.repoDir, ["rev-parse", "master"]);
    fs.writeFileSync(path.join(localFixture.repoDir, "feat.txt"), "feat\n", "utf8");
    git(localFixture.repoDir, ["add", "feat.txt"]);
    git(localFixture.repoDir, ["commit", "-m", "new(core): add dev feature"]);

    const devRes = runRelease(localFixture.repoDir, config, { level: "minor", dev: true });
    assert.equal(devRes.version, "0.2.0");
    assert.equal(devRes.dev, true);
    assert.equal(git(localFixture.repoDir, ["rev-parse", "master"]), masterBeforeDev);
    assert.equal(git(localFixture.repoDir, ["rev-parse", "develop"]), git(localFixture.repoDir, ["rev-parse", "work"]));
    assert.equal(git(localFixture.repoDir, ["rev-parse", "v0.2.0^{commit}"]), git(localFixture.repoDir, ["rev-parse", "develop"]));

    // major integrates master
    const majorRes = runRelease(localFixture.repoDir, config, { level: "major" });
    assert.equal(majorRes.version, "1.0.0");
    assert.equal(git(localFixture.repoDir, ["rev-parse", "master"]), git(localFixture.repoDir, ["rev-parse", "work"]));
  } finally {
    localFixture.cleanup();
  }

  // 2) pre_release_check and build_script order and fail-closed aborts
  const hookFixture = initReleaseFixtureRepo({ version: "0.1.0", withRemote: false });
  try {
    const config = getDefaultConfig(hookFixture.repoDir);
    config.ver_rules = [...config.ver_rules, { pattern: "!vendor/**" }];
    const scriptsDir = path.join(hookFixture.repoDir, "scripts");
    fs.mkdirSync(scriptsDir, { recursive: true });
    const traceFile = path.join(hookFixture.repoDir, ".hook-order.log");
    const preScript = path.join(scriptsDir, "pre-fail.mjs");
    const preOkScript = path.join(scriptsDir, "pre-ok.mjs");
    const buildFailScript = path.join(scriptsDir, "build-fail.mjs");
    const buildOkScript = path.join(scriptsDir, "build-ok.mjs");

    fs.writeFileSync(preScript, `process.stderr.write("precheck-failed\\n"); process.exit(2);\n`, "utf8");
    fs.writeFileSync(
      preOkScript,
      `import fs from "node:fs"; fs.appendFileSync(${JSON.stringify(traceFile)}, "pre:" + fs.existsSync("CHANGELOG.md") + "\\n");\n`,
      "utf8",
    );
    fs.writeFileSync(buildFailScript, `process.stderr.write("build-failed\\n"); process.exit(3);\n`, "utf8");
    fs.writeFileSync(
      buildOkScript,
      `import fs from "node:fs"; fs.appendFileSync(${JSON.stringify(traceFile)}, "build:" + fs.existsSync("CHANGELOG.md") + "\\n"); fs.writeFileSync("built-artifact.txt", "ok\\n");\n`,
      "utf8",
    );
    git(hookFixture.repoDir, ["add", "scripts"]);
    git(hookFixture.repoDir, ["commit", "-m", "new(ci): add release hooks"]);

    // Failing pre_release_check aborts BEFORE any mutation
    const headBeforePreFail = git(hookFixture.repoDir, ["rev-parse", "HEAD"]);
    config.pre_release_check = `${process.execPath} scripts/pre-fail.mjs`;
    assert.throws(
      () => runRelease(hookFixture.repoDir, config, { level: "patch" }),
      /Step 'run pre-release check script' failed: precheck-failed/,
    );
    assert.equal(git(hookFixture.repoDir, ["rev-parse", "HEAD"]), headBeforePreFail);
    assert.equal(runVer(hookFixture.repoDir, config).version, "0.1.0");
    assert.equal(git(hookFixture.repoDir, ["status", "--porcelain"]), "");

    // Passing pre_release_check + passing build_script executes in exact order and includes build artifact in release commit
    config.pre_release_check = `${process.execPath} scripts/pre-ok.mjs`;
    config.build_script = `${process.execPath} scripts/build-ok.mjs`;
    // Ignore trace file so repo stays clean before release
    fs.writeFileSync(path.join(hookFixture.repoDir, ".gitignore"), ".hook-order.log\n", "utf8");
    git(hookFixture.repoDir, ["add", ".gitignore"]);
    git(hookFixture.repoDir, ["commit", "-m", "misc(ci): ignore hook order log"]);

    const hookOkRes = runRelease(hookFixture.repoDir, config, { level: "patch" });
    assert.equal(hookOkRes.version, "0.1.1");
    assert.equal(fs.readFileSync(traceFile, "utf8"), "pre:false\nbuild:true\n");
    const commitFiles = git(hookFixture.repoDir, ["show", "--name-only", "--pretty=format:", "HEAD"]);
    assert.ok(commitFiles.includes("CHANGELOG.md"));
    assert.ok(commitFiles.includes("built-artifact.txt"));

    // Failing build_script aborts BEFORE amend, merge, tag, or push
    const masterBeforeBuildFail = git(hookFixture.repoDir, ["rev-parse", "master"]);
    config.pre_release_check = "";
    config.build_script = `${process.execPath} scripts/build-fail.mjs`;
    assert.throws(
      () => runRelease(hookFixture.repoDir, config, { level: "patch" }),
      /Step 'run build script' failed: build-failed/,
    );
    assert.equal(git(hookFixture.repoDir, ["rev-parse", "master"]), masterBeforeBuildFail);
    assert.equal(git(hookFixture.repoDir, ["tag", "-l", "v0.1.2"]), "");
  } finally {
    hookFixture.cleanup();
  }

  // 3) Bare remote push + --resume recovery
  const remoteFixture = initReleaseFixtureRepo({ version: "0.1.0", withRemote: true });
  try {
    const config = getDefaultConfig(remoteFixture.repoDir);
    config.ver_rules = [...config.ver_rules, { pattern: "!vendor/**" }];
    fs.writeFileSync(path.join(remoteFixture.repoDir, "work.txt"), "change\n", "utf8");
    git(remoteFixture.repoDir, ["add", "work.txt"]);
    git(remoteFixture.repoDir, ["commit", "-m", "fix(core): fix remote flow"]);

    const pushed = runRelease(remoteFixture.repoDir, config, { level: "patch" });
    assert.equal(pushed.published, true);
    assert.equal(pushed.version, "0.1.1");
    assert.equal(
      git(remoteFixture.bareDir!, ["rev-parse", "refs/heads/master"]),
      git(remoteFixture.repoDir, ["rev-parse", "master"]),
    );
    assert.equal(
      git(remoteFixture.bareDir!, ["rev-parse", "refs/tags/v0.1.1^{commit}"]),
      git(remoteFixture.repoDir, ["rev-parse", "master"]),
    );

    // Prepare a local-only release by temporarily pointing remote refs behind, then recover via --resume
    fs.writeFileSync(path.join(remoteFixture.repoDir, "next.txt"), "next\n", "utf8");
    git(remoteFixture.repoDir, ["add", "next.txt"]);
    git(remoteFixture.repoDir, ["commit", "-m", "new(core): prepare resume test"]);
    // Temporarily delete tag + reset bare master/develop after running release, OR run release then roll back bare repo refs
    const minorRes = runRelease(remoteFixture.repoDir, config, { level: "minor" });
    assert.equal(minorRes.version, "0.2.0");
    // Simulate failed push by rewinding bare remote back to v0.1.1 and deleting remote v0.2.0 tag
    const prevCommit = git(remoteFixture.repoDir, ["rev-parse", "v0.1.1^{commit}"]);
    git(remoteFixture.bareDir!, ["update-ref", "refs/heads/master", prevCommit]);
    git(remoteFixture.bareDir!, ["update-ref", "refs/heads/develop", prevCommit]);
    git(remoteFixture.bareDir!, ["tag", "-d", "v0.2.0"]);

    const resumed = runRelease(remoteFixture.repoDir, config, { resume: true });
    assert.equal(resumed.mode, "resume");
    assert.equal(resumed.level, "minor");
    assert.equal(resumed.version, "0.2.0");
    assert.equal(resumed.published, true);
    assert.ok(resumed.output.includes("Release 0.2.0 publication completed successfully."));
    assert.equal(
      git(remoteFixture.bareDir!, ["rev-parse", "refs/heads/master"]),
      git(remoteFixture.repoDir, ["rev-parse", "master"]),
    );
    assert.equal(
      git(remoteFixture.bareDir!, ["rev-parse", "refs/tags/v0.2.0^{commit}"]),
      git(remoteFixture.repoDir, ["rev-parse", "master"]),
    );

    // Calling --resume when already published is a clean no-op
    const noopResume = runRelease(remoteFixture.repoDir, config, { level: "minor", resume: true });
    assert.equal(noopResume.version, "0.2.0");
    assert.ok(noopResume.output.includes("Release 0.2.0 publication completed successfully."));
  } finally {
    remoteFixture.cleanup();
  }
});

/** @satisfies DES-002, DES-081, REQ-736, REQ-737, REQ-978, REQ-1113, REQ-1143, REQ-1144, REQ-1145, REQ-1146, TST-336, TST-337 */
test("extension registers /req-ver, /req-chver, /req-release commands, 18th req-release tool, legacy upgrade, and verified prompt contract", async () => {
  assert.equal(PI_USEREQ_CUSTOM_TOOL_NAMES.length, 18);
  assert.ok(PI_USEREQ_CUSTOM_TOOL_NAMES.includes("req-release"));
  assert.ok(ALLOWED_TOOLS.has("req-release"));

  // Legacy 17-custom-tool default upgrades cleanly to the 18-custom-tool default
  const legacy17 = [...PI_USEREQ_LEGACY_DEFAULT_ENABLED_TOOL_SELECTIONS.at(-1)!];
  assert.ok(!legacy17.includes("req-release"));
  assert.deepEqual(normalizeEnabledPiUsereqTools(legacy17), [...PI_USEREQ_DEFAULT_ENABLED_TOOL_NAMES]);

  // Command catalog & model next_commands separation
  for (const cmd of ["req-ver", "req-chver", "req-release"] as const) {
    assert.ok((UI_SPECIALIZED_COMMAND_NAMES as readonly string[]).includes(cmd));
    assert.ok((FORBIDDEN_MODEL_NEXT_WORKFLOW_COMMAND_NAMES as readonly string[]).includes(cmd));
    assert.ok(!MODEL_ALLOWED_NEXT_WORKFLOW_COMMAND_NAMES.includes(cmd));
  }

  // Offline contract verification passes cleanly
  const resourcesDir = path.resolve(process.cwd(), "src", "resources");
  const contractResult = verifyPromptsContract({ sourceDir: resourcesDir });
  assert.equal(contractResult.ok, true, JSON.stringify(contractResult.errors));

  // Replay non-agentic slash commands & req-release agent tool against an isolated fixture repo
  const fixture = initReleaseFixtureRepo({ version: "0.1.0", withRemote: false });
  const prevCwd = process.cwd();
  try {
    const localConfig = getDefaultConfig(fixture.repoDir);
    localConfig.ver_rules = [...localConfig.ver_rules, { pattern: "!vendor/**" }];
    saveLocalConfig(fixture.repoDir, localConfig);
    git(fixture.repoDir, ["add", ".usereq.conf"]);
    git(fixture.repoDir, ["commit", "-m", "misc(config): add local release config"]);

    const appendedEntries: Array<{ customType: string; data?: unknown }> = [];
    const api = new RecordingExtensionAPI("test-release-ext") as RecordingExtensionAPI & {
      appendEntry?: (customType: string, data?: CommandReportEntryData) => void;
    };
    api.appendEntry = (customType: string, data?: CommandReportEntryData) => {
      appendedEntries.push({ customType, data });
    };
    process.chdir(fixture.repoDir);
    piUsereqExtension(api as never);

    // Distinct command and tool registrations sharing req-release
    assert.ok(api.getCommandDefinition("req-ver"));
    assert.ok(api.getCommandDefinition("req-chver"));
    assert.ok(api.getCommandDefinition("req-release"));
    const releaseTool = api.getToolDefinition("req-release");
    assert.ok(releaseTool);
    assert.ok(releaseTool.description?.includes("Explicit-request-only"));

    // /req-ver
    const ctxVer = new RecordingCommandContext(fixture.repoDir);
    await api.getCommandDefinition("req-ver")!.handler("--verbose", ctxVer as never);
    assert.equal(api.snapshot().sentUserMessages.length, 0);
    assert.equal(ctxVer.snapshotUiState().editorText, "");
    assert.ok(ctxVer.snapshotUiState().notifications.some((n) => n.message.includes("0.1.0")));

    // /req-chver appends durable command-report
    const ctxChver = new RecordingCommandContext(fixture.repoDir);
    await api.getCommandDefinition("req-chver")!.handler("0.1.5", ctxChver as never);
    assert.equal(ctxChver.snapshotUiState().editorText, "");
    assert.ok(appendedEntries.some((e) => e.customType === COMMAND_REPORT_ENTRY_TYPE && (e.data as CommandReportEntryData).command === "req-chver"));

    // Revert chver back cleanly before /req-release
    await api.getCommandDefinition("req-chver")!.handler("0.1.0", new RecordingCommandContext(fixture.repoDir) as never);

    // /req-release patch dev
    const ctxRel = new RecordingCommandContext(fixture.repoDir);
    await api.getCommandDefinition("req-release")!.handler("patch dev", ctxRel as never);
    assert.equal(ctxRel.snapshotUiState().editorText, "");
    assert.ok(ctxRel.snapshotUiState().notifications.some((n) => n.message.includes("Release 0.1.1 completed successfully.")));
    assert.ok(appendedEntries.some((e) => e.customType === COMMAND_REPORT_ENTRY_TYPE && (e.data as CommandReportEntryData).command === "req-release"));

    // Agent tool execution (ver + error branch)
    const toolVer = executeReqReleaseTool(fixture.repoDir, loadConfig(fixture.repoDir), { action: "ver" });
    assert.equal(toolVer.code, 0);
    assert.equal(toolVer.stdout.trim(), "0.1.1");

    const toolErr = executeReqReleaseTool(fixture.repoDir, loadConfig(fixture.repoDir), { action: "chver", version: "bad" });
    assert.equal(toolErr.code, 1);
    assert.ok(toolErr.stderr.includes("<major>.<minor>.<patch>"));
  } finally {
    process.chdir(prevCwd);
    fixture.cleanup();
  }
});
