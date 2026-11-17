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
  sha256File,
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

/** Remove leftovers of earlier interrupted candidates (staging only; never generations). */
function clearStaging(stagingDir) {
  let dir;
  try { dir = fs.opendirSync(stagingDir); } catch { return; }
  try {
    let seen = 0;
    for (let entry = dir.readSync(); entry !== null && seen < 32; entry = dir.readSync()) {
      seen += 1;
      if (!/^cand-[0-9a-f-]{36}\.sqlite(?:-journal|-wal|-shm)?$/.test(entry.name)) continue;
      try { fs.rmSync(path.join(stagingDir, entry.name), { force: true }); } catch { /* retried later */ }
    }
  } finally {
    dir.closeSync();
  }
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

export async function createPublicationCandidate({ root, dbPath, binding }) {
  const p = publicationPaths(root);
  fs.mkdirSync(p.staging, { recursive: true });
  clearStaging(p.staging);
  const stagingPath = path.join(p.staging, `cand-${randomUUID()}.sqlite`);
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
    if (size < 1 || size > PUBLICATION_LIMITS.maxGenerationBytes) fail("generation_size_invalid");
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
