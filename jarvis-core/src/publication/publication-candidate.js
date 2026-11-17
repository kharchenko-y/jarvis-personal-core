// Publisher side of #181: build a self-contained candidate generation from the live World State.
// The World State write slot is held while the copy and the source fingerprint are taken, so no
// writer can change the source in between. The finished candidate must be journal_mode DELETE
// without sidecars, replay-verified, integrity-checked, and have the same durable fingerprint as
// the verified source; its SHA-256 is taken over exactly the bytes that will be renamed.
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { createVerifiedSnapshot } from "../backup.js";
import { verifyReplay } from "../replay.js";
import { computeWorldStateDurableFingerprint } from "../world-state-durable-fingerprint.js";
import { acquireWorldStateWriteLease, WorldStateOwnershipError } from "../world-state-access-ownership.js";
import {
  PUBLICATION_CANONICAL_SCOPES,
  PUBLICATION_LIMITS,
  PUBLICATION_SCHEMA_VERSION,
  PUBLICATION_SOURCES,
  PublicationError,
  publicationPaths,
  readPublicationPair,
  sha256File,
  withPublicationLock,
} from "./publication-store.js";

const SIDECARS = Object.freeze(["-journal", "-wal", "-shm"]);

function fail(code) {
  throw new PublicationError(code);
}

function removeCandidate(file) {
  for (const suffix of ["", ...SIDECARS]) {
    try { fs.rmSync(file + suffix, { force: true }); } catch { /* next attempt retries */ }
  }
}

const STAGING_NAME = /^cand-([0-9a-f]{16})-([0-9a-f-]{36})\.sqlite(?:-journal|-wal|-shm)?$/;
const MAX_BUDGET_ENTRIES = 64;

/** Bytes of regular files in a directory; null when the scan is not complete within its bound. */
function directoryBytes(dir) {
  let handle;
  try { handle = fs.opendirSync(dir); } catch (error) { return error?.code === "ENOENT" ? 0 : null; }
  try {
    let total = 0;
    let entries = 0;
    for (let entry = handle.readSync(); entry !== null; entry = handle.readSync()) {
      entries += 1;
      if (entries > MAX_BUDGET_ENTRIES) return null;
      if (!entry.isFile()) continue;
      try { total += fs.statSync(path.join(dir, entry.name)).size; } catch { return null; }
    }
    return total;
  } catch {
    return null;
  } finally {
    handle.closeSync();
  }
}

/** Size of the source (main file + WAL), checked before any staging file is created. */
function sourceBytes(dbPath) {
  let total = 0;
  for (const suffix of ["", "-wal"]) {
    try { total += fs.statSync(dbPath + suffix).size; } catch (error) { if (suffix === "" || error?.code !== "ENOENT") return null; }
  }
  return total;
}

/**
 * Per-scope verification evidence of a finished copy: a complete verified commit of exactly the
 * bound source/account/scope, whose run is the projection's last complete run.
 */
export function readScopeEvidence(file, binding) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec("PRAGMA query_only = ON");
    const projection = db.prepare(`
      SELECT status, last_complete_run_id FROM projection_scope
      WHERE source_type = ? AND source_account = ? AND scope = ?
    `);
    const latest = db.prepare(`
      SELECT run_id, committed_at, commit_kind FROM scope_commit
      WHERE source_type = ? AND source_account = ? AND scope = ?
      ORDER BY id DESC LIMIT 1
    `);
    const evidence = {};
    for (const source of PUBLICATION_SOURCES) {
      if (binding[source].mode !== "bound") continue;
      const { sourceType, scopes } = PUBLICATION_CANONICAL_SCOPES[source];
      const account = binding[source].account;
      evidence[source] = {};
      for (const scope of scopes) {
        const p = projection.get(sourceType, account, scope);
        const c = latest.get(sourceType, account, scope);
        const committedMs = c ? Date.parse(c.committed_at) : Number.NaN;
        const valid = p && c && p.status === "verified" && c.commit_kind === "complete_scope"
          && c.run_id === p.last_complete_run_id && Number.isFinite(committedMs) && committedMs >= 0;
        evidence[source][scope] = valid ? { committedAtUnix: Math.floor(committedMs / 1_000) } : null;
      }
    }
    return evidence;
  } finally {
    db.close();
  }
}

/**
 * The candidate is private to its owner until commit: it is named with the owner's id, no other
 * publisher ever removes it, and on failure only the own path is removed. Orphans of crashed
 * publishers are removed only by ownerClearStaging (publication revoked, publishers stopped).
 */
export async function createPublicationCandidate({
  root, dbPath, binding, ownerId = randomUUID().replaceAll("-", "").slice(0, 16), limits = PUBLICATION_LIMITS,
}) {
  const p = publicationPaths(root);
  if (typeof ownerId !== "string" || !/^[0-9a-f]{16}$/.test(ownerId)) fail("publication_owner_invalid");
  const source = sourceBytes(path.resolve(dbPath));
  if (source === null) fail("publication_source_unavailable");
  if (source > limits.maxGenerationBytes) fail("publication_source_too_large");
  const generationsBytes = directoryBytes(p.generations);
  const stagingBytes = directoryBytes(p.staging);
  if (generationsBytes === null || stagingBytes === null) fail("publication_budget_unknown");
  if (generationsBytes + stagingBytes + source > limits.maxPublicationRootBytes) fail("publication_budget_exceeded");
  fs.mkdirSync(p.staging, { recursive: true });
  const stagingPath = path.join(p.staging, `cand-${ownerId}-${randomUUID()}.sqlite`);
  try {
    let writeSlot;
    try {
      writeSlot = acquireWorldStateWriteLease(path.resolve(dbPath));
    } catch (error) {
      if (error instanceof WorldStateOwnershipError && error.code === "write_lease_busy") fail("publication_write_slot_busy");
      fail("publication_source_unavailable");
    }
    let sourceFingerprint;
    try {
      try {
        await createVerifiedSnapshot({ sourcePath: dbPath, targetPath: stagingPath, replace: false });
      } catch {
        fail("publication_snapshot_failed");
      }
      try {
        sourceFingerprint = computeWorldStateDurableFingerprint(path.resolve(dbPath));
      } catch {
        fail("publication_source_fingerprint_failed");
      }
    } finally {
      writeSlot.release();
    }

    // Self-contained: rollback journal, no WAL, no sidecars.
    const writer = new DatabaseSync(stagingPath);
    try {
      const mode = writer.prepare("PRAGMA journal_mode=DELETE").get();
      if (String(Object.values(mode)[0]).toLowerCase() !== "delete") fail("publication_journal_mode_invalid");
    } finally {
      writer.close();
    }
    for (const suffix of SIDECARS) if (fs.existsSync(stagingPath + suffix)) fail("generation_sidecar_present");

    const check = new DatabaseSync(stagingPath, { readOnly: true });
    try {
      if (Number(check.prepare("PRAGMA user_version").get().user_version) !== PUBLICATION_SCHEMA_VERSION) fail("generation_schema_invalid");
      if (check.prepare("PRAGMA integrity_check").get().integrity_check !== "ok") fail("generation_integrity_failed");
    } finally {
      check.close();
    }
    let replay;
    try {
      replay = verifyReplay(stagingPath);
    } catch {
      fail("generation_replay_failed");
    }
    if (replay.matched !== true) fail("generation_replay_mismatch");
    let candidateFingerprint;
    try {
      candidateFingerprint = computeWorldStateDurableFingerprint(stagingPath);
    } catch {
      fail("generation_fingerprint_failed");
    }
    if (candidateFingerprint !== sourceFingerprint) fail("generation_fingerprint_mismatch");
    const evidence = readScopeEvidence(stagingPath, binding);
    for (const suffix of SIDECARS) if (fs.existsSync(stagingPath + suffix)) fail("generation_sidecar_present");
    const size = fs.statSync(stagingPath).size;
    if (size < 1 || size > limits.maxGenerationBytes) fail("generation_size_invalid");
    const digest = sha256File(stagingPath);
    if (digest.bytes !== size) fail("generation_size_invalid");
    return Object.freeze({
      stagingPath,
      fileSha256: digest.sha256,
      sizeBytes: size,
      durableFingerprint: candidateFingerprint,
      evidence,
    });
  } catch (error) {
    removeCandidate(stagingPath);
    if (error instanceof PublicationError) throw error;
    fail("publication_candidate_failed");
  }
}

/**
 * Owner-only removal of orphaned staging candidates. Allowed only while publication is revoked
 * (no publisher can commit) and the owner confirms that every publisher is stopped. Bounded.
 */
export async function ownerClearStaging(root, { publishersStopped = false, waitMs = 2_000 } = {}) {
  if (publishersStopped !== true) fail("publication_publishers_not_confirmed_stopped");
  return withPublicationLock(root, { deadlineAt: Date.now() + waitMs, waitMs }, () => {
    const { authorization } = readPublicationPair(root, { requireEnabled: false });
    if (authorization.state !== "revoked") fail("publication_staging_cleanup_requires_revoked");
    const dir = publicationPaths(root).staging;
    let handle;
    try { handle = fs.opendirSync(dir); } catch { return Object.freeze({ removed: 0, failed: 0 }); }
    let removed = 0;
    let failed = 0;
    try {
      let seen = 0;
      for (let entry = handle.readSync(); entry !== null && seen < 32; entry = handle.readSync()) {
        seen += 1;
        if (!entry.isFile() || !STAGING_NAME.test(entry.name)) continue;
        try { fs.unlinkSync(path.join(dir, entry.name)); removed += 1; } catch { failed += 1; }
      }
    } finally {
      handle.closeSync();
    }
    return Object.freeze({ removed, failed });
  });
}
