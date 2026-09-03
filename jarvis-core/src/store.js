import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const MIGRATIONS = Object.freeze([
  {
    version: 1,
    sql: `
      CREATE TABLE schema_migration (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE automation_run (
        id TEXT PRIMARY KEY,
        trigger_name TEXT NOT NULL,
        source_type TEXT NOT NULL,
        source_account TEXT NOT NULL,
        scope TEXT NOT NULL,
        operation_mode TEXT NOT NULL CHECK (operation_mode IN ('halt', 'read_only')),
        status TEXT NOT NULL CHECK (status IN ('proposed', 'attempted', 'verified', 'failed', 'blocked')),
        started_at TEXT NOT NULL,
        finished_at TEXT,
        error_code TEXT,
        stats_json TEXT NOT NULL DEFAULT '{}'
      );

      CREATE TABLE observation_event (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_fingerprint TEXT NOT NULL UNIQUE,
        run_id TEXT NOT NULL REFERENCES automation_run(id),
        source_type TEXT NOT NULL,
        source_account TEXT NOT NULL,
        scope TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_key TEXT NOT NULL,
        observed_at TEXT NOT NULL,
        content_hash TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        evidence_json TEXT NOT NULL,
        schema_version INTEGER NOT NULL DEFAULT 1
      );

      CREATE INDEX observation_entity_history
        ON observation_event(source_type, source_account, scope, entity_type, entity_key, observed_at);

      CREATE TABLE source_checkpoint (
        source_type TEXT NOT NULL,
        source_account TEXT NOT NULL,
        scope TEXT NOT NULL,
        cursor_json TEXT NOT NULL,
        last_complete_run_id TEXT NOT NULL REFERENCES automation_run(id),
        updated_at TEXT NOT NULL,
        PRIMARY KEY (source_type, source_account, scope)
      );

      CREATE TABLE ingestion_lock (
        lock_key TEXT PRIMARY KEY,
        run_id TEXT NOT NULL REFERENCES automation_run(id),
        acquired_at TEXT NOT NULL
      );
    `,
  },
]);

export function openStore(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;");
  migrate(db);

  return Object.freeze({
    close: () => db.close(),
    integrityCheck: () => db.prepare("PRAGMA integrity_check").get().integrity_check,
    startRun: (run) => db.prepare(`
      INSERT INTO automation_run
        (id, trigger_name, source_type, source_account, scope, operation_mode, status, started_at)
      VALUES (?, ?, ?, ?, ?, ?, 'attempted', ?)
    `).run(run.id, run.triggerName, run.sourceType, run.sourceAccount, run.scope, run.operationMode, run.startedAt),
    finishRun: ({ id, status, finishedAt, errorCode = null, stats = {} }) => db.prepare(`
      UPDATE automation_run
      SET status = ?, finished_at = ?, error_code = ?, stats_json = ?
      WHERE id = ?
    `).run(status, finishedAt, errorCode, JSON.stringify(stats), id),
    acquireLock: ({ lockKey, runId, acquiredAt }) => {
      try {
        db.prepare("INSERT INTO ingestion_lock(lock_key, run_id, acquired_at) VALUES (?, ?, ?)")
          .run(lockKey, runId, acquiredAt);
        return true;
      } catch (error) {
        if (String(error.message).includes("UNIQUE constraint failed")) return false;
        throw error;
      }
    },
    releaseLock: (lockKey, runId) => db.prepare("DELETE FROM ingestion_lock WHERE lock_key = ? AND run_id = ?")
      .run(lockKey, runId),
    getCheckpoint: ({ sourceType, sourceAccount, scope }) => {
      const row = db.prepare(`
        SELECT cursor_json, last_complete_run_id, updated_at
        FROM source_checkpoint
        WHERE source_type = ? AND source_account = ? AND scope = ?
      `).get(sourceType, sourceAccount, scope);
      return row ? {
        cursor: JSON.parse(row.cursor_json),
        lastCompleteRunId: row.last_complete_run_id,
        updatedAt: row.updated_at,
      } : null;
    },
    commitCompleteScope: ({ runId, sourceType, sourceAccount, scope, observedAt, cursor, events }) => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const insert = db.prepare(`
          INSERT OR IGNORE INTO observation_event
            (event_fingerprint, run_id, source_type, source_account, scope, entity_type, entity_key,
             observed_at, content_hash, payload_json, evidence_json, schema_version)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
        `);
        let inserted = 0;
        for (const event of events) {
          const result = insert.run(
            event.fingerprint, runId, sourceType, sourceAccount, scope, event.entityType, event.entityKey,
            observedAt, event.contentHash, event.payloadJson, event.evidenceJson,
          );
          inserted += Number(result.changes);
        }
        db.prepare(`
          INSERT INTO source_checkpoint
            (source_type, source_account, scope, cursor_json, last_complete_run_id, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(source_type, source_account, scope) DO UPDATE SET
            cursor_json = excluded.cursor_json,
            last_complete_run_id = excluded.last_complete_run_id,
            updated_at = excluded.updated_at
        `).run(sourceType, sourceAccount, scope, JSON.stringify(cursor), runId, observedAt);
        db.exec("COMMIT");
        return { inserted, duplicates: events.length - inserted };
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    countEvents: () => Number(db.prepare("SELECT COUNT(*) AS count FROM observation_event").get().count),
    countRuns: () => Number(db.prepare("SELECT COUNT(*) AS count FROM automation_run").get().count),
    getRun: (id) => db.prepare("SELECT * FROM automation_run WHERE id = ?").get(id) || null,
    getStatus: () => ({
      integrity: db.prepare("PRAGMA integrity_check").get().integrity_check,
      schemaVersion: Number(db.prepare("PRAGMA user_version").get().user_version),
      runs: Number(db.prepare("SELECT COUNT(*) AS count FROM automation_run").get().count),
      events: Number(db.prepare("SELECT COUNT(*) AS count FROM observation_event").get().count),
      checkpoints: Number(db.prepare("SELECT COUNT(*) AS count FROM source_checkpoint").get().count),
      activeLocks: Number(db.prepare("SELECT COUNT(*) AS count FROM ingestion_lock").get().count),
      latestRun: db.prepare(`
        SELECT id, trigger_name, source_type, scope, operation_mode, status, started_at, finished_at, error_code
        FROM automation_run ORDER BY started_at DESC LIMIT 1
      `).get() || null,
    }),
  });
}

function migrate(db) {
  const hasMigrationTable = db.prepare(`
    SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = 'schema_migration'
  `).get();
  const applied = hasMigrationTable
    ? new Set(db.prepare("SELECT version FROM schema_migration").all().map((row) => row.version))
    : new Set();

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_migration(version, applied_at) VALUES (?, ?)")
        .run(migration.version, new Date().toISOString());
      db.exec(`PRAGMA user_version = ${migration.version}`);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}
