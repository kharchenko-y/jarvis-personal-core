import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { runIngestion } from "../src/ingest.js";
import { openStore } from "../src/store.js";
import {
  computeGmailEnrollmentUnaffectedDigest,
  computeGmailSourceDurableDigest,
  inspectGmailSourceDurableState,
} from "../src/academic/gmail-new-source-enrollment-digest.js";

const INSTANCE_ID = "local";
const NEW = "gmail.111111111111111111111111";
const LEGACY = "gmail.222222222222222222222222";
const OTHER_GMAIL = "gmail.333333333333333333333333";
const logger = Object.freeze({ info() {}, warn() {}, error() {}, debug() {} });

test("legacy Gmail automation_run drift changes unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    await assertMutationChanges(dbPath, (db) => {
      db.prepare("UPDATE automation_run SET stats_json = ? WHERE source_type = 'gmail' AND source_account = ?")
        .run('{"drift":true}', LEGACY);
    });
  });
});

test("legacy Gmail observation_event drift changes unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    await assertMutationChanges(dbPath, (db) => {
      db.prepare("UPDATE observation_event SET evidence_json = ? WHERE source_type = 'gmail' AND source_account = ?")
        .run('{"drift":true}', LEGACY);
    });
  });
});

test("legacy Gmail checkpoint drift changes unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    await assertMutationChanges(dbPath, (db) => {
      db.prepare("UPDATE source_checkpoint SET cursor_json = ? WHERE source_type = 'gmail' AND source_account = ?")
        .run('{"drift":true}', LEGACY);
    });
  });
});

test("legacy Gmail current_entity drift changes unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    await assertMutationChanges(dbPath, (db) => {
      db.prepare("UPDATE current_entity SET payload_json = ? WHERE source_type = 'gmail' AND source_account = ?")
        .run('{"drift":true}', LEGACY);
    });
  });
});

test("legacy Gmail projection drift changes unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    await assertMutationChanges(dbPath, (db) => {
      db.prepare("UPDATE projection_scope SET updated_at = ? WHERE source_type = 'gmail' AND source_account = ?")
        .run("2099-01-01T00:00:00.000Z", LEGACY);
    });
  });
});

test("legacy Gmail scope_commit drift changes unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    await assertMutationChanges(dbPath, (db) => {
      db.prepare("UPDATE scope_commit SET committed_at = ? WHERE source_type = 'gmail' AND source_account = ?")
        .run("2099-01-01T00:00:00.000Z", LEGACY);
    });
  });
});

test("legacy Gmail scope_commit_member drift changes unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    await assertMutationChanges(dbPath, (db) => {
      db.prepare(`
        UPDATE scope_commit_member
        SET evidence_json = ?
        WHERE commit_id IN (
          SELECT id FROM scope_commit WHERE source_type = 'gmail' AND source_account = ?
        )
      `).run('{"drift":true}', LEGACY);
    });
  });
});

test("unrelated Gmail account drift participates in unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    await assertMutationChanges(dbPath, (db) => {
      db.prepare("UPDATE current_entity SET payload_json = ? WHERE source_type = 'gmail' AND source_account = ?")
        .run('{"drift":"other-gmail"}', OTHER_GMAIL);
    });
  });
});

test("unrelated jarvis_control scope drift participates in unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    await assertMutationChanges(dbPath, (db) => {
      db.prepare(`
        UPDATE current_entity SET payload_json = ?
        WHERE source_type = 'jarvis_control' AND source_account = ? AND scope = 'other_control'
      `).run('{"drift":"control"}', INSTANCE_ID);
    });
  });
});

test("Moodle and Calendar drift each participate in unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    const baseline = digest(dbPath);
    mutate(dbPath, (db) => {
      db.prepare("UPDATE current_entity SET payload_json = ? WHERE source_type = 'vu_moodle'")
        .run('{"drift":"moodle"}');
    });
    assert.notEqual(digest(dbPath), baseline);
  });
  await withSeededDb(t, async (dbPath) => {
    const baseline = digest(dbPath);
    mutate(dbPath, (db) => {
      db.prepare("UPDATE current_entity SET payload_json = ? WHERE source_type = 'google_calendar'")
        .run('{"drift":"calendar"}');
    });
    assert.notEqual(digest(dbPath), baseline);
  });
});

test("schema and replay-control drift each participate in unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    const baseline = digest(dbPath);
    mutate(dbPath, (db) => {
      db.exec("CREATE TABLE synthetic_schema_drift(id INTEGER PRIMARY KEY)");
    });
    assert.notEqual(digest(dbPath), baseline);
  });
  await withSeededDb(t, async (dbPath) => {
    const baseline = digest(dbPath);
    mutate(dbPath, (db) => {
      db.prepare("UPDATE replay_control SET suppress_scope_commit = 1 WHERE id = 1").run();
    });
    assert.notEqual(digest(dbPath), baseline);
  });
});

test("exact new Gmail source region may change without changing unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    const baseline = digest(dbPath);
    await seedScope(dbPath, {
      sourceType: "gmail",
      sourceAccount: NEW,
      scope: "academic_mail_receipts",
      entityType: "synthetic_new_source_fact",
      entityKey: "new",
    });
    assert.equal(digest(dbPath), baseline);
  });
});

test("exact Gmail source identity registry scope may change without changing unaffected digest", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    const baseline = digest(dbPath);
    await seedScope(dbPath, {
      sourceType: "jarvis_control",
      sourceAccount: INSTANCE_ID,
      scope: "gmail_source_identity_registry",
      entityType: "gmail_logical_source_binding",
      entityKey: "gsrc.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    });
    assert.equal(digest(dbPath), baseline);
  });
});

test("new-source freshness is zero before acquisition and fails after any durable source state appears", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-enrollment-fresh-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dbPath = path.join(dir, "world.sqlite");
  const store = openStore(dbPath);
  store.close();

  const before = inspectGmailSourceDurableState(dbPath, { sourceAccount: NEW });
  assert.equal(before.fresh, true);
  assert.equal(before.totalRows, 0);

  await seedScope(dbPath, {
    sourceType: "gmail",
    sourceAccount: NEW,
    scope: "academic_mail_receipts",
    entityType: "synthetic",
    entityKey: "one",
  });
  const after = inspectGmailSourceDurableState(dbPath, { sourceAccount: NEW });
  assert.equal(after.fresh, false);
  assert.ok(after.totalRows > 0);
  assert.ok(after.counts.automationRuns > 0);
  assert.ok(after.counts.checkpoints > 0);
});

test("exact-source durable digest changes on legacy audit-only drift", async (t) => {
  await withSeededDb(t, async (dbPath) => {
    const before = computeGmailSourceDurableDigest(dbPath, { sourceAccount: LEGACY });
    mutate(dbPath, (db) => {
      db.prepare("UPDATE automation_run SET stats_json = ? WHERE source_type = 'gmail' AND source_account = ?")
        .run('{"audit":"changed"}', LEGACY);
    });
    const after = computeGmailSourceDurableDigest(dbPath, { sourceAccount: LEGACY });
    assert.notEqual(after, before);
  });
});

async function withSeededDb(t, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-enrollment-digest-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dbPath = path.join(dir, "world.sqlite");
  const store = openStore(dbPath);
  store.close();

  await seedScope(dbPath, {
    sourceType: "gmail",
    sourceAccount: LEGACY,
    scope: "legacy_scope",
    entityType: "legacy_fact",
    entityKey: "legacy",
  });
  await seedScope(dbPath, {
    sourceType: "gmail",
    sourceAccount: OTHER_GMAIL,
    scope: "other_scope",
    entityType: "other_gmail_fact",
    entityKey: "other",
  });
  await seedScope(dbPath, {
    sourceType: "jarvis_control",
    sourceAccount: INSTANCE_ID,
    scope: "other_control",
    entityType: "control_fact",
    entityKey: "control",
  });
  await seedScope(dbPath, {
    sourceType: "vu_moodle",
    sourceAccount: "emokymai.vu.lt",
    scope: "active_courses",
    entityType: "academic_course",
    entityKey: "course",
  });
  await seedScope(dbPath, {
    sourceType: "google_calendar",
    sourceAccount: "primary",
    scope: "calendar_registry",
    entityType: "calendar_source",
    entityKey: "calendar",
  });
  await fn(dbPath);
}

async function seedScope(dbPath, {
  sourceType,
  sourceAccount,
  scope,
  entityType,
  entityKey,
}) {
  const store = openStore(dbPath);
  try {
    const adapter = {
      sourceType,
      sourceAccount,
      readOnly: true,
      async read() {
        return {
          complete: true,
          cursor: { version: 1, scope },
          items: [{
            entityType,
            entityKey,
            payload: { value: `${sourceType}:${sourceAccount}:${scope}` },
            evidence: { fixture: "offline" },
          }],
        };
      },
    };
    await runIngestion({
      store,
      adapter,
      config: { operationMode: "read_only" },
      logger,
      scope,
    });
  } finally {
    store.close();
  }
}

async function assertMutationChanges(dbPath, mutateFn) {
  const before = digest(dbPath);
  mutate(dbPath, mutateFn);
  const after = digest(dbPath);
  assert.notEqual(after, before);
}

function digest(dbPath) {
  return computeGmailEnrollmentUnaffectedDigest(dbPath, {
    newSourceAccount: NEW,
    instanceId: INSTANCE_ID,
  });
}

function mutate(dbPath, fn) {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("PRAGMA foreign_keys = ON");
    fn(db);
  } finally {
    db.close();
  }
}
