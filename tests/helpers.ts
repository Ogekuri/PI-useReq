import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import {
  DEFAULT_DOCS_DIR,
  getDefaultConfig,
  getGlobalConfigPath,
  getProjectConfigPath,
  saveConfigWithDefaultPruning,
  saveGlobalConfig,
  type StaticCheckLanguageConfig,
  type UseReqConfig,
} from "../src/core/config.js";
import { normalizeEnabledPiUsereqTools } from "../src/core/pi-usereq-tools.js";

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TSX_LOADER = require.resolve("tsx");
const FIXTURES_DIR = path.join(ROOT, "tests", "fixtures");
const TEST_HOME = fs.mkdtempSync(path.join(os.tmpdir(), "pi-usereq-home-"));
process.env.HOME = TEST_HOME;
process.env.USERPROFILE = TEST_HOME;
process.env.XDG_CONFIG_HOME = path.join(TEST_HOME, ".config");

export function getFixtureFiles(): string[] {
  return fs
    .readdirSync(FIXTURES_DIR)
    .filter((entry) => entry.startsWith("fixture_"))
    .map((entry) => path.join(FIXTURES_DIR, entry))
    .sort();
}

/**
 * @brief Executes the TypeScript CLI in a subprocess.
 * @details Invokes `node --import tsx src/cli.ts` with the supplied arguments, cwd, and environment overrides using the current Node executable and declared tsx dependency. Runtime is dominated by child-process execution. Side effects are limited to subprocess creation.
 * @param[in] args {string[]} CLI arguments forwarded to `src/cli.ts`.
 * @param[in] cwd {string} Working directory for the child process.
 * @param[in] envOverrides {NodeJS.ProcessEnv | undefined} Optional environment additions or overrides.
 * @return {import("node:child_process").SpawnSyncReturns<string>} Captured process result.
 */
export function runNodeCli(args: string[], cwd = ROOT, envOverrides?: NodeJS.ProcessEnv) {
  return spawnSync(process.execPath, ["--import", TSX_LOADER, path.join(ROOT, "src", "cli.ts"), ...args], {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      ...envOverrides,
    },
  });
}

/**
 * @brief Creates one temporary working directory and resets the isolated test global config.
 * @details Allocates a unique directory under the system temp root, rewrites the process-scoped test global config file to documented defaults derived from the new project base, and returns the directory path. Runtime is O(n) in serialized config size. Side effects include directory creation and global-config file overwrite under the isolated test home.
 * @param[in] prefix {string} Prefix forwarded to `fs.mkdtempSync(...)`.
 * @return {string} Absolute temporary directory path.
 */
export function createTempDir(prefix: string): string {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  saveGlobalConfig(getDefaultConfig(tempDir));
  return tempDir;
}

/**
 * @brief Persists project-local (`.usereq.config`) and global (`~/.config/pi-usereq/config.json`) configs for integration tests.
 * @details Delegates to `saveConfigWithDefaultPruning(projectBase, config)` so non-default directory and static-check overrides persist in `<projectBase>/.usereq.config` and non-default global settings persist in `~/.config/pi-usereq/config.json`, matching runtime persistence. Runtime is O(n) in serialized config size. Side effects include directory creation and file writes or empty local cleanup.
 * @param[in] projectBase {string} Fixture project root anchoring `.usereq.config`.
 * @param[in] config {UseReqConfig} Effective configuration to persist.
 * @return {void} No return value.
 */
export function saveFixtureConfigs(projectBase: string, config: UseReqConfig): void {
  saveConfigWithDefaultPruning(projectBase, config);
}

/**
 * @brief Reads the raw persisted project-local `.usereq.config` JSON.
 * @details Loads `<projectBase>/.usereq.config` without normalization so tests can inspect persisted key order and default-pruned contents exactly as written. Returns `undefined` when the file is absent. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] projectBase {string} Fixture project root anchoring `.usereq.config`.
 * @return {Record<string, unknown> | undefined} Parsed raw local configuration object, or `undefined` when absent.
 */
export function readProjectConfigJson(projectBase: string): Record<string, unknown> | undefined {
  const localPath = getProjectConfigPath(projectBase);
  if (!fs.existsSync(localPath)) {
    return undefined;
  }
  return JSON.parse(fs.readFileSync(localPath, "utf8")) as Record<string, unknown>;
}

/**
 * @brief Reads the raw persisted TypeScript global config JSON.
 * @details Loads `~/.config/pi-usereq/config.json` without normalization so tests can inspect persisted key order and unknown metadata preservation exactly as written. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @return {Record<string, unknown>} Parsed raw global configuration object.
 */
export function readGlobalConfigJson(): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(getGlobalConfigPath(), "utf8")) as Record<string, unknown>;
}

/**
 * @brief Writes one executable shell script for integration tests.
 * @details Creates the parent directory when required, writes UTF-8 content, and marks the file owner-executable. Runtime is O(n) in script size. Side effects include directory creation, file overwrite, and permission changes.
 * @param[in] filePath {string} Absolute destination path for the script.
 * @param[in] content {string} Full script body.
 * @return {string} Absolute script path.
 */
export function writeExecutableScript(filePath: string, content: string): string {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
  fs.chmodSync(filePath, 0o755);
  return filePath;
}

export function initFixtureRepo(options: {
  fixtures?: string[];
  docs?: Record<string, string>;
  staticCheck?: Record<string, StaticCheckLanguageConfig>;
} = {}): { projectBase: string; config: UseReqConfig } {
  const projectBase = createTempDir("pi-usereq-repo-");
  fs.mkdirSync(path.join(projectBase, "src"), { recursive: true });
  fs.mkdirSync(path.join(projectBase, "tests"), { recursive: true });
  fs.mkdirSync(path.join(projectBase, "guidelines"), { recursive: true });
  fs.mkdirSync(path.join(projectBase, ...DEFAULT_DOCS_DIR.split("/")), { recursive: true });

  for (const fixture of options.fixtures ?? getFixtureFiles()) {
    const destination = path.join(projectBase, "src", path.basename(fixture));
    fs.copyFileSync(fixture, destination);
  }

  const docs = options.docs ?? {
    "REQUIREMENTS.md": "# Requirements\n",
    "WORKFLOW.md": "# Workflow\n",
    "REFERENCES.md": "# References\n",
  };
  for (const [name, content] of Object.entries(docs)) {
    fs.writeFileSync(path.join(projectBase, ...DEFAULT_DOCS_DIR.split("/"), name), content, "utf8");
  }

  const gitInit = spawnSync("git", ["init"], { cwd: projectBase, encoding: "utf8" });
  assert.equal(gitInit.status, 0, gitInit.stderr);
  spawnSync("git", ["config", "user.name", "pi-usereq"], { cwd: projectBase, encoding: "utf8" });
  spawnSync("git", ["config", "user.email", "pi-usereq@example.com"], { cwd: projectBase, encoding: "utf8" });
  const config: UseReqConfig = {
    ...getDefaultConfig(projectBase),
    "docs-dir": DEFAULT_DOCS_DIR,
    "tests-dir": "tests",
    "src-dir": ["src"],
    "static-check": options.staticCheck ?? {},
    "enabled-tools": normalizeEnabledPiUsereqTools(undefined),
  };
  saveFixtureConfigs(projectBase, config);
  spawnSync("git", ["add", "."], { cwd: projectBase, encoding: "utf8" });
  const commit = spawnSync("git", ["commit", "-m", "init"], { cwd: projectBase, encoding: "utf8" });
  assert.equal(commit.status, 0, commit.stderr);

  return { projectBase, config };
}
