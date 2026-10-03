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
  completeScheduledAcquisitionRun,
  initializeScheduledAcquisitionJournal,
  inspectScheduledAcquisitionBudget,
  inspectScheduledAcquisitionUnitState,
  markScheduledAcquisitionRunStarted,
  readScheduledAcquisitionJournal,
  recordScheduledAcquisitionNoopReceipt,
  recordScheduledAcquisitionRecovery,
  releaseScheduledAcquisitionSingleFlight,
  reserveScheduledAcquisitionRun,
  stableJitterSeconds,
} from "../src/academic/scheduled-acquisition-journal.js";

const NOW = 1_800_000_000;
const REPLAY = "a".repeat(64);
const DURABLE = "b".repeat(64);
const CANDIDATE = "c".repeat(64);
const EFFECTIVE = "d".repeat(64);
const UNIT = "calendar:grouped";

function makeGrant(overrides = {}) {
  const admittedUnits = overrides.admittedUnits || [UNIT];
  const descriptors = admittedUnits.map((unitId) => scheduledAcquisitionUnitDescriptor(unitId));
  return createScheduledAcquisitionGrant({
    installationId: "install.local",
    databaseIdentity: "db.production",
    accounts: {
      moodle: "emokymai.vu.lt",
      calendar: "calendar.primary",
      gmail: "gmail.0123456789abcdef01234567",
    },
    admittedUnits,
    allowedOperationIds: descriptors.map((entry) => entry.operationId),
    allowedQueryIds: descriptors.map((entry) => entry.queryId),
    allowedDependencyIds: [...new Set(descriptors.flatMap((entry) => entry.dependencies))],
    codeIdentity: "code.synthetic",
    configIdentity: "config.synthetic",
    policyIdentity: SCHEDULED_ACQUISITION_POLICY_VERSION,
    refreshMode: "on_nonfresh",
    activeFromUnix: NOW - 60,
    expiresAtUnix: NOW + 604_800,
    paused: false,
    revoked: false,
    unitBudgets: Object.fromEntries(admittedUnits.map((unitId) => [unitId, {
      attemptLimit: 8,
      httpAttemptLimit: 2,
      oauthAttemptLimit: 1,
      runtimeMsLimit: 5_000,
    }])),
    rollingBudget: {
      windowSeconds: 86_400,
      attemptLimit: 16,
      httpAttemptLimit: 32,
      oauthAttemptLimit: 16,
      runtimeMsLimit: 100_000,
    },
    journalPolicy: { maxBytes: 1_048_576, maxRuns: 32, maxNoopReceipts: 4 },
    ...overrides,
  });
}

function stateBinding() {
  return { replayDigest: REPLAY, durableFingerprint: DURABLE };
}

async function withJournal(t, fn, grant = makeGrant()) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-acq2a-journal-"));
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
  await fn({ dir, journalPath, grant });
}

function reserve(journalPath, grant, runId, nowUnix = NOW) {
  return reserveScheduledAcquisitionRun({
    journalPath,
    grant,
    runId,
    runtimeEpoch: "epoch-1",
    unitIds: [UNIT],
    candidatePlanDigest: CANDIDATE,
    effectivePlanDigest: EFFECTIVE,
    initialStateBinding: stateBinding(),
    nowUnix,
  });
}

test("journal is isolated, identity-bound and restart-readable", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    const before = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(before.version, "scheduled-acquisition-journal-v1");
    assert.equal(before.grantRef, grant.grantRef);
    assert.equal(before.databaseIdentity, "db.production");
    assert.equal(before.budgetWindow.attempts, 0);

    const after = initializeScheduledAcquisitionJournal({
      journalPath,
      installationId: grant.installationId,
      databaseIdentity: grant.databaseIdentity,
      policyIdentity: grant.policyIdentity,
      grantRef: grant.grantRef,
      nowUnix: NOW + 10,
      runtimeEpoch: "epoch-2",
      maxBytes: grant.journalPolicy.maxBytes,
    });
    assert.equal(after.budgetWindow.attempts, 0);
    assert.equal(after.runtimeEpoch, "epoch-1");
  });
});

test("atomic pre-dispatch reservation consumes durable attempt/request/OAuth/runtime budgets", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    reserve(journalPath, grant, "run-1");
    const journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(journal.runs[0].state, "reserved");
    assert.equal(journal.budgetWindow.attempts, 1);
    assert.equal(journal.budgetWindow.httpAttempts, 2);
    assert.equal(journal.budgetWindow.oauthAttempts, 1);
    assert.equal(journal.budgetWindow.runtimeMs, 5_000);
    assert.equal(journal.budgetWindow.unitAttempts[UNIT], 1);
  });
});

test("unresolved reservation survives restart and prevents a second reservation", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    reserve(journalPath, grant, "run-1");
    assert.throws(
      () => reserveScheduledAcquisitionRun({
        journalPath,
        grant,
        runId: "run-2",
        runtimeEpoch: "epoch-2",
        unitIds: [UNIT],
        candidatePlanDigest: CANDIDATE,
        effectivePlanDigest: EFFECTIVE,
        initialStateBinding: stateBinding(),
        nowUnix: NOW + 60,
      }),
      (error) => error.code === "scheduler_attempt_unresolved",
    );
    const journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(journal.budgetWindow.attempts, 1);
  });
});

test("transient failure backoff progresses durably with stable bounded jitter", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    let now = NOW;
    const lowerBounds = [900, 1800, 3600, 7200, 21600, 21600];
    for (let index = 0; index < lowerBounds.length; index += 1) {
      const runId = `run-${index}`;
      reserve(journalPath, grant, runId, now);
      markScheduledAcquisitionRunStarted({ journalPath, grant, runId, runtimeEpoch: "epoch-1", nowUnix: now });
      completeScheduledAcquisitionRun({
        journalPath,
        grant,
        runId,
        outcomeCategory: "transient_failure",
        finalStateBinding: stateBinding(),
        nowUnix: now,
      });
      const journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
      const unit = journal.units[UNIT];
      const delay = unit.nextAttemptNotBeforeUnix - now;
      assert.ok(delay >= lowerBounds[index]);
      assert.ok(delay <= lowerBounds[index] + Math.min(300, Math.floor(lowerBounds[index] / 10)));
      assert.equal(
        stableJitterSeconds({ grantRef: grant.grantRef, unitId: UNIT, failureStreak: index + 1, baseSeconds: lowerBounds[index] }),
        delay - lowerBounds[index],
      );
      now = unit.nextAttemptNotBeforeUnix;
    }
  }, makeGrant({
    unitBudgets: { [UNIT]: { attemptLimit: 16, httpAttemptLimit: 0, oauthAttemptLimit: 0, runtimeMsLimit: 1 } },
    rollingBudget: { windowSeconds: 604_800, attemptLimit: 32, httpAttemptLimit: 0, oauthAttemptLimit: 0, runtimeMsLimit: 32 },
  }));
});

test("TTL/due state cannot bypass persisted backoff and rate-limit lower bounds", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    reserve(journalPath, grant, "run-1");
    completeScheduledAcquisitionRun({
      journalPath,
      grant,
      runId: "run-1",
      outcomeCategory: "rate_limited",
      finalStateBinding: stateBinding(),
      retryNotBeforeUnix: NOW + 7200,
      nowUnix: NOW,
    });
    const journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    const eligibility = inspectScheduledAcquisitionUnitState({ journal, unitId: UNIT, nowUnix: NOW + 3600 });
    assert.equal(eligibility.disposition, "deferred");
    assert.equal(eligibility.reason, "rate_limit_not_before");
    assert.equal(eligibility.nextEligibleAtUnix, NOW + 7200);
  });
});

test("authentication and recovery categories park the unit until explicit recovery", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    reserve(journalPath, grant, "run-auth");
    completeScheduledAcquisitionRun({
      journalPath,
      grant,
      runId: "run-auth",
      outcomeCategory: "authentication_required",
      finalStateBinding: stateBinding(),
      nowUnix: NOW,
    });
    let journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(inspectScheduledAcquisitionUnitState({ journal, unitId: UNIT, nowUnix: NOW + 10 }).disposition, "authentication_required");

    recordScheduledAcquisitionRecovery({
      journalPath,
      grant,
      recoveryEvidenceDigest: "e".repeat(64),
      unitIds: [UNIT],
      nowUnix: NOW + 20,
    });
    journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(inspectScheduledAcquisitionUnitState({ journal, unitId: UNIT, nowUnix: NOW + 20 }).disposition, "eligible");
  });
});

test("per-unit and rolling budgets fail closed and survive restart", async (t) => {
  const grant = makeGrant({
    unitBudgets: { [UNIT]: { attemptLimit: 1, httpAttemptLimit: 1, oauthAttemptLimit: 1, runtimeMsLimit: 1000 } },
    rollingBudget: { windowSeconds: 86_400, attemptLimit: 1, httpAttemptLimit: 1, oauthAttemptLimit: 1, runtimeMsLimit: 1000 },
  });
  await withJournal(t, async ({ journalPath }) => {
    reserve(journalPath, grant, "run-1");
    completeScheduledAcquisitionRun({ journalPath, grant, runId: "run-1", outcomeCategory: "completed", finalStateBinding: stateBinding(), nowUnix: NOW });
    const journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    const budget = inspectScheduledAcquisitionBudget({ journal, grant, unitIds: [UNIT], nowUnix: NOW + 1 });
    assert.equal(budget.allowed, false);
    assert.match(budget.reason, /budget_exhausted$/);
  }, grant);
});

test("corrupt or unexpectedly missing accounting state never resets authority", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    const value = JSON.parse(fs.readFileSync(journalPath, "utf8"));
    delete value.budgetWindow.oauthAttempts;
    fs.writeFileSync(journalPath, JSON.stringify(value));
    assert.throws(
      () => readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes }),
      (error) => error.code === "scheduled_acquisition_journal_corrupt",
    );
    fs.unlinkSync(journalPath);
    assert.throws(() => readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes }));
  });
});

test("scheduler single-flight admits one winner, defers known active and fails closed on ambiguity", async (t) => {
  await withJournal(t, async ({ journalPath }) => {
    const first = acquireScheduledAcquisitionSingleFlight({
      journalPath,
      runId: "run-1",
      runtimeEpoch: "epoch-1",
      nowUnix: NOW,
    });
    assert.equal(first.acquired, true);

    const active = acquireScheduledAcquisitionSingleFlight({
      journalPath,
      runId: "run-2",
      runtimeEpoch: "epoch-1",
      nowUnix: NOW,
      priorLiveness: { state: "active", runId: "run-1" },
    });
    assert.equal(active.acquired, false);
    assert.equal(active.reason, "scheduler_invocation_active");
    assert.equal(active.recoveryRequired, false);

    const ambiguous = acquireScheduledAcquisitionSingleFlight({
      journalPath,
      runId: "run-3",
      runtimeEpoch: "epoch-2",
      nowUnix: NOW,
    });
    assert.equal(ambiguous.acquired, false);
    assert.equal(ambiguous.recoveryRequired, true);

    assert.equal(releaseScheduledAcquisitionSingleFlight(first.lease).released, true);
  });
});

test("explicit recovered liveness can clear scheduler-owned residue but never by age", async (t) => {
  await withJournal(t, async ({ journalPath }) => {
    const first = acquireScheduledAcquisitionSingleFlight({ journalPath, runId: "run-old", runtimeEpoch: "epoch-old", nowUnix: NOW });
    assert.equal(first.acquired, true);
    const recovered = acquireScheduledAcquisitionSingleFlight({
      journalPath,
      runId: "run-new",
      runtimeEpoch: "epoch-new",
      nowUnix: NOW + 86400,
      priorLiveness: { state: "recovered", runId: "run-old" },
    });
    assert.equal(recovered.acquired, true);
    releaseScheduledAcquisitionSingleFlight(recovered.lease);
  });
});

test("routine no-op receipt retention is deterministically bounded", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    for (let index = 0; index < 12; index += 1) {
      recordScheduledAcquisitionNoopReceipt({
        journalPath,
        grant,
        runId: `noop-${index}`,
        candidatePlanDigest: CANDIDATE,
        effectivePlanDigest: EFFECTIVE,
        reason: "all_sources_fresh",
        nowUnix: NOW + index,
      });
    }
    const journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(journal.receipts.length, grant.journalPolicy.maxNoopReceipts);
    assert.equal(journal.receipts.at(-1).runId, "noop-11");
  });
});
