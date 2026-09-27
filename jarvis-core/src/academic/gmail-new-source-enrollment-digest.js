import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { canonicalJson, sha256 } from "../canonical.js";
import { acquireWorldStateReadLease } from "../world-state-access-ownership.js";

export const GMAIL_ENROLLMENT_UNAFFECTED_DIGEST_VERSION =
  "gmail-new-source-enrollment-unaffected-digest-v1";

const REGISTRY_SOURCE_TYPE = "jarvis_control";
const REGISTRY_SCOPE = "gmail_source_identity_registry";
const GMAIL_SOURCE_TYPE = "gmail";
const GMAIL_ACCOUNT = /^gmail\.[a-f0-9]{24}$/;
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const GMAIL_SCOPE = "academic_mail_receipts";
const GMAIL_ENTITY_TYPES = Object.freeze([
  "gmail_delivery_receipt",
  "gmail_acquisition_health",
]);
const AUTOINCREMENT_AUTHORITY_TABLES = Object.freeze([
  "observation_event",
  "scope_commit",
]);

export class GmailEnrollmentDigestError extends Error {
  constructor(message, code = "gmail_enrollment_stage_invalid", cause = undefined) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "GmailEnrollmentDigestError";
    this.code = code;
  }
}

export function computeGmailEnrollmentUnaffectedDigest(dbPath, {
  newSourceAccount,
  instanceId,
} = {}) {
  assertSourceAccount(newSourceAccount);
  assertInstanceId(instanceId);
  return withReadDb(dbPath, (db) => sha256(canonicalJson(
    readUnaffectedSnapshot(db, { newSourceAccount, instanceId }),
  )));
}

export function computeGmailSourceDurableDigest(dbPath, {
  sourceAccount,
} = {}) {
  assertSourceAccount(sourceAccount);
  return withReadDb(dbPath, (db) => sha256(canonicalJson(
    readExactSourceSnapshot(db, sourceAccount),
  )));
}

export function inspectGmailSourceDurableState(dbPath, {
  sourceAccount,
} = {}) {
  assertSourceAccount(sourceAccount);
  return withReadDb(dbPath, (db) => {
    const args = [GMAIL_SOURCE_TYPE, sourceAccount];
    const counts = {
      automationRuns: scalarCount(db,
        "SELECT COUNT(*) AS count FROM automation_run WHERE source_type = ? AND source_account = ?",
        args),
      observationEvents: scalarCount(db,
        "SELECT COUNT(*) AS count FROM observation_event WHERE source_type = ? AND source_account = ?",
        args),
      checkpoints: scalarCount(db,
        "SELECT COUNT(*) AS count FROM source_checkpoint WHERE source_type = ? AND source_account = ?",
        args),
      currentEntities: scalarCount(db,
        "SELECT COUNT(*) AS count FROM current_entity WHERE source_type = ? AND source_account = ?",
        args),
      projectionScopes: scalarCount(db,
        "SELECT COUNT(*) AS count FROM projection_scope WHERE source_type = ? AND source_account = ?",
        args),
      scopeCommits: scalarCount(db,
        "SELECT COUNT(*) AS count FROM scope_commit WHERE source_type = ? AND source_account = ?",
        args),
      scopeCommitMembers: scalarCount(db, `
        SELECT COUNT(*) AS count
        FROM scope_commit_member m
        JOIN scope_commit c ON c.id = m.commit_id
        WHERE c.source_type = ? AND c.source_account = ?
      `, args),
      ingestionLocks: scalarCount(db,
        "SELECT COUNT(*) AS count FROM ingestion_lock WHERE lock_key LIKE ? ESCAPE '\\'",
        [escapeLike(`${GMAIL_SOURCE_TYPE}:${sourceAccount}:`) + "%"]),
    };
    const totalRows = Object.values(counts).reduce((sum, value) => sum + value, 0);
    return deepFreeze({
      sourceType: GMAIL_SOURCE_TYPE,
      sourceAccount,
      totalRows,
      fresh: totalRows === 0,
      counts,
    });
  });
}

export function inspectGmailEnrollmentNewSourceFootprint(dbPath, {
  sourceAccount,
} = {}) {
  assertSourceAccount(sourceAccount);
  return withReadDb(dbPath, (db) => {
    const directTables = [
      "automation_run",
      "observation_event",
      "source_checkpoint",
      "current_entity",
      "projection_scope",
      "scope_commit",
    ];
    const unexpectedScopeCounts = Object.fromEntries(directTables.map((tableName) => [
      tableName,
      scalarCount(db, `
        SELECT COUNT(*) AS count
        FROM ${tableName}
        WHERE source_type = ? AND source_account = ? AND scope <> ?
      `, [GMAIL_SOURCE_TYPE, sourceAccount, GMAIL_SCOPE]),
    ]));
    const unexpectedMemberScopeCount = scalarCount(db, `
      SELECT COUNT(*) AS count
      FROM scope_commit_member m
      JOIN scope_commit c ON c.id = m.commit_id
      WHERE c.source_type = ? AND c.source_account = ? AND c.scope <> ?
    `, [GMAIL_SOURCE_TYPE, sourceAccount, GMAIL_SCOPE]);

    const allowedTypes = GMAIL_ENTITY_TYPES;
    const unexpectedEntityTypeCounts = {
      observation_event: scalarCount(db, `
        SELECT COUNT(*) AS count
        FROM observation_event
        WHERE source_type = ? AND source_account = ?
          AND entity_type NOT IN (?, ?)
      `, [GMAIL_SOURCE_TYPE, sourceAccount, ...allowedTypes]),
      current_entity: scalarCount(db, `
        SELECT COUNT(*) AS count
        FROM current_entity
        WHERE source_type = ? AND source_account = ?
          AND entity_type NOT IN (?, ?)
      `, [GMAIL_SOURCE_TYPE, sourceAccount, ...allowedTypes]),
      scope_commit_member: scalarCount(db, `
        SELECT COUNT(*) AS count
        FROM scope_commit_member m
        JOIN scope_commit c ON c.id = m.commit_id
        WHERE c.source_type = ? AND c.source_account = ?
          AND m.entity_type NOT IN (?, ?)
      `, [GMAIL_SOURCE_TYPE, sourceAccount, ...allowedTypes]),
    };

    const unexpectedScopeRows = Object.values(unexpectedScopeCounts)
      .reduce((sum, value) => sum + value, 0) + unexpectedMemberScopeCount;
    const unexpectedEntityTypeRows = Object.values(unexpectedEntityTypeCounts)
      .reduce((sum, value) => sum + value, 0);

    return deepFreeze({
      version: "gmail-enrollment-new-source-footprint-v1",
      sourceType: GMAIL_SOURCE_TYPE,
      sourceAccount,
      requiredScope: GMAIL_SCOPE,
      allowedEntityTypes: [...GMAIL_ENTITY_TYPES],
      valid: unexpectedScopeRows === 0 && unexpectedEntityTypeRows === 0,
      unexpectedScopeRows,
      unexpectedEntityTypeRows,
      unexpectedScopeCounts: {
        ...unexpectedScopeCounts,
        scope_commit_member: unexpectedMemberScopeCount,
      },
      unexpectedEntityTypeCounts,
    });
  });
}

export function inspectGmailEnrollmentSequenceGapState(dbPath) {
  return withReadDb(dbPath, (db) => {
    const autoIncrementTables = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table' AND sql LIKE '%AUTOINCREMENT%'
      ORDER BY name
    `).all().map((row) => row.name);
    if (canonicalJson(autoIncrementTables) !== canonicalJson([...AUTOINCREMENT_AUTHORITY_TABLES].sort())) {
      throw new GmailEnrollmentDigestError(
        "World State AUTOINCREMENT authority tables are unexpected",
        "gmail_enrollment_sequence_state_changed",
      );
    }

    const sequenceRows = db.prepare(`
      SELECT name, seq FROM sqlite_sequence ORDER BY name
    `).all();
    const unknownSequenceRows = sequenceRows.filter(
      (row) => !AUTOINCREMENT_AUTHORITY_TABLES.includes(row.name),
    );
    if (unknownSequenceRows.length !== 0) {
      throw new GmailEnrollmentDigestError(
        "World State AUTOINCREMENT sequence state is unexpected",
        "gmail_enrollment_sequence_state_changed",
      );
    }

    const byName = new Map(sequenceRows.map((row) => [row.name, row.seq]));
    const observationEvent = readSequenceGap(db, byName, "observation_event");
    const scopeCommit = readSequenceGap(db, byName, "scope_commit");
    return deepFreeze({
      version: "gmail-enrollment-sequence-gap-state-v1",
      observationEvent,
      scopeCommit,
    });
  });
}

function readUnaffectedSnapshot(db, { newSourceAccount, instanceId }) {
  const predicate = `
    NOT (
      (source_type = 'gmail' AND source_account = ?)
      OR
      (source_type = 'jarvis_control' AND source_account = ? AND scope = 'gmail_source_identity_registry')
    )
  `;
  const args = [newSourceAccount, instanceId];
  return {
    version: GMAIL_ENROLLMENT_UNAFFECTED_DIGEST_VERSION,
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
      FROM automation_run
      WHERE ${predicate}
      ORDER BY rowid
    `, args),
    events: rows(db, `
      SELECT id, event_fingerprint, run_id, source_type, source_account, scope,
             entity_type, entity_key, observed_at, content_hash, payload_json,
             evidence_json, schema_version, operation
      FROM observation_event
      WHERE ${predicate}
      ORDER BY id
    `, args),
    checkpoints: rows(db, `
      SELECT source_type, source_account, scope, cursor_json, last_complete_run_id, updated_at
      FROM source_checkpoint
      WHERE ${predicate}
      ORDER BY source_type, source_account, scope
    `, args),
    currentEntities: rows(db, `
      SELECT source_type, source_account, scope, entity_type, entity_key, content_hash,
             payload_json, evidence_json, first_observed_at, last_verified_at,
             last_event_id, last_run_id, verification_status
      FROM current_entity
      WHERE ${predicate}
      ORDER BY source_type, source_account, scope, entity_type, entity_key
    `, args),
    projectionScopes: rows(db, `
      SELECT source_type, source_account, scope, status, last_complete_run_id, updated_at
      FROM projection_scope
      WHERE ${predicate}
      ORDER BY source_type, source_account, scope
    `, args),
    scopeCommits: rows(db, `
      SELECT id, source_type, source_account, scope, run_id, committed_at, cursor_json,
             max_event_id, entity_count, commit_kind
      FROM scope_commit
      WHERE ${predicate}
      ORDER BY id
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

function readExactSourceSnapshot(db, sourceAccount) {
  const args = [GMAIL_SOURCE_TYPE, sourceAccount];
  return {
    version: "gmail-exact-source-durable-digest-v1",
    sourceType: GMAIL_SOURCE_TYPE,
    sourceAccount,
    runs: rows(db, `
      SELECT rowid AS ordinal, id, trigger_name, source_type, source_account, scope,
             operation_mode, status, started_at, finished_at, error_code, stats_json
      FROM automation_run
      WHERE source_type = ? AND source_account = ?
      ORDER BY rowid
    `, args),
    events: rows(db, `
      SELECT id, event_fingerprint, run_id, source_type, source_account, scope,
             entity_type, entity_key, observed_at, content_hash, payload_json,
             evidence_json, schema_version, operation
      FROM observation_event
      WHERE source_type = ? AND source_account = ?
      ORDER BY id
    `, args),
    checkpoints: rows(db, `
      SELECT source_type, source_account, scope, cursor_json, last_complete_run_id, updated_at
      FROM source_checkpoint
      WHERE source_type = ? AND source_account = ?
      ORDER BY scope
    `, args),
    currentEntities: rows(db, `
      SELECT source_type, source_account, scope, entity_type, entity_key, content_hash,
             payload_json, evidence_json, first_observed_at, last_verified_at,
             last_event_id, last_run_id, verification_status
      FROM current_entity
      WHERE source_type = ? AND source_account = ?
      ORDER BY scope, entity_type, entity_key
    `, args),
    projectionScopes: rows(db, `
      SELECT source_type, source_account, scope, status, last_complete_run_id, updated_at
      FROM projection_scope
      WHERE source_type = ? AND source_account = ?
      ORDER BY scope
    `, args),
    scopeCommits: rows(db, `
      SELECT id, source_type, source_account, scope, run_id, committed_at, cursor_json,
             max_event_id, entity_count, commit_kind
      FROM scope_commit
      WHERE source_type = ? AND source_account = ?
      ORDER BY id
    `, args),
    scopeCommitMembers: rows(db, `
      SELECT m.commit_id, m.entity_type, m.entity_key, m.content_hash, m.payload_json,
             m.evidence_json, m.first_observed_at, m.last_event_id
      FROM scope_commit_member m
      JOIN scope_commit c ON c.id = m.commit_id
      WHERE c.source_type = ? AND c.source_account = ?
      ORDER BY m.commit_id, m.entity_type, m.entity_key
    `, args),
    ingestionLocks: rows(db,
      "SELECT lock_key, run_id, acquired_at FROM ingestion_lock WHERE lock_key LIKE ? ESCAPE '\\' ORDER BY lock_key",
      [escapeLike(`${GMAIL_SOURCE_TYPE}:${sourceAccount}:`) + "%"]),
  };
}

function withReadDb(dbPath, fn) {
  const normalized = normalizeAbsolutePath(dbPath);
  const lease = acquireWorldStateReadLease(normalized);
  let db;
  try {
    db = new DatabaseSync(normalized, { readOnly: true, timeout: 5_000 });
    db.exec("PRAGMA query_only = ON; BEGIN");
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (cause) {
    try { db?.exec("ROLLBACK"); } catch {}
    if (cause instanceof GmailEnrollmentDigestError) throw cause;
    throw new GmailEnrollmentDigestError(
      "Could not inspect Gmail enrollment durable state",
      "gmail_enrollment_stage_invalid",
      cause,
    );
  } finally {
    try { db?.close(); } finally { lease.release(); }
  }
}

function readSequenceGap(db, sequenceByName, tableName) {
  const maxRaw = db.prepare(`SELECT COALESCE(MAX(id), 0) AS max_id FROM ${tableName}`).get().max_id;
  const seqRaw = sequenceByName.has(tableName) ? sequenceByName.get(tableName) : 0;
  if (typeof maxRaw !== "number"
    || typeof seqRaw !== "number"
    || !Number.isSafeInteger(maxRaw)
    || maxRaw < 0
    || !Number.isSafeInteger(seqRaw)
    || seqRaw < 0
    || seqRaw < maxRaw) {
    throw new GmailEnrollmentDigestError(
      "World State AUTOINCREMENT sequence state is malformed",
      "gmail_enrollment_sequence_state_changed",
    );
  }
  const maxId = maxRaw;
  const seq = seqRaw;
  if (!Number.isSafeInteger(seq - maxId)) {
    throw new GmailEnrollmentDigestError(
      "World State AUTOINCREMENT sequence state is malformed",
      "gmail_enrollment_sequence_state_changed",
    );
  }
  return {
    tableName,
    maxId,
    seq,
    gap: seq - maxId,
  };
}

function rows(db, sql, args = []) {
  return db.prepare(sql).all(...args).map((row) =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [key, normalizeValue(value)])));
}

function scalarCount(db, sql, args = []) {
  return Number(db.prepare(sql).get(...args).count);
}

function scalarMax(db, sql, args = []) {
  const value = db.prepare(sql).get(...args).value;
  return value === null || value === undefined ? null : Number(value);
}

function normalizeValue(value) {
  if (value === null || typeof value === "string" || typeof value === "number") return value;
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  throw new GmailEnrollmentDigestError(
    "Unsupported SQLite value in Gmail enrollment digest",
    "gmail_enrollment_stage_invalid",
  );
}

function assertSourceAccount(value) {
  if (typeof value !== "string" || !GMAIL_ACCOUNT.test(value)) {
    throw new GmailEnrollmentDigestError(
      "Gmail enrollment source account is invalid",
      "gmail_enrollment_stage_invalid",
    );
  }
}

function assertInstanceId(value) {
  if (typeof value !== "string" || !INSTANCE_ID.test(value)) {
    throw new GmailEnrollmentDigestError(
      "Jarvis instance identifier is invalid",
      "gmail_enrollment_stage_invalid",
    );
  }
}

function normalizeAbsolutePath(value) {
  if (typeof value !== "string"
    || value.length < 1
    || value.length > 4_096
    || !path.isAbsolute(value)) {
    throw new GmailEnrollmentDigestError(
      "A bounded absolute database path is required",
      "gmail_enrollment_stage_invalid",
    );
  }
  return path.resolve(value);
}

function escapeLike(value) {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}
