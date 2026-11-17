// #181 SDR-1 entry: publication of a verified self-contained generation after the real SDR-1
// post-run checks, on a synthetic World State. Offline; provider operations are stubs.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

import { SDR1_GRANT_SCOPE, SDR1_GRANT_VERSION, runSdr1SupervisedRefresh, sdr1ExitCode } from "../src/academic/sdr1-supervised-refresh.js";
import { createSdr1Publisher } from "../src/academic/sdr1-publication.js";
import { createPublicationCandidate } from "../src/publication/publication-candidate.js";
import {
  PUBLICATION_CANONICAL_SCOPES,
  PublicationError,
  ownerEnablePublication,
  ownerResetPublication,
  ownerRevokePublication,
  publicationPaths,
  readPublicationPair,
  sha256File,
  withPublicationLock,
} from "../src/publication/publication-store.js";
import { verifyReplay } from "../src/replay.js";
import { openStore } from "../src/store.js";
import { acquireWorldStateWriteLease } from "../src/world-state-access-ownership.js";
import { computeWorldStateDurableFingerprint } from "../src/world-state-durable-fingerprint.js";

const OBSERVED = 1_800_000_000;
const START = OBSERVED + 2 * 86_400; // every Moodle scope is due
const ACCOUNT = "emokymai.vu.lt";
const BINDING = Object.freeze({
  moodle: { mode: "bound", account: ACCOUNT },
  calendar: { mode: "disabled", account: null },
  gmail: { mode: "disabled", account: null },
});

function createFixture(t) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "jarvis-sdr1-pub-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const stateDir = path.join(dir, "state");
  fs.mkdirSync(stateDir);
  const dbPath = path.join(dir, "world-state.sqlite");
  const observedAt = new Date(OBSERVED * 1_000).toISOString();
  const store = openStore(dbPath);
  try {
    for (const scope of PUBLICATION_CANONICAL_SCOPES.moodle.scopes) {
      const runId = `synthetic-${scope}`;
      store.startRun({ id: runId, triggerName: "sdr1-publication-test", sourceType: "vu_moodle", sourceAccount: ACCOUNT,
        scope, operationMode: "read_only", startedAt: observedAt });
      store.commitCompleteScope({ runId, sourceType: "vu_moodle", sourceAccount: ACCOUNT, scope, observedAt,
        cursor: { complete: true }, events: [] });
      store.finishRun({ id: runId, status: "verified", finishedAt: observedAt, stats: { fixture: true } });
    }
  } finally {
    store.close();
  }
  const grantPath = path.join(stateDir, "grant.json");
  fs.writeFileSync(grantPath, JSON.stringify({
    version: SDR1_GRANT_VERSION,
    scope: SDR1_GRANT_SCOPE,
    allowedSources: ["moodle"],
    issuedAt: new Date((START - 3_600) * 1_000).toISOString(),
    expiresAt: new Date((START + 20 * 86_400) * 1_000).toISOString(),
  }));
  const root = path.join(dir, "published");
  fs.mkdirSync(root);
  let now = START;
  return {
    dir, stateDir, dbPath, grantPath, root,
    nextRun() { now += 3_600; return now; },
    get now() { return now; },
  };
}

function run(fixture, { moodle = "verified", publisher = undefined, publisherOptions = {} } = {}) {
  const at = fixture.nextRun();
  return runSdr1SupervisedRefresh({
    stateDir: fixture.stateDir,
    grantPath: fixture.grantPath,
    dbPath: fixture.dbPath,
    nowUnix: () => at,
    publicationMaxWaitMs: 0,
    resolveAccount: async (source) => (source === "moodle" ? ACCOUNT : "default"),
    createOperations: async () => ({
      operations: {
        moodle: async ({ dbPath }) => (moodle === "verified"
          ? { status: "verified_in_place", nextReplayDigest: verifyReplay(dbPath).actualDigest }
          : { status: "failed" }),
      },
    }),
    publisher: publisher === undefined
      ? createSdr1Publisher({ root: fixture.root, dbPath: fixture.dbPath, lockWaitMs: 500, ...publisherOptions })
      : publisher,
  });
}

async function manifestOf(root) {
  return withPublicationLock(root, { deadlineAt: Date.now() + 2_000 }, () => readPublicationPair(root).manifest);
}

test("#181 SDR-1: a completed run publishes a self-contained copy equal to the verified source", async (t) => {
  const fixture = createFixture(t);
  await ownerEnablePublication(fixture.root, { binding: BINDING, nowUnix: OBSERVED - 1_000 });
  const receipt = await run(fixture);
  assert.equal(receipt.status, "completed");
  assert.deepEqual(receipt.postRunCheck, { ok: true, ownershipReleased: true, replayMatched: true });
  assert.equal(receipt.publication.status, "published");
  assert.equal(receipt.publication.generationChanged, true);
  assert.deepEqual(receipt.publication.restrictedSources, [], "every canonical scope verified after the enable");
  assert.equal(sdr1ExitCode(receipt), 0);

  const manifest = await manifestOf(fixture.root);
  const file = path.join(publicationPaths(fixture.root).generations, manifest.generation.name);
  for (const suffix of ["-journal", "-wal", "-shm"]) assert.equal(fs.existsSync(file + suffix), false);
  const header = Buffer.alloc(20);
  const fd = fs.openSync(file, "r");
  try { fs.readSync(fd, header, 0, 20, 0); } finally { fs.closeSync(fd); }
  assert.deepEqual([header[18], header[19]], [1, 1], "rollback-journal file format, not WAL");
  assert.equal(sha256File(file).sha256, manifest.generation.fileSha256);
  assert.equal(fs.statSync(file).size, manifest.generation.sizeBytes);
  const sourceFingerprint = computeWorldStateDurableFingerprint(fixture.dbPath);
  assert.equal(manifest.generation.durableFingerprint, sourceFingerprint);
  // verify a byte copy, so the published file itself gains no access area or sidecar
  const probe = path.join(fixture.dir, "probe.sqlite");
  fs.copyFileSync(file, probe);
  assert.equal(computeWorldStateDurableFingerprint(probe), sourceFingerprint);
  assert.equal(verifyReplay(probe).matched, true);
  const db = new DatabaseSync(probe, { readOnly: true });
  try { assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check, "ok"); } finally { db.close(); }
  assert.deepEqual(fs.readdirSync(publicationPaths(fixture.root).staging), []);
});

test("#181 SDR-1: a busy publication lock defers; the admitted generation stays", async (t) => {
  const fixture = createFixture(t);
  await ownerEnablePublication(fixture.root, { binding: BINDING, nowUnix: OBSERVED - 1_000 });
  await run(fixture);
  const before = await manifestOf(fixture.root);
  let release;
  const held = withPublicationLock(fixture.root, { deadlineAt: Date.now() + 10_000 }, () => new Promise((resolve) => { release = resolve; }));
  await new Promise((resolve) => setTimeout(resolve, 50));
  const receipt = await run(fixture, { publisherOptions: { lockWaitMs: 100 } });
  release();
  await held;
  assert.equal(receipt.status, "completed");
  assert.equal(receipt.publication.status, "deferred");
  assert.equal(receipt.publication.code, "publication_lock_contended");
  assert.ok(receipt.warnings.includes("publication_deferred"));
  const after = await manifestOf(fixture.root);
  assert.deepEqual(after.generation, before.generation);
  assert.ok(fs.existsSync(path.join(publicationPaths(fixture.root).generations, before.generation.name)));
});

test("#181 SDR-1: a busy World State write slot defers the copy; verified sources are marked not applied", async (t) => {
  const fixture = createFixture(t);
  await ownerEnablePublication(fixture.root, { binding: BINDING, nowUnix: OBSERVED - 1_000 });
  await run(fixture);
  const before = await manifestOf(fixture.root);
  const receipt = await run(fixture, {
    publisherOptions: {
      createCandidate: async (args) => {
        const lease = acquireWorldStateWriteLease(fixture.dbPath);
        try { return await createPublicationCandidate(args); } finally { lease.release(); }
      },
    },
  });
  assert.equal(receipt.publication.status, "deferred");
  assert.equal(receipt.publication.code, "publication_write_slot_busy");
  assert.deepEqual(receipt.publication.restrictedSources, ["moodle"]);
  const after = await manifestOf(fixture.root);
  assert.deepEqual(after.generation, before.generation);
  assert.equal(after.sourceState.moodle.restriction.reason, "publication_not_applied");
  assert.equal(after.attempt.publication, "not_attempted");
  assert.deepEqual(fs.readdirSync(publicationPaths(fixture.root).staging), []);
});

test("#181 SDR-1: a failed candidate keeps the previous generation and reports a bounded status", async (t) => {
  const fixture = createFixture(t);
  await ownerEnablePublication(fixture.root, { binding: BINDING, nowUnix: OBSERVED - 1_000 });
  await run(fixture);
  const before = await manifestOf(fixture.root);
  const receipt = await run(fixture, {
    publisherOptions: { createCandidate: async () => { throw new PublicationError("generation_replay_mismatch"); } },
  });
  assert.equal(receipt.status, "completed");
  assert.equal(receipt.publication.status, "failed");
  assert.equal(receipt.publication.code, "generation_replay_mismatch");
  assert.equal(sdr1ExitCode(receipt), 0, "publication never fails the refresh run");
  const after = await manifestOf(fixture.root);
  assert.deepEqual(after.generation, before.generation);
  assert.ok(fs.existsSync(path.join(publicationPaths(fixture.root).generations, before.generation.name)));
});

test("#181 SDR-1: a provider failure (stub) stops the run and restricts the source without lifting on old data", async (t) => {
  const fixture = createFixture(t);
  await ownerEnablePublication(fixture.root, { binding: BINDING, nowUnix: OBSERVED - 1_000 });
  await run(fixture);
  const receipt = await run(fixture, { moodle: "failed" });
  assert.equal(receipt.status, "stopped");
  assert.deepEqual(receipt.postRunCheck, { ok: true, ownershipReleased: true, replayMatched: true });
  assert.ok(["published", "unchanged"].includes(receipt.publication.status));
  assert.deepEqual(receipt.publication.restrictedSources, ["moodle"]);
  const manifest = await manifestOf(fixture.root);
  assert.equal(manifest.sourceState.moodle.restriction.reason, "refresh_failed");
  assert.equal(manifest.attempt.outcome, "stopped");
  assert.equal(manifest.attempt.sources.moodle, "failed");
  // a later verified run without new commits does not lift it: the copy's checks predate the failure
  const again = await run(fixture);
  assert.deepEqual(again.publication.restrictedSources, ["moodle"]);
});

test("#181 SDR-1: an interrupted owner reset is refused, the run still completes, and a repeated reset recovers", async (t) => {
  const fixture = createFixture(t);
  await ownerEnablePublication(fixture.root, { binding: BINDING, nowUnix: OBSERVED - 1_000 });
  await run(fixture);
  await assert.rejects(ownerResetPublication(fixture.root, { nowUnix: fixture.now, faults: { throwAt: "after_authorization" } }),
    { code: "publication_fault_injected" });
  const refused = await run(fixture);
  assert.equal(refused.status, "completed");
  assert.equal(refused.publication.status, "refused");
  assert.equal(refused.publication.code, "publication_epoch_mismatch");
  await ownerResetPublication(fixture.root, { nowUnix: fixture.now });
  const recovered = await run(fixture);
  assert.equal(recovered.publication.status, "published");
  assert.deepEqual(recovered.publication.restrictedSources, ["moodle"], "old checks copied after a reset do not lift publication_reset");
  const manifest = await manifestOf(fixture.root);
  assert.equal(manifest.epoch, 3);
  assert.equal(manifest.sourceState.moodle.restriction.reason, "publication_reset");
});

test("#181 SDR-1: revoked publication is refused and the default run has no publication at all", async (t) => {
  const fixture = createFixture(t);
  await ownerEnablePublication(fixture.root, { binding: BINDING, nowUnix: OBSERVED - 1_000 });
  await ownerRevokePublication(fixture.root, { nowUnix: OBSERVED });
  const revoked = await run(fixture);
  assert.equal(revoked.status, "completed");
  assert.equal(revoked.publication.status, "refused");
  assert.equal(revoked.publication.code, "publication_revoked");
  assert.deepEqual(fs.readdirSync(publicationPaths(fixture.root).generations), []);
  const plain = await run(fixture, { publisher: null });
  assert.equal(plain.status, "completed");
  assert.equal(plain.publication, null);
});
