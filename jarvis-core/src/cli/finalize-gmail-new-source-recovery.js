import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const VERSION = "gmail-live-recovery-finalize-v1";
const PREPARATION_VERSION = "gmail-live-recovery-preparation-v1";
const SOURCE_ACCOUNT = /^gmail\.[a-f0-9]{24}$/;
const LOGICAL_SOURCE_ID = /^gsrc\.[a-f0-9]{32}$/;
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const WRITE_FLAG_NAMES = Object.freeze([
  "JARVIS_EXTERNAL_WRITE_AUTHORIZED",
  "JARVIS_ALLOW_WRITES",
  "JARVIS_ALLOW_EXTERNAL_WRITES",
]);
const CREDENTIAL_ENV_NAMES = Object.freeze([
  "GMAIL_READONLY_ACCESS_TOKEN",
  "GMAIL_ACCESS_TOKEN",
  "GMAIL_OAUTH_CLIENT_ID",
  "GMAIL_OAUTH_CLIENT_SECRET",
  "GMAIL_READONLY_REFRESH_TOKEN",
  "GMAIL_REFRESH_TOKEN",
  "GOOGLE_GMAIL_ACCESS_TOKEN",
  "GOOGLE_GMAIL_REFRESH_TOKEN",
]);
const PREPARATION_KEYS = Object.freeze([
  "version",
  "status",
  "logicalSourceId",
  "instanceId",
  "newSourceAccount",
  "anchorKeyPathHash",
  "preparation",
]);
const PROVIDER_PROOF_KEYS = Object.freeze([
  "version",
  "sourceAccount",
  "providerIdentityVerified",
  "clientVerified",
  "scopeVerified",
  "anchor",
]);
const STAGE_EVIDENCE_KEYS = Object.freeze([
  "version",
  "status",
  "sourceAccount",
  "lookbackDays",
  "inserted",
  "duplicates",
  "changed",
  "restored",
  "removed",
  "entityCount",
  "receiptCount",
  "healthCount",
  "healthState",
  "zeroMatchingMessages",
  "scopeComplete",
  "stageReplayDigest",
  "sourceWorldStateUnchanged",
  "nonGmailStateUnchanged",
  "stageReplayMatched",
  "databaseIntegrity",
  "schemaVersion",
  "activeLocks",
  "gmailVerifierStatus",
  "checkpointPresent",
  "checkpointValid",
  "queryContractBound",
  "bootstrapProvenancePresent",
  "projectionStatus",
  "projectionValid",
  "replayEligible",
  "verificationLineageValid",
  "failureCodes",
  "liveChildOperationMode",
  "liveChildNetworkEnabled",
  "verifierChildOperationMode",
  "verifierChildNetworkEnabled",
  "credentialSource",
  "providerContentPersistedToStage",
  "providerContentPersistedToProduction",
  "providerContentReturnedToOperator",
  "providerContentLogged",
  "rawBodyPersisted",
  "rawHtmlPersisted",
  "rawHeadersPersisted",
  "rawAddressesPersisted",
  "urlsPersisted",
  "attachmentsDownloaded",
  "contentTrust",
  "instructionAuthority",
  "absenceClaimAllowed",
  "teamsAbsenceClaimAllowed",
  "externalWriteAuthorized",
  "gmailWriteAuthorized",
  "productionWorldStateWriteAuthorized",
  "stagePromotionAuthorized",
  "parentEnvironmentMutationAttempted",
  "secretValuesPrinted",
  "cliVersion",
  "queryContractRebootstrapApplied",
]);

export async function finalizeGmailNewSourceRecovery({
  argv = process.argv.slice(2),
  env = process.env,
  nowUnix = () => Math.floor(Date.now() / 1000),
  dependencies = null,
} = {}) {
  assertOfflineParentBoundary(env);
  const args = parseArgs(argv);
  for (const input of [
    args.sourcePath,
    args.stagePath,
    args.stageManifestPath,
    args.preparationPath,
    args.stageEvidencePath,
    args.providerAnchorPath,
  ]) {
    assertRegularFile(input);
  }
  for (const output of [
    args.candidateManifestPath,
    args.backupPath,
    args.installCandidatePath,
    args.publicationManifestPath,
  ]) {
    assertAbsent(output);
  }

  const preparationArtifact = readPreparation(args.preparationPath);
  const stageEvidence = readStageEvidence(args.stageEvidencePath);
  const providerProof = readProviderProof(args.providerAnchorPath);

  assertTupleAgreement({
    preparationArtifact,
    stageEvidence,
    providerProof,
  });

  const timestamp = typeof nowUnix === "function" ? nowUnix() : nowUnix;
  if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
    throw failure("invalid_time", "Recovery finalization time is invalid");
  }
  if (timestamp < providerProof.anchor.verifiedAtUnix
    || timestamp > providerProof.anchor.validUntilUnix) {
    throw failure("provider_anchor_expired", "Provider anchor does not cover finalization activation time");
  }

  const deps = dependencies || await loadDependencies();
  const candidate = await deps.buildGmailNewSourceEnrollmentCandidate({
    sourcePath: args.sourcePath,
    stagePath: args.stagePath,
    stageManifestPath: args.stageManifestPath,
    candidateManifestPath: args.candidateManifestPath,
    preparation: preparationArtifact.preparation,
    gmailStageEvidence: stageEvidence,
    instanceId: preparationArtifact.instanceId,
    logicalSourceId: preparationArtifact.logicalSourceId,
    newSourceAccount: preparationArtifact.newSourceAccount,
    legacySourceAccount: args.legacySourceAccount,
    providerAnchor: providerProof.anchor,
    activatedAtUnix: timestamp,
    createdAtUnix: timestamp,
  });

  const publication = await deps.prepareGmailNewSourceEnrollmentPublication({
    sourcePath: args.sourcePath,
    enrollmentCandidatePath: args.stagePath,
    enrollmentCandidateManifestPath: args.candidateManifestPath,
    backupPath: args.backupPath,
    installCandidatePath: args.installCandidatePath,
    publicationManifestPath: args.publicationManifestPath,
    instanceId: preparationArtifact.instanceId,
    logicalSourceId: preparationArtifact.logicalSourceId,
    bindingRevision: 1,
    newSourceAccount: preparationArtifact.newSourceAccount,
    legacySourceAccount: args.legacySourceAccount,
    nowUnix: timestamp,
  });

  return Object.freeze({
    version: VERSION,
    status: "finalized",
    instanceId: preparationArtifact.instanceId,
    logicalSourceId: preparationArtifact.logicalSourceId,
    bindingRevision: 1,
    newSourceAccount: preparationArtifact.newSourceAccount,
    legacySourceAccount: args.legacySourceAccount,
    candidateReplayDigest: candidate.candidateReplayDigest,
    candidateDurableFingerprint: candidate.candidateDurableFingerprint,
    publicationStatus: publication.status,
    publicationCandidateVerified: publication.candidateReverified === true,
    productionBackupCreated: publication.productionBackupCreated === true,
    installCandidateCreated: publication.installCandidateCreated === true,
    productionWorldStateMutated: false,
    ownershipAcquired: false,
    publicationAuthorized: false,
    networkUsed: false,
    providerCalled: false,
    secretValuesPrinted: false,
  });
}

async function loadDependencies() {
  const [candidate, publication] = await Promise.all([
    import("../academic/gmail-new-source-enrollment-candidate.js"),
    import("../academic/gmail-new-source-enrollment-publication.js"),
  ]);
  return Object.freeze({
    buildGmailNewSourceEnrollmentCandidate: candidate.buildGmailNewSourceEnrollmentCandidate,
    prepareGmailNewSourceEnrollmentPublication:
      publication.prepareGmailNewSourceEnrollmentPublication,
  });
}

function assertTupleAgreement({ preparationArtifact, stageEvidence, providerProof }) {
  if (stageEvidence.sourceAccount !== preparationArtifact.newSourceAccount
    || providerProof.sourceAccount !== preparationArtifact.newSourceAccount
    || providerProof.anchor?.sourceAccount !== preparationArtifact.newSourceAccount) {
    throw failure("recovery_tuple_mismatch", "Recovery artifacts disagree on Gmail sourceAccount");
  }
  if (providerProof.providerIdentityVerified !== true
    || providerProof.clientVerified !== true
    || providerProof.scopeVerified !== true) {
    throw failure("provider_anchor_invalid", "Provider identity proof is not verified");
  }
  if (stageEvidence.status !== "verified_stage_evidence"
    || stageEvidence.gmailVerifierStatus !== "verified_promotable"
    || stageEvidence.queryContractRebootstrapApplied !== false) {
    throw failure("stage_evidence_invalid", "Saved Gmail stage evidence is not promotable");
  }
}

function readPreparation(filePath) {
  const value = readJson(filePath, "preparation_invalid");
  if (!hasExactKeys(value, PREPARATION_KEYS)
    || value.version !== PREPARATION_VERSION
    || value.status !== "prepared"
    || !LOGICAL_SOURCE_ID.test(value.logicalSourceId || "")
    || !INSTANCE_ID.test(value.instanceId || "")
    || !SOURCE_ACCOUNT.test(value.newSourceAccount || "")
    || !value.preparation
    || typeof value.preparation !== "object"
    || value.preparation.instanceId !== value.instanceId
    || value.preparation.newSourceAccount !== value.newSourceAccount) {
    throw failure("preparation_invalid", "Recovery preparation artifact is invalid");
  }
  return Object.freeze(value);
}

function readStageEvidence(filePath) {
  const value = readJson(filePath, "stage_evidence_invalid");
  if (!hasExactKeys(value, STAGE_EVIDENCE_KEYS)
    || value.status !== "verified_stage_evidence"
    || !SOURCE_ACCOUNT.test(value.sourceAccount || "")
    || value.gmailVerifierStatus !== "verified_promotable"
    || value.sourceWorldStateUnchanged !== true
    || value.nonGmailStateUnchanged !== true
    || value.stageReplayMatched !== true
    || value.databaseIntegrity !== "ok"
    || value.schemaVersion !== 3
    || value.activeLocks !== 0
    || value.checkpointPresent !== true
    || value.checkpointValid !== true
    || value.queryContractBound !== true
    || value.bootstrapProvenancePresent !== true
    || value.projectionStatus !== "verified"
    || value.projectionValid !== true
    || value.replayEligible !== true
    || value.verificationLineageValid !== true
    || !Array.isArray(value.failureCodes)
    || value.failureCodes.length !== 0
    || value.providerContentPersistedToStage !== true
    || value.providerContentPersistedToProduction !== false
    || value.providerContentReturnedToOperator !== false
    || value.providerContentLogged !== false
    || value.absenceClaimAllowed !== false
    || value.teamsAbsenceClaimAllowed !== false
    || value.externalWriteAuthorized !== false
    || value.gmailWriteAuthorized !== false
    || value.productionWorldStateWriteAuthorized !== false
    || value.stagePromotionAuthorized !== false
    || value.parentEnvironmentMutationAttempted !== false
    || value.secretValuesPrinted !== false
    || value.queryContractRebootstrapApplied !== false) {
    throw failure("stage_evidence_invalid", "Saved Gmail stage evidence is invalid");
  }
  return Object.freeze(value);
}

function readProviderProof(filePath) {
  const value = readJson(filePath, "provider_anchor_invalid");
  if (!hasExactKeys(value, PROVIDER_PROOF_KEYS)
    || value.version !== "gmail-provider-identity-proof-v1"
    || !SOURCE_ACCOUNT.test(value.sourceAccount || "")
    || value.providerIdentityVerified !== true
    || value.clientVerified !== true
    || value.scopeVerified !== true
    || !value.anchor
    || typeof value.anchor !== "object"
    || value.anchor.version !== "gmail-provider-identity-anchor-v1"
    || value.anchor.sourceAccount !== value.sourceAccount
    || !Number.isSafeInteger(value.anchor.verifiedAtUnix)
    || !Number.isSafeInteger(value.anchor.validUntilUnix)) {
    throw failure("provider_anchor_invalid", "Provider identity anchor artifact is invalid");
  }
  return Object.freeze(value);
}

function parseArgs(argv) {
  const required = new Set([
    "--source",
    "--stage",
    "--stage-manifest",
    "--preparation",
    "--stage-evidence",
    "--provider-anchor",
    "--candidate-manifest",
    "--backup",
    "--install-candidate",
    "--publication-manifest",
  ]);
  const allowed = new Set([...required, "--legacy-source-account"]);
  const values = new Map();
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!allowed.has(key) || values.has(key)) {
      throw failure("invalid_argument", "Unknown or duplicate recovery finalization argument");
    }
    const value = argv[++index];
    if (!value) throw failure("invalid_argument", "Recovery finalization argument is missing a value");
    values.set(key, value);
  }
  for (const key of required) {
    if (!values.has(key)) throw failure("invalid_argument", "Required recovery finalization argument is missing");
  }

  const result = {
    sourcePath: absolute(values.get("--source"), "source"),
    stagePath: absolute(values.get("--stage"), "stage"),
    stageManifestPath: absolute(values.get("--stage-manifest"), "stage-manifest"),
    preparationPath: absolute(values.get("--preparation"), "preparation"),
    stageEvidencePath: absolute(values.get("--stage-evidence"), "stage-evidence"),
    providerAnchorPath: absolute(values.get("--provider-anchor"), "provider-anchor"),
    candidateManifestPath: absolute(values.get("--candidate-manifest"), "candidate-manifest"),
    backupPath: absolute(values.get("--backup"), "backup"),
    installCandidatePath: absolute(values.get("--install-candidate"), "install-candidate"),
    publicationManifestPath: absolute(values.get("--publication-manifest"), "publication-manifest"),
    legacySourceAccount: values.get("--legacy-source-account") || null,
  };
  if (result.legacySourceAccount !== null && !SOURCE_ACCOUNT.test(result.legacySourceAccount)) {
    throw failure("invalid_argument", "Legacy Gmail sourceAccount is invalid");
  }
  const pathValues = Object.entries(result)
    .filter(([key]) => key.endsWith("Path"))
    .map(([, value]) => pathKey(value));
  if (new Set(pathValues).size !== pathValues.length) {
    throw failure("invalid_argument", "Recovery finalization paths must be distinct");
  }
  return Object.freeze(result);
}

function assertOfflineParentBoundary(env) {
  if (env.JARVIS_OPERATION_MODE !== "halt") {
    throw failure("unsafe_operation_mode", "Recovery finalization requires halt mode");
  }
  if (env.JARVIS_ALLOW_NETWORK !== "false") {
    throw failure("network_not_disabled", "Recovery finalization requires disabled networking");
  }
  if (CREDENTIAL_ENV_NAMES.some((name) => hasValue(env[name]))) {
    throw failure("provider_credentials_present", "Provider credentials are forbidden during recovery finalization");
  }
  if (WRITE_FLAG_NAMES.some((name) => Object.hasOwn(env, name))) {
    throw failure("external_write_flag_present", "External write flags must be absent");
  }
}

function readJson(filePath, code) {
  let raw;
  try { raw = fs.readFileSync(filePath, "utf8"); }
  catch (cause) { throw failure(code, "Required recovery JSON artifact is unavailable", cause); }
  if (Buffer.byteLength(raw, "utf8") > 1024 * 1024) {
    throw failure(code, "Recovery JSON artifact exceeds bounded size");
  }
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("object required");
    return value;
  } catch (cause) {
    throw failure(code, "Recovery JSON artifact is invalid", cause);
  }
}

function assertRegularFile(filePath) {
  let stat;
  try { stat = fs.statSync(filePath); }
  catch (cause) { throw failure("input_missing", "Recovery input file is unavailable", cause); }
  if (!stat.isFile()) throw failure("input_invalid", "Recovery input must be a regular file");
}

function assertAbsent(filePath) {
  if (fs.existsSync(filePath)) throw failure("output_exists", "Recovery output already exists");
}

function absolute(value, name) {
  if (typeof value !== "string" || value.length < 1 || value.length > 4096 || !path.isAbsolute(value)) {
    throw failure("invalid_argument", name + " must be a bounded absolute path");
  }
  return path.resolve(value);
}

function pathKey(value) {
  const resolved = path.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function hasExactKeys(value, keys) {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && expected.every((key, index) => key === actual[index]);
}

function hasValue(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function failure(code, message, cause = undefined) {
  const error = new Error(message, cause === undefined ? undefined : { cause });
  error.name = "GmailLiveRecoveryOperatorError";
  error.code = code;
  return error;
}

function safeCode(error) {
  return typeof error?.code === "string" && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(error.code)
    ? error.code
    : "gmail_live_recovery_finalize_failed";
}

export function isMainModule(metaUrl, argvPath) {
  return Boolean(argvPath && metaUrl === pathToFileURL(argvPath).href);
}

if (isMainModule(import.meta.url, process.argv[1])) {
  try {
    const result = await finalizeGmailNewSourceRecovery();
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(JSON.stringify({
      version: VERSION,
      status: "finalization_failed",
      errorCode: safeCode(error),
      ownerProofPersisted: false,
      providerCalled: false,
      networkUsed: false,
      productionWorldStateMutated: false,
      secretValuesPrinted: false,
    }) + "\n");
    process.exitCode = 1;
  }
}
