#!/usr/bin/env node
/**
 * @fileoverview Standalone offline CLI launcher for `pi-prompts-contract.json` verification.
 * @details Registers the bundled tsx ESM loader, imports `runVerifyPromptsContractCli` from `src/core/prompts-contract-verifier.ts`, forwards CLI arguments unchanged, and assigns the resulting exit code without network calls or mutations to installed resources.
 * @satisfies DES-053, REQ-986
 */

import process from "node:process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { register } from "tsx/esm/api";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const verifierEntryUrl = pathToFileURL(
  join(scriptDirectory, "..", "src", "core", "prompts-contract-verifier.ts"),
).href;

const unregister = register();
try {
  const { runVerifyPromptsContractCli } = await import(verifierEntryUrl);
  process.exitCode = runVerifyPromptsContractCli(process.argv.slice(2));
} finally {
  unregister();
}
