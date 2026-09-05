# Google Calendar — Staged World State Live Proof — 2026-09-05

## Scope

This proof records the first provider-backed persistence of real Google Calendar data into a disposable Jarvis World State stage. It does **not** authorize or record production World State promotion.

## Preconditions

- OAuth scope: `https://www.googleapis.com/auth/calendar.readonly`
- trusted historical source: `data/smoke-fallback.sqlite`
- source preflight replay matched
- disposable stage preflight replay matched
- source/stage replay digests matched before provider access
- shell before live execution: `JARVIS_OPERATION_MODE=read_only`, `JARVIS_ALLOW_NETWORK=true`
- stage path: `data/stages/google-calendar-first-live-2026-09-05.sqlite`

## Provider-backed staged ingestion result

- version: `google-calendar-staged-live-v1`
- status: `verified_stage_evidence`
- source account / connection: `default`
- horizon: 14 days
- lookback: 86400 seconds
- page size: 100
- max pages per read: 1
- registry entities: 4
- occurrence entities: 17
- source World State unchanged: true
- stage replay matched: true
- database integrity: `ok`
- active locks: 0
- provider content persisted to disposable stage: true
- provider content persisted to production: false
- provider content returned to operator: false
- provider content logged: false
- content trust: `untrusted`
- instruction authority: `none`
- absence claim allowed: false
- schedule absence claim allowed: false
- external write authorized: false
- Calendar write authorized: false
- production World State write authorized: false
- stage promotion authorized: false
- credential source: local env file
- secret values printed: false

## Offline verifier result

- version: `google-calendar-stage-verifier-v1`
- status: `verified_stage_evidence`
- source World State unchanged: true
- stage replay matched: true
- stage replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- SQLite integrity: `ok`
- schema version: 3
- active locks: 0
- `calendar_registry` projection: `verified`
- `calendar_occurrences` projection: `verified`
- registry checkpoint present: true
- occurrence checkpoint present: true
- registry commit aligned: true
- occurrence commit aligned: true
- registry count: 4
- occurrence count: 17
- failure codes: none
- verifier network used: false
- verifier provider client instantiated: false
- verifier credentials loaded: false

## Post-run shell boundary

After live execution the parent PowerShell returned to:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

## Interpretation

This proves that the current Google Calendar registry and bounded occurrence acquisition path can materialize into a replayable, structurally valid, disposable Jarvis World State stage while leaving the trusted historical production source unchanged.

It does **not** prove global Calendar completeness outside the exact bounded acquisition contract, does not authorize negative schedule claims, and does not authorize copying, replacing, or mutating the production World State.

The next step is a separately designed and hosted-verified production promotion gate with explicit operator approval.
