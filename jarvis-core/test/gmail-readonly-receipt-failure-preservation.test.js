import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createGmailReadonlyReceiptsAdapter } from "../src/adapters/gmail-readonly-receipts.js";
import { runIngestion } from "../src/ingest.js";
import { verifyReplay } from "../src/replay.js";
import { openStore } from "../src/store.js";

const fixture = JSON.parse(await readFile(new URL("./fixtures/gmail-readonly-hostile.json", import.meta.url), "utf8"));
const ACCOUNT = "default";
const SCOPE = "academic_mail_receipts";
const BASE_MS = 1_788_531_600_000;
const logger = Object.freeze({ info() {}, warn() {}, error() {} });
const config = Object.freeze({ operationMode: "read_only" });

async function withBaseline(fn) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "jarvis-gmail-failure-preservation-"));
  const dbPath = path.join(directory, "world.sqlite");
  const store = openStore(dbPath);
  const state = { mode: "healthy" };
  let nowMs = BASE_MS;
  const client = {
    async listMessages() {
      return { messages: [{ id: fixture.id, threadId: fixture.threadId }] };
    },
    async getMessage() {
      if (state.mode === "malformed") {
        const malformed = structuredClone(fixture);
        malformed.payload.parts = "not-an-array";
        return malformed;
      }
      if (state.mode === "externalized") {
        const externalized = structuredClone(fixture);
        externalized.payload = {
          mimeType: "text/plain",
          filename: "",
          headers: [
            { name: "Subject", value: "External body" },
            { name: "From", value: "sender@vu.lt" },
            { name: "Message-ID", value: "<external@example.com>" },
          ],
          body: { attachmentId: "body-never-fetched", size: 50_000 },
        };
        return externalized;
      }
      return structuredClone(fixture);
    },
  };
  const adapter = createGmailReadonlyReceiptsAdapter({
    client,
    account: ACCOUNT,
    store,
    queryFamilies: [{ id: "vu_academic", query: "from:vu.lt" }],
    maxPagesPerFamily: 1,
    now: () => nowMs,
  });

  try {
    await runIngestion({ store, adapter, config, logger, scope: SCOPE, now: () => new Date(nowMs) });
    const baseline = {
      checkpoint: store.getCheckpoint({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE }),
      receipt: store.getCurrentEntities({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE })
        .find((item) => item.entityType === "gmail_delivery_receipt"),
      events: store.countEvents(),
    };
    await fn({
      store,
      dbPath,
      baseline,
      setMode(mode) { state.mode = mode; },
      advance(minutes = 10) { nowMs += minutes * 60_000; },
      now: () => new Date(nowMs),
      adapter,
    });
  } finally {
    store.close();
    await rm(directory, { recursive: true, force: true });
  }
}

async function assertFailedRefreshPreservesVerifiedState({ store, dbPath, baseline, adapter, now, expectedCodes }) {
  await assert.rejects(
    runIngestion({ store, adapter, config, logger, scope: SCOPE, now }),
    (error) => expectedCodes.includes(error?.code),
  );

  const checkpoint = store.getCheckpoint({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE });
  assert.deepEqual(checkpoint.cursor, baseline.checkpoint.cursor);
  assert.equal(checkpoint.lastCompleteRunId, baseline.checkpoint.lastCompleteRunId);

  const projection = store.getProjectionScope({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE });
  assert.equal(projection.status, "stale");
  assert.equal(projection.lastCompleteRunId, baseline.checkpoint.lastCompleteRunId);

  const receipt = store.getCurrentEntities({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE })
    .find((item) => item.entityType === "gmail_delivery_receipt");
  assert.deepEqual(receipt.payload, baseline.receipt.payload);
  assert.deepEqual(receipt.evidence, baseline.receipt.evidence);
  assert.equal(receipt.lastEventId, baseline.receipt.lastEventId);
  assert.equal(store.getStatus().activeLocks, 0);
  assert.equal(store.countEvents(), baseline.events);

  const replay = verifyReplay(dbPath);
  assert.equal(replay.matched, true);
});

test("malformed MIME cannot advance Gmail receipt checkpoint or corrupt last-known World State", async () => {
  await withBaseline(async (context) => {
    context.setMode("malformed");
    context.advance();
    await assertFailedRefreshPreservesVerifiedState({
      ...context,
      expectedCodes: ["malformed_provider_response"],
    });
  });
});

test("externalized text body cannot make Gmail receipt health promotable or advance checkpoint", async () => {
  await withBaseline(async (context) => {
    context.setMode("externalized");
    context.advance();
    await assertFailedRefreshPreservesVerifiedState({
      ...context,
      expectedCodes: ["external_body_part_unavailable", "incomplete_scope"],
    });
  });
});
