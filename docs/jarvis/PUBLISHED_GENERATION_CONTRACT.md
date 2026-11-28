# Published generation contract (H1.2) — revision 12 (activation package)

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

Revision 5 (2026-11-17) answers `CODEX_REVIEW_PUBLISHED_GENERATION_01.REV4.REVIEW.md` (reviewed
`59d53b9`): pin slots are **reserved before a reading worker starts** and a **cleanup-only worker**
keeps the cleanup path alive when every slot is taken (P1-1); the lock name is derived from the
canonical root alone and every participant uses one shared helper with fixed pipe settings, proven
mutually exclusive between Node and PowerShell in both directions, at simultaneous start and on
cancellation (offline prototype, `codex-exchange/published-generation-prototype/RESULTS.md`);
invalid metadata is **never restored from the generation set**: recovery is an explicit owner reset
followed by a new verified publication (P1-2). The instance-liveness pipe is deferred.

Revision 6 (2026-11-17) follows `CODEX_REVIEW_PUBLISHED_GENERATION_01.REV5.REVIEW.md` (accepted for
the synthetic-SQLite prototype) and records what that prototype established
(`codex-exchange/published-generation-prototype/SQLITE_PROTOTYPE_RESULTS.md`): pins are named by
`serverInstanceId` + `requestId` only, so cleanup checks an exact path and never lists a directory;
one absolute request deadline covers cleanup, worker start, lock, SHA-256 and SQLite; the reset
writes authorization then manifest in one hold; a supported root path format (printable ASCII) and
an IPC name check before `listen`; retention keeps no unreferenced copies; a source is as fresh as
its oldest scope; the SMB / instance-creator boundary becomes an **activation condition**.

Revision 7 (2026-11-17) follows `CODEX_REVIEW_PUBLISHED_GENERATION_01.REV6.REVIEW.md` and is the
offline integration into the real MCP worker and the SDR-1 entry (`jarvis-core/src/publication/`).
It fixes the three REV6 P1s: restrictions carry a **per-scope watermark** over the canonical scope
set, so an older check never lifts a restriction advanced by a newer failure and a missing scope
always keeps it; retention requires **complete and valid pin evidence** and an interrupted pin write
never reports its pin as clear; the single-flight cleanup can no longer be pinned by a failed worker
start. Production activation stays a separate decision; the default read source is unchanged.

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
  (lock)                    OS named pipe \\.\pipe\jarvis-publication-<hash of the canonical root>; no lock file
  generations\gen-<unix>-<id8>.sqlite     immutable, publisher-only, unique names
  generations\.staging-<pid>-<processStart>-<uuid>.sqlite   never served; removed only after its owner is gone
  pins\<serverInstanceId>.<requestId>.pin   reader pins (admission moment); content = the pinned generation name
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
- **Per-scope watermarks (revision 7, REV6 P1-1).** A restriction is
  `{ reason, sinceUnix, scopes: { <scope>: { afterUnix } } }`. `sinceUnix` is only the displayed
  start (the earliest). The scopes come from the **canonical configuration** of the source, never
  from what a copy happens to contain: the scopes the standard summary's freshness policy and SDR-1
  actually schedule (Moodle: the eight `ACADEMIC_FRESHNESS_POLICY` scopes; Calendar: registry and
  occurrences; Gmail: academic mail receipts). Moodle grades (`active_grade_items`) are not
  scheduled by SDR-1 and are not part of the set (revision 8); any separate grade read keeps its
  own access/freshness contract. A failure restricts the scopes it is known to cover (the plan's
  due scopes for that source); unknown coverage restricts the whole canonical set. A new failure of a scope advances that scope's
  `afterUnix` to the failure time; scopes keep their own thresholds.
- A scope is **lifted** only by evidence in the final copy of a commit that also renames that copy
  (or is byte-identical to the current one): the latest `scope_commit` of exactly that source type,
  bound account and scope is `complete_scope`, its run is the projection's `last_complete_run_id`
  with status `verified`, and its `committed_at` is **strictly after** `afterUnix`. Equal seconds do
  not prove order and keep the scope. A missing scope keeps it whatever the age of the others. The
  restriction disappears when no scope remains. Failures of the same attempt are applied before
  lifts. A failed, blocked or excluded source is never lifted in that attempt; another source's
  success never lifts it. **Revision 10:** the evidence is writer-independent, so a commit with a
  final copy may lift **every bound source of the authorization**, including a bound source that
  is not part of the attempt (e.g. Gmail, updated by its own stage/promotion path while SDR-1 is
  granted Moodle and Calendar only); a source outside the attempt never receives a new restriction
  from it. No other event lifts it. If the publication fails or is deferred, the
  restriction and the old generation stay.
- The success of a whole run is never transferred to a source: per-source results come from the
  coordinator's per-source outcomes. `excluded_error` (a source excluded before contact because
  of an error, e.g. `moodle_preflight_http_error`) is distinct from `skipped` (not due or not
  attempted by design) and from `not_granted` (outside the grant).

### Reader semantics (only ever downgrade)

- Data age and `lastVerifiedAtUnix` per source come from the generation, never from an attempt:
  the reader runs the **existing freshness policy** (required and optional scopes) on the pinned
  copy and keeps its dates and ages unchanged (revision 8). The publication never computes a more
  confident age of its own; a missing required scope is handled by that policy and, separately,
  keeps the restriction with its own reason.
- **MCP overlay (revision 7).** The reader builds the response with the unchanged live read path on
  the pinned copy, then applies the restriction (or an unfinished attempt) only as a downgrade:
  `fresh_verified` → `stale_verified`, freshness `fresh` → `stale`; `expired`, `unknown`,
  `incomplete`, `uninitialized`, timestamps and ages are kept. The source gets a limitation code and
  a warning (`publication_refresh_failed | publication_refresh_blocked |
  publication_refresh_unconfirmed | publication_not_applied | publication_reset`), coverage is
  recomputed with the core's rule (it can only narrow), `absenceClaimAllowed` and
  `globalAbsenceClaimAllowed` stay `false`. The tool's text content is the same object.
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
   `pins\<serverInstanceId>.<requestId>.pin` (create-new, content = that generation name). Release
   the lock. The pin write is the admission moment for revocation, epoch change and deletion. With
   `generation: null` no pin is written and every source is answered `unknown`.
2. **Outside the lock:** reparse-point check of every path component; size ≤ 64 MiB; streaming
   SHA-256 of the pinned file equals `fileSha256` (every admission, no cache in v1; measured
   ≈ 9 MiB today, bounded by the request deadline); open SQLite read-only from the pinned path;
   schema check by the existing reader; build the answer; **close SQLite**.
3. **Holding the publication lock:** remove the own pin. Release the lock. Then post the result.

Publication commits, revocation, epoch changes and deletion use the same lock. The lock is held
only for metadata reads/writes and the deletion of one bounded batch; hashing, SQLite, backup and
directory scans never run under it. If the generation file is missing in step 2 the reader
releases its pin and repeats step 1 **once** with the same `requestId`; it never selects a file by
directory scan.

**One absolute deadline.** The parent fixes `deadlineAtMs` when the request arrives (today's MCP
contract: 15 s, `academic-refresh-server.js:59-83`). Waiting for a cleanup worker, starting the
reading worker, every lock wait (`min(500 ms, remaining)`), the SHA-256 loop (checked per 1 MiB
chunk), SQLite and the own-pin removal all use that same deadline; the parent terminates the worker
at it and ignores any result that arrives later. A request cancelled while waiting for a cleanup
holds no slot. If the worker constructor throws, the reserved slot is released at once (no worker,
no pin).

### Pin lifecycle: removal only on exact exit confirmations (revision 4 P1-1)

The MCP parent server must not import `node:fs` (conformance G10/G12), so it never touches pins.
It holds only in-memory facts:

- `serverInstanceId`: random per server process start; `requestId`: unique per request, never
  reused within a `serverInstanceId`; the pin name is exactly `<serverInstanceId>.<requestId>.pin`.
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
- **Exact-path cleanup, no listing.** Because the pin name carries no generation, the worker deletes
  `pins\<serverInstanceId>.<requestId>.pin` directly: success → `removed`, "not found" → `absent`,
  any other error → nothing reported (the entry stays). At most **64 deletions per lock hold**;
  the rest is reported as deferred and continues in the next hold (the next request or cleanup).
  No directory listing is needed, so no partial scan can ever be read as absence.
- In the normal path the worker removes its **own** pin after closing SQLite, then reports
  `own_pin_clear`, then posts its result. A worker that never wrote a pin (lock contended,
  denied before the pin) also reports `own_pin_clear`.

#### Slots and the cleanup path when every slot is taken (revision 5 P1-1)

- **Hard bound: 256 slots** = live reading workers + confirmed exits not yet cleaned. The parent
  **reserves a slot before starting a reading worker** (for the pin it may leave). On that worker's
  `exit`: if it reported `own_pin_clear`, the slot is freed; otherwise the reservation turns into a
  confirmed-exit entry with the same slot. Simultaneous exits therefore never push the total above
  256, and ordinary successful requests never create entries.
- **Full means only "no new pin".** When no slot is free the parent does not start a reading
  worker. It starts **one cleanup-only worker** (single-flight: concurrent requests wait for the same
  one; no queue of cleanup tasks). That worker gets the exact confirmed-exit set, opens no SQLite,
  admits nobody and writes no pin; it takes the publication lock with the bounded wait, applies the
  rules above, reports, releases and exits. The waiting request re-checks for a free slot within its
  own deadline; if there is still none it answers `pin_cleanup_backlog` (bounded unavailable).
- Lock busy → the cleanup worker reports nothing and exits; the next request starts a new one.
  A lost report (the cleanup worker terminated after deleting) leaves the entries; the repeat finds
  the pins gone and reports them absent. No entry is ever dropped by age.
- Reading workers still clean the confirmed set opportunistically in their first lock hold.
- Prototype evidence (`published-generation-prototype/pin-ledger-test.mjs`, real workers, real pin
  files, the real lock helper): 256/256 entries with zero live workers → one cleanup worker
  removed 256 pins, created none, the request was admitted; 250 entries + 6 live readers exiting
  together while a request arrives → maximum 256, all cleaned; lost report, busy lock (5 requests,
  one cleanup worker), already-removed pins, a foreign instance's pin (kept) and a failed listing
  (nothing reported absent; revision 4 naming, since replaced by exact-path cleanup) behave as above; 200 sequential + 50 concurrent ordinary requests left
  0 entries and 0 pins.
- Verified on Windows (lock check, run 2): a worker terminated while holding an open read-only
  `DatabaseSync` releases the database file — rename and delete succeed after `terminate()`, and
  fail with `EBUSY` while it is open. A sharing violation on delete therefore only delays rotation;
  pin safety comes from the protocol.
- Pins of another `serverInstanceId` (a previous server process) are removed only after that
  process is proven gone. MCP workers can only test pid existence (`process.kill(pid, 0)`); an
  existing pid counts as alive (conservative). The exact pid + process-start-time check is done by
  SDR-1 and by the owner recovery script. Any ambiguity keeps the pin; the cost is delayed rotation
  (and possibly a manual cleanup), measured by the actual backlog. No instance-liveness pipe in v1.

### Bounded waits and codes

Lock wait inside the request budget: at most 500 ms of polling, then `publication_lock_contended`
(bounded unavailable answer). There is no lock recovery step: the OS releases the pipe when its
holder ends. Any acquisition error other than "held" (see the lock section for the exact codes)
fails closed (`publication_lock_unavailable`).

### Trust boundary

Path and hash checks bind SQLite to the same file only under the stated assumptions —
protected root, single publisher, immutable unique names, the common lock for admission and
deletion. If an implementation cannot enforce them, it must not claim that binding.

## Retention, lock and interruption on Windows (P2, revision 3 P1-2)

- Keep only the current generation and pinned generations. Unreferenced copies are not kept as
  "rollback copies": nothing may ever select an unreferenced file (Metadata recovery), so they have
  no use. A byte budget (initially 4 × current size; the live database is ~9 MiB) bounds staging;
  pinned generations may temporarily exceed it. If the budget prevents staging, keep serving the
  current generation and report `publication = failed (budget)`.
- Reclaim only generations that are neither current nor pinned, holding the publication lock, at
  most 4 per lock hold. Pinned names are read from the pin files' content; if any pin cannot be
  read the pass deletes nothing. A failed Windows delete (sharing violation) leaves the candidate
  for a later pass; it never fails the run.

### Publication lock: OS named pipe (revision 4 P1-2, revision 5)

- **Name from the root only.** `\\.\pipe\jarvis-publication-<h>`, where `h` = first 32 hex of
  `SHA-256("jarvis-publication-lock-v1\n" + C)` and `C` = the final path of the root directory
  (`GetFinalPathNameByHandle`; Node `fs.realpathSync.native`; PowerShell through the helper's
  P/Invoke), upper-cased invariantly. Every component of the path as given and of its final form must
  be a plain directory (a junction or symlink → `publication_root_reparse_or_not_directory`). The
  name never depends on `authorization.json` or `manifest.json`, so every participant of one root
  computes it before reading anything, across bootstrap, revoke, re-enable, reset and epoch changes;
  two participants can never get different names from different metadata snapshots. A root that
  cannot be canonicalized fails closed. **Supported format:** the final path must be a local drive
  path of printable ASCII (`^[A-Za-z]:\\[ -~]*$`), so Node's `toUpperCase()` and .NET's
  `ToUpperInvariant()` give the same key; anything else → `publication_root_unsupported_format`
  (the owner chooses an ASCII root). Both helpers check the IPC name against
  `jarvis-publication-[0-9a-f]{32}` before creating the pipe (`publication_lock_name_invalid`). Prototype: the root given as is, upper case, lower case,
  with a trailing backslash and as its 8.3 short name gave one name in Node, PowerShell 5.1 and 7; a
  junction to the root was rejected by both.
- **One shared helper per runtime, fixed settings** (`published-generation-prototype/
  publication-lock.mjs`, `PublicationLock.psm1`). Acquire = create the first pipe instance; held =
  creation fails.
  - Node: `net.createServer().listen(path)` (libuv creates the first instance with
    `FILE_FLAG_FIRST_PIPE_INSTANCE`). Held = `EADDRINUSE` (Node holder) or `EBUSY` (PowerShell holder).
  - PowerShell 5.1 / 7: `NamedPipeServerStream(name, In, 1, Byte, None)`. Held =
    `UnauthorizedAccessException` (Node holder: instance-count mismatch) or `IOException` with
    `ERROR_PIPE_BUSY` (PowerShell holder). **`maxNumberOfServerInstances = 1` is mandatory**: in the
    prototype a PowerShell call with 254 instances *created a second instance* of a pipe a Node
    holder owned. Code outside the helpers must never create this pipe.
  - Entry only after `listening`; a listen that succeeds after the deadline is closed at once and
    the caller does not enter. `release()` resolves only after `server.close()` has completed
    (PowerShell: `Dispose()`); a confirmation of exit or a report is sent only after it.
  - Every incoming connection is destroyed immediately; the pipe never reads or writes data and
    accepts no commands.
- **The actual holder** is whoever runs the critical section: the MCP request worker, the SDR-1
  process, or the owner's PowerShell script (enable, revoke, recovery). The OS releases the pipe
  when that holder ends — verified for a worker terminated by `worker.terminate()` inside a
  synchronous loop and while idle (50/50 cycles), and for a killed process
  (`PUBLISHED_GENERATION_LOCK_PRIMITIVE_CHECK.md`); in revision 5 for every holder kind including
  PowerShell, released normally and killed (below). There is therefore no owner record, no lock file,
  no age rule and no recoverer; two recoverers cannot race because nothing is recovered.
- **Mutual exclusion, prototype evidence** (`lock-exclusion-test.mjs`, exit code 0 only if every
  assertion holds): every holder × contender pair of {Node process, Node worker, PowerShell 5.1,
  PowerShell 7}, ended by normal close/`Dispose()` and by kill/`terminate()` (32 cases): a 300 ms
  contender got `contended`, a long contender stayed blocked while the holder lived and entered only
  after it ended (after a kill it found the dead holder's marker, proving no cleanup ran first);
  simultaneous start of 2 Node processes, 2 Node workers, 2 PowerShell 5.1 and 1 PowerShell 7,
  25 entries each, 3 rounds: 175/175 entries per round, shared counter equal, 0 overlaps detected by
  an exclusive-create marker; a contender of each kind cancelled while waiting changed nothing;
  late listen closed without entry; 200/200 immediate re-acquisitions after `release()`.
- **Access boundary (measured scope).** The prototype measures the mutual-exclusion semantics of the
  regular local participants. The pipe carries no application data and accepts no commands. A
  connection through the SMB loopback path (`\\127.0.0.1\pipe\…`, `LanmanServer` running)
  succeeded under the tested account and was destroyed at once; external reachability, other
  accounts and the effective DACL were **not** measured, and the existence of the pipe is
  observable. Connecting and creating a server instance are separate rights in Windows: the
  `maxNumberOfServerInstances = 1` setting proves compatibility of the regular participants in the
  tested configurations, it does not limit a Node holder, and the negative control shows that
  exclusivity also depends on who may create instances.
- **Activation condition (production enable).** Publication mode is switched on only after the owner
  has confirmed, on the target laptop: (1) the inbound SMB boundary that actually applies to the used
  network profiles/interfaces (or that the SMB server is not reachable from outside), (2) that every
  regular participant runs locally under the approved account, and (3) who may create instances of
  the pipe name, from the pipe's security descriptor read with `GetSecurityInfo` (not
  `Directory.GetAccessControl`, which failed). If the boundary cannot be confirmed, publication mode
  stays off. If SMB must stay reachable from outside on the same host, a supported primitive with an
  IPC-level restriction is chosen instead, or the lock choice is reopened. Any check beyond this
  machine is agreed separately. No native helper is added only for architectural purity.
- **After every acquisition** the holder validates `authorization.json` and `manifest.json`
  (parse, exact keys, epochs, hashes of the referenced generation's metadata) before acting, and
  deletes temp manifests left by a dead holder (temps are only written while holding the lock, so
  any temp seen at acquisition belongs to a holder that ended). A failed validation →
  `publication_metadata_invalid`: no admission, no publication, no retention (see Metadata
  recovery).

### Metadata recovery (revision 5 P1-2)

- Nothing selects a generation by scanning `generations\`. A correct `fileSha256` proves only that
  bytes match; an orphan left between the final rename and a manifest commit looks exactly like a
  generation that was once published, and SQLite plus a hash cannot restore the epoch, `seq` or
  restrictions. File names and hashes may verify an artifact chosen by a valid manifest, never prove
  that it was admitted.
- Invalid or missing `manifest.json` or `authorization.json` → closed failure for readers and the
  writer; retention stops (pins and files stay); only temp manifests of a dead holder are removed.
- **v1 recovery = explicit owner reset, then a new verified publication.** Enable and reset write
  **`authorization.json` first, then `manifest.json` of the same epoch, in one lock hold**. A crash
  between the two leaves authorization at the new epoch and the manifest at the old one: every
  reader and writer fails closed (`publication_epoch_mismatch`); repeating the reset completes a new
  consistent pair at a still newer epoch, never the old one. The owner script, holding the lock:
  - if `authorization.json` is valid and `enabled`: writes a new enabled epoch (`epoch + 1`, same
    binding unless the owner gives a new one) and a fresh manifest of that epoch with
    `generation: null`, no attempt, and on every bound source a restriction
    `{ reason: "publication_reset", scopes: all }`. Readers answer `unknown` until a new publication;
    the first new generation lifts a source's restriction only by verifying every scope inside the
    final copy. Older epochs (including an in-flight SDR-1 run's start/finish/commit) are rejected,
    so no `seq` is reused and no older restriction is silently replaced by a fresher-looking state;
  - if `authorization.json` is `revoked`: the reset does not enable; enabling is a separate owner
    decision;
  - if `authorization.json` itself is invalid: closed until the owner performs a full enable with a
    new `installationId` (every older artifact is then denied by identity).
- Old-epoch generations and orphans are never promoted; retention deletes them once they are
  neither pinned nor current.
- A separately stored, verifiable record of completed publications (which could restore a manifest
  without losing restrictions) is a possible later improvement, not part of v1.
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
| Manifest/authorization missing or corrupt | no publication, no retention | closed failure until owner reset + a new verified publication; no generation chosen by scan |
| All 256 pin slots taken | — | one cleanup-only worker runs; request admitted if a slot frees, else `pin_cleanup_backlog` |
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
| All 256 slots are confirmed exits, zero live workers | A cleanup-only worker starts, creates no pin, frees the slots; requests pass again. |
| Several workers exit together at the 256 boundary; lost cleanup report; lock busy during cleanup; pin already removed; delete error | Total never above 256; entries kept until an exact report; one cleanup worker at a time, no task queue; absent only on "not found" for the exact pin path; at most 64 deletions per hold, the rest continues; a foreign instance's pin untouched. |
| Ordinary successful requests | Entry count stays 0; no pins left. |
| Lock between Node ↔ Node, Node ↔ PowerShell (both directions), PowerShell ↔ PowerShell; simultaneous start; cancellation of a waiting contender; holder ended by close/`Dispose()` and by kill/`terminate()` | Exactly one participant in the critical section; the next enters after close or holder exit; bounded waits; failures give a non-zero exit code. |
| Root given in different spellings (case, trailing separator, 8.3 name); root reached through a junction; metadata changes (bootstrap, revoke, re-enable, reset, epoch) | One pipe name in every runtime, independent of metadata; reparse paths rejected. |
| Late successful listen after the deadline; release followed by an exit confirmation | Closed without entry; confirmation only after close completed. |
| Corrupt manifest with an earlier published copy, a newer orphan, an older epoch and a newer restriction present | Reader does not choose a file; reset does not revive a revoked epoch, does not promote the orphan, does not present stale data as fresh; next verified publication required. |
| Rotation runs right after the final rename, before the manifest commit; holder killed between the two | Impossible while the holder lives (same lock hold); after the kill the previous manifest is valid and the orphan `gen-…` may be deleted. |
| Live verified, post-check passes, the published copy carries an older checkpoint for at least one restricted scope | Restriction stays; lifted only when every restricted scope is verified inside the final copy. |
| `started` manifest read by a request before any result | Affected sources already downgraded on that first read; `sources` values are `unknown` at start. |
| Latch observation cannot be written | No provider access; the reader keeps showing the previous restrictions and a growing age; the SDR-1 receipt records `latch_observation_unwritable`. |

Plus the Fable F1 scenario: residue in the live DB → MCP worker in pointer mode returns a normal
answer with the old `lastVerifiedAtUnix` and a growing age.

## Rollout

1. Writer: authorization (owner enable), manifest with attempt status, publication under the
   write slot. Reader unchanged. Low risk.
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

Revision 4 review answers:

4. **Bounded slots** stay; when full only new pins stop, a cleanup-only path keeps running
   (Slots section).
5. **Instance-liveness pipe** deferred: exact `exit` for the own instance, proven process end for
   another; ambiguity keeps pins. If it is ever added it must be ready before the first pin, held
   until every reader is closed, and a refused connection alone never authorizes deletion.

REV5 review answer:

6. **SMB / pipe access.** Sufficient for the synthetic prototype; for production it is the activation
   condition in the lock section.

## Synthetic-SQLite prototype (revision 6 evidence)

`codex-exchange/published-generation-prototype/sqlite-prototype-test.mjs`, exit 0, Windows 11 /
Node 22.23.2, temp roots, a synthetic ~11 MB World State copy, real request workers under a parent
without `node:fs`, the real pipe helper, crashes as real process exits while holding the lock:

- full path (pair check, pin, SHA-256, read-only SQLite, own-pin removal) in one 15 s deadline:
  median 69 ms, max 73 ms sequential; 8 concurrent max 173 ms; no pins or slots left;
- revocation committed before the pin → `publication_revoked`, no pin; after the pin → the
  in-flight request completes, the next is denied; owner holding the lock 1.5 s → reader bounded
  at ~560 ms (`publication_lock_contended`), then denied; revoke + re-enable during a pinned read →
  in-flight completes, then `generation: null` / `publication_reset` until a new verified publication;
- reset killed between the two writes → `publication_epoch_mismatch`; repeat → epoch 3, consistent
  pair, `generation: null`; the old epoch's in-flight attempt → `attempt_finish_rejected`;
- publisher killed between final rename and manifest commit → the previous generation is served, the
  orphan is never served or promoted, retention deletes it;
- corrupt manifest → closed for reader and writer, reset recovers; revoked + corrupt manifest →
  reset refuses; corrupt authorization → reset and plain enable refuse, only a fresh enable opens;
- checksum mismatch, a non-SQLite file with a matching hash, a missing file → bounded failures,
  pins released; deadline during the read → terminated at ~1.02 s, pin kept until the confirmed
  exit, cleaned by the next request;
- all slots taken: cleanup inside the request deadline (157 ms); 100 entries → 64 removed + 36
  deferred in one hold, the rest by the next hold; a request cancelled during the shared cleanup
  holds nothing; a throwing worker constructor leaves no slot;
- restrictions: kept through `no_op` and partial re-verification, lifted only when every scope is
  newer in the final copy; another source's restriction stays; dates stay the old ones;
- a pinned generation survives 3 rotations and is read intact; a sharing violation (`EBUSY`) only
  delays its deletion;
- a non-ASCII root is rejected by Node and PowerShell; a non-conforming pipe name is refused.

Verified only in the prototype, not yet in the real MCP worker: the integration with
`academic-refresh-server.js` (its own absolute deadline, settle paths, conformance tests), the real
World State replay/fingerprint checks of the writer, and the SDR-1 entry. `npm run verify` belongs to
the implementation package.

## Offline integration (revision 7)

Code: `jarvis-core/src/publication/` (lock, store, candidate, overlay, reader pool, cleanup worker),
`src/mcp/*` (read source, shared binding schema, published runner and worker path) and
`src/academic/sdr1-publication.js` (SDR-1 entry).

- **MCP.** `ACADEMIC_REFRESH_READ_SOURCE=live_world_state` (default, unchanged) or
  `published_generation` with `ACADEMIC_REFRESH_PUBLICATION_ROOT`; a root without the published read
  source is a configuration error. Published mode uses the existing request worker (empty
  environment, the same 15 s deadline from arrival and wire validation) and never opens the live
  database: every publication failure is `database_unavailable` with a bounded publication
  `domainCode`; no admitted generation (after enable/reset) is `publication_generation_unavailable`.
  The authorization binding uses the MCP's own binding schema (exact keys, modes and account
  formats, unknown fields rejected) and the same `bindingSetId` formula.
- **Reader file checks.** Before SQLite opens the pinned copy: plain regular file, recorded size,
  no `-journal`/`-wal`/`-shm` sidecar, SHA-256 per 1 MiB chunk against the deadline. The copy is
  opened read-only without a World State access lease (the pin protects it).
- **Own-pin release (revision 8).** Appearance of a pin happens only under the lock. The reader
  removes its own pin by exact path **without** the lock, only after SQLite closed the copy: the
  release is monotonic (the pin is never recreated for that request id after its proven removal,
  except the one same-id retry after `generation_missing`, which re-admits under the lock). A
  retention scan that listed the pin and then finds it gone treats it as released; this is safe
  because that reader no longer reads the copy. Tested by removing the pin between the listing and
  the read.
- **Pins (REV6 P1-2).** Create-new, write, fsync, close. If anything fails after the file may exist,
  the pin is removed by its exact path; `own_pin_clear` is reported only when absence is proven,
  otherwise the slot waits for the confirmed exit and an exact cleanup.
- **Size (revision 8).** One supported bound: 64 MiB per generation (the REV6 bound). The source
  (main file + WAL) is measured while the World State write slot is held (stable view) and checked
  before any staging file is created (`publication_source_too_large`). **Budget reservation
  (revision 9, REV8 P1-2):** before copying, the publisher reserves the source's bytes holding the
  publication lock briefly (`staging/res-<ownerId>-<id>.json`); the check counts generations,
  every reservation (instead of its still-growing candidate) and any other staging file, so two
  publishers can never both pass 4 × 64 MiB (a budget of SQLite files: generations, candidates and
  reservations, not an exact NTFS quota; a reservation file larger than 256 bytes makes the scan
  incomplete) (`publication_budget_exceeded`; an incomplete scan
  refuses). A finished candidate larger than its reservation is refused. The reservation is
  released by the commit (the generation then holds the capacity), by the owner's own failure
  cleanup, or, after a crash, only by `ownerClearStaging` (revoked + publishers stopped); until
  then it keeps counting. The backup itself runs outside the publication lock. Measured at the
  bound (63.2 MiB synthetic World State, Windows 11): candidate 5.5 s in SDR-1, commit 18 ms, SHA-256
  53 ms, full MCP summary from the published copy 250–418 ms (5 requests) against the 15 s deadline.
- **Staging (revision 8, REV7 P1-3).** A candidate is private to its owner until commit: named
  `cand-<ownerId>-<uuid>.sqlite`, never removed by another publisher; on failure the owner removes
  only its own path. Orphans of crashed publishers are removed only by `ownerClearStaging`, which
  requires publication `revoked` and the owner's confirmation that publishers are stopped. A crash
  keeps the previous manifest valid.
- **Retention (REV6 P1-2).** Every pin entry must match `<32 hex>.<id>.pin`, be a regular file of
  1–64 bytes whose whole content is a valid generation name; anything else (empty, truncated,
  padded, oversized, foreign, directory, unreadable), or more than 300 pin entries, skips the whole
  pass. At most 4 delete attempts (failures count) and 64 scanned generation entries per hold.
- **Cleanup (REV6 P1-2/P1-3).** At most 64 unlink attempts per hold, errors included. The
  single-flight cleanup state is set only after the cleanup worker started and is cleared on every
  outcome; a constructor failure leaves no flight, so the next request retries. The cleanup worker
  has its own 2 s bound, independent of the request that started it; every joined request waits with
  its own deadline and removes its timer and abort listener. The parent keeps one entry per slot and
  counters, no reports.
- **SDR-1 publisher** (`--generation-publication-root <path>`, off by default). SDR-1 with a
  publisher is a publication-coupled writer (revision 8, REV7 P1-1). **One source set (revision 9,
  REV8 P1-1):** every granted source must be bound in the publication authorization; a grant that
  reaches outside the binding refuses the start (`publication_grant_outside_binding`) before any
  credential read, so the recorded `boundSources` equal the granted set used by account
  resolution, the plan, preflights, the refresh factory and the terminal outcome. To refresh an
  unbound source the owner changes the grant or the binding; a partial mode is not supported. The
  attempt is recorded after
  the grant, single-flight and World State checks and **before any credential read, preflight or
  provider call**. If it cannot be recorded (busy lock, revoked, epoch mismatch, observed writer
  recovery, invalid metadata) the run stops with `publication_start_<status>` and contacts no
  source; the previous manifest stays. Once started, every exit closes the attempt: no usable
  account (`excluded_error`), account binding different from the authorization
  (`publication_binding_mismatch`, all `blocked`, before any preflight), planning failure
  (`blocked`), every due source excluded by preflight (`excluded_error`), operations unavailable or
  cycle error (`failed`). A recovery latch or ownership residue is recorded as an operational
  observation (`writerRecoveryRequiredSinceUnix`) under the lock, without a sequence number and
  without provider access; while it is set readers show `writer_recovery_required` and new
  attempts are refused until the owner's publication reset. The default run without a publisher
  is unchanged. After SDR-1's own post-run check (ownership released, replay matched),
  the publisher holds the World State **write slot** while it takes a verified snapshot and the
  source durable fingerprint, converts the candidate to `journal_mode=DELETE`, checks sidecars,
  `user_version`, `integrity_check`, `verifyReplay`, and requires the candidate's durable fingerprint
  to equal the source's; the SHA-256 covers exactly the renamed bytes. A busy lock or write slot →
  `deferred`; any other failure → `failed`/`refused`; the admitted generation stays and the SDR-1 run
  status and exit code are unchanged (the receipt carries a bounded `publication` field).
  Recovery-required and stopped runs publish restrictions (stopped runs with a clean post-check also
  a copy).

Revision 8 evidence: the REV7 reproducer (`codex-exchange/published-generation-rev7-entry-check.mjs`)
reproduces on `977c58f` (RED, per the REV7 review) and fails at its first assertion on revision 8
(the preflight now sees a recorded attempt); the REV7 regressions in `test/sdr1-publication.test.js`
and `test/publication-store.test.js` go through the standard entries (`runSdr1SupervisedRefresh`,
`createPublicationCandidate`, `commitPublicationAttempt`). Size measurement:
`codex-exchange/published-generation-rev8-size-measure.mjs`.

Evidence: `test/publication-store.test.js`, `test/published-reader-pool.test.js`,
`test/published-generation-mcp.test.js`, `test/sdr1-publication.test.js`; the REV6 reproducer
(`codex-exchange/published-generation-rev6-edge-check.mjs`) reproduces all three defects on the
revision 6 prototype (RED) and the regressions above assert the opposite on this code (GREEN).

Not covered offline (activation condition, lock section): the SMB / instance-creator boundary on
the target laptop. No owner CLI for enable/reset/revoke is part of this package; activation adds it.

## Activation package (revision 10)

- Owner CLI `jarvis-core/src/cli/publication-owner.js`: `enable` (binding given with the MCP's own
  accounts and modes; prints the resulting `bindingSetId`, which must equal the MCP's), `status`
  (bounded: state, epoch, bound sources, generation name/time/size, attempt, restrictions with scope
  names, writer-recovery flag; no account values), `revoke`, `reset`, `clear-staging
  --publishers-stopped`. Local metadata only; refused with `JARVIS_ALLOW_NETWORK=true`.
- SDR-1 wiring: `run-sdr1-refresh.cmd` optional sixth argument (publication root, release layout
  only) → `--generation-publication-root`; `register-sdr1-refresh-task.ps1 -PublicationRoot`
  (printable-ASCII absolute path of an existing plain directory). Off unless given.

### Revision 11 (PR #192 review)

- **Reset under one hold.** `reset` reads the authorization, checks `enabled` and takes the
  current binding inside the same lock hold that writes the new epoch (authorization first, then
  manifest). A concurrent revoke can never be undone; a completed binding change is kept. `enable`
  stays the separate enabling authority.
- **`unchanged` needs the real final file, verified outside the lock (revision 12).** Hashing
  never runs under the shared lock (consistent with the reader's 500 ms lock wait). Phase A reads
  the pair in a short hold; if the candidate's SHA-256 equals the current generation's, phase B
  verifies that file outside the lock (plain regular file, recorded size, no sidecars, SHA-256,
  at most 64 MiB). Phase C, the commit hold, accepts `unchanged` only for exactly the verified
  installation, epoch and generation (name, SHA-256, size); generation names are never reused, so
  a generation still current in phase C was never deleted in between. Any change (reset, revoke,
  another generation) refuses the commit or publishes the verified candidate as a new generation.
  Readers and owner operations are admitted while phase B runs.
- **Owner receipts.** `enable`/`reset`/`revoke` return the receipt produced inside the critical
  section that applied the change (`action`, `state`, `epoch`, `bindingSetId`, `changedAtUnix`);
  `status` is a separate, pure read (no temp housekeeping under its hold). `enable` checks the
  canonical plain root chain first and creates the working folders only after every check passed,
  under the lock. `clear-staging` reports `complete`
  and fails on an unreadable staging directory. Reservations are read through a handle, at most
  256 bytes, exact `{ "bytes": n }`. The task registration accepts only `[A-Za-z0-9 ._-]` path
  components below a drive (never a drive root) and refuses a junction anywhere in the chain.

## Open questions for review

None for the offline integration. Activation needs the owner's confirmation of the lock boundary
and a separate decision.
