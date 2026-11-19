# Answer warnings: refresh grant expiry and stopped refreshes (H1, design revision 1)

Status 2026-11-19: design for review; no code. Base `main = 8efbe3f`.

## 1. Problem

The ChatGPT answer (`jarvis_academic_refresh`, wire v3) does not say when the automatic refresh is
about to stop or has stopped. Three owner-visible failures today:

1. **The SDR-1 grant expires** (current grant: Moodle + Calendar, until 2026-12-14T18:55Z). After
   that SDR-1 refuses before planning (`sdr1_grant_expired`); nothing refreshes. SDR-1 writes
   `grant_expires_soon` into its own local receipt three days before, but no one reads that receipt
   in the answer path. The answer only gets older until the freshness policy reports stale/expired:
   hours to days later, and without the cause.
2. **The refresh stops for another reason**: the scheduled task is disabled or missing, the laptop
   is off, a STOP file, an SDR-1 latch. The answer shows the same slow ageing with no cause.
3. **The last refresh of a source failed.** In published mode this already reaches the answer: the
   failed attempt restricts the source, and the overlay adds the limitation and warning
   `publication_refresh_failed` and turns fresh into stale (contract revision 12, merged in #190).
   In live mode the MCP cannot see SDR-1 at all.

The MCP must not read SDR-1's state directory, receipts or grant file: they are another
component's private state, outside the reader's admitted inputs. The only channel from SDR-1 to
the reader that is already reviewed is the **publication manifest** (#181 contract, published
mode). This design therefore adds the warnings **in published mode only**. Live mode stays as it
is and is not an activation target any more.

## 2. Proposal

### 2.1 Manifest v5: one operational record written by the publisher

`manifest.operational` gains `writerGrant`:

```json
"operational": {
  "writerRecoveryRequiredSinceUnix": null,
  "writerGrant": { "expiresAtUnix": 1797274500, "sources": ["calendar", "moodle"], "recordedAtUnix": 1795500000 }
}
```

- **Writer.** Only `startPublicationAttempt`, in the same lock hold that records the attempt. The
  SDR-1 publisher passes the parsed grant's `expiresAtUnix` and `allowedSources` with `begin()`.
  SDR-1 has already validated the grant by then (it refuses an invalid or expired grant before
  `begin()`). The sources must equal the attempt's bound sources (an exact sorted set; otherwise
  `publication_attempt_sources_invalid`, as today).
- **Exact shape.** It is `null` or an object with exactly these three keys:
  - `expiresAtUnix`: an integer greater than `recordedAtUnix`, at most `recordedAtUnix + 31 days`
    (the grant lifetime bound `SDR1_MAX_GRANT_LIFETIME_SECONDS`);
  - `sources`: a sorted, distinct, non-empty subset of the bound sources;
  - `recordedAtUnix`: the attempt's start time.
  Anything else makes the pair `publication_metadata_invalid` (closed failure, as today).
- **What the record means.** It is an observation that the last recorded attempt ran under a grant
  with this expiry. It does not prove a grant exists now, and it is not authority: the reader only
  derives warnings from it and never improves anything.
- **Who clears it.** `enable`/`reset` (new epoch) write `writerGrant: null`. `revoke` keeps the
  pair as it is; every read is refused anyway. The commit, the writer-recovery observation and
  `clear-staging` never change it.
- **Migration.** Readers accept v4 (read as `writerGrant: null`) and v5. Writers write v5 from the
  first lock hold that rewrites the manifest. A v4 reader of a v5 manifest refuses with
  `publication_metadata_invalid`, which is closed and safe. So the order is: one release containing
  both reader and writer, then the MCP restart, then the next SDR-1 run. This matches the
  activation order, in which nothing is enabled yet.

### 2.2 The reader: warnings derived at the request's evaluation time

`publicationSourceView(manifest)` becomes `publicationSourceView(manifest, nowUnix)`. `nowUnix` is
the request's evaluation time, the same one the core uses. Besides `restriction` / `unconfirmed`,
each source gets a list of warning codes. The overlay appends them to `academicRefresh.warnings`
as `{ sourceId, code }`, within the existing bound of 61 warnings.

| Code | Condition (per source) | Notes |
| --- | --- | --- |
| `publication_grant_expired` | `writerGrant` names the source and `nowUnix >= expiresAtUnix` | no SDR-1 refresh of this source can happen until the owner issues a new grant |
| `publication_grant_expires_soon` | `writerGrant` names the source and `0 < expiresAtUnix - nowUnix < 3 days` | same threshold as SDR-1's own `grant_expires_soon` |
| `publication_refresh_overdue` | the source is in the last attempt's bound sources, and the latest **finished** attempt is older than 24 h (`nowUnix - attempt.finishedAtUnix > 86_400`), or the attempt started more than 24 h ago and never finished | covers a disabled or missing task, a laptop that was off, a STOP file, a latch, or a grant refusal (a refused grant records no attempt) |
| `publication_grant_unknown` | the source is bound and in the last attempt's sources, `writerGrant` is `null`, and a v4 manifest or a pre-v5 attempt is in place | stated once instead of silently omitting the expiry; it disappears after the first v5 attempt |

Rules:

- **Warnings only, never a downgrade by themselves.** Freshness, status and coverage stay as the
  core and the existing restrictions compute them. An expired grant does not make fresh data stale;
  the freshness policy does that on its own schedule. The warning explains *why* the data will age.
- **Never an upgrade.** No code removes a limitation, an existing warning or a restriction.
- **Scope.** A source that is bound in the MCP but outside the SDR-1 grant (Gmail today) gets no
  grant or overdue warning: SDR-1 does not refresh it, so the grant says nothing about it.
- **The 24 h overdue bound** follows the schedule (06:00/15:00/20:00 plus logon). A night (20:00 to
  06:00) is 10 h, so 24 h means at least two scheduled runs were missed. It is a constant of the
  reader, not a manifest field.
- **Wire.** Warning codes are already open `SAFE_CODE` strings in wire v3. The `publication_`
  prefix keeps them in the overlay's namespace: the release publication smoke (#191 step 1)
  already treats `publication_*` additions as the only allowed difference. No wire version
  change.
- **Text.** The structured object and the JSON text stay identical (the existing
  `toolResultFromPublicObjectV3` path). Warnings contain no dates or account names, only the code
  and the source id. The answer layer (ChatGPT) phrases them.

### 2.3 SDR-1

`createSdr1Publisher().begin({ sources, nowUnix, grant: { expiresAtUnix } })`. The receipt is
unchanged. SDR-1 without a publication root is unchanged.

## 3. Acceptance

Unit tests on synthetic roots plus end-to-end tests through the real published reader:

- **W1** v5 round trip: begin records `writerGrant` in the attempt's hold; commit, the recovery
  observation and `clear-staging` keep it; enable/reset clear it.
- **W2** Exact shape: extra keys, an unsorted or duplicate source list, sources outside the binding
  or outside the attempt, expiry ≤ recordedAt, expiry > recordedAt + 31 days, non-integers → the
  writer refuses; a reader given such a manifest → `publication_metadata_invalid`.
- **W3** v4 manifest: the reader accepts it, gives `publication_grant_unknown` for the last
  attempt's sources, and makes no claim about the expiry. A v4 reader refuses a v5 manifest with
  `publication_metadata_invalid`.
- **W4** expires_soon / expired at the exact boundaries (3 days, 0 s) at the request's evaluation
  time. The same manifest gives different warnings at different evaluation times, and nothing else
  in the answer changes.
- **W5** overdue: a finished attempt 24 h + 1 s old → warning; exactly 24 h → none; a started,
  unfinished attempt older than 24 h → warning (on top of the existing `refresh_unconfirmed`
  restriction).
- **W6** Gmail bound in the MCP but outside the grant: no grant or overdue warning for Gmail.
- **W7** Never an upgrade: for every warning case the answer differs from the same request without
  the new record only by appended `publication_*` warnings. Checked with
  `publicationDowngradeDifferences` from the release smoke.
- **W8** Warning bound: with 61 warnings already present, nothing is appended beyond the bound, and
  no existing warning is dropped.
- **W9** SDR-1: a refused grant (expired) records no attempt and reaches no source (unchanged);
  begin with a grant whose expiry is not after the start time → refused before any credential read.

## 4. Not in this design

- Live mode warnings (the MCP cannot see SDR-1; not an activation target).
- Telling the owner outside ChatGPT (notifications): a separate decision.
- Gmail's own refresh path (Gmail stays outside the SDR-1 grant; owner decision).
- Renewing the grant automatically: never. A grant is the owner's act.
