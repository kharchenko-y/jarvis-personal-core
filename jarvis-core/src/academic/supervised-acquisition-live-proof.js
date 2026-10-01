import path from "node:path";
import { randomUUID } from "node:crypto";

import { sha256 } from "../canonical.js";
import { ACADEMIC_FRESHNESS_POLICY } from "../freshness.js";
import { verifyReplay } from "../replay.js";
import { inspectWorldStateAccess } from "../world-state-access-ownership.js";
import {
  createSupervisedAcquisitionAuthority,
  runSupervisedAcademicAcquisitionCycle,
} from "./supervised-acquisition-cycle.js";

export const CONTROLLED_TWO_CYCLE_PROOF_VERSION = "controlled-academic-two-cycle-sequence-v1";

const SHA256 = /^[a-f0-9]{64}$/;
const CYCLE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;
const MOODLE_KEYS = Object.freeze(Object.keys(ACADEMIC_FRESHNESS_POLICY.sources));

export class ControlledTwoCycleProofError extends Error {
  constructor(message, code = "controlled_two_cycle_proof_error", cause) {
    super(message, { cause });
    this.name = "ControlledTwoCycleProofError";
    this.code = code;
  }
}

export async function runControlledAcademicTwoCycleProof({
  dbPath,
  plan,
  initialReplayDigest,
  createOperations,
  nowUnix = Math.floor(Date.now() / 1_000),
  createCycleId = ({ ordinal }) => "acq1-live-" + ordinal + "-" + randomUUID(),
  publicationMaxWaitMs = 5_000,
} = {}) {
  const databasePath = normalizeAbsolutePath(dbPath);
  requireAllAdmittedPlan(plan);
  requireDigest(initialReplayDigest, "initialReplayDigest");
  if (typeof createOperations !== "function") {
    throw new ControlledTwoCycleProofError("createOperations must be a function", "invalid_live_proof_configuration");
  }
  if (typeof createCycleId !== "function") {
    throw new ControlledTwoCycleProofError("createCycleId must be a function", "invalid_live_proof_configuration");
  }
  if (!Number.isInteger(nowUnix) || nowUnix < 0) {
    throw new ControlledTwoCycleProofError("nowUnix must be a non-negative integer", "invalid_live_proof_configuration");
  }
  if (!Number.isInteger(publicationMaxWaitMs) || publicationMaxWaitMs < 0 || publicationMaxWaitMs > 5_000) {
    throw new ControlledTwoCycleProofError("publicationMaxWaitMs is out of bounds", "invalid_live_proof_configuration");
  }

  const initialReplay = requireCanonicalReplay(databasePath, "initial_replay_unavailable");
  if (initialReplay.actualDigest !== initialReplayDigest) {
    return proofEnvelope({
      status: "proof_failed",
      stopReason: "initial_generation_mismatch",
      initialReplayDigest,
      finalReplayDigest: null,
      cycles: [],
      continuityVerified: false,
    });
  }

  const cycles = [];
  let nextInitialDigest = initialReplayDigest;

  for (let ordinal = 1; ordinal <= 2; ordinal += 1) {
    const cycleId = createCycleId({ ordinal });
    requireCycleId(cycleId);
    let bundle;
    try {
      bundle = await createOperations(Object.freeze({ ordinal, cycleId }));
    } catch {
      return proofEnvelope({
        status: "proof_failed",
        stopReason: "operations_factory_failed",
        initialReplayDigest,
        finalReplayDigest: null,
        cycles,
        continuityVerified: false,
      });
    }
    if (!bundle || typeof bundle !== "object"
      || !bundle.operations || typeof bundle.operations !== "object"
      || typeof bundle.snapshotEvidence !== "function") {
      throw new ControlledTwoCycleProofError(
        "createOperations returned an invalid proof bundle",
        "invalid_live_proof_operations",
      );
    }

    const authority = createSupervisedAcquisitionAuthority({ approved: true });
    let result;
    try {
      result = await runSupervisedAcademicAcquisitionCycle({
        dbPath: databasePath,
        cycleId,
        executionAuthority: authority,
        initialReplayDigest: nextInitialDigest,
        plan,
        operations: bundle.operations,
        nowUnix: nowUnix + ordinal - 1,
        publicationMaxWaitMs,
      });
    } catch {
      return proofEnvelope({
        status: "proof_failed",
        stopReason: "coordinator_execution_rejected",
        initialReplayDigest,
        finalReplayDigest: null,
        cycles,
        continuityVerified: false,
      });
    }

    if (!coordinatorCycleCanContribute(result)) {
      const replay = safelyInspectFailureReplay(databasePath);
      const access = safelyInspectFailureAccess(databasePath);
      cycles.push(buildCycleRecord({
        ordinal,
        cycleId,
        result,
        replay,
        access,
        evidence: null,
      }));
      return proofEnvelope({
        status: "proof_failed",
        stopReason: "cycle_not_verified",
        initialReplayDigest,
        finalReplayDigest: null,
        cycles,
        continuityVerified: false,
      });
    }

    let evidence;
    try {
      evidence = normalizeCycleEvidence(await bundle.snapshotEvidence());
    } catch {
      return proofEnvelope({
        status: "proof_failed",
        stopReason: "proof_evidence_invalid",
        initialReplayDigest,
        finalReplayDigest: null,
        cycles,
        continuityVerified: false,
      });
    }

    const replay = requireCanonicalReplay(databasePath, "post_cycle_replay_unavailable");
    const access = inspectWorldStateAccess(databasePath);
    const cycle = buildCycleRecord({
      ordinal,
      cycleId,
      result,
      replay,
      access,
      evidence,
    });
    cycles.push(cycle);

    const accepted = cycle.status === "completed"
      && cycle.recoveryRequired === false
      && typeof cycle.finalReplayDigest === "string"
      && cycle.finalReplayDigest === cycle.canonicalReplayDigest
      && cycle.canonicalReplayMatched === true
      && cycle.ownershipCleared === true
      && cycle.coordinatorRetryCount === 0
      && cycle.outcomes.length === 3
      && cycle.outcomes.every((outcome) => outcome.status === "verified" && outcome.retryCount === 0)
      && evidence.providerReadsVerified === true;

    if (!accepted) {
      return proofEnvelope({
        status: "proof_failed",
        stopReason: "cycle_not_verified",
        initialReplayDigest,
        finalReplayDigest: null,
        cycles,
        continuityVerified: false,
      });
    }

    if (ordinal === 2) {
      const first = cycles[0];
      const continuityVerified = cycle.initialReplayDigest === first.finalReplayDigest
        && evidence.ownerFingerprint !== first.evidence.ownerFingerprint
        && disjoint(evidence.barrierFingerprints, first.evidence.barrierFingerprints)
        && disjoint(evidence.artifactFingerprints, first.evidence.artifactFingerprints);
      if (!continuityVerified) {
        return proofEnvelope({
          status: "proof_failed",
          stopReason: "two_cycle_continuity_failed",
          initialReplayDigest,
          finalReplayDigest: null,
          cycles,
          continuityVerified: false,
        });
      }
    }

    nextInitialDigest = cycle.finalReplayDigest;
  }

  return proofEnvelope({
    status: "verified_two_cycle_sequence",
    stopReason: null,
    initialReplayDigest,
    finalReplayDigest: cycles[1].finalReplayDigest,
    cycles,
    continuityVerified: true,
  });
}

function proofEnvelope({
  status,
  stopReason,
  initialReplayDigest,
  finalReplayDigest,
  cycles,
  continuityVerified,
}) {
  return Object.freeze({
    version: CONTROLLED_TWO_CYCLE_PROOF_VERSION,
    status,
    stopReason,
    planMode: "controlled_repeat_all_admitted_readonly_sources",
    cycleCount: cycles.length,
    initialReplayDigest,
    finalReplayDigest,
    cycles: Object.freeze([...cycles]),
    continuityVerified,
    evidenceAuthority: "injected_untrusted",
    authoritativeLiveProof: false,
    providerWriteAuthorized: false,
    externalWriteAuthorized: false,
    schedulerAuthorized: false,
    modelExecutionPerformed: false,
    semanticGmailAuthority: false,
    teamsTrustedAuthority: false,
    urlsRecorded: false,
    headersRecorded: false,
    bodiesRecorded: false,
    credentialsRecorded: false,
    providerContentRecorded: false,
  });
}

function safelyInspectFailureReplay(dbPath) {
  try {
    return verifyReplay(dbPath);
  } catch {
    return null;
  }
}

function safelyInspectFailureAccess(dbPath) {
  try {
    return inspectWorldStateAccess(dbPath);
  } catch {
    return null;
  }
}

function coordinatorCycleCanContribute(result) {
  return result?.status === "completed"
    && result.recoveryRequired === false
    && typeof result.finalReplayDigest === "string"
    && SHA256.test(result.finalReplayDigest)
    && result.coordinatorRetryCount === 0
    && Array.isArray(result.outcomes)
    && result.outcomes.length === 3
    && result.outcomes.every(
      (outcome) => outcome?.status === "verified" && outcome.retryCount === 0,
    );
}

function buildCycleRecord({
  ordinal,
  cycleId,
  result,
  replay,
  access,
  evidence,
}) {
  return Object.freeze({
    ordinal,
    cycleIdHash: sha256(cycleId),
    status: result.status,
    stopReason: result.stopReason,
    recoveryRequired: result.recoveryRequired,
    initialReplayDigest: result.initialReplayDigest,
    finalReplayDigest: result.finalReplayDigest,
    initialOwnerGeneration: result.initialOwnerGeneration,
    finalOwnerGeneration: result.finalOwnerGeneration,
    outcomes: Object.freeze(result.outcomes.map((outcome) => Object.freeze({
      source: outcome.source,
      status: outcome.status,
      phase: outcome.phase,
      errorCode: outcome.errorCode ?? null,
      recoveryCode: outcome.recoveryCode ?? null,
      retryCount: outcome.retryCount,
    }))),
    coordinatorRetryCount: result.coordinatorRetryCount,
    canonicalReplayMatched: replay === null ? null : replay.matched === true,
    canonicalReplayDigest: replay?.actualDigest ?? null,
    ownershipCleared: access === null ? null : access.owner === null && access.publication === null,
    evidence,
  });
}

function normalizeCycleEvidence(value) {
  if (!value || typeof value !== "object"
    || !SHA256.test(value.ownerFingerprint || "")
    || !Array.isArray(value.barrierFingerprints) || value.barrierFingerprints.length !== 2
    || !Array.isArray(value.artifactFingerprints) || value.artifactFingerprints.length !== 2) {
    throw new ControlledTwoCycleProofError("Cycle proof evidence is invalid", "invalid_cycle_proof_evidence");
  }
  for (const values of [value.barrierFingerprints, value.artifactFingerprints]) {
    if (new Set(values).size !== values.length || values.some((item) => !SHA256.test(item || ""))) {
      throw new ControlledTwoCycleProofError("Cycle proof identity evidence is invalid", "invalid_cycle_proof_evidence");
    }
  }

  const telemetry = Object.freeze({
    moodle: normalizeProviderTelemetry(value.telemetry?.moodle, "moodle"),
    calendar: normalizeProviderTelemetry(value.telemetry?.calendar, "calendar"),
    gmail: normalizeProviderTelemetry(value.telemetry?.gmail, "gmail"),
  });
  const providerReadsVerified = Object.values(telemetry).every(
    (entry) => entry.providerHttpAttempts > 0 && entry.providerHttpLimitReached === false,
  );

  return Object.freeze({
    ownerFingerprint: value.ownerFingerprint,
    barrierFingerprints: Object.freeze([...value.barrierFingerprints]),
    artifactFingerprints: Object.freeze([...value.artifactFingerprints]),
    telemetry,
    providerReadsVerified,
  });
}

function normalizeProviderTelemetry(value, provider) {
  if (!value || typeof value !== "object"
    || value.provider !== provider
    || !Number.isInteger(value.providerHttpAttempts) || value.providerHttpAttempts < 0 || value.providerHttpAttempts > 10_000
    || !Number.isInteger(value.oauthHttpAttempts) || value.oauthHttpAttempts < 0 || value.oauthHttpAttempts > 10_000
    || !Number.isInteger(value.totalHttpAttempts)
    || value.totalHttpAttempts !== value.providerHttpAttempts + value.oauthHttpAttempts
    || typeof value.providerHttpLimitReached !== "boolean"
    || typeof value.oauthHttpLimitReached !== "boolean") {
    throw new ControlledTwoCycleProofError("Provider telemetry is invalid", "invalid_provider_telemetry");
  }
  return Object.freeze({
    provider,
    providerHttpAttempts: value.providerHttpAttempts,
    oauthHttpAttempts: value.oauthHttpAttempts,
    totalHttpAttempts: value.totalHttpAttempts,
    providerHttpLimitReached: value.providerHttpLimitReached,
    oauthHttpLimitReached: value.oauthHttpLimitReached,
  });
}

function requireAllAdmittedPlan(plan) {
  if (!plan || !Array.isArray(plan.sources) || plan.sources.length !== 3) {
    throw new ControlledTwoCycleProofError("Proof plan is invalid", "invalid_live_proof_plan");
  }
  const [moodle, calendar, gmail] = plan.sources;
  if (moodle?.source !== "moodle" || moodle.decision !== "refresh"
    || moodle.sourceKeys?.join("\0") !== MOODLE_KEYS.join("\0")
    || calendar?.source !== "calendar" || calendar.decision !== "refresh"
    || gmail?.source !== "gmail" || gmail.decision !== "refresh") {
    throw new ControlledTwoCycleProofError(
      "Controlled live proof requires all admitted read-only source groups",
      "invalid_live_proof_plan",
    );
  }
}

function requireCanonicalReplay(dbPath, code) {
  let replay;
  try {
    replay = verifyReplay(dbPath);
  } catch (cause) {
    throw new ControlledTwoCycleProofError("World State replay could not be verified", code, cause);
  }
  if (replay?.matched !== true || !SHA256.test(replay.actualDigest || "")) {
    throw new ControlledTwoCycleProofError("World State replay did not match", code);
  }
  return replay;
}

function requireDigest(value, name) {
  if (typeof value !== "string" || !SHA256.test(value)) {
    throw new ControlledTwoCycleProofError(name + " must be a sha256 digest", "invalid_live_proof_configuration");
  }
}

function requireCycleId(value) {
  if (typeof value !== "string" || !CYCLE_ID.test(value)) {
    throw new ControlledTwoCycleProofError("cycle id is invalid", "invalid_cycle_id");
  }
}

function normalizeAbsolutePath(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 4_096 || !path.isAbsolute(value)) {
    throw new ControlledTwoCycleProofError("dbPath must be a bounded absolute path", "invalid_live_proof_configuration");
  }
  return path.resolve(value);
}

function disjoint(left, right) {
  const set = new Set(left);
  return right.every((value) => !set.has(value));
}
