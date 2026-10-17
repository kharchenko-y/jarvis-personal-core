import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { sha256 } from "../src/canonical.js";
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
  inspectScheduledAcquisitionMutationLock,
  inspectScheduledAcquisitionUnitState,
  markScheduledAcquisitionRunStarted,
  readScheduledAcquisitionJournal,
  recordScheduledAcquisitionNoopReceipt,
  recordScheduledAcquisitionRecovery,
  recoverScheduledAcquisitionMutationLock,
  releaseScheduledAcquisitionSingleFlight,
  reserveScheduledAcquisitionRun,
  stableJitterSeconds,
  SCHEDULED_ACQUISITION_MUTATION_LOCK_VERSION,
} from "../src/academic/scheduled-acquisition-journal.js";

const NOW = 1_800_000_000;
const REPLAY = "a".repeat(64);
const DURABLE = "b".repeat(64);
const CANDIDATE = "c".repeat(64);
const EFFECTIVE = "d".repeat(64);
const UNIT = "calendar:grouped";
const SECOND_UNIT = "gmail:health_receipts";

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

function reserve(journalPath, grant, runId, nowUnix = NOW, unitIds = [UNIT]) {
  return reserveScheduledAcquisitionRun({
    journalPath,
    grant,
    runId,
    runtimeEpoch: "epoch-1",
    unitIds,
    candidatePlanDigest: CANDIDATE,
    effectivePlanDigest: EFFECTIVE,
    initialStateBinding: stateBinding(),
    nowUnix,
  });
}

function recoveryArgs({ journalPath, grant, recoveryKind, runIds = [], unitIds = [UNIT], nowUnix = NOW + 20 }) {
  return {
    journalPath,
    grant,
    recoveryKind,
    recoveryEvidenceDigest: "e".repeat(64),
    operatorStateDigest: "f".repeat(64),
    runIds,
    unitIds,
    nowUnix,
  };
}

test("journal is isolated, identity-bound and restart-readable", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    const before = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(before.version, "scheduled-acquisition-journal-v2");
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

test("authentication parking requires explicit reauthorization evidence, not a generic digest", async (t) => {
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

    assert.throws(
      () => recordScheduledAcquisitionRecovery({
        journalPath,
        grant,
        recoveryEvidenceDigest: "e".repeat(64),
        unitIds: [UNIT],
        nowUnix: NOW + 20,
      }),
      (error) => error.code === "scheduled_acquisition_recovery_invalid",
    );
    journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(journal.units[UNIT].authenticationRequired, true);

    recordScheduledAcquisitionRecovery(recoveryArgs({ journalPath, grant, recoveryKind: "authentication_reauthorized" }));
    journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(inspectScheduledAcquisitionUnitState({ journal, unitId: UNIT, nowUnix: NOW + 20 }).disposition, "eligible");
    assert.match(journal.units[UNIT].lastRecoveryRef, /^sha256:[a-f0-9]{64}$/);
  });
});

test("permission parking also requires explicit reviewed reauthorization kind", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    reserve(journalPath, grant, "run-permission");
    completeScheduledAcquisitionRun({ journalPath, grant, runId: "run-permission", outcomeCategory: "permission_denied", finalStateBinding: stateBinding(), nowUnix: NOW });
    let journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(journal.units[UNIT].authorizationBlocked, true);
    assert.throws(
      () => recordScheduledAcquisitionRecovery(recoveryArgs({ journalPath, grant, recoveryKind: "authentication_reauthorized" })),
      (error) => error.code === "scheduled_acquisition_recovery_state_mismatch",
    );
    journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(journal.units[UNIT].authorizationBlocked, true);
    recordScheduledAcquisitionRecovery(recoveryArgs({ journalPath, grant, recoveryKind: "permission_reauthorized" }));
    journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(journal.units[UNIT].authorizationBlocked, false);
  });
});

test("partial or empty recovery evidence cannot resolve a multi-unit uncertain run", async (t) => {
  const grant = makeGrant({ admittedUnits: [UNIT, SECOND_UNIT] });
  await withJournal(t, async ({ journalPath }) => {
    reserve(journalPath, grant, "multi-run", NOW, [UNIT, SECOND_UNIT]);
    for (const [runIds, unitIds] of [
      [[], [UNIT, SECOND_UNIT]],
      [["multi-run"], []],
      [["multi-run"], [UNIT]],
    ]) {
      assert.throws(
        () => recordScheduledAcquisitionRecovery(recoveryArgs({
          journalPath,
          grant,
          recoveryKind: "uncertain_run_reconciled",
          runIds,
          unitIds,
        })),
        (error) => error.code === "scheduled_acquisition_recovery_scope_mismatch",
      );
      const journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
      assert.equal(journal.runs[0].state, "reserved");
    }

    recordScheduledAcquisitionRecovery(recoveryArgs({
      journalPath,
      grant,
      recoveryKind: "uncertain_run_reconciled",
      runIds: ["multi-run"],
      unitIds: [UNIT, SECOND_UNIT],
    }));
    const journal = readScheduledAcquisitionJournal({ journalPath, maxBytes: grant.journalPolicy.maxBytes });
    assert.equal(journal.runs[0].state, "completed");
    assert.equal(journal.runs[0].uncertain, true);
    assert.equal(journal.runs[0].outcomeCategory, "unknown");
  }, grant);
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
    const first = acquireScheduledAcquisitionSingleFlight({ journalPath, runId: "run-1", runtimeEpoch: "epoch-1", nowUnix: NOW });
    assert.equal(first.acquired, true);
    const active = acquireScheduledAcquisitionSingleFlight({ journalPath, runId: "run-2", runtimeEpoch: "epoch-1", nowUnix: NOW, priorLiveness: { state: "active", runId: "run-1" } });
    assert.equal(active.acquired, false);
    assert.equal(active.reason, "scheduler_invocation_active");
    assert.equal(active.recoveryRequired, false);
    const ambiguous = acquireScheduledAcquisitionSingleFlight({ journalPath, runId: "run-3", runtimeEpoch: "epoch-2", nowUnix: NOW });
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

test("journal mutation-lock crash residue requires exact liveness recovery and is never age-reclaimed", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    const mutationId = "mutation.crashed";
    const lockPath = `${journalPath}.write-lock`;
    fs.writeFileSync(lockPath, JSON.stringify({
      version: SCHEDULED_ACQUISITION_MUTATION_LOCK_VERSION,
      journalPathHash: sha256(path.resolve(journalPath)),
      mutationId,
    }) + "\n");

    assert.equal(inspectScheduledAcquisitionMutationLock({ journalPath }).mutationId, mutationId);
    assert.throws(
      () => recordScheduledAcquisitionNoopReceipt({
        journalPath,
        grant,
        runId: "blocked-mutation",
        candidatePlanDigest: CANDIDATE,
        effectivePlanDigest: EFFECTIVE,
        reason: "all_sources_fresh",
        nowUnix: NOW + 86_400,
      }),
      (error) => error.code === "scheduled_acquisition_journal_mutation_liveness_ambiguous",
    );
    assert.equal(fs.existsSync(lockPath), true);

    const active = recoverScheduledAcquisitionMutationLock({
      journalPath,
      maxBytes: grant.journalPolicy.maxBytes,
      priorLiveness: { state: "active", mutationId },
    });
    assert.equal(active.recovered, false);
    assert.equal(active.recoveryRequired, false);
    assert.equal(fs.existsSync(lockPath), true);

    const mismatched = recoverScheduledAcquisitionMutationLock({
      journalPath,
      maxBytes: grant.journalPolicy.maxBytes,
      priorLiveness: { state: "recovered", mutationId: "mutation.other" },
    });
    assert.equal(mismatched.recoveryRequired, true);
    assert.equal(fs.existsSync(lockPath), true);

    const recovered = recoverScheduledAcquisitionMutationLock({
      journalPath,
      maxBytes: grant.journalPolicy.maxBytes,
      priorLiveness: { state: "recovered", mutationId },
    });
    assert.equal(recovered.recovered, true);
    assert.equal(fs.existsSync(lockPath), false);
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

test("v2 journal refuses byte-identical legacy v1 and lacks implicit recovery", async (t) => {
  await withJournal(t, async ({ journalPath, grant }) => {
    const legacy = JSON.parse(fs.readFileSync(journalPath,"utf8"));
    legacy.version = "scheduled-acquisition-journal-v1";
    delete legacy.budgetWindow.lastChargeAtUnix;
    fs.writeFileSync(journalPath,JSON.stringify(legacy));
    const bytes = fs.readFileSync(journalPath);
    assert.throws(() => readScheduledAcquisitionJournal({
      journalPath,maxBytes:grant.journalPolicy.maxBytes
    }), error => error.code === "scheduled_acquisition_journal_corrupt");
    assert.throws(() => initializeScheduledAcquisitionJournal({
      journalPath,installationId:grant.installationId,databaseIdentity:grant.databaseIdentity,
      policyIdentity:grant.policyIdentity,grantRef:grant.grantRef,nowUnix:NOW+1,
      runtimeEpoch:"epoch-new",maxBytes:grant.journalPolicy.maxBytes
    }));
    assert.deepEqual(fs.readFileSync(journalPath),bytes,"legacy journal was rewritten");
  });
});

test("conservative trailing accounting holds charges across anchored boundary and long execution", async(t)=>{
  const grant=makeGrant({
    unitBudgets:{[UNIT]:{attemptLimit:8,httpAttemptLimit:1,oauthAttemptLimit:1,runtimeMsLimit:1000}},
    rollingBudget:{windowSeconds:60,attemptLimit:1,httpAttemptLimit:1,oauthAttemptLimit:1,runtimeMsLimit:1000},
  });
  await withJournal(t,async({journalPath})=>{
    reserve(journalPath,grant,"long-run",NOW);
    markScheduledAcquisitionRunStarted({journalPath,grant,runId:"long-run",runtimeEpoch:"epoch-1",nowUnix:NOW+59});
    const pending=readScheduledAcquisitionJournal({journalPath,maxBytes:grant.journalPolicy.maxBytes});
    assert.equal(inspectScheduledAcquisitionBudget({journal:pending,grant,unitIds:[UNIT],nowUnix:NOW+120}).allowed,false,
      "unresolved attempt was discharged by window rollover");
    completeScheduledAcquisitionRun({journalPath,grant,runId:"long-run",
      outcomeCategory:"completed",finalStateBinding:stateBinding(),nowUnix:NOW+121});
    for(const at of [NOW+59,NOW+60,NOW+120,NOW+180]){
      const j=readScheduledAcquisitionJournal({journalPath,maxBytes:grant.journalPolicy.maxBytes});
      assert.equal(inspectScheduledAcquisitionBudget({journal:j,grant,unitIds:[UNIT],nowUnix:at}).allowed,false,
        "charge vanished before terminal completion + full window");
    }
    const before=readScheduledAcquisitionJournal({journalPath,maxBytes:grant.journalPolicy.maxBytes});
    assert.equal(before.budgetWindow.lastChargeAtUnix,NOW+121);
    assert.equal(inspectScheduledAcquisitionBudget({journal:before,grant,unitIds:[UNIT],nowUnix:NOW+181}).allowed,true);
    assert.equal(readScheduledAcquisitionJournal({journalPath,maxBytes:grant.journalPolicy.maxBytes}).budgetWindow.attempts,1,
      "read-only inspection mutated durable accounting");
    reserve(journalPath,grant,"after-safe-window",NOW+181);
    assert.equal(readScheduledAcquisitionJournal({journalPath,maxBytes:grant.journalPolicy.maxBytes}).budgetWindow.attempts,1);
  },grant);
});

test("essential uncertain proof wins count capacity and overflow fails before durable debit",async(t)=>{
  const grant=makeGrant({
    unitBudgets:{[UNIT]:{attemptLimit:40,httpAttemptLimit:0,oauthAttemptLimit:0,runtimeMsLimit:1}},
    rollingBudget:{windowSeconds:86400,attemptLimit:40,httpAttemptLimit:0,oauthAttemptLimit:0,runtimeMsLimit:100},
    journalPolicy:{maxBytes:1048576,maxRuns:16,maxNoopReceipts:4}
  });
  await withJournal(t,async({journalPath})=>{
    for(let i=0;i<15;i++){
      const at=NOW+i*2;
      reserve(journalPath,grant,"uncertain-"+i,at);
      recordScheduledAcquisitionRecovery(recoveryArgs({
        journalPath,grant,recoveryKind:"uncertain_run_reconciled",
        runIds:["uncertain-"+i],nowUnix:at+1
      }));
    }
    reserve(journalPath,grant,"ordinary",NOW+30);
    completeScheduledAcquisitionRun({
      journalPath,grant,runId:"ordinary",outcomeCategory:"completed",
      finalStateBinding:stateBinding(),nowUnix:NOW+30
    });
    reserve(journalPath,grant,"sixteenth-protected",NOW+31);
    let j=readScheduledAcquisitionJournal({journalPath,maxBytes:grant.journalPolicy.maxBytes});
    assert.equal(j.runs.length,16);
    assert.equal(j.runs.filter(run=>run.uncertain).length,15);
    assert.ok(!j.runs.some(run=>run.runId==="ordinary"),"ordinary retention displaced protected proof");
    recordScheduledAcquisitionRecovery(recoveryArgs({
      journalPath,grant,recoveryKind:"uncertain_run_reconciled",
      runIds:["sixteenth-protected"],nowUnix:NOW+32
    }));
    const bytes=fs.readFileSync(journalPath);
    assert.throws(()=>reserve(journalPath,grant,"denied-17",NOW+33),
      error=>error.code==="scheduler_journal_capacity_exhausted");
    assert.deepEqual(fs.readFileSync(journalPath),bytes);
    j=readScheduledAcquisitionJournal({journalPath,maxBytes:grant.journalPolicy.maxBytes});
    assert.equal(j.runs.filter(run=>run.uncertain).length,16);
    assert.equal(j.runs.some(run=>run.runId==="denied-17"),false);
  },grant);
});

test("byte capacity fails atomically instead of deleting uncertain records",async(t)=>{
  const grant=makeGrant({
    unitBudgets:{[UNIT]:{attemptLimit:40,httpAttemptLimit:0,oauthAttemptLimit:0,runtimeMsLimit:1}},
    rollingBudget:{windowSeconds:86400,attemptLimit:40,httpAttemptLimit:0,oauthAttemptLimit:0,runtimeMsLimit:100},
    journalPolicy:{maxBytes:16384,maxRuns:32,maxNoopReceipts:1}
  });
  await withJournal(t,async({journalPath})=>{
    let count=0,failed=false;
    for(let i=0;i<30;i++){
      const before=fs.readFileSync(journalPath);
      try{reserve(journalPath,grant,"byte-"+i,NOW+i*2);}
      catch(error){
        assert.ok(["scheduler_journal_capacity_exhausted","scheduled_acquisition_journal_budget_exceeded"].includes(error.code));
        assert.deepEqual(fs.readFileSync(journalPath),before);
        failed=true;break;
      }
      recordScheduledAcquisitionRecovery(recoveryArgs({
        journalPath,grant,recoveryKind:"uncertain_run_reconciled",
        runIds:["byte-"+i],nowUnix:NOW+i*2+1
      }));
      count++;
    }
    assert.ok(failed && count>0,"bounded fixture never reached a storage ceiling");
    const j=readScheduledAcquisitionJournal({journalPath,maxBytes:grant.journalPolicy.maxBytes});
    assert.equal(j.runs.length,count);
    assert.ok(j.runs.every(run=>run.uncertain));
  },grant);
});

test("atomic reservation validates unit block even without a caller revision digest",async(t)=>{
  await withJournal(t,async({journalPath,grant})=>{
    reserve(journalPath,grant,"auth-seed");
    completeScheduledAcquisitionRun({journalPath,grant,runId:"auth-seed",
      outcomeCategory:"authentication_required",finalStateBinding:stateBinding(),nowUnix:NOW});
    const before=fs.readFileSync(journalPath);
    assert.throws(()=>reserve(journalPath,grant,"stale-selected",NOW+1),
      e=>e.code==="scheduler_unit_no_longer_eligible");
    assert.deepEqual(fs.readFileSync(journalPath),before);
  });
});
