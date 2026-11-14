# Published generation contract (H1.2) — proposal, revision 2

Status: **design only**. No code, no production change. Dangerous class (World State,
reader access): implementation needs Codex review of this revision and of the code.

Revision 2 (2026-11-14) answers `codex-exchange/CODEX_REVIEW_PUBLISHED_GENERATION_01.REVIEW.md`
(reviewed `47c42f5`): stable source view (P1-1), one coherent manifest for generation and
attempt (P1-2), durable revocation epochs (P1-3), validation bound to the opened file (P1-4),
retention and interruption on Windows (P2). The reviewer's synthetic check
`codex-exchange/published-generation-source-check.mjs` reproduces on Windows / Node 22.23.2
(3/3 PASS): an ordinary write between replay and backup yields a replay-equal but
durable-unequal copy; the existing write slot prevents it.

## Problem

The writer (SDR-1) and the reader (Academic Refresh MCP) share one database and one
ownership protocol. Any writer failure that leaves ownership residue makes the reader answer
`database_unavailable` until manual recovery (incidents 2026-11-07 and 2026-11-12).

## Goal and non-goals

Goal: the reader answers from the **last eligible published generation** of the World State.
A writer failure changes only the age of the answer and an explicit, correctly attributed
"last refresh failed / blocked / unknown" signal, never its availability. The reader keeps
serving the latest eligible generation while the writer is latched.

Non-goals:
- not a recovery of the writer: a latched writer stays latched;
- no change to the ownership protocol, barriers, replay or the cycle coordinator;
- `7fb5d78` / ENTRY_01 stay a separate decision;
- not a backup: generations live on the same disk;
- no data move out of `Downloads` (separate owner decision);
- power-loss durability is out of scope for v1 (see Interruption); process interruption is in scope.

## Publication root (P1-4)

One trusted, access-controlled root: `%LOCALAPPDATA%\Jarvis\published\` (owner profile ACL;
not under the `current` release junction, not under the live database folder).

```
published\
  authorization.json        control record (P1-3), owner-written
  manifest.json             the only pointer: eligible generation + latest attempt (P1-2)
  publication.lock          exclusive-create lock: manifest/authorization commits, retention
  generations\gen-<unix>-<id8>.sqlite     immutable, publisher-only, unique names
  generations\.staging-<uuid>.sqlite      never served, removed on recovery
  pins\<generation>.<uuid>.pin            reader pins (P1-4, P2)
```

- All paths are resolved relative to the root's canonical identity. Every component from the
  root down to the file must be a plain directory or regular file: symbolic links, junctions and
  other reparse points are rejected (`lstat` + Windows reparse attribute), on publish and on read.
- Only the publisher (SDR-1 process) creates generations. A generation is never modified after
  it is named. Readers never write inside `generations\`.
- Writable coordination (`pins\`, `publication.lock`, temp files of `manifest.json`) is separate
  from immutable data. The generation opener does **not** use `openReadOnlyStore`'s lease
  directory beside the file: it opens the copy SQLite read-only with no sidecar writes, and pins
  are the reader's only coordination.
- Authorization to keep full database copies here (ACL, rotation, owner deletion procedure) is a
  separate owner decision from authorization to read them via MCP (see Authorization).

## Writer: publication under a stable source view (P1-1)

After the coordinator returns and has released ownership, and only when the post-run check is
ok (`ownershipReleased && replayMatched`) for `completed`, `no_op` or an ordinary `stopped`:

1. Try the existing exclusive World State write slot: `acquireWorldStateWriteLease(<db>)`
   (no owner is present at this point, so no owner proof is needed). Contention
   (`write_lease_busy`) → publication outcome `publication_deferred`; the manifest keeps its
   generation. The slot excludes cooperating Jarvis writers only; it is not a defence against an
   uncoordinated process writing the file.
2. While holding the slot, on the **source**:
   - `inspectWorldStateAccess`: no owner, no publication barrier, no publication residue;
   - active ingestion locks = 0;
   - `verifyReplay(<db>).matched === true` → replay digest `D`;
   - `computeWorldStateDurableFingerprint(<db>)` → durable fingerprint `F`;
   - `createVerifiedSnapshot(source=<db>, target=generations\.staging-<uuid>.sqlite)`.
3. Still holding the slot, on the **staged copy**: `PRAGMA user_version` = supported schema;
   `PRAGMA integrity_check` = `ok`; `verifyReplay(copy)` matched with digest `D`; durable
   fingerprint equals `F`. Then finalize: journal mode `DELETE`, no `-wal`/`-shm`/`-journal`
   beside the file, all handles closed, file flushed. Compute the copy's own `fileSha256`
   (it may differ from the source file hash after the backup API; the logical identity is `F`).
4. Release the slot. Any mismatch in 2–3 → delete the staging file, outcome
   `publication_failed` with a bounded code; the manifest keeps its generation.
5. Rename the staging file to `generations\gen-<unix>-<id8>.sqlite` (same directory, so a
   rename, never a copy), then commit the manifest (below).

**Label.** A generation is labelled as "World State checked under the publication guard at
`checkedAtUnix`", not as the exact end state of the triggering run. Attribution to the exact
completed run is not claimed in v1; if it becomes required, the coordinator's expected owned
generation must be carried through the handoff and verified under the same guard.

**No-op shortcut.** If `F`, schema, `bindingSetId` and epoch equal the current generation's,
no new copy is created; the attempt status is still updated.

**Test before committing to this composition:** the synthetic entry-point test (Tests, row 1)
must show a cooperating writer between the post-check and the snapshot is deferred or the
publication refused. A single pinned SQLite snapshot covering checks and export is an accepted
alternative only if the implementation demonstrates every check reads that pinned snapshot.

No publication after `recovery_required`, a latch, a refusal or a failed post-run check.

## Manifest: one coherent generation + attempt (P1-2)

`manifest.json` is the only pointer and is replaced atomically (write temp in the root, flush,
`rename` with replace) while holding `publication.lock`:

```json
{
  "version": "jarvis-publication-manifest-v1",
  "installationId": "<uuid, fixed at first enable>",
  "epoch": 3,
  "bindingSetId": "<24 hex>",
  "generation": {
    "name": "gen-1794550000-1a2b3c4d.sqlite",
    "fileSha256": "<64 hex>",
    "durableFingerprint": "<64 hex>",
    "replayDigest": "<64 hex>",
    "schemaVersion": 3,
    "sizeBytes": 9179136,
    "checkedAtUnix": 1794550000
  },
  "attempt": {
    "seq": 41,
    "startedAtUnix": 1794560000,
    "finishedAtUnix": 1794560090,
    "outcome": "completed | no_op | stopped | failed | recovery_required | blocked_recovery_required | started",
    "publication": "published | unchanged | deferred | failed | not_attempted",
    "sources": { "moodle": "verified | failed | blocked | skipped | not_due | not_granted", "calendar": "…", "gmail": "…" }
  }
}
```

`generation` may be `null` (nothing eligible yet). Bounded enums only; no accounts, paths or
provider content.

Rules:
- **Durable order.** `attempt.seq` increases by one per SDR-1 attempt within
  (`installationId`, `epoch`). A commit is accepted only if its `seq` ≥ the stored `seq`, checked
  under `publication.lock`; an update for an older attempt never replaces a newer one.
- **Start before work.** After the grant/lock checks and before any provider or World State work,
  SDR-1 commits `attempt = { seq+1, startedAtUnix, outcome: "started", publication:
  "not_attempted", sources: … }` with the generation unchanged.
- **Finish.** Failure, stop or latch: keep `generation`, set the attempt outcome and per-source
  results. Success with publication failure or deferral: keep the earlier generation, set
  `publication` accordingly. Clean run: commit the new generation and its attempt together.
- **Interrupted.** An attempt still `started` after the task execution limit (30 min) plus a
  margin, or one whose finish never committed, is reported as `unknown`.

Reader semantics (only ever downgrade):
- Data age and `lastVerifiedAtUnix` per source come from the generation, never from the attempt.
  A newer attempt cannot give the old generation a new verification time.
- A source whose latest attempt is `failed`, `blocked` (including sources blocked by a failed or
  latched attempt) or whose attempt is `unknown` is presented at most as `stale_verified` with a
  bounded reason (`refresh_attempt_failed | refresh_blocked | refresh_state_unknown`) and the
  attempt time; empty collections of that source are reported as not proving absence. The
  downgrade is carried into the wire response's per-source status and the displayed summary,
  not only into a side field.
- `skipped`, `not_due`, `no_op` preserve the generation's source health; they add no evidence.
- `publication = failed | deferred` is exposed distinctly from refresh failure.
- Missing or invalid manifest → closed failure (no live DB access).

## Authorization and revocation (P1-3)

`authorization.json` is a durable control record, updated only under `publication.lock`:

```json
{
  "version": "jarvis-publication-authorization-v1",
  "installationId": "<uuid>",
  "epoch": 3,
  "state": "enabled | revoked",
  "binding": { "moodle": "<account>", "calendar": { "mode": "bound", "account": "default" }, "gmail": { "mode": "bound", "account": "<id>" } },
  "bindingSetId": "<24 hex derived from binding by the MCP config derivation>",
  "changedAtUnix": 1794500000
}
```

- Only an explicit owner **enable** operation creates a new enabled epoch (`epoch + 1`). Revoke
  sets `state: revoked` in place. Account rebinding = a new enable with the new binding (new
  epoch); every generation and manifest of an older epoch is denied.
- The publisher reads the authorization before work and **checks it again under
  `publication.lock` at commit**: revoked or a changed epoch → no generation commit (the
  attempt may still be recorded for the owner's diagnosis; the reader denies anyway).
- The reader checks on admission: authorization present and valid, `state = enabled`,
  `manifest.epoch = authorization.epoch`, `manifest.installationId` and `bindingSetId` equal, and
  the reader's own `bindingSetId` (from its config) equals the authorization's. Missing, invalid
  or revoked → closed failure. Revocation survives restart and later scheduled refreshes because
  nothing but an owner enable can flip it back.
- **In-flight cutoff:** revocation denies every request admitted after the authorization commit.
  A request admitted earlier may complete. Synchronizing an in-progress response with revocation
  is not provided in v1.
- **Binding** comes from one explicit publication configuration (the authorization record),
  shared by writer and reader. It is not derived from the SDR-1 grant or from the sources a run
  actually attempted: an excluded or skipped provider never changes `bindingSetId`, never widens
  authority, and its old data is presented by its own `lastVerifiedAtUnix`, not as current.
  The writer refuses to publish if its configured accounts differ from the authorization binding.

## Reader admission (P1-4)

- New config `JARVIS_PUBLICATION_ROOT` (absolute), mutually exclusive with `JARVIS_DB_PATH`.
  Pointer mode is opt-in per deployment.
- Per request: authorization + manifest checks (above) → **pin** the named generation (below) →
  reparse-point check of the path → size ≤ bound (reader limit, initially 64 MiB) → `fileSha256`
  (verified once per generation per process and cached by name + volume/file id + size +
  mtime, relying on immutable names in the protected root) → open SQLite read-only from the pinned
  path → schema check by the existing reader → answer → close → unpin.
- **Never fall back** to the live database, to another generation or to a directory scan.
- **Trust boundary:** path and hash checks bind SQLite to the same file only under the stated
  assumptions — protected root, single publisher, immutable unique names, common
  reader/retention guard. If an implementation cannot enforce them, it must not claim that
  binding.

## Retention, pins and interruption on Windows (P2)

- Target: keep 4 generations, plus a byte budget (initially 4 × current size, measured: the
  live database is ~9 MiB). Pinned or current generations may temporarily exceed the target. If
  the budget prevents staging, keep serving the current generation and report
  `publication = failed (budget)`.
- **Pins.** A reader takes `publication.lock` briefly (bounded wait inside the request budget),
  creates `pins\<generation>.<uuid>.pin` (pid + process start time), releases the lock, then
  validates. The reclaimer holds `publication.lock` while it checks current + pins and deletes,
  so check and reclamation are atomic with respect to pinning.
- Reclaim only generations that are neither current nor pinned. A failed Windows delete
  (sharing violation) leaves the candidate for a later cleanup; it never fails the run.
- If an unpinned older generation disappears before the reader pins it, the reader rereads the
  manifest **once** under the same authorization checks; otherwise closed failure.
- An unknown or stale pin (process gone) protects its generation until the recovery procedure
  checks and removes it.
- **Interruption.** Staging files are never named `gen-…` and are never served; recovery deletes
  `.staging-*` and temp manifests. A crash during staging, rename or manifest replace leaves the
  last committed manifest readable (or a bounded unavailable error if its verification fails).
  The staged file and its metadata are flushed before the rename, and the temp manifest before
  the replace. An atomic rename alone is not evidence of power-loss durability; power-loss
  survival is out of scope for v1.

## Failure matrix

| Situation | Writer | Reader |
| --- | --- | --- |
| Normal run | publishes new generation + attempt together | newest data |
| Ordinary stop (post-run ok) | publishes or `unchanged`; attempt `stopped` | data; affected sources downgraded |
| Ownership residue / latch | no publication; attempt `recovery_required` | eligible generation, ages, sources downgraded |
| Writer slot contended | `publication = deferred` | previous generation, `deferred` exposed |
| Copy fails schema/integrity/replay/fingerprint | deletes staging, `publication = failed` | previous generation, `failed` exposed |
| Interrupted after attempt start | attempt stays `started` | after the limit: `refresh_state_unknown` |
| Revoked | no generation commit | closed failure until owner enable |
| Binding changed (owner enable, new epoch) | next clean run publishes | closed failure until then |
| Manifest/authorization missing or corrupt | — | closed failure |
| Disk full during staging | deletes staging; `publication = failed` | previous generation |

## Tests required before merge (reviewer's evidence table)

| Test | Required result |
| --- | --- |
| Cooperating writer tries to write between the stable post-check and snapshot | Write deferred or publication refused; a replay-equal but durable-unequal copy cannot commit. |
| Ordinary failed run vs. recovery stop in the real SDR-1 entry | Eligible copy stays readable, age grows; response shows the correct failed/blocked status; original verification times preserved. |
| Skipped source, no-op, successful refresh with failed publication | No source-health advancement without evidence; a newer attempt cannot give the old generation a new verification time. |
| Old status delivered out of order, interrupt after attempt start, concurrent manifest read | One coherent generation/attempt pair or explicit unknown; no healthy label from a stale status. |
| Revocation before/during publication, next run after restart, binding change | Access stays revoked until explicit enable; old binding and previous epoch stay blocked. |
| Invalid pointer, schema, size, checksum, binding or reparse path; missing file; unsupported sidecars | Bounded unavailable response, no live DB access; reader uses the file it pinned. |
| Reader holds a generation across > 2 rotations; cleanup while a reader binds; Windows sharing failure | Pinned/current data survives; retention retries; serving pointer stays valid. |
| Disk full or interruption during copy, flush, final naming, manifest commit | A partial generation cannot become current; committed data stays readable under verification. |

Plus the Fable F1 scenario: residue in the live DB → MCP worker in pointer mode returns a normal
answer with the old `lastVerifiedAtUnix` and a growing age.

## Rollout

1. Writer: authorization (owner enable), manifest with attempt status, publication under the
   write slot. Reader unchanged. Gives same-disk rollback copies. Low risk.
2. Reader with `JARVIS_PUBLICATION_ROOT` support shipped through the release folder (H1.3).
3. Switch the MCP to the publication root (owner-visible, one config line; rollback = back to
   `JARVIS_DB_PATH`).

## Open questions for review

1. Is the 30-minute task limit + margin an acceptable cutoff for reporting a `started` attempt
   as `unknown`, or should the reader treat any `started` attempt older than the request as
   unknown for the sources it covers?
2. Pin acquisition takes `publication.lock`: acceptable contention with the publisher's short
   commit window, or should pins use a separate retention lock?
3. Hash verification cached per process by file identity: acceptable under the protected-root
   assumption, or re-hash on every request (≈ 9 MiB today)?
