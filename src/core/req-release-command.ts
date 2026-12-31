/**
 * @file
 * @brief Orchestrates non-agentic `/req-ver`, `/req-chver`, and `/req-release` slash commands and the `req-release` agent tool.
 * @details Resolves the git repository root for the active project base, validates arguments, delegates execution to `src/core/release-manager.ts`, and returns structured results suitable for UI notifications, durable `pi-usereq.command-report` entries, and monolithic agent-tool responses without starting an LLM session or creating a worktree. Runtime is dominated by delegated release-manager git/file operations. Side effects include version-file updates, changelog writes, and git branch/tag/remote operations on mutating actions.
 * @satisfies DES-081, REQ-1134, REQ-1135, REQ-1137, REQ-1138, REQ-1139, REQ-1140, REQ-1141, REQ-1142, REQ-1143, REQ-1145
 */

import { spawnSync } from "node:child_process";
import path from "node:path";
import type { UseReqConfig } from "./config.js";
import {
  ReleaseError,
  parseChverCommandArgs,
  parseReleaseCommandArgs,
  parseVerCommandArgs,
  runChver,
  runRelease,
  runVer,
  type ChverCommandResult,
  type ReleaseCommandResult,
  type ReleaseLevel,
  type VerCommandResult,
} from "./release-manager.js";
import type { ToolResult } from "./tool-runner.js";

/**
 * @brief Fixed slash-command description for `/req-ver`.
 * @satisfies REQ-1143
 */
export const REQ_VER_COMMAND_DESCRIPTION =
  "Verify semantic version consistency across ver_rules files (--verbose, --debug)";

/**
 * @brief Fixed slash-command description for `/req-chver`.
 * @satisfies REQ-1143
 */
export const REQ_CHVER_COMMAND_DESCRIPTION =
  "Update semantic version across ver_rules files (<major.minor.patch>)";

/**
 * @brief Fixed slash-command description for `/req-release`.
 * @satisfies REQ-1143
 */
export const REQ_RELEASE_COMMAND_DESCRIPTION =
  "Run GAlias-compatible release flow (patch|minor|major [dev|--dev|--develop] [--include-patch] | --resume)";

/**
 * @brief Input parameter contract for the configurable `req-release` agent tool.
 * @satisfies REQ-1145
 */
export interface ReqReleaseToolParams {
  action: "ver" | "chver" | "release";
  verbose?: boolean;
  debug?: boolean;
  version?: string;
  level?: ReleaseLevel;
  dev?: boolean;
  include_patch?: boolean;
  resume?: boolean;
}

/**
 * @brief Resolves the absolute git repository toplevel for a project directory.
 * @details Runs `git rev-parse --show-toplevel` from `projectBase` and fails closed with `ReleaseError` when invoked outside a git repository. Runtime is O(1) plus one git subprocess.
 * @param[in] projectBase {string} Project base directory.
 * @return {string} Canonical absolute git repository root.
 * @throws {ReleaseError} Throws when `projectBase` is not inside a git work tree.
 * @satisfies DES-081, REQ-1143
 */
export function resolveReleaseRepoRoot(projectBase: string): string {
  const cwd = path.resolve(projectBase);
  const result = spawnSync("git", ["rev-parse", "--show-toplevel"], {
    cwd,
    encoding: "utf8",
    shell: false,
  });
  if (result.error || result.status !== 0 || !result.stdout.trim()) {
    const detail = result.stderr?.trim() || result.error?.message || "not inside a git repository";
    throw new ReleaseError(`ERROR: Unable to resolve git repository root from ${cwd}: ${detail}`);
  }
  return path.resolve(result.stdout.trim());
}

/**
 * @brief Executes the non-agentic `/req-ver` command for one project base.
 * @details Parses optional `--verbose`/`--debug` flags, resolves the git root, and runs `runVer(...)` without mutating repository state. Runtime is O(F + total_bytes).
 * @param[in] projectBase {string} Project base path.
 * @param[in] config {UseReqConfig} Effective configuration carrying local release keys.
 * @param[in] rawArgs {string} Raw slash-command argument text.
 * @return {VerCommandResult} Detected canonical version and output lines.
 * @throws {ReleaseError | VersionDetectionError} Throws on invalid args or version detection failures.
 * @satisfies DES-081, REQ-1134, REQ-1143
 */
export function executeReqVerCommand(
  projectBase: string,
  config: UseReqConfig,
  rawArgs: string,
): VerCommandResult {
  const options = parseVerCommandArgs(rawArgs);
  const repoRoot = resolveReleaseRepoRoot(projectBase);
  return runVer(repoRoot, config, options);
}

/**
 * @brief Executes the non-agentic `/req-chver` command for one project base.
 * @details Parses the required `<major.minor.patch>` operand, resolves the git root, and delegates to `runChver(...)`. Runtime is O(F + total_bytes). Side effects include rewriting matched version files.
 * @param[in] projectBase {string} Project base path.
 * @param[in] config {UseReqConfig} Effective configuration carrying local release keys.
 * @param[in] rawArgs {string} Raw slash-command argument text.
 * @return {ChverCommandResult} Updated version facts and GAlias-format output.
 * @throws {ReleaseError | VersionDetectionError} Throws on invalid args or version update failures.
 * @satisfies DES-081, REQ-1135, REQ-1143
 */
export function executeReqChverCommand(
  projectBase: string,
  config: UseReqConfig,
  rawArgs: string,
): ChverCommandResult {
  const targetVersion = parseChverCommandArgs(rawArgs);
  const repoRoot = resolveReleaseRepoRoot(projectBase);
  return runChver(repoRoot, config, targetVersion);
}

/**
 * @brief Executes the non-agentic `/req-release` command for one project base.
 * @details Parses release level/flags (`patch|minor|major`, `dev|develop|--dev|--develop`, `--include-patch`, `--resume`), resolves the git root, and runs the full GAlias-compatible release pipeline or `--resume` recovery. Runtime is dominated by git and hook subprocesses.
 * @param[in] projectBase {string} Project base path.
 * @param[in] config {UseReqConfig} Effective configuration carrying local release keys.
 * @param[in] rawArgs {string} Raw slash-command argument text.
 * @return {ReleaseCommandResult} Release outcome facts and formatted log output.
 * @throws {ReleaseError | VersionDetectionError} Throws on invalid args, unmet prerequisites, or hook/git failures.
 * @satisfies DES-081, REQ-1137, REQ-1138, REQ-1139, REQ-1140, REQ-1141, REQ-1142, REQ-1143
 */
export function executeReqReleaseCommand(
  projectBase: string,
  config: UseReqConfig,
  rawArgs: string,
): ReleaseCommandResult {
  const options = parseReleaseCommandArgs(rawArgs);
  const repoRoot = resolveReleaseRepoRoot(projectBase);
  return runRelease(repoRoot, config, options);
}

/**
 * @brief Executes one invocation of the configurable `req-release` agent tool.
 * @details Dispatches `ver`, `chver`, and `release` actions against the resolved git repository root and local `.usereq.conf` release configuration, returning a standard monolithic `ToolResult` (`stdout`, `stderr`, `code`). Never reads `.galias.conf`. Runtime depends on the selected action.
 * @param[in] projectBase {string} Active project base path.
 * @param[in] config {UseReqConfig} Effective configuration carrying local release keys.
 * @param[in] params {ReqReleaseToolParams} Validated tool parameters.
 * @return {ToolResult} Monolithic tool result with exit code `0` on success or `1` on error.
 * @satisfies DES-081, REQ-736, REQ-737, REQ-1145, REQ-1146
 */
export function executeReqReleaseTool(
  projectBase: string,
  config: UseReqConfig,
  params: ReqReleaseToolParams,
): ToolResult {
  try {
    const repoRoot = resolveReleaseRepoRoot(projectBase);
    if (params.action === "ver") {
      const result = runVer(repoRoot, config, {
        verbose: Boolean(params.verbose),
        debug: Boolean(params.debug),
      });
      return { stdout: result.output, stderr: "", code: 0 };
    }
    if (params.action === "chver") {
      if (typeof params.version !== "string" || params.version.trim() === "") {
        throw new ReleaseError("req-release action 'chver' requires 'version' (<major.minor.patch>).");
      }
      const result = runChver(repoRoot, config, params.version);
      return { stdout: result.output, stderr: "", code: 0 };
    }
    if (params.action === "release") {
      const result = runRelease(repoRoot, config, {
        level: params.level,
        dev: Boolean(params.dev),
        includePatch: Boolean(params.include_patch),
        resume: Boolean(params.resume),
      });
      return { stdout: result.output, stderr: "", code: 0 };
    }
    throw new ReleaseError(`Unsupported req-release action: ${String(params.action)}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { stdout: "", stderr: message, code: 1 };
  }
}
