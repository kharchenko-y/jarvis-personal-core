import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { runIngestion } from "../src/ingest.js";
import { openStore } from "../src/store.js";

const quietLogger = Object.freeze({ debug() {}, info() {}, warn() {}, error() {} });

test("halt mode blocks connector execution", async (t) => {
  const fixture = createFixture(t);
  let calls = 0;
  const adapter = fakeAdapter(async () => {
    calls += 1;
    return complete([{ entityType: "course", entityKey: "1", payload: { name: "A" } }]);
  });
  const result = await runIngestion({
    store: fixture.store,
    adapter,
    config: { operationMode: "halt" },
    logger: quietLogger,
    scope: "courses",
  });
  assert.equal(result.status, "blocked");
  assert.equal(calls, 0);
  assert.equal(fixture.store.countEvents(), 0);
  assert.equal(fixture.store.getRun(result.runId).status, "blocked");
});

test("identical complete reads are idempotent", async (t) => {
  const fixture = createFixture(t);
  const adapter = fakeAdapter(async () => complete([
    { entityType: "course", entityKey: "1", payload: { name: "Networks", progress: null }, evidence: { id: 1 } },
  ]));
  const args = {
    store: fixture.store,
    adapter,
    config: { operationMode: "read_only" },
    logger: quietLogger,
    scope: "courses",
  };
  const first = await runIngestion(args);
  const second = await runIngestion(args);
  assert.deepEqual([first.inserted, first.duplicates], [1, 0]);
  assert.deepEqual([second.inserted, second.duplicates], [0, 1]);
  assert.equal(fixture.store.countEvents(), 1);
  assert.equal(fixture.store.countRuns(), 2);
  assert.equal(fixture.store.integrityCheck(), "ok");
  assert.deepEqual(
    {
      integrity: fixture.store.getStatus().integrity,
      schemaVersion: fixture.store.getStatus().schemaVersion,
      runs: fixture.store.getStatus().runs,
      events: fixture.store.getStatus().events,
      checkpoints: fixture.store.getStatus().checkpoints,
      activeLocks: fixture.store.getStatus().activeLocks,
    },
    { integrity: "ok", schemaVersion: 1, runs: 2, events: 1, checkpoints: 1, activeLocks: 0 },
  );
});

test("changed content creates a new observation", async (t) => {
  const fixture = createFixture(t);
  let version = 1;
  const adapter = fakeAdapter(async () => complete([
    { entityType: "assignment", entityKey: "42", payload: { due: version } },
  ]));
  const args = {
    store: fixture.store,
    adapter,
    config: { operationMode: "read_only" },
    logger: quietLogger,
    scope: "assignments",
  };
  await runIngestion(args);
  version = 2;
  await runIngestion(args);
  assert.equal(fixture.store.countEvents(), 2);
});

test("failed read does not advance checkpoint", async (t) => {
  const fixture = createFixture(t);
  const adapter = fakeAdapter(async () => { throw Object.assign(new Error("offline"), { code: "network_error" }); });
  await assert.rejects(() => runIngestion({
    store: fixture.store,
    adapter,
    config: { operationMode: "read_only" },
    logger: quietLogger,
    scope: "courses",
  }));
  assert.equal(fixture.store.getCheckpoint({
    sourceType: adapter.sourceType,
    sourceAccount: adapter.sourceAccount,
    scope: "courses",
  }), null);
  assert.equal(fixture.store.countEvents(), 0);
});

test("incomplete scope is rejected without data loss semantics", async (t) => {
  const fixture = createFixture(t);
  const adapter = fakeAdapter(async () => ({ complete: false, items: [] }));
  await assert.rejects(() => runIngestion({
    store: fixture.store,
    adapter,
    config: { operationMode: "read_only" },
    logger: quietLogger,
    scope: "courses",
  }), { code: "incomplete_scope" });
  assert.equal(fixture.store.countEvents(), 0);
});

test("a concurrent trigger for the same source scope is blocked", async (t) => {
  const fixture = createFixture(t);
  let releaseRead;
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const blockedRead = new Promise((resolve) => { releaseRead = resolve; });
  const adapter = fakeAdapter(async () => {
    markStarted();
    await blockedRead;
    return complete([{ entityType: "course", entityKey: "1", payload: { name: "A" } }]);
  });
  const args = {
    store: fixture.store,
    adapter,
    config: { operationMode: "read_only" },
    logger: quietLogger,
    scope: "courses",
  };
  const firstPromise = runIngestion(args);
  await started;
  const second = await runIngestion(args);
  assert.equal(second.status, "blocked");
  releaseRead();
  const first = await firstPromise;
  assert.equal(first.status, "verified");
  assert.equal(fixture.store.countEvents(), 1);
});

function createFixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-core-test-"));
  const store = openStore(path.join(directory, "state.sqlite"));
  t.after(() => {
    store.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return { store };
}

function fakeAdapter(read) {
  return Object.freeze({ sourceType: "fixture", sourceAccount: "test", readOnly: true, read });
}

function complete(items) {
  return { complete: true, items, cursor: { page: 1 } };
}
