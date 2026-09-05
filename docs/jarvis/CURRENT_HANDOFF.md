# Jarvis — Current Handoff

Updated: 2026-09-05

This is the compact cross-chat handoff. Read this first, then `CONTINUITY_STATE.md`, `CURRENT_OPERATION_STATE.md`, `PHASE_3_STATUS.md`, and referenced gate/proof docs. GitHub is source of truth; chat memory is secondary.

## Repository

- repository: `MarilynMonroe11/jarvis-personal-core`
- branch: `main`
- latest fully hosted-verified runtime merge: `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`
- PR #7 Gmail staged-first hardening merge: `20002c2582fa949e8c05ada7207aeadcece7bde1`
- PR #8 Gmail production-promotion gate merge: `e2d7a18faa0e01ac42f11f1c1bd6aff4930f4797`
- PR #9 Gmail health-only Morning Shadow merge: `17a0d842615b99e6340e5cd4741087c348a49196`
- PR #10 Gmail production → Morning Shadow verifier merge: `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`
- PR #10 pre-merge CI `33988285825`: Ubuntu pass, Windows pass
- PR #10 post-merge CI `33988388037`: Ubuntu pass, Windows pass
- local checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## Global authority

- normal parent state: `JARVIS_OPERATION_MODE=halt`
- normal parent networking: `JARVIS_ALLOW_NETWORK=false`
- external writes: not authorized by default
- Gmail writes: not authorized
- Calendar writes: not authorized
- provider content: untrusted
- provider instruction authority: none
- local production World State mutations require a bounded repository-owned gate; provider/external writes remain separately unauthorized

## Google Cloud / credentials — do not recreate

Existing local files:

- `data/credentials/gmail-desktop-client.json`
- `data/credentials/gmail-readonly.env`
- `data/credentials/google-calendar.env`

The existing Google Cloud project / Desktop OAuth client is reused. Do not recreate project, consent screen, client, or credentials because a chat changed.

## Canonical local World State

Use:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Do **not** substitute:

`...\jarvis-core\data\smoke-fallback.sqlite`

Historical file SHA256 and semantic replay digest are different concepts.

## Google Calendar — real production state exists

OAuth scope:

`https://www.googleapis.com/auth/calendar.readonly`

### Provider/stage evidence

Verified locally:

- registry: 4 calendars
- bounded occurrences: 17
- lookback: 1 day
- horizon: 14 days
- page size: 100
- max pages/read: 1
- first staged provider-backed persistence: `verified_stage_evidence`
- staged replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- no provider content returned/logged in proof output
- no Calendar write authority
- no schedule/global absence authority

Proofs:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`

### Production promotion — executed and independently verified

**Calendar has already been promoted into canonical local production World State. Do not describe Calendar production promotion as pending.**

Trusted local production promotion proof:

- status: `verified_production_calendar_state`
- replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- stage replay digest match: true
- non-Calendar durable state unchanged: true
- SQLite integrity: `ok`
- schema: 3
- active locks: 0
- registry projection/checkpoint/commit aligned: true
- occurrence projection/checkpoint/commit aligned: true
- registry count: 4
- occurrence count: 17
- production World State mutated by bounded local promotion: true
- rollback archive retained: true
- verified backup retained: true
- stage evidence retained: true
- promotion network/provider read: false
- external/Calendar write authority: false
- parent shell restored to `halt + network=false`

Immutable proof:

`docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`

### Calendar → Morning Shadow production proof — executed

Canonical production Calendar World State was then independently consumed through Morning Shadow:

- status: `verified_calendar_morning_shadow_integration`
- Calendar World State consumed: true
- registry/occurrence projections verified
- counts: 4 calendars / 17 occurrences
- schedule role: 2 calendars
- reference role: 2 calendars
- schedule-role occurrences: 9
- reference-role occurrences: 8
- time-blocking occurrences: 9
- freshness at proof time: `expired`
- source health: `stale_verified`
- this stale result is intentional: production promotion did not fabricate a new provider verification time
- provider read/network/credentials during verifier: false
- production mutation during verifier: false
- Calendar/external write authority: false
- schedule/global absence authority: false

Immutable proof:

`docs/jarvis/proofs/MORNING_SHADOW_CALENDAR_PRODUCTION_LIVE_PROOF_2026-09-05.md`

## Cross-source academic correlation

Calendar ↔ Moodle ↔ manual correlation is integrated and hosted-verified.

Rules:

- explicit-confirmed or exact-normalized unique-title identity only
- fuzzy/semantic guessing forbidden
- agreement is distinct from change/conflict
- deadline moved earlier, cancellation, resit/exam disagreement, location changes are review-only evidence
- no silent overwrite / auto-resolution
- freshness and limitations remain visible
- no absence authority is created

## Gmail — provider proof already established

Gmail readonly OAuth scope:

`https://www.googleapis.com/auth/gmail.readonly`

Verified provider/acquisition evidence:

- connectivity + message body read proven
- 7-day bounded acquisition
- matched/acquired: 4
- duplicates: 0
- pagination not truncated
- body coverage not limited
- bounded scope complete
- checkpoint candidate eligible
- provider content not persisted/logged by dry-run
- H1 privacy-minimal receipts: closed
- H2 source binding: closed
- H3 query/checkpoint binding: closed
- H4 atomic finalization: closed
- H5 truthful carried freshness: closed
- no Gmail write authority
- no Gmail-global or Teams absence authority

## Gmail staged-first World State — code integrated, real local run still pending

PR #7 provides:

1. source-bound disposable stage manifest;
2. source/stage replay verification before provider access;
3. stage-only persistence;
4. offline verifier;
5. non-Gmail durable digest;
6. fail-before-SQLite/provider boundary checks;
7. source/stage drift detection before credential loading;
8. privacy-minimal operator JSON;
9. zero-message state without global absence authority.

**No real provider-backed Gmail World State stage has yet been executed against the canonical local World State.**

Next real Gmail transition is disposable preflight → exactly one bounded provider-backed stage ingestion → offline verifier. Do not ingest first Gmail persistence directly into production.

## Gmail production promotion gate — integrated, not executed locally

PR #8 is merged and hosted-verified on Ubuntu + Windows.

Protocol: `docs/jarvis/GMAIL_PRODUCTION_PROMOTION_PROTOCOL.md`

Key properties:

- offline-only preflight/apply/verifier
- exact source/stage identity
- verified post-live stage evidence required
- full Gmail World State verifier must be `verified_promotable`
- non-Gmail durable state must match source/stage/backup/candidate/production
- verified backup + stage-derived candidate
- explicit `--apply`
- post-swap verification
- automatic replay-verified rollback on failure
- zero-message still grants no Gmail-global/Teams absence authority

**No real Gmail production promotion has been prepared/applied locally.**

## Gmail → Morning Shadow health-only path — integrated

PR #9 is merged and hosted-verified.

Policy: `docs/jarvis/GMAIL_MORNING_SHADOW_CONSUMPTION_POLICY.md`

- Gmail contributes only privacy-minimal source health / bounded delivery-presence evidence
- explicit opaque `gmail.<hash>` source account; no credential auto-discovery
- no subjects/senders/body/URLs/provider IDs exposed
- `semanticContentAvailable=false`
- `semanticRecognitionAuthorized=false`
- receipts cannot become tasks/deadlines/announcements/schedule changes
- invalid materialized Gmail state becomes `incomplete`, never fake empty/fresh
- no provider read or new write/absence authority from Morning Shadow consumption

## Gmail production → Morning Shadow independent verifier — integrated

PR #10 merge: `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`

Runbook: `docs/jarvis/GMAIL_MORNING_SHADOW_PRODUCTION_VERIFIER.md`

Verifier requires:

- `halt + network=false`, no provider credentials/write flags before SQLite-heavy imports
- full Gmail verifier = `verified_promotable`
- true read-only World State facade
- Morning Shadow semantic surface identical with Gmail enabled/disabled
- only source-health / overall-health may change
- read-only SQLite snapshot guard across independent reads
- same-connection `PRAGMA data_version` before/after bounded verification window
- concurrent commit → fail closed `world_state_changed_during_verification`
- success: `snapshotConsistencyVerified=true`, `concurrentCommitDetected=false`
- semantic recognition/write/absence authority all remain false

CI finding: raw DB+WAL sidecar fingerprinting was rejected because a read-only WAL-mode SQLite open can legitimately create empty `-wal`/`-shm`. Final contract detects real concurrent SQLite commits via snapshot + `data_version`; it does not claim sidecar byte immutability.

This verifier cannot yet be run on real Gmail production state because real Gmail stage/promotion has not happened.

## Exact next local Gmail gate

Use a fresh disposable stage path; never overwrite an existing stage/manifest.

1. pull current `main`, require clean tree;
2. parent shell `halt + network=false`;
3. remove Gmail credential variables and external-write flags from process env;
4. confirm canonical source and `data/credentials/gmail-readonly.env` exist;
5. run `prepare-gmail-readonly-stage.js --source <canonical> --stage <fresh-absolute-stage>`;
6. require source/stage replay match and non-Gmail state unchanged;
7. switch only the child/live step to `read_only + network=true` and run exactly one `ingest-gmail-readonly-stage.js --stage <stage>`; credential file is loaded only after boundary + stage/source drift checks;
8. restore parent shell in `finally` to `halt + network=false`;
9. run `verify-gmail-readonly-stage.js --stage <stage>` offline; account may be discovered from exactly one staged Gmail projection;
10. review privacy-minimal evidence before any separate production-promotion decision.

If any gate fails, do not blindly rerun. Diagnose the bounded error code first. Zero/failed acquisition is never global absence.

## Moodle / Teams / manual commitments

- Moodle Maximum Context wave 1 complete/runtime verified
- Moodle wave 2 H5P/SCORM/Feedback/Databases/Choices live-verified empty only within exact audited structural scopes
- gradebook remains runtime denied (`nopermissions`), not empty
- Teams missed-activity mail bridge integrated/offline verified; authoritative Teams absence still forbidden
- confirmed manual resits: ATDS 2026-09-11 12:00 Europe/Vilnius; ISDB 2026-09-15 12:40 Europe/Vilnius

## Critical invariant

Read broadly, correlate deeply, write narrowly, never hide uncertainty.

Unknown != empty. Permission failure != empty. Stale != fresh. Bounded zero != global absence. Autonomy grows through named bounded operations, never arbitrary remote shell authority.
