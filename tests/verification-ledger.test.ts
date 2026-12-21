/**
 * @file
 * @brief Unit tests for workspace fingerprinting, automatic host tool-gate tracking, and the 2-action `req-verification` ledger.
 * @details Covers 1,304-ID scale, compound requirement prefixes, interruption/resume across instances, cross-project and cross-session isolation, headless file-edit and new-file staleness invalidation, evidence path validation, duplicate-ID idempotency, workflow-specific blocker semantics, strict 2-action dispatch, and atomic `0600` out-of-repo persistence plus cleanup.
 * @satisfies DES-054, REQ-987, REQ-988, REQ-989, REQ-990, REQ-991, REQ-992, REQ-993, REQ-994, TST-331
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import {
  cleanupVerificationLedger,
  computeWorkspaceFingerprint,
  executeVerificationAction,
  getVerificationStatus,
  parseActiveSrsRequirements,
  pruneExpiredVerificationLedgers,
  recordHostToolGate,
  recordVerificationVerdicts,
  resolveVerificationLedgerPath,
  type VerificationSessionContext,
} from "../src/core/verification-ledger.js";

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function createTempProject(options: {
  srsContent: string;
  files?: Record<string, string>;
  initGit?: boolean;
}): { projectRoot: string; storageDir: string; cleanup: () => void } {
  const projectRoot = makeTempDir("pi-usereq-vledger-prj-");
  const storageDir = makeTempDir("pi-usereq-vledger-store-");

  fs.writeFileSync(
    path.join(projectRoot, ".usereq.conf"),
    `${JSON.stringify({ "docs-dir": "usereq/docs", "src-dir": ["src"], "tests-dir": "tests" }, null, 2)}\n`,
    "utf8",
  );
  fs.mkdirSync(path.join(projectRoot, "usereq", "docs"), { recursive: true });
  fs.writeFileSync(
    path.join(projectRoot, "usereq", "docs", "REQUIREMENTS.md"),
    options.srsContent,
    "utf8",
  );
  for (const [relPath, content] of Object.entries(options.files ?? {})) {
    const absPath = path.join(projectRoot, relPath);
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    fs.writeFileSync(absPath, content, "utf8");
  }

  if (options.initGit) {
    const env = {
      ...process.env,
      GIT_AUTHOR_NAME: "Test Author",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "Test Author",
      GIT_COMMITTER_EMAIL: "test@example.com",
    };
    assert.equal(spawnSync("git", ["-C", projectRoot, "init", "-q"], { env }).status, 0);
    assert.equal(spawnSync("git", ["-C", projectRoot, "add", "."], { env }).status, 0);
    assert.equal(
      spawnSync("git", ["-C", projectRoot, "commit", "-q", "-m", "initial fixture"], { env }).status,
      0,
    );
  }

  return {
    projectRoot,
    storageDir,
    cleanup: () => {
      fs.rmSync(projectRoot, { recursive: true, force: true });
      fs.rmSync(storageDir, { recursive: true, force: true });
    },
  };
}

/**
 * @satisfies REQ-990, TST-331
 */
test("parseActiveSrsRequirements supports compound prefixes and ignores front matter, fenced blocks, and [REMOVED] tombstones", () => {
  const srs = [
    "---",
    "- **REQ-000**: MUST ignore front matter.",
    "---",
    "# Fixture SRS",
    "",
    "- **REQ-001**: MUST support base requirement.",
    "- **DES-001** [UNIMPLEMENTED]: MUST keep unimplemented entries active.",
    "- **CTN-001** [DEPRECATED]: SHOULD keep deprecated entries active.",
    "- **TST-001** [REMOVED]: MUST exclude tombstoned IDs.",
    "- **API-AUTH-001**: MUST support compound uppercase prefixes.",
    "",
    "```markdown",
    "- **REQ-999**: MUST ignore fenced specimen lines.",
    "```",
    "",
  ].join("\n");

  const active = parseActiveSrsRequirements(srs);
  assert.deepEqual(
    active.map((r) => r.id),
    ["REQ-001", "DES-001", "CTN-001", "API-AUTH-001"],
  );
  assert.equal(active[1]!.lifecycleMarker, "UNIMPLEMENTED");
  assert.equal(active[2]!.lifecycleMarker, "DEPRECATED");
});

/**
 * @satisfies DES-054, REQ-989, REQ-990, REQ-992, TST-331
 */
test("verification ledger handles 1,304-ID scale with fast auto-init and batched recording", () => {
  const lines = ["# Large SRS", ""];
  for (let i = 1; i <= 1304; i += 1) {
    const id = `REQ-${String(i).padStart(4, "0")}`;
    lines.push(`- **${id}**: MUST satisfy scale requirement ${i}.`);
  }
  const fixture = createTempProject({
    srsContent: `${lines.join("\n")}\n`,
    files: { "src/core.ts": "export const ok = true;\n" },
  });
  try {
    const ctx: VerificationSessionContext = {
      projectRoot: fixture.projectRoot,
      sessionId: "scale-session-1",
      workflow: "check",
      storageDir: fixture.storageDir,
      requiredToolGates: [],
    };
    const initial = getVerificationStatus(ctx);
    assert.equal(initial.total, 1304);
    assert.equal(initial.ok_count, 0);
    assert.equal(initial.pending_count, 1304);
    assert.equal(initial.next_pending_ids.length, 25);

    const allIds = initial.scope;
    let latest = initial;
    for (let offset = 0; offset < allIds.length; offset += 100) {
      const batch = allIds.slice(offset, offset + 100).map((id) => ({
        id,
        status: "OK" as const,
        evidence: "src/core.ts#ok (L1-L1)",
      }));
      latest = recordVerificationVerdicts(ctx, batch);
    }

    assert.equal(latest.total, 1304);
    assert.equal(latest.ok_count, 1304);
    assert.equal(latest.fail_count, 0);
    assert.equal(latest.pending_count, 0);
    assert.equal(latest.stale_ids.length, 0);
    assert.equal(latest.blockers.length, 0);
  } finally {
    fixture.cleanup();
  }
});

/**
 * @satisfies REQ-989, REQ-994, TST-331
 */
test("verification ledger survives interruption before final JSON, resumes in a new instance, and enforces cross-project/session isolation", () => {
  const srs = [
    "# Resume SRS",
    "- **REQ-001**: MUST verify first behavior.",
    "- **REQ-002**: MUST verify second behavior.",
  ].join("\n");
  const fixtureA = createTempProject({
    srsContent: srs,
    files: { "src/a.ts": "export const a = 1;\n" },
  });
  const fixtureB = createTempProject({
    srsContent: srs,
    files: { "src/a.ts": "export const a = 2;\n" },
  });

  try {
    const ctxA1: VerificationSessionContext = {
      projectRoot: fixtureA.projectRoot,
      sessionId: "sess-alpha",
      workflow: "check",
      storageDir: fixtureA.storageDir,
      requiredToolGates: [],
    };
    recordVerificationVerdicts(ctxA1, [
      { id: "REQ-001", status: "OK", evidence: "src/a.ts#a (L1-L1)" },
    ]);

    // Simulate interruption and fresh instance resume
    const resumedCtx: VerificationSessionContext = {
      projectRoot: fixtureA.projectRoot,
      sessionId: "sess-alpha",
      workflow: "check",
      storageDir: fixtureA.storageDir,
      requiredToolGates: [],
    };
    const resumed = getVerificationStatus(resumedCtx);
    assert.equal(resumed.ok_count, 1);
    assert.equal(resumed.pending_count, 1);
    assert.deepEqual(resumed.next_pending_ids, ["REQ-002"]);

    // Different session in same project MUST be isolated
    const otherSession = getVerificationStatus({
      ...resumedCtx,
      sessionId: "sess-beta",
    });
    assert.equal(otherSession.ok_count, 0);
    assert.equal(otherSession.pending_count, 2);

    // Different project with same sessionId and same storageDir MUST be isolated
    const otherProject = getVerificationStatus({
      projectRoot: fixtureB.projectRoot,
      sessionId: "sess-alpha",
      workflow: "check",
      storageDir: fixtureA.storageDir,
      requiredToolGates: [],
    });
    assert.equal(otherProject.ok_count, 0);
    assert.equal(otherProject.pending_count, 2);
  } finally {
    fixtureA.cleanup();
    fixtureB.cleanup();
  }
});

/**
 * @satisfies REQ-987, REQ-988, REQ-991, TST-331
 */
test("file edit without Git HEAD change invalidates cited verdicts and host tool gates; second fix invalidates prior OK", () => {
  const srs = [
    "# Git Invalidation SRS",
    "- **REQ-001**: MUST enforce service invariant.",
    "- **REQ-002**: MUST enforce helper invariant.",
  ].join("\n");
  const fixture = createTempProject({
    srsContent: srs,
    files: {
      "src/service.ts": "export const v = 1;\n",
      "src/helper.ts": "export const h = 1;\n",
    },
    initGit: true,
  });

  try {
    const ctx: VerificationSessionContext = {
      projectRoot: fixture.projectRoot,
      sessionId: "git-sess",
      workflow: "fix",
      explicitRequirementIds: ["REQ-001", "REQ-002"],
      requiredToolGates: ["req-test"],
      storageDir: fixture.storageDir,
    };

    const headBefore = spawnSync("git", ["-C", fixture.projectRoot, "rev-parse", "HEAD"], {
      encoding: "utf8",
    }).stdout.trim();
    const fpBefore = computeWorkspaceFingerprint(fixture.projectRoot).workspaceFingerprint;

    recordHostToolGate(ctx, { tool: "req-test", status: "pass", summary: "2/2 passing" });
    const afterRecord = recordVerificationVerdicts(ctx, [
      { id: "REQ-001", status: "OK", evidence: "src/service.ts#v (L1-L1)" },
      { id: "REQ-002", status: "OK", evidence: "src/helper.ts#h (L1-L1)" },
    ]);
    assert.equal(afterRecord.ok_count, 2);
    assert.equal(afterRecord.blockers.length, 0);
    assert.equal(afterRecord.tool_gates["req-test"]?.fresh, true);

    // Edit src/service.ts WITHOUT creating a git commit (HEAD stays identical!)
    fs.writeFileSync(path.join(fixture.projectRoot, "src", "service.ts"), "export const v = 2;\n", "utf8");
    const headAfter = spawnSync("git", ["-C", fixture.projectRoot, "rev-parse", "HEAD"], {
      encoding: "utf8",
    }).stdout.trim();
    assert.equal(headAfter, headBefore);

    const fpAfter = computeWorkspaceFingerprint(fixture.projectRoot).workspaceFingerprint;
    assert.notEqual(fpAfter, fpBefore);

    const afterSecondFix = getVerificationStatus(ctx);
    assert.deepEqual(afterSecondFix.stale_ids, ["REQ-001"]);
    assert.equal(afterSecondFix.ok_count, 1);
    assert.equal(afterSecondFix.pending_count, 1);
    assert.equal(afterSecondFix.tool_gates["req-test"]?.fresh, false);
    assert.ok(afterSecondFix.blockers.some((b) => b.includes("req-test") && b.includes("stale")));

    // Re-verify REQ-001 and re-record fresh req-test gate
    recordHostToolGate(ctx, { tool: "req-test", status: "pass", summary: "2/2 passing after fix 2" });
    const cleared = recordVerificationVerdicts(ctx, [
      { id: "REQ-001", status: "OK", evidence: "src/service.ts#v (L1-L1) updated" },
    ]);
    assert.equal(cleared.stale_ids.length, 0);
    assert.equal(cleared.ok_count, 2);
    assert.equal(cleared.pending_count, 0);
    assert.equal(cleared.blockers.length, 0);
  } finally {
    fixture.cleanup();
  }
});

/**
 * @satisfies REQ-987, REQ-991, TST-331
 */
test("newly added workspace file invalidates absence-proof verdicts without invalidating unrelated file-cited verdicts", () => {
  const srs = [
    "# Absence Proof SRS",
    "- **REQ-001**: MUST NOT contain legacy shim files anywhere in repo.",
    "- **REQ-002**: MUST export main helper in src/main.ts.",
  ].join("\n");
  const fixture = createTempProject({
    srsContent: srs,
    files: { "src/main.ts": "export function main() { return 1; }\n" },
    initGit: true,
  });

  try {
    const ctx: VerificationSessionContext = {
      projectRoot: fixture.projectRoot,
      sessionId: "absence-sess",
      workflow: "check",
      storageDir: fixture.storageDir,
      requiredToolGates: [],
    };
    const recorded = recordVerificationVerdicts(ctx, [
      { id: "REQ-001", status: "OK", evidence: "Verified zero legacy shim files exist in repository." },
      { id: "REQ-002", status: "OK", evidence: "src/main.ts#main (L1-L1)" },
    ]);
    assert.equal(recorded.ok_count, 2);
    assert.equal(recorded.stale_ids.length, 0);

    // Add a brand-new untracked file
    fs.writeFileSync(path.join(fixture.projectRoot, "src", "legacy-shim.ts"), "export {};\n", "utf8");

    const afterNewFile = getVerificationStatus(ctx);
    assert.deepEqual(afterNewFile.stale_ids, ["REQ-001"]);
    assert.equal(afterNewFile.ok_count, 1);
    assert.equal(afterNewFile.pending_count, 1);
  } finally {
    fixture.cleanup();
  }
});

/**
 * @satisfies REQ-989, REQ-992, TST-331
 */
test("record rejects non-existent evidence files, path traversal, and manual auditId/revision; upserts duplicates idempotently", () => {
  const srs = [
    "# Validation SRS",
    "- **REQ-001**: MUST validate evidence paths.",
  ].join("\n");
  const fixture = createTempProject({
    srsContent: srs,
    files: { "src/real.ts": "export const real = true;\n" },
  });

  try {
    const ctx: VerificationSessionContext = {
      projectRoot: fixture.projectRoot,
      sessionId: "val-sess",
      workflow: "fix",
      explicitRequirementIds: ["REQ-001"],
      storageDir: fixture.storageDir,
      requiredToolGates: [],
    };

    // Non-existent file rejected
    assert.throws(
      () => recordVerificationVerdicts(ctx, [
        { id: "REQ-001", status: "OK", evidence: "src/ghost.ts#missing (L1-L5)" },
      ]),
      /does not exist/,
    );

    // Path traversal rejected
    assert.throws(
      () => recordVerificationVerdicts(ctx, [
        { id: "REQ-001", status: "OK", evidence: "../secret.txt" },
      ]),
      /path traversal/,
    );

    // Absolute path outside repo rejected
    assert.throws(
      () => recordVerificationVerdicts(ctx, [
        { id: "REQ-001", status: "OK", evidence: "/etc/hosts" },
      ]),
      /escapes project root/,
    );

    // Strict 2-action dispatcher rejects unknown verbs and manual auditId/revision
    assert.throws(() => executeVerificationAction(ctx, { action: "begin" }), /Unsupported req-verification action/);
    assert.throws(() => executeVerificationAction(ctx, { action: "resume" }), /Unsupported req-verification action/);
    assert.throws(
      () => executeVerificationAction(ctx, { action: "status", auditId: "manual-1" }),
      /rejects manual 'auditId' or 'revision'/,
    );

    // Duplicate ID idempotency within one batch and across repeated calls
    const batchDup = executeVerificationAction(ctx, {
      action: "record",
      items: [
        { id: "REQ-001", status: "FAIL", evidence: "src/real.ts#real (L1-L1) initial fail" },
        { id: "REQ-001", status: "OK", evidence: "src/real.ts#real (L1-L1) fixed" },
      ],
    });
    assert.equal(batchDup.total, 1);
    assert.equal(batchDup.ok_count, 1);
    assert.equal(batchDup.fail_count, 0);

    const repeated = recordVerificationVerdicts(ctx, [
      { id: "REQ-001", status: "OK", evidence: "src/real.ts#real (L1-L1) re-confirmed" },
    ]);
    assert.equal(repeated.total, 1);
    assert.equal(repeated.ok_count, 1);
  } finally {
    fixture.cleanup();
  }
});

/**
 * @satisfies REQ-993, TST-331
 */
test("FAIL verdicts are reportable without blockers in check, but block delivery in mutating workflows", () => {
  const srs = [
    "# Gating SRS",
    "- **REQ-001**: MUST behave deterministically.",
  ].join("\n");
  const fixture = createTempProject({
    srsContent: srs,
    files: { "src/app.ts": "export const broken = true;\n" },
  });

  try {
    const checkCtx: VerificationSessionContext = {
      projectRoot: fixture.projectRoot,
      sessionId: "gate-sess",
      workflow: "check",
      storageDir: fixture.storageDir,
      requiredToolGates: [],
    };
    const checkSummary = recordVerificationVerdicts(checkCtx, [
      { id: "REQ-001", status: "FAIL", evidence: "src/app.ts#broken (L1-L1) defect confirmed" },
    ]);
    assert.equal(checkSummary.fail_count, 1);
    assert.equal(checkSummary.pending_count, 0);
    assert.equal(checkSummary.blockers.length, 0);

    for (const wf of ["fix", "change", "new", "implement", "cover", "refactor"] as const) {
      const mutCtx: VerificationSessionContext = {
        projectRoot: fixture.projectRoot,
        sessionId: `gate-${wf}`,
        workflow: wf,
        explicitRequirementIds: ["REQ-001"],
        storageDir: fixture.storageDir,
        requiredToolGates: [],
      };
      const mutSummary = recordVerificationVerdicts(mutCtx, [
        { id: "REQ-001", status: "FAIL", evidence: "src/app.ts#broken (L1-L1) defect remains" },
      ]);
      assert.equal(mutSummary.fail_count, 1);
      assert.ok(
        mutSummary.blockers.some((b) => b.includes("REQ-001") && b.includes("blocking code delivery")),
        `Expected FAIL blocker for workflow '${wf}'`,
      );
    }
  } finally {
    fixture.cleanup();
  }
});

/**
 * @satisfies REQ-994, TST-331
 */
test("verification ledger enforces out-of-repo storage with 0600/0700 permissions, no source dumps, and cleanup helpers", () => {
  const srs = [
    "# Storage SRS",
    "- **REQ-001**: MUST store ledger outside repository.",
  ].join("\n");
  const secretMarker = "SUPER_SECRET_SOURCE_BODY_LINE_SHOULD_NOT_BE_DUMPED";
  const fixture = createTempProject({
    srsContent: srs,
    files: { "src/secret.ts": `export const token = "${secretMarker}";\n` },
  });

  try {
    // Reject storageDir inside projectRoot
    assert.throws(
      () => getVerificationStatus({
        projectRoot: fixture.projectRoot,
        sessionId: "bad-store",
        workflow: "check",
        storageDir: path.join(fixture.projectRoot, ".ledger"),
      }),
      /MUST be outside project root/,
    );

    const ctx: VerificationSessionContext = {
      projectRoot: fixture.projectRoot,
      sessionId: "store-sess",
      workflow: "check",
      storageDir: fixture.storageDir,
      requiredToolGates: [],
    };
    recordVerificationVerdicts(ctx, [
      { id: "REQ-001", status: "OK", evidence: "src/secret.ts#token (L1-L1)" },
    ]);

    const ledgerPath = resolveVerificationLedgerPath(ctx);
    assert.ok(!ledgerPath.startsWith(fixture.projectRoot));
    assert.equal(fs.existsSync(ledgerPath), true);

    const fileMode = fs.statSync(ledgerPath).mode & 0o777;
    const dirMode = fs.statSync(fixture.storageDir).mode & 0o777;
    assert.equal(fileMode, 0o600);
    assert.equal(dirMode, 0o700);

    const rawPersisted = fs.readFileSync(ledgerPath, "utf8");
    assert.equal(rawPersisted.includes(secretMarker), false);

    // Cleanup removes the ledger
    assert.equal(cleanupVerificationLedger(ctx), true);
    assert.equal(fs.existsSync(ledgerPath), false);
    assert.equal(cleanupVerificationLedger(ctx), false);

    // Prune expired removes old ledger files
    getVerificationStatus(ctx);
    const oldTime = new Date(Date.now() - 10_000);
    fs.utimesSync(ledgerPath, oldTime, oldTime);
    const pruned = pruneExpiredVerificationLedgers(fixture.storageDir, 1_000);
    assert.equal(pruned, 1);
    assert.equal(fs.existsSync(ledgerPath), false);
  } finally {
    fixture.cleanup();
  }
});
