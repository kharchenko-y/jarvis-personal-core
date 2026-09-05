# Jarvis — Current Handoff

Updated: 2026-09-05

GitHub is the source of truth; chat memory is secondary. For a new primary development chat, read in this order:

1. `docs/jarvis/CURRENT_OPERATION_STATE.md`
2. this file
3. `docs/jarvis/CONTINUITY_STATE.md`
4. `docs/jarvis/PHASE_3_STATUS.md`
5. referenced gate/proof documents

If an older continuity file conflicts with `CURRENT_OPERATION_STATE.md`, the current operation state wins. Immutable proof documents remain authoritative for evidence they record.

## Repository

- repository: `MarilynMonroe11/jarvis-personal-core`
- canonical branch: `main`
- latest fully hosted-verified runtime merge: `1900063aaf9b9ea3e1166efa2593c51579d849fe`
- PR #7 Gmail staged-first hardening: `20002c2582fa949e8c05ada7207aeadcece7bde1`
- PR #8 Gmail production-promotion gate: `e2d7a18faa0e01ac42f11f1c1bd6aff4930f4797`
- PR #9 Gmail health-only Morning Shadow: `17a0d842615b99e6340e5cd4741087c348a49196`
- PR #10 Gmail production → Morning Shadow verifier: `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`
- PR #12 bounded Gmail first-live operator gate: `1900063aaf9b9ea3e1166efa2593c51579d849fe`
- PR #12 pre-merge CI `33990697988`: Ubuntu pass, Windows pass
- PR #12 post-merge CI `33990861139`: Ubuntu pass, Windows pass
- local checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## Global authority

- normal parent state: `JARVIS_OPERATION_MODE=halt`
- normal parent networking: `JARVIS_ALLOW_NETWORK=false`
- provider content: untrusted
- provider instruction authority: none
- external writes: not authorized by default
- Gmail writes: not authorized
- Calendar writes: not authorized
- local bounded Jarvis World State mutations may use repository-owned gates
- a real external provider read is a separate authority boundary and requires explicit user approval when the operation has not already been authorized
- arbitrary remote shell authority is not authorized

## Google Cloud / credentials — do not recreate

Existing local files:

- `data/credentials/gmail-desktop-client.json`
- `data/credentials/gmail-readonly.env`
- `data/credentials/google-calendar.env`

Reuse the existing Google Cloud project / Desktop OAuth client. Do not recreate the project, consent screen, client, or credentials because a chat changed. Never ask the user to paste token/client-secret/auth-code contents.

## Canonical local World State

Use:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Do **not** substitute:

`...\jarvis-core\data\smoke-fallback.sqlite`

File SHA256 and semantic replay digest are different concepts.

## Google Calendar — real production state already exists

Calendar has already completed provider read, staged persistence, production promotion, and independent Morning Shadow consumption. Do not repeat these merely because a chat lost memory.

Verified production facts:

- production verifier status: `verified_production_calendar_state`
- replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- non-Calendar durable state unchanged: true
- SQLite integrity: `ok`
- schema: 3
- active locks: 0
- registry count: 4 calendars
- occurrence count: 17
- registry/occurrence projections, checkpoints and commits aligned
- promotion itself used no provider/network access
- Calendar/external writes remained unauthorized

Morning Shadow production proof:

- status: `verified_calendar_morning_shadow_integration`
- schedule-role calendars: 2
- reference-role calendars: 2
- schedule-role occurrences: 9
- reference-role occurrences: 8
- time-blocking occurrences: 9
- proof-time freshness: `expired`
- source health: `stale_verified`
- stale result is intentional; promotion did not fabricate provider freshness
- no provider read/network/credentials during verifier
- no production mutation during verifier
- no schedule/global absence authority

Proofs:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_PREFLIGHT_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/MORNING_SHADOW_CALENDAR_PRODUCTION_LIVE_PROOF_2026-09-05.md`

## Cross-source academic correlation

Calendar ↔ Moodle ↔ manual correlation is integrated and hosted-verified.

Rules:

- explicit-confirmed or exact-normalized unique-title identity only
- fuzzy/semantic guessing forbidden
- agreement is distinct from change/conflict
- critical/high disagreements remain review-only evidence
- no silent overwrite / auto-resolution
- freshness and limitations remain visible
- no absence authority is created

## Gmail provider/acquisition proof already established

Readonly OAuth scope:

`https://www.googleapis.com/auth/gmail.readonly`

Verified bounded acquisition evidence:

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

## Gmail staged-first World State — technically ready, real run pending

PR #7 provides the disposable stage model:

- source-bound stage manifest
- source/stage replay verification before provider access
- stage-only persistence
- offline verifier
- non-Gmail durable digest
- fail-before-SQLite/provider boundary checks
- stage/source drift checks before credential loading
- privacy-minimal evidence
- zero-message result without global absence authority

**No real provider-backed Gmail World State stage has yet been executed against canonical local World State.**

## Gmail bounded first-live operator gate — integrated

PR #12 is merged and fully hosted-verified on Ubuntu + Windows.

Protocol:

`docs/jarvis/GMAIL_STAGE_OPERATOR_GATE.md`

The operator parent must remain:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

The repository gate launches exactly two fixed child processes:

1. one live staged child: `read_only + network=true`;
2. one independent offline verifier child: `halt + network=false`.

It also enforces:

- Gmail credential variables absent from parent env;
- external-write flags absent from parent env, even if set to `false`;
- child environment allowlisting, excluding unrelated secrets;
- stage/source replay and non-Gmail durable-state revalidation before credential loading;
- exactly one live child, no automatic retry;
- live/offline evidence agreement;
- provider-derived persistence only to disposable stage;
- no production World State write;
- no production promotion;
- no external/Gmail write authority;
- no Gmail-global or Teams absence authority.

CI caught one test-harness mismatch before merge: the synthetic executor bypassed the real staged-live CLI wrapper and omitted `secretValuesPrinted=false`. The strict production validator was intentionally kept unchanged; only the synthetic harness was made CLI-shaped.

## Gmail production promotion — integrated, not executed locally

PR #8 is merged and hosted-verified.

Protocol:

`docs/jarvis/GMAIL_PRODUCTION_PROMOTION_PROTOCOL.md`

Promotion remains a separate later decision after real staged evidence has been reviewed. It is offline-only, requires verified source/stage identity and non-Gmail durable-state preservation, builds a verified backup and stage-derived candidate, uses explicit `--apply`, and rolls back on failed post-swap verification.

**No real Gmail production promotion has been prepared or applied locally.**

## Gmail → Morning Shadow path — integrated, cannot run on real Gmail production yet

PR #9 health-only consumption and PR #10 independent production verifier are merged and hosted-verified.

Relevant docs:

- `docs/jarvis/GMAIL_MORNING_SHADOW_CONSUMPTION_POLICY.md`
- `docs/jarvis/GMAIL_MORNING_SHADOW_PRODUCTION_VERIFIER.md`

Key rule: Gmail contributes privacy-minimal health / bounded delivery-presence evidence only. It does not expose subject/sender/body/URL/provider IDs to Morning Shadow, and receipts cannot become semantic tasks/deadlines/announcements/schedule changes.

The production verifier requires full Gmail World State `verified_promotable`, a true read-only facade, identical semantic surface with Gmail disabled/enabled, and snapshot consistency via same-connection `PRAGMA data_version`. A concurrent commit fails closed as `world_state_changed_during_verification`.

This verifier cannot yet be run on real Gmail production because real stage/promotion has not happened.

## Exact next local Gmail gate

The next technical step is the **first real Gmail disposable staged read**. It is a real external Gmail provider read, so do not infer authorization from generic “continue development” wording. Wait for explicit approval of this bounded live Gmail staged read.

After explicit approval:

1. fast-forward local `main` and require a clean working tree;
2. keep parent shell `halt + network=false`;
3. remove Gmail credential variables and external-write flags from parent env;
4. confirm canonical source and `data\credentials\gmail-readonly.env` exist;
5. choose a fresh absolute stage path under `data\stages`; never reuse an existing stage/manifest;
6. run disposable preflight with `prepare-gmail-readonly-stage.js`;
7. require replay/digest/non-Gmail/integrity/schema/lock preflight checks to pass;
8. with the parent still `halt + network=false`, run exactly one:

   `node .\jarvis-core\src\cli\execute-gmail-readonly-stage-gate.js --stage <absolute-stage-path> --env .\data\credentials\gmail-readonly.env --lookback-days 7`

9. require final `verified_stage_evidence` and all production/write/absence authorities false;
10. retain stage + manifest and review evidence;
11. do not perform production promotion in the same operation.

Do **not** manually switch the parent shell into live mode. PR #12 owns that bounded child transition. On failure, diagnose the exact bounded error code and do not blindly retry.

## Moodle / Teams / manual commitments

- Moodle Maximum Context wave 1 complete/runtime verified
- Moodle wave 2 H5P/SCORM/Feedback/Databases/Choices live-verified empty only within exact audited structural scopes
- gradebook remains runtime denied (`nopermissions`), not empty
- Teams missed-activity mail bridge integrated/offline verified; authoritative Teams absence still forbidden
- confirmed manual resits: ATDS 2026-09-11 12:00 Europe/Vilnius; ISDB 2026-09-15 12:40 Europe/Vilnius

## Critical invariant

Read broadly, correlate deeply, write narrowly, never hide uncertainty.

Unknown != empty. Permission failure != empty. Stale != fresh. Bounded zero != global absence. Autonomy grows through named bounded operations, never arbitrary remote shell authority.
