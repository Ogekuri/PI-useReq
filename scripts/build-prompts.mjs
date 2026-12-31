#!/usr/bin/env node
/**
 * @fileoverview Standalone CLI launcher for deterministic bundled prompt composition and contract verification.
 * @details Registers the bundled tsx ESM loader, imports `runBuildPromptsCli` from `src/core/prompts-builder.ts`, forwards CLI arguments (`--build`, `--check`, `--contract`, `--check-contract`), and assigns the resulting exit code offline with zero Python dependency.
 * @satisfies DES-077, DES-079, REQ-1121
 */

import process from "node:process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { register } from "tsx/esm/api";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const builderEntryUrl = pathToFileURL(
  join(scriptDirectory, "..", "src", "core", "prompts-builder.ts"),
).href;

const unregister = register();
try {
  const { runBuildPromptsCli } = await import(builderEntryUrl);
  process.exitCode = runBuildPromptsCli(process.argv.slice(2));
} finally {
  unregister();
}
