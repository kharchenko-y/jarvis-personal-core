import assert from "node:assert/strict";
import fs from "node:fs";
import { readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { createGmailReadonlyReceiptsAdapter } from "../src/adapters/gmail-readonly-receipts.js";
import {
  buildGmailNewSourceEnrollmentCandidate,
  prepareGmailNewSourceEnrollmentCandidateBase,
} from "../src/academic/gmail-new-source-enrollment-candidate.js";
import { runGmailReadonlyStagedLive } from "../src/academic/gmail-readonly-staged-live.js";
import {
  inspectGmailEnrollmentNewSourceFootprint,
  inspectGmailEnrollmentSequenceGapState,
} from "../src/academic/gmail-new-source-enrollment-digest.js";
import {
  readGmailSourceIdentityRegistry,
} from "../src/academic/gmail-source-identity-registry.js";
import {
  writeGmailSourceIdentityRegistrySnapshot,
} from "../src/academic/gmail-source-identity-registry-writer.js";
import { runIngestion } from "../src/ingest.js";
import { openStore } from "../src/store.js";

const gmailFixture = JSON.parse(
  await readFile(new URL("./fixtures/gmail-readonly-hostile.json", import.meta.url), "utf8"),
);

const INSTANCE_ID = "local";
const LOGICAL = "gsrc.11111111111111111111111111111111";
const NEW = "gmail.111111111111111111111111";
const LEGACY = "gmail.222222222222222222222222";
const OTHER_GMAIL = "gmail.333333333333333333333333";
const ACTIVATED = 1_800_000_100;
const logger = Object.freeze({ info() {}, warn() {}, error() {}, debug() {} });
const PRIVACY_CANARIES = Object.freeze([
  "RAW_SUBJECT_CANARY",
  "EMAIL_CANARY",
  "ACCESS_TOKEN_CANARY",
  "REFRESH_TOKEN_CANARY",
  "CLIENT_SECRET_CANARY",
  "CLIENT_ID_CANARY",
  "HMAC_KEY_CANARY",
]);

test("valid independent new-source enrollment candidate is accepted", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const result = await build(ctx);
    assert.equal(result.status, "verified_enrollment_candidate");
    assert.equal(result.bindingRevision, 1);
    assert.equal(result.newSourceAccount, NEW);
    assert.equal(result.legacySourceAccount, LEGACY);
    assert.equal(result.gmailVerifierStatus, "verified_promotable");
    assert.equal(result.checkpointPresent, true);
    assert.equal(result.checkpointValid, true);
    assert.equal(result.queryContractBound, true);
    assert.equal(result.bootstrapProvenancePresent, true);
    assert.equal(result.projectionStatus, "verified");
    assert.equal(result.projectionValid, true);
    assert.equal(result.replayEligible, true);
    assert.equal(result.verificationLineageValid, true);
    assert.equal(result.mailboxContinuityClaimed, false);
    assert.equal(result.providerStateInherited, false);
    assert.equal(result.historicalCoverageRestored, false);
    assert.equal(result.absenceClaimAllowed, false);
    assert.equal(result.teamsAbsenceClaimAllowed, false);
    assert.equal(result.gmailWriteAuthorized, false);
    assert.equal(result.externalWriteAuthorized, false);
    assert.equal(result.productionWorldStateWriteAuthorized, false);
    assert.equal(result.stagePromotionAuthorized, false);
  });
});

test("production base observation_event sequence gap blocks preparation", async (t) => {
  const dir = createDir(t, "jarvis-enrollment-base-observation-sequence-");
  const sourcePath = path.join(dir, "source.sqlite");
  const stagePath = path.join(dir, "stage.sqlite");
  initialize(sourcePath);
  await seedGenericScope(sourcePath, {
    sourceType: "vu_moodle",
    sourceAccount: "emokymai.vu.lt",
    scope: "active_courses",
    entityType: "academic_course",
    entityKey: "course",
  });
  mutate(sourcePath, (db) => {
    db.prepare("UPDATE sqlite_sequence SET seq = seq + 1 WHERE name = 'observation_event'").run();
  });

  await assert.rejects(
    () => prepareGmailNewSourceEnrollmentCandidateBase({
      sourcePath,
      stagePath,
      instanceId: INSTANCE_ID,
      newSourceAccount: NEW,
      nowUnix: ACTIVATED - 60,
    }),
    { code: "gmail_enrollment_sequence_state_changed" },
  );
  assert.equal(fs.existsSync(stagePath), false);
});

test("production base scope_commit sequence gap blocks preparation", async (t) => {
  const dir = createDir(t, "jarvis-enrollment-base-commit-sequence-");
  const sourcePath = path.join(dir, "source.sqlite");
  const stagePath = path.join(dir, "stage.sqlite");
  initialize(sourcePath);
  await seedGenericScope(sourcePath, {
    sourceType: "vu_moodle",
    sourceAccount: "emokymai.vu.lt",
    scope: "active_courses",
    entityType: "academic_course",
    entityKey: "course",
  });
  mutate(sourcePath, (db) => {
    db.prepare("UPDATE sqlite_sequence SET seq = seq + 1 WHERE name = 'scope_commit'").run();
  });

  await assert.rejects(
    () => prepareGmailNewSourceEnrollmentCandidateBase({
      sourcePath,
      stagePath,
      instanceId: INSTANCE_ID,
      newSourceAccount: NEW,
      nowUnix: ACTIVATED - 60,
    }),
    { code: "gmail_enrollment_sequence_state_changed" },
  );
  assert.equal(fs.existsSync(stagePath), false);
});

test("canonical production base records exact zero sequence gaps", async (t) => {
  await withPreparedBase(t, {}, async (ctx) => {
    assert.deepEqual(ctx.preparation.sourceSequenceGaps, {
      observationEvent: 0,
      scopeCommit: 0,
    });
    const sourceState = inspectGmailEnrollmentSequenceGapState(ctx.sourcePath);
    assert.equal(sourceState.observationEvent.gap, 0);
    assert.equal(sourceState.scopeCommit.gap, 0);
  });
});

test("new source begins with zero durable state before staged acquisition", async (t) => {
  await withPreparedBase(t, {}, async (ctx) => {
    assert.equal(ctx.preparation.newSourceFresh, true);
    assert.equal(ctx.preparation.preAcquisitionDurableRows, 0);
    const db = new DatabaseSync(ctx.stagePath, { readOnly: true });
    try {
      for (const table of [
        "automation_run",
        "observation_event",
        "source_checkpoint",
        "current_entity",
        "projection_scope",
        "scope_commit",
      ]) {
        const count = Number(db.prepare(
          `SELECT COUNT(*) AS count FROM ${table} WHERE source_type = 'gmail' AND source_account = ?`
        ).get(NEW).count);
        assert.equal(count, 0, `unexpected pre-acquisition state in ${table}`);
      }
    } finally {
      db.close();
    }
  });
});

test("preexisting new-source checkpoint blocks fresh enrollment preparation", async (t) => {
  const dir = createDir(t, "jarvis-enrollment-preexisting-checkpoint-");
  const sourcePath = path.join(dir, "source.sqlite");
  const stagePath = path.join(dir, "stage.sqlite");
  initialize(sourcePath);
  await seedGenericScope(sourcePath, {
    sourceType: "gmail",
    sourceAccount: NEW,
    scope: "academic_mail_receipts",
    entityType: "synthetic",
    entityKey: "already-there",
  });
  await assert.rejects(
    () => prepareGmailNewSourceEnrollmentCandidateBase({
      sourcePath,
      stagePath,
      instanceId: INSTANCE_ID,
      newSourceAccount: NEW,
      nowUnix: ACTIVATED,
    }),
    { code: "gmail_enrollment_new_source_not_fresh" },
  );
});

test("preexisting new-source audit run alone blocks fresh enrollment preparation", async (t) => {
  const dir = createDir(t, "jarvis-enrollment-preexisting-run-");
  const sourcePath = path.join(dir, "source.sqlite");
  const stagePath = path.join(dir, "stage.sqlite");
  initialize(sourcePath);

  const store = openStore(sourcePath);
  try {
    store.startRun({
      id: "preexisting-new-source-run",
      triggerName: "synthetic",
      sourceType: "gmail",
      sourceAccount: NEW,
      scope: "academic_mail_receipts",
      operationMode: "read_only",
      startedAt: "2026-09-27T09:00:00.000Z",
    });
    store.finishRun({
      id: "preexisting-new-source-run",
      status: "failed",
      finishedAt: "2026-09-27T09:00:01.000Z",
      errorCode: "synthetic",
    });
  } finally {
    store.close();
  }

  await assert.rejects(
    () => prepareGmailNewSourceEnrollmentCandidateBase({
      sourcePath,
      stagePath,
      instanceId: INSTANCE_ID,
      newSourceAccount: NEW,
      nowUnix: ACTIVATED,
    }),
    { code: "gmail_enrollment_new_source_not_fresh" },
  );
});

test("stale new Gmail projection is rejected as not promotable", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE projection_scope SET status = 'stale'
        WHERE source_type = 'gmail' AND source_account = ? AND scope = 'academic_mail_receipts'
      `).run(NEW);
    });
    await assert.rejects(() => build(ctx), { code: "gmail_enrollment_gmail_not_promotable" });
  });
});

test("missing bootstrap provenance is rejected as not promotable", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(
        "UPDATE replay_control SET suppress_scope_commit = 1 WHERE id = 1",
      ).run();

      try {
        const row = db.prepare(`
          SELECT cursor_json FROM source_checkpoint
          WHERE source_type = 'gmail' AND source_account = ? AND scope = 'academic_mail_receipts'
        `).get(NEW);
        const cursor = JSON.parse(row.cursor_json);
        delete cursor.bootstrap_window_start_unix;
        delete cursor.bootstrap_window_end_unix;
        db.prepare(`
          UPDATE source_checkpoint SET cursor_json = ?
          WHERE source_type = 'gmail' AND source_account = ? AND scope = 'academic_mail_receipts'
        `).run(JSON.stringify(cursor), NEW);
      } finally {
        db.prepare(
          "UPDATE replay_control SET suppress_scope_commit = 0 WHERE id = 1",
        ).run();
      }
    });
    await assert.rejects(() => build(ctx), { code: "gmail_enrollment_gmail_not_promotable" });
  });
});

test("new-source audit-only run in another scope is rejected independently", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        INSERT INTO automation_run
          (id, trigger_name, source_type, source_account, scope, operation_mode,
           status, started_at, finished_at, error_code, stats_json)
        VALUES (?, 'synthetic', 'gmail', ?, 'unexpected_scope', 'read_only',
                'failed', ?, ?, 'synthetic_failure', '{}')
      `).run(
        "unexpected-new-source-run",
        NEW,
        "2026-09-27T09:10:00.000Z",
        "2026-09-27T09:10:01.000Z",
      );
    });
    await assert.rejects(
      () => build(ctx),
      { code: "gmail_enrollment_new_source_state_unexpected" },
    );
  });
});

test("new-source checkpoint in another scope is rejected independently", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      const runId = latestNewGmailRunId(db);
      db.prepare("UPDATE replay_control SET suppress_scope_commit = 1 WHERE id = 1").run();
      try {
        db.prepare(`
          INSERT INTO source_checkpoint
            (source_type, source_account, scope, cursor_json, last_complete_run_id, updated_at)
          VALUES ('gmail', ?, 'unexpected_scope', '{}', ?, ?)
        `).run(NEW, runId, "2026-09-27T09:11:00.000Z");
      } finally {
        db.prepare("UPDATE replay_control SET suppress_scope_commit = 0 WHERE id = 1").run();
      }
    });
    await assert.rejects(
      () => build(ctx),
      { code: "gmail_enrollment_new_source_state_unexpected" },
    );
  });
});

test("new-source projection in another scope is rejected independently", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      const runId = latestNewGmailRunId(db);
      db.prepare(`
        INSERT INTO projection_scope
          (source_type, source_account, scope, status, last_complete_run_id, updated_at)
        VALUES ('gmail', ?, 'unexpected_scope', 'verified', ?, ?)
      `).run(NEW, runId, "2026-09-27T09:12:00.000Z");
    });
    await assert.rejects(
      () => build(ctx),
      { code: "gmail_enrollment_new_source_state_unexpected" },
    );
  });
});

test("new-source scope_commit in another scope is rejected independently", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      const runId = latestNewGmailRunId(db);
      db.prepare(`
        INSERT INTO scope_commit
          (source_type, source_account, scope, run_id, committed_at, cursor_json,
           max_event_id, entity_count, commit_kind)
        VALUES ('gmail', ?, 'unexpected_scope', ?, ?, '{}', 0, 0, 'complete_scope')
      `).run(NEW, runId, "2026-09-27T09:13:00.000Z");
    });
    await assert.rejects(
      () => build(ctx),
      { code: "gmail_enrollment_new_source_state_unexpected" },
    );
  });
});

test("unexpected new-source observation_event entity type is rejected", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE observation_event
        SET entity_type = 'unexpected_gmail_entity'
        WHERE id = (
          SELECT id FROM observation_event
          WHERE source_type = 'gmail' AND source_account = ?
          ORDER BY id DESC LIMIT 1
        )
      `).run(NEW);
    });
    await assert.rejects(
      () => build(ctx),
      { code: "gmail_enrollment_new_source_state_unexpected" },
    );
  });
});

test("unexpected new-source current_entity type is rejected", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE current_entity
        SET entity_type = 'unexpected_gmail_entity'
        WHERE source_type = 'gmail' AND source_account = ?
      `).run(NEW);
    });
    await assert.rejects(
      () => build(ctx),
      { code: "gmail_enrollment_new_source_state_unexpected" },
    );
  });
});

test("unexpected new-source scope_commit_member type is rejected", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE scope_commit_member
        SET entity_type = 'unexpected_gmail_entity'
        WHERE commit_id = (
          SELECT id FROM scope_commit
          WHERE source_type = 'gmail' AND source_account = ? AND scope = 'academic_mail_receipts'
          ORDER BY id DESC LIMIT 1
        )
      `).run(NEW);
    });
    await assert.rejects(
      () => build(ctx),
      { code: "gmail_enrollment_new_source_state_unexpected" },
    );
  });
});

test("canonical academic_mail_receipts footprint remains admitted", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const footprint = inspectGmailEnrollmentNewSourceFootprint(ctx.stagePath, {
      sourceAccount: NEW,
    });
    assert.equal(footprint.valid, true);
    assert.equal(footprint.requiredScope, "academic_mail_receipts");
    assert.deepEqual(footprint.allowedEntityTypes, [
      "gmail_delivery_receipt",
      "gmail_acquisition_health",
    ]);
    assert.equal((await build(ctx)).status, "verified_enrollment_candidate");
  });
});

test("staged evidence requires explicit queryContractRebootstrapApplied=false", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const missing = { ...ctx.gmailStageEvidence };
    delete missing.queryContractRebootstrapApplied;
    await assert.rejects(
      () => build({ ...ctx, gmailStageEvidence: missing }),
      { code: "gmail_enrollment_gmail_not_promotable" },
    );
    await assert.rejects(
      () => build({
        ...ctx,
        gmailStageEvidence: {
          ...ctx.gmailStageEvidence,
          queryContractRebootstrapApplied: true,
        },
      }),
      { code: "gmail_enrollment_gmail_not_promotable" },
    );
  });
});

test("staged evidence with explicit queryContractRebootstrapApplied=false is admitted", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    assert.equal(ctx.gmailStageEvidence.queryContractRebootstrapApplied, false);
    assert.equal((await build(ctx)).status, "verified_enrollment_candidate");
  });
});

test("staged evidence requires nonGmailStateUnchanged=true", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    for (const mode of ["missing", "false"]) {
      const evidence = { ...ctx.gmailStageEvidence };
      if (mode === "missing") delete evidence.nonGmailStateUnchanged;
      else evidence.nonGmailStateUnchanged = false;
      await assert.rejects(
        () => build({ ...ctx, gmailStageEvidence: evidence }),
        { code: "gmail_enrollment_gmail_not_promotable" },
      );
    }
  });
});

test("staged evidence requires providerContentPersistedToStage=true", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    for (const mode of ["missing", "false"]) {
      const evidence = { ...ctx.gmailStageEvidence };
      if (mode === "missing") delete evidence.providerContentPersistedToStage;
      else evidence.providerContentPersistedToStage = false;
      await assert.rejects(
        () => build({ ...ctx, gmailStageEvidence: evidence }),
        { code: "gmail_enrollment_gmail_not_promotable" },
      );
    }
  });
});

test("staged evidence rejects providerContentPersistedToProduction=true", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    await assert.rejects(
      () => build({
        ...ctx,
        gmailStageEvidence: {
          ...ctx.gmailStageEvidence,
          providerContentPersistedToProduction: true,
        },
      }),
      { code: "gmail_enrollment_gmail_not_promotable" },
    );
  });
});

test("observation_event sqlite_sequence gap tampering rejects candidate", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare("UPDATE sqlite_sequence SET seq = seq + 1 WHERE name = 'observation_event'").run();
    });
    await assert.rejects(
      () => build(ctx),
      { code: "gmail_enrollment_sequence_state_changed" },
    );
  });
});

test("scope_commit sqlite_sequence gap tampering rejects candidate", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare("UPDATE sqlite_sequence SET seq = seq + 1 WHERE name = 'scope_commit'").run();
    });
    await assert.rejects(
      () => build(ctx),
      { code: "gmail_enrollment_sequence_state_changed" },
    );
  });
});

test("normal Gmail acquisition and registry commit finish with exact zero sequence gaps", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    assert.deepEqual(ctx.preparation.sourceSequenceGaps, {
      observationEvent: 0,
      scopeCommit: 0,
    });
    const result = await build(ctx);
    assert.equal(result.status, "verified_enrollment_candidate");
    const finalState = inspectGmailEnrollmentSequenceGapState(ctx.stagePath);
    assert.equal(finalState.observationEvent.gap, 0);
    assert.equal(finalState.scopeCommit.gap, 0);
  });
});

test("supplied staged evidence with wrong sourceAccount is rejected", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const gmailStageEvidence = { ...ctx.gmailStageEvidence, sourceAccount: OTHER_GMAIL };
    await assert.rejects(
      () => build({ ...ctx, gmailStageEvidence }),
      { code: "gmail_enrollment_gmail_not_promotable" },
    );
  });
});

test("provider anchor for another physical source is rejected", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    await assert.rejects(
      () => build({
        ...ctx,
        providerAnchor: { ...ctx.providerAnchor, sourceAccount: OTHER_GMAIL },
      }),
      { code: "gmail_enrollment_anchor_not_valid_for_activation" },
    );
  });
});

test("activation outside provider-anchor window fails closed", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    await assert.rejects(
      () => build({
        ...ctx,
        activatedAtUnix: ctx.providerAnchor.validUntilUnix + 1,
      }),
      { code: "gmail_enrollment_anchor_not_valid_for_activation" },
    );
  });
});

test("new logical source is revision 1 and legacy retirement remains separate from lineage", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const result = await build(ctx);
    assert.equal(result.bindingRevision, 1);

    const store = openStore(ctx.stagePath);
    try {
      const registry = readGmailSourceIdentityRegistry({ store, instanceId: INSTANCE_ID });
      const generation = registry.credentialGenerations.find((item) => item.logicalSourceId === LOGICAL);
      assert.equal(generation.bindingRevision, 1);
      assert.equal(generation.sourceAccount, NEW);
      assert.equal(
        registry.credentialGenerations.some((item) => item.sourceAccount === LEGACY),
        false,
      );
      const retirement = registry.legacyRetirements.find((item) => item.sourceAccount === LEGACY);
      assert.equal(retirement.configurationSuccessorLogicalSourceId, LOGICAL);
      assert.equal(retirement.mailboxContinuityProven, false);
      assert.equal(retirement.lineageClaimAllowed, false);
    } finally {
      store.close();
    }
  });
});

test("legacy Gmail durable rows remain unchanged in a valid candidate", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const before = legacySnapshot(ctx.sourcePath);
    await build(ctx);
    const after = legacySnapshot(ctx.stagePath);
    assert.deepEqual(after, before);
  });
});

test("legacy current-state mutation is rejected with legacy-state failure", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE current_entity SET payload_json = ?
        WHERE source_type = 'gmail' AND source_account = ?
      `).run('{"legacy":"mutated"}', LEGACY);
    });
    await assert.rejects(() => build(ctx), { code: "gmail_enrollment_legacy_state_changed" });
  });
});

test("legacy audit-only mutation is rejected with legacy-state failure", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE automation_run SET stats_json = ?
        WHERE source_type = 'gmail' AND source_account = ?
      `).run('{"audit":"mutated"}', LEGACY);
    });
    await assert.rejects(() => build(ctx), { code: "gmail_enrollment_legacy_state_changed" });
  });
});

test("unrelated Gmail mutation is rejected by unaffected-state proof", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE current_entity SET payload_json = ?
        WHERE source_type = 'gmail' AND source_account = ?
      `).run('{"other":"mutated"}', OTHER_GMAIL);
    });
    await assert.rejects(() => build(ctx), { code: "gmail_enrollment_unaffected_state_changed" });
  });
});

test("unrelated non-Gmail mutation is rejected by unaffected-state proof", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE current_entity SET payload_json = ?
        WHERE source_type = 'vu_moodle'
      `).run('{"moodle":"mutated"}');
    });
    await assert.rejects(() => build(ctx), { code: "gmail_enrollment_unaffected_state_changed" });
  });
});

test("jarvis_control mutation outside exact registry scope is rejected", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    mutate(ctx.stagePath, (db) => {
      db.prepare(`
        UPDATE current_entity SET payload_json = ?
        WHERE source_type = 'jarvis_control' AND source_account = ? AND scope = 'other_control'
      `).run('{"control":"mutated"}', INSTANCE_ID);
    });
    await assert.rejects(() => build(ctx), { code: "gmail_enrollment_unaffected_state_changed" });
  });
});

test("exact registry scope delta is admitted while every other state remains bound", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const result = await build(ctx);
    assert.equal(result.status, "verified_enrollment_candidate");
    assert.equal(result.sourceUnaffectedDigest, result.candidateUnaffectedDigest);
  });
});

test("legacy receipts and checkpoint are never copied into the fresh new source", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const beforeNew = countNewProviderState(ctx.stagePath);
    assert.equal(beforeNew.receipts, 0);
    assert.equal(beforeNew.checkpoint, 1);

    const db = new DatabaseSync(ctx.stagePath, { readOnly: true });
    try {
      const legacyReceipts = Number(db.prepare(`
        SELECT COUNT(*) AS count FROM current_entity
        WHERE source_type = 'gmail' AND source_account = ? AND entity_type = 'gmail_delivery_receipt'
      `).get(LEGACY).count);
      const newReceipts = Number(db.prepare(`
        SELECT COUNT(*) AS count FROM current_entity
        WHERE source_type = 'gmail' AND source_account = ? AND entity_type = 'gmail_delivery_receipt'
      `).get(NEW).count);
      assert.ok(legacyReceipts >= 1);
      assert.equal(newReceipts, 0);

      const oldCheckpoint = db.prepare(`
        SELECT cursor_json, last_complete_run_id FROM source_checkpoint
        WHERE source_type = 'gmail' AND source_account = ? AND scope = 'academic_mail_receipts'
      `).get(LEGACY);
      const newCheckpoint = db.prepare(`
        SELECT cursor_json, last_complete_run_id FROM source_checkpoint
        WHERE source_type = 'gmail' AND source_account = ? AND scope = 'academic_mail_receipts'
      `).get(NEW);
      assert.notEqual(newCheckpoint.last_complete_run_id, oldCheckpoint.last_complete_run_id);
      assert.notEqual(newCheckpoint.cursor_json, oldCheckpoint.cursor_json);
    } finally {
      db.close();
    }

    const result = await build(ctx);
    assert.equal(result.providerStateInherited, false);
    assert.equal(result.historicalCoverageRestored, false);
  });
});

test("historical coverage and absence authority remain explicitly false", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const result = await build(ctx);
    assert.equal(result.mailboxContinuityClaimed, false);
    assert.equal(result.providerStateInherited, false);
    assert.equal(result.historicalCoverageRestored, false);
    assert.equal(result.absenceClaimAllowed, false);
    assert.equal(result.teamsAbsenceClaimAllowed, false);
  });
});

test("production source drift after staging rejects exact-base candidate", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    await seedGenericScope(ctx.sourcePath, {
      sourceType: "local_manual",
      sourceAccount: "operator",
      scope: "late_change",
      entityType: "manual_commitment",
      entityKey: "late",
    });
    await assert.rejects(() => build(ctx), { code: "gmail_enrollment_source_changed" });
  });
});

test("final replay mismatch in admitted registry region rejects candidate", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const corruptingWriter = async (args) => {
      const result = await writeGmailSourceIdentityRegistrySnapshot(args);
      mutate(args.dbPath, (db) => {
        db.prepare(`
          UPDATE scope_commit_member
          SET payload_json = ?
          WHERE commit_id = (
            SELECT id FROM scope_commit
            WHERE source_type = 'jarvis_control'
              AND source_account = ?
              AND scope = 'gmail_source_identity_registry'
            ORDER BY id DESC LIMIT 1
          )
        `).run('{"corrupt":true}', INSTANCE_ID);
      });
      return result;
    };
    await assert.rejects(
      () => build({ ...ctx, registryWriter: corruptingWriter }),
      { code: "gmail_enrollment_replay_mismatch" },
    );
  });
});

test("candidate result, manifest, and bounded errors contain no privacy canaries or raw paths", async (t) => {
  await withCandidateStage(t, {}, async (ctx) => {
    const result = await build(ctx);
    const manifestPath = `${ctx.stagePath}.gmail-new-source-enrollment-candidate.json`;
    const manifestText = fs.readFileSync(manifestPath, "utf8");
    const serialized = JSON.stringify(result);

    for (const text of [serialized, manifestText]) {
      for (const canary of PRIVACY_CANARIES) {
        assert.equal(text.includes(canary), false, `privacy canary leaked: ${canary}`);
      }
      assert.equal(text.includes(ctx.sourcePath), false);
      assert.equal(text.includes(ctx.stagePath), false);
    }

    const error = await captureAsync(() => build({
      ...ctx,
      candidateManifestPath: manifestPath,
    }));
    const bounded = `${error.name}:${error.code}:${error.message}`;
    for (const canary of PRIVACY_CANARIES) assert.equal(bounded.includes(canary), false);
    assert.equal(bounded.includes(ctx.sourcePath), false);
    assert.equal(bounded.includes(ctx.stagePath), false);
  });
});

async function withCandidateStage(t, options, fn) {
  await withPreparedBase(t, options, async (ctx) => {
    const gmailStageEvidence = await runGmailReadonlyStagedLive({
      stagePath: ctx.stagePath,
      manifestPath: ctx.stageManifestPath,
      sourceAccount: NEW,
      client: zeroClient(),
      logger,
      lookbackDays: 7,
    });
    await fn({
      ...ctx,
      gmailStageEvidence,
      providerAnchor: providerAnchor(NEW),
      activatedAtUnix: ACTIVATED,
    });
  });
}

async function withPreparedBase(t, options, fn) {
  const dir = createDir(t, "jarvis-enrollment-candidate-");
  const sourcePath = path.join(dir, "source.sqlite");
  const stagePath = path.join(dir, "stage.sqlite");
  const stageManifestPath = `${stagePath}.gmail-enrollment-stage.json`;
  initialize(sourcePath);

  if (options.legacy !== false) await seedLegacyGmail(sourcePath);
  await seedGenericScope(sourcePath, {
    sourceType: "gmail",
    sourceAccount: OTHER_GMAIL,
    scope: "other_scope",
    entityType: "other_gmail_fact",
    entityKey: "other",
  });
  await seedGenericScope(sourcePath, {
    sourceType: "vu_moodle",
    sourceAccount: "emokymai.vu.lt",
    scope: "active_courses",
    entityType: "academic_course",
    entityKey: "course",
  });
  await seedGenericScope(sourcePath, {
    sourceType: "jarvis_control",
    sourceAccount: INSTANCE_ID,
    scope: "other_control",
    entityType: "control_fact",
    entityKey: "control",
  });

  const preparation = await prepareGmailNewSourceEnrollmentCandidateBase({
    sourcePath,
    stagePath,
    stageManifestPath,
    instanceId: INSTANCE_ID,
    newSourceAccount: NEW,
    nowUnix: ACTIVATED - 60,
  });
  await fn({
    dir,
    sourcePath,
    stagePath,
    stageManifestPath,
    preparation,
    instanceId: INSTANCE_ID,
    logicalSourceId: LOGICAL,
    newSourceAccount: NEW,
    legacySourceAccount: options.legacy === false ? null : LEGACY,
  });
}

async function build(ctx) {
  return buildGmailNewSourceEnrollmentCandidate({
    sourcePath: ctx.sourcePath,
    stagePath: ctx.stagePath,
    preparation: ctx.preparation,
    gmailStageEvidence: ctx.gmailStageEvidence,
    instanceId: ctx.instanceId,
    logicalSourceId: ctx.logicalSourceId,
    newSourceAccount: ctx.newSourceAccount,
    legacySourceAccount: ctx.legacySourceAccount,
    providerAnchor: ctx.providerAnchor,
    activatedAtUnix: ctx.activatedAtUnix,
    createdAtUnix: ACTIVATED + 60,
    ...(ctx.registryWriter ? { registryWriter: ctx.registryWriter } : {}),
  });
}

async function seedLegacyGmail(dbPath) {
  const store = openStore(dbPath);
  try {
    const adapter = createGmailReadonlyReceiptsAdapter({
      client: {
        async listMessages() {
          return { messages: [{ id: gmailFixture.id, threadId: gmailFixture.threadId }] };
        },
        async getMessage() {
          return structuredClone(gmailFixture);
        },
      },
      account: LEGACY,
      store,
      now: () => 1_788_531_600_000,
      maxPagesPerFamily: 1,
    });
    await runIngestion({
      store,
      adapter,
      config: { operationMode: "read_only" },
      logger,
      scope: "academic_mail_receipts",
      now: () => new Date(1_788_531_600_000),
    });
  } finally {
    store.close();
  }
}

async function seedGenericScope(dbPath, {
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
              payload: { value: `${sourceType}:${scope}` },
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
    async listMessages() {
      return { messages: [] };
    },
    async getMessage() {
      throw new Error("zero-message fixture must not fetch messages");
    },
  };
}

function providerAnchor(sourceAccount) {
  return {
    version: "gmail-provider-identity-anchor-v1",
    proofMethodVersion: "google-oauth2-tokeninfo-post-bearer-v1",
    subjectDigest: `hmac-sha256:${"a".repeat(64)}`,
    anchorKeyId: `gmail-anchor-key.${"b".repeat(16)}`,
    sourceAccount,
    clientBindingId: `sha256:${"c".repeat(64)}`,
    scopeSetId: "gmail-readonly-v1",
    verifiedAtUnix: ACTIVATED - 30,
    validUntilUnix: ACTIVATED + 3_600,
    attestationRef: `sha256:${"d".repeat(64)}`,
  };
}

function latestNewGmailRunId(db) {
  const row = db.prepare(`
    SELECT id
    FROM automation_run
    WHERE source_type = 'gmail' AND source_account = ? AND scope = 'academic_mail_receipts'
    ORDER BY rowid DESC LIMIT 1
  `).get(NEW);
  assert.equal(typeof row?.id, "string");
  return row.id;
}

function countNewProviderState(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return {
      receipts: Number(db.prepare(`
        SELECT COUNT(*) AS count FROM current_entity
        WHERE source_type = 'gmail' AND source_account = ? AND entity_type = 'gmail_delivery_receipt'
      `).get(NEW).count),
      checkpoint: Number(db.prepare(`
        SELECT COUNT(*) AS count FROM source_checkpoint
        WHERE source_type = 'gmail' AND source_account = ? AND scope = 'academic_mail_receipts'
      `).get(NEW).count),
    };
  } finally {
    db.close();
  }
}

function legacySnapshot(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return {
      runs: db.prepare(`
        SELECT id, trigger_name, source_type, source_account, scope, operation_mode, status,
               started_at, finished_at, error_code, stats_json
        FROM automation_run WHERE source_type = 'gmail' AND source_account = ? ORDER BY rowid
      `).all(LEGACY),
      events: db.prepare(`
        SELECT id, event_fingerprint, run_id, source_type, source_account, scope, entity_type,
               entity_key, observed_at, content_hash, payload_json, evidence_json, schema_version, operation
        FROM observation_event WHERE source_type = 'gmail' AND source_account = ? ORDER BY id
      `).all(LEGACY),
      checkpoints: db.prepare(`
        SELECT source_type, source_account, scope, cursor_json, last_complete_run_id, updated_at
        FROM source_checkpoint WHERE source_type = 'gmail' AND source_account = ?
        ORDER BY scope
      `).all(LEGACY),
      current: db.prepare(`
        SELECT source_type, source_account, scope, entity_type, entity_key, content_hash, payload_json,
               evidence_json, first_observed_at, last_verified_at, last_event_id, last_run_id, verification_status
        FROM current_entity WHERE source_type = 'gmail' AND source_account = ?
        ORDER BY scope, entity_type, entity_key
      `).all(LEGACY),
      projections: db.prepare(`
        SELECT source_type, source_account, scope, status, last_complete_run_id, updated_at
        FROM projection_scope WHERE source_type = 'gmail' AND source_account = ?
        ORDER BY scope
      `).all(LEGACY),
      commits: db.prepare(`
        SELECT id, source_type, source_account, scope, run_id, committed_at, cursor_json,
               max_event_id, entity_count, commit_kind
        FROM scope_commit WHERE source_type = 'gmail' AND source_account = ? ORDER BY id
      `).all(LEGACY),
      commitMembers: db.prepare(`
        SELECT m.commit_id, m.entity_type, m.entity_key, m.content_hash, m.payload_json,
               m.evidence_json, m.first_observed_at, m.last_event_id
        FROM scope_commit_member m
        JOIN scope_commit c ON c.id = m.commit_id
        WHERE c.source_type = 'gmail' AND c.source_account = ?
        ORDER BY m.commit_id, m.entity_type, m.entity_key
      `).all(LEGACY),
    };
  } finally {
    db.close();
  }
}

function initialize(dbPath) {
  const store = openStore(dbPath);
  store.close();
}

function createDir(t, prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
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

async function captureAsync(fn) {
  try {
    await fn();
    assert.fail("expected Gmail enrollment candidate failure");
  } catch (error) {
    if (error?.code === "ERR_ASSERTION") throw error;
    return error;
  }
}
