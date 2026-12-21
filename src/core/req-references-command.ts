/**
 * @file
 * @brief Implements the specialized `req-references` slash-command workflow.
 * @details Performs slash-command-owned git validation reuse, reference-file generation, targeted staging, fixed-message commit creation, and post-commit cleanliness verification without creating a worktree or starting an LLM session. Runtime is dominated by git subprocess execution plus source-summary generation and one documentation write. Side effects include filesystem writes and git index/history mutation.
 */

import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { UseReqConfig } from "./config.js";
import { ReqError } from "./errors.js";
import { validatePromptGitState } from "./prompt-command-runtime.js";
import { hasAnalyzableSourceFiles, writeNoSourcePlaceholderDocument } from "./source-presence.js";
import { runReferences } from "./tool-runner.js";

/**
 * @brief Declares the fixed slash-command description for `req-references`.
 * @details Preserves the legacy human-facing command label while the runtime implementation no longer depends on a bundled prompt Markdown file. Access complexity is O(1).
 */
export const REQ_REFERENCES_COMMAND_DESCRIPTION = "Write a REFERENCES.md using the project's source code";

/**
 * @brief Declares the fixed git commit message used by `req-references`.
 * @details Keeps the commit payload deterministic so downstream tooling and tests can assert the exact commit contract without parsing prompt templates. Access complexity is O(1).
 */
export const REQ_REFERENCES_COMMIT_MESSAGE = "docs(references): Update REFERENCES.md document. [useReq]";

/**
 * @brief Describes the prepared execution facts for one `req-references` run.
 * @details Stores the validated project base, resolved git root, target references path, and fixed commit message needed by the specialized direct-write workflow. The interface is compile-time only and introduces no runtime cost.
 */
export interface ReqReferencesCommandPlan {
  basePath: string;
  gitPath: string;
  referencesPath: string;
  commitMessage: string;
}

/**
 * @brief Describes the per-operation outcome facts of one completed `req-references` run.
 * @details Reports whether the regenerated `REFERENCES.md` content differs from the pre-run file and whether the guarded commit created a commit or was skipped, so the extension command handler can emit notifications that conform to the operations actually performed regardless of the update and commit outcomes. The interface is compile-time only and introduces no runtime cost.
 * @satisfies REQ-436
 */
export interface ReqReferencesCommandExecutionResult {
  /** Absolute path of the regenerated `REFERENCES.md` document. */
  referencesPath: string;
  /** `true` when the regenerated content differs from the pre-run file content or the file was absent. */
  referencesChanged: boolean;
  /** Fixed commit message that a created commit carries. */
  commitMessage: string;
  /** `true` when the guarded commit created a commit; `false` when it was skipped because content matched `HEAD`. */
  commitCreated: boolean;
}

/**
 * @brief Executes one synchronous subprocess and captures UTF-8 output.
 * @details Delegates to `spawnSync(...)`, preserves the supplied working directory, and returns the raw result so callers can interpret git exit status plus diagnostics deterministically. Runtime is dominated by external process execution. Side effects include subprocess creation.
 * @param[in] command {string[]} Executable plus argument vector.
 * @param[in] cwd {string} Working directory for the subprocess.
 * @return {SpawnSyncReturns<string>} Captured subprocess result with UTF-8 stdout and stderr.
 */
function runCapture(command: string[], cwd: string): SpawnSyncReturns<string> {
  return spawnSync(command[0]!, command.slice(1), {
    cwd,
    encoding: "utf8",
  });
}

/**
 * @brief Builds the set of git-status path prefixes ignored for cleanliness checks.
 * @details Reuses the configured prompt log directory exception already honored by prompt-command git validation so extension-owned debug artifacts do not block `req-references` execution or post-commit cleanliness verification. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] gitRoot {string} Absolute git root path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {Set<string>} Slash-normalized relative path prefixes ignored during git-status evaluation.
 */
function buildIgnoredGitStatusPaths(
  projectBase: string,
  gitRoot: string,
  config: UseReqConfig,
): Set<string> {
  const ignoredStatusPathPrefixes = new Set<string>();
  const configuredLogPath = path.isAbsolute(config.DEBUG_PROMPTS_LOG_PATH)
    ? path.normalize(config.DEBUG_PROMPTS_LOG_PATH)
    : path.resolve(projectBase, config.DEBUG_PROMPTS_LOG_PATH);
  const relativeLogPath = path.relative(gitRoot, configuredLogPath);
  if (relativeLogPath !== "" && !relativeLogPath.startsWith("..") && !path.isAbsolute(relativeLogPath)) {
    ignoredStatusPathPrefixes.add(relativeLogPath.split(path.sep).join("/"));
  }
  return ignoredStatusPathPrefixes;
}

/**
 * @brief Lists residual git-status rows after ignored extension-owned paths are filtered out.
 * @details Executes `git status --porcelain`, drops the configured prompt log directory contents when present inside the active repository, and returns all remaining staged or unstaged rows used for post-commit cleanliness verification. Runtime is dominated by one git subprocess plus O(n) parsing in status-line count. Side effects include subprocess creation.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] gitRoot {string} Absolute git root path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {string[]} Residual status rows after ignored paths are removed.
 * @throws {ReqError} Throws when git status cannot be inspected.
 */
function listResidualGitStatusLines(
  projectBase: string,
  gitRoot: string,
  config: UseReqConfig,
): string[] {
  const statusResult = runCapture(["git", "status", "--porcelain"], gitRoot);
  if (statusResult.error || statusResult.status !== 0) {
    throw new ReqError("ERROR: Unable to inspect git repository cleanliness after req-references commit.", 1);
  }
  const ignoredStatusPathPrefixes = buildIgnoredGitStatusPaths(projectBase, gitRoot, config);
  return statusResult.stdout
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter((line) => line !== "")
    .filter((line) => {
      const statusPath = (line.slice(3).split(" -> ").at(-1)?.split(path.sep).join("/") ?? "").replace(/\/+$/u, "");
      return ![...ignoredStatusPathPrefixes].some(
        (prefix) => statusPath === prefix || statusPath.startsWith(`${prefix}/`),
      );
    });
}

/**
 * @brief Converts one absolute repository path into the preferred git-add target syntax.
 * @details Emits a slash-normalized relative path when the target is inside the git root and falls back to the absolute path otherwise, preserving deterministic add semantics across nested project-base layouts. Runtime is O(p) in path length. No external state is mutated.
 * @param[in] gitRoot {string} Absolute git root path.
 * @param[in] absolutePath {string} Absolute path to stage.
 * @return {string} Relative or absolute git-add target path.
 */
function getGitAddTargetPath(gitRoot: string, absolutePath: string): string {
  const relativePath = path.relative(gitRoot, absolutePath);
  if (relativePath === "" || relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    return absolutePath;
  }
  return relativePath.split(path.sep).join("/");
}

/**
 * @brief Detects whether the git index holds staged differences for the given target paths.
 * @details Executes `git diff --cached --quiet -- <paths>`; exit code `1` signals at least one staged difference, exit code `0` signals no staged difference for the target paths, and any other status or spawn failure is converted into a deterministic `ReqError`. Runtime is dominated by one git subprocess. Side effects include subprocess creation. No index or worktree mutation occurs.
 * @param[in] gitRoot {string} Absolute git root path.
 * @param[in] targetPaths {string[]} Git-add target paths inspected in the cached index.
 * @return {boolean} `true` when at least one staged difference exists for the target paths.
 * @throws {ReqError} Throws when staged-difference inspection fails.
 * @satisfies REQ-357
 */
function hasStagedChangesForPaths(gitRoot: string, targetPaths: string[]): boolean {
  const diffResult = runCapture(["git", "diff", "--cached", "--quiet", "--", ...targetPaths], gitRoot);
  if (diffResult.error || diffResult.status === null || diffResult.status < 0 || diffResult.status > 1) {
    throw new ReqError("ERROR: Unable to inspect staged changes before git commit.", 1);
  }
  return diffResult.status === 1;
}

/**
 * @brief Executes one guarded `git commit` invocation for the staged target paths.
 * @details Runs a staged-changes precheck against the cached index and returns `false` without creating a commit when no staged difference exists for the target paths, preventing empty-commit failures such as `nothing to commit, working tree clean`. When a staged difference exists, delegates to `git commit -m <commitMessage>`, converts any non-zero result into a deterministic `ReqError`, and returns `true`. Runtime is dominated by up to two git subprocesses. Side effects include subprocess creation and conditional commit creation.
 * @param[in] gitRoot {string} Absolute git root path.
 * @param[in] targetPaths {string[]} Git-add target paths inspected by the staged-changes precheck.
 * @param[in] commitMessage {string} Commit message used when a staged difference exists.
 * @return {boolean} `true` when the commit was created; `false` when it was skipped because the cached index held no staged difference for the target paths.
 * @throws {ReqError} Throws when staged-difference inspection or commit creation fails.
 * @satisfies REQ-357, REQ-358
 */
function runGuardedGitCommit(gitRoot: string, targetPaths: string[], commitMessage: string): boolean {
  if (!hasStagedChangesForPaths(gitRoot, targetPaths)) {
    return false;
  }
  const commitResult = runCapture(["git", "commit", "-m", commitMessage], gitRoot);
  if (commitResult.error || commitResult.status !== 0) {
    const diagnostic = commitResult.stderr.trim()
      || commitResult.stdout.trim()
      || commitResult.error?.message
      || "unknown error";
    throw new ReqError(`ERROR: git commit failed: ${diagnostic}`, 1);
  }
  return true;
}

/**
 * @brief Prepares the specialized `req-references` execution plan.
 * @details Reuses slash-command-owned git validation, resolves the configured references document path, and returns the fixed commit metadata consumed by the direct-write workflow. Runtime is dominated by git validation subprocesses. Side effects include subprocess creation delegated through `validatePromptGitState(...)`.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {ReqReferencesCommandPlan} Prepared execution plan for direct references regeneration.
 * @throws {ReqError} Throws when git validation fails.
 * @satisfies REQ-200, REQ-299
 */
export function prepareReqReferencesCommandExecution(
  projectBase: string,
  config: UseReqConfig,
): ReqReferencesCommandPlan {
  const basePath = path.resolve(projectBase);
  const gitPath = validatePromptGitState(basePath, config);
  const docsDir = config["docs-dir"].replace(/[/\\]+$/, "");
  return {
    basePath,
    gitPath,
    referencesPath: path.join(basePath, docsDir, "REFERENCES.md"),
    commitMessage: REQ_REFERENCES_COMMIT_MESSAGE,
  };
}

/**
 * @brief Executes the specialized `req-references` direct-write workflow and reports per-operation outcome facts.
 * @details Snapshots the pre-run `REFERENCES.md` content, inspects the configured `src-dir` git file inventory, then either regenerates the document through the same source-summary path used by the `req-references` tool or writes the documented no-source placeholder payload when no supported source file exists, compares the produced content against the pre-run snapshot, stages only the target file, creates the fixed-message commit through the guarded commit helper whenever a staged difference exists, verifies that no residual git-status rows remain after ignored extension-owned debug artifacts are filtered out, and returns whether the references content changed and whether the commit was created or skipped so callers can emit outcome-conformant notifications. Runtime is dominated by source-inventory probing plus summary generation and two to four git subprocesses. Side effects include documentation writes, index mutation, conditional commit creation, and subprocess creation.
 * @param[in] plan {ReqReferencesCommandPlan} Prepared direct-write execution plan.
 * @param[in] config {UseReqConfig} Effective project configuration.
 * @return {ReqReferencesCommandExecutionResult} Per-operation outcome facts including `referencesChanged` and `commitCreated`.
 * @throws {ReqError} Throws when source-inventory probing, reference generation, placeholder writing, post-run content readback, staging, guarded commit creation, or cleanliness verification fails.
 * @satisfies REQ-300, REQ-301, REQ-302, REQ-303, REQ-357, REQ-358, REQ-436, REQ-620
 */
export function executeReqReferencesCommandExecution(
  plan: ReqReferencesCommandPlan,
  config: UseReqConfig,
): ReqReferencesCommandExecutionResult {
  let previousReferencesContent: string | undefined;
  try {
    previousReferencesContent = fs.readFileSync(plan.referencesPath, "utf8");
  } catch {
    previousReferencesContent = undefined;
  }
  if (hasAnalyzableSourceFiles(plan.basePath, config)) {
    runReferences(plan.basePath, config);
  } else {
    writeNoSourcePlaceholderDocument(plan.basePath, config, "REFERENCES.md");
  }
  let regeneratedReferencesContent: string | undefined;
  try {
    regeneratedReferencesContent = fs.readFileSync(plan.referencesPath, "utf8");
  } catch {
    regeneratedReferencesContent = undefined;
  }
  if (regeneratedReferencesContent === undefined) {
    throw new ReqError(`ERROR: Unable to read the regenerated REFERENCES.md document at ${plan.referencesPath}.`, 1);
  }
  const referencesChanged = regeneratedReferencesContent !== previousReferencesContent;
  if (config.AUTO_GIT_COMMIT === "disable") {
    return {
      referencesPath: plan.referencesPath,
      referencesChanged,
      commitMessage: plan.commitMessage,
      commitCreated: false,
    };
  }
  const addTargetPath = getGitAddTargetPath(plan.gitPath, plan.referencesPath);
  const addResult = runCapture(["git", "add", "--", addTargetPath], plan.gitPath);
  if (addResult.error || addResult.status !== 0) {
    const diagnostic = addResult.stderr.trim() || addResult.error?.message || "unknown error";
    throw new ReqError(`ERROR: git add failed for ${addTargetPath}: ${diagnostic}`, 1);
  }
  const commitCreated = runGuardedGitCommit(plan.gitPath, [addTargetPath], plan.commitMessage);
  const residualStatusLines = listResidualGitStatusLines(plan.basePath, plan.gitPath, config);
  if (residualStatusLines.length > 0) {
    throw new ReqError("ERROR: Git repository is not clean after req-references commit.", 1);
  }
  return {
    referencesPath: plan.referencesPath,
    referencesChanged,
    commitMessage: plan.commitMessage,
    commitCreated,
  };
}
