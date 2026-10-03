import {
  consumeScheduledAcquisitionInvocationCapability,
} from "./scheduled-acquisition-admission.js";
import {
  completeScheduledAcquisitionRun,
  markScheduledAcquisitionRunStarted,
  releaseScheduledAcquisitionSingleFlight,
  SCHEDULED_ACQUISITION_BACKOFF_POLICY_VERSION,
  SCHEDULED_ACQUISITION_OUTCOME_CATEGORIES,
} from "./scheduled-acquisition-journal.js";
import { SCHEDULED_ACQUISITION_POLICY_VERSION } from "./scheduled-acquisition-grant.js";

export const SCHEDULED_ACQUISITION_RUNNER_VERSION = "scheduled-acquisition-one-cycle-runner-v1";

const INPUT_KEYS = Object.freeze([
  "reconciliation",
  "grant",
  "journalPath",
  "runtimeIdentity",
  "installationId",
  "databaseIdentity",
  "accounts",
  "initialStateBinding",
  "policyIdentity",
  "wallNowUnix",
  "monotonicNowMs",
  "executeSyntheticCycle",
]);
const OUTCOME_KEYS = Object.freeze([
  "status",
  "failureCategory",
  "finalStateBinding",
  "retryNotBeforeUnix",
  "artifactRefs",
  "providerCalls",
  "oauthCalls",
  "providerWriteAttempted",
  "externalWriteAttempted",
  "modelExecutionAttempted",
  "notificationAttempted",
  "semanticEmailAttempted",
]);
const STATE_BINDING_KEYS = Object.freeze(["replayDigest", "durableFingerprint"]);
const DIGEST = /^[a-f0-9]{64}$/;
const outcomeCategorySet = new Set(SCHEDULED_ACQUISITION_OUTCOME_CATEGORIES);

export class ScheduledAcquisitionRunnerError extends Error {
  constructor(message, code = "scheduled_acquisition_runner_invalid", cause = undefined) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "ScheduledAcquisitionRunnerError";
    this.code = code;
  }
}

export async function runScheduledAcquisitionOneCycle(input = {}) {
  if (!isPlainObject(input) || Object.keys(input).some((key) => !INPUT_KEYS.includes(key))) {
    throw runnerError("One-cycle runner input contains a forbidden or unknown capability", "scheduler_runner_input_invalid");
  }
  const {
    reconciliation,
    grant,
    journalPath,
    runtimeIdentity,
    installationId,
    databaseIdentity,
    accounts,
    initialStateBinding,
    policyIdentity = SCHEDULED_ACQUISITION_POLICY_VERSION,
    wallNowUnix,
    monotonicNowMs,
    executeSyntheticCycle,
  } = input;

  if (!reconciliation || reconciliation.status !== "admitted"
    || !reconciliation.invocationCapability || !reconciliation.singleFlightLease) {
    throw runnerError("One-cycle runner requires an admitted reconciliation", "scheduler_runner_not_admitted");
  }
  if (typeof executeSyntheticCycle !== "function") {
    throw runnerError("ACQ-2A requires an injected provider-free synthetic executor", "scheduler_runner_executor_invalid");
  }
  requireUnix(wallNowUnix, "wallNowUnix");
  requireMonotonic(monotonicNowMs, "monotonicNowMs");

  const runId = reconciliation.schedulerRunId;
  const lease = reconciliation.singleFlightLease;
  try {
    markScheduledAcquisitionRunStarted({
      journalPath,
      grant,
      runId,
      runtimeEpoch: reconciliation.invocationCapability.runtimeEpoch,
      nowUnix: wallNowUnix,
    });
  } catch (cause) {
    return recoveryEnvelope({ runId, reason: safeReason(cause?.code, "scheduler_journal_start_failed"), executorCalls: 0, leaseReleased: false });
  }

  let executionContract;
  try {
    executionContract = consumeScheduledAcquisitionInvocationCapability({
      capability: reconciliation.invocationCapability,
      grant,
      runtimeIdentity,
      installationId,
      databaseIdentity,
      accounts,
      candidatePlanDigest: reconciliation.candidatePlanDigest,
      effectivePlanDigest: reconciliation.effectivePlanDigest,
      initialStateBinding,
      policyIdentity,
      backoffPolicyVersion: SCHEDULED_ACQUISITION_BACKOFF_POLICY_VERSION,
      wallNowUnix,
      monotonicNowMs,
    });
  } catch (cause) {
    return recoveryEnvelope({ runId, reason: safeReason(cause?.code, "invocation_capability_invalid"), executorCalls: 0, leaseReleased: false });
  }

  let rawOutcome;
  let executorCalls = 0;
  try {
    executorCalls += 1;
    rawOutcome = await executeSyntheticCycle(executionContract);
  } catch {
    rawOutcome = syntheticFailure("unknown", initialStateBinding);
  }

  let outcome;
  try {
    outcome = normalizeSyntheticOutcome(rawOutcome, initialStateBinding);
  } catch {
    outcome = syntheticFailure("malformed_result", initialStateBinding);
  }

  const outcomeCategory = outcome.status === "completed" ? "completed"
    : outcome.status === "recovery_required" ? "recovery_required"
      : outcome.failureCategory;

  try {
    completeScheduledAcquisitionRun({
      journalPath,
      grant,
      runId,
      outcomeCategory,
      finalStateBinding: outcome.finalStateBinding,
      nowUnix: wallNowUnix,
      retryNotBeforeUnix: outcome.retryNotBeforeUnix,
      artifactRefs: outcome.artifactRefs,
    });
  } catch (cause) {
    return recoveryEnvelope({ runId, reason: safeReason(cause?.code, "scheduler_journal_completion_failed"), executorCalls, leaseReleased: false });
  }

  let leaseReleased = false;
  try {
    releaseScheduledAcquisitionSingleFlight(lease);
    leaseReleased = true;
  } catch (cause) {
    return recoveryEnvelope({ runId, reason: safeReason(cause?.code, "scheduler_single_flight_release_failed"), executorCalls, leaseReleased: false });
  }

  return Object.freeze({
    version: SCHEDULED_ACQUISITION_RUNNER_VERSION,
    schedulerRunId: runId,
    status: outcome.status === "completed" ? "completed"
      : outcome.status === "recovery_required" ? "recovery_required" : "stopped",
    reason: outcome.status === "completed" ? null : outcomeCategory,
    outcomeCategory,
    finalStateBinding: outcome.finalStateBinding,
    executorCalls,
    coordinatorRetries: 0,
    leaseReleased,
    providerCalls: 0,
    oauthCalls: 0,
    providerWriteAuthorized: false,
    externalWriteAuthorized: false,
    modelExecutionAuthorized: false,
    notificationAuthorized: false,
    semanticEmailAuthorized: false,
  });
}

function normalizeSyntheticOutcome(value, initialStateBinding) {
  if (!isPlainObject(value) || !hasExactKeys(value, OUTCOME_KEYS)) throw runnerError("Synthetic one-cycle result has an invalid closed shape");
  if (!["completed", "failed", "recovery_required"].includes(value.status)) throw runnerError("Synthetic one-cycle status is invalid");
  if (value.status === "completed" && value.failureCategory !== null) throw runnerError("Completed synthetic result cannot carry a failure category");
  if (value.status === "failed" && !outcomeCategorySet.has(value.failureCategory)) throw runnerError("Synthetic failure category is outside the closed domain");
  if (value.status === "recovery_required" && value.failureCategory !== "recovery_required") throw runnerError("Recovery-required synthetic result is malformed");
  if (value.failureCategory === "completed") throw runnerError("Failure category cannot be completed");
  const finalStateBinding = value.finalStateBinding === null
    ? null
    : normalizeStateBinding(value.finalStateBinding);
  if (value.status === "completed" && finalStateBinding === null) throw runnerError("Completed synthetic result must bind final World State");
  if (value.retryNotBeforeUnix !== null) requireUnix(value.retryNotBeforeUnix, "retryNotBeforeUnix");
  if (!Array.isArray(value.artifactRefs) || value.artifactRefs.length > 16
    || value.artifactRefs.some((ref) => typeof ref !== "string" || !/^sha256:[a-f0-9]{64}$/.test(ref))) {
    throw runnerError("Synthetic artifact references are invalid");
  }
  if (value.providerCalls !== 0 || value.oauthCalls !== 0
    || value.providerWriteAttempted !== false
    || value.externalWriteAttempted !== false
    || value.modelExecutionAttempted !== false
    || value.notificationAttempted !== false
    || value.semanticEmailAttempted !== false) {
    throw runnerError("ACQ-2A synthetic executor attempted a forbidden effect", "scheduler_forbidden_effect");
  }
  return Object.freeze({
    status: value.status,
    failureCategory: value.failureCategory,
    finalStateBinding: finalStateBinding ?? normalizeStateBinding(initialStateBinding),
    retryNotBeforeUnix: value.retryNotBeforeUnix,
    artifactRefs: Object.freeze([...value.artifactRefs]),
  });
}

function syntheticFailure(failureCategory, initialStateBinding) {
  return Object.freeze({
    status: failureCategory === "recovery_required" ? "recovery_required" : "failed",
    failureCategory,
    finalStateBinding: normalizeStateBinding(initialStateBinding),
    retryNotBeforeUnix: null,
    artifactRefs: Object.freeze([]),
  });
}

function normalizeStateBinding(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, STATE_BINDING_KEYS)) throw runnerError("Runner World State binding is invalid");
  if (!DIGEST.test(value.replayDigest || "") || !DIGEST.test(value.durableFingerprint || "")) throw runnerError("Runner World State binding digest is invalid");
  return Object.freeze({ replayDigest: value.replayDigest, durableFingerprint: value.durableFingerprint });
}

function recoveryEnvelope({ runId, reason, executorCalls, leaseReleased }) {
  return Object.freeze({
    version: SCHEDULED_ACQUISITION_RUNNER_VERSION,
    schedulerRunId: runId,
    status: "recovery_required",
    reason,
    outcomeCategory: "recovery_required",
    finalStateBinding: null,
    executorCalls,
    coordinatorRetries: 0,
    leaseReleased,
    providerCalls: 0,
    oauthCalls: 0,
    providerWriteAuthorized: false,
    externalWriteAuthorized: false,
    modelExecutionAuthorized: false,
    notificationAuthorized: false,
    semanticEmailAuthorized: false,
  });
}

function requireUnix(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) throw runnerError(`${name} must be a non-negative safe integer`);
}

function requireMonotonic(value, name) {
  if (!Number.isFinite(value) || value < 0) throw runnerError(`${name} must be a non-negative finite monotonic value`);
}

function safeReason(value, fallback) {
  return typeof value === "string" && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(value) ? value : fallback;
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

function runnerError(message, code = "scheduled_acquisition_runner_invalid") {
  return new ScheduledAcquisitionRunnerError(message, code);
}
