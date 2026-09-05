# Jarvis — Current Operation State

Updated: **2026-09-05**

This file is the compact, current operational handoff for the primary Jarvis development chat. It overrides older status/next-step statements in longer continuity documents when they conflict, while immutable live-proof documents remain authoritative for the evidence they record.

## Current repository state

- Repository: `MarilynMonroe11/jarvis-personal-core`
- Canonical branch: `main`
- Calendar production-promotion gate merge commit: `222322728bb4b24b9d9e7ec92a7a4a7ac137ce45`
- PR: `#4` — `feat: add offline Google Calendar production promotion gate`
- Pre-merge hosted verification run: `33969285020`
  - Ubuntu / Node 22.16.0: pass
  - Windows / Node 22.16.0: pass
- Post-merge `main` verification run: `33969366762`
  - Ubuntu / Node 22.16.0: pass
  - Windows / Node 22.16.0: pass

The promotion gate is therefore merged and hosted-verified on the same code now present on `main`.

## Google Calendar live evidence

The first live Calendar-to-World-State persistence has already succeeded in a disposable stage only.

Verified local artifacts:

- credential filename: `data/credentials/google-calendar.env`
- verified stage: `data/stages/google-calendar-first-live-2026-09-05.sqlite`
- stage binding manifest: `data/stages/google-calendar-first-live-2026-09-05.sqlite.calendar-stage.json`
- immutable proof: `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`

Verified stage facts:

- source account: `default`
- registry count: `4`
- occurrence count: `17`
- horizon: `14 days`
- lookback: `86400 seconds`
- page size: `100`
- max pages per read: `1`
- SQLite integrity: `ok`
- schema version: `3`
- active locks: `0`
- registry projection: `verified`
- occurrence projection: `verified`
- both checkpoints present and latest commits aligned
- stage replay matched: `true`
- stage replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- provider content persisted to stage: `true`
- provider content persisted to production: `false`
- source production World State unchanged: `true`
- provider content returned/logged to operator: `false`
- absence authority: `false`
- schedule-absence authority: `false`
- Calendar write authority: `false`

After the live read the parent shell was restored to:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

Do **not** recreate or rerun this first-live stage merely because a new chat lacks memory. It is retained evidence.

## Production Calendar promotion gate

Merged implementation:

- `docs/jarvis/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_GATE.md`
- `docs/jarvis/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_RUNBOOK.md`
- `jarvis-core/src/academic/google-calendar-production-promotion.js`
- `jarvis-core/src/cli/prepare-google-calendar-production-promotion.js`
- `jarvis-core/src/cli/apply-google-calendar-production-promotion.js`
- `jarvis-core/src/cli/verify-google-calendar-production-promotion.js`

Promotion semantics:

1. **offline preflight** verifies source/stage replay, exact non-Calendar durable-state identity, creates a fresh verified production backup and a stage-derived promotion candidate, then writes a manifest; production remains unchanged;
2. **explicit apply** requires `--apply`, re-verifies every manifest-bound artifact and performs a recoverable whole-file promotion;
3. **post-promotion verifier** proves production replay equals the verified stage replay and non-Calendar state is unchanged;
4. failed post-swap verification automatically restores the original production file and re-verifies the original replay digest.

SQLite sidecar rule:

- a non-empty `-wal` is a fail-closed stop condition because it may contain pending database pages;
- an inert zero-byte `-wal` plus associated `-shm` from closed read-only WAL access is not treated as pending state;
- only inert sidecars may be removed immediately before swap/rollback;
- regression tests cover successful cleanup and rollback on Ubuntu and Windows.

## Authority state

As of this handoff:

- Calendar production promotion executed: **no**
- production World State mutated by Calendar: **no**
- production promotion apply authorized: **no**
- Calendar provider re-read required for promotion: **no**
- Calendar write authority: **no**
- external-write authority: **no**
- absence claim authority: **no**
- schedule-absence claim authority: **no**

The user's instruction to continue Jarvis development authorizes repository/development work. It does **not** by itself authorize the separate local production `--apply` mutation.

## Exact next safe action

The next local action is **offline production-promotion preflight only**, not `--apply`.

Use `docs/jarvis/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_RUNBOOK.md` rather than reconstructing commands from chat memory. The runbook deliberately derives the canonical production source path from the already verified stage binding manifest instead of guessing a database path.

The preflight sequence must:

1. verify current GitHub `main` and fast-forward the local checkout;
2. use the existing verified Calendar stage above;
3. parse the non-secret stage manifest and require its source/stage binding to match;
4. choose fresh non-existing same-volume backup/candidate paths;
5. require `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`;
6. remove Calendar provider credentials and external-write flags from the promotion process environment without displaying credential files;
7. run the repository-owned preflight CLI and inspect its bounded output;
8. stop after preflight. A later `--apply` remains a separate explicit user decision.

If preflight succeeds, expected authority remains `productionWorldStateMutated=false` and `promotionApplyAuthorized=false`.

## Other pending production decisions

These remain separate from Calendar promotion:

- Gmail first provider-backed staged World State ingestion: ready but not executed; explicit approval required;
- manual ATDS/ISDB commitment local apply: pending;
- Teams/M365 live ingestion: not started / coverage remains non-authoritative where only partial paths exist;
- Morning Shadow Calendar integration should follow only after a separately verified production Calendar promotion.
