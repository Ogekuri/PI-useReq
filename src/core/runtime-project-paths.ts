/**
 * @file
 * @brief Derives runtime-only repository facts.
 * @details Centralizes git-repository probing, repository-root resolution, and active-branch lookup for extension status, tool execution, and CLI flows. Runtime is dominated by git subprocess execution plus path normalization. Side effects are limited to subprocess spawning.
 */

import path from "node:path";
import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { ReqError } from "./errors.js";
import { isSameOrAncestorPath } from "./path-context.js";

/**
 * @brief Executes one git subprocess and captures UTF-8 output.
 * @details Delegates to `spawnSync`, keeps execution synchronous for deterministic command flows, and supports an optional working directory. Runtime is dominated by the spawned git process. Side effects include subprocess creation.
 * @param[in] command {string[]} Git executable plus argument vector.
 * @param[in] cwd {string | undefined} Optional working directory.
 * @return {SpawnSyncReturns<string>} Captured subprocess result with UTF-8 stdout and stderr.
 */
function runGitCapture(command: string[], cwd?: string): SpawnSyncReturns<string> {
  return spawnSync(command[0]!, command.slice(1), {
    cwd,
    encoding: "utf8",
  });
}

/**
 * @brief Tests whether one path is inside a git work tree.
 * @details Executes `git rev-parse --is-inside-work-tree` in the supplied directory and returns `true` only for a successful literal `true` response. Runtime is dominated by git execution. Side effects include subprocess creation.
 * @param[in] targetPath {string} Directory to probe.
 * @return {boolean} `true` when the directory belongs to a git work tree.
 * @satisfies REQ-145
 */
export function isInsideGitRepo(targetPath: string): boolean {
  const result = runGitCapture(["git", "rev-parse", "--is-inside-work-tree"], targetPath);
  return result.status === 0 && result.stdout.trim() === "true";
}

/**
 * @brief Resolves the repository root for one path inside a git work tree.
 * @details Executes `git rev-parse --show-toplevel`, normalizes the result to an absolute path, and rejects non-repository paths with `ReqError`. Runtime is dominated by git execution. Side effects include subprocess creation.
 * @param[in] targetPath {string} Directory inside the target repository.
 * @return {string} Absolute repository-root path.
 * @throws {ReqError} Throws when the path is not inside a git repository.
 * @satisfies REQ-145
 */
export function resolveGitRoot(targetPath: string): string {
  const result = runGitCapture(["git", "rev-parse", "--show-toplevel"], targetPath);
  if (result.error || result.status !== 0) {
    throw new ReqError(`Error: '${targetPath}' is not inside a git repository.`, 3);
  }
  return path.resolve(result.stdout.trim());
}

/**
 * @brief Resolves the runtime git root for one execution path.
 * @details Returns `undefined` when the path is outside a git repository. Otherwise resolves the repository root and rejects roots that are not identical to or ancestors of the execution path. Runtime is dominated by git execution. Side effects include subprocess creation.
 * @param[in] executionPath {string} Runtime execution path.
 * @return {string | undefined} Absolute repository-root path or `undefined` when unavailable.
 * @satisfies REQ-105, REQ-145
 */
export function resolveRuntimeGitPath(executionPath: string): string | undefined {
  const normalizedExecutionPath = path.resolve(executionPath);
  if (!isInsideGitRepo(normalizedExecutionPath)) {
    return undefined;
  }
  const gitRoot = resolveGitRoot(normalizedExecutionPath);
  return isSameOrAncestorPath(gitRoot, normalizedExecutionPath) ? gitRoot : undefined;
}

/**
 * @brief Stores the bounded TTL for cached runtime git branch lookups.
 * @details Prevents high-frequency status-bar hooks such as `message_update` from spawning repeated synchronous git subprocesses per streaming token while keeping branch switches fresh. Access complexity is O(1).
 * @satisfies REQ-961
 */
const GIT_BRANCH_CACHE_TTL_MS = 2000;

interface CachedGitBranchEntry {
  branchName: string;
  expiresAt: number;
}

const gitBranchCache = new Map<string, CachedGitBranchEntry>();

/**
 * @brief Clears cached runtime git branch entries for one path or all paths.
 * @details Allows lifecycle boundaries and tests to force an immediate fresh git branch probe after branch switches or worktree transitions. Runtime is O(1) for targeted invalidation or O(n) for full clear.
 * @param[in] executionPath {string | undefined} Optional execution path to invalidate; clears all entries when omitted.
 * @return {void} No return value.
 * @satisfies REQ-961
 */
export function invalidateRuntimeGitBranchCache(executionPath?: string): void {
  if (executionPath === undefined) {
    gitBranchCache.clear();
    return;
  }
  gitBranchCache.delete(path.resolve(executionPath));
}

/**
 * @brief Resolves the active branch name for one runtime execution path.
 * @details Serves fresh cached branch names per normalized `executionPath` within the bounded TTL so high-frequency streaming hooks avoid repeated synchronous git spawns; on cache miss, resolves the enclosing git work tree, reads `git branch --show-current`, falls back to `unknown`, and caches the result. Runtime is O(1) on cache hit; dominated by git execution on miss.
 * @param[in] executionPath {string} Runtime execution path.
 * @return {string} Active branch name or `unknown` when unavailable.
 * @satisfies REQ-121, REQ-283, REQ-961
 */
export function resolveRuntimeGitBranchName(executionPath: string): string {
  const normalizedPath = path.resolve(executionPath);
  const now = Date.now();
  const cached = gitBranchCache.get(normalizedPath);
  if (cached && now < cached.expiresAt) {
    return cached.branchName;
  }
  const gitRoot = resolveRuntimeGitPath(normalizedPath);
  let branchName = "unknown";
  if (gitRoot) {
    const result = runGitCapture(["git", "branch", "--show-current"], gitRoot);
    if (!result.error && result.status === 0) {
      const trimmed = result.stdout.trim();
      branchName = trimmed === "" ? "unknown" : trimmed;
    }
  }
  if (gitBranchCache.size >= 64) {
    gitBranchCache.clear();
  }
  gitBranchCache.set(normalizedPath, { branchName, expiresAt: now + GIT_BRANCH_CACHE_TTL_MS });
  return branchName;
}


