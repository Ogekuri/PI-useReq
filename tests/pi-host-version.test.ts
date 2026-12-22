import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  buildPiHostVersionWarningMessage,
  comparePiHostVersions,
  consumePiHostVersionWarningForSessionStart,
  MINIMUM_SUPPORTED_PI_HOST_VERSION,
  type PiHostVersionProbeState,
} from "../src/core/pi-host-version.js";

const STORE_KEY = "__piUsereqPiHostVersionStore__";
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * @brief Runs one callback against an isolated process-scoped pi host version probe store.
 * @details Saves and restores `globalThis.__piUsereqPiHostVersionStore__` around the callback so tests exercise `consumePiHostVersionWarningForSessionStart()` deterministically without leaking state across cases. Runtime is O(1) outside the callback. Side effects are strictly reverted in `finally`.
 * @param[in] state {PiHostVersionProbeState} Seeded probe state installed for the callback duration.
 * @param[in] fn {() => Promise<void>} Asynchronous assertion callback.
 * @return {Promise<void>} Resolves once the callback finishes and the original store is restored.
 */
async function withProbeState(state: PiHostVersionProbeState, fn: () => Promise<void>): Promise<void> {
  const globals = globalThis as Record<string, unknown>;
  const hadPrevious = Object.prototype.hasOwnProperty.call(globals, STORE_KEY);
  const previous = globals[STORE_KEY];
  globals[STORE_KEY] = { state: { ...state } };
  try {
    await fn();
  } finally {
    if (hadPrevious) {
      globals[STORE_KEY] = previous;
    } else {
      delete globals[STORE_KEY];
    }
  }
}

/**
 * @brief Verifies MINIMUM_SUPPORTED_PI_HOST_VERSION tracks v1.11.0 with expected semantic ordering.
 * @details Asserts the exported minimum version literal equals `1.11.0` and checks numeric triple comparisons below, at, and above that boundary. Runtime is O(1). No external state is mutated.
 * @return {void} No return value.
 * @satisfies REQ-457
 */
test("MINIMUM_SUPPORTED_PI_HOST_VERSION equals 1.11.0 with expected version ordering", () => {
  // Arrange
  const expectedMinimum = "1.11.0";

  // Act & Assert
  assert.equal(MINIMUM_SUPPORTED_PI_HOST_VERSION, expectedMinimum);
  assert.equal(comparePiHostVersions("1.10.0", MINIMUM_SUPPORTED_PI_HOST_VERSION), -1);
  assert.equal(comparePiHostVersions("1.10.9", MINIMUM_SUPPORTED_PI_HOST_VERSION), -1);
  assert.equal(comparePiHostVersions("1.11.0", MINIMUM_SUPPORTED_PI_HOST_VERSION), 0);
  assert.equal(comparePiHostVersions("1.11.1", MINIMUM_SUPPORTED_PI_HOST_VERSION), 1);
  assert.equal(comparePiHostVersions("1.12.0", MINIMUM_SUPPORTED_PI_HOST_VERSION), 1);
});

/**
 * @brief Verifies session_start warns once for a resolvable pi CLI host version below 1.11.0.
 * @details Seeds the probe store with resolved version `1.10.0`, verifies the first `consumePiHostVersionWarningForSessionStart()` returns the deterministic warning naming `1.11.0` and `1.10.0`, and verifies a repeat call returns `undefined`. Runtime is O(1). Store mutation is isolated and restored.
 * @return {Promise<void>} Resolves once assertions pass.
 * @satisfies REQ-457, REQ-458
 */
test("consumePiHostVersionWarningForSessionStart warns once for version below 1.11.0", async () => {
  // Arrange
  const seededState: PiHostVersionProbeState = {
    probeScheduled: true,
    probePromise: Promise.resolve("1.10.0"),
    resolved: true,
    version: "1.10.0",
    warningDelivered: false,
  };

  // Act & Assert
  await withProbeState(seededState, async () => {
    const first = await consumePiHostVersionWarningForSessionStart();
    const second = await consumePiHostVersionWarningForSessionStart();
    assert.equal(first, buildPiHostVersionWarningMessage("1.10.0"));
    assert.match(String(first), /v1\.11\.0/);
    assert.match(String(first), /v1\.10\.0/);
    assert.equal(second, undefined);
  });
});

/**
 * @brief Verifies session_start suppresses warnings for supported (>=1.11.0) and unresolvable probes.
 * @details Checks that resolved versions `1.11.0` and `1.12.0` as well as an unresolvable probe (`resolved: false`) all return `undefined` without marking any warning as failed. Runtime is O(1). Store mutation is isolated and restored.
 * @return {Promise<void>} Resolves once assertions pass.
 * @satisfies REQ-458
 */
test("consumePiHostVersionWarningForSessionStart stays silent for >=1.11.0 and unresolvable probes", async () => {
  // Arrange
  const cases: PiHostVersionProbeState[] = [
    {
      probeScheduled: true,
      probePromise: Promise.resolve("1.11.0"),
      resolved: true,
      version: "1.11.0",
      warningDelivered: false,
    },
    {
      probeScheduled: true,
      probePromise: Promise.resolve("1.12.0"),
      resolved: true,
      version: "1.12.0",
      warningDelivered: false,
    },
    {
      probeScheduled: true,
      probePromise: Promise.resolve(undefined),
      resolved: false,
      version: undefined,
      warningDelivered: false,
    },
  ];

  // Act & Assert
  for (const state of cases) {
    await withProbeState(state, async () => {
      assert.equal(await consumePiHostVersionWarningForSessionStart(), undefined);
    });
  }
});

/**
 * @brief Verifies package.json and package-lock.json root peerDependencies declare ^1.11.0.
 * @details Reads both manifests from the repository root and confirms `@earendil-works/pi-ai`, `@earendil-works/pi-coding-agent`, and `@earendil-works/pi-tui` all specify `^1.11.0`. Runtime is dominated by two file reads. No external state is mutated.
 * @return {void} No return value.
 * @satisfies REQ-460
 */
test("package.json and package-lock.json declare ^1.11.0 pi peerDependencies", () => {
  // Arrange
  const expectedRange = "^1.11.0";
  const expectedPackages = [
    "@earendil-works/pi-ai",
    "@earendil-works/pi-coding-agent",
    "@earendil-works/pi-tui",
  ];
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package.json"), "utf8")) as {
    peerDependencies?: Record<string, string>;
  };
  const lock = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "package-lock.json"), "utf8")) as {
    packages?: Record<string, { peerDependencies?: Record<string, string> }>;
  };

  // Act
  const manifestPeers = pkg.peerDependencies ?? {};
  const lockRootPeers = lock.packages?.[""]?.peerDependencies ?? {};

  // Assert
  for (const name of expectedPackages) {
    assert.equal(manifestPeers[name], expectedRange, `package.json peerDependencies[${name}]`);
    assert.equal(lockRootPeers[name], expectedRange, `package-lock.json root peerDependencies[${name}]`);
  }
});
