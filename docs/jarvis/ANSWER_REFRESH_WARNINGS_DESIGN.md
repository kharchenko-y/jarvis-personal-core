# Answer warnings: refresh grant expiry and stalled refresh cycles (H1, design revision 2)

Status 2026-11-28: design for review; no code. Base `main = 8efbe3f`. Revision 2 answers the
review of revision 1 (two P1s):
- the timer measures exactly what its code says: the last **completed SDR-1 cycle**;
- the v5 manifest is never introduced implicitly. It is used for a new root, or after an explicit
  owner migration with the publisher paused, and it has an explicit way back.

## 1. Problem

The ChatGPT answer (`jarvis_academic_refresh`, wire v3) does not say when the automatic refresh is
about to stop or has stopped:

1. **The SDR-1 grant expires.** After expiry SDR-1 refuses before planning; nothing refreshes.
   SDR-1 writes `grant_expires_soon` only into its own local receipt.
2. **The cycle stops for another reason**: a disabled or missing task, a laptop that was off, STOP,
   a latch, or an invalid credential that keeps one source excluded. The answer only ages. Example
   from 2026-11-25 to 2026-11-28: the Moodle token was revoked, three days passed with
   `moodle_credential_invalid`, and the answer showed only stale data. The reader guessed at a
   rate limit.
3. **A source's refresh failed.** In published mode this already reaches the answer as the
   restriction `publication_refresh_failed` (an excluded source is `excluded_error`, which is
   restricted the same way). Live mode cannot see SDR-1.

The MCP must not read SDR-1's state directory, receipts or grant file. The only reviewed channel
is the **publication manifest** (#181). So the warnings exist **in published mode only**.

## 2. Proposal

### 2.1 Manifest v5: closed operational metadata written by the publisher

```json
"operational": {
  "writerRecoveryRequiredSinceUnix": null,
  "writerGrant": { "expiresAtUnix": 1797274500, "sources": ["calendar", "moodle"], "recordedAtUnix": 1795500000 },
  "writerCycle": { "firstStartedAtUnix": 1795400000, "lastCompletedAtUnix": 1795480000 }
}
```

**`writerGrant`** is either `null` or exactly these three keys:
- It is written only by `startPublicationAttempt`, in the hold that records the attempt, from the
  grant SDR-1 has already validated (`begin({ sources, nowUnix, grant: { expiresAtUnix } })`).
- Relations checked by the writer and the validator:
  - `recordedAtUnix === manifest.attempt.startedAtUnix`, and that attempt is the latest one;
  - `sources` equals the attempt's `boundSources` exactly (sorted, distinct, non-empty), and
    `sources ⊆` the authorization's bound sources;
  - `recordedAtUnix < expiresAtUnix ≤ recordedAtUnix + 31 days` (`SDR1_MAX_GRANT_LIFETIME_SECONDS`).

  Any other shape or relation makes the pair `publication_metadata_invalid` (closed).
- It means the latest recorded attempt ran under a grant with this expiry. It is an observation,
  never authority. The owner may renew the grant before the next attempt, and the warning text
  stays true: "the last recorded grant expires/expired; a new one is not confirmed yet".

**`writerCycle`** is either `null` or exactly two keys:
- `firstStartedAtUnix` is set once per epoch, at the first accepted start, and kept afterwards.
- `lastCompletedAtUnix` is `null` until the first completed cycle. It is updated in the **final
  commit hold** only when the outcome is `completed` or `no_op` (a `no_op` is a completed cycle
  with nothing due). `stopped`, `recovery_required`, a new `started` and the writer-recovery
  observation **keep** it. So repeated stops cannot reset the timer, and a fresh unfinished start
  cannot hide an old completion.
- Relations, with `A` = the latest attempt (`manifest.attempt`, never null when `writerCycle` is
  not null):
  - `firstStartedAtUnix ≤ A.startedAtUnix`;
  - `firstStartedAtUnix ≤ lastCompletedAtUnix` when the latter is not null;
  - `lastCompletedAtUnix ≤ A.finishedAtUnix` when `A` is finished, or `≤ A.startedAtUnix` when `A`
    is `started`;
  - if `A` finished as `completed` or `no_op`, then `lastCompletedAtUnix === A.finishedAtUnix`.
- The record measures SDR-1 **cycles**, not source success. A completed cycle in which Moodle was
  excluded still counts as completed: the Moodle failure is reported by the existing
  `publication_refresh_failed` restriction, not by this timer.

**Epoch.** `enable` and `reset` (new epoch) write both records as `null`. Nothing carries over
between epochs; the epoch relation is the existing authorization/manifest epoch check. `revoke`
keeps the pair, and every read is refused anyway.

### 2.2 Format versions: no implicit upgrade

- **Readers** of the new release accept v4 and v5. A v4 manifest is read as both records `null`.
- **Writers keep the version they find.** On a v4 root the new writer writes v4: same keys, no new
  records, the same as today. On a v5 root it writes v5. No writer ever turns v4 into v5 on its
  own, so a running v4-only reader can never meet a v5 manifest written behind its back.
- **A new root.** `enable` by the new release's owner CLI creates v5 directly. This covers first
  activation, where the #191 order already is: release built and `current` switched → the boundary
  check → `enable` → SDR-1 re-registration → MCP restart on the same release.
- **An existing v4 root** (if activation happened with an older release) moves to v5 only with an
  explicit owner command:
  `publication-owner.js migrate-manifest --root <r> --to v5 --publisher-paused --reader-release <sha>`.
  Steps:
  1. Pause the publisher (SDR-1 `STOP` present and no attempt `started`).
  2. Confirm that the running MCP's `runningSha` equals the new release's commit (the owner reads
     it from `/healthz`; the flag records the claim).
  3. Under the lock, rewrite the manifest as v5 with both records `null`. The epoch, generation,
     attempt and restrictions are unchanged. An atomic replace means a crash leaves either v4 or v5,
     both of which the new reader accepts.
  4. Remove `STOP`.
- **The way back.** `migrate-manifest --to v4 --publisher-paused` (new release) drops the two
  records and keeps everything else, under the same pause. Only then may `current` go back to a
  v4-only release.

  If the rollback is urgent and this step was skipped, the old reader refuses the v5 pair (closed,
  `publication_metadata_invalid`). The #191 rollback then applies unchanged: remove the two MCP
  environment lines, so the MCP reads the live World State, and re-register SDR-1 without the root.
  That is "the last available mode" of #191; no data is at risk.

### 2.3 The reader: warnings at the request's evaluation time

`publicationSourceView(manifest, nowUnix)`: `nowUnix` is the request's evaluation time, the same
one the core uses. Codes are appended to `academicRefresh.warnings` after the existing ones,
deduplicated, within the existing bound of 61.

| Code | Sources it is attached to | Condition |
| --- | --- | --- |
| `publication_grant_expired` | `writerGrant.sources` | `nowUnix ≥ expiresAtUnix` |
| `publication_grant_expires_soon` | `writerGrant.sources` | `0 < expiresAtUnix − nowUnix ≤ 3 days` (259 200 s) |
| `publication_cycle_completion_overdue` | `writerGrant.sources`, or on v4 the latest attempt's `boundSources` | `nowUnix − T > 86 400`, where `T = lastCompletedAtUnix`, or `firstStartedAtUnix` while no cycle has completed in this epoch |
| `publication_grant_unknown` | the latest attempt's `boundSources` | an attempt exists in this epoch but `writerGrant` is `null` (v4 root, or a v5 root whose latest attempt predates v5) |
| `publication_writer_record_unknown` | `writerGrant.sources` | a record lies in the future relative to `nowUnix` (`recordedAtUnix`, `firstStartedAtUnix` or `lastCompletedAtUnix` `> nowUnix`); replaces the grant and cycle codes for that request |

Rules:
- **Scope.** The source list says only that SDR-1 tried to refresh these sources. No code goes to:
  - a manifest without any attempt in the epoch (the `publication_reset` restrictions already say
    "not refreshed since enable");
  - a disabled source;
  - a source outside the grant (Gmail today).
- **The cycle code's meaning.** "More than 24 hours have passed since the last confirmed SDR-1
  cycle completed." The source in the warning is the area of known admission, not a claim about
  that source's freshness. 24 h is a constant of the reader. With 06:00/15:00/20:00 plus logon, and
  a laptop that sleeps overnight, at least two scheduled runs must be missed. Boundaries: exactly
  24 h → no warning; 24 h + 1 s → warning.
- **Warnings only.** They never downgrade or upgrade. Status, freshness, restrictions, coverage
  and the Gmail assessment are exactly what the core and the existing overlay compute. Freshness
  ageing belongs to the freshness policy.
- **Wire.** Codes are open `SAFE_CODE` strings in wire v3; no wire version change. The text and
  the structured object stay identical. No dates or account names appear, only the code and the
  source id.

### 2.4 SDR-1

`begin()` passes `grant.expiresAtUnix`. `complete()` is unchanged: the store decides from the
outcome whether `lastCompletedAtUnix` moves. The receipt is unchanged. SDR-1 without a
publication root is unchanged.

## 3. Acceptance

- **W1 Writer and validator.**
  - Begin records `writerGrant` and sets `firstStartedAtUnix` once.
  - `completed`/`no_op` move `lastCompletedAtUnix`; `stopped`, `recovery_required`, a new
    `started` and the recovery observation keep it.
  - enable/reset null both records.
  - Every relation in 2.1 is refused when broken: extra keys, unsorted or duplicate sources,
    sources ≠ attempt sources or outside the binding, `recordedAtUnix ≠ attempt.startedAtUnix`,
    expiry outside (recordedAt, recordedAt + 31 d], `first > lastCompleted`, non-integers. The
    reader turns each into `publication_metadata_invalid`.
- **W2 Versions.**
  - The new reader reads v4 and v5.
  - A v4-only reader refuses v5 (closed).
  - The new writer keeps v4 on a v4 root through begin, commit, the recovery observation and
    `clear-staging`, with byte-level key equality to today's v4.
  - enable/reset by the new CLI create v5.
- **W3 Migration and rollback.**
  - `migrate-manifest --to v5` and `--to v4` refuse without `--publisher-paused`, refuse while an
    attempt is `started`, and keep epoch, generation, attempt and restrictions.
  - A crash injected before and after the atomic replace leaves a pair the new reader accepts.
  - After the first v5 write by a real attempt, `--to v4` returns a v4 pair that the v4-only reader
    accepts.
  - A rollback without `--to v4` produces the closed refusal, and the live-mode rollback of #191
    still works.
- **W4 Grant boundaries** at the request's evaluation time:
  - expiry − 3 d − 1 s → nothing;
  - expiry − 3 d → `expires_soon`;
  - expiry − 1 s → `expires_soon`;
  - expiry → `expired`.

  The same manifest gives different codes at different times, and nothing else in the answer
  changes.
- **W5 Cycle scenarios.**
  - A completion two days ago followed by a fresh `started` → the warning stays.
  - A first attempt that never finished, 24 h + 1 s after `firstStartedAtUnix` → warning; exactly
    24 h → none.
  - A new completed cycle → the warning disappears.
  - A sequence `completed` (Moodle excluded) → `completed` → the cycle code stays absent while
    `publication_refresh_failed` stays on Moodle.
  - Several sources: the code is attached to each granted source.
  - Gmail bound but outside the grant: no code for Gmail.
- **W6 Future records** → `publication_writer_record_unknown` only, with no grant or cycle code.
- **W7 Unknown.**
  - `publication_grant_unknown` appears only when an attempt exists in the epoch and `writerGrant`
    is `null`.
  - Never for an empty manifest, a disabled source, or Gmail outside the grant.
- **W8 Never an upgrade.** For every case the answer differs from the same request on the same
  manifest without the new records only by appended `publication_*` warnings, checked with
  `publicationDowngradeDifferences` (#194) on the public wire at the same evaluation time.
  Restrictions, statuses, freshness and the Gmail assessment are unchanged.
- **W9 Bound.** With 61 warnings present nothing is appended and nothing is dropped. With room for
  fewer codes than due, the existing warnings come first and the new ones are appended in table
  order.
- **W10 SDR-1.**
  - An expired grant is refused before `begin()`: no attempt, no source contact (unchanged).
  - `begin()` with `expiresAtUnix ≤ nowUnix` or beyond 31 days is refused before any credential
    read.

## 4. Not in this design

- Live-mode warnings (the MCP cannot see SDR-1).
- A per-source "last successful refresh" timer. That would need separate evidence of successful
  verification of the source's required scopes, kept across `no_op`, `stopped` and `started`. It
  is a separate design if the product needs it.
- Notifications outside ChatGPT.
- Gmail's own refresh path (outside the SDR-1 grant; owner decision).
- Renewing a grant automatically: never.
