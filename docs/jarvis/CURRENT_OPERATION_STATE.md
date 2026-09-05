# Jarvis — Current Operation State

Updated: **2026-09-05**

This file is the compact operational handoff for the primary Jarvis development chat. It overrides older status/next-step statements in longer continuity documents when they conflict, while immutable proof documents remain authoritative for the evidence they record.

## Current repository state

- Repository: `MarilynMonroe11/jarvis-personal-core`
- Canonical branch: `main`
- Calendar production-promotion gate merge commit: `222322728bb4b24b9d9e7ec92a7a4a7ac137ce45`
- Promotion gate pre-merge hosted verification: run `33969285020` — Ubuntu pass, Windows pass
- Promotion gate post-merge hosted verification: run `33969366762` — Ubuntu pass, Windows pass
- Final runbook/continuity head before local preflight: `9a20c0acaf27978a5c05bfef7416bc86a2b5cccf`
- Final hosted verification on that head: run `33969657293` — Ubuntu pass, Windows pass
- Exact-artifact continuity commit before operator authorization: `8af4be0689607599da5506b47ab99b1dc2e88abf`
- Exact-artifact continuity hosted verification: run `33970292174` — Ubuntu pass, Windows pass

## Google Calendar live evidence

Retained local evidence already exists and must not be recreated merely because a new chat lacks memory:

- credential filename: `data/credentials/google-calendar.env`
- verified stage: `data/stages/google-calendar-first-live-2026-09-05.sqlite`
- stage binding manifest: `data/stages/google-calendar-first-live-2026-09-05.sqlite.calendar-stage.json`
- immutable live-stage proof: `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`

Verified stage facts:

- source account `default`
- registry count `4`
- occurrence count `17`
- 14-day horizon, 86400-second lookback, page size 100, max pages/read 1
- SQLite integrity `ok`, schema 3, active locks 0
- registry and occurrence projections verified
- both checkpoints present and latest commits aligned
- replay matched
- stage replay digest `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- provider content persisted to stage only, never production
- provider content was not returned/logged to operator
- absence authority false
- schedule-absence authority false
- Calendar write authority false

After the live read the parent shell was restored to `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`.

## Production promotion gate

Merged implementation:

- `docs/jarvis/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_GATE.md`
- `docs/jarvis/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_RUNBOOK.md`
- `jarvis-core/src/academic/google-calendar-production-promotion.js`
- `jarvis-core/src/cli/prepare-google-calendar-production-promotion.js`
- `jarvis-core/src/cli/apply-google-calendar-production-promotion.js`
- `jarvis-core/src/cli/verify-google-calendar-production-promotion.js`

Promotion remains offline-only. A non-empty SQLite `-wal` is fail-closed; only inert zero-byte WAL/associated SHM may be removed. Successful and forced-rollback paths are regression-tested on Ubuntu and Windows.

## Local production-promotion preflight — completed

Immutable proof:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_PREFLIGHT_PROOF_2026-09-05.md`

The operator fast-forwarded the local Windows checkout to `9a20c0acaf27978a5c05bfef7416bc86a2b5cccf`, confirmed a clean working tree, set halt/network=false, removed Calendar credential variables and external-write flags from the promotion process environment, validated the retained stage binding manifest, derived the production source from that binding, and executed the repository-owned offline preflight.

Preflight result:

- status `promotion_candidate_verified`
- account `default`
- schema version 3
- registry count 4
- occurrence count 17
- source replay matched true
- stage replay matched true
- backup replay matched true
- candidate replay matched true
- source/backup digest match true
- stage/candidate digest match true
- non-Calendar durable state unchanged true
- production backup created true
- promotion candidate created true
- promotion manifest created true
- database integrity `ok`
- active locks 0
- network used false
- provider client instantiated false
- credentials loaded false
- provider content read false
- external write authorized false
- Calendar write authorized false
- production World State mutated false
- promotion apply authorized false at preflight time

Exact retained local promotion artifacts confirmed by the operator after preflight:

- backup: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\stages\google-calendar-production-backup-20260905-165227.sqlite`
- candidate: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\stages\google-calendar-production-candidate-20260905-165227.sqlite`
- promotion manifest: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\stages\google-calendar-production-candidate-20260905-165227.sqlite.calendar-promotion.json`
- all three existence checks: `True`

Do not recreate these artifacts merely because a new chat lacks memory. The exact manifest above is the retained candidate manifest for the authorized Calendar production promotion.

## Operator authorization — 2026-09-05

The operator explicitly stated: `Я даю тебе полное разрешение на разработку Джарвиса`.

For the current bounded Calendar gate, this is recorded as explicit authorization to perform the local Jarvis production World State promotion using the already verified promotion manifest above.

This authorization does **not** broaden provider authority:

- it does not authorize Google Calendar writes;
- it does not authorize external writes to Moodle, Gmail, Google Calendar, Teams/M365, or other providers;
- it does not authorize broader OAuth scopes;
- it does not authorize global absence claims;
- it does not disable replay/integrity/rollback gates.

Future external provider writes or authority expansion remain separately governed by their own safety and side-effect gates.

## Authority state

As of this handoff:

- Calendar production promotion executed: **no**
- production World State mutated by Calendar: **no**
- production promotion apply authorized: **yes, for the exact retained Calendar promotion manifest above**
- Calendar provider re-read required for promotion: **no**
- Calendar write authority: **no**
- external-write authority: **no**
- absence claim authority: **no**
- schedule-absence claim authority: **no**

## Exact next safe action

Do **not** rerun Calendar provider reads and do **not** rerun preflight merely because of a chat switch.

Next local action:

1. fast-forward the local checkout to current `main`;
2. use the exact retained promotion manifest recorded above; do not choose another candidate by filename pattern;
3. verify backup/candidate/manifest still exist;
4. keep `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`;
5. keep Calendar credentials and external-write flags absent from the promotion process environment;
6. run the repository-owned apply CLI with that exact manifest and `--apply`;
7. immediately run the offline post-promotion verifier and record replay/integrity/non-Calendar results;
8. if apply fails, require the built-in rollback proof before any further action.

## Other pending production decisions

- Gmail first provider-backed staged World State ingestion: ready but not executed; separate provider-backed stage execution remains governed by its own gate
- manual ATDS/ISDB commitment local apply: pending
- Teams/M365 live ingestion: not started / coverage remains non-authoritative where only partial paths exist
- Morning Shadow Calendar integration should follow only after a separately verified production Calendar promotion
