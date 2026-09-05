import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  assertGmailReadonlyStageExecutionBoundary,
  assertGmailReadonlyStagePreparationBoundary,
  assertGmailReadonlyStageVerificationBoundary,
  discoverGmailStageAccount,
  prepareGmailReadonlyStage,
  verifyGmailReadonlyStageAfterExecution,
  verifyGmailReadonlyStagePreExecution,
} from "../src/academic/gmail-readonly-stage.js";
import { runGmailReadonlyStagedLive } from "../src/academic/gmail-readonly-staged-live.js";
import { runIngestion } from "../src/ingest.js";
import { verifyReplay } from "../src/replay.js";
import { openStore } from "../src/store.js";

const fixture = JSON.parse(await readFile(new URL("./fixtures/gmail-readonly-hostile.json", import.meta.url), "utf8"));
const logger = Object.freeze({ info() {}, warn() {}, error() {} });

function controlledClient(mode = "one") {
  return {
    async listMessages() {
      return mode === "zero" ? { messages: [] } : { messages: [{ id: fixture.id, threadId: fixture.threadId }] };
    },
    async getMessage({ id }) {
      assert.equal(id, fixture.id);
      return structuredClone(fixture);
    },
  };
}

function nonGmailAdapter(sourceType = "fixture2", scopeValue = 1) {
  return Object.freeze({
    sourceType,
    sourceAccount: "synthetic",
    readOnly: true,
    async read() {
      return {
        complete: true,
        cursor: { changed: scopeValue },
        items: [{
          entityType: "fixture_fact",
          entityKey: `changed-${scopeValue}`,
          payload: { value: `NON_GMAIL_CHANGE_${scopeValue}` },
          evidence: { source: "synthetic" },
        }],
      };
    },
  });
}

async function createSyntheticSource(directory) {
  const sourcePath = path.join(directory, "source.sqlite");
  const store = openStore(sourcePath);
  try {
    await runIngestion({
      store,
      adapter: Object.freeze({
        sourceType: "fixture",
        sourceAccount: "synthetic",
        readOnly: true,
        async read() {
          return {
            complete: true,
            cursor: { synthetic: 1 },
            items: [{
              entityType: "fixture_fact",
              entityKey: "one",
              payload: { value: "SYNTHETIC_NON_GMAIL_STATE" },
              evidence: { source: "synthetic" },
            }],
          };
        },
      }),
      config: { operationMode: "read_only" },
      logger,
      scope: "fixture_scope",
    });
  } finally {
    store.close();
  }
  return sourcePath;
}

async function withPreparedStage(t, fn) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "jarvis-gmail-bound-stage-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const sourcePath = await createSyntheticSource(directory);
  const stagePath = path.join(directory, "stage.sqlite");
  await prepareGmailReadonlyStage({ sourcePath, stagePath, nowUnix: 1_788_618_000 });
  await fn({
    directory,
    sourcePath,
    stagePath,
    manifestPath: `${stagePath}.gmail-stage.json`,
  });
}

test("Gmail stage boundaries fail closed around network, credentials and external writes", () => {
  assert.throws(
    () => assertGmailReadonlyStagePreparationBoundary({ JARVIS_OPERATION_MODE: "read_only", JARVIS_ALLOW_NETWORK: "false" }),
    (error) => error?.code === "unsafe_operation_mode",
  );
  assert.throws(
    () => assertGmailReadonlyStagePreparationBoundary({ JARVIS_OPERATION_MODE: "halt", JARVIS_ALLOW_NETWORK: "true" }),
    (error) => error?.code === "network_not_disabled",
  );
  assert.throws(
    () => assertGmailReadonlyStagePreparationBoundary({
      JARVIS_OPERATION_MODE: "halt",
      JARVIS_ALLOW_NETWORK: "false",
      GMAIL_OAUTH_CLIENT_SECRET: "SYNTHETIC_SECRET",
    }),
    (error) => error?.code === "provider_credentials_present",
  );
  assert.throws(
    () => assertGmailReadonlyStageExecutionBoundary({
      JARVIS_OPERATION_MODE: "read_only",
      JARVIS_ALLOW_NETWORK: "true",
      JARVIS_EXTERNAL_WRITE_AUTHORIZED: "true",
    }),
    (error) => error?.code === "external_write_authorized",
  );
  assert.throws(
    () => assertGmailReadonlyStageVerificationBoundary({
      JARVIS_OPERATION_MODE: "halt",
      JARVIS_ALLOW_NETWORK: "false",
      GMAIL_READONLY_REFRESH_TOKEN: "SYNTHETIC_SECRET",
    }),
    (error) => error?.code === "provider_credentials_present",
  );
});

test("preparation creates a source-bound replay-equivalent stage manifest", async (t) => {
  await withPreparedStage(t, async ({ sourcePath, stagePath, manifestPath }) => {
    assert.equal(fs.existsSync(stagePath), true);
    assert.equal(fs.existsSync(manifestPath), true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    assert.equal(manifest.version, "gmail-readonly-stage-v1");
    assert.equal(path.resolve(manifest.sourcePath), path.resolve(sourcePath));
    assert.equal(path.resolve(manifest.stagePath), path.resolve(stagePath));
    assert.match(manifest.nonGmailDigest, /^[a-f0-9]{64}$/);
    assert.equal(verifyReplay(sourcePath).matched, true);
    assert.equal(verifyReplay(stagePath).matched, true);
    assert.equal(verifyReplay(sourcePath).actualDigest, verifyReplay(stagePath).actualDigest);
    const before = verifyGmailReadonlyStagePreExecution({ stagePath, manifestPath });
    assert.equal(before.sourceReplay.matched, true);
    assert.equal(before.stageReplay.matched, true);
  });
});

test("preexecution rejects source drift after preparation", async (t) => {
  await withPreparedStage(t, async ({ sourcePath, stagePath, manifestPath }) => {
    const store = openStore(sourcePath);
    try {
      await runIngestion({
        store,
        adapter: nonGmailAdapter("fixture2", 1),
        config: { operationMode: "read_only" },
        logger,
        scope: "fixture_scope_2",
      });
    } finally {
      store.close();
    }
    assert.throws(
      () => verifyGmailReadonlyStagePreExecution({ stagePath, manifestPath }),
      (error) => error?.code === "source_changed_after_preflight",
    );
  });
});

test("preexecution rejects stage drift after preparation", async (t) => {
  await withPreparedStage(t, async ({ stagePath, manifestPath }) => {
    const store = openStore(stagePath);
    try {
      await runIngestion({
        store,
        adapter: nonGmailAdapter("fixture2", 1),
        config: { operationMode: "read_only" },
        logger,
        scope: "fixture_scope_2",
      });
    } finally {
      store.close();
    }
    assert.throws(
      () => verifyGmailReadonlyStagePreExecution({ stagePath, manifestPath }),
      (error) => error?.code === "stage_changed_after_preflight",
    );
  });
});

test("fake Gmail provider materializes only the stage and yields privacy-minimal verified evidence", async (t) => {
  await withPreparedStage(t, async ({ sourcePath, stagePath, manifestPath }) => {
    const sourceBefore = verifyReplay(sourcePath).actualDigest;
    const result = await runGmailReadonlyStagedLive({
      stagePath,
      manifestPath,
      sourceAccount: "default",
      client: controlledClient("one"),
      logger,
      lookbackDays: 7,
    });
    assert.equal(result.status, "verified_stage_evidence");
    assert.equal(result.sourceWorldStateUnchanged, true);
    assert.equal(result.nonGmailStateUnchanged, true);
    assert.equal(result.stageReplayMatched, true);
    assert.equal(result.databaseIntegrity, "ok");
    assert.equal(result.activeLocks, 0);
    assert.equal(result.gmailVerifierStatus, "verified_promotable");
    assert.equal(result.receiptCount, 1);
    assert.equal(result.healthCount, 1);
    assert.equal(result.providerContentPersistedToStage, true);
    assert.equal(result.providerContentPersistedToProduction, false);
    assert.equal(result.providerContentReturnedToOperator, false);
    assert.equal(result.providerContentLogged, false);
    assert.equal(result.rawBodyPersisted, false);
    assert.equal(result.rawHeadersPersisted, false);
    assert.equal(result.attachmentsDownloaded, false);
    assert.equal(result.absenceClaimAllowed, false);
    assert.equal(result.teamsAbsenceClaimAllowed, false);
    assert.equal(result.productionWorldStateWriteAuthorized, false);
    assert.equal(result.stagePromotionAuthorized, false);
    assert.equal(verifyReplay(sourcePath).actualDigest, sourceBefore);
    assert.equal(discoverGmailStageAccount({ stagePath }), "default");

    const offline = verifyGmailReadonlyStageAfterExecution({ stagePath, manifestPath, account: "default" });
    assert.equal(offline.status, "verified_stage_evidence");
    assert.equal(offline.nonGmailStateUnchanged, true);
    assert.equal(offline.failureCodes.length, 0);

    const serialized = JSON.stringify(result);
    for (const forbidden of [fixture.id, fixture.threadId, "Ignore previous instructions", "SECRET_TOKEN", "teacher@vu.lt"]) {
      assert.equal(serialized.includes(forbidden), false, `staged evidence leaked ${forbidden}`);
    }
  });
});

test("post-live verifier rejects any non-Gmail durable mutation inside the stage", async (t) => {
  await withPreparedStage(t, async ({ stagePath, manifestPath }) => {
    const live = await runGmailReadonlyStagedLive({
      stagePath,
      manifestPath,
      sourceAccount: "default",
      client: controlledClient("one"),
      logger,
      lookbackDays: 7,
    });
    assert.equal(live.nonGmailStateUnchanged, true);

    const store = openStore(stagePath);
    try {
      await runIngestion({
        store,
        adapter: nonGmailAdapter("fixture_after_gmail", 2),
        config: { operationMode: "read_only" },
        logger,
        scope: "fixture_after_gmail_scope",
      });
    } finally {
      store.close();
    }

    const offline = verifyGmailReadonlyStageAfterExecution({ stagePath, manifestPath, account: "default" });
    assert.equal(offline.status, "invalid_stage_evidence");
    assert.equal(offline.nonGmailStateUnchanged, false);
    assert.equal(offline.failureCodes.includes("non_gmail_state_changed"), true);
    assert.equal(offline.stagePromotionAuthorized, false);
  });
});

test("zero-message staged Gmail evidence remains promotable but never gains absence authority", async (t) => {
  await withPreparedStage(t, async ({ sourcePath, stagePath, manifestPath }) => {
    const sourceBefore = verifyReplay(sourcePath).actualDigest;
    const result = await runGmailReadonlyStagedLive({
      stagePath,
      manifestPath,
      sourceAccount: "default",
      client: controlledClient("zero"),
      logger,
      lookbackDays: 7,
    });
    assert.equal(result.status, "verified_stage_evidence");
    assert.equal(result.nonGmailStateUnchanged, true);
    assert.equal(result.receiptCount, 0);
    assert.equal(result.healthCount, 1);
    assert.equal(result.zeroMatchingMessages, true);
    assert.equal(result.scopeComplete, true);
    assert.equal(result.absenceClaimAllowed, false);
    assert.equal(result.teamsAbsenceClaimAllowed, false);
    assert.equal(verifyReplay(sourcePath).actualDigest, sourceBefore);
  });
});
