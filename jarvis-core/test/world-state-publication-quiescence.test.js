import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { durableNonGmailDigest } from "../src/academic/gmail-readonly-stage-digest.js";
import { verifyGmailReadonlyWorldState } from "../src/academic/gmail-readonly-world-state-verifier.js";
import { executeGmailReadonlyProductionPromotion } from "../src/academic/gmail-readonly-production-promotion.js";
import { executeGoogleCalendarProductionPromotion } from "../src/academic/google-calendar-production-promotion.js";
import { openReadOnlySnapshotGuard } from "../src/read-only-snapshot-guard.js";
import { openReadOnlyStore } from "../src/read-only-store.js";
import { verifyReplay } from "../src/replay.js";
import { openStore } from "../src/store.js";
import {
  abortWorldStatePublication,
  acquireWorldStateOwnership,
  completeWorldStatePublication,
  establishWorldStatePublicationBarrier,
  assertWorldStatePublicationReady,
  inspectWorldStateAccess,
  releaseWorldStateOwnership,
} from "../src/world-state-access-ownership.js";

test("publication barrier denies new true readers and expanded direct Gmail readers", async (t) => {
  const fixture = createFixture(t, "deny-readers");
  const owner = await own(fixture, 100);
  const barrier = await readyBarrier(fixture, owner);

  assert.throws(() => openReadOnlyStore(fixture.dbPath), { code: "database_read_failed" });
  assert.throws(() => openReadOnlySnapshotGuard(fixture.dbPath), { code: "database_read_failed" });
  assert.throws(() => durableNonGmailDigest(fixture.dbPath), { code: "non_gmail_digest_failed" });
  assert.throws(
    () => verifyGmailReadonlyWorldState({ dbPath: fixture.dbPath, account: "gmail.test" }),
    { code: "gmail_world_state_read_failed" },
  );

  await abortWorldStatePublication({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    publicationBarrierId: barrier.barrierId,
  });
  await releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: fixture.digest,
    maxWaitMs: 0,
  });
});

test("existing reader prevents publication until deterministic bounded refusal without force-close or deletion", async (t) => {
  const fixture = createFixture(t, "bounded-quiescence");
  const owner = await own(fixture, 200);
  const reader = openReadOnlyStore(fixture.dbPath);

  const accessDir = `${fixture.dbPath}.acq-access`;
  const leasesDir = path.join(accessDir, "leases");
  const leaseName = fs.readdirSync(leasesDir).find((name) => name.startsWith("read-"));
  const leasePath = path.join(leasesDir, leaseName);
  const leaseRecord = JSON.parse(fs.readFileSync(leasePath, "utf8"));
  leaseRecord.acquiredAtUnix = 0;
  fs.writeFileSync(leasePath, `${JSON.stringify(leaseRecord)}\n`);

  let clock = 0;
  await assert.rejects(
    establishWorldStatePublicationBarrier({
      dbPath: fixture.dbPath,
      ownerProof: owner.ownerProof,
        maxWaitMs: 5_000,
      nowMs: () => clock,
      wait: async (milliseconds) => { clock += milliseconds; },
    }),
    { code: "publication_quiescence_unavailable" },
  );

  assert.equal(fs.existsSync(leasePath), true, "old lease must not be reclaimed by age");
  assert.equal(reader.integrityCheck(), "ok", "reader must not be force-closed");
  assert.equal(inspectWorldStateAccess(fixture.dbPath).publication, null);
  reader.close();

  await releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: fixture.digest,
    maxWaitMs: 0,
  });
});

test("verified publication advances owned generation before barrier release", async (t) => {
  const fixture = createFixture(t, "generation");
  const owner = await own(fixture, 300);
  const barrier = await readyBarrier(fixture, owner);

  const completed = await completeWorldStatePublication({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    publicationBarrierId: barrier.barrierId,
    nextReplayDigest: fixture.digest,
  });
  assert.equal(completed.generation, 1);

  const state = inspectWorldStateAccess(fixture.dbPath);
  assert.equal(state.owner.generation, 1);
  assert.equal(state.owner.expectedReplayDigest, fixture.digest);
  assert.equal(state.publication, null);

  await releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: fixture.digest,
    maxWaitMs: 0,
  });
});

test("generation mismatch ignores caller-supplied fake inspector and remains fail-closed", async (t) => {
  const fixture = createFixture(t, "generation-mismatch");
  const owner = await own(fixture, 400);
  const observedAt = new Date(1_800_000_300 * 1000).toISOString();
  const store = openStore(fixture.dbPath, { ownerProof: owner.ownerProof });
  try {
    store.startRun({
      id: "publication-mismatch-run",
      triggerName: "publication-mismatch",
      sourceType: "vu_moodle",
      sourceAccount: "emokymai.vu.lt",
      scope: "active_courses",
      operationMode: "read_only",
      startedAt: observedAt,
    });
    store.commitCompleteScope({
      runId: "publication-mismatch-run",
      sourceType: "vu_moodle",
      sourceAccount: "emokymai.vu.lt",
      scope: "active_courses",
      observedAt,
      cursor: { changed: true },
      events: [],
    });
    store.finishRun({
      id: "publication-mismatch-run",
      status: "verified",
      finishedAt: observedAt,
    });
  } finally {
    store.close();
  }
  const changed = verifyReplay(fixture.dbPath);
  assert.notEqual(changed.actualDigest, fixture.digest);

  await assert.rejects(
    establishWorldStatePublicationBarrier({
      dbPath: fixture.dbPath,
      ownerProof: owner.ownerProof,
      inspectGeneration: async () => ({ matched: true, actualDigest: fixture.digest }),
      maxWaitMs: 0,
    }),
    { code: "recovery_required" },
  );

  const state = inspectWorldStateAccess(fixture.dbPath);
  assert.equal(state.owner.ownerId, owner.ownerId);
  assert.equal(state.publication.state, "acquiring");
});

test("Calendar and Gmail promotion cannot bypass an active owner without exact proof and ready barrier", async (t) => {
  const fixture = createFixture(t, "promotion-proof");
  const owner = await own(fixture, 500);
  const calendarManifest = createCalendarManifest(fixture);
  const gmailManifest = createGmailManifest(fixture);

  assert.throws(
    () => executeGoogleCalendarProductionPromotion({ promotionManifestPath: calendarManifest }),
    { code: "owner_proof_invalid" },
  );
  assert.throws(
    () => executeGmailReadonlyProductionPromotion({ promotionManifestPath: gmailManifest }),
    { code: "owner_proof_invalid" },
  );

  assert.throws(
    () => executeGoogleCalendarProductionPromotion({
      promotionManifestPath: calendarManifest,
      ownerProof: owner.ownerProof,
    }),
    { code: "publication_barrier_required" },
  );
  assert.throws(
    () => executeGmailReadonlyProductionPromotion({
      promotionManifestPath: gmailManifest,
      ownerProof: owner.ownerProof,
    }),
    { code: "publication_barrier_required" },
  );

  await releaseWorldStateOwnership({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    finalReplayDigest: fixture.digest,
    maxWaitMs: 0,
  });
});

test("release crash residue with barrier but no owner blocks reacquisition fail-closed", async (t) => {
  const fixture = createFixture(t, "release-crash-residue");
  const owner = await own(fixture, 525);
  await readyBarrier(fixture, owner);

  const ownerPath = `${fixture.dbPath}.acq-access/owner.json`;
  fs.unlinkSync(ownerPath);

  const residue = inspectWorldStateAccess(fixture.dbPath);
  assert.equal(residue.owner, null);
  assert.ok(residue.publication);

  await assert.rejects(
    acquireWorldStateOwnership({
      dbPath: fixture.dbPath,
      initialReplayDigest: fixture.digest,
      nowUnix: 526,
    }),
    { code: "recovery_required" },
  );
  assert.throws(() => openReadOnlyStore(fixture.dbPath), { code: "database_read_failed" });
});

test("owner generation update with an old ready barrier remains recovery_required", async (t) => {
  const fixture = createFixture(t, "owner-barrier-generation-residue");
  const owner = await own(fixture, 550);
  const barrier = await readyBarrier(fixture, owner);

  const ownerPath = `${fixture.dbPath}.acq-access/owner.json`;
  const ownerRecord = JSON.parse(fs.readFileSync(ownerPath, "utf8"));
  ownerRecord.generation += 1;
  fs.writeFileSync(ownerPath, `${JSON.stringify(ownerRecord)}\n`);

  assert.throws(
    () => assertWorldStatePublicationReady({
      dbPath: fixture.dbPath,
      ownerProof: owner.ownerProof,
      publicationBarrierId: barrier.barrierId,
    }),
    { code: "recovery_required" },
  );
  assert.throws(
    () => openStore(fixture.dbPath, { ownerProof: owner.ownerProof }),
    { code: "publication_barrier_active" },
  );
});

test("generation-advance barrier residue cannot be reused as publication complete or abort authority", async (t) => {
  const fixture = createFixture(t, "purpose-residue");
  const owner = await own(fixture, 575);
  const barrier = await readyBarrier(fixture, owner);
  const barrierPath = `${fixture.dbPath}.acq-access/publication.json`;
  const record = JSON.parse(fs.readFileSync(barrierPath, "utf8"));
  const successor = fixture.digest === "f".repeat(64) ? "e".repeat(64) : "f".repeat(64);
  record.purpose = "owned_generation_advance";
  record.targetReplayDigest = successor;
  record.verifiedReplayDigest = successor;
  fs.writeFileSync(barrierPath, `${JSON.stringify(record)}\n`);

  assert.throws(
    () => assertWorldStatePublicationReady({
      dbPath: fixture.dbPath,
      ownerProof: owner.ownerProof,
      publicationBarrierId: barrier.barrierId,
    }),
    { code: "recovery_required" },
  );
  await assert.rejects(
    completeWorldStatePublication({
      dbPath: fixture.dbPath,
      ownerProof: owner.ownerProof,
      publicationBarrierId: barrier.barrierId,
      nextReplayDigest: successor,
    }),
    { code: "recovery_required" },
  );
  await assert.rejects(
    abortWorldStatePublication({
      dbPath: fixture.dbPath,
      ownerProof: owner.ownerProof,
      publicationBarrierId: barrier.barrierId,
    }),
    { code: "recovery_required" },
  );
});

test("MCP remains directly free of ownership, acquisition and provider imports", () => {
  const core = path.join(import.meta.dirname, "..", "src");
  const mcpDir = path.join(core, "mcp");
  for (const name of [
    "academic-refresh-contract.js",
    "academic-refresh-config.js",
    "academic-refresh-runtime.js",
    "academic-refresh-worker.js",
    "academic-refresh-server.js",
  ]) {
    const source = fs.readFileSync(path.join(mcpDir, name), "utf8");
    assert.doesNotMatch(source, /world-state-access-ownership/);
    assert.doesNotMatch(source, /academic-acquisition/i);
    assert.doesNotMatch(source, /connectors\//);
  }
  const ownership = fs.readFileSync(path.join(core, "world-state-access-ownership.js"), "utf8");
  assert.doesNotMatch(ownership, /connectors\//);
  assert.doesNotMatch(ownership, /oauth/i);
  assert.doesNotMatch(ownership, /mcp\//i);

  const localGate = fs.readFileSync(
    path.join(import.meta.dirname, "..", "..", "scripts", "gates", "local-world-state.mjs"),
    "utf8",
  );
  assert.match(localGate, /acquireWorldStateReadLease/);
});

async function readyBarrier(fixture, owner) {
  return establishWorldStatePublicationBarrier({
    dbPath: fixture.dbPath,
    ownerProof: owner.ownerProof,
    maxWaitMs: 0,
  });
}

function createFixture(t, label) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `jarvis-acq1a-pub-${label}-`));
  const dbPath = path.join(dir, "world-state.sqlite");
  const store = openStore(dbPath);
  store.close();
  const replay = verifyReplay(dbPath);
  assert.equal(replay.matched, true);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dir, dbPath, digest: replay.actualDigest };
}

async function own(fixture, nowUnix) {
  return acquireWorldStateOwnership({
    dbPath: fixture.dbPath,
    initialReplayDigest: fixture.digest,
    nowUnix,
  });
}

function createCalendarManifest(fixture) {
  const paths = artifactPaths(fixture, "calendar");
  touchArtifacts(paths);
  const digest = "a".repeat(64);
  const manifest = {
    version: "google-calendar-production-promotion-v1",
    schemaVersion: 3,
    account: "default",
    sourcePath: fixture.dbPath,
    stagePath: paths.stage,
    stageManifestPath: paths.stageManifest,
    backupPath: paths.backup,
    candidatePath: paths.candidate,
    originalArchivePath: paths.archive,
    failedCandidatePath: paths.failed,
    sourceExpectedDigest: digest,
    sourceActualDigest: digest,
    sourceDurableFingerprint: digest,
    stageExpectedDigest: digest,
    stageActualDigest: digest,
    backupExpectedDigest: digest,
    backupActualDigest: digest,
    candidateExpectedDigest: digest,
    candidateActualDigest: digest,
    nonCalendarDigest: digest,
  };
  fs.writeFileSync(paths.manifest, JSON.stringify(manifest));
  return paths.manifest;
}

function createGmailManifest(fixture) {
  const paths = artifactPaths(fixture, "gmail");
  touchArtifacts(paths);
  const digest = "b".repeat(64);
  const manifest = {
    version: "gmail-readonly-production-promotion-v1",
    schemaVersion: 3,
    account: "gmail.test",
    sourcePath: fixture.dbPath,
    stagePath: paths.stage,
    stageManifestPath: paths.stageManifest,
    backupPath: paths.backup,
    candidatePath: paths.candidate,
    originalArchivePath: paths.archive,
    failedCandidatePath: paths.failed,
    sourceExpectedDigest: digest,
    sourceActualDigest: digest,
    sourceDurableFingerprint: digest,
    stageExpectedDigest: digest,
    stageActualDigest: digest,
    backupExpectedDigest: digest,
    backupActualDigest: digest,
    candidateExpectedDigest: digest,
    candidateActualDigest: digest,
    nonGmailDigest: digest,
    gmailEvidenceDigest: digest,
    entityCount: 0,
    receiptCount: 0,
    healthCount: 0,
    healthState: "healthy",
    zeroMatchingMessages: true,
  };
  fs.writeFileSync(paths.manifest, JSON.stringify(manifest));
  return paths.manifest;
}

function artifactPaths(fixture, name) {
  return {
    stage: path.join(fixture.dir, `${name}-stage.sqlite`),
    stageManifest: path.join(fixture.dir, `${name}-stage.json`),
    backup: path.join(fixture.dir, `${name}-backup.sqlite`),
    candidate: path.join(fixture.dir, `${name}-candidate.sqlite`),
    archive: path.join(fixture.dir, `${name}-archive.sqlite`),
    failed: path.join(fixture.dir, `${name}-failed.sqlite`),
    manifest: path.join(fixture.dir, `${name}-promotion.json`),
  };
}

function touchArtifacts(paths) {
  fs.writeFileSync(paths.stage, "");
  fs.writeFileSync(paths.stageManifest, "{}");
  fs.writeFileSync(paths.backup, "");
  fs.writeFileSync(paths.candidate, "");
}
