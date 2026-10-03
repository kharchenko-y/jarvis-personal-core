import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  createScheduledAcquisitionGrant,
  scheduledAcquisitionUnitDescriptor,
  SCHEDULED_ACQUISITION_POLICY_VERSION,
} from "../src/academic/scheduled-acquisition-grant.js";
import {
  acquireScheduledAcquisitionSingleFlight,
  initializeScheduledAcquisitionJournal,
  inspectScheduledAcquisitionBudget,
  markScheduledAcquisitionRunStarted,
  readScheduledAcquisitionJournal,
  recordScheduledAcquisitionRecovery,
  releaseScheduledAcquisitionSingleFlight,
  reserveScheduledAcquisitionRun,
} from "../src/academic/scheduled-acquisition-journal.js";

const NOW = 1_800_000_000;
const REPLAY = "a".repeat(64);
const DURABLE = "b".repeat(64);
const CANDIDATE = "c".repeat(64);
const EFFECTIVE = "d".repeat(64);
const UNIT = "calendar:grouped";

function makeGrant({ unitBudget = {}, rollingBudget = {} } = {}) {
  const descriptor = scheduledAcquisitionUnitDescriptor(UNIT);
  return createScheduledAcquisitionGrant({
    installationId: "install.local",
    databaseIdentity: "db.production",
    accounts: {
      moodle: "emokymai.vu.lt",
      calendar: "calendar.primary",
      gmail: "gmail.0123456789abcdef01234567",
    },
    admittedUnits: [UNIT],
    allowedOperationIds: [descriptor.operationId],
    allowedQueryIds: [descriptor.queryId],
    allowedDependencyIds: [],
    codeIdentity: "code.synthetic",
    configIdentity: "config.synthetic",
    policyIdentity: SCHEDULED_ACQUISITION_POLICY_VERSION,
    refreshMode: "on_nonfresh",
    activeFromUnix: NOW - 60,
    expiresAtUnix: NOW + 604_800,
    paused: false,
    revoked: false,
    unitBudgets: {
      [UNIT]: {
        attemptLimit: 8,
        httpAttemptLimit: 2,
        oauthAttemptLimit: 1,
        runtimeMsLimit: 5_000,
        ...unitBudget,
      },
    },
    rollingBudget: {
      windowSeconds: 86_400,
      attemptLimit: 16,
      httpAttemptLimit: 32,
      oauthAttemptLimit: 16,
      runtimeMsLimit: 100_000,
      ...rollingBudget,
    },
    journalPolicy: {
      maxBytes: 1_048_576,
      maxRuns: 32,
      maxNoopReceipts: 8,
    },
  });
}

function stateBinding() {
  return { replayDigest: REPLAY, durableFingerprint: DURABLE };
}

async function withJournal(t, fn, grant = makeGrant()) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-acq2a-crash-accounting-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const journalPath = path.join(dir, "scheduler-journal.json");
  initializeScheduledAcquisitionJournal({
    journalPath,
    installationId: grant.installationId,
    databaseIdentity: grant.databaseIdentity,
    policyIdentity: grant.policyIdentity,
    grantRef: grant.grantRef,
    nowUnix: NOW,
    runtimeEpoch: "epoch-1",
    maxBytes: grant.journalPolicy.maxBytes,
  });
  await fn({ journalPath, grant });
}

function reserve(journalPath, grant, runId, runtimeEpoch = "epoch-1", nowUnix = NOW) {
  return reserveScheduledAcquisitionRun({
    journalPath,
    grant,
    runId,
    runtimeEpoch,
    unitIds: [UNIT],
    candidatePlanDigest: CANDIDATE,
    effectivePlanDigest: EFFECTIVE,
    initialStateBinding: stateBinding(),
    nowUnix,
  });
}

test("crash before reservation consumes no budget and requires explicit scheduler-liveness recovery", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    const crashed = acquireScheduledAcquisitionSingleFlight({
      journalPath,
      runId: "crash-before-reservation",
      runtimeEpoch: "epoch-1",
      nowUnix: NOW,
    });
    assert.equal(crashed.acquired, true);

    const before = readScheduledAcquisitionJournal({
      journalPath,
      maxBytes: grant.journalPolicy.maxBytes,
    });
    assert.equal(before.runs.length, 0);
    assert.equal(before.budgetWindow.attempts, 0);
    assert.equal(before.budgetWindow.httpAttempts, 0);
    assert.equal(before.budgetWindow.oauthAttempts, 0);
    assert.equal(before.budgetWindow.runtimeMs, 0);

    const ambiguous = acquireScheduledAcquisitionSingleFlight({
      journalPath,
      runId: "new-without-proof",
      runtimeEpoch: "epoch-2",
      nowUnix: NOW + 1,
    });
    assert.equal(ambiguous.acquired, false);
    assert.equal(ambiguous.recoveryRequired, true);

    const recovered = acquireScheduledAcquisitionSingleFlight({
      journalPath,
      runId: "new-after-explicit-recovery",
      runtimeEpoch: "epoch-2",
      nowUnix: NOW + 1,
      priorLiveness: { state: "recovered", runId: "crash-before-reservation" },
    });
    assert.equal(recovered.acquired, true);

    const after = readScheduledAcquisitionJournal({
      journalPath,
      maxBytes: grant.journalPolicy.maxBytes,
    });
    assert.equal(after.runs.length, 0);
    assert.equal(after.budgetWindow.attempts, 0);
    releaseScheduledAcquisitionSingleFlight(recovered.lease);
  });
});

test("crash after synthetic completion but before journal completion remains an unresolved started attempt", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    const lease = acquireScheduledAcquisitionSingleFlight({
      journalPath,
      runId: "crash-after-synthetic-completion",
      runtimeEpoch: "epoch-1",
      nowUnix: NOW,
    });
    assert.equal(lease.acquired, true);

    reserve(journalPath, grant, "crash-after-synthetic-completion");
    markScheduledAcquisitionRunStarted({
      journalPath,
      grant,
      runId: "crash-after-synthetic-completion",
      runtimeEpoch: "epoch-1",
      nowUnix: NOW,
    });

    // Synthetic execution has completed in-process, but the process crashes before
    // completeScheduledAcquisitionRun() can durably record the outcome. The journal
    // must therefore retain the attempt as unresolved rather than infer success.
    const journal = readScheduledAcquisitionJournal({
      journalPath,
      maxBytes: grant.journalPolicy.maxBytes,
    });
    assert.equal(journal.runs.length, 1);
    assert.equal(journal.runs[0].state, "started");
    assert.equal(journal.runs[0].completedAtUnix, null);
    assert.equal(journal.budgetWindow.attempts, 1);

    assert.throws(
      () => reserve(journalPath, grant, "replacement-run", "epoch-2", NOW + 1),
      (error) => error.code === "scheduler_attempt_unresolved",
    );

    recordScheduledAcquisitionRecovery({
      journalPath,
      grant,
      recoveryEvidenceDigest: "e".repeat(64),
      unitIds: [UNIT],
      nowUnix: NOW + 2,
    });
    const recoveredJournal = readScheduledAcquisitionJournal({
      journalPath,
      maxBytes: grant.journalPolicy.maxBytes,
    });
    assert.equal(recoveredJournal.runs[0].uncertain, true);
    assert.equal(recoveredJournal.runs[0].outcomeCategory, "unknown");

    // Simulate the separately-proven dead process so only scheduler-owned lock
    // residue is cleared; the consumed budget and uncertain attempt remain durable.
    const nextLease = acquireScheduledAcquisitionSingleFlight({
      journalPath,
      runId: "fresh-run-after-recovery",
      runtimeEpoch: "epoch-2",
      nowUnix: NOW + 3,
      priorLiveness: { state: "recovered", runId: "crash-after-synthetic-completion" },
    });
    assert.equal(nextLease.acquired, true);
    const finalJournal = readScheduledAcquisitionJournal({
      journalPath,
      maxBytes: grant.journalPolicy.maxBytes,
    });
    assert.equal(finalJournal.budgetWindow.attempts, 1);
    assert.equal(finalJournal.runs[0].uncertain, true);
    releaseScheduledAcquisitionSingleFlight(nextLease.lease);
  });
});

test("rolling attempt HTTP OAuth and runtime budgets each fail closed independently", async (t) => {
  const attemptGrant = makeGrant({
    unitBudget: { attemptLimit: 2, httpAttemptLimit: 0, oauthAttemptLimit: 0, runtimeMsLimit: 1 },
    rollingBudget: { attemptLimit: 1, httpAttemptLimit: 0, oauthAttemptLimit: 0, runtimeMsLimit: 2 },
  });
  await withJournal(t, async ({ journalPath }) => {
    reserve(journalPath, attemptGrant, "attempt-budget-consumer");
    const journal = readScheduledAcquisitionJournal({
      journalPath,
      maxBytes: attemptGrant.journalPolicy.maxBytes,
    });
    const result = inspectScheduledAcquisitionBudget({
      journal,
      grant: attemptGrant,
      unitIds: [UNIT],
      nowUnix: NOW,
    });
    assert.equal(result.allowed, false, "attempt budget unexpectedly admitted work");
    assert.equal(result.reason, "rolling_budget_exhausted");
  }, attemptGrant);

  const cases = [
    {
      label: "http",
      unitBudget: { attemptLimit: 2, httpAttemptLimit: 2, oauthAttemptLimit: 0, runtimeMsLimit: 1 },
      rollingBudget: { attemptLimit: 2, httpAttemptLimit: 1, oauthAttemptLimit: 0, runtimeMsLimit: 2 },
    },
    {
      label: "oauth",
      unitBudget: { attemptLimit: 2, httpAttemptLimit: 0, oauthAttemptLimit: 1, runtimeMsLimit: 1 },
      rollingBudget: { attemptLimit: 2, httpAttemptLimit: 0, oauthAttemptLimit: 0, runtimeMsLimit: 2 },
    },
    {
      label: "runtime",
      unitBudget: { attemptLimit: 2, httpAttemptLimit: 0, oauthAttemptLimit: 0, runtimeMsLimit: 5_000 },
      rollingBudget: { attemptLimit: 2, httpAttemptLimit: 0, oauthAttemptLimit: 0, runtimeMsLimit: 4_999 },
    },
  ];

  for (const item of cases) {
    const grant = makeGrant({ unitBudget: item.unitBudget, rollingBudget: item.rollingBudget });
    await withJournal(t, async ({ journalPath }) => {
      const journal = readScheduledAcquisitionJournal({
        journalPath,
        maxBytes: grant.journalPolicy.maxBytes,
      });
      const result = inspectScheduledAcquisitionBudget({
        journal,
        grant,
        unitIds: [UNIT],
        nowUnix: NOW,
      });
      assert.equal(result.allowed, false, `${item.label} budget unexpectedly admitted work`);
      assert.equal(result.reason, "rolling_budget_exhausted");
    }, grant);
  }
});
