/**
 * @file
 * @brief Loads and validates the bundled external static-check default configuration resource.
 * @details Encapsulates the bootstrap-time load of the distributed `static-check-default-config.json` resource, its strict structural validation, and the process-wide accessor that feeds every default static-check language and checker-entry consumer. Module initialization executes exactly one filesystem read plus one JSON parse; the loaded payload is immutable thereafter and every default-config management logic (`normalizeStaticCheckConfig`, `resetStaticCheckConfig`, serialization, and dispatch seeding) derives from it. Side effects are limited to one filesystem read during module bootstrap.
 * @satisfies REQ-927, REQ-928, REQ-929
 */

import fs from "node:fs";
import path from "node:path";
import type { StaticCheckEntry } from "./config.js";
import { ReqError } from "./errors.js";
import { getInstallationPath, RESOURCE_ROOT_DIRNAME } from "./path-context.js";

/**
 * @brief Defines the distributed external static-check default configuration filename.
 * @details The file ships with the application sources under `src/resources/`, installs under `<installation-path>/resources/`, and holds the canonical default static-check language inventory plus every default per-language checker entry. Access complexity is O(1).
 * @satisfies REQ-927
 */
export const STATIC_CHECK_DEFAULT_CONFIG_FILENAME = "static-check-default-config.json";

/**
 * @brief Describes the validated static-check default configuration payload.
 * @details `languages` lists every supported static-check language exactly once in canonical order; `checkers` maps a subset of those languages to their ordered default checker entries, and languages absent from the map default to empty checker lists.
 */
export interface StaticCheckDefaultConfig {
  /** Canonical static-check language inventory in documented order; unique, non-empty names. */
  languages: readonly string[];
  /** Default ordered checker entries per language key; keys are always members of `languages`. */
  checkers: Record<string, StaticCheckEntry[]>;
}

/**
 * @brief Resolves the bundled external static-check default configuration file path.
 * @details Joins the installation path with the bundled resources directory name and `STATIC_CHECK_DEFAULT_CONFIG_FILENAME`, producing the installation-owned resource location read at module bootstrap. Runtime is O(1). No external state is mutated.
 * @return {string} Absolute bundled `static-check-default-config.json` path.
 * @satisfies REQ-927, REQ-928
 */
export function resolveStaticCheckDefaultConfigPath(): string {
  return path.join(getInstallationPath(), RESOURCE_ROOT_DIRNAME, STATIC_CHECK_DEFAULT_CONFIG_FILENAME);
}

/**
 * @brief Reads and parses the bundled external static-check default configuration file.
 * @details Reads the file as UTF-8 JSON and returns the parsed payload. Any filesystem failure or JSON syntax error raises a deterministic `ReqError` naming the exact file path with exit code `11`. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] filePath {string} Absolute bundled `static-check-default-config.json` path.
 * @return {unknown} Parsed JSON payload.
 * @throws {ReqError} Throws with exit code `11` and message `Error: missing <filePath>` when the file is absent or unreadable, and `Error: invalid <filePath>` when the payload is not valid JSON.
 * @satisfies REQ-928, REQ-929
 */
function readStaticCheckDefaultConfigPayload(filePath: string): unknown {
  let raw: string;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch {
    throw new ReqError(`Error: missing ${filePath}`, 11);
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
}

/**
 * @brief Validates one shipped static-check checker entry record.
 * @details Accepts only non-array object records with a non-empty string `module`, an optional non-empty string `cmd`, an optional string-array `params`, optional string-array `config-scan-args` and `config-fallback-args`, and optional boolean `scan-by-dir`, `scan-by-crate`, and `scan-by-config` flags; unknown keys are ignored and known optional fields are copied verbatim into a fresh `StaticCheckEntry`. Runtime is O(p) in parameter count. No external state is mutated.
 * @param[in] entry {unknown} Candidate checker entry record.
 * @param[in] filePath {string} Bundled configuration file path used in failure diagnostics.
 * @return {StaticCheckEntry} Validated checker entry clone.
 * @throws {ReqError} Throws with exit code `11` and message `Error: invalid <filePath>` when the record shape violates the accepted schema.
 * @satisfies REQ-929, REQ-930, REQ-933
 */
function parseStaticCheckDefaultEntry(entry: unknown, filePath: string): StaticCheckEntry {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
  const record = entry as Record<string, unknown>;
  const module = record.module;
  const cmd = record.cmd;
  const params = record.params;
  if (typeof module !== "string" || module.trim().length === 0) {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
  if (cmd !== undefined && (typeof cmd !== "string" || cmd.trim().length === 0)) {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
  if (params !== undefined && (!Array.isArray(params) || params.some((value) => typeof value !== "string"))) {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
  const configScanArgs = record["config-scan-args"];
  if (
    configScanArgs !== undefined
    && (!Array.isArray(configScanArgs) || configScanArgs.some((value) => typeof value !== "string"))
  ) {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
  const configFallbackArgs = record["config-fallback-args"];
  if (
    configFallbackArgs !== undefined
    && (!Array.isArray(configFallbackArgs) || configFallbackArgs.some((value) => typeof value !== "string"))
  ) {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
  for (const flagName of ["scan-by-dir", "scan-by-crate", "scan-by-config"] as const) {
    if (record[flagName] !== undefined && typeof record[flagName] !== "boolean") {
      throw new ReqError(`Error: invalid ${filePath}`, 11);
    }
  }
  return {
    module,
    ...(cmd !== undefined ? { cmd } : {}),
    ...(params !== undefined ? { params: [...params as string[]] } : {}),
    ...(configScanArgs !== undefined ? { "config-scan-args": [...configScanArgs as string[]] } : {}),
    ...(configFallbackArgs !== undefined ? { "config-fallback-args": [...configFallbackArgs as string[]] } : {}),
    ...(typeof record["scan-by-dir"] === "boolean" ? { "scan-by-dir": record["scan-by-dir"] } : {}),
    ...(typeof record["scan-by-crate"] === "boolean" ? { "scan-by-crate": record["scan-by-crate"] } : {}),
    ...(typeof record["scan-by-config"] === "boolean" ? { "scan-by-config": record["scan-by-config"] } : {}),
  };
}

/**
 * @brief Validates and canonicalizes one static-check default configuration payload.
 * @details Accepts only non-array object payloads holding a non-empty `languages` array of unique non-empty strings and an object `checkers` map whose keys are `languages` members and whose values are arrays of valid checker-entry records; languages absent from `checkers` default to empty checker lists. Returns a freshly allocated canonical structure; the input payload is never mutated. Runtime is O(l + c + p) across languages, checkers, and parameters. No external state is mutated.
 * @param[in] payload {unknown} Candidate parsed `static-check-default-config.json` payload.
 * @param[in] filePath {string} Bundled configuration file path used in failure diagnostics.
 * @return {StaticCheckDefaultConfig} Validated canonical default configuration.
 * @throws {ReqError} Throws with exit code `11` and message `Error: invalid <filePath>` when the payload shape violates the accepted schema, a language name is non-string, empty, or duplicated, a `checkers` key is not a declared language, a `checkers` value is not an array, or any checker-entry record is invalid.
 * @satisfies REQ-928, REQ-929
 */
export function parseStaticCheckDefaultConfigPayload(payload: unknown, filePath: string): StaticCheckDefaultConfig {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
  const record = payload as Record<string, unknown>;
  const languagesRaw = record.languages;
  if (!Array.isArray(languagesRaw) || languagesRaw.length === 0) {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
  const languages = new Set<string>();
  for (const language of languagesRaw) {
    if (typeof language !== "string" || language.trim().length === 0 || languages.has(language)) {
      throw new ReqError(`Error: invalid ${filePath}`, 11);
    }
    languages.add(language);
  }
  const checkersRaw = record.checkers;
  if (!checkersRaw || typeof checkersRaw !== "object" || Array.isArray(checkersRaw)) {
    throw new ReqError(`Error: invalid ${filePath}`, 11);
  }
  const checkers: Record<string, StaticCheckEntry[]> = {};
  for (const [language, entries] of Object.entries(checkersRaw as Record<string, unknown>)) {
    if (!languages.has(language) || !Array.isArray(entries)) {
      throw new ReqError(`Error: invalid ${filePath}`, 11);
    }
    checkers[language] = entries.map((entry) => parseStaticCheckDefaultEntry(entry, filePath));
  }
  return { languages: [...languages], checkers };
}

/**
 * @brief Loads the bundled external static-check default configuration from disk.
 * @details Reads the JSON payload stored at the supplied path and validates it into the canonical default configuration structure; the default path resolves the bundled `static-check-default-config.json` under `<installation-path>/resources`. Runtime is O(n) in file size. Side effects are limited to filesystem reads.
 * @param[in] filePath {string} Optional absolute configuration file path; defaults to the bundled resource location.
 * @return {StaticCheckDefaultConfig} Validated canonical default configuration.
 * @throws {ReqError} Throws with exit code `11` when the resource is missing, unreadable, invalid JSON, or structurally invalid; every diagnostic names the exact file path.
 * @satisfies REQ-928, REQ-929
 */
export function loadStaticCheckDefaultConfig(filePath: string = resolveStaticCheckDefaultConfigPath()): StaticCheckDefaultConfig {
  return parseStaticCheckDefaultConfigPayload(readStaticCheckDefaultConfigPayload(filePath), filePath);
}

/**
 * @brief Holds the static-check default configuration loaded once at module bootstrap.
 * @details Assigned exactly once during module initialization, which executes during extension bootstrap before any tool, CLI, or configuration flow reads defaults; the payload is shared read-only across the process. Runtime is O(1). Access complexity is O(1).
 * @satisfies REQ-928
 */
const STATIC_CHECK_DEFAULT_CONFIG: StaticCheckDefaultConfig = loadStaticCheckDefaultConfig();

/**
 * @brief Returns the static-check default configuration loaded at module bootstrap.
 * @details Returns the shared module-bootstrap payload without re-reading the filesystem; consumers MUST treat the returned structure as read-only and derive per-language defaults through cloning helpers instead of mutating it. Runtime is O(1). No external state is mutated.
 * @return {StaticCheckDefaultConfig} Shared bootstrap-loaded default configuration.
 * @warning Read-only shared payload: mutating returned `languages` or `checkers` corrupts every later default-config consumer in the process.
 * @satisfies REQ-928
 */
export function getStaticCheckDefaultConfig(): StaticCheckDefaultConfig {
  return STATIC_CHECK_DEFAULT_CONFIG;
}
