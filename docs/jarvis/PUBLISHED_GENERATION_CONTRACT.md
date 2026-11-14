# Published generation contract (H1.2) — proposal, revision 4

Status: **design only**. No code, no production change. Dangerous class (World State,
reader access): implementation needs Codex review of this revision and of the code.

Revision 2 (2026-11-14) answers `codex-exchange/CODEX_REVIEW_PUBLISHED_GENERATION_01.REVIEW.md`
(reviewed `47c42f5`): stable source view (P1-1), one coherent manifest for generation and
attempt (P1-2), durable revocation epochs (P1-3), validation bound to the opened file (P1-4),
retention and interruption on Windows (P2). The reviewer's synthetic check
`codex-exchange/published-generation-source-check.mjs` reproduces on Windows / Node 22.23.2
(3/3 PASS): an ordinary write between replay and backup yields a replay-equal but
durable-unequal copy; the existing write slot prevents it.

Revision 3 (2026-11-14) answers `CODEX_REVIEW_PUBLISHED_GENERATION_01.REV2.REVIEW.md` (reviewed
`97296c1`): per-source restrictions that survive `no_op`, skipped sources and deferred
publication, with exact attempt identity (P1-1); one admission moment for authorization,
revocation, pinning and deletion, a recoverable root lock, and pin release after a worker is
terminated at the request deadline (P1-2); the reviewer's answers to the three open questions;
final-file verification order and per-source results.

Revision 4 (2026-11-14) answers `CODEX_REVIEW_PUBLISHED_GENERATION_01.REV3.REVIEW.md` (reviewed
`2ee5ca1` + `c3fe93c`): pins are removed only on **exact exit confirmations** from the parent
(P1-1); the publication lock is an **OS named pipe released when its actual holder ends**,
verified on Windows for terminated workers and killed processes (P1-2,
`codex-exchange/PUBLISHED_GENERATION_LOCK_PRIMITIVE_CHECK.md`); the final rename and the manifest
commit happen under one lock hold (P1-3); `verifiedScopes` come from the final copy's checkpoints.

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
  (lock)                    OS named pipe \\.\pipe\jarvis-publication-<installationId>; no lock file
  generations\gen-<unix>-<id8>.sqlite     immutable, publisher-only, unique names
  generations\.staging-<pid>-<processStart>-<uuid>.sqlite   never served; removed only after its owner is gone
  pins\<generation>.<serverInstanceId>.<requestId>.pin       reader pins (admission moment)
```

- All paths are resolved relative to the root's canonical identity. Every component from the
  root down to the file must be a plain directory or regular file: symbolic links, junctions and
  other reparse points are rejected (`lstat` + Windows reparse attribute), on publish and on read.
- Only the publisher (SDR-1 process) creates generations. A generation is never modified after
  it is named. Readers never write inside `generations\`.
- Writable coordination (`pins\`, temp files of `manifest.json`) is separate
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
   - `createVerifiedSnapshot(source=<db>, target=generations\.staging-<pid>-<processStart>-<uuid>.sqlite)`.
3. Still holding the slot, **finalize first, verify the final artifact second**: set journal mode
   `DELETE` on the staged copy, close every handle that could write it, flush the file, and
   confirm there is no `-wal`/`-shm`/`-journal` beside it. Then, on the closed final artifact
   (opened read-only and closed again): `PRAGMA user_version` = supported schema;
   `PRAGMA integrity_check` = `ok`; `verifyReplay(copy)` matched with digest `D`; durable
   fingerprint equals `F` — all under the same stable source view as step 2. Only then compute
   the artifact's own `fileSha256` (it may differ from the source file hash after the backup API;
   the logical identity is `F`).
4. Release the slot. Any mismatch in 2–3 → delete the staging file, outcome
   `publication = failed` with a bounded code; the manifest keeps its generation.
5. **One publication-lock hold for the final step.** Hashing, verification and closing the
   staging file all happen before, outside the lock. Then, holding the publication lock:
   re-read and confirm `authorization.json` (`state = enabled`, same `epoch`, `bindingSetId`) and
   the exact `started` attempt (`installationId`, `epoch`, `bindingSetId`, `seq`); rename the
   staging file to `generations\gen-<unix>-<id8>.sqlite` (same directory, a rename, never a copy);
   commit the manifest that names it; release the lock. Retention also runs only under this lock,
   so it can never observe a final-named generation that the manifest does not yet reference.
   Generation names are unique, so a committed manifest always names a complete file. If the
   holder dies between the rename and the commit, the lock is released by the OS, the previous
   manifest stays valid, and the unreferenced `gen-…` file is an orphan that retention may delete
   (it is neither current nor pinned). If any confirmation fails, the staging file is deleted and
   nothing is renamed. Until its rename the staging file is protected by its owner (see Staging
   ownership).
6. **`verifiedScopes`** of the new generation are taken from the scope checkpoints proven inside
   the final copy under the stable source view (step 3), not from the run's outcome: a scope counts
   as verified only with its checkpoint time and complete-commit identity in that copy.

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

## Manifest: generation, attempts and per-source restrictions (P1-2, revision 3 P1-1)

`manifest.json` is the only pointer and is replaced atomically (write temp in the root, flush,
`rename` with replace) while holding the publication lock:

```json
{
  "version": "jarvis-publication-manifest-v2",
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
    "checkedAtUnix": 1794550000,
    "verifiedScopes": { "moodle": ["courses", "assignments", "…"], "calendar": ["registry", "occurrences"], "gmail": [] }
  },
  "attempt": {
    "seq": 41,
    "startedAtUnix": 1794560000,
    "finishedAtUnix": 1794560090,
    "outcome": "started | completed | no_op | stopped | failed | recovery_required",
    "publication": "published | unchanged | deferred | failed | not_attempted",
    "boundSources": ["moodle", "calendar"],
    "sources": { "moodle": "unknown | verified | failed | blocked | excluded_error | skipped | not_due | not_granted", "calendar": "…", "gmail": "…" }
  },
  "sourceState": {
    "moodle": {
      "restriction": {
        "reason": "refresh_failed | refresh_blocked | refresh_unconfirmed | publication_not_applied | writer_recovery_required",
        "sinceSeq": 40,
        "sinceUnix": 1794555000,
        "scopes": ["assignments", "submissions"]
      }
    },
    "calendar": { "restriction": null },
    "gmail": { "restriction": null }
  },
  "operational": {
    "writerLatch": { "observedAtUnix": 1794561000 },
    "reportingIncomplete": null
  }
}
```

`generation` may be `null` (nothing eligible yet). Bounded enums only; no accounts, paths or
provider content. `boundSources` are the sources bound by the authorization and granted for that
attempt; they are the upper bound of what an attempt can affect while its per-source results are
not yet known.

### Attempt identity (exact, holding the publication lock)

- **Start.** SDR-1 allocates `seq = stored.seq + 1` and commits
  `attempt = { seq, startedAtUnix, outcome: "started", publication: "not_attempted", boundSources,
  sources: all "unknown" }` in one manifest commit, after the grant and `run.lock` checks and
  before any provider or World State work. If the previous attempt is still `started` (its process
  died), the start first converts it: every source of its `boundSources` gets (or keeps) a
  `refresh_unconfirmed` restriction.
- **Finish** is accepted only if (`installationId`, `epoch`, `bindingSetId`, `seq`) equal the stored
  attempt exactly and the stored outcome is `started`. Repeating an identical terminal result for
  the same `seq` is a no-op. A different terminal result for the same `seq`, a finish for a `seq`
  that was never started, or a finish for an older `seq` is rejected
  (`attempt_finish_rejected`) and leaves the manifest unchanged.
- **Start not writable.** If the publication root is enabled and the `started` commit fails
  (lock contention past its bound, write error, authorization mismatch), SDR-1 **does not contact
  providers**: the run ends `stopped` with `publication_status_unwritable` in its receipt. A run
  that the reader cannot see is never started.
- **Latch before grant/lock.** SDR-1 returns `blocked_recovery_required` before the grant and
  `run.lock` checks (`sdr1-supervised-refresh.js:247-265`) and must keep doing so without any
  provider access. In enabled mode it additionally records an **operational observation**
  `operational.writerLatch = { observedAtUnix }` holding the publication lock. It allocates no `seq`,
  never finishes or rewrites another attempt, and sets a `writer_recovery_required` restriction on
  every bound source. The observation is cleared only by the first attempt that finishes
  `completed` or `no_op` after the latch is gone. If the observation itself cannot be written, the
  only guarantee is the previous one: existing restrictions stay and the data age keeps growing;
  the SDR-1 receipt records `latch_observation_unwritable`.

### Per-source restriction (one open restriction per source in v1)

- A source's restriction is **added or kept** when its result in a finished attempt is `failed`,
  `blocked` or `excluded_error` (`refresh_failed`, `refresh_blocked`), when the attempt is
  `started`/unfinished (`refresh_unconfirmed`, for every bound source whose result is unknown),
  when the writer latch is observed (`writer_recovery_required`), or when the source was
  `verified` in the live World State but the publication was `deferred` or `failed`
  (`publication_not_applied`).
- `skipped`, `not_due`, `not_granted` and a whole-attempt `no_op` **keep** an existing restriction
  and add nothing. A newer attempt can widen `scopes` but never narrow them without new evidence.
- A restriction is **lifted for one source only** by a manifest commit that publishes a new
  generation whose `verifiedScopes` for that source contain a new verification of **every scope**
  in the restriction (verified at a time after `sinceUnix`). Other sources' restrictions stay.
  No other event lifts it. If the publication fails or is deferred, the restriction and the old
  generation's verification times stay.
- The success of a whole run is never transferred to a source: per-source results come from the
  coordinator's per-source outcomes. `excluded_error` (a source excluded before contact because
  of an error, e.g. `moodle_preflight_http_error`) is distinct from `skipped` (not due or not
  attempted by design) and from `not_granted` (outside the grant).

### Reader semantics (only ever downgrade)

- Data age and `lastVerifiedAtUnix` per source come from the generation, never from an attempt.
- A source with a restriction is presented at most as `stale_verified` — or stays `unknown` /
  `expired` if the existing freshness policy already says so (a restriction never makes a state
  less strict) — with a bounded reason equal to the restriction's `reason`, its `sinceUnix`, and a
  separate field saying why newer data is not shown (`newer_data_not_published | refresh_failed |
  refresh_unconfirmed | writer_recovery_required`). Empty collections of that source never prove
  absence. The downgrade is carried into the wire response's per-source status and the displayed
  summary, not only into a side field.
- An attempt still `started`: its outcome is unknown immediately. Before 30 min + 5 min margin
  after `startedAtUnix` the label is "attempt started, result not yet confirmed"; afterwards
  "result unknown, time limit passed". Waiting never improves the data status. An unknown or
  contradictory clock (future `startedAtUnix`, `finishedAtUnix < startedAtUnix`) → `unknown`.
- `operational.reportingIncomplete` set → every bound source `refresh_state_unknown`.
- Missing or invalid manifest → closed failure (no live DB access).

## Authorization and revocation (P1-3)

`authorization.json` is a durable control record, updated only while holding the publication lock:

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
  the publication lock at commit**: revoked or a changed epoch → no generation commit (the
  attempt may still be recorded for the owner's diagnosis; the reader denies anyway).
- The reader checks on admission: authorization present and valid, `state = enabled`,
  `manifest.epoch = authorization.epoch`, `manifest.installationId` and `bindingSetId` equal, and
  the reader's own `bindingSetId` (from its config) equals the authorization's. Missing, invalid
  or revoked → closed failure. Revocation survives restart and later scheduled refreshes because
  nothing but an owner enable can flip it back.
- **In-flight cutoff:** the admission moment is the **pin write** while holding the publication lock (see
  Reader admission). A revocation or epoch change committed under the lock before the pin denies
  the request; a request pinned earlier may complete. Synchronizing an in-progress response with
  revocation is not provided in v1.
- The SDR-1 grant governs new provider access only. Access to published data is governed by this
  authorization alone; switching the MCP back to live mode is a separate owner decision.
- **Binding** comes from one explicit publication configuration (the authorization record),
  shared by writer and reader. It is not derived from the SDR-1 grant or from the sources a run
  actually attempted: an excluded or skipped provider never changes `bindingSetId`, never widens
  authority, and its old data is presented by its own `lastVerifiedAtUnix`, not as current.
  The writer refuses to publish if its configured accounts differ from the authorization binding.

## Reader admission (P1-4, revision 3 P1-2)

New config `JARVIS_PUBLICATION_ROOT` (absolute), mutually exclusive with `JARVIS_DB_PATH`.
Pointer mode is opt-in per deployment.

### One admission moment

All of the following happen inside the request worker, in this order:

1. **Holding the publication lock** (bounded wait, below): read and validate `authorization.json` and
   `manifest.json`; check `state = enabled`, equal `installationId`, `epoch`, `bindingSetId`, and
   the reader's own `bindingSetId`; select exactly `manifest.generation.name`; **write the pin**
   `pins\<generation>.<serverInstanceId>.<requestId>.pin`. Release the lock. The pin write is
   the admission moment for revocation, epoch change and deletion.
2. **Outside the lock:** reparse-point check of every path component; size ≤ 64 MiB; streaming
   SHA-256 of the pinned file equals `fileSha256` (every admission, no cache in v1; measured
   ≈ 9 MiB today, bounded by the request deadline); open SQLite read-only from the pinned path;
   schema check by the existing reader; build the answer; **close SQLite**.
3. **Holding the publication lock:** remove the own pin. Release the lock. Then post the result.

Publication commits, revocation, epoch changes and deletion use the same lock. The lock is held
only for metadata reads/writes and the deletion of one bounded batch; hashing, SQLite, backup and
directory scans never run under it. If the generation file is missing in step 2 the reader
releases its pin and repeats step 1 **once**; it never selects a file by directory scan.

### Pin lifecycle: removal only on exact exit confirmations (revision 4 P1-1)

The MCP parent server must not import `node:fs` (conformance G10/G12), so it never touches pins.
It holds only in-memory facts:

- `serverInstanceId`: random per server process start; `requestId`: unique per request, never
  reused within a `serverInstanceId`; both are written into the pin name.
- **Exit confirmations**: when a worker's `exit` event fires — on every settle path: normal
  result, client cancel, deadline `terminate()`, worker error — the parent records
  `{serverInstanceId, requestId}` as *exited*. A result message, a call to `terminate()` or the
  absence of an id from an earlier list is **not** a confirmation; only `exit` is. The current
  server handles `exit` separately from the result (`academic-refresh-server.js:464-520`); the
  implementation must record the confirmation on all paths, including after a result was
  already delivered.
- The parent passes the current set of confirmed exits whose cleanup is not yet confirmed to each
  new worker (`workerData`). A worker, holding the publication lock, removes a pin of its own
  `serverInstanceId` **only if** that pin's `requestId` is in the confirmed-exit set, and reports
  back which ids it removed or found already absent. The parent drops an entry only on that report.
  A stale set merely delays cleanup; it can never authorize removing a live pin (a request that
  started after the snapshot is not in the confirmed set).
- The queue is bounded (256 entries). When it is full the parent stops admitting new requests
  (`pin_cleanup_backlog`, bounded unavailable) until reports drain it; no entry is ever dropped
  by age. A lost report (the cleaning worker itself terminated) leaves the entry; the next worker
  repeats the idempotent cleanup and reports the pin as absent.
- In the normal path the worker removes its **own** pin after closing SQLite and before posting
  its result; no confirmation is needed for the own pin.
- Verified on Windows (lock check, run 2): a worker terminated while holding an open read-only
  `DatabaseSync` releases the database file — rename and delete succeed after `terminate()`, and
  fail with `EBUSY` while it is open. A sharing violation on delete therefore only delays rotation;
  pin safety comes from the protocol.
- Pins of another `serverInstanceId` (a previous server process) are removed only after that
  process is proven gone. MCP workers can only test pid existence (`process.kill(pid, 0)`); an
  existing pid counts as alive (conservative). The exact pid + process-start-time check is done by
  SDR-1 and by the owner recovery script.

### Bounded waits and codes

Lock wait inside the request budget: at most 500 ms of polling, then `publication_lock_contended`
(bounded unavailable answer). There is no lock recovery step: the OS releases the pipe when its
holder ends. Any acquisition error other than "held" fails closed (`publication_lock_unavailable`).

### Trust boundary

Path and hash checks bind SQLite to the same file only under the stated assumptions —
protected root, single publisher, immutable unique names, the common lock for admission and
deletion. If an implementation cannot enforce them, it must not claim that binding.

## Retention, lock and interruption on Windows (P2, revision 3 P1-2)

- Target: keep 4 generations, plus a byte budget (initially 4 × current size; the live database
  is ~9 MiB). Pinned or current generations may temporarily exceed the target. If the budget
  prevents staging, keep serving the current generation and report `publication = failed (budget)`.
- Reclaim only generations that are neither current nor pinned, holding the publication lock, one
  bounded batch per lock hold. A failed Windows delete (sharing violation) leaves the candidate
  for a later pass; it never fails the run.

### Publication lock: OS named pipe (revision 4 P1-2)

- The lock is the named pipe `\\.\pipe\jarvis-publication-<installationId>`. Acquire = create
  the first (only) pipe instance; held = creation fails. Node: `net.createServer().listen(name)`,
  where `EADDRINUSE` and `EBUSY` both mean held (a .NET holder surfaces as `EBUSY`). PowerShell owner
  scripts: `System.IO.Pipes.NamedPipeServerStream(name, In, 1)`. The server never reads: every
  incoming connection is destroyed immediately. Release = close the server.
- **The actual holder** is whoever runs the critical section: the MCP request worker, the SDR-1
  process, or the owner's PowerShell script (enable, revoke, recovery). The OS releases the pipe
  when that holder ends — verified for a worker terminated by `worker.terminate()` inside a
  synchronous loop and while idle, for a killed process, and for a PowerShell holder, 50/50 cycles
  (`PUBLISHED_GENERATION_LOCK_PRIMITIVE_CHECK.md`). There is therefore no owner record, no lock file,
  no age rule and no recoverer; two recoverers cannot race because nothing is recovered.
- **After every acquisition** the holder validates `authorization.json` and `manifest.json`
  (parse, exact keys, epochs, hashes of the referenced generation's metadata) before acting, and
  deletes temp manifests left by a dead holder (temps are only written while holding the lock, so
  any temp seen at acquisition belongs to a holder that ended). A failed validation →
  `publication_metadata_invalid`: no admission, no publication; owner recovery restores the last
  valid manifest from the generation set (`gen-…` files plus their recorded hashes).
- Crash points: after acquisition before any write (nothing to repair); after the temp manifest
  write before its rename (temp removed by the next holder); after the generation rename before
  the manifest commit (orphan `gen-…`, previous manifest valid); after the manifest rename (new
  manifest valid). In every case the OS has already released the lock.
- Fallback: an exclusive-share file handle (`UV_FS_O_EXLOCK`) passed the same tests but depends on
  a libuv constant that Node 22 does not export (`0x10000000`); it is not used in v1.
- Residual risk: a local process of the same user could squat the pipe name and deny service; it
  cannot gain access through it.

### Staging ownership

- **Staging** files carry their owner in the name (`.staging-<pid>-<processStart>-<uuid>.sqlite`).
  Recovery deletes a staging file only after proving its owner process is gone; a live writer's
  staging is never removed.
- **Interruption.** Staging files are never named `gen-…` and are never served. A crash during
  staging, rename or manifest replace leaves the last committed manifest readable (or a bounded
  unavailable error if its verification fails). The staged file and its metadata are flushed
  before the rename, and the temp manifest before the replace. An atomic rename alone is not
  evidence of power-loss durability; power-loss survival is out of scope for v1.

## Failure matrix

| Situation | Writer | Reader |
| --- | --- | --- |
| Normal run | publishes new generation + attempt together; lifts restrictions of re-verified scopes | newest data |
| Moodle failed, then `no_op` / Moodle skipped | restriction kept, no new copy | Moodle `stale_verified` with `refresh_failed`, old verification time |
| Source verified live, publication deferred | restriction `publication_not_applied` | old data, "newer data not published" |
| Latch present before grant/lock | no `seq`; `operational.writerLatch`; restrictions on bound sources | eligible generation, `writer_recovery_required` |
| `started` not writable | run `stopped`, no provider access | unchanged; previous restrictions stay |
| Ordinary stop (post-run ok) | publishes or `unchanged`; attempt `stopped` | data; affected sources downgraded |
| Ownership residue / latch | no publication; attempt `recovery_required` | eligible generation, ages, sources downgraded |
| Writer slot contended | `publication = deferred` | previous generation, `deferred` exposed |
| Copy fails schema/integrity/replay/fingerprint | deletes staging, `publication = failed` | previous generation, `failed` exposed |
| Interrupted after attempt start | attempt stays `started`; next start converts it to `refresh_unconfirmed` | unknown immediately; label changes after 35 min |
| Worker terminated at the deadline with the copy open | — | pin kept until worker exit confirmed, then reclaimed |
| Lock holder crashed (worker terminated, process killed) | OS releases the pipe; next holder validates metadata | normal admission after validation |
| Holder died between generation rename and manifest commit | orphan `gen-…`, previous manifest valid | previous generation |
| Revoked | no generation commit | closed failure until owner enable |
| Binding changed (owner enable, new epoch) | next clean run publishes | closed failure until then |
| Manifest/authorization missing or corrupt | — | closed failure |
| Disk full during staging | deletes staging; `publication = failed` | previous generation |

## Tests required before merge (reviewer's evidence tables, revisions 2 and 3)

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
| One generation: Moodle failed → `no_op`; failed → Moodle skipped; failed → unconfirmed finish; verified live → `publication_deferred` | Restriction stays in every case while no confirmation is published; reader shows `stale_verified` (or stricter) with the reason and why newer data is not shown. |
| Then a new published generation re-verifies Moodle's restricted scopes only | Moodle restriction lifted; Calendar restriction (if any) stays; verification times come from the new copy. |
| Two conflicting finishes with the same `seq`; finish for a never-started `seq`; identical repeated finish | Conflict and unknown `seq` rejected (`attempt_finish_rejected`), manifest unchanged; identical repeat is a no-op. |
| Latch already present when SDR-1 starts | No provider access, no `seq`, `operational.writerLatch` recorded, bound sources `writer_recovery_required`; cleared only by a later clean finish. |
| `started` commit fails in enabled mode | No provider access; run `stopped` with `publication_status_unwritable`. |
| Revocation or epoch change committed immediately before the pin | Request denied; no pin left behind. |
| Holder ends while holding the pipe lock: worker terminated under the lock while the server lives; process killed; PowerShell holder exits (after acquisition, after temp manifest, after generation rename, after manifest rename) | The pipe is free immediately; the next holder validates metadata before admission or revocation; the published generation stays intact and readable when its integrity and the authorization hold; never two holders. |
| Worker terminated at the deadline with SQLite open; next request; next rotation | Pin stays while the worker has not confirmed exit; reclaimed after exit; rotation then deletes or retries on sharing violation; no served generation lost. |
| Validation/read continues while a deletion is attempted | Pinned generation not deleted; deletion skipped or retried. |
| Live staging preparation vs. a concurrent recovery pass | Staging of a live owner never removed; orphaned staging removed only after the owner is proven gone. |
| Final artifact verified only after `DELETE` mode and closed handles | A copy with sidecars or a mismatch of `F`/`D` after finalization is never named or committed. |
| Request A started before request B; B pins the generation before A is admitted | A keeps B's pin (B is not in A's confirmed-exit set); after B's `exit` the next worker removes exactly B's pin and reports it. |
| Client cancels with SQLite open; normal result posted before `exit`; the cleanup report is lost | Pin stays until the confirmed exit; cleanup is repeated idempotently; every report refers to the same `requestId`. |
| Confirmed-exit queue full | New requests get `pin_cleanup_backlog`; no entry dropped by age. |
| Rotation runs right after the final rename, before the manifest commit; holder killed between the two | Impossible while the holder lives (same lock hold); after the kill the previous manifest is valid and the orphan `gen-…` may be deleted. |
| Live verified, post-check passes, the published copy carries an older checkpoint for at least one restricted scope | Restriction stays; lifted only when every restricted scope is verified inside the final copy. |
| `started` manifest read by a request before any result | Affected sources already downgraded on that first read; `sources` values are `unknown` at start. |
| Latch observation cannot be written | No provider access; the reader keeps showing the previous restrictions and a growing age; the SDR-1 receipt records `latch_observation_unwritable`. |

Plus the Fable F1 scenario: residue in the live DB → MCP worker in pointer mode returns a normal
answer with the old `lastVerifiedAtUnix` and a growing age.

## Rollout

1. Writer: authorization (owner enable), manifest with attempt status, publication under the
   write slot. Reader unchanged. Gives same-disk rollback copies. Low risk.
2. Reader with `JARVIS_PUBLICATION_ROOT` support shipped through the release folder (H1.3).
3. Switch the MCP to the publication root (owner-visible, one config line; rollback = back to
   `JARVIS_DB_PATH`).

## Resolved questions (reviewer's answers, revision 2 review)

1. **Unknown threshold.** An unfinished `started` attempt is unknown immediately; the 30 min +
   margin only changes the label. Sources affected are bounded by `boundSources` until known.
2. **One lock** for admission, revocation, publication and deletion in v1; contention is measured
   in the MCP window; long work stays outside the lock.
3. **Hash.** Streaming SHA-256 on every admission under the pin, size-limited, within the request
   deadline; no cache in v1 (a per-request worker gains nothing). A cache, if ever needed, lives in
   the long-lived server keyed by expected SHA, root, epoch, name and verified file identity, and
   access/path/pin/sidecar checks still run on every admission.

## Open questions for review

1. Is the bounded confirmed-exit queue with `pin_cleanup_backlog` on overflow acceptable, or
   should overflow keep admitting and only delay retention?
2. Should the server keep an instance-liveness pipe (`jarvis-mcp-instance-<serverInstanceId>`,
   held by the parent through `node:net`, no file access) so that pins of a dead previous server
   can be cleared without the pid heuristic?
