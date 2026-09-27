import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { verifyReplay } from "../src/replay.js";
import { openStore } from "../src/store.js";
import {
  readGmailSourceIdentityRegistry,
  validateGmailSourceIdentityRegistry,
} from "../src/academic/gmail-source-identity-registry.js";
import {
  writeGmailSourceIdentityRegistrySnapshot,
} from "../src/academic/gmail-source-identity-registry-writer.js";

const INSTANCE_ID = "local";
const NOW = 1_800_000_000;
const CANARIES = Object.freeze([
  "RAW_SUBJECT_CANARY",
  "ACCESS_TOKEN_CANARY",
  "REFRESH_TOKEN_CANARY",
  "CLIENT_SECRET_CANARY",
  "HMAC_KEY_CANARY",
]);

test("empty registry commits first verified replayable registry snapshot", async (t) => {
  await withDb(t, async (dbPath) => {
    const expected = registry([
      ...activeSource(logical(1), source(1), 1),
    ]);
    const result = await writeGmailSourceIdentityRegistrySnapshot({
      dbPath,
      instanceId: INSTANCE_ID,
      nextRegistry: expected,
      createId: () => "registry-run-1",
      now: () => new Date("2026-09-27T09:00:00.000Z"),
    });

    assert.equal(result.status, "verified_registry_commit");
    assert.equal(result.runId, "registry-run-1");
    assert.equal(result.entityCount, 2);
    assert.equal(result.replayMatched, true);
    assert.equal(result.directSqlAuthorityMutation, false);
    assert.equal(result.networkUsed, false);
    assert.equal(result.providerCalled, false);
    assert.equal(verifyReplay(dbPath).matched, true);

    const store = openStore(dbPath);
    try {
      assert.deepEqual(
        readGmailSourceIdentityRegistry({ store, instanceId: INSTANCE_ID }).entities,
        expected.entities,
      );
    } finally {
      store.close();
    }
  });
});

test("existing verified registry accepts next complete snapshot", async (t) => {
  await withDb(t, async (dbPath) => {
    const first = registry(activeSource(logical(1), source(1), 1));
    await writeSnapshot(dbPath, first, "registry-run-1");

    const second = registry([
      ...activeSource(logical(1), source(1), 1),
      ...activeSource(logical(2), source(2), 2),
    ]);
    const result = await writeSnapshot(dbPath, second, "registry-run-2");
    assert.equal(result.entityCount, 4);
    assert.equal(verifyReplay(dbPath).matched, true);

    const store = openStore(dbPath);
    try {
      const current = readGmailSourceIdentityRegistry({ store, instanceId: INSTANCE_ID });
      assert.deepEqual(current.entities, second.entities);
    } finally {
      store.close();
    }
  });
});

test("complete-scope writer removes entities absent from supplied validated snapshot", async (t) => {
  await withDb(t, async (dbPath) => {
    const twoSources = registry([
      ...activeSource(logical(1), source(1), 1),
      ...activeSource(logical(2), source(2), 2),
    ]);
    await writeSnapshot(dbPath, twoSources, "registry-run-1");

    const oneSource = registry(activeSource(logical(1), source(1), 1));
    await writeSnapshot(dbPath, oneSource, "registry-run-2");

    const store = openStore(dbPath);
    try {
      const current = readGmailSourceIdentityRegistry({ store, instanceId: INSTANCE_ID });
      assert.deepEqual(current.entities, oneSource.entities);
      assert.equal(current.logicalSources.length, 1);
    } finally {
      store.close();
    }

    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const removed = Number(db.prepare(`
        SELECT COUNT(*) AS count
        FROM observation_event
        WHERE source_type = 'jarvis_control'
          AND source_account = ?
          AND scope = 'gmail_source_identity_registry'
          AND operation = 'removed'
      `).get(INSTANCE_ID).count);
      assert.ok(removed >= 2);
    } finally {
      db.close();
    }
    assert.equal(verifyReplay(dbPath).matched, true);
  });
});

test("invalid registry input is rejected before any writer run is created", async (t) => {
  await withDb(t, async (dbPath) => {
    const invalid = [{
      entityType: "gmail_logical_source_binding",
      entityKey: "gsrc.invalid",
      payload: {},
    }];
    await assert.rejects(
      () => writeGmailSourceIdentityRegistrySnapshot({
        dbPath,
        instanceId: INSTANCE_ID,
        nextRegistry: invalid,
      }),
      { code: "gmail_enrollment_registry_invalid" },
    );

    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      assert.equal(Number(db.prepare("SELECT COUNT(*) AS count FROM automation_run").get().count), 0);
    } finally {
      db.close();
    }
  });
});

test("stale existing registry authority blocks writer before new commit", async (t) => {
  await withDb(t, async (dbPath) => {
    const first = registry(activeSource(logical(1), source(1), 1));
    await writeSnapshot(dbPath, first, "registry-run-1");

    const db = new DatabaseSync(dbPath);
    try {
      db.prepare(`
        UPDATE projection_scope
        SET status = 'stale'
        WHERE source_type = 'jarvis_control'
          AND source_account = ?
          AND scope = 'gmail_source_identity_registry'
      `).run(INSTANCE_ID);
    } finally {
      db.close();
    }

    const beforeRuns = countRuns(dbPath);
    await assert.rejects(
      () => writeSnapshot(dbPath, first, "registry-run-2"),
      { code: "gmail_enrollment_registry_not_verified" },
    );
    assert.equal(countRuns(dbPath), beforeRuns);
  });
});

test("writer output remains replay matched after repeated verified commits", async (t) => {
  await withDb(t, async (dbPath) => {
    await writeSnapshot(
      dbPath,
      registry(activeSource(logical(1), source(1), 1)),
      "registry-run-1",
    );
    await writeSnapshot(
      dbPath,
      registry([
        ...activeSource(logical(1), source(1), 1),
        retirement(source(9), logical(1)),
      ]),
      "registry-run-2",
    );
    const replay = verifyReplay(dbPath);
    assert.equal(replay.matched, true);
  });
});

test("registry writer journal and result contain no raw provider or credential privacy canaries", async (t) => {
  await withDb(t, async (dbPath) => {
    const result = await writeSnapshot(
      dbPath,
      registry(activeSource(logical(1), source(1), 1)),
      "registry-run-privacy",
    );
    assertCanariesAbsent(JSON.stringify(result));

    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const durable = JSON.stringify({
        events: db.prepare(`
          SELECT payload_json, evidence_json
          FROM observation_event
          WHERE source_type = 'jarvis_control'
            AND source_account = ?
            AND scope = 'gmail_source_identity_registry'
        `).all(INSTANCE_ID),
        checkpoint: db.prepare(`
          SELECT cursor_json
          FROM source_checkpoint
          WHERE source_type = 'jarvis_control'
            AND source_account = ?
            AND scope = 'gmail_source_identity_registry'
        `).get(INSTANCE_ID),
      });
      assertCanariesAbsent(durable);
    } finally {
      db.close();
    }
  });
});

function registry(rows) {
  return validateGmailSourceIdentityRegistry(rows);
}

function activeSource(logicalSourceId, sourceAccount, index) {
  return [
    {
      entityType: "gmail_logical_source_binding",
      entityKey: logicalSourceId,
      payload: {
        version: "gmail-logical-source-binding-v1",
        logicalSourceId,
        state: "active",
        activeBindingRevision: 1,
        activeSourceAccount: sourceAccount,
        createdAtUnix: NOW + index,
        updatedAtUnix: NOW + index,
      },
    },
    {
      entityType: "gmail_credential_generation",
      entityKey: `${logicalSourceId}:1`,
      payload: {
        version: "gmail-credential-generation-v1",
        logicalSourceId,
        bindingRevision: 1,
        sourceAccount,
        state: "active",
        providerAnchor: anchor(sourceAccount, index, NOW + index),
        activatedAtUnix: NOW + index,
        supersededAtUnix: null,
      },
    },
  ];
}

function retirement(sourceAccount, successor) {
  return {
    entityType: "gmail_legacy_source_retirement",
    entityKey: sourceAccount,
    payload: {
      version: "gmail-legacy-source-retirement-v1",
      sourceAccount,
      retiredAtUnix: NOW + 20,
      reasonCode: "operator_retired_source",
      configurationSuccessorLogicalSourceId: successor,
      mailboxContinuityProven: false,
      lineageClaimAllowed: false,
    },
  };
}

function anchor(sourceAccount, index, activatedAtUnix) {
  return {
    version: "gmail-provider-identity-anchor-v1",
    proofMethodVersion: "google-oauth2-tokeninfo-post-bearer-v1",
    subjectDigest: `hmac-sha256:${hex(index, 64)}`,
    anchorKeyId: `gmail-anchor-key.${hex(index, 16)}`,
    sourceAccount,
    clientBindingId: `sha256:${hex(10_000 + index, 64)}`,
    scopeSetId: "gmail-readonly-v1",
    verifiedAtUnix: activatedAtUnix,
    validUntilUnix: activatedAtUnix + 3_600,
    attestationRef: `sha256:${hex(20_000 + index, 64)}`,
  };
}

function logical(index) {
  return `gsrc.${hex(index, 32)}`;
}

function source(index) {
  return `gmail.${hex(index, 24)}`;
}

function hex(index, width) {
  return Number(index).toString(16).padStart(width, "0").slice(-width);
}

async function writeSnapshot(dbPath, nextRegistry, runId) {
  return writeGmailSourceIdentityRegistrySnapshot({
    dbPath,
    instanceId: INSTANCE_ID,
    nextRegistry,
    createId: () => runId,
    now: () => new Date("2026-09-27T09:00:00.000Z"),
  });
}

function countRuns(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return Number(db.prepare("SELECT COUNT(*) AS count FROM automation_run").get().count);
  } finally {
    db.close();
  }
}

async function withDb(t, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-registry-writer-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dbPath = path.join(dir, "world.sqlite");
  const store = openStore(dbPath);
  store.close();
  await fn(dbPath);
}

function assertCanariesAbsent(text) {
  for (const canary of CANARIES) {
    assert.equal(String(text).includes(canary), false, `privacy canary leaked: ${canary}`);
  }
}
