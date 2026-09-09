import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { BoundedReadSessionError, openReadOnlyStore } from "../src/read-only-store.js";

const LIMITS = Object.freeze({
  maxStoreScalarUtf8Bytes: 1_024,
  maxPayloadJsonUtf8BytesPerEntity: 16_384,
  maxEvidenceJsonUtf8BytesPerEntity: 8_192,
  maxCheckpointCursorJsonUtf8Bytes: 16_384,
  maxLatestRunStatsJsonUtf8Bytes: 16_384,
  maxCurrentEntityReadUtf8Bytes: 16_777_216,
  maxNonEntityWorldStateReadUtf8Bytes: 1_048_576,
  json: Object.freeze({
    maxDepth: 64, maxVisitedNodes: 4_096, maxObjectKeys: 256, maxArrayLength: 2_048,
    maxKeyUtf8Bytes: 1_024, maxStringUtf8Bytes: 16_384,
  }),
});

test("bounded read session returns the exact complete admitted scope and matching non-entity material", () => {
  withDb((dbPath) => {
    seedScope(dbPath, { rows: [{ entityKey: "one", payloadJson: JSON.stringify({ name: "Žalias" }) }] });
    const store = openReadOnlyStore(dbPath);
    try {
      const session = store.createBoundedMorningReadSession({ plan: plan(1), limits: LIMITS });
      const rows = session.getCurrentEntities(identity({ entityType: "academic_course" }));
      assert.equal(rows.length, 1);
      assert.deepEqual(rows[0].payload, { name: "Žalias" });
      assert.equal(session.getProjectionScope(identity()).status, "verified");
      assert.deepEqual(session.getCheckpoint(identity()).cursor, { cursor: "ok" });
      assert.deepEqual(session.getLatestRunForScope(identity()).stats, { count: 1 });
    } finally { store.close(); }
  });
});

test("N+1 row preflight fails the whole scope and never returns an admitted prefix", () => {
  withDb((dbPath) => {
    seedScope(dbPath, { rows: [
      { entityKey: "one", payloadJson: "{}" }, { entityKey: "two", payloadJson: "{}" },
    ] });
    const store = openReadOnlyStore(dbPath);
    try {
      const error = capture(() => store.createBoundedMorningReadSession({ plan: plan(1), limits: LIMITS }));
      assert.ok(error instanceof BoundedReadSessionError);
      assert.equal(error.code, "bounded_read_row_limit_exceeded");
      assert.equal(error.details.limit, 1);
      assert.equal(error.details.observedLowerBound, 2);
    } finally { store.close(); }
  });
});

test("oversized payload is rejected during preflight before JSON parse", () => {
  withDb((dbPath) => {
    seedScope(dbPath, { rows: [{ entityKey: "one", payloadJson: JSON.stringify({ secret: "x".repeat(80) }) }] });
    const store = openReadOnlyStore(dbPath);
    try {
      const limits = { ...LIMITS, maxPayloadJsonUtf8BytesPerEntity: 16 };
      const error = capture(() => store.createBoundedMorningReadSession({ plan: plan(1), limits }));
      assert.equal(error.code, "bounded_read_payload_json_limit_exceeded");
      assert.equal(error.details.limit, 16);
      assert.equal(error.details.observedLowerBound, 17);
    } finally { store.close(); }
  });
});

test("malformed bounded JSON fails closed instead of materializing an empty value", () => {
  withDb((dbPath) => {
    seedScope(dbPath, { rows: [{ entityKey: "one", payloadJson: "{bad" }] });
    const store = openReadOnlyStore(dbPath);
    try {
      const error = capture(() => store.createBoundedMorningReadSession({ plan: plan(1), limits: LIMITS }));
      assert.equal(error.code, "bounded_read_json_invalid");
    } finally { store.close(); }
  });
});

function plan(maxRows) {
  const base = identity();
  return {
    currentEntities: [{ ...base, entityType: "academic_course", maxRows }],
    projections: [base], checkpoints: [base], latestRuns: [base],
  };
}
function identity(extra = {}) {
  return { sourceType: "vu_moodle", sourceAccount: "test-account", scope: "active_courses", ...extra };
}
function withDb(run) {
  const dir = mkdtempSync(path.join(tmpdir(), "jarvis-morning-materialization-"));
  const dbPath = path.join(dir, "world-state.sqlite");
  try { createSchema(dbPath); run(dbPath); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
function createSchema(dbPath) {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      PRAGMA user_version = 3;
      CREATE TABLE automation_run (
        id TEXT, trigger_name TEXT, source_type TEXT, source_account TEXT, scope TEXT,
        operation_mode TEXT, status TEXT, started_at TEXT, finished_at TEXT, error_code TEXT, stats_json TEXT
      );
      CREATE TABLE observation_event (id INTEGER);
      CREATE TABLE source_checkpoint (
        source_type TEXT, source_account TEXT, scope TEXT, cursor_json TEXT, last_complete_run_id TEXT, updated_at TEXT
      );
      CREATE TABLE current_entity (
        source_type TEXT, source_account TEXT, scope TEXT, entity_type TEXT, entity_key TEXT, content_hash TEXT,
        payload_json TEXT, evidence_json TEXT, first_observed_at TEXT, last_verified_at TEXT, last_event_id INTEGER,
        last_run_id TEXT, verification_status TEXT
      );
      CREATE TABLE projection_scope (
        source_type TEXT, source_account TEXT, scope TEXT, status TEXT, last_complete_run_id TEXT, updated_at TEXT
      );
      CREATE TABLE scope_commit (id INTEGER);
      CREATE TABLE ingestion_lock (lock_key TEXT);
    `);
  } finally { db.close(); }
}
function seedScope(dbPath, { rows }) {
  const db = new DatabaseSync(dbPath);
  try {
    db.prepare(`INSERT INTO projection_scope VALUES (?, ?, ?, ?, ?, ?)`).run(
      "vu_moodle", "test-account", "active_courses", "verified", "run-1", "2026-09-09T00:00:00.000Z",
    );
    db.prepare(`INSERT INTO source_checkpoint VALUES (?, ?, ?, ?, ?, ?)`).run(
      "vu_moodle", "test-account", "active_courses", JSON.stringify({ cursor: "ok" }), "run-1", "2026-09-09T00:00:00.000Z",
    );
    db.prepare(`INSERT INTO automation_run VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
      "run-1", "test", "vu_moodle", "test-account", "active_courses", "read_only", "verified",
      "2026-09-09T00:00:00.000Z", "2026-09-09T00:00:01.000Z", null, JSON.stringify({ count: 1 }),
    );
    const insert = db.prepare(`INSERT INTO current_entity VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const [index, row] of rows.entries()) {
      insert.run(
        "vu_moodle", "test-account", "active_courses", "academic_course", row.entityKey,
        `hash-${index}`, row.payloadJson, "{}", "2026-09-09T00:00:00.000Z", "2026-09-09T00:00:00.000Z",
        index + 1, "run-1", "verified",
      );
    }
  } finally { db.close(); }
}
function capture(fn) {
  try { fn(); assert.fail("expected bounded read failure"); }
  catch (error) { if (error?.code === "ERR_ASSERTION") throw error; return error; }
}
