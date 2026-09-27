import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

import { createVerifiedSnapshot } from "../backup.js";
import { canonicalJson, sha256 } from "../canonical.js";
import { openReadOnlyStore } from "../read-only-store.js";
import { verifyReplay } from "../replay.js";
import { computeWorldStateDurableFingerprint } from "../world-state-durable-fingerprint.js";
import {
  acquireWorldStateReadLease,
  assertWorldStateOwnerProofOrUnowned,
  assertWorldStatePublicationInspection,
  assertWorldStatePublicationReady,
  WorldStateOwnershipError,
} from "../world-state-access-ownership.js";
import {
  computeGmailEnrollmentUnaffectedDigest,
  computeGmailSourceDurableDigest,
  inspectGmailEnrollmentNewSourceFootprint,
  inspectGmailEnrollmentSequenceGapState,
  inspectGmailSourceDurableState,
} from "./gmail-new-source-enrollment-digest.js";
import { verifyGmailReadonlyWorldState } from "./gmail-readonly-world-state-verifier.js";
import {
  assertActiveGmailBinding,
  readGmailSourceIdentityRegistry,
} from "./gmail-source-identity-registry.js";

export const GMAIL_NEW_SOURCE_ENROLLMENT_PUBLICATION_VERSION =
  "gmail-new-source-enrollment-publication-v1";

const CANDIDATE_VERSION = "gmail-new-source-enrollment-candidate-v1";
const EXPECTED_SCHEMA_VERSION = 3;
const GMAIL_SCOPE = "academic_mail_receipts";
const LOGICAL_SOURCE_ID = /^gsrc\.[a-f0-9]{32}$/;
const SOURCE_ACCOUNT = /^gmail\.[a-f0-9]{24}$/;
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SHA256 = /^[a-f0-9]{64}$/;
const SHA256_TAGGED = /^sha256:[a-f0-9]{64}$/;
const HMAC_SHA256 = /^hmac-sha256:[a-f0-9]{64}$/;
const ANCHOR_KEY_ID = /^gmail-anchor-key\.[a-f0-9]{16}$/;
const MAX_JSON_BYTES = 64 * 1024;
const CANDIDATE_KEYS = Object.freeze([
  "version",
  "status",
  "sourcePathHash",
  "stagePathHash",
  "sourceReplayDigest",
  "sourceDurableFingerprint",
  "sourceUnaffectedDigest",
  "candidateReplayDigest",
  "candidateDurableFingerprint",
  "candidateUnaffectedDigest",
  "instanceId",
  "logicalSourceId",
  "bindingRevision",
  "newSourceAccount",
  "legacySourceAccount",
  "providerAnchorAttestationRef",
  "providerAnchorSubjectDigest",
  "providerAnchorKeyId",
  "registryCommitRunId",
  "newGmailScopeCommitRunId",
  "createdAtUnix",
  "activatedAtUnix",
  "mailboxContinuityClaimed",
  "providerStateInherited",
  "historicalCoverageRestored",
  "absenceClaimAllowed",
  "teamsAbsenceClaimAllowed",
  "publicationAuthorized",
]);
const PUBLICATION_KEYS = Object.freeze([
  "version",
  "createdAtUnix",
  "instanceId",
  "logicalSourceId",
  "bindingRevision",
  "newSourceAccount",
  "legacySourceAccount",
  "enrollmentCandidateManifestDigest",
  "sourceReplayDigest",
  "sourceDurableFingerprint",
  "sourceUnaffectedDigest",
  "candidateReplayDigest",
  "candidateDurableFingerprint",
  "candidateUnaffectedDigest",
  "backupReplayDigest",
  "backupDurableFingerprint",
  "installCandidateReplayDigest",
  "installCandidateDurableFingerprint",
  "providerAnchorAttestationRef",
  "providerAnchorSubjectDigest",
  "providerAnchorKeyId",
  "legacyDurableDigest",
  "schemaVersion",
  "sourcePath",
  "enrollmentCandidatePath",
  "enrollmentCandidateManifestPath",
  "backupPath",
  "installCandidatePath",
  "publicationManifestPath",
  "originalArchivePath",
  "failedCandidatePath",
]);

export class GmailNewSourceEnrollmentPublicationError extends Error {
  constructor(message, code = "gmail_enrollment_publication_invalid", cause = undefined) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "GmailNewSourceEnrollmentPublicationError";
    this.code = code;
  }
}

export async function prepareGmailNewSourceEnrollmentPublication({
  sourcePath,
  enrollmentCandidatePath,
  enrollmentCandidateManifestPath,
  backupPath,
  installCandidatePath,
  publicationManifestPath,
  instanceId,
  logicalSourceId,
  bindingRevision,
  newSourceAccount,
  legacySourceAccount = null,
  nowUnix = Math.floor(Date.now() / 1000),
  ownerProof = null,
} = {}) {
  validateTuple({
    instanceId,
    logicalSourceId,
    bindingRevision,
    newSourceAccount,
    legacySourceAccount,
  });
  assertUnix(nowUnix);
  const paths = normalizePreparationPaths({
    sourcePath,
    enrollmentCandidatePath,
    enrollmentCandidateManifestPath,
    backupPath,
    installCandidatePath,
    publicationManifestPath,
    nowUnix,
  });
  requirePreparationOwnership(paths.sourcePath, ownerProof);
  assertArtifactsAbsent([
    paths.backupPath,
    paths.installCandidatePath,
    paths.publicationManifestPath,
    paths.originalArchivePath,
    paths.failedCandidatePath,
  ]);

  const candidateArtifact = readCandidateManifest(paths.enrollmentCandidateManifestPath, {
    sourcePath: paths.sourcePath,
    enrollmentCandidatePath: paths.enrollmentCandidatePath,
    instanceId,
    logicalSourceId,
    bindingRevision,
    newSourceAccount,
    legacySourceAccount,
  });

  const source = verifySourceBase({
    dbPath: paths.sourcePath,
    manifest: candidateArtifact.value,
    instanceId,
    newSourceAccount,
  });
  const candidate = verifyEnrollmentCandidate({
    dbPath: paths.enrollmentCandidatePath,
    manifest: candidateArtifact.value,
    instanceId,
    logicalSourceId,
    bindingRevision,
    newSourceAccount,
    legacySourceAccount,
  });

  if (candidate.unaffectedDigest !== source.unaffectedDigest) {
    publicationFailure(
      "candidate_unaffected_mismatch",
      "Enrollment candidate unrelated durable state differs from production base",
    );
  }

  const legacyDurableDigest = legacySourceAccount === null
    ? null
    : verifyLegacyEquality(
      paths.sourcePath,
      paths.enrollmentCandidatePath,
      legacySourceAccount,
    );

  assertNoPendingSqliteWalFrames(paths.sourcePath);
  assertNoPendingSqliteWalFrames(paths.enrollmentCandidatePath);

  await createVerifiedSnapshot({
    sourcePath: paths.sourcePath,
    targetPath: paths.backupPath,
    replace: false,
    ownerProof,
  });
  await createVerifiedSnapshot({
    sourcePath: paths.enrollmentCandidatePath,
    targetPath: paths.installCandidatePath,
    replace: false,
    ownerProof,
  });

  const backup = verifySourceArtifact({
    dbPath: paths.backupPath,
    expectedReplayDigest: source.replayDigest,
    expectedDurableFingerprint: source.durableFingerprint,
    expectedUnaffectedDigest: source.unaffectedDigest,
    instanceId,
    newSourceAccount,
  });
  const install = verifyEnrollmentCandidate({
    dbPath: paths.installCandidatePath,
    manifest: candidateArtifact.value,
    instanceId,
    logicalSourceId,
    bindingRevision,
    newSourceAccount,
    legacySourceAccount,
  });
  if (install.replayDigest !== candidate.replayDigest
    || install.durableFingerprint !== candidate.durableFingerprint
    || install.unaffectedDigest !== candidate.unaffectedDigest) {
    publicationFailure(
      "install_candidate_mismatch",
      "Installable candidate snapshot differs from verified enrollment candidate",
    );
  }
  if (legacySourceAccount !== null
    && computeGmailSourceDurableDigest(paths.installCandidatePath, {
      sourceAccount: legacySourceAccount,
    }) !== legacyDurableDigest) {
    publicationFailure("legacy_state_changed", "Installable candidate changed legacy Gmail history");
  }

  assertNoPendingSqliteWalFrames(paths.backupPath);
  assertNoPendingSqliteWalFrames(paths.installCandidatePath);

  const manifest = Object.freeze({
    version: GMAIL_NEW_SOURCE_ENROLLMENT_PUBLICATION_VERSION,
    createdAtUnix: nowUnix,
    instanceId,
    logicalSourceId,
    bindingRevision,
    newSourceAccount,
    legacySourceAccount,
    enrollmentCandidateManifestDigest: candidateArtifact.digest,
    sourceReplayDigest: source.replayDigest,
    sourceDurableFingerprint: source.durableFingerprint,
    sourceUnaffectedDigest: source.unaffectedDigest,
    candidateReplayDigest: candidate.replayDigest,
    candidateDurableFingerprint: candidate.durableFingerprint,
    candidateUnaffectedDigest: candidate.unaffectedDigest,
    backupReplayDigest: backup.replayDigest,
    backupDurableFingerprint: backup.durableFingerprint,
    installCandidateReplayDigest: install.replayDigest,
    installCandidateDurableFingerprint: install.durableFingerprint,
    providerAnchorAttestationRef: candidateArtifact.value.providerAnchorAttestationRef,
    providerAnchorSubjectDigest: candidateArtifact.value.providerAnchorSubjectDigest,
    providerAnchorKeyId: candidateArtifact.value.providerAnchorKeyId,
    legacyDurableDigest,
    schemaVersion: EXPECTED_SCHEMA_VERSION,
    sourcePath: paths.sourcePath,
    enrollmentCandidatePath: paths.enrollmentCandidatePath,
    enrollmentCandidateManifestPath: paths.enrollmentCandidateManifestPath,
    backupPath: paths.backupPath,
    installCandidatePath: paths.installCandidatePath,
    publicationManifestPath: paths.publicationManifestPath,
    originalArchivePath: paths.originalArchivePath,
    failedCandidatePath: paths.failedCandidatePath,
  });
  writeExclusiveJson(paths.publicationManifestPath, manifest);

  return deepFreeze({
    version: GMAIL_NEW_SOURCE_ENROLLMENT_PUBLICATION_VERSION,
    status: "publication_candidate_verified",
    logicalSourceId,
    bindingRevision,
    newSourceAccount,
    candidateManifestDigest: candidateArtifact.digest,
    sourceReplayDigest: source.replayDigest,
    candidateReplayDigest: candidate.replayDigest,
    sourceUnaffectedDigest: source.unaffectedDigest,
    candidateUnaffectedDigest: candidate.unaffectedDigest,
    schemaVersion: EXPECTED_SCHEMA_VERSION,
    productionBackupCreated: true,
    installCandidateCreated: true,
    publicationManifestCreated: true,
    legacyPreserved: legacySourceAccount === null ? null : true,
    sourceBaseReverified: true,
    candidateReverified: true,
    networkUsed: false,
    providerCalled: false,
    productionWorldStateMutated: false,
    publicationAuthorized: false,
  });
}

export function verifyGmailNewSourceEnrollmentPublicationBase({
  publicationManifestPath,
  ownerProof = null,
  publicationBarrierId = null,
} = {}) {
  const manifestPath = normalizeAbsolutePath(publicationManifestPath, "publicationManifestPath");
  const manifest = readPublicationManifest(manifestPath);
  const access = publicationBarrierId === null
    ? (ownerProof === null ? {} : { ownerProof })
    : { ownerProof, publicationBarrierId };
  const source = verifySourceBase({
    dbPath: manifest.sourcePath,
    manifest: {
      sourceReplayDigest: manifest.sourceReplayDigest,
      sourceDurableFingerprint: manifest.sourceDurableFingerprint,
      sourceUnaffectedDigest: manifest.sourceUnaffectedDigest,
    },
    instanceId: manifest.instanceId,
    newSourceAccount: manifest.newSourceAccount,
    access,
  });
  return deepFreeze({
    version: GMAIL_NEW_SOURCE_ENROLLMENT_PUBLICATION_VERSION,
    status: "verified_publication_base",
    sourcePath: manifest.sourcePath,
    logicalSourceId: manifest.logicalSourceId,
    bindingRevision: manifest.bindingRevision,
    newSourceAccount: manifest.newSourceAccount,
    legacySourceAccount: manifest.legacySourceAccount,
    sourceReplayDigest: source.replayDigest,
    candidateReplayDigest: manifest.candidateReplayDigest,
    publicationManifestPath: manifest.publicationManifestPath,
    backupPath: manifest.backupPath,
    originalArchivePath: manifest.originalArchivePath,
  });
}

export function executeGmailNewSourceEnrollmentPublication({
  publicationManifestPath,
  ownerProof = null,
  publicationBarrierId = null,
} = {}) {
  const manifestPath = normalizeAbsolutePath(publicationManifestPath, "publicationManifestPath");
  const manifest = readPublicationManifest(manifestPath);
  requirePublicationAuthority({
    sourcePath: manifest.sourcePath,
    ownerProof,
    publicationBarrierId,
    expectedReplayDigest: manifest.sourceReplayDigest,
  });
  const access = { ownerProof, publicationBarrierId };

  preApplyVerify(manifest, access);

  if (fs.existsSync(manifest.originalArchivePath) || fs.existsSync(manifest.failedCandidatePath)) {
    publicationFailure("publication_artifact_exists", "Publication recovery artifact already exists");
  }

  removeInertSqliteSidecars(manifest.sourcePath);
  removeInertSqliteSidecars(manifest.installCandidatePath);

  let sourceArchived = false;
  let candidateInstalled = false;
  try {
    fs.renameSync(manifest.sourcePath, manifest.originalArchivePath);
    sourceArchived = true;
    fs.renameSync(manifest.installCandidatePath, manifest.sourcePath);
    candidateInstalled = true;

    const verification = verifyInstalledProduction(manifest, access);
    removeInertSqliteSidecars(manifest.sourcePath);
    return deepFreeze({
      version: GMAIL_NEW_SOURCE_ENROLLMENT_PUBLICATION_VERSION,
      status: "verified_production_enrollment_state",
      logicalSourceId: manifest.logicalSourceId,
      bindingRevision: manifest.bindingRevision,
      newSourceAccount: manifest.newSourceAccount,
      replayDigest: verification.replayDigest,
      durableFingerprint: verification.durableFingerprint,
      registryActive: true,
      gmailPromotable: true,
      legacyPreserved: manifest.legacySourceAccount === null ? null : true,
      databaseIntegrity: verification.databaseIntegrity,
      schemaVersion: verification.schemaVersion,
      activeLocks: verification.activeLocks,
      rollbackArchiveRetained: true,
      verifiedBackupRetained: true,
      providerStateInherited: false,
      mailboxContinuityClaimed: false,
      historicalCoverageRestored: false,
      absenceClaimAllowed: false,
      teamsAbsenceClaimAllowed: false,
      externalWriteAuthorized: false,
      gmailWriteAuthorized: false,
      productionWorldStateMutated: true,
      callerMustCompletePublicationGeneration: true,
      networkUsed: false,
      providerCalled: false,
    });
  } catch (cause) {
    const rollback = rollbackPublication({
      manifest,
      access,
      sourceArchived,
      candidateInstalled,
    });
    if (!rollback.restored) {
      throw new GmailNewSourceEnrollmentPublicationError(
        "Enrollment publication failed and exact production rollback could not be verified",
        "publication_rollback_failed",
        cause,
      );
    }
    if (cause instanceof GmailNewSourceEnrollmentPublicationError) throw cause;
    throw new GmailNewSourceEnrollmentPublicationError(
      "Enrollment publication failed and production was restored",
      "publication_apply_failed",
      cause,
    );
  }
}

export function verifyGmailNewSourceEnrollmentPublication({
  publicationManifestPath,
  ownerProof = null,
  publicationBarrierId = null,
} = {}) {
  const manifestPath = normalizeAbsolutePath(publicationManifestPath, "publicationManifestPath");
  const manifest = readPublicationManifest(manifestPath);
  if (!fs.existsSync(manifest.sourcePath)) {
    publicationFailure("publication_artifact_missing", "Published production World State is missing");
  }
  const access = publicationBarrierId === null ? {} : { ownerProof, publicationBarrierId };
  return verifyInstalledProduction(manifest, access);
}

function preApplyVerify(manifest, access) {
  const candidateArtifact = readCandidateManifest(manifest.enrollmentCandidateManifestPath, {
    sourcePath: manifest.sourcePath,
    enrollmentCandidatePath: manifest.enrollmentCandidatePath,
    instanceId: manifest.instanceId,
    logicalSourceId: manifest.logicalSourceId,
    bindingRevision: manifest.bindingRevision,
    newSourceAccount: manifest.newSourceAccount,
    legacySourceAccount: manifest.legacySourceAccount,
  });
  if (candidateArtifact.digest !== manifest.enrollmentCandidateManifestDigest) {
    publicationFailure("candidate_manifest_changed", "Enrollment candidate manifest changed after preparation");
  }

  const source = verifySourceBase({
    dbPath: manifest.sourcePath,
    manifest: {
      sourceReplayDigest: manifest.sourceReplayDigest,
      sourceDurableFingerprint: manifest.sourceDurableFingerprint,
      sourceUnaffectedDigest: manifest.sourceUnaffectedDigest,
    },
    instanceId: manifest.instanceId,
    newSourceAccount: manifest.newSourceAccount,
    access,
  });
  const originalCandidate = verifyEnrollmentCandidate({
    dbPath: manifest.enrollmentCandidatePath,
    manifest: candidateArtifact.value,
    instanceId: manifest.instanceId,
    logicalSourceId: manifest.logicalSourceId,
    bindingRevision: manifest.bindingRevision,
    newSourceAccount: manifest.newSourceAccount,
    legacySourceAccount: manifest.legacySourceAccount,
  });
  const backup = verifySourceArtifact({
    dbPath: manifest.backupPath,
    expectedReplayDigest: manifest.backupReplayDigest,
    expectedDurableFingerprint: manifest.backupDurableFingerprint,
    expectedUnaffectedDigest: manifest.sourceUnaffectedDigest,
    instanceId: manifest.instanceId,
    newSourceAccount: manifest.newSourceAccount,
  });
  const install = verifyEnrollmentCandidate({
    dbPath: manifest.installCandidatePath,
    manifest: candidateArtifact.value,
    instanceId: manifest.instanceId,
    logicalSourceId: manifest.logicalSourceId,
    bindingRevision: manifest.bindingRevision,
    newSourceAccount: manifest.newSourceAccount,
    legacySourceAccount: manifest.legacySourceAccount,
  });

  if (originalCandidate.replayDigest !== manifest.candidateReplayDigest
    || originalCandidate.durableFingerprint !== manifest.candidateDurableFingerprint
    || originalCandidate.unaffectedDigest !== manifest.candidateUnaffectedDigest
    || backup.replayDigest !== manifest.sourceReplayDigest
    || backup.durableFingerprint !== manifest.sourceDurableFingerprint
    || install.replayDigest !== manifest.installCandidateReplayDigest
    || install.durableFingerprint !== manifest.installCandidateDurableFingerprint
    || install.replayDigest !== manifest.candidateReplayDigest
    || install.durableFingerprint !== manifest.candidateDurableFingerprint) {
    publicationFailure("publication_preflight_changed", "Publication artifacts changed after preparation");
  }
  if (source.unaffectedDigest !== manifest.sourceUnaffectedDigest
    || install.unaffectedDigest !== manifest.candidateUnaffectedDigest
    || install.unaffectedDigest !== source.unaffectedDigest) {
    publicationFailure("unaffected_state_changed", "Publication exact-delta evidence changed");
  }

  if (manifest.legacySourceAccount !== null) {
    for (const dbPath of [
      manifest.sourcePath,
      manifest.enrollmentCandidatePath,
      manifest.backupPath,
      manifest.installCandidatePath,
    ]) {
      const digest = sourceDigest(dbPath, manifest.legacySourceAccount, samePath(dbPath, manifest.sourcePath) ? access : {});
      if (digest !== manifest.legacyDurableDigest) {
        publicationFailure("legacy_state_changed", "Legacy Gmail history changed before publication");
      }
    }
  }

  for (const dbPath of [
    manifest.sourcePath,
    manifest.enrollmentCandidatePath,
    manifest.backupPath,
    manifest.installCandidatePath,
  ]) {
    assertNoPendingSqliteWalFrames(dbPath);
  }
}

function verifyInstalledProduction(manifest, access = {}) {
  const replay = requireMatchedReplay(manifest.sourcePath, "production_replay_mismatch", access);
  if (replay.actualDigest !== manifest.candidateReplayDigest) {
    publicationFailure("production_candidate_replay_mismatch", "Installed production replay differs from candidate");
  }
  const durableFingerprint = computeWorldStateDurableFingerprint(manifest.sourcePath, access);
  if (durableFingerprint !== manifest.candidateDurableFingerprint) {
    publicationFailure("production_candidate_durable_mismatch", "Installed production durable state differs from candidate");
  }
  const unaffectedDigest = enrollmentUnaffectedDigest(manifest.sourcePath, {
    newSourceAccount: manifest.newSourceAccount,
    instanceId: manifest.instanceId,
    access,
  });
  if (unaffectedDigest !== manifest.sourceUnaffectedDigest
    || unaffectedDigest !== manifest.candidateUnaffectedDigest) {
    publicationFailure("unaffected_state_changed", "Installed production unrelated durable state changed");
  }
  assertZeroSequenceGaps(manifest.sourcePath, access);
  const db = inspectDatabaseHealth(manifest.sourcePath, access);
  requireHealthyDatabase(db);
  const footprint = enrollmentFootprint(manifest.sourcePath, manifest.newSourceAccount, access);
  if (footprint.valid !== true) {
    publicationFailure("new_source_state_unexpected", "Installed production new Gmail footprint is invalid");
  }
  const gmail = verifyGmailReadonlyWorldState({
    dbPath: manifest.sourcePath,
    account: manifest.newSourceAccount,
    ...access,
  });
  requirePromotableGmail(gmail);

  const active = readAndAssertRegistry({
    dbPath: manifest.sourcePath,
    instanceId: manifest.instanceId,
    logicalSourceId: manifest.logicalSourceId,
    bindingRevision: manifest.bindingRevision,
    sourceAccount: manifest.newSourceAccount,
    access,
  });
  requireAnchorRefs(active.providerAnchor, manifest);

  if (manifest.legacySourceAccount !== null) {
    if (sourceDigest(manifest.sourcePath, manifest.legacySourceAccount, access)
      !== manifest.legacyDurableDigest) {
      publicationFailure("legacy_state_changed", "Installed production changed legacy Gmail history");
    }
    requireLegacyRetirement({
      dbPath: manifest.sourcePath,
      instanceId: manifest.instanceId,
      logicalSourceId: manifest.logicalSourceId,
      legacySourceAccount: manifest.legacySourceAccount,
      access,
    });
  }

  return deepFreeze({
    version: GMAIL_NEW_SOURCE_ENROLLMENT_PUBLICATION_VERSION,
    status: "verified_production_enrollment_state",
    logicalSourceId: manifest.logicalSourceId,
    bindingRevision: manifest.bindingRevision,
    newSourceAccount: manifest.newSourceAccount,
    replayDigest: replay.actualDigest,
    durableFingerprint,
    databaseIntegrity: db.integrity,
    schemaVersion: db.schemaVersion,
    activeLocks: db.activeLocks,
    registryActive: true,
    gmailPromotable: true,
    legacyPreserved: manifest.legacySourceAccount === null ? null : true,
    providerStateInherited: false,
    mailboxContinuityClaimed: false,
    historicalCoverageRestored: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
  });
}

function verifySourceBase({
  dbPath,
  manifest,
  instanceId,
  newSourceAccount,
  access = {},
}) {
  const replay = requireMatchedReplay(dbPath, "source_replay_mismatch", access);
  if (replay.actualDigest !== manifest.sourceReplayDigest) {
    publicationFailure("source_base_changed", "Production replay changed after enrollment candidate creation");
  }
  const durableFingerprint = computeWorldStateDurableFingerprint(dbPath, access);
  if (durableFingerprint !== manifest.sourceDurableFingerprint) {
    publicationFailure("source_base_changed", "Production complete durable state changed");
  }
  const unaffectedDigest = enrollmentUnaffectedDigest(dbPath, {
    newSourceAccount,
    instanceId,
    access,
  });
  if (unaffectedDigest !== manifest.sourceUnaffectedDigest) {
    publicationFailure("source_base_changed", "Production unaffected durable state changed");
  }
  assertZeroSequenceGaps(dbPath, access);
  const freshness = sourceFreshness(dbPath, newSourceAccount, access);
  if (freshness.fresh !== true) {
    publicationFailure("new_source_not_fresh", "Production already contains new Gmail source state");
  }
  const db = inspectDatabaseHealth(dbPath, access);
  requireHealthyDatabase(db);
  return { replayDigest: replay.actualDigest, durableFingerprint, unaffectedDigest, db };
}

function verifySourceArtifact({
  dbPath,
  expectedReplayDigest,
  expectedDurableFingerprint,
  expectedUnaffectedDigest,
  instanceId,
  newSourceAccount,
}) {
  const replay = requireMatchedReplay(dbPath, "backup_replay_mismatch");
  const durableFingerprint = computeWorldStateDurableFingerprint(dbPath);
  const unaffectedDigest = computeGmailEnrollmentUnaffectedDigest(dbPath, {
    newSourceAccount,
    instanceId,
  });
  if (replay.actualDigest !== expectedReplayDigest
    || durableFingerprint !== expectedDurableFingerprint
    || unaffectedDigest !== expectedUnaffectedDigest) {
    publicationFailure("backup_mismatch", "Verified production backup differs from source base");
  }
  assertZeroSequenceGaps(dbPath);
  const db = inspectDatabaseHealth(dbPath);
  requireHealthyDatabase(db);
  if (inspectGmailSourceDurableState(dbPath, { sourceAccount: newSourceAccount }).fresh !== true) {
    publicationFailure("backup_mismatch", "Production backup contains unexpected new Gmail source state");
  }
  return { replayDigest: replay.actualDigest, durableFingerprint, unaffectedDigest, db };
}

function verifyEnrollmentCandidate({
  dbPath,
  manifest,
  instanceId,
  logicalSourceId,
  bindingRevision,
  newSourceAccount,
  legacySourceAccount,
}) {
  const replay = requireMatchedReplay(dbPath, "candidate_replay_mismatch");
  if (replay.actualDigest !== manifest.candidateReplayDigest) {
    publicationFailure("candidate_changed", "Enrollment candidate replay changed");
  }
  const durableFingerprint = computeWorldStateDurableFingerprint(dbPath);
  if (durableFingerprint !== manifest.candidateDurableFingerprint) {
    publicationFailure("candidate_changed", "Enrollment candidate complete durable state changed");
  }
  const unaffectedDigest = computeGmailEnrollmentUnaffectedDigest(dbPath, {
    newSourceAccount,
    instanceId,
  });
  if (unaffectedDigest !== manifest.candidateUnaffectedDigest
    || unaffectedDigest !== manifest.sourceUnaffectedDigest) {
    publicationFailure("candidate_changed", "Enrollment candidate unaffected durable state changed");
  }
  assertZeroSequenceGaps(dbPath);
  const db = inspectDatabaseHealth(dbPath);
  requireHealthyDatabase(db);
  const footprint = inspectGmailEnrollmentNewSourceFootprint(dbPath, {
    sourceAccount: newSourceAccount,
  });
  if (footprint.valid !== true) {
    publicationFailure("new_source_state_unexpected", "Enrollment candidate Gmail footprint is invalid");
  }
  const gmail = verifyGmailReadonlyWorldState({ dbPath, account: newSourceAccount });
  requirePromotableGmail(gmail);
  const active = readAndAssertRegistry({
    dbPath,
    instanceId,
    logicalSourceId,
    bindingRevision,
    sourceAccount: newSourceAccount,
  });
  requireAnchorRefs(active.providerAnchor, manifest);
  if (legacySourceAccount !== null) {
    requireLegacyRetirement({
      dbPath,
      instanceId,
      logicalSourceId,
      legacySourceAccount,
    });
  }
  return {
    replayDigest: replay.actualDigest,
    durableFingerprint,
    unaffectedDigest,
    db,
    gmail,
    active,
  };
}

function readAndAssertRegistry({
  dbPath,
  instanceId,
  logicalSourceId,
  bindingRevision,
  sourceAccount,
  access = {},
}) {
  let store;
  try {
    if (access.publicationBarrierId !== undefined) {
      return withBarrierReadStore(dbPath, access, (barrierStore) => {
        const registry = readGmailSourceIdentityRegistry({ store: barrierStore, instanceId });
        if (registry.entityCount === 0) {
          publicationFailure("registry_uninitialized", "Gmail identity registry is uninitialized");
        }
        return assertActiveGmailBinding(registry, {
          logicalSourceId,
          bindingRevision,
          sourceAccount,
        });
      });
    }
    store = openReadOnlyStore(dbPath);
    const registry = readGmailSourceIdentityRegistry({ store, instanceId });
    if (registry.entityCount === 0) {
      publicationFailure("registry_uninitialized", "Gmail identity registry is uninitialized");
    }
    return assertActiveGmailBinding(registry, {
      logicalSourceId,
      bindingRevision,
      sourceAccount,
    });
  } catch (cause) {
    if (cause instanceof GmailNewSourceEnrollmentPublicationError) throw cause;
    publicationFailure("registry_invalid", "Gmail identity registry active tuple is invalid", cause);
  } finally {
    try { store?.close(); } catch {}
  }
}

function requireLegacyRetirement({
  dbPath,
  instanceId,
  logicalSourceId,
  legacySourceAccount,
  access = {},
}) {
  let registry;
  if (access.publicationBarrierId !== undefined) {
    registry = withBarrierReadStore(dbPath, access, (store) =>
      readGmailSourceIdentityRegistry({ store, instanceId }));
  } else {
    const store = openReadOnlyStore(dbPath);
    try { registry = readGmailSourceIdentityRegistry({ store, instanceId }); }
    finally { store.close(); }
  }
  const retirement = registry.legacyRetirements.find(
    (item) => item.sourceAccount === legacySourceAccount,
  );
  if (!retirement
    || retirement.configurationSuccessorLogicalSourceId !== logicalSourceId
    || retirement.mailboxContinuityProven !== false
    || retirement.lineageClaimAllowed !== false) {
    publicationFailure("legacy_retirement_invalid", "Legacy Gmail retirement contract is invalid");
  }
}

function requireAnchorRefs(anchor, manifest) {
  if (!anchor
    || anchor.attestationRef !== manifest.providerAnchorAttestationRef
    || anchor.subjectDigest !== manifest.providerAnchorSubjectDigest
    || anchor.anchorKeyId !== manifest.providerAnchorKeyId) {
    publicationFailure("provider_anchor_mismatch", "Provider anchor references changed");
  }
}

function verifyLegacyEquality(sourcePath, candidatePath, legacySourceAccount) {
  const source = computeGmailSourceDurableDigest(sourcePath, {
    sourceAccount: legacySourceAccount,
  });
  const candidate = computeGmailSourceDurableDigest(candidatePath, {
    sourceAccount: legacySourceAccount,
  });
  if (source !== candidate) {
    publicationFailure("legacy_state_changed", "Enrollment candidate changed legacy Gmail history");
  }
  return source;
}

function sourceDigest(dbPath, sourceAccount, access = {}) {
  if (access.publicationBarrierId === undefined) {
    return computeGmailSourceDurableDigest(dbPath, { sourceAccount });
  }
  return sha256(canonicalJson(withDirectReadDb(dbPath, access, (db) =>
    exactSourceSnapshot(db, sourceAccount))));
}

function enrollmentUnaffectedDigest(dbPath, {
  newSourceAccount,
  instanceId,
  access = {},
}) {
  if (access.publicationBarrierId === undefined) {
    return computeGmailEnrollmentUnaffectedDigest(dbPath, {
      newSourceAccount,
      instanceId,
    });
  }
  return sha256(canonicalJson(withDirectReadDb(dbPath, access, (db) =>
    unaffectedSnapshot(db, { newSourceAccount, instanceId }))));
}

function assertZeroSequenceGaps(dbPath, access = {}) {
  const state = access.publicationBarrierId === undefined
    ? inspectGmailEnrollmentSequenceGapState(dbPath)
    : withDirectReadDb(dbPath, access, inspectSequenceState);
  if (state.observationEvent.gap !== 0 || state.scopeCommit.gap !== 0) {
    publicationFailure("sequence_state_changed", "World State AUTOINCREMENT sequence gaps are nonzero");
  }
}

function enrollmentFootprint(dbPath, sourceAccount, access = {}) {
  if (access.publicationBarrierId === undefined) {
    return inspectGmailEnrollmentNewSourceFootprint(dbPath, { sourceAccount });
  }
  return withDirectReadDb(dbPath, access, (db) => inspectFootprintDb(db, sourceAccount));
}

function sourceFreshness(dbPath, sourceAccount, access = {}) {
  if (access.publicationBarrierId === undefined) {
    return inspectGmailSourceDurableState(dbPath, { sourceAccount });
  }
  return withDirectReadDb(dbPath, access, (db) => inspectFreshnessDb(db, sourceAccount));
}

function requireHealthyDatabase(db) {
  if (db.integrity !== "ok"
    || db.schemaVersion !== EXPECTED_SCHEMA_VERSION
    || db.activeLocks !== 0) {
    publicationFailure("database_invalid", "World State database is not publication-safe");
  }
}

function requirePromotableGmail(gmail) {
  if (!gmail
    || gmail.status !== "verified_promotable"
    || (gmail.failureCodes || []).length !== 0
    || gmail.checkpointPresent !== true
    || gmail.checkpointValid !== true
    || gmail.queryContractBound !== true
    || gmail.bootstrapProvenancePresent !== true
    || gmail.projectionStatus !== "verified"
    || gmail.projectionValid !== true
    || gmail.replayEligible !== true
    || gmail.verificationLineageValid !== true) {
    publicationFailure("gmail_not_promotable", "Gmail World State is not verified promotable");
  }
}

function rollbackPublication({
  manifest,
  access,
  sourceArchived,
  candidateInstalled,
}) {
  try {
    if (candidateInstalled && fs.existsSync(manifest.sourcePath)) {
      if (fs.existsSync(manifest.failedCandidatePath)) return { restored: false };
      removeInertSqliteSidecars(manifest.sourcePath);
      fs.renameSync(manifest.sourcePath, manifest.failedCandidatePath);
    }
    if (sourceArchived && fs.existsSync(manifest.originalArchivePath)) {
      fs.renameSync(manifest.originalArchivePath, manifest.sourcePath);
    }
    const restored = verifySourceBase({
      dbPath: manifest.sourcePath,
      manifest: {
        sourceReplayDigest: manifest.sourceReplayDigest,
        sourceDurableFingerprint: manifest.sourceDurableFingerprint,
        sourceUnaffectedDigest: manifest.sourceUnaffectedDigest,
      },
      instanceId: manifest.instanceId,
      newSourceAccount: manifest.newSourceAccount,
      access,
    });
    return {
      restored: restored.replayDigest === manifest.sourceReplayDigest
        && restored.durableFingerprint === manifest.sourceDurableFingerprint,
    };
  } catch {
    return { restored: false };
  }
}

function requirePreparationOwnership(sourcePath, ownerProof) {
  try {
    return assertWorldStateOwnerProofOrUnowned({ dbPath: sourcePath, ownerProof });
  } catch (cause) {
    if (cause instanceof WorldStateOwnershipError) {
      throw new GmailNewSourceEnrollmentPublicationError(
        "Publication preparation was rejected by World State ownership",
        cause.code,
        cause,
      );
    }
    throw cause;
  }
}

function requirePublicationAuthority({
  sourcePath,
  ownerProof,
  publicationBarrierId,
  expectedReplayDigest,
}) {
  try {
    const ownership = assertWorldStateOwnerProofOrUnowned({ dbPath: sourcePath, ownerProof });
    if (ownership.owned !== true) {
      publicationFailure("publication_owner_required", "Enrollment publication requires an owned production source");
    }
    if (publicationBarrierId === null) {
      publicationFailure("publication_barrier_required", "Enrollment publication requires a ready publication barrier");
    }
    const inspection = assertWorldStatePublicationInspection({
      dbPath: sourcePath,
      ownerProof,
      publicationBarrierId,
    });
    const ready = assertWorldStatePublicationReady({
      dbPath: sourcePath,
      ownerProof,
      publicationBarrierId,
    });
    if (inspection.barrierState !== "ready"
      || ready.expectedReplayDigest !== expectedReplayDigest
      || ownership.expectedReplayDigest !== expectedReplayDigest) {
      publicationFailure("publication_generation_mismatch", "Publication authority does not match the prepared source generation");
    }
    return ready;
  } catch (cause) {
    if (cause instanceof GmailNewSourceEnrollmentPublicationError) throw cause;
    if (cause instanceof WorldStateOwnershipError) {
      throw new GmailNewSourceEnrollmentPublicationError(
        "Enrollment publication was rejected by World State ownership",
        cause.code,
        cause,
      );
    }
    throw cause;
  }
}

function readCandidateManifest(manifestPath, expected) {
  const { raw, value } = readJsonArtifact(manifestPath, "candidate_manifest_invalid");
  if (!hasExactKeys(value, CANDIDATE_KEYS)
    || value.version !== CANDIDATE_VERSION
    || value.status !== "verified_enrollment_candidate"
    || value.sourcePathHash !== sha256(path.resolve(expected.sourcePath))
    || value.stagePathHash !== sha256(path.resolve(expected.enrollmentCandidatePath))
    || value.instanceId !== expected.instanceId
    || value.logicalSourceId !== expected.logicalSourceId
    || value.bindingRevision !== 1
    || value.bindingRevision !== expected.bindingRevision
    || value.newSourceAccount !== expected.newSourceAccount
    || value.legacySourceAccount !== expected.legacySourceAccount
    || !isSha(value.sourceReplayDigest)
    || !isSha(value.sourceDurableFingerprint)
    || !isSha(value.sourceUnaffectedDigest)
    || !isSha(value.candidateReplayDigest)
    || !isSha(value.candidateDurableFingerprint)
    || !isSha(value.candidateUnaffectedDigest)
    || !SHA256_TAGGED.test(value.providerAnchorAttestationRef || "")
    || !HMAC_SHA256.test(value.providerAnchorSubjectDigest || "")
    || !ANCHOR_KEY_ID.test(value.providerAnchorKeyId || "")
    || typeof value.registryCommitRunId !== "string"
    || value.registryCommitRunId.length === 0
    || typeof value.newGmailScopeCommitRunId !== "string"
    || value.newGmailScopeCommitRunId.length === 0
    || !Number.isSafeInteger(value.createdAtUnix)
    || value.createdAtUnix < 0
    || !Number.isSafeInteger(value.activatedAtUnix)
    || value.activatedAtUnix < 0
    || value.mailboxContinuityClaimed !== false
    || value.providerStateInherited !== false
    || value.historicalCoverageRestored !== false
    || value.absenceClaimAllowed !== false
    || value.teamsAbsenceClaimAllowed !== false
    || value.publicationAuthorized !== false) {
    publicationFailure("candidate_manifest_invalid", "Enrollment candidate manifest contract is invalid");
  }
  return Object.freeze({ raw, value: Object.freeze(value), digest: sha256(raw) });
}

function readPublicationManifest(manifestPath) {
  const { value } = readJsonArtifact(manifestPath, "publication_manifest_invalid");
  if (!hasExactKeys(value, PUBLICATION_KEYS)
    || value.version !== GMAIL_NEW_SOURCE_ENROLLMENT_PUBLICATION_VERSION
    || value.bindingRevision !== 1
    || value.schemaVersion !== EXPECTED_SCHEMA_VERSION
    || !INSTANCE_ID.test(value.instanceId || "")
    || !LOGICAL_SOURCE_ID.test(value.logicalSourceId || "")
    || !SOURCE_ACCOUNT.test(value.newSourceAccount || "")
    || !(value.legacySourceAccount === null || SOURCE_ACCOUNT.test(value.legacySourceAccount || ""))
    || !isSha(value.enrollmentCandidateManifestDigest)
    || !isSha(value.sourceReplayDigest)
    || !isSha(value.sourceDurableFingerprint)
    || !isSha(value.sourceUnaffectedDigest)
    || !isSha(value.candidateReplayDigest)
    || !isSha(value.candidateDurableFingerprint)
    || !isSha(value.candidateUnaffectedDigest)
    || !isSha(value.backupReplayDigest)
    || !isSha(value.backupDurableFingerprint)
    || !isSha(value.installCandidateReplayDigest)
    || !isSha(value.installCandidateDurableFingerprint)
    || !SHA256_TAGGED.test(value.providerAnchorAttestationRef || "")
    || !HMAC_SHA256.test(value.providerAnchorSubjectDigest || "")
    || !ANCHOR_KEY_ID.test(value.providerAnchorKeyId || "")
    || !(value.legacyDurableDigest === null || isSha(value.legacyDurableDigest))
    || !Number.isSafeInteger(value.createdAtUnix)
    || value.createdAtUnix < 0) {
    publicationFailure("publication_manifest_invalid", "Enrollment publication manifest contract is invalid");
  }
  const pathKeys = [
    "sourcePath",
    "enrollmentCandidatePath",
    "enrollmentCandidateManifestPath",
    "backupPath",
    "installCandidatePath",
    "publicationManifestPath",
    "originalArchivePath",
    "failedCandidatePath",
  ];
  const normalizedPaths = Object.fromEntries(pathKeys.map((key) => [
    key,
    normalizeAbsolutePath(value[key], `manifest.${key}`),
  ]));
  if (!samePath(value.publicationManifestPath, manifestPath)
    || !samePath(
      value.originalArchivePath,
      `${normalizedPaths.sourcePath}.pre-gmail-enrollment-publication-${value.createdAtUnix}`,
    )
    || !samePath(
      value.failedCandidatePath,
      `${normalizedPaths.sourcePath}.failed-gmail-enrollment-publication-${value.createdAtUnix}`,
    )) {
    publicationFailure("publication_manifest_invalid", "Publication manifest path binding is invalid");
  }
  for (let i = 0; i < pathKeys.length; i += 1) {
    for (let j = i + 1; j < pathKeys.length; j += 1) {
      if (samePath(normalizedPaths[pathKeys[i]], normalizedPaths[pathKeys[j]])) {
        publicationFailure("publication_manifest_invalid", "Publication manifest paths are not distinct");
      }
    }
  }
  return Object.freeze(value);
}

function normalizePreparationPaths({
  sourcePath,
  enrollmentCandidatePath,
  enrollmentCandidateManifestPath,
  backupPath,
  installCandidatePath,
  publicationManifestPath,
  nowUnix,
}) {
  const source = normalizeAbsolutePath(sourcePath, "sourcePath");
  const candidate = normalizeAbsolutePath(enrollmentCandidatePath, "enrollmentCandidatePath");
  const candidateManifest = normalizeAbsolutePath(
    enrollmentCandidateManifestPath,
    "enrollmentCandidateManifestPath",
  );
  const backup = normalizeAbsolutePath(backupPath, "backupPath");
  const install = normalizeAbsolutePath(installCandidatePath, "installCandidatePath");
  const publication = normalizeAbsolutePath(publicationManifestPath, "publicationManifestPath");
  const originalArchivePath = `${source}.pre-gmail-enrollment-publication-${nowUnix}`;
  const failedCandidatePath = `${source}.failed-gmail-enrollment-publication-${nowUnix}`;
  const all = [
    source,
    candidate,
    candidateManifest,
    backup,
    install,
    publication,
    originalArchivePath,
    failedCandidatePath,
  ];
  for (let i = 0; i < all.length; i += 1) {
    for (let j = i + 1; j < all.length; j += 1) {
      if (samePath(all[i], all[j])) {
        publicationFailure("publication_path_collision", "Publication artifact paths must be distinct");
      }
    }
  }
  return Object.freeze({
    sourcePath: source,
    enrollmentCandidatePath: candidate,
    enrollmentCandidateManifestPath: candidateManifest,
    backupPath: backup,
    installCandidatePath: install,
    publicationManifestPath: publication,
    originalArchivePath,
    failedCandidatePath,
  });
}

function validateTuple({
  instanceId,
  logicalSourceId,
  bindingRevision,
  newSourceAccount,
  legacySourceAccount,
}) {
  if (typeof instanceId !== "string" || !INSTANCE_ID.test(instanceId)
    || typeof logicalSourceId !== "string" || !LOGICAL_SOURCE_ID.test(logicalSourceId)
    || bindingRevision !== 1
    || typeof newSourceAccount !== "string" || !SOURCE_ACCOUNT.test(newSourceAccount)
    || !(legacySourceAccount === null
      || (typeof legacySourceAccount === "string"
        && SOURCE_ACCOUNT.test(legacySourceAccount)
        && legacySourceAccount !== newSourceAccount))) {
    publicationFailure("publication_tuple_invalid", "Enrollment publication tuple is invalid");
  }
}

function readJsonArtifact(filePath, code) {
  let raw;
  let value;
  try {
    raw = fs.readFileSync(filePath, "utf8");
    if (Buffer.byteLength(raw, "utf8") > MAX_JSON_BYTES) {
      publicationFailure(code, "Publication JSON artifact exceeds bounded size");
    }
    value = JSON.parse(raw);
  } catch (cause) {
    if (cause instanceof GmailNewSourceEnrollmentPublicationError) throw cause;
    throw new GmailNewSourceEnrollmentPublicationError(
      "Publication JSON artifact is unavailable or invalid",
      code,
      cause,
    );
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    publicationFailure(code, "Publication JSON artifact must be an object");
  }
  return { raw, value };
}

function writeExclusiveJson(filePath, value) {
  try {
    fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
  } catch (cause) {
    throw new GmailNewSourceEnrollmentPublicationError(
      "Could not write enrollment publication manifest",
      "publication_manifest_write_failed",
      cause,
    );
  }
}

function assertArtifactsAbsent(paths) {
  for (const target of paths) {
    if (fs.existsSync(target)) {
      publicationFailure("publication_artifact_exists", "Publication artifact already exists");
    }
  }
}

function requireMatchedReplay(dbPath, code, access = {}) {
  const replay = verifyReplay(dbPath, access);
  if (replay.matched !== true) {
    publicationFailure(code, "World State replay does not match");
  }
  return replay;
}

function inspectDatabaseHealthDirect(db) {
  return {
    integrity: db.prepare("PRAGMA integrity_check").get().integrity_check,
    schemaVersion: Number(db.prepare("PRAGMA user_version").get().user_version),
    activeLocks: Number(db.prepare("SELECT COUNT(*) AS count FROM ingestion_lock").get().count),
  };
}

function withDirectReadDb(dbPath, access, fn) {
  const normalized = normalizeAbsolutePath(dbPath, "dbPath");
  let lease = null;
  let db;
  try {
    if (access.publicationBarrierId !== undefined) {
      assertWorldStatePublicationInspection({
        dbPath: normalized,
        ownerProof: access.ownerProof,
        publicationBarrierId: access.publicationBarrierId,
      });
    } else {
      lease = acquireWorldStateReadLease(normalized);
    }
    db = new DatabaseSync(normalized, { readOnly: true, timeout: 5_000 });
    db.exec("PRAGMA query_only = ON; BEGIN");
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (cause) {
    try { db?.exec("ROLLBACK"); } catch {}
    if (cause instanceof GmailNewSourceEnrollmentPublicationError) throw cause;
    throw new GmailNewSourceEnrollmentPublicationError(
      "Could not inspect World State for enrollment publication",
      "publication_database_read_failed",
      cause,
    );
  } finally {
    try { db?.close(); } finally { try { lease?.release(); } catch {} }
  }
}

function withBarrierReadStore(dbPath, access, fn) {
  return withDirectReadDb(dbPath, access, (db) => fn(Object.freeze({
    getProjectionScope: ({ sourceType, sourceAccount, scope }) => {
      const row = db.prepare(`
        SELECT status, last_complete_run_id, updated_at
        FROM projection_scope
        WHERE source_type = ? AND source_account = ? AND scope = ?
      `).get(sourceType, sourceAccount, scope);
      return row ? {
        status: row.status,
        lastCompleteRunId: row.last_complete_run_id,
        updatedAt: row.updated_at,
      } : { status: "uninitialized", lastCompleteRunId: null, updatedAt: null };
    },
    getCheckpoint: ({ sourceType, sourceAccount, scope }) => {
      const row = db.prepare(`
        SELECT cursor_json, last_complete_run_id, updated_at
        FROM source_checkpoint
        WHERE source_type = ? AND source_account = ? AND scope = ?
      `).get(sourceType, sourceAccount, scope);
      return row ? {
        cursor: parseJson(row.cursor_json),
        lastCompleteRunId: row.last_complete_run_id,
        updatedAt: row.updated_at,
      } : null;
    },
    getCurrentEntities: ({ sourceType, sourceAccount, scope }) =>
      db.prepare(`
        SELECT entity_type, entity_key, content_hash, payload_json, evidence_json,
               first_observed_at, last_verified_at, last_event_id, last_run_id,
               verification_status
        FROM current_entity
        WHERE source_type = ? AND source_account = ? AND scope = ?
        ORDER BY entity_type, entity_key
      `).all(sourceType, sourceAccount, scope).map((row) => ({
        entityType: row.entity_type,
        entityKey: row.entity_key,
        contentHash: row.content_hash,
        payload: parseJson(row.payload_json),
        evidence: parseJson(row.evidence_json),
        firstObservedAt: row.first_observed_at,
        lastVerifiedAt: row.last_verified_at,
        lastEventId: Number(row.last_event_id),
        lastRunId: row.last_run_id,
        verificationStatus: row.verification_status,
      })),
  })));
}

function unaffectedSnapshot(db, { newSourceAccount, instanceId }) {
  const predicate = `
    NOT (
      (source_type = 'gmail' AND source_account = ?)
      OR
      (source_type = 'jarvis_control' AND source_account = ? AND scope = 'gmail_source_identity_registry')
    )
  `;
  const args = [newSourceAccount, instanceId];
  return {
    version: "gmail-new-source-enrollment-unaffected-digest-v1",
    userVersion: Number(db.prepare("PRAGMA user_version").get().user_version),
    applicationId: Number(db.prepare("PRAGMA application_id").get().application_id),
    schema: rows(db, `
      SELECT type, name, tbl_name, sql
      FROM sqlite_master
      WHERE name NOT LIKE 'sqlite_%'
      ORDER BY type, name
    `),
    schemaMigrations: rows(db,
      "SELECT version, applied_at FROM schema_migration ORDER BY version"),
    replayControl: rows(db,
      "SELECT id, suppress_scope_commit FROM replay_control ORDER BY id"),
    ingestionLocks: rows(db,
      "SELECT lock_key, run_id, acquired_at FROM ingestion_lock ORDER BY lock_key"),
    runs: rows(db, `
      SELECT rowid AS ordinal, id, trigger_name, source_type, source_account, scope,
             operation_mode, status, started_at, finished_at, error_code, stats_json
      FROM automation_run WHERE ${predicate} ORDER BY rowid
    `, args),
    events: rows(db, `
      SELECT id, event_fingerprint, run_id, source_type, source_account, scope,
             entity_type, entity_key, observed_at, content_hash, payload_json,
             evidence_json, schema_version, operation
      FROM observation_event WHERE ${predicate} ORDER BY id
    `, args),
    checkpoints: rows(db, `
      SELECT source_type, source_account, scope, cursor_json, last_complete_run_id, updated_at
      FROM source_checkpoint WHERE ${predicate}
      ORDER BY source_type, source_account, scope
    `, args),
    currentEntities: rows(db, `
      SELECT source_type, source_account, scope, entity_type, entity_key, content_hash,
             payload_json, evidence_json, first_observed_at, last_verified_at,
             last_event_id, last_run_id, verification_status
      FROM current_entity WHERE ${predicate}
      ORDER BY source_type, source_account, scope, entity_type, entity_key
    `, args),
    projectionScopes: rows(db, `
      SELECT source_type, source_account, scope, status, last_complete_run_id, updated_at
      FROM projection_scope WHERE ${predicate}
      ORDER BY source_type, source_account, scope
    `, args),
    scopeCommits: rows(db, `
      SELECT id, source_type, source_account, scope, run_id, committed_at, cursor_json,
             max_event_id, entity_count, commit_kind
      FROM scope_commit WHERE ${predicate} ORDER BY id
    `, args),
    scopeCommitMembers: rows(db, `
      SELECT m.commit_id, m.entity_type, m.entity_key, m.content_hash, m.payload_json,
             m.evidence_json, m.first_observed_at, m.last_event_id
      FROM scope_commit_member m
      JOIN scope_commit c ON c.id = m.commit_id
      WHERE ${predicate.replaceAll("source_type", "c.source_type")
        .replaceAll("source_account", "c.source_account")
        .replaceAll("scope", "c.scope")}
      ORDER BY m.commit_id, m.entity_type, m.entity_key
    `, args),
    sequenceWatermarks: {
      observationEventMaxIncludedId: scalarMax(db, `
        SELECT MAX(id) AS value FROM observation_event WHERE ${predicate}
      `, args),
      scopeCommitMaxIncludedId: scalarMax(db, `
        SELECT MAX(id) AS value FROM scope_commit WHERE ${predicate}
      `, args),
    },
  };
}

function exactSourceSnapshot(db, sourceAccount) {
  const args = ["gmail", sourceAccount];
  return {
    version: "gmail-exact-source-durable-digest-v1",
    sourceType: "gmail",
    sourceAccount,
    runs: rows(db, `
      SELECT rowid AS ordinal, id, trigger_name, source_type, source_account, scope,
             operation_mode, status, started_at, finished_at, error_code, stats_json
      FROM automation_run WHERE source_type = ? AND source_account = ? ORDER BY rowid
    `, args),
    events: rows(db, `
      SELECT id, event_fingerprint, run_id, source_type, source_account, scope,
             entity_type, entity_key, observed_at, content_hash, payload_json,
             evidence_json, schema_version, operation
      FROM observation_event WHERE source_type = ? AND source_account = ? ORDER BY id
    `, args),
    checkpoints: rows(db, `
      SELECT source_type, source_account, scope, cursor_json, last_complete_run_id, updated_at
      FROM source_checkpoint WHERE source_type = ? AND source_account = ? ORDER BY scope
    `, args),
    currentEntities: rows(db, `
      SELECT source_type, source_account, scope, entity_type, entity_key, content_hash,
             payload_json, evidence_json, first_observed_at, last_verified_at,
             last_event_id, last_run_id, verification_status
      FROM current_entity WHERE source_type = ? AND source_account = ?
      ORDER BY scope, entity_type, entity_key
    `, args),
    projectionScopes: rows(db, `
      SELECT source_type, source_account, scope, status, last_complete_run_id, updated_at
      FROM projection_scope WHERE source_type = ? AND source_account = ? ORDER BY scope
    `, args),
    scopeCommits: rows(db, `
      SELECT id, source_type, source_account, scope, run_id, committed_at, cursor_json,
             max_event_id, entity_count, commit_kind
      FROM scope_commit WHERE source_type = ? AND source_account = ? ORDER BY id
    `, args),
    scopeCommitMembers: rows(db, `
      SELECT m.commit_id, m.entity_type, m.entity_key, m.content_hash, m.payload_json,
             m.evidence_json, m.first_observed_at, m.last_event_id
      FROM scope_commit_member m
      JOIN scope_commit c ON c.id = m.commit_id
      WHERE c.source_type = ? AND c.source_account = ?
      ORDER BY m.commit_id, m.entity_type, m.entity_key
    `, args),
    ingestionLocks: rows(db, `
      SELECT lock_key, run_id, acquired_at
      FROM ingestion_lock
      WHERE lock_key LIKE ? ESCAPE '\\'
      ORDER BY lock_key
    `, [escapeLike(`gmail:${sourceAccount}:`) + "%"]),
  };
}

function inspectSequenceState(db) {
  const sequenceRows = db.prepare("SELECT name, seq FROM sqlite_sequence ORDER BY name").all();
  const known = new Set(["observation_event", "scope_commit"]);
  if (sequenceRows.some((row) => !known.has(row.name))) {
    publicationFailure("sequence_state_changed", "Unexpected AUTOINCREMENT sequence state");
  }
  const schemaTables = db.prepare(`
    SELECT name FROM sqlite_master
    WHERE type = 'table' AND sql LIKE '%AUTOINCREMENT%'
    ORDER BY name
  `).all().map((row) => row.name);
  if (canonicalJson(schemaTables) !== canonicalJson([...known].sort())) {
    publicationFailure("sequence_state_changed", "Unexpected AUTOINCREMENT authority table");
  }
  const byName = new Map(sequenceRows.map((row) => [row.name, row.seq]));
  return {
    observationEvent: sequenceGap(db, byName, "observation_event"),
    scopeCommit: sequenceGap(db, byName, "scope_commit"),
  };
}

function sequenceGap(db, byName, tableName) {
  const maxId = db.prepare(`SELECT COALESCE(MAX(id), 0) AS value FROM ${tableName}`).get().value;
  const seq = byName.has(tableName) ? byName.get(tableName) : 0;
  if (typeof maxId !== "number"
    || typeof seq !== "number"
    || !Number.isSafeInteger(maxId)
    || !Number.isSafeInteger(seq)
    || maxId < 0
    || seq < maxId) {
    publicationFailure("sequence_state_changed", "Malformed AUTOINCREMENT sequence state");
  }
  return { maxId, seq, gap: seq - maxId };
}

function inspectFootprintDb(db, sourceAccount) {
  const args = ["gmail", sourceAccount, GMAIL_SCOPE];
  const directTables = [
    "automation_run",
    "observation_event",
    "source_checkpoint",
    "current_entity",
    "projection_scope",
    "scope_commit",
  ];
  const unexpectedScopeRows = directTables.reduce((total, tableName) =>
    total + Number(db.prepare(`
      SELECT COUNT(*) AS count FROM ${tableName}
      WHERE source_type = ? AND source_account = ? AND scope <> ?
    `).get(...args).count), 0)
    + Number(db.prepare(`
      SELECT COUNT(*) AS count
      FROM scope_commit_member m JOIN scope_commit c ON c.id = m.commit_id
      WHERE c.source_type = ? AND c.source_account = ? AND c.scope <> ?
    `).get(...args).count);
  const allowed = ["gmail_delivery_receipt", "gmail_acquisition_health"];
  const unexpectedEntityTypeRows =
    Number(db.prepare(`
      SELECT COUNT(*) AS count FROM observation_event
      WHERE source_type = ? AND source_account = ? AND entity_type NOT IN (?, ?)
    `).get("gmail", sourceAccount, ...allowed).count)
    + Number(db.prepare(`
      SELECT COUNT(*) AS count FROM current_entity
      WHERE source_type = ? AND source_account = ? AND entity_type NOT IN (?, ?)
    `).get("gmail", sourceAccount, ...allowed).count)
    + Number(db.prepare(`
      SELECT COUNT(*) AS count
      FROM scope_commit_member m JOIN scope_commit c ON c.id = m.commit_id
      WHERE c.source_type = ? AND c.source_account = ? AND m.entity_type NOT IN (?, ?)
    `).get("gmail", sourceAccount, ...allowed).count);
  return {
    valid: unexpectedScopeRows === 0 && unexpectedEntityTypeRows === 0,
    unexpectedScopeRows,
    unexpectedEntityTypeRows,
  };
}

function inspectFreshnessDb(db, sourceAccount) {
  const args = ["gmail", sourceAccount];
  const direct = [
    "automation_run",
    "observation_event",
    "source_checkpoint",
    "current_entity",
    "projection_scope",
    "scope_commit",
  ].reduce((total, tableName) => total + Number(db.prepare(`
    SELECT COUNT(*) AS count FROM ${tableName}
    WHERE source_type = ? AND source_account = ?
  `).get(...args).count), 0);
  const members = Number(db.prepare(`
    SELECT COUNT(*) AS count
    FROM scope_commit_member m JOIN scope_commit c ON c.id = m.commit_id
    WHERE c.source_type = ? AND c.source_account = ?
  `).get(...args).count);
  const prefix = `gmail:${sourceAccount}:`;
  const locks = Number(db.prepare(`
    SELECT COUNT(*) AS count FROM ingestion_lock
    WHERE substr(lock_key, 1, ?) = ?
  `).get(prefix.length, prefix).count);
  const totalRows = direct + members + locks;
  return { fresh: totalRows === 0, totalRows };
}

function rows(db, sql, args = []) {
  return db.prepare(sql).all(...args).map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [
      key,
      normalizeSqlValue(value),
    ])));
}

function scalarMax(db, sql, args = []) {
  const value = db.prepare(sql).get(...args).value;
  return value === null || value === undefined ? null : Number(value);
}

function normalizeSqlValue(value) {
  if (value === null || typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  publicationFailure("publication_database_read_failed", "Unsupported SQLite value in publication digest");
}

function parseJson(value) {
  try { return JSON.parse(value); }
  catch (cause) {
    throw new GmailNewSourceEnrollmentPublicationError(
      "Stored World State JSON is malformed",
      "publication_database_read_failed",
      cause,
    );
  }
}

function inspectDatabaseHealth(dbPath, access = {}) {
  return withDirectReadDb(dbPath, access, inspectDatabaseHealthDirect);
}

function assertNoPendingSqliteWalFrames(dbPath) {
  const walPath = `${dbPath}-wal`;
  if (!fs.existsSync(walPath)) return;
  let size;
  try { size = fs.statSync(walPath).size; }
  catch (cause) {
    throw new GmailNewSourceEnrollmentPublicationError(
      "Could not inspect SQLite WAL sidecar",
      "sqlite_sidecar_inspection_failed",
      cause,
    );
  }
  if (size !== 0) {
    publicationFailure(
      "sqlite_wal_frames_present",
      "SQLite WAL contains pending data; publication requires checkpointed state",
    );
  }
}

function removeInertSqliteSidecars(dbPath) {
  assertNoPendingSqliteWalFrames(dbPath);
  try {
    fs.rmSync(`${dbPath}-wal`, { force: true });
    fs.rmSync(`${dbPath}-shm`, { force: true });
  } catch (cause) {
    throw new GmailNewSourceEnrollmentPublicationError(
      "Could not remove inert SQLite sidecars",
      "sqlite_sidecar_cleanup_failed",
      cause,
    );
  }
}

function normalizeAbsolutePath(value, name) {
  if (typeof value !== "string"
    || value.length < 1
    || value.length > 4_096
    || !path.isAbsolute(value)) {
    publicationFailure("invalid_publication_path", `${name} must be a bounded absolute path`);
  }
  return path.resolve(value);
}

function assertUnix(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    publicationFailure("publication_time_invalid", "Publication time is invalid");
  }
}

function hasExactKeys(value, keys) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length
    && expected.every((key, index) => actual[index] === key);
}

function isSha(value) {
  return typeof value === "string" && SHA256.test(value);
}

function samePath(left, right) {
  const a = path.resolve(left);
  const b = path.resolve(right);
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function escapeLike(value) {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

function publicationFailure(code, message, cause = undefined) {
  throw new GmailNewSourceEnrollmentPublicationError(message, code, cause);
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}
