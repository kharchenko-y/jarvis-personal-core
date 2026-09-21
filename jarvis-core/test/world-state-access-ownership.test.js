import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { createVerifiedSnapshot } from "../src/backup.js";
import { openReadOnlyStore } from "../src/read-only-store.js";
import { rebuildReplay, verifyReplay } from "../src/replay.js";
import { openStore } from "../src/store.js";
import {
  acquireWorldStateOwnership,
  advanceWorldStateOwnedGeneration,
  assertWorldStatePublicationReady,
  inspectWorldStateAccess,
  releaseWorldStateOwnership,
  WorldStateOwnershipError,
} from "../src/world-state-access-ownership.js";

if (process.env.ACQ1A_CRASH_CHILD === "true") {
  acquireWorldStateOwnership({
    dbPath: process.env.ACQ1A_DB_PATH,
    initialReplayDigest: process.env.ACQ1A_REPLAY_DIGEST,
    nowUnix: 600,
  });
  process.exit(0);
}

if (process.env.ACQ1A_HOLD_OWNER_CHILD === "true") {
  const owner = acquireWorldStateOwnership({
    dbPath: process.env.ACQ1A_DB_PATH,
    initialReplayDigest: process.env.ACQ1A_REPLAY_DIGEST,
    nowUnix: 700,
  });
  process.stdout.write("owner_ready\n");
  await waitForChildRelease();
  await releaseWorldStateOwnership({
    dbPath: process.env.ACQ1A_DB_PATH,
    ownerProof: owner.ownerProof,
    finalReplayDigest: process.env.ACQ1A_REPLAY_DIGEST,
    inspectGeneration: replayInspector,
    maxWaitMs: 0,
  });
  process.exit(0);
}

if (process.env.ACQ1A_HOLD_READER_CHILD === "true") {
  const reader = openReadOnlyStore(process.env.ACQ1A_DB_PATH);
  process.stdout.write("reader_ready\n");
  await waitForChildRelease();
  reader.close();
  process.exit(0);
}

test("only one owner is admitted and raw owner proof is never persisted", async (t) => {
  const fixture = createFixture(t, "owner");
  const owner = acquireWorldStateOwnership({
    dbPath: fixture.dbPath,
    initialReplayDigest: fixture.digest,
    nowUnix: 100,
  });

  assert.equal(inspectWorldStateAccess(fixture.dbPath).owner.ownerId, owner.ownerId);
  assert.throws(
    () => acquireWorldStateOwnership({
      dbPath: fixture.dbPath,
      initialReplayDigest: fixture.digest,
      nowUnix: 101,
    }),
    { code: "recovery_required" },
  );

  const persisted = fs.readFileSync(`${fixture.dbPath}.acq-access/owner.json`, "utf8");
  assert.equal(persisted.includes(owner.ownerProof.secret), false);

  await releaseOwned(fixture, owner);
});

test("foreign writable store, replay rebuild and backup are blocked under ownership", async (t) => {
  const fixture = createFixture(t, "foreign-writes");
  const owner = own(fixture, 200);

  assert.throws(
    () => openStore(fixture.dbPath),
    (error) => error instanceof WorldStateOwnershipError && error.code === "owner_proof_invalid",
  );
  assert.throws(() => rebuildReplay(fixture.dbPath), { code: "replay_ownership_conflict" });

  await assert.rejects(
    createVerifiedSnapshot({
      sourcePath: fixture.dbPath,
      targetPath: path.join(fixture.dir, "foreign-backup.sqlite"),
    }),
    { code: "owner_proof_invalid" },
  );

  const ownedStore = openStore(fixture.dbPath, { ownerProof: owner.ownerProof });
  assert.equal(ownedStore.getStatus().integrity, "ok");
  ownedStore.close();

  await releaseOwned(fixture, owner);
});

test("legacy manual ingestion process cannot mutate an owned production store", async (t) => {
  const fixture = createFixture(t, "legacy-ingest");
  const owner = own(fixture, 300);
  const before = verifyReplay(fixture.dbPath);

  const input = path.join(fixture.dir, "manual.json");
  fs.writeFileSync(input, "[]\n");
  const result = spawnSync(process.execPath, [
    path.join(import.meta.dirname, "..", "src", "cli", "ingest-local-manual-commitments.js"),
    "--apply-local",
    "--file",
    input,
  ], {
    cwd: path.join(import.meta.dirname, ".."),
    env: jarvisEnv(fixture.dbPath),
    encoding: "utf8",
    windowsHide: true,
    timeout: 10_000,
  });

  assert.notEqual(result.status, 0);
  assert.equal(result.signal, null);
  const after = verifyReplay(fixture.dbPath);
  assert.equal(after.actualDigest, before.actualDigest);
  assert.equal(inspectWorldStateAccess(fixture.dbPath).leases.length, 0);

  await releaseOwned(fixture, owner);
});

test("real-process duplicate ownership admits exactly one live owner", async (t) => {
  const fixture = createFixture(t, "real-process-owner");
  const holder = spawn(process.execPath, [import.meta.filename], {
    cwd: path.join(import.meta.dirname, ".."),
    env: {
      ...process.env,
      ACQ1A_HOLD_OWNER_CHILD: "true",
      ACQ1A_DB_PATH: fixture.dbPath,
      ACQ1A_REPLAY_DIGEST: fixture.digest,
    },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  t.after(() => { if (!holder.killed) holder.kill(); });
  await waitForChildToken(holder, "owner_ready");

  const contender = spawnSync(process.execPath, [import.meta.filename], {
    cwd: path.join(import.meta.dirname, ".."),
    env: {
      ...process.env,
      ACQ1A_CRASH_CHILD: "true",
      ACQ1A_DB_PATH: fixture.dbPath,
      ACQ1A_REPLAY_DIGEST: fixture.digest,
    },
    encoding: "utf8",
    windowsHide: true,
    timeout: 10_000,
  });
  assert.notEqual(contender.status, 0);
  assert.match(contender.stderr, /recovery_required|ownership/i);
  assert.equal(inspectWorldStateAccess(fixture.dbPath).owner !== null, true);

  holder.stdin.write("release\n");
  const [code, signal] = await once(holder, "exit");
  assert.equal(signal, null);
  assert.equal(code, 0);
  assert.equal(inspectWorldStateAccess(fixture.dbPath).owner, null);
});

test("real-process read lease blocks publication without force-close", async (t) => {
  const fixture = createFixture(t, "real-process-reader");
  const owner = own(fixture, 800);
  const reader = spawn(process.execPath, [import.meta.filename], {
    cwd: path.join(import.meta.dirname, ".."),
    env: {
      ...process.env,
      ACQ1A_HOLD_READER_CHILD: "true",
      ACQ1A_DB_PATH: fixture.dbPath,
    },
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  t.after(() => { if (!reader.killed) reader.kill(); });
  await waitForChildToken(reader, "reader_ready");
  assert.deepEqual(inspectWorldStateAccess(fixture.dbPath).leases.map((lease) => lease.kind), ["read"]);

  await assert.rejects(
    import("../src/world-state-access-ownership.js").then(({ establishWorldStatePublicationBarrier }) =>
      establishWorldStatePublicationBarrier({
        dbPath: fixture.dbPath,
        ownerProof: owner.ownerProof,
        inspectGeneration: ({ dbPath, ownerProof, publicationBarrierId }) =>
          verifyReplay(dbPath, { ownerProof, publicationBarrierId }),
        maxWaitMs: 0,
      })),
    { code: "publication_quiescence_unavailable" },
  );
  assert.equal(reader.exitCode, null, "reader process must remain alive after publication refusal");

  reader.stdin.write("release\n");
  const [code, signal] = await once(reader, "exit");
  assert.equal(signal, null);
  assert.equal(code, 0);
  assert.equal(inspectWorldStateAccess(fixture.dbPath).leases.length, 0);

  await releaseOwned(fixture, owner);
});

test("true read-only handles remain admitted during ordinary ownership", async (t) => {
  const fixture = createFixture(t, "reader");
  const owner = own(fixture, 400);

  const reader = openReadOnlyStore(fixture.dbPath);
  assert.equal(reader.getStatus().integrity, "ok");
  assert.deepEqual(
    inspectWorldStateAccess(fixture.dbPath).leases.map((lease) => lease.kind),
    ["read"],
  );
  reader.close();
  assert.equal(inspectWorldStateAccess(fixture.dbPath).leases.length, 0);

  await releaseOwned(fixture, owner);
});

test("owner-authorized in-place mutation cannot release ownership against the stale generation", async (t) => {
  const fixture = createFixture(t, "owned-mutation-release");
  const owner = own(fixture, 500);
  const observedAt = new Date(1_800_000_000 * 1000).toISOString();
  const runId = "owned-mutation-run";

  const store = openStore(fixture.dbPath, { ownerProof: owner.ownerProof });
  try {
    store.startRun({
      id: runId,
      triggerName: "acq1a-owned-mutation-test",
      sourceType: "vu_moodle",
      sourceAccount: "emokymai.vu.lt",
      scope: "active_courses",
      operationMode: "read_only",
      startedAt: observedAt,
    });
    store.commitCompleteScope({
      runId,
      sourceType: "vu_moodle",
      sourceAccount: "emokymai.vu.lt",
      scope: "active_courses",
      observedAt,
      cursor: { complete: true },
      events: [],
    });
    store.finishRun({
      id: runId,
      status: "verified",
      finishedAt: observedAt,
      stats: { fixture: true },
    });
  } finally {
    store.close();
  }

  const changed = verifyReplay(fixture.dbPath);
  assert.equal(changed.matched, true);
  assert.notEqual(changed.actualDigest, fixture.digest);

  await assert.rejects(
    releaseWorldStateOwnership({
      dbPath: fixture.dbPath,
      ownerProof: owner.ownerProof,
      finalReplayDigest: fixture.digest,
      inspectGeneration: replayInspector,
      maxWaitMs: 0,
    }),
    { code: "recovery_required" },
  );

  const state = inspectWorldStateAccess(fixture.dbPath);
  assert.equal(state.owner.ownerId, owner.ownerId);
  assert.ok(state.publication, "generation mismatch must leave fail-closed recovery residue");
});

test("owner-authorized in-place mutation can advance only through a purpose-bound verified successor generation", async (t) => {
  const fixture = createFixture(t, "owned-generation-advance");
  const owner = own(fixture, 550);
  const observedAt = new Date(1_800_000_100 * 1000).toISOString();
  const runId = "owned-generation-advance-run";

  const store = openStore(fixture.dbPath, { ownerProof: owner.ownerProof });
  try {
    store.startRun({
      id: runId,
      triggerName: "acq1a-owned-generation-advance-test",
      sourceType: "vu_moodle",
      sourceAccount: "emokymai.vu.lt",
      scope: "active_courses",
      operationMode: "read_only",
      startedAt: observedAt,
    });
    store.commitCompleteScope({
      runId,
      sourceType: "vu_moodle",
      sourceAccount: "emokymai.vu.lt",
      scope: "active_courses",
      observedAt,
      cursor: { complete: true, generation: 1 },
      events: [],
    });
    store.finishRun({
      id: runId,
      status: "verified",
      finishedAt: observedAt,
      stats: { fixture: true },
    });
  } finally {
    store.close();
  }

  const changed = verifyReplay(fixture.dbPath);
  assert.equal(changed.matched, true);
  assert.notEqual(changed.actualDigest, fixture.digest);

  const advanced = await advanceWorldStateOwnedGeneration({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    previousReplayDigest: fixture.digest,
    nextReplayDigest: changed.actualDigest,
    inspectGeneration: (inspection) => {
      assert.throws(
        () => assertWorldStatePublicationReady({
          dbPath: inspection.dbPath,
          ownerProof: inspection.ownerProof,
          publicationBarrierId: inspection.publicationBarrierId,
        }),
        { code: "recovery_required" },
        "owned-generation barrier must not be reusable as publication authority",
      );
      return replayInspector(inspection);
    },
    maxWaitMs: 0,
  });

  assert.equal(advanced.advanced, true);
  assert.equal(advanced.previousGeneration, 0);
  assert.equal(advanced.generation, 1);
  assert.equal(advanced.previousReplayDigest, fixture.digest);
  assert.equal(advanced.expectedReplayDigest, changed.actualDigest);

  const state = inspectWorldStateAccess(fixture.dbPath);
  assert.equal(state.owner.generation, 1);
  assert.equal(state.owner.expectedReplayDigest, changed.actualDigest);
  assert.equal(state.publication, null);

  await releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: changed.actualDigest,
    inspectGeneration: replayInspector,
    maxWaitMs: 0,
  });
  assert.equal(inspectWorldStateAccess(fixture.dbPath).owner, null);
});

test("owned generation advance rejects stale base and guessed successor without inventing authority", async (t) => {
  const fixture = createFixture(t, "owned-generation-reject");
  const owner = own(fixture, 575);
  const fakeDigest = fixture.digest === "f".repeat(64) ? "e".repeat(64) : "f".repeat(64);

  await assert.rejects(
    advanceWorldStateOwnedGeneration({
      dbPath: fixture.dbPath,
      ownerProof: owner.ownerProof,
      previousReplayDigest: fakeDigest,
      nextReplayDigest: fixture.digest,
      inspectGeneration: replayInspector,
      maxWaitMs: 0,
    }),
    { code: "recovery_required" },
  );
  assert.equal(inspectWorldStateAccess(fixture.dbPath).publication, null);

  const observedAt = new Date(1_800_000_200 * 1000).toISOString();
  const runId = "owned-generation-reject-run";
  const store = openStore(fixture.dbPath, { ownerProof: owner.ownerProof });
  try {
    store.startRun({
      id: runId,
      triggerName: "acq1a-owned-generation-reject-test",
      sourceType: "vu_moodle",
      sourceAccount: "emokymai.vu.lt",
      scope: "active_courses",
      operationMode: "read_only",
      startedAt: observedAt,
    });
    store.commitCompleteScope({
      runId,
      sourceType: "vu_moodle",
      sourceAccount: "emokymai.vu.lt",
      scope: "active_courses",
      observedAt,
      cursor: { complete: true, generation: 2 },
      events: [],
    });
    store.finishRun({
      id: runId,
      status: "verified",
      finishedAt: observedAt,
      stats: { fixture: true },
    });
  } finally {
    store.close();
  }

  const changed = verifyReplay(fixture.dbPath);
  assert.notEqual(changed.actualDigest, fixture.digest);
  assert.notEqual(changed.actualDigest, fakeDigest);

  await assert.rejects(
    advanceWorldStateOwnedGeneration({
      dbPath: fixture.dbPath,
      ownerProof: owner.ownerProof,
      previousReplayDigest: fixture.digest,
      nextReplayDigest: fakeDigest,
      inspectGeneration: replayInspector,
      maxWaitMs: 0,
    }),
    { code: "recovery_required" },
  );

  const residue = inspectWorldStateAccess(fixture.dbPath);
  assert.equal(residue.owner.expectedReplayDigest, fixture.digest);
  assert.equal(residue.owner.generation, 0);
  assert.equal(residue.publication.purpose, "owned_generation_advance");
  assert.equal(residue.publication.state, "acquiring");
});

test("abrupt owner death remains recovery_required even after arbitrary age", (t) => {
  const fixture = createFixture(t, "crash");
  const child = spawnSync(process.execPath, [import.meta.filename], {
    cwd: path.join(import.meta.dirname, ".."),
    env: {
      ...process.env,
      ACQ1A_CRASH_CHILD: "true",
      ACQ1A_DB_PATH: fixture.dbPath,
      ACQ1A_REPLAY_DIGEST: fixture.digest,
    },
    encoding: "utf8",
    windowsHide: true,
    timeout: 10_000,
  });
  assert.equal(child.status, 0, child.stderr);

  const crashed = inspectWorldStateAccess(fixture.dbPath).owner;
  assert.ok(crashed);
  assert.equal(crashed.acquiredAtUnix, 600);

  assert.throws(
    () => acquireWorldStateOwnership({
      dbPath: fixture.dbPath,
      initialReplayDigest: fixture.digest,
      nowUnix: 9_999_999_999,
    }),
    { code: "recovery_required" },
  );
  assert.equal(inspectWorldStateAccess(fixture.dbPath).owner.ownerId, crashed.ownerId);
});

async function waitForChildRelease() {
  process.stdin.setEncoding("utf8");
  const chunk = await new Promise((resolve) => process.stdin.once("data", resolve));
  if (String(chunk).trim() !== "release") process.exit(3);
}

async function waitForChildToken(child, token) {
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  child.stderr.on("data", (chunk) => { stderr += chunk; });

  const deadline = setTimeout(() => {
    child.kill();
  }, 10_000);
  try {
    while (!stdout.includes(token)) {
      const winner = await Promise.race([
        once(child.stdout, "data").then(() => "data"),
        once(child, "exit").then(() => "exit"),
      ]);
      if (winner === "exit") {
        throw new Error(`ACQ-1A child exited before ${token}: ${stderr}`);
      }
    }
  } finally {
    clearTimeout(deadline);
  }
}

function replayInspector({ dbPath, ownerProof, publicationBarrierId }) {
  return verifyReplay(dbPath, { ownerProof, publicationBarrierId });
}

async function releaseOwned(fixture, owner) {
  return releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: fixture.digest,
    inspectGeneration: replayInspector,
    maxWaitMs: 0,
  });
}

function createFixture(t, label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `jarvis-acq1a-${label}-`));
  const dbPath = path.join(dir, "world-state.sqlite");
  const store = openStore(dbPath);
  store.close();
  const replay = verifyReplay(dbPath);
  assert.equal(replay.matched, true);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dir, dbPath, digest: replay.actualDigest };
}

function own(fixture, nowUnix) {
  return acquireWorldStateOwnership({
    dbPath: fixture.dbPath,
    initialReplayDigest: fixture.digest,
    nowUnix,
  });
}

function jarvisEnv(dbPath) {
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.startsWith("JARVIS_")),
  );
  return {
    ...env,
    JARVIS_OPERATION_MODE: "read_only",
    JARVIS_ALLOW_NETWORK: "false",
    JARVIS_DB_PATH: dbPath,
    JARVIS_INSTANCE_ID: "acq1a-test",
    JARVIS_LOG_LEVEL: "error",
  };
}
