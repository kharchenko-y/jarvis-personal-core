import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import {
  buildGmailNewSourceEnrollmentCandidate,
  prepareGmailNewSourceEnrollmentCandidateBase,
} from "../src/academic/gmail-new-source-enrollment-candidate.js";
import {
  prepareGmailNewSourceEnrollmentPublication,
  executeGmailNewSourceEnrollmentPublication,
  verifyGmailNewSourceEnrollmentPublication,
} from "../src/academic/gmail-new-source-enrollment-publication.js";
import { runGmailReadonlyStagedLive } from "../src/academic/gmail-readonly-staged-live.js";
import { runIngestion } from "../src/ingest.js";
import { openStore } from "../src/store.js";
import { verifyReplay } from "../src/replay.js";
import { computeWorldStateDurableFingerprint } from "../src/world-state-durable-fingerprint.js";
import {
  acquireWorldStateOwnership,
  acquireWorldStateReadLease,
  establishWorldStatePublicationBarrier,
} from "../src/world-state-access-ownership.js";

const INSTANCE_ID = "local";
const LOGICAL = "gsrc.11111111111111111111111111111111";
const NEW = "gmail.111111111111111111111111";
const LEGACY = "gmail.222222222222222222222222";
const OTHER = "gmail.333333333333333333333333";
const ACTIVATED = 1_800_000_100;
const logger = Object.freeze({ info() {}, warn() {}, error() {}, debug() {} });

test("valid enrollment candidate prepares exact publication artifacts", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    const result = await preparePublication(ctx);
    assert.equal(result.status, "publication_candidate_verified");
    assert.equal(result.logicalSourceId, LOGICAL);
    assert.equal(result.bindingRevision, 1);
    assert.equal(result.newSourceAccount, NEW);
    assert.equal(result.productionBackupCreated, true);
    assert.equal(result.installCandidateCreated, true);
    assert.equal(result.sourceBaseReverified, true);
    assert.equal(result.candidateReverified, true);
    assert.equal(fs.existsSync(ctx.backupPath), true);
    assert.equal(fs.existsSync(ctx.installCandidatePath), true);
    assert.equal(fs.existsSync(ctx.publicationManifestPath), true);

    const sourceReplay = verifyReplay(ctx.sourcePath);
    const backupReplay = verifyReplay(ctx.backupPath);
    const candidateReplay = verifyReplay(ctx.stagePath);
    const installReplay = verifyReplay(ctx.installCandidatePath);
    assert.equal(backupReplay.actualDigest, sourceReplay.actualDigest);
    assert.equal(installReplay.actualDigest, candidateReplay.actualDigest);
    assert.equal(
      computeWorldStateDurableFingerprint(ctx.backupPath),
      computeWorldStateDurableFingerprint(ctx.sourcePath),
    );
    assert.equal(
      computeWorldStateDurableFingerprint(ctx.installCandidatePath),
      computeWorldStateDurableFingerprint(ctx.stagePath),
    );
  });
});

test("production source drift after enrollment candidate blocks preparation", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    await seedScope(ctx.sourcePath, {
      sourceType: "local_manual",
      sourceAccount: "operator",
      scope: "late_change",
      entityType: "manual_commitment",
      entityKey: "late",
    });
    await assert.rejects(() => preparePublication(ctx));
  });
});

test("enrollment candidate drift blocks preparation", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE current_entity SET payload_json = ?
        WHERE source_type = 'gmail' AND source_account = ?
      `).run('{"candidate":"drift"}', NEW);
    });
    await assert.rejects(() => preparePublication(ctx));
  });
});

test("candidate manifest substitution or unknown field fails closed", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    const value = JSON.parse(fs.readFileSync(ctx.candidateManifestPath, "utf8"));
    value.unexpected = true;
    fs.writeFileSync(ctx.candidateManifestPath, JSON.stringify(value));
    await assert.rejects(
      () => preparePublication(ctx),
      { code: "candidate_manifest_invalid" },
    );
  });
});

test("wrong publication tuple is rejected", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    await assert.rejects(() => preparePublication({
      ...ctx,
      logicalSourceId: "gsrc.22222222222222222222222222222222",
    }));
    await assert.rejects(() => preparePublication({
      ...ctx,
      bindingRevision: 2,
    }), { code: "publication_tuple_invalid" });
  });
});

test("unverified registry or non-promotable Gmail candidate is rejected", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE projection_scope SET status = 'stale'
        WHERE source_type = 'jarvis_control'
          AND source_account = ?
          AND scope = 'gmail_source_identity_registry'
      `).run(INSTANCE_ID);
    });
    await assert.rejects(() => preparePublication(ctx));
  });

  await withEnrollmentCandidate(t, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE projection_scope SET status = 'stale'
        WHERE source_type = 'gmail'
          AND source_account = ?
          AND scope = 'academic_mail_receipts'
      `).run(NEW);
    });
    await assert.rejects(() => preparePublication(ctx));
  });
});

test("nonzero candidate sequence state and unexpected new-source footprint are rejected", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare("UPDATE sqlite_sequence SET seq = seq + 1 WHERE name = 'scope_commit'").run();
    });
    resealCandidateDurableFingerprint(ctx);
    await assert.rejects(() => preparePublication(ctx), { code: "sequence_state_changed" });
  });

  await withEnrollmentCandidate(t, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        INSERT INTO automation_run
          (id, trigger_name, source_type, source_account, scope, operation_mode,
           status, started_at, finished_at, error_code, stats_json)
        VALUES ('unexpected-publication-run', 'synthetic', 'gmail', ?, 'wrong_scope',
                'read_only', 'failed', ?, ?, 'synthetic', '{}')
      `).run(NEW, "2026-09-27T10:00:00.000Z", "2026-09-27T10:00:01.000Z");
    });
    resealCandidateDurableFingerprint(ctx);
    await assert.rejects(
      () => preparePublication(ctx),
      { code: "new_source_state_unexpected" },
    );
  });
});

test("legacy and unrelated durable drift block exact-base publication preparation", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE automation_run SET stats_json = ?
        WHERE source_type = 'gmail' AND source_account = ?
      `).run('{"legacy":"drift"}', LEGACY);
    });
    await assert.rejects(() => preparePublication(ctx));
  });

  await withEnrollmentCandidate(t, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE current_entity SET payload_json = ?
        WHERE source_type = 'gmail' AND source_account = ?
      `).run('{"other":"drift"}', OTHER);
    });
    await assert.rejects(() => preparePublication(ctx));
  });
});

test("publication preparation never overwrites existing artifacts", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    fs.writeFileSync(ctx.backupPath, "existing");
    await assert.rejects(
      () => preparePublication(ctx),
      { code: "publication_artifact_exists" },
    );
    assert.equal(fs.readFileSync(ctx.backupPath, "utf8"), "existing");
  });
});

test("apply requires exact owner proof and ready publication barrier", async (t) => {
  await withPreparedPublication(t, async (ctx) => {
    assert.throws(
      () => executeGmailNewSourceEnrollmentPublication({
        publicationManifestPath: ctx.publicationManifestPath,
      }),
      { code: "publication_owner_required" },
    );

    const ownership = await acquireOwnership(ctx.sourcePath);
    assert.throws(
      () => executeGmailNewSourceEnrollmentPublication({
        publicationManifestPath: ctx.publicationManifestPath,
        ownerProof: ownership.ownerProof,
      }),
      { code: "publication_barrier_required" },
    );
  });
});

test("active reader prevents publication barrier readiness through ownership contract", async (t) => {
  await withPreparedPublication(t, async (ctx) => {
    const ownership = await acquireOwnership(ctx.sourcePath);
    const lease = acquireWorldStateReadLease(ctx.sourcePath, {
      ownerProof: ownership.ownerProof,
      requireOwnerProofWhenOwned: true,
    });
    try {
      await assert.rejects(
        () => establishWorldStatePublicationBarrier({
          dbPath: ctx.sourcePath,
          ownerProof: ownership.ownerProof,
          maxWaitMs: 0,
        }),
      );
    } finally {
      lease.release();
    }
  });
});

test("pre-apply candidate manifest byte substitution blocks before rename", async (t) => {
  await withPreparedPublication(t, async (ctx) => {
    const ownership = await acquireOwnership(ctx.sourcePath);
    const barrier = await establishWorldStatePublicationBarrier({
      dbPath: ctx.sourcePath,
      ownerProof: ownership.ownerProof,
    });
    const raw = fs.readFileSync(ctx.candidateManifestPath, "utf8");
    fs.writeFileSync(ctx.candidateManifestPath, `${raw.trimEnd()} \n`);

    assert.throws(
      () => executeGmailNewSourceEnrollmentPublication({
        publicationManifestPath: ctx.publicationManifestPath,
        ownerProof: ownership.ownerProof,
        publicationBarrierId: barrier.barrierId,
      }),
      { code: "candidate_manifest_changed" },
    );
    assert.equal(fs.existsSync(ctx.sourcePath), true);
    assert.equal(fs.existsSync(ctx.installCandidatePath), true);
  });
});

test("pre-apply production source drift under ready barrier blocks before rename", async (t) => {
  await withPreparedPublication(t, async (ctx) => {
    const ownership = await acquireOwnership(ctx.sourcePath);
    const barrier = await establishWorldStatePublicationBarrier({
      dbPath: ctx.sourcePath,
      ownerProof: ownership.ownerProof,
    });
    mutate(ctx.sourcePath, (db) => {
      db.prepare(`
        UPDATE automation_run SET stats_json = ?
        WHERE rowid = (SELECT MIN(rowid) FROM automation_run)
      `).run('{"source":"drift-after-barrier"}');
    });

    assert.throws(() => executeGmailNewSourceEnrollmentPublication({
      publicationManifestPath: ctx.publicationManifestPath,
      ownerProof: ownership.ownerProof,
      publicationBarrierId: barrier.barrierId,
    }));
    assert.equal(fs.existsSync(ctx.sourcePath), true);
    assert.equal(fs.existsSync(ctx.installCandidatePath), true);
  });
});

test("pre-apply source or install candidate drift blocks before rename", async (t) => {
  await withPreparedPublication(t, async (ctx) => {
    const ownership = await acquireOwnership(ctx.sourcePath);
    const barrier = await establishWorldStatePublicationBarrier({
      dbPath: ctx.sourcePath,
      ownerProof: ownership.ownerProof,
    });
    mutate(ctx.installCandidatePath, (db) => {
      db.prepare(`
        UPDATE current_entity SET payload_json = ?
        WHERE source_type = 'gmail' AND source_account = ?
      `).run('{"install":"drift"}', NEW);
    });
    assert.throws(() => executeGmailNewSourceEnrollmentPublication({
      publicationManifestPath: ctx.publicationManifestPath,
      ownerProof: ownership.ownerProof,
      publicationBarrierId: barrier.barrierId,
    }));
    assert.equal(fs.existsSync(ctx.sourcePath), true);
    assert.equal(verifyReplay(ctx.sourcePath, {
      ownerProof: ownership.ownerProof,
      publicationBarrierId: barrier.barrierId,
    }).actualDigest, ctx.sourceReplayDigest);
  });
});

test("successful apply installs exact candidate with active tuple and preserved legacy history", async (t) => {
  await withPreparedPublication(t, async (ctx) => {
    const ownership = await acquireOwnership(ctx.sourcePath);
    const barrier = await establishWorldStatePublicationBarrier({
      dbPath: ctx.sourcePath,
      ownerProof: ownership.ownerProof,
    });
    const result = executeGmailNewSourceEnrollmentPublication({
      publicationManifestPath: ctx.publicationManifestPath,
      ownerProof: ownership.ownerProof,
      publicationBarrierId: barrier.barrierId,
    });

    assert.equal(result.status, "verified_production_enrollment_state");
    assert.equal(result.logicalSourceId, LOGICAL);
    assert.equal(result.bindingRevision, 1);
    assert.equal(result.newSourceAccount, NEW);
    assert.equal(result.registryActive, true);
    assert.equal(result.gmailPromotable, true);
    assert.equal(result.legacyPreserved, true);
    assert.equal(result.rollbackArchiveRetained, true);
    assert.equal(result.verifiedBackupRetained, true);
    assert.equal(result.callerMustCompletePublicationGeneration, true);
    assert.equal(result.providerStateInherited, false);
    assert.equal(result.mailboxContinuityClaimed, false);
    assert.equal(result.historicalCoverageRestored, false);
    assert.equal(result.absenceClaimAllowed, false);
    assert.equal(result.teamsAbsenceClaimAllowed, false);
    assert.equal(result.externalWriteAuthorized, false);
    assert.equal(result.gmailWriteAuthorized, false);

    const verified = verifyGmailNewSourceEnrollmentPublication({
      publicationManifestPath: ctx.publicationManifestPath,
      ownerProof: ownership.ownerProof,
      publicationBarrierId: barrier.barrierId,
    });
    assert.equal(verified.status, "verified_production_enrollment_state");
    assert.equal(verified.replayDigest, ctx.candidateReplayDigest);
    assert.equal(verifyReplay(ctx.sourcePath, {
      ownerProof: ownership.ownerProof,
      publicationBarrierId: barrier.barrierId,
    }).actualDigest, ctx.candidateReplayDigest);
  });
});

test("post-swap verification failure restores exact original production", async (t) => {
  await withPreparedPublication(t, async (ctx) => {
    const ownership = await acquireOwnership(ctx.sourcePath);
    const barrier = await establishWorldStatePublicationBarrier({
      dbPath: ctx.sourcePath,
      ownerProof: ownership.ownerProof,
    });
    const originalRename = fs.renameSync;
    let calls = 0;
    fs.renameSync = (from, to) => {
      originalRename(from, to);
      calls += 1;
      if (calls === 2) {
        mutate(to, (db) => {
          db.prepare(`
            UPDATE current_entity SET payload_json = ?
            WHERE source_type = 'gmail' AND source_account = ?
          `).run('{"post_swap":"corrupt"}', NEW);
        });
      }
    };
    try {
      assert.throws(() => executeGmailNewSourceEnrollmentPublication({
        publicationManifestPath: ctx.publicationManifestPath,
        ownerProof: ownership.ownerProof,
        publicationBarrierId: barrier.barrierId,
      }));
    } finally {
      fs.renameSync = originalRename;
    }
    assert.equal(fs.existsSync(ctx.sourcePath), true);
    assert.equal(verifyReplay(ctx.sourcePath, {
      ownerProof: ownership.ownerProof,
      publicationBarrierId: barrier.barrierId,
    }).actualDigest, ctx.sourceReplayDigest);
  });
});

test("rollback failure is terminal and fail closed", async (t) => {
  await withPreparedPublication(t, async (ctx) => {
    const ownership = await acquireOwnership(ctx.sourcePath);
    const barrier = await establishWorldStatePublicationBarrier({
      dbPath: ctx.sourcePath,
      ownerProof: ownership.ownerProof,
    });
    const originalRename = fs.renameSync;
    let calls = 0;
    fs.renameSync = (from, to) => {
      calls += 1;
      if (calls === 4) throw new Error("synthetic rollback failure");
      originalRename(from, to);
      if (calls === 2) {
        mutate(to, (db) => {
          db.prepare(`
            UPDATE current_entity SET payload_json = ?
            WHERE source_type = 'gmail' AND source_account = ?
          `).run('{"post_swap":"corrupt"}', NEW);
        });
      }
    };
    try {
      assert.throws(
        () => executeGmailNewSourceEnrollmentPublication({
          publicationManifestPath: ctx.publicationManifestPath,
          ownerProof: ownership.ownerProof,
          publicationBarrierId: barrier.barrierId,
        }),
        { code: "publication_rollback_failed" },
      );
    } finally {
      fs.renameSync = originalRename;
    }
  });
});

test("publication results and errors are privacy bounded and provider/network free", async (t) => {
  await withEnrollmentCandidate(t, async (ctx) => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = () => {
      throw new Error("NETWORK_SENTINEL");
    };
    try {
      const result = await preparePublication(ctx);
      const encoded = JSON.stringify(result);
      for (const sentinel of [
        ctx.sourcePath,
        ctx.stagePath,
        "RAW_SUBJECT_CANARY",
        "EMAIL_CANARY",
        "ACCESS_TOKEN_CANARY",
        "REFRESH_TOKEN_CANARY",
        "CLIENT_SECRET_CANARY",
        "HMAC_KEY_CANARY",
      ]) {
        assert.equal(encoded.includes(sentinel), false);
      }
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

async function withPreparedPublication(t, fn) {
  await withEnrollmentCandidate(t, async (ctx) => {
    const preparation = await preparePublication(ctx);
    const publicationManifest = JSON.parse(fs.readFileSync(ctx.publicationManifestPath, "utf8"));
    await fn({
      ...ctx,
      preparation,
      sourceReplayDigest: publicationManifest.sourceReplayDigest,
      candidateReplayDigest: publicationManifest.candidateReplayDigest,
    });
  });
}

async function withEnrollmentCandidate(t, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-enrollment-publication-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const sourcePath = path.join(dir, "source.sqlite");
  const stagePath = path.join(dir, "enrollment-candidate.sqlite");
  const stageManifestPath = `${stagePath}.gmail-enrollment-stage.json`;
  const candidateManifestPath = `${stagePath}.gmail-new-source-enrollment-candidate.json`;
  const backupPath = path.join(dir, "production.backup.sqlite");
  const installCandidatePath = path.join(dir, "install.sqlite");
  const publicationManifestPath = path.join(dir, "publication.json");

  const store = openStore(sourcePath);
  store.close();
  await seedScope(sourcePath, {
    sourceType: "gmail",
    sourceAccount: LEGACY,
    scope: "academic_mail_receipts",
    entityType: "legacy_fact",
    entityKey: "legacy",
  });
  await seedScope(sourcePath, {
    sourceType: "gmail",
    sourceAccount: OTHER,
    scope: "other_scope",
    entityType: "other_gmail_fact",
    entityKey: "other",
  });
  await seedScope(sourcePath, {
    sourceType: "vu_moodle",
    sourceAccount: "emokymai.vu.lt",
    scope: "active_courses",
    entityType: "academic_course",
    entityKey: "course",
  });
  await seedScope(sourcePath, {
    sourceType: "jarvis_control",
    sourceAccount: INSTANCE_ID,
    scope: "other_control",
    entityType: "control_fact",
    entityKey: "control",
  });

  const base = await prepareGmailNewSourceEnrollmentCandidateBase({
    sourcePath,
    stagePath,
    stageManifestPath,
    instanceId: INSTANCE_ID,
    newSourceAccount: NEW,
    nowUnix: ACTIVATED - 60,
  });
  const stagedEvidence = await runGmailReadonlyStagedLive({
    stagePath,
    manifestPath: stageManifestPath,
    sourceAccount: NEW,
    client: zeroClient(),
    logger,
    lookbackDays: 7,
  });
  await buildGmailNewSourceEnrollmentCandidate({
    sourcePath,
    stagePath,
    stageManifestPath,
    candidateManifestPath,
    preparation: base,
    gmailStageEvidence: stagedEvidence,
    instanceId: INSTANCE_ID,
    logicalSourceId: LOGICAL,
    newSourceAccount: NEW,
    legacySourceAccount: LEGACY,
    providerAnchor: providerAnchor(),
    activatedAtUnix: ACTIVATED,
    createdAtUnix: ACTIVATED + 60,
  });

  await fn({
    dir,
    sourcePath,
    stagePath,
    stageManifestPath,
    candidateManifestPath,
    backupPath,
    installCandidatePath,
    publicationManifestPath,
    instanceId: INSTANCE_ID,
    logicalSourceId: LOGICAL,
    bindingRevision: 1,
    newSourceAccount: NEW,
    legacySourceAccount: LEGACY,
  });
}

async function preparePublication(ctx) {
  return prepareGmailNewSourceEnrollmentPublication({
    sourcePath: ctx.sourcePath,
    enrollmentCandidatePath: ctx.stagePath,
    enrollmentCandidateManifestPath: ctx.candidateManifestPath,
    backupPath: ctx.backupPath,
    installCandidatePath: ctx.installCandidatePath,
    publicationManifestPath: ctx.publicationManifestPath,
    instanceId: ctx.instanceId,
    logicalSourceId: ctx.logicalSourceId,
    bindingRevision: ctx.bindingRevision,
    newSourceAccount: ctx.newSourceAccount,
    legacySourceAccount: ctx.legacySourceAccount,
    nowUnix: ACTIVATED + 120,
  });
}

async function acquireOwnership(sourcePath) {
  const replay = verifyReplay(sourcePath);
  return acquireWorldStateOwnership({
    dbPath: sourcePath,
    initialReplayDigest: replay.actualDigest,
    nowUnix: ACTIVATED + 180,
  });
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
    await runIngestion({
      store,
      adapter: {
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
      },
      config: { operationMode: "read_only" },
      logger,
      scope,
    });
  } finally {
    store.close();
  }
}

function zeroClient() {
  return {
    async listMessages() { return { messages: [] }; },
    async getMessage() { throw new Error("zero-message fixture must not fetch messages"); },
  };
}

function providerAnchor() {
  return {
    version: "gmail-provider-identity-anchor-v1",
    proofMethodVersion: "google-oauth2-tokeninfo-post-bearer-v1",
    subjectDigest: `hmac-sha256:${"a".repeat(64)}`,
    anchorKeyId: `gmail-anchor-key.${"b".repeat(16)}`,
    sourceAccount: NEW,
    clientBindingId: `sha256:${"c".repeat(64)}`,
    scopeSetId: "gmail-readonly-v1",
    verifiedAtUnix: ACTIVATED - 30,
    validUntilUnix: ACTIVATED + 3_600,
    attestationRef: `sha256:${"d".repeat(64)}`,
  };
}

function resealCandidateDurableFingerprint(ctx) {
  const manifest = JSON.parse(fs.readFileSync(ctx.candidateManifestPath, "utf8"));
  manifest.candidateDurableFingerprint = computeWorldStateDurableFingerprint(ctx.stagePath);
  fs.writeFileSync(
    ctx.candidateManifestPath,
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
}

function mutate(dbPath, fn) {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("PRAGMA foreign_keys = OFF");
    fn(db);
  } finally {
    db.close();
  }
}
