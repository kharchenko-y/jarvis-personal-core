# Jarvis — Current Operation State

Updated: **2026-09-06**

This is the highest-precedence compact operational handoff for the primary Jarvis development chat. It overrides older status/next-step statements when they conflict. Immutable proof documents remain authoritative for the evidence they record.

## Repository

- Repository: `MarilynMonroe11/jarvis-personal-core`
- Canonical branch: `main`
- Latest fully hosted-verified runtime merge: `1900063aaf9b9ea3e1166efa2593c51579d849fe` (PR #12 Gmail first-live operator gate)
- First real Gmail staged proof merge: `fc917e3485789e2f4dbd495d20bb62801c3c7aed`
- PR #12 pre-merge CI `33990697988`: Ubuntu pass, Windows pass
- PR #12 post-merge CI `33990861139`: Ubuntu pass, Windows pass
- Gmail staged-proof post-merge CI `33993035816`: Ubuntu pass, Windows pass
- Local checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## Canonical production World State

Use only:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Do not substitute `jarvis-core\data\smoke-fallback.sqlite`.

## Calendar production — completed

Calendar is already promoted into canonical production World State and independently consumed by Morning Shadow. Do not repeat Calendar first-live, stage, promotion, or production proof.

Key immutable proofs:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/MORNING_SHADOW_CALENDAR_PRODUCTION_LIVE_PROOF_2026-09-05.md`

Production Calendar replay digest:

`1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`

Calendar ↔ Moodle ↔ manual academic correlation is integrated. Identity remains explicit-confirmed or exact-normalized unique-title only; fuzzy/time-proximity guessing, silent overwrite, and auto-resolution are forbidden.

## Gmail architecture already integrated

### PR #7 — staged-first hardening

- source-bound disposable-stage manifest
- source/stage replay verification before provider access
- stage-only persistence
- offline stage verifier
- non-Gmail durable digest
- fail-before-SQLite/provider boundary
- source/stage drift checks before credential loading
- privacy-minimal evidence
- bounded zero never becomes global absence

### PR #8 — production promotion gate

Integrated and hosted-verified.

- verified source backup
- stage-derived candidate
- full Gmail World State verifier must be `verified_promotable`
- non-Gmail durable state preserved
- explicit `--apply`
- post-swap verification
- automatic replay-verified rollback on failure

Protocol:

`docs/jarvis/GMAIL_PRODUCTION_PROMOTION_PROTOCOL.md`

### PR #9 — Gmail health-only Morning Shadow

- Gmail may contribute privacy-minimal health / bounded delivery-presence only
- no subjects/senders/body/URLs/provider IDs exposed
- no semantic recognition
- receipts cannot create tasks/deadlines/announcements/schedule changes
- invalid materialized state becomes `incomplete`, not fake empty/fresh
- no provider/write/absence authority added

### PR #10 — production Gmail → Morning Shadow verifier

- full Gmail verifier required first
- true read-only World State facade
- Morning Shadow semantic surface must remain identical with Gmail enabled/disabled
- only source-health / overall-health may change
- read-only SQLite snapshot guard + `PRAGMA data_version`
- concurrent commit fails closed as `world_state_changed_during_verification`

Runbook:

`docs/jarvis/GMAIL_MORNING_SHADOW_PRODUCTION_VERIFIER.md`

### PR #12 — bounded first-live Gmail operator gate

Merged and fully hosted-verified.

- parent remains `halt + network=false`
- exactly one fixed live child gets `read_only + network=true`
- exactly one fixed offline verifier child gets `halt + network=false`
- child env is allowlist-based
- unrelated secrets do not propagate
- source/stage binding is re-proved before credential load
- no automatic live retry
- live and verifier evidence must agree
- provider-derived state may persist only to disposable stage
- production/write/promotion/absence authorities remain false

Protocol:

`docs/jarvis/GMAIL_STAGE_OPERATOR_GATE.md`

## Gmail first real staged World State — COMPLETED

**Do not rerun the first Gmail provider-backed stage merely because chat context is missing.**

Immutable proof:

`docs/jarvis/proofs/GMAIL_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-06.md`

Verified real staged evidence:

- status: `verified_stage_evidence`
- source account: `gmail.8bd6868c905077d10772a7d9`
- lookback: 7 days
- inserted: 5
- duplicates: 0
- changed/restored/removed: 0/0/0
- entity count: 5
- receipt count: 4
- health count: 1
- health state: `healthy`
- zero matching messages: false
- scope complete: true
- stage replay digest: `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`
- source World State unchanged: true
- non-Gmail durable state unchanged: true
- SQLite integrity: `ok`
- schema: 3
- active locks: 0
- checkpoint/query/bootstrap/projection/replay lineage: verified
- failure codes: empty
- provider content persisted only to disposable stage
- no raw body/HTML/headers/addresses/URLs persisted
- attachments not downloaded
- content trust `untrusted`; instruction authority `none`
- external/Gmail/production write authority: false/false/false
- stage promotion authority: false
- Gmail-global / Teams absence authority: false/false
- final parent shell: `halt + network=false`

## Gmail production-promotion preflight — COMPLETED

**Do not recreate the promotion preflight merely because chat context is missing.**

Immutable proof:

`docs/jarvis/proofs/GMAIL_PRODUCTION_PROMOTION_PREFLIGHT_PROOF_2026-09-06.md`

The retained real Gmail stage was independently re-verified immediately before promotion preparation:

- status: `verified_stage_evidence`
- source account: `gmail.8bd6868c905077d10772a7d9`
- stage replay digest unchanged: `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`
- Gmail verifier status: `verified_promotable`
- source World State unchanged: true
- non-Gmail durable state unchanged: true
- integrity `ok`, schema 3, active locks 0
- checkpoint/query/bootstrap/projection/replay lineage valid
- network/credentials/provider client absent
- all write/promotion/absence authorities false

Promotion preflight result:

- status: `promotion_candidate_verified`
- source account: `gmail.8bd6868c905077d10772a7d9`
- entity/receipt/health counts: 5 / 4 / 1
- health state: `healthy`
- zero matching messages: false
- source/stage/backup/candidate replay matched: true
- source↔backup digest match: true
- stage↔candidate digest match: true
- Gmail evidence digest match: true
- non-Gmail durable state unchanged: true
- production backup created: true
- promotion candidate created: true
- promotion manifest created: true
- source/candidate integrity: `ok` / `ok`
- source/candidate active locks: 0 / 0
- network/provider/credentials: false/false/false
- production World State mutated: false
- promotion apply authority: false
- Gmail-global / Teams absence authority: false/false

Retained local promotion artifacts under `data\stages`:

- backup: `gmail-production-backup-20260906-002718.sqlite`
- candidate: `gmail-production-candidate-20260906-002718.sqlite`
- manifest: `gmail-production-candidate-20260906-002718.sqlite.gmail-promotion.json`

## Exact next operation

Next gate is **offline Gmail production promotion APPLY + independent verification** using the already-created promotion manifest.

No additional Gmail provider read is required or authorized by this step.

Required boundary:

- parent `JARVIS_OPERATION_MODE=halt`
- parent `JARVIS_ALLOW_NETWORK=false`
- no Gmail credential variables in process env
- no external-write flags with truthy values
- use the exact retained promotion manifest from the verified preflight
- do not recreate stage/preflight artifacts

Apply sequence:

1. pull current `main`; require clean working tree;
2. keep shell `halt + network=false` and remove Gmail credential variables;
3. resolve the exact retained promotion manifest created by the successful preflight;
4. run `apply-gmail-readonly-production-promotion.js --manifest <exact manifest> --apply`;
5. the implementation must re-verify source/stage/backup/candidate replay, non-Gmail digest, Gmail evidence, integrity and WAL conditions before swap;
6. candidate is installed only after all checks pass;
7. post-swap verification must return `verified_production_gmail_state`;
8. if apply fails after swap begins, automatic rollback must restore and verify the original production World State;
9. after successful apply, run `verify-gmail-readonly-production-promotion.js --manifest <same manifest>` independently;
10. retain backup, stage evidence, promotion manifest, and rollback archive;
11. then run the production Gmail → Morning Shadow verifier before claiming Gmail is consumed by production Morning Shadow.

Do not perform a new provider read as part of apply or verification.

## Authority state

Standing development authority covers repository work and bounded local Jarvis development mutations that pass repository gates. It does not silently broaden provider authority.

- repository/development work: authorized
- bounded local Jarvis World State development mutations: authorized subject to verified gates
- first real Gmail staged provider read: completed under explicit approval
- repeat Gmail provider read: not authorized by this proof; do not rerun without a new reason/decision
- Gmail production-promotion preflight: completed successfully
- Gmail production promotion apply: next bounded local mutation under standing development authority
- Google Calendar writes: not authorized
- Gmail/Moodle/Teams/M365 external writes: not authorized
- broader OAuth scopes: not authorized
- arbitrary remote shell authority: not authorized
- Gmail/Teams/global absence claims: not authorized

## Other pending areas

- Gmail production promotion apply + independent verifier: next
- Gmail production Morning Shadow verifier: after successful production promotion
- manual ATDS/ISDB commitment local apply: pending
- Teams/M365 live ingestion: not started; current partial paths remain non-authoritative
