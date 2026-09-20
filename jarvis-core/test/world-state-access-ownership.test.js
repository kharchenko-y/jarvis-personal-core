import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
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

test("only one owner is admitted and raw owner proof is never persisted", (t) => {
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

  releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: fixture.digest,
  });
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

  releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: fixture.digest,
  });
});

test("legacy manual ingestion process cannot mutate an owned production store", (t) => {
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

  releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: fixture.digest,
  });
});

test("true read-only handles remain admitted during ordinary ownership", (t) => {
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

  releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: fixture.digest,
  });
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
