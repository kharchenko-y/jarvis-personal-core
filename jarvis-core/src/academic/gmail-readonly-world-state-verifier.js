import { existsSync, statSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { canonicalJson, sha256 } from "../canonical.js";

export const GMAIL_WORLD_STATE_VERIFIER_VERSION = "gmail-readonly-world-state-verifier-v1";
export const GMAIL_WORLD_STATE_SOURCE = "gmail";
export const GMAIL_WORLD_STATE_SCOPE = "academic_mail_receipts";

const EXPECTED_SCHEMA_VERSION = 3;
const HEALTH_KEY = "gmail-readonly-health";
const RECEIPT_TYPE = "gmail_delivery_receipt";
const HEALTH_TYPE = "gmail_acquisition_health";
const SHA256 = /^[a-f0-9]{64}$/;
const ACCOUNT = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const QUERY_FAMILY = /^[a-z0-9][a-z0-9._-]{0,63}$/i;
const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const EMAIL = /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const URL = /(?:\b(?:https?|ftp):\/\/|\bwww\.)/i;
const HEALTH_FAILURE_CODES = new Set([
  "authentication_required", "configuration_error", "external_body_part_unavailable",
  "malformed_provider_response", "network_error", "pagination_limit_reached", "permission_denied",
  "rate_limited", "read_contract_violation", "response_too_large", "transient_provider_error",
]);

const RECEIPT_KEYS = [
  "absenceClaimAllowed", "attachmentsDownloaded", "contentTrust", "deliveryKey",
  "externalWriteAuthorized", "instructionAuthority", "internetMessageIdHash", "provider",
  "providerMessageIdHash", "rawAddressesPersisted", "rawBodyPersisted", "rawHeadersPersisted",
  "rawHtmlPersisted", "receivedUnix", "recognitionAuthority", "semanticContentPersisted",
  "senderDomain", "subjectHash", "teamsAbsenceClaimAllowed", "threadIdHash", "urlsPersisted", "version",
];
const RECEIPT_EVIDENCE_KEYS = [
  "absenceClaimAllowed", "acquisitionWindowEndUnix", "acquisitionWindowStartUnix", "contentTrust",
  "contract", "coverageClaim", "externalWriteAuthorized", "instructionAuthority", "matchedQueryFamilyIds",
  "provider", "queryPlanFingerprint", "semanticRecognitionPerformed", "teamsAbsenceClaimAllowed",
];
const HEALTH_KEYS = [
  "absenceClaimAllowed", "acquiredMessages", "bodyCoverageLimited", "checkedAtUnix", "checkpointAdvanced", "coverageClaim",
  "credentialsState", "duplicateProviderIds", "externalWriteAuthorized", "failureCode",
  "forwardingState", "healthFingerprint", "instructionAuthority", "lastSuccessfulPollUnix", "matchedMessages",
  "nextCheckpointUnix", "paginationTruncated", "pollSucceeded", "previousCheckpointUnix", "providerContentTrust",
  "queryFamilyIds", "queryPlanFingerprint", "responseTruncated", "scopeComplete", "state",
  "teamsAbsenceClaimAllowed", "version", "zeroMatchingMessages",
];
const HEALTH_EVIDENCE_KEYS = [
  "absenceClaimAllowed", "contentTrust", "contract", "coverageClaim", "externalWriteAuthorized",
  "instructionAuthority", "provider", "queryPlanFingerprint", "teamsAbsenceClaimAllowed",
];
const CURSOR_KEYS = [
  "absence_claim_allowed", "coverage_claim", "gmail_checkpoint_unix", "query_plan_fingerprint",
  "teams_absence_claim_allowed", "version",
];

export class GmailWorldStateVerifierError extends Error {
  constructor(message, code = "gmail_world_state_verifier_error", cause) {
    super(message, { cause });
    this.name = "GmailWorldStateVerifierError";
    this.code = code;
  }
}

export function verifyGmailReadonlyWorldState({ dbPath, account } = {}) {
  validateInputs(dbPath, account);
  let db;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true, timeout: 5_000 });
    db.exec("PRAGMA query_only = ON; BEGIN");
    const snapshot = readSnapshot(db, account);
    const result = evaluateSnapshot(snapshot);
    db.exec("COMMIT");
    return Object.freeze(result);
  } catch (cause) {
    try { db?.exec("ROLLBACK"); } catch { /* Preserve the original bounded error. */ }
    if (cause instanceof GmailWorldStateVerifierError) throw cause;
    throw new GmailWorldStateVerifierError(
      "Could not inspect the Gmail World State scope read-only",
      "gmail_world_state_read_failed",
      cause,
    );
  } finally {
    db?.close();
  }
}

function validateInputs(dbPath, account) {
  if (typeof dbPath !== "string" || dbPath.length < 1 || dbPath.length > 4_096 || !path.isAbsolute(dbPath)) {
    throw new GmailWorldStateVerifierError("An absolute bounded database path is required", "invalid_database_path");
  }
  if (!existsSync(dbPath) || !statSync(dbPath).isFile()) {
    throw new GmailWorldStateVerifierError("The database file does not exist", "database_not_found");
  }
  if (typeof account !== "string" || !ACCOUNT.test(account)) {
    throw new GmailWorldStateVerifierError("A bounded Gmail connection id is required", "invalid_account_id");
  }
}

function readSnapshot(db, account) {
  const schemaVersion = Number(db.prepare("PRAGMA user_version").get().user_version);
  if (schemaVersion !== EXPECTED_SCHEMA_VERSION) {
    throw new GmailWorldStateVerifierError("Unsupported World State schema", "database_schema_invalid");
  }
  for (const table of ["current_entity", "projection_scope", "source_checkpoint", "scope_commit", "scope_commit_member", "automation_run", "ingestion_lock"]) {
    if (!db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = ?").get(table)) {
      throw new GmailWorldStateVerifierError("Required World State table is unavailable", "database_schema_invalid");
    }
  }

  const args = [GMAIL_WORLD_STATE_SOURCE, account, GMAIL_WORLD_STATE_SCOPE];
  const rows = db.prepare(`
    SELECT entity_type, entity_key, content_hash, payload_json, evidence_json,
           last_event_id, last_run_id, verification_status
    FROM current_entity
    WHERE source_type = ? AND source_account = ? AND scope = ?
    ORDER BY entity_type, entity_key
  `).all(...args).map((row) => ({
    entityType: row.entity_type,
    entityKey: row.entity_key,
    contentHash: row.content_hash,
    payload: parseJson(row.payload_json),
    evidence: parseJson(row.evidence_json),
    lastEventId: Number(row.last_event_id),
    lastRunId: row.last_run_id,
    verificationStatus: row.verification_status,
  }));
  const projectionRow = db.prepare(`
    SELECT status, last_complete_run_id, updated_at FROM projection_scope
    WHERE source_type = ? AND source_account = ? AND scope = ?
  `).get(...args);
  const checkpointRow = db.prepare(`
    SELECT cursor_json, last_complete_run_id, updated_at FROM source_checkpoint
    WHERE source_type = ? AND source_account = ? AND scope = ?
  `).get(...args);
  const commitRow = db.prepare(`
    SELECT id, run_id, committed_at, cursor_json, entity_count
    FROM scope_commit WHERE source_type = ? AND source_account = ? AND scope = ?
    ORDER BY id DESC LIMIT 1
  `).get(...args);
  const members = commitRow ? db.prepare(`
    SELECT entity_type, entity_key, content_hash, payload_json, evidence_json, last_event_id
    FROM scope_commit_member WHERE commit_id = ? ORDER BY entity_type, entity_key
  `).all(commitRow.id).map((row) => ({
    entityType: row.entity_type,
    entityKey: row.entity_key,
    contentHash: row.content_hash,
    payload: parseJson(row.payload_json),
    evidence: parseJson(row.evidence_json),
    lastEventId: Number(row.last_event_id),
  })) : [];
  const commitRun = commitRow
    ? db.prepare("SELECT status FROM automation_run WHERE id = ?").get(commitRow.run_id)
    : null;
  const activeLocks = Number(db.prepare("SELECT COUNT(*) AS count FROM ingestion_lock").get().count);

  return {
    rows,
    projection: projectionRow ? {
      status: projectionRow.status,
      lastCompleteRunId: projectionRow.last_complete_run_id,
      updatedAt: projectionRow.updated_at,
    } : null,
    checkpoint: checkpointRow ? {
      cursor: parseJson(checkpointRow.cursor_json),
      lastCompleteRunId: checkpointRow.last_complete_run_id,
      updatedAt: checkpointRow.updated_at,
    } : null,
    commit: commitRow ? {
      id: Number(commitRow.id),
      runId: commitRow.run_id,
      committedAt: commitRow.committed_at,
      cursor: parseJson(commitRow.cursor_json),
      entityCount: Number(commitRow.entity_count),
      runStatus: commitRun?.status || null,
    } : null,
    members,
    activeLocks,
  };
}

function evaluateSnapshot(snapshot) {
  const invalid = new Set();
  const blocking = new Set();
  const healthRows = snapshot.rows.filter((row) => row.entityType === HEALTH_TYPE);
  const receiptRows = snapshot.rows.filter((row) => row.entityType === RECEIPT_TYPE);
  const materialized = snapshot.rows.length > 0 || snapshot.projection !== null || snapshot.checkpoint !== null;

  for (const row of snapshot.rows) {
    if (![RECEIPT_TYPE, HEALTH_TYPE].includes(row.entityType)) invalid.add("unexpected_entity_type");
    if (!SHA256.test(row.contentHash) || !isObject(row.payload) || sha256(canonicalJson(row.payload)) !== row.contentHash) {
      invalid.add("entity_content_hash_invalid");
    }
    if (!isObject(row.evidence) || row.verificationStatus !== "verified") invalid.add("entity_contract_invalid");
    addLeakFailures(row.payload, invalid);
    addLeakFailures(row.evidence, invalid);
  }

  for (const row of receiptRows) validateReceipt(row, invalid);
  if (materialized && healthRows.length !== 1) invalid.add("health_entity_count_invalid");
  if (!materialized) blocking.add("scope_unmaterialized");

  const health = healthRows.length === 1 && isObject(healthRows[0].payload) ? healthRows[0].payload : null;
  if (healthRows.length === 1) validateHealth(healthRows[0], invalid);

  const checkpointValid = validateCheckpoint(snapshot.checkpoint, invalid, blocking);
  const projectionValid = validateProjection(snapshot.projection, invalid, blocking);
  if (health && checkpointValid) validateHealthCheckpointConsistency(health, healthRows[0], snapshot, invalid);

  const replayEligible = validateReplayEligibility(snapshot, invalid, blocking);
  const healthPromotable = health !== null
    && health.state === "healthy"
    && health.pollSucceeded === true
    && health.scopeComplete === true
    && health.paginationTruncated === false
    && health.responseTruncated === false
    && health.bodyCoverageLimited === false
    && health.checkpointAdvanced === true;
  if (health && !healthPromotable) blocking.add("health_not_promotable");
  if (!health) blocking.add("health_missing");

  let status = "verified_promotable";
  if (invalid.size > 0) status = "invalid_state";
  else if (blocking.size > 0 || !checkpointValid || !projectionValid || !replayEligible || !healthPromotable) status = "not_promotable";
  const failureCodes = [...new Set([...invalid, ...blocking])].sort();

  return {
    version: GMAIL_WORLD_STATE_VERIFIER_VERSION,
    status,
    sourceType: GMAIL_WORLD_STATE_SOURCE,
    scope: GMAIL_WORLD_STATE_SCOPE,
    entityCount: snapshot.rows.length,
    receiptCount: receiptRows.length,
    healthCount: healthRows.length,
    healthState: health?.state || null,
    zeroMatchingMessages: health?.zeroMatchingMessages === true,
    scopeComplete: health?.scopeComplete === true,
    checkpointPresent: snapshot.checkpoint !== null,
    checkpointValid,
    projectionStatus: snapshot.projection?.status || "uninitialized",
    projectionValid,
    replayEligible,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    databaseReadOnly: true,
    networkUsed: false,
    providerClientInstantiated: false,
    credentialsLoaded: false,
    failureCodes: Object.freeze(failureCodes),
  };
}

function validateReceipt(row, failures) {
  const value = row.payload;
  if (!exactKeys(value, RECEIPT_KEYS)) failures.add("receipt_schema_invalid");
  if (value?.version !== "gmail-readonly-delivery-receipt-v1" || value.provider !== "gmail") failures.add("receipt_schema_invalid");
  for (const field of ["deliveryKey", "providerMessageIdHash", "threadIdHash", "subjectHash"]) {
    if (!SHA256.test(value?.[field])) failures.add("receipt_hash_invalid");
  }
  if (value?.internetMessageIdHash !== null && !SHA256.test(value?.internetMessageIdHash)) failures.add("receipt_hash_invalid");
  if (!nonNegativeInteger(value?.receivedUnix)) failures.add("receipt_schema_invalid");
  if (value?.senderDomain !== null && (typeof value.senderDomain !== "string" || value.senderDomain !== value.senderDomain.toLowerCase() || !DOMAIN.test(value.senderDomain) || value.senderDomain.includes("@"))) {
    failures.add("sender_domain_invalid");
  }
  if (row.entityKey !== `receipt:${value?.deliveryKey}`) failures.add("receipt_identity_invalid");
  if (!authorityIsSafe(value) || value?.recognitionAuthority !== "none") failures.add("receipt_authority_invalid");
  for (const field of ["semanticContentPersisted", "rawBodyPersisted", "rawHtmlPersisted", "rawHeadersPersisted", "rawAddressesPersisted", "urlsPersisted", "attachmentsDownloaded"]) {
    if (value?.[field] !== false) failures.add("receipt_privacy_flags_invalid");
  }
  const evidence = row.evidence;
  if (!exactKeys(evidence, RECEIPT_EVIDENCE_KEYS)
    || evidence?.provider !== "gmail"
    || evidence?.contract !== "gmail-readonly-delivery-receipt-v1"
    || evidence?.coverageClaim !== "gmail_query_scope_only"
    || evidence?.semanticRecognitionPerformed !== false
    || !authorityIsSafe(evidence)
    || !SHA256.test(evidence?.queryPlanFingerprint)
    || !nonNegativeInteger(evidence?.acquisitionWindowStartUnix)
    || !nonNegativeInteger(evidence?.acquisitionWindowEndUnix)
    || evidence.acquisitionWindowStartUnix > evidence.acquisitionWindowEndUnix
    || !validQueryFamilies(evidence?.matchedQueryFamilyIds)) {
    failures.add("receipt_evidence_invalid");
  }
}

function validateHealth(row, failures) {
  const value = row.payload;
  if (!exactKeys(value, HEALTH_KEYS)
    || value?.version !== "gmail-readonly-health-v1"
    || !["healthy", "degraded", "unavailable", "unknown"].includes(value?.state)
    || !["present", "absent", "unknown"].includes(value?.credentialsState)
    || !["verified", "unknown", "stale", "unavailable"].includes(value?.forwardingState)
    || value?.coverageClaim !== "gmail_query_scope_only"
    || value?.providerContentTrust !== "untrusted"
    || value?.contentTrust !== undefined
    || !authorityIsSafe(value)
    || !SHA256.test(value?.queryPlanFingerprint)
    || !validQueryFamilies(value?.queryFamilyIds)
    || !nonNegativeInteger(value?.checkedAtUnix)
    || !optionalUnix(value?.lastSuccessfulPollUnix)
    || !optionalUnix(value?.previousCheckpointUnix)
    || !optionalUnix(value?.nextCheckpointUnix)
    || !["pollSucceeded", "zeroMatchingMessages", "scopeComplete", "bodyCoverageLimited", "paginationTruncated", "responseTruncated", "checkpointAdvanced"].every((field) => typeof value?.[field] === "boolean")
    || !["matchedMessages", "acquiredMessages", "duplicateProviderIds"].every((field) => nonNegativeInteger(value?.[field]))
    || (value?.failureCode !== null && !HEALTH_FAILURE_CODES.has(value?.failureCode))) {
    failures.add("health_schema_invalid");
  }
  const { healthFingerprint, ...core } = value || {};
  if (!SHA256.test(healthFingerprint) || sha256(core) !== healthFingerprint) failures.add("health_fingerprint_invalid");
  if (row.entityKey !== HEALTH_KEY) failures.add("health_identity_invalid");
  if (value?.zeroMatchingMessages === true && (value.matchedMessages !== 0 || value.acquiredMessages !== 0)) failures.add("health_consistency_invalid");
  if (value?.previousCheckpointUnix !== null && value?.nextCheckpointUnix !== null
    && value.previousCheckpointUnix > value.nextCheckpointUnix) failures.add("health_consistency_invalid");
  if (value?.lastSuccessfulPollUnix !== null && value?.checkedAtUnix < value.lastSuccessfulPollUnix) failures.add("health_consistency_invalid");
  if (value?.state === "healthy" && (
    value.credentialsState !== "present"
    || value.failureCode !== null
    || value.pollSucceeded !== true
    || value.scopeComplete !== true
    || value.paginationTruncated !== false
    || value.responseTruncated !== false
    || value.bodyCoverageLimited !== false
    || value.checkpointAdvanced !== true
    || value.matchedMessages !== value.acquiredMessages
    || value.zeroMatchingMessages !== (value.matchedMessages === 0)
  )) failures.add("health_consistency_invalid");
  const evidence = row.evidence;
  if (!exactKeys(evidence, HEALTH_EVIDENCE_KEYS)
    || evidence?.provider !== "gmail"
    || evidence?.contract !== "gmail-readonly-health-v1"
    || evidence?.coverageClaim !== "gmail_query_scope_only"
    || !authorityIsSafe(evidence)
    || evidence?.queryPlanFingerprint !== value?.queryPlanFingerprint) {
    failures.add("health_evidence_invalid");
  }
}

function validateCheckpoint(checkpoint, invalid, blocking) {
  if (!checkpoint) {
    blocking.add("checkpoint_missing");
    return false;
  }
  const cursor = checkpoint.cursor;
  const valid = exactKeys(cursor, CURSOR_KEYS)
    && cursor.version === "gmail-readonly-receipts-cursor-v1"
    && nonNegativeInteger(cursor.gmail_checkpoint_unix)
    && SHA256.test(cursor.query_plan_fingerprint)
    && cursor.coverage_claim === "gmail_query_scope_only"
    && cursor.absence_claim_allowed === false
    && cursor.teams_absence_claim_allowed === false
    && typeof checkpoint.lastCompleteRunId === "string"
    && typeof checkpoint.updatedAt === "string";
  if (!valid) invalid.add("checkpoint_invalid");
  return valid;
}

function validateProjection(projection, invalid, blocking) {
  if (!projection) {
    blocking.add("projection_uninitialized");
    return false;
  }
  if (!["verified", "stale"].includes(projection.status) || typeof projection.lastCompleteRunId !== "string" || typeof projection.updatedAt !== "string") {
    invalid.add("projection_invalid");
    return false;
  }
  if (projection.status !== "verified") {
    blocking.add("projection_stale");
    return false;
  }
  return true;
}

function validateHealthCheckpointConsistency(health, healthRow, snapshot, failures) {
  const cursor = snapshot.checkpoint.cursor;
  if (health.queryPlanFingerprint !== cursor.query_plan_fingerprint
    || health.nextCheckpointUnix !== cursor.gmail_checkpoint_unix
    || health.lastSuccessfulPollUnix !== cursor.gmail_checkpoint_unix
    || healthRow.lastRunId !== snapshot.checkpoint.lastCompleteRunId
    || snapshot.projection?.lastCompleteRunId !== snapshot.checkpoint.lastCompleteRunId
    || snapshot.projection?.updatedAt !== snapshot.checkpoint.updatedAt) {
    failures.add("checkpoint_health_inconsistent");
  }
}

function validateReplayEligibility(snapshot, invalid, blocking) {
  if (snapshot.activeLocks !== 0) {
    blocking.add("replay_scope_locked");
    return false;
  }
  if (!snapshot.commit || !snapshot.checkpoint || !snapshot.projection) {
    blocking.add("replay_commit_missing");
    return false;
  }
  const current = snapshot.rows.map(replayComparable);
  const members = snapshot.members.map(replayComparable);
  const eligible = snapshot.commit.runStatus === "verified"
    && snapshot.commit.runId === snapshot.checkpoint.lastCompleteRunId
    && snapshot.commit.runId === snapshot.projection.lastCompleteRunId
    && snapshot.commit.committedAt === snapshot.checkpoint.updatedAt
    && snapshot.commit.entityCount === snapshot.rows.length
    && snapshot.members.length === snapshot.rows.length
    && canonicalJson(snapshot.commit.cursor) === canonicalJson(snapshot.checkpoint.cursor)
    && canonicalJson(members) === canonicalJson(current)
    && snapshot.rows.every((row) => row.lastRunId === snapshot.commit.runId);
  if (!eligible) blocking.add("replay_ineligible");
  return eligible;
}

function replayComparable(row) {
  return {
    entityType: row.entityType,
    entityKey: row.entityKey,
    contentHash: row.contentHash,
    payload: row.payload,
    evidence: row.evidence,
    lastEventId: row.lastEventId,
  };
}

function authorityIsSafe(value) {
  return value?.instructionAuthority === "none"
    && value?.externalWriteAuthorized === false
    && value?.absenceClaimAllowed === false
    && value?.teamsAbsenceClaimAllowed === false
    && (value.contentTrust === "untrusted" || value.providerContentTrust === "untrusted");
}

function validQueryFamilies(values) {
  return Array.isArray(values)
    && values.length <= 8
    && values.every((value) => typeof value === "string" && QUERY_FAMILY.test(value))
    && new Set(values).size === values.length
    && canonicalJson(values) === canonicalJson([...values].sort());
}

function addLeakFailures(value, failures) {
  visitStrings(value, (text) => {
    if (EMAIL.test(text)) failures.add("email_address_leak_detected");
    if (URL.test(text)) failures.add("url_leak_detected");
  });
}

function visitStrings(value, visitor) {
  if (typeof value === "string") visitor(value);
  else if (Array.isArray(value)) value.forEach((item) => visitStrings(item, visitor));
  else if (isObject(value)) Object.values(value).forEach((item) => visitStrings(item, visitor));
}

function parseJson(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function exactKeys(value, expected) {
  return isObject(value) && canonicalJson(Object.keys(value).sort()) === canonicalJson([...expected].sort());
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonNegativeInteger(value) {
  return Number.isInteger(value) && value >= 0;
}

function optionalUnix(value) {
  return value === null || nonNegativeInteger(value);
}
