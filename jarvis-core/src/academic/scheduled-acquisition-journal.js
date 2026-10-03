import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { canonicalJson, sha256 } from "../canonical.js";
import {
  SCHEDULED_ACQUISITION_UNIT_ORDER,
  validateScheduledAcquisitionGrant,
} from "./scheduled-acquisition-grant.js";

export const SCHEDULED_ACQUISITION_JOURNAL_VERSION = "scheduled-acquisition-journal-v1";
export const SCHEDULED_ACQUISITION_BACKOFF_POLICY_VERSION = "scheduled-acquisition-backoff-v1";
export const SCHEDULED_ACQUISITION_TRANSIENT_BACKOFF_SECONDS = Object.freeze([
  15 * 60,
  30 * 60,
  60 * 60,
  2 * 60 * 60,
  6 * 60 * 60,
]);

export const SCHEDULED_ACQUISITION_OUTCOME_CATEGORIES = Object.freeze([
  "completed",
  "transient_failure",
  "rate_limited",
  "authentication_required",
  "permission_denied",
  "malformed_result",
  "replay_integrity_failure",
  "recovery_required",
  "unknown",
]);

const JOURNAL_KEYS = Object.freeze([
  "version",
  "installationId",
  "databaseIdentity",
  "policyIdentity",
  "grantRef",
  "createdAtUnix",
  "updatedAtUnix",
  "lastWallUnix",
  "runtimeEpoch",
  "budgetWindow",
  "units",
  "runs",
  "receipts",
]);
const BUDGET_WINDOW_KEYS = Object.freeze([
  "startedAtUnix",
  "attempts",
  "httpAttempts",
  "oauthAttempts",
  "runtimeMs",
  "unitAttempts",
]);
const UNIT_STATE_KEYS = Object.freeze([
  "failureStreak",
  "nextAttemptNotBeforeUnix",
  "rateLimitNotBeforeUnix",
  "authenticationRequired",
  "authorizationBlocked",
  "recoveryRequired",
  "lastOutcome",
  "lastCompletedAtUnix",
]);
const RUN_KEYS = Object.freeze([
  "runId",
  "runtimeEpoch",
  "state",
  "unitIds",
  "candidatePlanDigest",
  "effectivePlanDigest",
  "initialStateBinding",
  "reservedAtUnix",
  "startedAtUnix",
  "completedAtUnix",
  "outcomeCategory",
  "finalStateBinding",
  "reservedBudget",
  "artifactRefs",
  "uncertain",
]);
const STATE_BINDING_KEYS = Object.freeze(["replayDigest", "durableFingerprint"]);
const RESERVED_BUDGET_KEYS = Object.freeze(["attempts", "httpAttempts", "oauthAttempts", "runtimeMs", "unitAttempts"]);
const RECEIPT_KEYS = Object.freeze([
  "runId",
  "kind",
  "status",
  "recordedAtUnix",
  "reason",
  "candidatePlanDigest",
  "effectivePlanDigest",
  "nextEligibleAtUnix",
]);
const LOCK_KEYS = Object.freeze(["version", "journalPathHash", "runId", "runtimeEpoch", "acquiredAtUnix"]);
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const DIGEST = /^[a-f0-9]{64}$/;
const ARTIFACT_REF = /^sha256:[a-f0-9]{64}$/;
const activeLeases = new WeakSet();
const outcomeSet = new Set(SCHEDULED_ACQUISITION_OUTCOME_CATEGORIES);
const unitSet = new Set(SCHEDULED_ACQUISITION_UNIT_ORDER);

export class ScheduledAcquisitionJournalError extends Error {
  constructor(message, code = "scheduled_acquisition_journal_invalid", cause = undefined) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "ScheduledAcquisitionJournalError";
    this.code = code;
  }
}

export function initializeScheduledAcquisitionJournal({
  journalPath,
  installationId,
  databaseIdentity,
  policyIdentity,
  grantRef,
  nowUnix,
  runtimeEpoch,
  maxBytes,
} = {}) {
  const target = normalizeAbsolutePath(journalPath);
  requireIdentifier(installationId, "installationId");
  requireIdentifier(databaseIdentity, "databaseIdentity");
  requireIdentifier(policyIdentity, "policyIdentity");
  requireGrantRef(grantRef);
  requireIdentifier(runtimeEpoch, "runtimeEpoch");
  requireUnix(nowUnix, "nowUnix");
  requireBoundedInteger(maxBytes, 16_384, 16 * 1024 * 1024, "maxBytes");
  ensureParentDirectory(target);

  if (fs.existsSync(target)) {
    const journal = readScheduledAcquisitionJournal({ journalPath: target, maxBytes });
    assertJournalIdentity(journal, { installationId, databaseIdentity, policyIdentity, grantRef });
    return journal;
  }

  const units = Object.fromEntries(SCHEDULED_ACQUISITION_UNIT_ORDER.map((unitId) => [unitId, emptyUnitState()]));
  const unitAttempts = Object.fromEntries(SCHEDULED_ACQUISITION_UNIT_ORDER.map((unitId) => [unitId, 0]));
  const journal = {
    version: SCHEDULED_ACQUISITION_JOURNAL_VERSION,
    installationId,
    databaseIdentity,
    policyIdentity,
    grantRef,
    createdAtUnix: nowUnix,
    updatedAtUnix: nowUnix,
    lastWallUnix: nowUnix,
    runtimeEpoch,
    budgetWindow: {
      startedAtUnix: nowUnix,
      attempts: 0,
      httpAttempts: 0,
      oauthAttempts: 0,
      runtimeMs: 0,
      unitAttempts,
    },
    units,
    runs: [],
    receipts: [],
  };
  writeExclusiveJournal(target, journal, maxBytes);
  return validateJournal(journal, maxBytes);
}

export function readScheduledAcquisitionJournal({ journalPath, maxBytes } = {}) {
  const target = normalizeAbsolutePath(journalPath);
  requireBoundedInteger(maxBytes, 16_384, 16 * 1024 * 1024, "maxBytes");
  let raw;
  try {
    const stat = fs.statSync(target);
    if (!stat.isFile() || stat.size > maxBytes) throw journalError("Scheduler journal file is missing, non-regular or over budget");
    raw = fs.readFileSync(target, "utf8");
  } catch (cause) {
    if (cause instanceof ScheduledAcquisitionJournalError) throw cause;
    throw new ScheduledAcquisitionJournalError("Scheduler journal cannot be read", "scheduled_acquisition_journal_unavailable", cause);
  }
  let value;
  try { value = JSON.parse(raw); }
  catch (cause) { throw new ScheduledAcquisitionJournalError("Scheduler journal JSON is corrupt", "scheduled_acquisition_journal_corrupt", cause); }
  return validateJournal(value, maxBytes);
}

export function acquireScheduledAcquisitionSingleFlight({
  journalPath,
  runId,
  runtimeEpoch,
  nowUnix,
  priorLiveness = null,
} = {}) {
  const target = normalizeAbsolutePath(journalPath);
  requireIdentifier(runId, "runId");
  requireIdentifier(runtimeEpoch, "runtimeEpoch");
  requireUnix(nowUnix, "nowUnix");
  const lockPath = schedulerLockPath(target);
  const lockRecord = {
    version: "scheduled-acquisition-single-flight-v1",
    journalPathHash: sha256(target),
    runId,
    runtimeEpoch,
    acquiredAtUnix: nowUnix,
  };

  try {
    fs.writeFileSync(lockPath, JSON.stringify(lockRecord) + "\n", { encoding: "utf8", flag: "wx", mode: 0o600 });
    const lease = Object.freeze({
      version: "scheduled-acquisition-single-flight-lease-v1",
      journalPath: target,
      lockPath,
      runId,
      runtimeEpoch,
    });
    activeLeases.add(lease);
    return Object.freeze({ acquired: true, reason: null, recoveryRequired: false, lease });
  } catch (cause) {
    if (cause?.code !== "EEXIST") {
      throw new ScheduledAcquisitionJournalError("Scheduler single-flight lock cannot be created", "scheduler_single_flight_unavailable", cause);
    }
  }

  const existing = readSchedulerLock(lockPath, target);
  const liveness = normalizePriorLiveness(priorLiveness, existing);
  if (liveness.state === "active") {
    return Object.freeze({ acquired: false, reason: "scheduler_invocation_active", recoveryRequired: false, lease: null });
  }
  if (liveness.state === "recovered") {
    removeExactSchedulerLock(lockPath, existing);
    return acquireScheduledAcquisitionSingleFlight({
      journalPath: target,
      runId,
      runtimeEpoch,
      nowUnix,
      priorLiveness: null,
    });
  }
  return Object.freeze({ acquired: false, reason: "scheduler_liveness_ambiguous", recoveryRequired: true, lease: null });
}

export function releaseScheduledAcquisitionSingleFlight(lease) {
  if (!lease || typeof lease !== "object" || !activeLeases.has(lease)) {
    throw journalError("Scheduler single-flight lease is invalid", "scheduler_single_flight_invalid");
  }
  const current = readSchedulerLock(lease.lockPath, lease.journalPath);
  if (current.runId !== lease.runId || current.runtimeEpoch !== lease.runtimeEpoch) {
    throw journalError("Scheduler single-flight lock no longer matches the lease", "scheduler_single_flight_mismatch");
  }
  removeExactSchedulerLock(lease.lockPath, current);
  activeLeases.delete(lease);
  return Object.freeze({ released: true, runId: lease.runId });
}

export function inspectScheduledAcquisitionUnitState({ journal, unitId, nowUnix } = {}) {
  const value = validateJournal(journal, Number.MAX_SAFE_INTEGER);
  requireUnit(unitId);
  requireUnix(nowUnix, "nowUnix");
  const state = value.units[unitId];
  let disposition = "eligible";
  let reason = null;
  let nextEligibleAtUnix = null;
  if (state.recoveryRequired) {
    disposition = "recovery_required";
    reason = "unit_recovery_required";
  } else if (state.authenticationRequired) {
    disposition = "authentication_required";
    reason = "unit_authentication_required";
  } else if (state.authorizationBlocked) {
    disposition = "authorization_blocked";
    reason = "unit_authorization_blocked";
  } else {
    const lowerBound = maxNullable(state.nextAttemptNotBeforeUnix, state.rateLimitNotBeforeUnix);
    if (lowerBound !== null && nowUnix < lowerBound) {
      disposition = "deferred";
      reason = state.rateLimitNotBeforeUnix !== null && lowerBound === state.rateLimitNotBeforeUnix
        ? "rate_limit_not_before"
        : "backoff_not_before";
      nextEligibleAtUnix = lowerBound;
    }
  }
  return Object.freeze({ unitId, disposition, reason, nextEligibleAtUnix, state });
}

export function inspectScheduledAcquisitionBudget({ journal, grant, unitIds, nowUnix } = {}) {
  const validatedGrant = validateScheduledAcquisitionGrant(grant);
  let value = validateJournal(journal, validatedGrant.journalPolicy.maxBytes);
  assertJournalIdentity(value, validatedGrant);
  requireUnix(nowUnix, "nowUnix");
  const selected = normalizeUnitIds(unitIds);
  value = rollBudgetWindow(value, validatedGrant, nowUnix);
  const required = requestedBudget(validatedGrant, selected);
  const budget = value.budgetWindow;

  for (const unitId of selected) {
    if (budget.unitAttempts[unitId] + 1 > validatedGrant.unitBudgets[unitId].attemptLimit) {
      return Object.freeze({ allowed: false, reason: "unit_attempt_budget_exhausted", required, journal: value });
    }
  }
  if (budget.attempts + required.attempts > validatedGrant.rollingBudget.attemptLimit
    || budget.httpAttempts + required.httpAttempts > validatedGrant.rollingBudget.httpAttemptLimit
    || budget.oauthAttempts + required.oauthAttempts > validatedGrant.rollingBudget.oauthAttemptLimit
    || budget.runtimeMs + required.runtimeMs > validatedGrant.rollingBudget.runtimeMsLimit) {
    return Object.freeze({ allowed: false, reason: "rolling_budget_exhausted", required, journal: value });
  }
  return Object.freeze({ allowed: true, reason: null, required, journal: value });
}

export function reserveScheduledAcquisitionRun({
  journalPath,
  grant,
  runId,
  runtimeEpoch,
  unitIds,
  candidatePlanDigest,
  effectivePlanDigest,
  initialStateBinding,
  nowUnix,
} = {}) {
  const validatedGrant = validateScheduledAcquisitionGrant(grant);
  requireIdentifier(runId, "runId");
  requireIdentifier(runtimeEpoch, "runtimeEpoch");
  requireDigest(candidatePlanDigest, "candidatePlanDigest");
  requireDigest(effectivePlanDigest, "effectivePlanDigest");
  const stateBinding = normalizeStateBinding(initialStateBinding);
  requireUnix(nowUnix, "nowUnix");
  const selected = normalizeUnitIds(unitIds);
  if (selected.length === 0) throw journalError("Attempt reservation requires at least one acquisition unit");

  return mutateJournal({ journalPath, maxBytes: validatedGrant.journalPolicy.maxBytes }, (journal) => {
    assertJournalIdentity(journal, validatedGrant);
    assertWallClockMonotonic(journal, nowUnix);
    if (journal.runs.some((run) => run.state === "reserved" || run.state === "started")) {
      throw journalError("Unresolved scheduler attempt blocks new dispatch", "scheduler_attempt_unresolved");
    }
    let next = rollBudgetWindow(journal, validatedGrant, nowUnix);
    const budgetCheck = inspectScheduledAcquisitionBudget({ journal: next, grant: validatedGrant, unitIds: selected, nowUnix });
    if (!budgetCheck.allowed) {
      throw journalError("Scheduler acquisition budget is exhausted", "scheduler_budget_exhausted");
    }
    next = clone(next);
    const required = budgetCheck.required;
    next.budgetWindow.attempts += required.attempts;
    next.budgetWindow.httpAttempts += required.httpAttempts;
    next.budgetWindow.oauthAttempts += required.oauthAttempts;
    next.budgetWindow.runtimeMs += required.runtimeMs;
    for (const unitId of selected) next.budgetWindow.unitAttempts[unitId] += 1;
    next.runs.push({
      runId,
      runtimeEpoch,
      state: "reserved",
      unitIds: selected,
      candidatePlanDigest,
      effectivePlanDigest,
      initialStateBinding: stateBinding,
      reservedAtUnix: nowUnix,
      startedAtUnix: null,
      completedAtUnix: null,
      outcomeCategory: null,
      finalStateBinding: null,
      reservedBudget: required,
      artifactRefs: [],
      uncertain: false,
    });
    next.updatedAtUnix = nowUnix;
    next.lastWallUnix = Math.max(next.lastWallUnix, nowUnix);
    next.runtimeEpoch = runtimeEpoch;
    compactJournal(next, validatedGrant.journalPolicy);
    return { journal: next, result: Object.freeze({ runId, reserved: true, reservedBudget: deepFreeze(clone(required)) }) };
  });
}

export function markScheduledAcquisitionRunStarted({ journalPath, grant, runId, runtimeEpoch, nowUnix } = {}) {
  const validatedGrant = validateScheduledAcquisitionGrant(grant);
  requireIdentifier(runId, "runId");
  requireIdentifier(runtimeEpoch, "runtimeEpoch");
  requireUnix(nowUnix, "nowUnix");
  return mutateJournal({ journalPath, maxBytes: validatedGrant.journalPolicy.maxBytes }, (journal) => {
    assertJournalIdentity(journal, validatedGrant);
    assertWallClockMonotonic(journal, nowUnix);
    const next = clone(journal);
    const run = requireRun(next, runId);
    if (run.state !== "reserved" || run.runtimeEpoch !== runtimeEpoch) {
      throw journalError("Scheduler run cannot transition to started", "scheduler_run_state_invalid");
    }
    run.state = "started";
    run.startedAtUnix = nowUnix;
    next.updatedAtUnix = nowUnix;
    next.lastWallUnix = Math.max(next.lastWallUnix, nowUnix);
    return { journal: next, result: Object.freeze({ runId, started: true }) };
  });
}

export function completeScheduledAcquisitionRun({
  journalPath,
  grant,
  runId,
  outcomeCategory,
  finalStateBinding,
  nowUnix,
  retryNotBeforeUnix = null,
  artifactRefs = [],
} = {}) {
  const validatedGrant = validateScheduledAcquisitionGrant(grant);
  requireIdentifier(runId, "runId");
  if (!outcomeSet.has(outcomeCategory)) throw journalError("Scheduler outcome category is outside the closed domain");
  const finalBinding = finalStateBinding === null ? null : normalizeStateBinding(finalStateBinding);
  requireUnix(nowUnix, "nowUnix");
  if (retryNotBeforeUnix !== null) requireUnix(retryNotBeforeUnix, "retryNotBeforeUnix");
  const refs = normalizeArtifactRefs(artifactRefs);

  return mutateJournal({ journalPath, maxBytes: validatedGrant.journalPolicy.maxBytes }, (journal) => {
    assertJournalIdentity(journal, validatedGrant);
    assertWallClockMonotonic(journal, nowUnix);
    const next = clone(journal);
    const run = requireRun(next, runId);
    if (!new Set(["reserved", "started"]).has(run.state)) {
      throw journalError("Scheduler run cannot transition to completed", "scheduler_run_state_invalid");
    }
    run.state = "completed";
    run.completedAtUnix = nowUnix;
    run.outcomeCategory = outcomeCategory;
    run.finalStateBinding = finalBinding;
    run.artifactRefs = refs;
    run.uncertain = false;
    for (const unitId of run.unitIds) applyUnitOutcome(next.units[unitId], {
      unitId,
      grantRef: validatedGrant.grantRef,
      outcomeCategory,
      nowUnix,
      retryNotBeforeUnix,
    });
    next.updatedAtUnix = nowUnix;
    next.lastWallUnix = Math.max(next.lastWallUnix, nowUnix);
    compactJournal(next, validatedGrant.journalPolicy);
    return { journal: next, result: Object.freeze({ runId, completed: true, outcomeCategory }) };
  });
}

export function recordScheduledAcquisitionNoopReceipt({
  journalPath,
  grant,
  runId,
  candidatePlanDigest,
  effectivePlanDigest,
  reason,
  nextEligibleAtUnix = null,
  nowUnix,
} = {}) {
  const validatedGrant = validateScheduledAcquisitionGrant(grant);
  requireIdentifier(runId, "runId");
  requireDigest(candidatePlanDigest, "candidatePlanDigest");
  requireDigest(effectivePlanDigest, "effectivePlanDigest");
  requireIdentifier(reason, "reason");
  requireUnix(nowUnix, "nowUnix");
  if (nextEligibleAtUnix !== null) requireUnix(nextEligibleAtUnix, "nextEligibleAtUnix");
  return mutateJournal({ journalPath, maxBytes: validatedGrant.journalPolicy.maxBytes }, (journal) => {
    assertJournalIdentity(journal, validatedGrant);
    assertWallClockMonotonic(journal, nowUnix);
    const next = clone(journal);
    next.receipts.push({
      runId,
      kind: "reconciliation",
      status: "no_op",
      recordedAtUnix: nowUnix,
      reason,
      candidatePlanDigest,
      effectivePlanDigest,
      nextEligibleAtUnix,
    });
    next.updatedAtUnix = nowUnix;
    next.lastWallUnix = Math.max(next.lastWallUnix, nowUnix);
    compactJournal(next, validatedGrant.journalPolicy);
    return { journal: next, result: Object.freeze({ recorded: true, runId }) };
  });
}

export function recordScheduledAcquisitionRecovery({
  journalPath,
  grant,
  recoveryEvidenceDigest,
  unitIds,
  nowUnix,
} = {}) {
  const validatedGrant = validateScheduledAcquisitionGrant(grant);
  requireDigest(recoveryEvidenceDigest, "recoveryEvidenceDigest");
  const selected = normalizeUnitIds(unitIds);
  requireUnix(nowUnix, "nowUnix");
  return mutateJournal({ journalPath, maxBytes: validatedGrant.journalPolicy.maxBytes }, (journal) => {
    assertJournalIdentity(journal, validatedGrant);
    assertWallClockMonotonic(journal, nowUnix);
    const next = clone(journal);
    for (const run of next.runs) {
      if (run.state === "reserved" || run.state === "started") {
        run.state = "completed";
        run.completedAtUnix = nowUnix;
        run.outcomeCategory = "unknown";
        run.finalStateBinding = null;
        run.artifactRefs = ["sha256:" + recoveryEvidenceDigest];
        run.uncertain = true;
      }
    }
    for (const unitId of selected) {
      next.units[unitId].authenticationRequired = false;
      next.units[unitId].authorizationBlocked = false;
      next.units[unitId].recoveryRequired = false;
    }
    next.updatedAtUnix = nowUnix;
    next.lastWallUnix = Math.max(next.lastWallUnix, nowUnix);
    compactJournal(next, validatedGrant.journalPolicy);
    return { journal: next, result: Object.freeze({ recovered: true, recoveryEvidenceDigest }) };
  });
}

function applyUnitOutcome(state, { unitId, grantRef, outcomeCategory, nowUnix, retryNotBeforeUnix }) {
  state.lastOutcome = outcomeCategory;
  state.lastCompletedAtUnix = nowUnix;
  if (outcomeCategory === "completed") {
    state.failureStreak = 0;
    state.nextAttemptNotBeforeUnix = null;
    state.rateLimitNotBeforeUnix = null;
    state.authenticationRequired = false;
    state.authorizationBlocked = false;
    state.recoveryRequired = false;
    return;
  }
  if (outcomeCategory === "transient_failure") {
    state.failureStreak += 1;
    const base = SCHEDULED_ACQUISITION_TRANSIENT_BACKOFF_SECONDS[
      Math.min(state.failureStreak - 1, SCHEDULED_ACQUISITION_TRANSIENT_BACKOFF_SECONDS.length - 1)
    ];
    const jitter = stableJitterSeconds({ grantRef, unitId, failureStreak: state.failureStreak, baseSeconds: base });
    state.nextAttemptNotBeforeUnix = Math.max(nowUnix + base + jitter, retryNotBeforeUnix ?? 0);
    return;
  }
  if (outcomeCategory === "rate_limited") {
    state.rateLimitNotBeforeUnix = retryNotBeforeUnix ?? nowUnix + 6 * 60 * 60;
    state.nextAttemptNotBeforeUnix = maxNullable(state.nextAttemptNotBeforeUnix, state.rateLimitNotBeforeUnix);
    return;
  }
  if (outcomeCategory === "authentication_required") {
    state.authenticationRequired = true;
    return;
  }
  if (outcomeCategory === "permission_denied") {
    state.authorizationBlocked = true;
    return;
  }
  state.recoveryRequired = true;
}

export function stableJitterSeconds({ grantRef, unitId, failureStreak, baseSeconds } = {}) {
  requireGrantRef(grantRef);
  requireUnit(unitId);
  requireBoundedInteger(failureStreak, 1, 1_000_000, "failureStreak");
  requireBoundedInteger(baseSeconds, 1, 86_400, "baseSeconds");
  const maxJitter = Math.min(300, Math.floor(baseSeconds / 10));
  if (maxJitter <= 0) return 0;
  const value = Number.parseInt(sha256(`${grantRef}\0${unitId}\0${failureStreak}`).slice(0, 8), 16);
  return value % (maxJitter + 1);
}

function requestedBudget(grant, selected) {
  const unitAttempts = Object.fromEntries(SCHEDULED_ACQUISITION_UNIT_ORDER.map((unitId) => [unitId, selected.includes(unitId) ? 1 : 0]));
  return deepFreeze({
    attempts: selected.length,
    httpAttempts: selected.reduce((sum, unitId) => sum + grant.unitBudgets[unitId].httpAttemptLimit, 0),
    oauthAttempts: selected.reduce((sum, unitId) => sum + grant.unitBudgets[unitId].oauthAttemptLimit, 0),
    runtimeMs: selected.reduce((sum, unitId) => sum + grant.unitBudgets[unitId].runtimeMsLimit, 0),
    unitAttempts,
  });
}

function rollBudgetWindow(journal, grant, nowUnix) {
  if (nowUnix < journal.budgetWindow.startedAtUnix + grant.rollingBudget.windowSeconds) return journal;
  const next = clone(journal);
  next.budgetWindow = {
    startedAtUnix: nowUnix,
    attempts: 0,
    httpAttempts: 0,
    oauthAttempts: 0,
    runtimeMs: 0,
    unitAttempts: Object.fromEntries(SCHEDULED_ACQUISITION_UNIT_ORDER.map((unitId) => [unitId, 0])),
  };
  return next;
}

function compactJournal(journal, policy) {
  const unresolved = journal.runs.filter((run) => run.state !== "completed" || run.uncertain === true);
  const completed = journal.runs.filter((run) => run.state === "completed" && run.uncertain === false);
  const keepCompleted = completed.slice(-Math.max(0, policy.maxRuns - unresolved.length));
  journal.runs = [...unresolved, ...keepCompleted].slice(-policy.maxRuns);
  journal.receipts = journal.receipts.slice(-policy.maxNoopReceipts);
}

function mutateJournal({ journalPath, maxBytes }, mutator) {
  const target = normalizeAbsolutePath(journalPath);
  const lockPath = `${target}.write-lock`;
  let fd;
  try {
    fd = fs.openSync(lockPath, "wx", 0o600);
  } catch (cause) {
    throw new ScheduledAcquisitionJournalError("Scheduler journal mutation lock is unavailable", "scheduled_acquisition_journal_busy", cause);
  }
  try {
    const current = readScheduledAcquisitionJournal({ journalPath: target, maxBytes });
    const mutation = mutator(current);
    const next = validateJournal(mutation.journal, maxBytes);
    writeJournalAtomic(target, next, maxBytes);
    return mutation.result;
  } finally {
    try { if (fd !== undefined) fs.closeSync(fd); } catch {}
    try { fs.unlinkSync(lockPath); } catch {}
  }
}

function validateJournal(value, maxBytes) {
  if (!isPlainObject(value) || !hasExactKeys(value, JOURNAL_KEYS) || value.version !== SCHEDULED_ACQUISITION_JOURNAL_VERSION) {
    throw journalError("Scheduler journal has an invalid closed shape", "scheduled_acquisition_journal_corrupt");
  }
  requireIdentifier(value.installationId, "installationId");
  requireIdentifier(value.databaseIdentity, "databaseIdentity");
  requireIdentifier(value.policyIdentity, "policyIdentity");
  requireGrantRef(value.grantRef);
  requireUnix(value.createdAtUnix, "createdAtUnix");
  requireUnix(value.updatedAtUnix, "updatedAtUnix");
  requireUnix(value.lastWallUnix, "lastWallUnix");
  requireIdentifier(value.runtimeEpoch, "runtimeEpoch");
  validateBudgetWindow(value.budgetWindow);
  validateUnits(value.units);
  if (!Array.isArray(value.runs) || !Array.isArray(value.receipts)) throw journalError("Scheduler journal run/receipt state is invalid", "scheduled_acquisition_journal_corrupt");
  for (const run of value.runs) validateRun(run);
  for (const receipt of value.receipts) validateReceipt(receipt);
  const encoded = Buffer.byteLength(JSON.stringify(value), "utf8");
  if (encoded > maxBytes) throw journalError("Scheduler journal exceeds its storage budget", "scheduled_acquisition_journal_budget_exceeded");
  return deepFreeze(clone(value));
}

function validateBudgetWindow(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, BUDGET_WINDOW_KEYS)) throw journalError("Scheduler budget window is corrupt", "scheduled_acquisition_journal_corrupt");
  requireUnix(value.startedAtUnix, "startedAtUnix");
  for (const key of ["attempts", "httpAttempts", "oauthAttempts", "runtimeMs"]) requireNonNegative(value[key], key);
  if (!isPlainObject(value.unitAttempts) || !hasExactKeys(value.unitAttempts, SCHEDULED_ACQUISITION_UNIT_ORDER)) throw journalError("Per-unit attempt accounting is corrupt", "scheduled_acquisition_journal_corrupt");
  for (const count of Object.values(value.unitAttempts)) requireNonNegative(count, "unitAttempts");
}

function validateUnits(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, SCHEDULED_ACQUISITION_UNIT_ORDER)) throw journalError("Scheduler unit state is corrupt", "scheduled_acquisition_journal_corrupt");
  for (const state of Object.values(value)) {
    if (!isPlainObject(state) || !hasExactKeys(state, UNIT_STATE_KEYS)) throw journalError("Scheduler unit record is corrupt", "scheduled_acquisition_journal_corrupt");
    requireNonNegative(state.failureStreak, "failureStreak");
    for (const key of ["nextAttemptNotBeforeUnix", "rateLimitNotBeforeUnix", "lastCompletedAtUnix"]) if (state[key] !== null) requireUnix(state[key], key);
    for (const key of ["authenticationRequired", "authorizationBlocked", "recoveryRequired"]) if (typeof state[key] !== "boolean") throw journalError("Scheduler unit block state is corrupt", "scheduled_acquisition_journal_corrupt");
    if (state.lastOutcome !== null && !outcomeSet.has(state.lastOutcome)) throw journalError("Scheduler unit outcome is corrupt", "scheduled_acquisition_journal_corrupt");
  }
}

function validateRun(run) {
  if (!isPlainObject(run) || !hasExactKeys(run, RUN_KEYS)) throw journalError("Scheduler run record is corrupt", "scheduled_acquisition_journal_corrupt");
  requireIdentifier(run.runId, "runId");
  requireIdentifier(run.runtimeEpoch, "runtimeEpoch");
  if (!["reserved", "started", "completed"].includes(run.state)) throw journalError("Scheduler run state is corrupt", "scheduled_acquisition_journal_corrupt");
  normalizeUnitIds(run.unitIds);
  requireDigest(run.candidatePlanDigest, "candidatePlanDigest");
  requireDigest(run.effectivePlanDigest, "effectivePlanDigest");
  normalizeStateBinding(run.initialStateBinding);
  requireUnix(run.reservedAtUnix, "reservedAtUnix");
  if (run.startedAtUnix !== null) requireUnix(run.startedAtUnix, "startedAtUnix");
  if (run.completedAtUnix !== null) requireUnix(run.completedAtUnix, "completedAtUnix");
  if (run.outcomeCategory !== null && !outcomeSet.has(run.outcomeCategory)) throw journalError("Scheduler run outcome is corrupt", "scheduled_acquisition_journal_corrupt");
  if (run.finalStateBinding !== null) normalizeStateBinding(run.finalStateBinding);
  validateReservedBudget(run.reservedBudget);
  normalizeArtifactRefs(run.artifactRefs);
  if (typeof run.uncertain !== "boolean") throw journalError("Scheduler run uncertainty state is corrupt", "scheduled_acquisition_journal_corrupt");
}

function validateReservedBudget(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, RESERVED_BUDGET_KEYS)) throw journalError("Reserved scheduler budget is corrupt", "scheduled_acquisition_journal_corrupt");
  for (const key of ["attempts", "httpAttempts", "oauthAttempts", "runtimeMs"]) requireNonNegative(value[key], key);
  if (!isPlainObject(value.unitAttempts) || !hasExactKeys(value.unitAttempts, SCHEDULED_ACQUISITION_UNIT_ORDER)) throw journalError("Reserved unit budget is corrupt", "scheduled_acquisition_journal_corrupt");
}

function validateReceipt(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, RECEIPT_KEYS)) throw journalError("Scheduler receipt is corrupt", "scheduled_acquisition_journal_corrupt");
  requireIdentifier(value.runId, "runId");
  if (value.kind !== "reconciliation" || value.status !== "no_op") throw journalError("Scheduler receipt kind/status is corrupt", "scheduled_acquisition_journal_corrupt");
  requireUnix(value.recordedAtUnix, "recordedAtUnix");
  requireIdentifier(value.reason, "reason");
  requireDigest(value.candidatePlanDigest, "candidatePlanDigest");
  requireDigest(value.effectivePlanDigest, "effectivePlanDigest");
  if (value.nextEligibleAtUnix !== null) requireUnix(value.nextEligibleAtUnix, "nextEligibleAtUnix");
}

function assertJournalIdentity(journal, binding) {
  const grantRef = binding.grantRef;
  if (journal.installationId !== binding.installationId
    || journal.databaseIdentity !== binding.databaseIdentity
    || journal.policyIdentity !== binding.policyIdentity
    || journal.grantRef !== grantRef) {
    throw journalError("Scheduler journal identity does not match recurring authority", "scheduled_acquisition_journal_identity_mismatch");
  }
}

function assertWallClockMonotonic(journal, nowUnix) {
  if (nowUnix < journal.lastWallUnix) {
    throw journalError("Backward wall-clock movement makes persisted scheduler authority uncertain", "scheduler_clock_uncertain");
  }
}

function emptyUnitState() {
  return {
    failureStreak: 0,
    nextAttemptNotBeforeUnix: null,
    rateLimitNotBeforeUnix: null,
    authenticationRequired: false,
    authorizationBlocked: false,
    recoveryRequired: false,
    lastOutcome: null,
    lastCompletedAtUnix: null,
  };
}

function normalizeStateBinding(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, STATE_BINDING_KEYS)) throw journalError("World State binding is invalid");
  requireDigest(value.replayDigest, "replayDigest");
  requireDigest(value.durableFingerprint, "durableFingerprint");
  return deepFreeze({ replayDigest: value.replayDigest, durableFingerprint: value.durableFingerprint });
}

function normalizeArtifactRefs(value) {
  if (!Array.isArray(value) || value.length > 16) throw journalError("Scheduler artifact references are invalid");
  const seen = new Set();
  const result = [];
  for (const ref of value) {
    if (typeof ref !== "string" || !ARTIFACT_REF.test(ref) || seen.has(ref)) throw journalError("Scheduler artifact reference is invalid");
    seen.add(ref);
    result.push(ref);
  }
  return result;
}

function normalizeUnitIds(value) {
  if (!Array.isArray(value)) throw journalError("Scheduler acquisition unit list is invalid");
  const seen = new Set();
  for (const unitId of value) {
    requireUnit(unitId);
    if (seen.has(unitId)) throw journalError("Scheduler acquisition unit list contains duplicates");
    seen.add(unitId);
  }
  return SCHEDULED_ACQUISITION_UNIT_ORDER.filter((unitId) => seen.has(unitId));
}

function normalizePriorLiveness(value, existing) {
  if (value === null || value === undefined) return Object.freeze({ state: "ambiguous" });
  if (!isPlainObject(value) || !hasExactKeys(value, ["state", "runId"]) || !["active", "recovered", "ambiguous"].includes(value.state)) {
    throw journalError("Prior scheduler liveness evidence is invalid", "scheduler_liveness_invalid");
  }
  if (value.runId !== existing.runId) return Object.freeze({ state: "ambiguous" });
  return Object.freeze({ state: value.state });
}

function readSchedulerLock(lockPath, journalPath) {
  let value;
  try {
    const stat = fs.statSync(lockPath);
    if (!stat.isFile() || stat.size > 4_096) throw new Error("invalid lock");
    value = JSON.parse(fs.readFileSync(lockPath, "utf8"));
  } catch (cause) {
    throw new ScheduledAcquisitionJournalError("Scheduler single-flight state is corrupt", "scheduler_liveness_ambiguous", cause);
  }
  if (!isPlainObject(value) || !hasExactKeys(value, LOCK_KEYS)
    || value.version !== "scheduled-acquisition-single-flight-v1"
    || value.journalPathHash !== sha256(journalPath)) {
    throw journalError("Scheduler single-flight state is corrupt", "scheduler_liveness_ambiguous");
  }
  requireIdentifier(value.runId, "runId");
  requireIdentifier(value.runtimeEpoch, "runtimeEpoch");
  requireUnix(value.acquiredAtUnix, "acquiredAtUnix");
  return Object.freeze(value);
}

function removeExactSchedulerLock(lockPath, expected) {
  const current = readSchedulerLock(lockPath, path.resolve(lockPath.slice(0, -".scheduler-lock".length)));
  if (canonicalJson(current) !== canonicalJson(expected)) throw journalError("Scheduler single-flight state changed", "scheduler_liveness_ambiguous");
  try { fs.unlinkSync(lockPath); }
  catch (cause) { throw new ScheduledAcquisitionJournalError("Scheduler single-flight lock cannot be removed", "scheduler_single_flight_unavailable", cause); }
}

function schedulerLockPath(journalPath) {
  return `${journalPath}.scheduler-lock`;
}

function writeExclusiveJournal(target, value, maxBytes) {
  const text = JSON.stringify(value, null, 2) + "\n";
  if (Buffer.byteLength(text, "utf8") > maxBytes) throw journalError("Scheduler journal exceeds storage budget", "scheduled_acquisition_journal_budget_exceeded");
  try { fs.writeFileSync(target, text, { encoding: "utf8", flag: "wx", mode: 0o600 }); }
  catch (cause) { throw new ScheduledAcquisitionJournalError("Scheduler journal cannot be initialized", "scheduled_acquisition_journal_write_failed", cause); }
}

function writeJournalAtomic(target, value, maxBytes) {
  const text = JSON.stringify(value, null, 2) + "\n";
  if (Buffer.byteLength(text, "utf8") > maxBytes) throw journalError("Scheduler journal exceeds storage budget", "scheduled_acquisition_journal_budget_exceeded");
  const temp = `${target}.tmp.${process.pid}.${randomUUID()}`;
  try {
    fs.writeFileSync(temp, text, { encoding: "utf8", flag: "wx", mode: 0o600 });
    fs.renameSync(temp, target);
  } catch (cause) {
    try { fs.unlinkSync(temp); } catch {}
    throw new ScheduledAcquisitionJournalError("Scheduler journal atomic write failed", "scheduled_acquisition_journal_write_failed", cause);
  }
}

function ensureParentDirectory(target) {
  const parent = path.dirname(target);
  let stat;
  try { stat = fs.statSync(parent); }
  catch (cause) { throw new ScheduledAcquisitionJournalError("Scheduler journal parent directory is unavailable", "scheduled_acquisition_journal_unavailable", cause); }
  if (!stat.isDirectory()) throw journalError("Scheduler journal parent is not a directory", "scheduled_acquisition_journal_unavailable");
}

function requireRun(journal, runId) {
  const matches = journal.runs.filter((run) => run.runId === runId);
  if (matches.length !== 1) throw journalError("Scheduler run record is missing or duplicated", "scheduler_run_state_invalid");
  return matches[0];
}

function requireUnit(unitId) {
  if (typeof unitId !== "string" || !unitSet.has(unitId)) throw journalError("Scheduler acquisition unit is outside the closed domain");
}

function requireIdentifier(value, name) {
  if (typeof value !== "string" || !IDENTIFIER.test(value)) throw journalError(`${name} is invalid`);
  return value;
}

function requireGrantRef(value) {
  if (typeof value !== "string" || !/^sgrant\.[a-f0-9]{32}$/.test(value)) throw journalError("grantRef is invalid");
}

function requireDigest(value, name) {
  if (typeof value !== "string" || !DIGEST.test(value)) throw journalError(`${name} must be a sha256 digest`);
}

function requireUnix(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) throw journalError(`${name} must be a non-negative safe integer`);
}

function requireNonNegative(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) throw journalError(`${name} must be a non-negative safe integer`, "scheduled_acquisition_journal_corrupt");
}

function requireBoundedInteger(value, min, max, name) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw journalError(`${name} is out of bounds`);
}

function normalizeAbsolutePath(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 4_096 || !path.isAbsolute(value)) throw journalError("Scheduler journal path must be a bounded absolute path");
  return path.resolve(value);
}

function maxNullable(left, right) {
  if (left === null) return right;
  if (right === null) return left;
  return Math.max(left, right);
}

function hasExactKeys(value, keys) {
  const actual = Object.keys(value).sort(binaryCompare);
  const expected = [...keys].sort(binaryCompare);
  return actual.length === expected.length && expected.every((key, index) => key === actual[index]);
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}

function binaryCompare(left, right) {
  return Buffer.from(left, "utf8").compare(Buffer.from(right, "utf8"));
}

function clone(value) {
  return structuredClone(value);
}

function journalError(message, code = "scheduled_acquisition_journal_invalid") {
  return new ScheduledAcquisitionJournalError(message, code);
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}
