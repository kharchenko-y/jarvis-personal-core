# Jarvis — Current Operation State

Updated: **2026-09-05**

This is the compact operational handoff for the primary Jarvis development chat. It overrides older status/next-step statements in longer continuity documents when they conflict. Immutable proof documents remain authoritative for the evidence they record.

## Current repository state

- Repository: `MarilynMonroe11/jarvis-personal-core`
- Canonical branch: `main`
- Calendar production-promotion gate merge commit: `222322728bb4b24b9d9e7ec92a7a4a7ac137ce45`
- Promotion gate pre-merge CI: run `33969285020` — Ubuntu pass, Windows pass
- Promotion gate post-merge CI: run `33969366762` — Ubuntu pass, Windows pass
- Runbook/continuity head before local promotion work: `9a20c0acaf27978a5c05bfef7416bc86a2b5cccf`
- Hosted verification on that head: run `33969657293` — Ubuntu pass, Windows pass
- Exact-artifact continuity CI: run `33970292174` — Ubuntu pass, Windows pass
- Operator-authorization head: `7443b61f269adcb68ee7e5efc5917748c38540c9`
- Operator-authorization CI: run `33970576256` — Ubuntu pass, Windows pass

## Google Calendar provider evidence

Retained evidence must not be recreated merely because a new chat lacks memory:

- credential filename: `data/credentials/google-calendar.env`
- verified stage: `data/stages/google-calendar-first-live-2026-09-05.sqlite`
- stage binding manifest: `data/stages/google-calendar-first-live-2026-09-05.sqlite.calendar-stage.json`
- live occurrence proof: `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`
- staged World State proof: `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`

Verified provider/stage facts:

- source account `default`
- exact OAuth scope `https://www.googleapis.com/auth/calendar.readonly`
- registry count `4`
- occurrence count `17`
- 14-day horizon, 86400-second lookback, page size 100, max pages/read 1
- registry/occurrence projections verified in retained stage
- both checkpoints present and latest commits aligned
- retained stage replay digest `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- absence authority false
- schedule-absence authority false
- Calendar write authority false

## Calendar production promotion — completed and verified

Preflight proof:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_PREFLIGHT_PROOF_2026-09-05.md`

Production apply proof:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`

The operator explicitly authorized Jarvis production development and then executed the repository-owned bounded Calendar production promotion using the exact retained manifest.

Exact retained promotion artifacts:

- backup: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\stages\google-calendar-production-backup-20260905-165227.sqlite`
- retained promotion manifest: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\stages\google-calendar-production-candidate-20260905-165227.sqlite.calendar-promotion.json`
- rollback archive retained by apply: `true`
- verified backup retained: `true`
- original stage evidence retained: `true`

The candidate path used by apply is no longer expected to remain as a standalone file after successful whole-file promotion because it was renamed into the canonical production path.

Verified production result:

- status `verified_production_calendar_state`
- production World State mutated by Calendar: **yes, successfully**
- replay matched: `true`
- replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- stage replay digest match: `true`
- non-Calendar durable state unchanged: `true`
- SQLite integrity: `ok`
- schema version: `3`
- active ingestion locks: `0`
- Calendar registry projection: `verified`
- Calendar occurrences projection: `verified`
- registry checkpoint present: `true`
- occurrence checkpoint present: `true`
- registry latest commit aligned: `true`
- occurrence latest commit aligned: `true`
- registry count: `4`
- occurrence count: `17`
- failure codes: `[]`

The independent post-promotion verifier returned the same successful state and replay digest.

Promotion safety facts:

- network used: `false`
- provider client instantiated: `false`
- provider credentials loaded: `false`
- provider content re-read during promotion: `false`
- external write authorized: `false`
- Calendar write authorized: `false`
- absence claim allowed: `false`
- schedule-absence claim allowed: `false`

Final parent shell after apply/verifier:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

## Authority state

The user's standing instruction gives broad authorization for Jarvis development, including bounded local production mutations that are part of the verified development workflow.

It does **not** silently broaden external provider authority. Current authority remains:

- local Jarvis repository/development work: authorized
- bounded local Jarvis production World State development mutations: authorized, subject to repository safety gates
- Google Calendar writes: **not authorized**
- Gmail/Moodle/Teams/M365 external writes: **not authorized**
- broader OAuth scopes: **not authorized**
- arbitrary remote shell authority: **not authorized**
- global absence claims: **not authorized**
- schedule-absence claims: **not authorized**

## Exact next engineering step

Calendar is now a verified canonical production World State source. Do **not** rerun the first-live stage or repeat promotion.

Next work is **Calendar → Morning Shadow integration**, offline-first.

Required properties:

1. consume Calendar only from canonical World State, not by performing a fresh provider read inside Morning Shadow;
2. preserve provider verification timestamps/freshness honestly;
3. distinguish calendar roles before assigning busy-time semantics;
4. timetable/primary-schedule calendars may influence busy time only under explicit/strong classification policy;
5. deadline calendars must not blanket-block busy time;
6. unknown-secondary calendars remain reference-only;
7. Calendar disagreement with Moodle/manual commitments must flow through existing conflict/correlation rules, never silently overwrite higher-authority facts;
8. stale/partial Calendar evidence must degrade source health and must not establish absence;
9. Morning Shadow must remain replayable, privacy-minimal, and bounded;
10. implement and verify offline on a separate integration branch before any new live/provider action.

## Other pending production decisions

- Gmail first provider-backed staged World State ingestion: ready but not executed
- manual ATDS/ISDB commitment local apply: pending
- Teams/M365 live ingestion: not started; partial paths remain non-authoritative
