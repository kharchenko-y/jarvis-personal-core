import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { canonicalJson, sha256 } from "../canonical.js";
import { verifyReplay } from "../replay.js";
import { openStore } from "../store.js";
import { computeWorldStateDurableFingerprint } from "../world-state-durable-fingerprint.js";
import { acquireWorldStateReadLease } from "../world-state-access-ownership.js";
import {
  prepareGmailReadonlyStage,
} from "./gmail-readonly-stage.js";
import {
  verifyGmailReadonlyWorldState,
} from "./gmail-readonly-world-state-verifier.js";
import {
  assertActiveGmailBinding,
  readGmailSourceIdentityRegistry,
} from "./gmail-source-identity-registry.js";
import {
  planNewGmailSourceEnrollment,
} from "./gmail-source-identity-transition.js";
import {
  computeGmailEnrollmentUnaffectedDigest,
  computeGmailSourceDurableDigest,
  inspectGmailEnrollmentNewSourceFootprint,
  inspectGmailEnrollmentSequenceGapState,
  inspectGmailSourceDurableState,
} from "./gmail-new-source-enrollment-digest.js";
import {
  writeGmailSourceIdentityRegistrySnapshot,
} from "./gmail-source-identity-registry-writer.js";

export const GMAIL_NEW_SOURCE_ENROLLMENT_BASE_VERSION =
  "gmail-new-source-enrollment-base-v1";
export const GMAIL_NEW_SOURCE_ENROLLMENT_CANDIDATE_VERSION =
  "gmail-new-source-enrollment-candidate-v1";

const GMAIL_SCOPE = "academic_mail_receipts";
const EXPECTED_SCHEMA_VERSION = 3;
const LOGICAL_SOURCE_ID = /^gsrc\.[a-f0-9]{32}$/;
const SOURCE_ACCOUNT = /^gmail\.[a-f0-9]{24}$/;
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export class GmailNewSourceEnrollmentCandidateError extends Error {
  constructor(message, code = "gmail_enrollment_stage_invalid") {
    super(message);
    this.name = "GmailNewSourceEnrollmentCandidateError";
    this.code = code;
  }
}

export async function prepareGmailNewSourceEnrollmentCandidateBase({
  sourcePath,
  stagePath,
  instanceId,
  newSourceAccount,
  stageManifestPath = null,
  nowUnix = Math.floor(Date.now() / 1000),
  ownerProof = null,
} = {}) {
  validateIdentityInputs({ instanceId, newSourceAccount });
  const source = normalizeAbsolutePath(sourcePath);
  const stage = normalizeAbsolutePath(stagePath);
  if (source === stage) {
    throw failure("gmail_enrollment_stage_invalid", "Enrollment stage must differ from production source");
  }
  const manifest = stageManifestPath === null
    ? `${stage}.gmail-enrollment-stage.json`
    : normalizeAbsolutePath(stageManifestPath);

  const sourceReplay = verifyReplay(source);
  if (sourceReplay.matched !== true) {
    throw failure("gmail_enrollment_replay_mismatch", "Production source replay does not match");
  }
  const sourceDurableFingerprint = computeWorldStateDurableFingerprint(source);
  const sourceUnaffectedDigest = computeGmailEnrollmentUnaffectedDigest(source, {
    newSourceAccount,
    instanceId,
  });
  const sourceSequenceState = inspectGmailEnrollmentSequenceGapState(source);
  assertCanonicalZeroSequenceState(sourceSequenceState);

  await prepareGmailReadonlyStage({
    sourcePath: source,
    stagePath: stage,
    manifestPath: manifest,
    nowUnix,
    ownerProof,
  });

  const freshness = inspectGmailSourceDurableState(stage, {
    sourceAccount: newSourceAccount,
  });
  if (freshness.fresh !== true) {
    throw failure(
      "gmail_enrollment_new_source_not_fresh",
      "New Gmail source already has durable state before acquisition",
    );
  }

  const stageUnaffectedDigest = computeGmailEnrollmentUnaffectedDigest(stage, {
    newSourceAccount,
    instanceId,
  });
  if (stageUnaffectedDigest !== sourceUnaffectedDigest) {
    throw failure(
      "gmail_enrollment_unaffected_state_changed",
      "Prepared enrollment stage changed unaffected durable state",
    );
  }

  return deepFreeze({
    version: GMAIL_NEW_SOURCE_ENROLLMENT_BASE_VERSION,
    status: "fresh_stage_verified",
    sourcePathHash: hashPath(source),
    stagePathHash: hashPath(stage),
    stageManifestPathHash: hashPath(manifest),
    sourceReplayDigest: sourceReplay.actualDigest,
    sourceDurableFingerprint,
    sourceUnaffectedDigest,
    sourceSequenceGaps: {
      observationEvent: sourceSequenceState.observationEvent.gap,
      scopeCommit: sourceSequenceState.scopeCommit.gap,
    },
    newSourceAccount,
    instanceId,
    newSourceFresh: true,
    preAcquisitionDurableRows: freshness.totalRows,
    createdAtUnix: nowUnix,
    providerStateInherited: false,
  });
}

export async function buildGmailNewSourceEnrollmentCandidate({
  sourcePath,
  stagePath,
  candidateManifestPath = null,
  stageManifestPath = null,
  preparation,
  gmailStageEvidence,
  instanceId,
  logicalSourceId,
  newSourceAccount,
  legacySourceAccount = null,
  providerAnchor,
  activatedAtUnix,
  createdAtUnix = Math.floor(Date.now() / 1000),
  registryWriter = writeGmailSourceIdentityRegistrySnapshot,
} = {}) {
  validateIdentityInputs({ instanceId, newSourceAccount, logicalSourceId });
  if (legacySourceAccount !== null) {
    assertSourceAccount(legacySourceAccount);
    if (legacySourceAccount === newSourceAccount) {
      throw failure(
        "gmail_enrollment_registry_invalid",
        "Legacy Gmail source must differ from the new source",
      );
    }
  }
  assertUnix(activatedAtUnix, "gmail_enrollment_anchor_not_valid_for_activation");
  assertUnix(createdAtUnix, "gmail_enrollment_manifest_invalid");
  if (typeof registryWriter !== "function") {
    throw failure("gmail_enrollment_registry_invalid", "Enrollment registry writer is unavailable");
  }

  const source = normalizeAbsolutePath(sourcePath);
  const stage = normalizeAbsolutePath(stagePath);
  const manifestPath = candidateManifestPath === null
    ? `${stage}.gmail-new-source-enrollment-candidate.json`
    : normalizeAbsolutePath(candidateManifestPath);
  const preparationManifestPath = stageManifestPath === null
    ? `${stage}.gmail-enrollment-stage.json`
    : normalizeAbsolutePath(stageManifestPath);
  if (fs.existsSync(manifestPath)) {
    throw failure("gmail_enrollment_manifest_invalid", "Enrollment candidate manifest already exists");
  }

  validatePreparation(preparation, {
    sourcePath: source,
    stagePath: stage,
    stageManifestPath: preparationManifestPath,
    instanceId,
    newSourceAccount,
  });
  if (!fs.existsSync(preparationManifestPath)) {
    throw failure(
      "gmail_enrollment_stage_invalid",
      "Enrollment preparation manifest is unavailable",
    );
  }
  validateStageEvidence(gmailStageEvidence, newSourceAccount);
  validateAnchorForActivation(providerAnchor, {
    newSourceAccount,
    activatedAtUnix,
  });

  recheckProductionBase(source, preparation, {
    newSourceAccount,
    instanceId,
  });

  const legacySourceDigest = legacySourceAccount === null
    ? null
    : computeGmailSourceDurableDigest(source, { sourceAccount: legacySourceAccount });
  if (legacySourceAccount !== null) {
    const stageLegacyDigest = computeGmailSourceDurableDigest(stage, {
      sourceAccount: legacySourceAccount,
    });
    if (stageLegacyDigest !== legacySourceDigest) {
      throw failure(
        "gmail_enrollment_legacy_state_changed",
        "Legacy Gmail durable state changed in the enrollment stage",
      );
    }
  }

  const stageUnaffectedBeforeRegistry = computeGmailEnrollmentUnaffectedDigest(stage, {
    newSourceAccount,
    instanceId,
  });
  if (stageUnaffectedBeforeRegistry !== preparation.sourceUnaffectedDigest) {
    throw failure(
      "gmail_enrollment_unaffected_state_changed",
      "Enrollment stage changed durable state outside the admitted regions",
    );
  }

  assertNewSourceFootprint(stage, newSourceAccount);
  assertSequenceGapsUnchanged(stage, preparation.sourceSequenceGaps);

  const preRegistryStructure = inspectDatabaseStructure(stage, newSourceAccount);
  assertStageStructure(preRegistryStructure);

  const independentGmailProof = verifyGmailReadonlyWorldState({
    dbPath: stage,
    account: newSourceAccount,
  });
  assertPromotableGmail(independentGmailProof);

  const stageReplayBeforeRegistry = verifyReplay(stage);
  if (stageReplayBeforeRegistry.matched !== true) {
    throw failure("gmail_enrollment_replay_mismatch", "Enrollment stage replay does not match before registry transition");
  }

  const store = openStore(stage);
  let currentRegistry;
  try {
    currentRegistry = readGmailSourceIdentityRegistry({ store, instanceId });
  } catch {
    throw failure(
      "gmail_enrollment_registry_not_verified",
      "Current Gmail source identity registry is not verified",
    );
  } finally {
    store.close();
  }

  let enrollmentPlan;
  try {
    enrollmentPlan = planNewGmailSourceEnrollment({
      registry: currentRegistry,
      logicalSourceId,
      sourceAccount: newSourceAccount,
      bindingRevision: 1,
      activatedAtUnix,
      providerAnchor,
      ...(legacySourceAccount === null ? {} : {
        legacyRetirement: {
          sourceAccount: legacySourceAccount,
          retiredAtUnix: activatedAtUnix,
          reasonCode: "credential_replaced_continuity_unproven",
        },
      }),
    });
  } catch {
    throw failure(
      "gmail_enrollment_registry_invalid",
      "Gmail source identity enrollment transition is invalid",
    );
  }

  let registryCommit;
  try {
    registryCommit = await registryWriter({
      dbPath: stage,
      instanceId,
      nextRegistry: enrollmentPlan.nextRegistry,
    });
  } catch (cause) {
    if (cause?.code === "gmail_enrollment_registry_not_verified") {
      throw failure(
        "gmail_enrollment_registry_not_verified",
        "Gmail source identity registry commit was not verified",
      );
    }
    if (cause?.code === "gmail_enrollment_replay_mismatch") {
      throw failure(
        "gmail_enrollment_replay_mismatch",
        "Gmail source identity registry commit broke replay",
      );
    }
    throw failure(
      "gmail_enrollment_registry_invalid",
      "Gmail source identity registry commit failed",
    );
  }

  const final = verifyFinalCandidate({
    sourcePath: source,
    stagePath: stage,
    preparation,
    instanceId,
    logicalSourceId,
    newSourceAccount,
    legacySourceAccount,
    providerAnchor,
    legacySourceDigest,
  });

  const manifest = deepFreeze({
    version: GMAIL_NEW_SOURCE_ENROLLMENT_CANDIDATE_VERSION,
    status: "verified_enrollment_candidate",
    sourcePathHash: hashPath(source),
    stagePathHash: hashPath(stage),
    sourceReplayDigest: preparation.sourceReplayDigest,
    sourceDurableFingerprint: preparation.sourceDurableFingerprint,
    sourceUnaffectedDigest: preparation.sourceUnaffectedDigest,
    candidateReplayDigest: final.stageReplay.actualDigest,
    candidateDurableFingerprint: final.stageDurableFingerprint,
    candidateUnaffectedDigest: final.stageUnaffectedDigest,
    instanceId,
    logicalSourceId,
    bindingRevision: 1,
    newSourceAccount,
    legacySourceAccount,
    providerAnchorAttestationRef: providerAnchor.attestationRef,
    providerAnchorSubjectDigest: providerAnchor.subjectDigest,
    providerAnchorKeyId: providerAnchor.anchorKeyId,
    registryCommitRunId: registryCommit.runId,
    newGmailScopeCommitRunId: final.structure.gmailScopeCommitRunId,
    createdAtUnix,
    activatedAtUnix,
    mailboxContinuityClaimed: false,
    providerStateInherited: false,
    historicalCoverageRestored: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    publicationAuthorized: false,
  });

  assertManifestPrivacy(manifest);
  try {
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
  } catch {
    throw failure(
      "gmail_enrollment_manifest_invalid",
      "Could not write Gmail enrollment candidate manifest",
    );
  }

  return deepFreeze({
    ...manifest,
    candidateManifestCreated: true,
    stageReplayMatched: true,
    databaseIntegrity: "ok",
    schemaVersion: EXPECTED_SCHEMA_VERSION,
    activeLocks: 0,
    gmailVerifierStatus: final.gmailProof.status,
    checkpointPresent: final.gmailProof.checkpointPresent,
    checkpointValid: final.gmailProof.checkpointValid,
    queryContractBound: final.gmailProof.queryContractBound,
    bootstrapProvenancePresent: final.gmailProof.bootstrapProvenancePresent,
    projectionStatus: final.gmailProof.projectionStatus,
    projectionValid: final.gmailProof.projectionValid,
    replayEligible: final.gmailProof.replayEligible,
    verificationLineageValid: final.gmailProof.verificationLineageValid,
    gmailWriteAuthorized: false,
    externalWriteAuthorized: false,
    productionWorldStateWriteAuthorized: false,
    stagePromotionAuthorized: false,
  });
}

function verifyFinalCandidate({
  sourcePath,
  stagePath,
  preparation,
  instanceId,
  logicalSourceId,
  newSourceAccount,
  legacySourceAccount,
  providerAnchor,
  legacySourceDigest,
}) {
  recheckProductionBase(sourcePath, preparation, {
    newSourceAccount,
    instanceId,
  });

  if (legacySourceAccount !== null) {
    const finalLegacyDigest = computeGmailSourceDurableDigest(stagePath, {
      sourceAccount: legacySourceAccount,
    });
    if (finalLegacyDigest !== legacySourceDigest) {
      throw failure(
        "gmail_enrollment_legacy_state_changed",
        "Legacy Gmail durable state changed in the final enrollment candidate",
      );
    }
  }

  const stageUnaffectedDigest = computeGmailEnrollmentUnaffectedDigest(stagePath, {
    newSourceAccount,
    instanceId,
  });
  if (stageUnaffectedDigest !== preparation.sourceUnaffectedDigest) {
    throw failure(
      "gmail_enrollment_unaffected_state_changed",
      "Final enrollment candidate changed durable state outside the admitted regions",
    );
  }

  assertNewSourceFootprint(stagePath, newSourceAccount);
  assertSequenceGapsUnchanged(stagePath, preparation.sourceSequenceGaps);

  const structure = inspectDatabaseStructure(stagePath, newSourceAccount);
  assertStageStructure(structure);

  const gmailProof = verifyGmailReadonlyWorldState({
    dbPath: stagePath,
    account: newSourceAccount,
  });
  assertPromotableGmail(gmailProof);

  const stageReplay = verifyReplay(stagePath);
  if (stageReplay.matched !== true) {
    throw failure("gmail_enrollment_replay_mismatch", "Final enrollment candidate replay does not match");
  }

  const store = openStore(stagePath);
  let registry;
  try {
    registry = readGmailSourceIdentityRegistry({ store, instanceId });
  } catch {
    throw failure(
      "gmail_enrollment_registry_not_verified",
      "Final Gmail source identity registry is not verified",
    );
  } finally {
    store.close();
  }

  let active;
  try {
    active = assertActiveGmailBinding(registry, {
      logicalSourceId,
      bindingRevision: 1,
      sourceAccount: newSourceAccount,
    });
  } catch {
    throw failure(
      "gmail_enrollment_registry_invalid",
      "Final Gmail source identity active binding is invalid",
    );
  }
  if (canonicalJson(active.providerAnchor) !== canonicalJson(providerAnchor)) {
    throw failure(
      "gmail_enrollment_registry_invalid",
      "Final Gmail source identity anchor differs from enrollment evidence",
    );
  }

  const generation = registry.credentialGenerations.find((item) =>
    item.logicalSourceId === logicalSourceId
    && item.bindingRevision === 1
    && item.sourceAccount === newSourceAccount);
  if (!generation
    || generation.state !== "active"
    || canonicalJson(generation.providerAnchor) !== canonicalJson(providerAnchor)) {
    throw failure(
      "gmail_enrollment_registry_invalid",
      "Final Gmail source identity generation is invalid",
    );
  }

  const retirement = legacySourceAccount === null
    ? null
    : registry.legacyRetirements.find((item) => item.sourceAccount === legacySourceAccount);
  if (legacySourceAccount !== null
    && (!retirement
      || retirement.configurationSuccessorLogicalSourceId !== logicalSourceId
      || retirement.mailboxContinuityProven !== false
      || retirement.lineageClaimAllowed !== false)) {
    throw failure(
      "gmail_enrollment_registry_invalid",
      "Legacy Gmail retirement evidence is invalid",
    );
  }

  return {
    stageReplay,
    stageDurableFingerprint: computeWorldStateDurableFingerprint(stagePath),
    stageUnaffectedDigest,
    structure,
    gmailProof,
  };
}

function recheckProductionBase(sourcePath, preparation, {
  newSourceAccount,
  instanceId,
}) {
  const replay = verifyReplay(sourcePath);
  if (replay.matched !== true
    || replay.actualDigest !== preparation.sourceReplayDigest
    || computeWorldStateDurableFingerprint(sourcePath) !== preparation.sourceDurableFingerprint
    || computeGmailEnrollmentUnaffectedDigest(sourcePath, {
      newSourceAccount,
      instanceId,
    }) !== preparation.sourceUnaffectedDigest) {
    throw failure(
      "gmail_enrollment_source_changed",
      "Production World State changed after enrollment staging",
    );
  }
  assertCanonicalZeroSequenceState(inspectGmailEnrollmentSequenceGapState(sourcePath));
  if (inspectGmailSourceDurableState(sourcePath, {
    sourceAccount: newSourceAccount,
  }).fresh !== true) {
    throw failure(
      "gmail_enrollment_new_source_not_fresh",
      "Production base does not prove a fresh new Gmail source",
    );
  }
}

function validatePreparation(value, {
  sourcePath,
  stagePath,
  stageManifestPath,
  instanceId,
  newSourceAccount,
}) {
  if (!value
    || typeof value !== "object"
    || value.version !== GMAIL_NEW_SOURCE_ENROLLMENT_BASE_VERSION
    || value.status !== "fresh_stage_verified"
    || value.sourcePathHash !== hashPath(sourcePath)
    || value.stagePathHash !== hashPath(stagePath)
    || value.stageManifestPathHash !== hashPath(stageManifestPath)
    || value.instanceId !== instanceId
    || value.newSourceAccount !== newSourceAccount
    || value.newSourceFresh !== true
    || value.preAcquisitionDurableRows !== 0
    || value.providerStateInherited !== false
    || !isSequenceGapEvidence(value.sourceSequenceGaps)
    || typeof value.sourceReplayDigest !== "string"
    || typeof value.sourceDurableFingerprint !== "string"
    || typeof value.sourceUnaffectedDigest !== "string") {
    throw failure(
      "gmail_enrollment_new_source_not_fresh",
      "Enrollment preparation does not prove a fresh exact new Gmail source",
    );
  }
}

function validateStageEvidence(value, newSourceAccount) {
  if (!value
    || typeof value !== "object"
    || value.status !== "verified_stage_evidence"
    || value.sourceAccount !== newSourceAccount
    || value.sourceWorldStateUnchanged !== true
    || value.nonGmailStateUnchanged !== true
    || value.stageReplayMatched !== true
    || value.databaseIntegrity !== "ok"
    || value.schemaVersion !== EXPECTED_SCHEMA_VERSION
    || value.activeLocks !== 0
    || value.gmailVerifierStatus !== "verified_promotable"
    || value.checkpointPresent !== true
    || value.checkpointValid !== true
    || value.queryContractBound !== true
    || value.bootstrapProvenancePresent !== true
    || value.projectionStatus !== "verified"
    || value.projectionValid !== true
    || value.replayEligible !== true
    || value.verificationLineageValid !== true
    || value.absenceClaimAllowed !== false
    || value.teamsAbsenceClaimAllowed !== false
    || value.gmailWriteAuthorized !== false
    || value.externalWriteAuthorized !== false
    || value.productionWorldStateWriteAuthorized !== false
    || value.stagePromotionAuthorized !== false
    || value.providerContentPersistedToStage !== true
    || value.providerContentPersistedToProduction !== false
    || value.providerContentReturnedToOperator !== false
    || value.providerContentLogged !== false
    || value.queryContractRebootstrapApplied !== false) {
    throw failure(
      "gmail_enrollment_gmail_not_promotable",
      "Supplied Gmail staged evidence is not an independent promotable new-source proof",
    );
  }
}

function assertNewSourceFootprint(dbPath, newSourceAccount) {
  const footprint = inspectGmailEnrollmentNewSourceFootprint(dbPath, {
    sourceAccount: newSourceAccount,
  });
  if (footprint.valid !== true) {
    throw failure(
      "gmail_enrollment_new_source_state_unexpected",
      "New Gmail source contains durable state outside the admitted scope or entity types",
    );
  }
}

function assertSequenceGapsUnchanged(dbPath, expected) {
  if (!isSequenceGapEvidence(expected)) {
    throw failure(
      "gmail_enrollment_sequence_state_changed",
      "Enrollment base sequence-gap evidence is invalid",
    );
  }
  let actual;
  try {
    actual = inspectGmailEnrollmentSequenceGapState(dbPath);
  } catch (cause) {
    if (cause?.code === "gmail_enrollment_sequence_state_changed") {
      throw failure(
        "gmail_enrollment_sequence_state_changed",
        "Enrollment candidate sequence state is invalid",
      );
    }
    throw cause;
  }
  assertCanonicalZeroSequenceState(actual);
}

function assertCanonicalZeroSequenceState(value) {
  if (!value
    || typeof value !== "object"
    || value.observationEvent?.gap !== 0
    || value.scopeCommit?.gap !== 0) {
    throw failure(
      "gmail_enrollment_sequence_state_changed",
      "Enrollment AUTOINCREMENT sequence gaps must be zero",
    );
  }
}

function isSequenceGapEvidence(value) {
  return value
    && typeof value === "object"
    && !Array.isArray(value)
    && Object.keys(value).length === 2
    && value.observationEvent === 0
    && value.scopeCommit === 0;
}

function assertPromotableGmail(proof) {
  if (!proof
    || proof.status !== "verified_promotable"
    || proof.checkpointPresent !== true
    || proof.checkpointValid !== true
    || proof.queryContractBound !== true
    || proof.bootstrapProvenancePresent !== true
    || proof.projectionStatus !== "verified"
    || proof.projectionValid !== true
    || proof.replayEligible !== true
    || proof.verificationLineageValid !== true
    || proof.absenceClaimAllowed !== false
    || proof.teamsAbsenceClaimAllowed !== false) {
    throw failure(
      "gmail_enrollment_gmail_not_promotable",
      "Independent Gmail verifier did not prove the new source promotable",
    );
  }
}

function validateAnchorForActivation(anchor, {
  newSourceAccount,
  activatedAtUnix,
}) {
  if (!anchor
    || typeof anchor !== "object"
    || anchor.sourceAccount !== newSourceAccount
    || !Number.isSafeInteger(anchor.verifiedAtUnix)
    || !Number.isSafeInteger(anchor.validUntilUnix)
    || anchor.verifiedAtUnix > activatedAtUnix
    || anchor.validUntilUnix < activatedAtUnix) {
    throw failure(
      "gmail_enrollment_anchor_not_valid_for_activation",
      "Provider identity anchor does not cover enrollment activation",
    );
  }
}

function inspectDatabaseStructure(dbPath, newSourceAccount) {
  const lease = acquireWorldStateReadLease(dbPath);
  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: 5_000 });
    db.exec("PRAGMA query_only = ON");
    const integrity = db.prepare("PRAGMA integrity_check").get().integrity_check;
    const schemaVersion = Number(db.prepare("PRAGMA user_version").get().user_version);
    const activeLocks = Number(db.prepare(
      "SELECT COUNT(*) AS count FROM ingestion_lock",
    ).get().count);
    const commit = db.prepare(`
      SELECT run_id
      FROM scope_commit
      WHERE source_type = 'gmail' AND source_account = ? AND scope = ?
      ORDER BY id DESC LIMIT 1
    `).get(newSourceAccount, GMAIL_SCOPE);
    return {
      integrity,
      schemaVersion,
      activeLocks,
      gmailScopeCommitRunId: commit?.run_id || null,
    };
  } catch {
    throw failure(
      "gmail_enrollment_stage_invalid",
      "Could not inspect enrollment candidate database structure",
    );
  } finally {
    try { db?.close(); } finally { lease.release(); }
  }
}

function assertStageStructure(value) {
  if (!value
    || value.integrity !== "ok"
    || value.schemaVersion !== EXPECTED_SCHEMA_VERSION
    || value.activeLocks !== 0
    || typeof value.gmailScopeCommitRunId !== "string"
    || value.gmailScopeCommitRunId.length === 0) {
    throw failure(
      "gmail_enrollment_stage_invalid",
      "Enrollment stage database structure is not admissible",
    );
  }
}

function assertManifestPrivacy(manifest) {
  if (manifest.bindingRevision !== 1
    || manifest.mailboxContinuityClaimed !== false
    || manifest.providerStateInherited !== false
    || manifest.historicalCoverageRestored !== false
    || manifest.absenceClaimAllowed !== false
    || manifest.teamsAbsenceClaimAllowed !== false
    || manifest.publicationAuthorized !== false) {
    throw failure(
      "gmail_enrollment_manifest_invalid",
      "Enrollment candidate manifest authority flags are invalid",
    );
  }
}

function validateIdentityInputs({
  instanceId,
  newSourceAccount,
  logicalSourceId = null,
}) {
  if (typeof instanceId !== "string" || !INSTANCE_ID.test(instanceId)) {
    throw failure("gmail_enrollment_stage_invalid", "Jarvis instance identifier is invalid");
  }
  assertSourceAccount(newSourceAccount);
  if (logicalSourceId !== null
    && (typeof logicalSourceId !== "string" || !LOGICAL_SOURCE_ID.test(logicalSourceId))) {
    throw failure("gmail_enrollment_registry_invalid", "Gmail logical source identifier is invalid");
  }
}

function assertSourceAccount(value) {
  if (typeof value !== "string" || !SOURCE_ACCOUNT.test(value)) {
    throw failure("gmail_enrollment_stage_invalid", "Gmail source account is invalid");
  }
}

function assertUnix(value, code) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw failure(code, "Enrollment timestamp is invalid");
  }
}

function normalizeAbsolutePath(value) {
  if (typeof value !== "string"
    || value.length < 1
    || value.length > 4_096
    || !path.isAbsolute(value)) {
    throw failure("gmail_enrollment_stage_invalid", "A bounded absolute enrollment path is required");
  }
  return path.resolve(value);
}

function hashPath(value) {
  return sha256(path.resolve(value));
}

function failure(code, message) {
  return new GmailNewSourceEnrollmentCandidateError(message, code);
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}
