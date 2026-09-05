# Google Calendar Production Promotion — Trusted Local Live Proof

Date: **2026-09-05**

Proof class: `trusted_local_manual_production_promotion`

Operator environment: Windows / local Jarvis repository checkout.

## Preconditions

The operator fast-forwarded the local checkout to:

`7443b61f269adcb68ee7e5efc5917748c38540c9`

The working tree was clean and up to date with `origin/main`.

The parent process was explicitly set to:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

Calendar credential variables and generic external-write flags were removed from the promotion process environment before execution.

The operator confirmed the retained promotion artifacts all existed:

- backup: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\stages\google-calendar-production-backup-20260905-165227.sqlite`
- candidate: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\stages\google-calendar-production-candidate-20260905-165227.sqlite`
- promotion manifest: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\stages\google-calendar-production-candidate-20260905-165227.sqlite.calendar-promotion.json`

All three `Test-Path -PathType Leaf` checks returned `True`.

## Authorized apply

The operator had explicitly authorized Jarvis production development, including this already-preflighted bounded Calendar production promotion. Provider write authority was not broadened.

The repository-owned apply CLI was executed with the exact retained promotion manifest and explicit `--apply`.

Apply result:

- status: `verified_production_calendar_state`
- source account: `default`
- replay matched: `true`
- replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- stage replay digest match: `true`
- non-Calendar durable state unchanged: `true`
- database integrity: `ok`
- schema version: `3`
- active locks: `0`
- registry projection status: `verified`
- occurrence projection status: `verified`
- registry checkpoint present: `true`
- occurrence checkpoint present: `true`
- registry commit aligned: `true`
- occurrence commit aligned: `true`
- registry count: `4`
- occurrence count: `17`
- failure codes: `[]`
- absence claim allowed: `false`
- schedule-absence claim allowed: `false`
- promotion apply authorized: `true`
- production World State mutated: `true`
- rollback archive retained: `true`
- verified backup retained: `true`
- stage evidence retained: `true`
- network used: `false`
- provider client instantiated: `false`
- credentials loaded: `false`
- provider content read during promotion: `false`
- external write authorized: `false`
- Calendar write authorized: `false`

## Independent post-promotion verifier

Immediately after apply, the repository-owned offline verifier was executed against the same promotion manifest.

Verifier result:

- status: `verified_production_calendar_state`
- source account: `default`
- replay matched: `true`
- replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- stage replay digest match: `true`
- non-Calendar durable state unchanged: `true`
- database integrity: `ok`
- schema version: `3`
- active locks: `0`
- registry projection status: `verified`
- occurrence projection status: `verified`
- registry checkpoint present: `true`
- occurrence checkpoint present: `true`
- registry commit aligned: `true`
- occurrence commit aligned: `true`
- registry count: `4`
- occurrence count: `17`
- failure codes: `[]`
- absence claim allowed: `false`
- schedule-absence claim allowed: `false`

## Final parent-shell state

After apply and verification:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

## Proven

This proves that the previously verified Google Calendar stage was promoted into the canonical local production World State through the repository-owned bounded promotion gate, while preserving replay equivalence, SQLite integrity, zero active ingestion locks, Calendar projection/checkpoint/commit alignment, and exact non-Calendar durable-state identity.

The canonical production World State now contains the verified Google Calendar registry and occurrence projections represented by 4 calendar registry entities and 17 bounded occurrence entities from the retained live stage.

The promotion itself was fully offline and did not contact Google or perform any external write.

## Not proven / not authorized

This proof does **not** authorize or prove:

- Google Calendar writes;
- external provider writes of any kind;
- broader OAuth scopes;
- global schedule completeness or absence;
- schedule-absence claims;
- automatic busy-time semantics for every calendar;
- Calendar-to-Morning-Shadow policy correctness;
- future Calendar refreshes after the retained provider verification window.

Those remain separate contracts/gates.
