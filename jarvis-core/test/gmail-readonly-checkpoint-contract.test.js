import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createGmailReadonlyReceiptsAdapter } from "../src/adapters/gmail-readonly-receipts.js";
import { runIngestion } from "../src/ingest.js";
import { openStore } from "../src/store.js";

const BASE_UNIX = 1_788_531_600;
const ACCOUNT = "gmail.syntheticbinding000001";
const SCOPE = "academic_mail_receipts";
const logger = Object.freeze({ info() {}, warn() {}, error() {} });
const config = Object.freeze({ operationMode: "read_only" });

async function withStore(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "jarvis-gmail-checkpoint-contract-"));
  const dbPath = path.join(dir, "world.sqlite");
  const store = openStore(dbPath);
  try { await fn({ store, dbPath }); }
  finally {
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
}

function zeroClient(counter = { lists: 0, gets: 0 }) {
  return {
    async listMessages() {
      counter.lists += 1;
      return { messages: [] };
    },
    async getMessage() {
      counter.gets += 1;
      throw new Error("zero client must never fetch a message");
    },
  };
}

test("first healthy zero stores stable query-contract and bootstrap-window provenance", async () => {
  await withStore(async ({ store }) => {
    const adapter = createGmailReadonlyReceiptsAdapter({
      client: zeroClient(),
      account: ACCOUNT,
      store,
      now: () => BASE_UNIX * 1000,
      maxPagesPerFamily: 1,
    });
    const result = await runIngestion({ store, adapter, config, logger, scope: SCOPE });
    assert.equal(result.status, "verified");
    const checkpoint = store.getCheckpoint({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE });
    assert.equal(checkpoint.cursor.version, "gmail-readonly-receipts-cursor-v2");
    assert.match(checkpoint.cursor.query_contract_fingerprint, /^[a-f0-9]{64}$/);
    assert.equal(checkpoint.cursor.gmail_checkpoint_unix, BASE_UNIX);
    assert.equal(checkpoint.cursor.bootstrap_window_start_unix, BASE_UNIX - (7 * 86_400));
    assert.equal(checkpoint.cursor.bootstrap_window_end_unix, BASE_UNIX);
    assert.equal(checkpoint.cursor.absence_claim_allowed, false);
    assert.equal(checkpoint.cursor.teams_absence_claim_allowed, false);
  });
});

test("incremental polls preserve the original bootstrap provenance", async () => {
  await withStore(async ({ store }) => {
    let nowMs = BASE_UNIX * 1000;
    const adapter = createGmailReadonlyReceiptsAdapter({
      client: zeroClient(),
      account: ACCOUNT,
      store,
      now: () => nowMs,
      maxPagesPerFamily: 1,
    });
    await runIngestion({ store, adapter, config, logger, scope: SCOPE });
    const first = store.getCheckpoint({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE }).cursor;
    nowMs += 600_000;
    await runIngestion({ store, adapter, config, logger, scope: SCOPE });
    const second = store.getCheckpoint({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE }).cursor;
    assert.equal(second.gmail_checkpoint_unix, BASE_UNIX + 600);
    assert.equal(second.query_contract_fingerprint, first.query_contract_fingerprint);
    assert.equal(second.bootstrap_window_start_unix, first.bootstrap_window_start_unix);
    assert.equal(second.bootstrap_window_end_unix, first.bootstrap_window_end_unix);
  });
});

test("changed completeness-relevant query contract cannot reuse a prior checkpoint or contact provider", async () => {
  await withStore(async ({ store }) => {
    const firstCounter = { lists: 0, gets: 0 };
    const first = createGmailReadonlyReceiptsAdapter({
      client: zeroClient(firstCounter),
      account: ACCOUNT,
      store,
      now: () => BASE_UNIX * 1000,
      maxPagesPerFamily: 1,
    });
    await runIngestion({ store, adapter: first, config, logger, scope: SCOPE });
    const before = store.getCheckpoint({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE });

    const changedCounter = { lists: 0, gets: 0 };
    const changed = createGmailReadonlyReceiptsAdapter({
      client: zeroClient(changedCounter),
      account: ACCOUNT,
      store,
      now: () => (BASE_UNIX + 600) * 1000,
      maxPagesPerFamily: 1,
      queryFamilies: [{ id: "vu_academic", query: "from:example.invalid" }],
    });
    await assert.rejects(
      runIngestion({ store, adapter: changed, config, logger, scope: SCOPE }),
      (error) => error?.code === "gmail_query_contract_changed",
    );
    assert.equal(changedCounter.lists, 0);
    assert.equal(changedCounter.gets, 0);
    const after = store.getCheckpoint({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE });
    assert.deepEqual(after.cursor, before.cursor);
    assert.equal(store.getProjectionScope({ sourceType: "gmail", sourceAccount: ACCOUNT, scope: SCOPE }).status, "stale");
  });
});
