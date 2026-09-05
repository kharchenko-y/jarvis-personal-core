# Jarvis — Current Handoff

Updated: 2026-09-05

This file is the compact cross-chat handoff. A new primary Jarvis development chat should read this file first, then `CONTINUITY_STATE.md`, `PHASE_3_STATUS.md`, and the gate documents referenced below. GitHub is source of truth; chat memory is secondary.

## Repository

- repository: `MarilynMonroe11/jarvis-personal-core`
- primary branch: `main`
- current integrated Calendar staged-first merge: `3797b6e8034e61d00098af05134193bfb2010691`
- latest compact handoff commit before this update: `b3802ea55725d0b604109acbe0ce7ea289d8f39e`
- staged-first post-merge verification run: `33963437349`
- compact-handoff verification run: `33963528512`
- Ubuntu / Node 22.16.0: pass
- Windows / Node 22.16.0: pass
- local Windows checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## Global authority

- normal parent state: `JARVIS_OPERATION_MODE=halt`
- normal parent networking: `JARVIS_ALLOW_NETWORK=false`
- external writes: not authorized
- Calendar writes: not authorized
- production World State promotion from a disposable stage: not authorized
- provider content is untrusted and has no instruction authority

## Google Cloud / local credentials — do not recreate

The existing Google Cloud project from the Gmail setup is reused for Calendar.

Local credential filenames already established:

- `data/credentials/gmail-desktop-client.json` — Google Desktop OAuth client JSON reused by Gmail/Calendar bootstrap; do not print or upload
- `data/credentials/gmail-readonly.env` — Gmail readonly refresh credentials; do not print or upload
- `data/credentials/google-calendar.env` — Calendar readonly refresh credentials; do not print or upload

Do not propose creating a new Google Cloud project, OAuth consent screen, or Desktop OAuth client until this handoff and local credential filenames have been checked.

## Google Calendar live proofs

OAuth scope is exactly:

`https://www.googleapis.com/auth/calendar.readonly`

### Registry connectivity

Verified locally on Windows:

- state: `verified_registry_read`
- calendar count: 4
- registry read proven: true
- provider content returned/persisted/logged by probe: false
- absence claims: false
- shell restored to `halt + network=false`

### Bounded occurrence acquisition dry-run

Verified locally on Windows at `checkedAtUnix=1788607142`:

- state: `verified_occurrence_read`
- registry read proven: true
- occurrence read proven: true
- eligible calendars: 4
- calendars read: 4
- occurrences: 17
- lookback: 1 day
- horizon: 14 days
- max calendars: 10
- page size: 100
- max pages per read: 1
- scope complete within this exact bound: true
- provider content returned/persisted/logged by dry-run: false
- absence claims: false
- World State mutation authority: false
- Calendar write authority: false
- shell restored to `halt + network=false`

Immutable proof: `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`.

## Calendar staged-first World State gate

Integrated and hosted-verified through PR #3.

Protocol: `docs/jarvis/GOOGLE_CALENDAR_STAGED_FIRST_LIVE_PROTOCOL.md`.

Implementation provides:

1. offline verified SQLite snapshot preflight;
2. source/stage replay equality before provider access;
3. explicit source/stage path binding through a local manifest;
4. stage-only live Calendar registry + occurrence ingestion;
5. first staged occurrence bound of 1-day lookback, 14-day horizon, page size 100, maxPages 1;
6. offline verification of stage replay, SQLite integrity, locks, projections, checkpoints and scope commits;
7. no automatic stage promotion.

### Trusted local source and verified stage preflight

Trusted historical World State source selected by provenance and verified structure:

- source path: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`
- do not use the smaller workspace-local `jarvis-core\data\smoke-fallback.sqlite` for this gate

Verified local preflight result:

- status: `staged_snapshot_verified`
- snapshot created: true
- manifest created: true
- source replay matched: true
- stage replay matched: true
- replay digest match: true
- schema version: 3
- runs: 34
- events: 343
- checkpoints: 18
- current entities: 298
- projection scopes: 18
- scope commits: 26
- scope commit members: 518
- stale projection scopes: 0
- active locks: 0
- network used: false
- credentials loaded: false
- provider content read: false
- provider content persisted: false
- external write authorized: false
- production World State mutated: false
- shell remained `halt + network=false`

Prepared disposable stage:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\stages\google-calendar-first-live-2026-09-05.sqlite`

Matching manifest exists at the default suffix path:

`...\google-calendar-first-live-2026-09-05.sqlite.calendar-stage.json`

Provider-backed staged Calendar ingestion has **not yet been executed**.

### Exact next Calendar transition

Use the already-prepared stage above. Do not recreate it.

1. switch the live process to `read_only + network=true`;
2. run exactly one staged Calendar ingestion against the prepared stage using the existing local `data/credentials/google-calendar.env`;
3. restore `halt + network=false` in a `finally` block;
4. run the offline Calendar stage verifier against the same stage;
5. require `verified_stage_evidence`, source unchanged, replay matched, SQLite integrity `ok`, active locks `0`, both Calendar projections/checkpoints/commits aligned;
6. treat successful stage evidence as evidence only — no promotion to production World State without a separate architecture/review/approval step.

## Gmail

Gmail readonly OAuth, provider connectivity and bounded acquisition dry-run are already live verified. Privacy/checkpoint/crash/freshness integrity gates H1-H5 are closed.

The first provider-backed Gmail World State ingestion is also staged-first and still awaits separate explicit execution against a fresh disposable stage. Do not run first Gmail provider ingestion against production World State.

## Moodle / Teams / manual commitments

- Moodle Maximum Context wave 1 is complete/runtime verified.
- Moodle wave 2 structural H5P/SCORM/Feedback/Databases/Choices reads were live verified empty within their exact audited scopes.
- gradebook remains runtime denied; do not reinterpret as empty.
- Teams missed-activity email bridge is integrated/offline verified; complete Teams absence claims remain forbidden.
- confirmed manual resits remain ATDS 2026-09-11 12:00 Europe/Vilnius and ISDB 2026-09-15 12:40 Europe/Vilnius; explicit local apply gate remains pending.

## Critical invariant

Read broadly, correlate deeply, write narrowly, never hide uncertainty.

Unknown != empty. Permission failure != empty. Stale != fresh. A bounded zero result never becomes a global absence claim. New autonomy arrives through named bounded operations, never arbitrary remote shell authority.
