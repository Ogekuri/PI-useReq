/**
 * @file
 * @brief Resolves installation-owned bundled resource locations.
 * @details Encapsulates installation-path discovery, bundled-resource validation, prompt enumeration, prompt loading, and bundled instruction loading directly from the installed extension payload. Runtime is proportional to directory-entry enumeration and resource file size. Side effects are limited to filesystem reads.
 */

import fs from "node:fs";
import path from "node:path";
import { getInstallationPath, RESOURCE_ROOT_DIRNAME } from "./path-context.js";

/**
 * @brief Resolves the bundled resource directory inside the installed extension payload.
 * @details Joins the installation path with `resources`, producing the immutable source tree used for prompt, template, and guideline access during runtime. Time complexity is O(1). No I/O side effects occur.
 * @return {string} Absolute bundled resource root path.
 */
export function getBundledResourceRoot(): string {
  return path.join(getInstallationPath(), RESOURCE_ROOT_DIRNAME);
}

/**
 * @brief Validates that installed bundled resources are accessible.
 * @details Verifies that the installation-owned resource root plus `prompts`, `instructions`, `templates`, and `guidelines` directories exist before prompt or tool execution. Runtime is O(1) plus bounded filesystem metadata checks. Side effects are limited to filesystem reads.
 * @return {string} Absolute bundled resource root path.
 * @throws {Error} Propagates a deterministic error when required installed resource directories are missing.
 */
export function ensureBundledResourcesAccessible(): string {
  const resourceRoot = getBundledResourceRoot();
  if (!fs.existsSync(resourceRoot) || !fs.statSync(resourceRoot).isDirectory()) {
    throw new Error(`Missing bundled resources at ${resourceRoot}`);
  }
  for (const requiredDirectoryName of ["prompts", "instructions", "templates", "guidelines"]) {
    const requiredDirectoryPath = path.join(resourceRoot, requiredDirectoryName);
    if (!fs.existsSync(requiredDirectoryPath) || !fs.statSync(requiredDirectoryPath).isDirectory()) {
      throw new Error(`Missing bundled resource directory at ${requiredDirectoryPath}`);
    }
  }
  return resourceRoot;
}

/**
 * @brief Reads one bundled markdown resource by logical name and directory.
 * @details Resolves the installed markdown file under the requested bundled resource directory, validates resource accessibility, and loads the file as UTF-8 text. Time complexity is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] directoryName {"prompts" | "instructions"} Installation-owned markdown resource directory.
 * @param[in] resourceName {string} Resource identifier without the `.md` suffix.
 * @return {string} Raw bundled markdown content.
 * @throws {Error} Propagates `fs.readFileSync` errors when the resource file is missing or unreadable.
 */
function readBundledMarkdownResource(
  directoryName: "prompts" | "instructions",
  resourceName: string,
): string {
  const filePath = path.join(ensureBundledResourcesAccessible(), directoryName, `${resourceName}.md`);
  return fs.readFileSync(filePath, "utf8");
}

/**
 * @brief Reads one bundled markdown prompt by logical prompt name.
 * @details Resolves the prompt file under the installation-owned `resources/prompts` directory, validates resource accessibility, and loads it as UTF-8 text. Time complexity is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] promptName {string} Prompt identifier without the `.md` suffix.
 * @return {string} Raw prompt markdown content.
 * @throws {Error} Propagates `fs.readFileSync` errors when the prompt file is missing or unreadable.
 */
export function readBundledPrompt(promptName: string): string {
  return readBundledMarkdownResource("prompts", promptName);
}

/**
 * @brief Reads one bundled markdown instruction by logical instruction name.
 * @details Resolves the instruction file under the installation-owned `resources/instructions` directory, validates resource accessibility, and loads it as UTF-8 text. Time complexity is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] instructionName {string} Instruction identifier without the `.md` suffix.
 * @return {string} Raw instruction markdown content.
 * @throws {Error} Propagates `fs.readFileSync` errors when the instruction file is missing or unreadable.
 */
export function readBundledInstruction(instructionName: string): string {
  return readBundledMarkdownResource("instructions", instructionName);
}

/**
 * @brief Lists bundled prompt identifiers available in the installed extension payload.
 * @details Scans the installation-owned prompt directory, keeps visible markdown files only, strips the `.md` suffix, and returns a lexicographically sorted list. Time complexity is O(n log n). Side effects are limited to filesystem reads.
 * @return {string[]} Sorted prompt names without file extensions.
 */
export function listBundledPromptNames(): string[] {
  return fs
    .readdirSync(path.join(ensureBundledResourcesAccessible(), "prompts"), { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && !entry.name.startsWith("."))
    .map((entry) => entry.name.slice(0, -3))
    .sort((left, right) => left.localeCompare(right));
}

/**
 * @brief Minimal installed prompt-contract manifest metadata consumed at runtime.
 * @satisfies REQ-213, REQ-678, REQ-981
 */
export interface InstalledPromptsContractSummary {
  schemaVersion: number;
  promptVersion: string;
  capabilities: string[];
  workflows?: Array<{
    name: string;
    resultFields?: string[];
    allowedNext?: string[];
    writes?: string;
    tools?: string[];
  }>;
}

/**
 * @brief Reads the installed `pi-prompts-contract.json` manifest when present under bundled resources.
 * @details Returns `undefined` cleanly when the manifest is absent or unreadable (legacy `v0.16.1` installs without a contract manifest). Runtime is O(n) in manifest size. Side effects: read-only filesystem access.
 * @param[in] resourceRoot {string | undefined} Optional resource root override.
 * @return {InstalledPromptsContractSummary | undefined} Parsed contract summary or `undefined`.
 * @satisfies REQ-213, REQ-678, REQ-981
 */
export function readInstalledPromptsContractManifest(
  resourceRoot: string = getBundledResourceRoot(),
): InstalledPromptsContractSummary | undefined {
  const manifestPath = path.join(resourceRoot, "pi-prompts-contract.json");
  if (!fs.existsSync(manifestPath)) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Partial<InstalledPromptsContractSummary>;
    if (
      typeof parsed !== "object"
      || parsed === null
      || parsed.schemaVersion !== 1
      || typeof parsed.promptVersion !== "string"
      || !Array.isArray(parsed.capabilities)
    ) {
      return undefined;
    }
    return {
      schemaVersion: parsed.schemaVersion,
      promptVersion: parsed.promptVersion,
      capabilities: parsed.capabilities.filter((cap): cap is string => typeof cap === "string"),
      workflows: Array.isArray(parsed.workflows) ? parsed.workflows : undefined,
    };
  } catch {
    return undefined;
  }
}

/**
 * @brief Tests whether the installed prompt pack declares a specific protocol capability.
 * @details Checks `capabilities` in `src/resources/pi-prompts-contract.json` when installed, returning `false` on legacy installs without a contract manifest. Runtime is O(n) in manifest size.
 * @param[in] capability {string} Capability identifier such as `result@1` or `host-commit@1`.
 * @param[in] resourceRoot {string | undefined} Optional resource root override.
 * @return {boolean} `true` when the installed contract manifest declares `capability`.
 * @satisfies REQ-213, REQ-678, REQ-981
 */
export function hasInstalledPromptCapability(
  capability: string,
  resourceRoot?: string,
): boolean {
  const manifest = readInstalledPromptsContractManifest(resourceRoot);
  return manifest !== undefined && manifest.capabilities.includes(capability);
}
