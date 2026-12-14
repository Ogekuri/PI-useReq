/**
 * @file
 * @brief Implements the dedicated non-agentic `/req-renumber` slash-command workflow.
 * @details Deterministically renumbers every requirement ID prefix independently in strict document order inside `<docs-dir>/REQUIREMENTS.md`, atomically rewrites internal cross-references and `@satisfies` tags across `src-dir` and `tests-dir` via single-pass replacement, refreshes `REFERENCES.md`, and creates one guarded commit when `AUTO_GIT_COMMIT=enable` without starting an LLM session or creating a worktree.
 * @satisfies DES-052, REQ-972, REQ-973
 */

import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { UseReqConfig } from "./config.js";
import { ReqError } from "./errors.js";
import { validatePromptGitState } from "./prompt-command-runtime.js";
import { parseSrsDocument, resolveRequirementsDocPath } from "./srs-tools.js";
import { collectSourceFiles, runReferences } from "./tool-runner.js";

/**
 * @brief Declares the fixed slash-command description for `req-renumber`.
 * @satisfies REQ-972
 */
export const REQ_RENUMBER_COMMAND_DESCRIPTION =
  "Deterministically renumber SRS requirement IDs per prefix and sync @satisfies traceability";

/**
 * @brief Declares the fixed git commit message used by `req-renumber`.
 * @satisfies REQ-972
 */
export const REQ_RENUMBER_COMMIT_MESSAGE =
  "docs(renumber): Renumber SRS requirement IDs and sync traceability. [useReq]";

/**
 * @brief Describes the prepared execution facts for one `req-renumber` run.
 * @satisfies REQ-972
 */
export interface ReqRenumberCommandPlan {
  basePath: string;
  gitPath: string;
  requirementsPath: string;
  referencesPath: string;
  commitMessage: string;
}

/**
 * @brief Describes one old-to-new requirement ID mapping entry.
 * @satisfies REQ-972
 */
export interface ReqRenumberMappingEntry {
  oldId: string;
  newId: string;
}

/**
 * @brief Describes the pure renumbering result over `REQUIREMENTS.md` text.
 * @satisfies REQ-972
 */
export interface SrsRenumberResult {
  updatedContent: string;
  mappings: ReqRenumberMappingEntry[];
  changedCount: number;
}

/**
 * @brief Describes the full execution result of one `/req-renumber` command run.
 * @satisfies REQ-972
 */
export interface ReqRenumberCommandExecutionResult {
  requirementsPath: string;
  mappings: ReqRenumberMappingEntry[];
  changedRequirementsCount: number;
  updatedTraceabilityFiles: string[];
  commitMessage: string;
  commitCreated: boolean;
}

const REQ_ID_TOKEN_PATTERN = /\b([A-Z]{2,6}(?:-[A-Z]{2,6})*)-(\d+)\b/g;

function runCapture(command: string[], cwd: string): SpawnSyncReturns<string> {
  return spawnSync(command[0]!, command.slice(1), {
    cwd,
    encoding: "utf8",
  });
}

/**
 * @brief Applies a single-pass collision-free ID substitution map to text.
 * @param[in] text {string} Input text.
 * @param[in] map {ReadonlyMap<string, string>} Old-ID to new-ID map.
 * @return {string} Substituted text.
 * @satisfies REQ-972
 */
export function applySinglePassIdMap(text: string, map: ReadonlyMap<string, string>): string {
  if (map.size === 0) {
    return text;
  }
  return text.replace(REQ_ID_TOKEN_PATTERN, (matched) => map.get(matched) ?? matched);
}

/**
 * @brief Deterministically renumbers every requirement prefix independently in document order.
 * @details Preserves all text, headings, and ordering; rejects duplicate definitions or broken internal cross-references before producing output; and rewrites all ID definitions and internal cross-references in one collision-free pass. Runtime is O(n) in document length.
 * @param[in] content {string} Raw UTF-8 text of `REQUIREMENTS.md`.
 * @return {SrsRenumberResult} Updated SRS text plus ordered old→new ID mapping.
 * @throws {ReqError} Throws when duplicate requirement IDs or broken internal cross-references exist.
 * @satisfies REQ-972
 */
export function renumberSrsContent(content: string): SrsRenumberResult {
  const parsed = parseSrsDocument(content);
  if (parsed.duplicateIds.length > 0) {
    const summary = parsed.duplicateIds.map((dup) => `${dup.id} (L${dup.lines.join(",")})`).join("; ");
    throw new ReqError(`ERROR: Cannot renumber REQUIREMENTS.md with duplicate IDs: ${summary}`, 1);
  }
  const definedPrefixes = new Set(parsed.requirements.map((req) => req.prefix));
  const brokenRefs: string[] = [];
  for (const req of parsed.requirements) {
    for (const refMatch of req.text.matchAll(REQ_ID_TOKEN_PATTERN)) {
      const refId = refMatch[0];
      const refPrefix = refMatch[1] ?? "";
      if (refId !== req.id && definedPrefixes.has(refPrefix) && !parsed.byId.has(refId)) {
        brokenRefs.push(`L${req.line} (${req.id} -> ${refId})`);
      }
    }
  }
  if (brokenRefs.length > 0) {
    throw new ReqError(
      `ERROR: Cannot renumber REQUIREMENTS.md with broken internal cross-references: ${brokenRefs.slice(0, 10).join(", ")}`,
      1,
    );
  }

  const countsByPrefix = new Map<string, number>();
  const widthByPrefix = new Map<string, number>();
  for (const req of parsed.requirements) {
    countsByPrefix.set(req.prefix, (countsByPrefix.get(req.prefix) ?? 0) + 1);
    widthByPrefix.set(req.prefix, Math.max(widthByPrefix.get(req.prefix) ?? 3, req.width));
  }
  for (const [prefix, total] of countsByPrefix.entries()) {
    widthByPrefix.set(prefix, Math.max(widthByPrefix.get(prefix) ?? 3, String(total).length));
  }

  const nextOrdinalByPrefix = new Map<string, number>();
  const idMap = new Map<string, string>();
  const mappings: ReqRenumberMappingEntry[] = [];
  let changedCount = 0;

  for (const req of parsed.requirements) {
    const ordinal = (nextOrdinalByPrefix.get(req.prefix) ?? 0) + 1;
    nextOrdinalByPrefix.set(req.prefix, ordinal);
    const width = widthByPrefix.get(req.prefix) ?? 3;
    const newId = `${req.prefix}-${String(ordinal).padStart(width, "0")}`;
    mappings.push({ oldId: req.id, newId });
    if (newId !== req.id) {
      idMap.set(req.id, newId);
      changedCount += 1;
    }
  }

  const updatedContent = changedCount === 0 ? content : applySinglePassIdMap(content, idMap);
  return { updatedContent, mappings, changedCount };
}

/**
 * @brief Updates `@satisfies` lines in one file using the single-pass renumber map.
 * @param[in] filePath {string} Absolute source or test file path.
 * @param[in] idMap {ReadonlyMap<string, string>} Old-to-new requirement ID map.
 * @return {boolean} `true` when the file content changed and was written to disk.
 * @satisfies REQ-972
 */
function updateSatisfiesTagsInFile(filePath: string, idMap: ReadonlyMap<string, string>): boolean {
  if (idMap.size === 0 || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return false;
  }
  const original = fs.readFileSync(filePath, "utf8");
  if (!original.includes("@satisfies")) {
    return false;
  }
  const lines = original.split("\n");
  let changed = false;
  const updatedLines = lines.map((line) => {
    if (!line.includes("@satisfies")) {
      return line;
    }
    const nextLine = applySinglePassIdMap(line, idMap);
    if (nextLine !== line) {
      changed = true;
    }
    return nextLine;
  });
  if (!changed) {
    return false;
  }
  fs.writeFileSync(filePath, updatedLines.join("\n"), "utf8");
  return true;
}

function collectRenumberTestFiles(rootDir: string): string[] {
  const results: string[] = [];
  const skipDirs = new Set(["fixtures", "fixtures_attended_results", "node_modules", ".git"]);
  const walk = (dirPath: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) {
          walk(path.join(dirPath, entry.name));
        }
      } else if (entry.isFile()) {
        results.push(path.join(dirPath, entry.name));
      }
    }
  };
  if (fs.existsSync(rootDir) && fs.statSync(rootDir).isDirectory()) {
    walk(rootDir);
  }
  return results.sort();
}

/**
 * @brief Prepares the non-agentic `/req-renumber` execution plan.
 * @param[in] projectBase {string} Absolute project base path.
 * @param[in] config {UseReqConfig} Effective configuration.
 * @return {ReqRenumberCommandPlan} Validated execution plan.
 * @throws {ReqError} Throws when git validation fails or `REQUIREMENTS.md` is missing.
 * @satisfies REQ-972
 */
export function prepareReqRenumberCommandExecution(
  projectBase: string,
  config: UseReqConfig,
): ReqRenumberCommandPlan {
  const basePath = path.resolve(projectBase);
  const gitPath = validatePromptGitState(basePath, config);
  const requirementsPath = resolveRequirementsDocPath(basePath, config);
  if (!fs.existsSync(requirementsPath) || !fs.statSync(requirementsPath).isFile()) {
    throw new ReqError(`ERROR: Missing required document ${requirementsPath}.`, 1);
  }
  const docsDir = config["docs-dir"].replace(/[/\\]+$/, "");
  return {
    basePath,
    gitPath,
    requirementsPath,
    referencesPath: path.join(basePath, docsDir, "REFERENCES.md"),
    commitMessage: REQ_RENUMBER_COMMIT_MESSAGE,
  };
}

/**
 * @brief Executes the deterministic `/req-renumber` workflow and commits when `AUTO_GIT_COMMIT=enable`.
 * @param[in] plan {ReqRenumberCommandPlan} Prepared execution plan.
 * @param[in] config {UseReqConfig} Effective configuration.
 * @return {ReqRenumberCommandExecutionResult} Renumbering counts, synced files, and commit outcome.
 * @throws {ReqError} Throws on duplicate IDs, broken references, or git failure.
 * @satisfies REQ-972
 */
export function executeReqRenumberCommandExecution(
  plan: ReqRenumberCommandPlan,
  config: UseReqConfig,
): ReqRenumberCommandExecutionResult {
  const originalSrs = fs.readFileSync(plan.requirementsPath, "utf8");
  const renumbered = renumberSrsContent(originalSrs);
  if (renumbered.changedCount === 0) {
    return {
      requirementsPath: plan.requirementsPath,
      mappings: renumbered.mappings,
      changedRequirementsCount: 0,
      updatedTraceabilityFiles: [],
      commitMessage: plan.commitMessage,
      commitCreated: false,
    };
  }

  const idMap = new Map<string, string>();
  for (const entry of renumbered.mappings) {
    if (entry.oldId !== entry.newId) {
      idMap.set(entry.oldId, entry.newId);
    }
  }

  fs.writeFileSync(plan.requirementsPath, renumbered.updatedContent, "utf8");

  const updatedTraceabilityFiles: string[] = [];
  let srcFiles: string[] = [];
  try {
    srcFiles = collectSourceFiles(config["src-dir"], plan.basePath);
  } catch {
    srcFiles = [];
  }
  const testsRoot = path.join(plan.basePath, config["tests-dir"].replace(/[/\\]+$/, ""));
  const candidateFiles = [...new Set([...srcFiles, ...collectRenumberTestFiles(testsRoot)])];
  for (const candidate of candidateFiles) {
    if (updateSatisfiesTagsInFile(candidate, idMap)) {
      updatedTraceabilityFiles.push(path.relative(plan.basePath, candidate).split(path.sep).join("/"));
    }
  }

  if (fs.existsSync(plan.referencesPath)) {
    runReferences(plan.basePath, config);
  }

  let commitCreated = false;
  if (config.AUTO_GIT_COMMIT === "enable") {
    const filesToStage = [
      plan.requirementsPath,
      ...updatedTraceabilityFiles.map((relPath) => path.resolve(plan.basePath, relPath)),
    ];
    if (fs.existsSync(plan.referencesPath)) {
      filesToStage.push(plan.referencesPath);
    }
    const relTargets = filesToStage.map((absPath) => {
      const rel = path.relative(plan.gitPath, absPath);
      return rel !== "" && !rel.startsWith("..") && !path.isAbsolute(rel)
        ? rel.split(path.sep).join("/")
        : absPath;
    });
    const addResult = runCapture(["git", "add", "--", ...relTargets], plan.gitPath);
    if (addResult.error || addResult.status !== 0) {
      throw new ReqError(`ERROR: git add failed during req-renumber: ${addResult.stderr.trim() || "unknown error"}`, 1);
    }
    const diffResult = runCapture(["git", "diff", "--cached", "--quiet", "--", ...relTargets], plan.gitPath);
    if (diffResult.status === 1) {
      const commitResult = runCapture(["git", "commit", "-m", plan.commitMessage], plan.gitPath);
      if (commitResult.error || commitResult.status !== 0) {
        throw new ReqError(`ERROR: git commit failed during req-renumber: ${commitResult.stderr.trim() || "unknown error"}`, 1);
      }
      commitCreated = true;
    }
  }

  return {
    requirementsPath: plan.requirementsPath,
    mappings: renumbered.mappings,
    changedRequirementsCount: renumbered.changedCount,
    updatedTraceabilityFiles,
    commitMessage: plan.commitMessage,
    commitCreated,
  };
}
