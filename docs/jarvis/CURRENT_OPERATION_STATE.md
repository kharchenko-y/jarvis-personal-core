# Jarvis — Current Operation State

Updated: **2026-09-06**

This is the highest-precedence compact operational handoff for the primary Jarvis development chat. It overrides older status/next-step statements when they conflict. Immutable proof documents remain authoritative for evidence they record.

## Repository

- Repository: `MarilynMonroe11/jarvis-personal-core`
- Canonical branch: `main`
- Latest fully hosted-verified runtime merge: `1900063aaf9b9ea3e1166efa2593c51579d849fe` (PR #12 Gmail first-live operator gate)
- Gmail staged proof merge: `fc917e3485789e2f4dbd495d20bb62801c3c7aed`
- Gmail production-preflight proof merge: `de6d359d965cfadd2a3a3e0ee7107e74eefd2c21`
- Gmail staged-proof post-merge CI `33993035816`: Ubuntu pass, Windows pass
- Gmail promotion-preflight post-merge CI `33993376418`: Ubuntu pass, Windows pass
- Local checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## Canonical production World State

Use only:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Do not substitute `jarvis-core\data\smoke-fallback.sqlite`.

Current production replay after Gmail promotion:

`93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`

## Calendar production — completed

Calendar is already promoted into canonical production World State and independently consumed by Morning Shadow. Do not repeat Calendar first-live, stage, promotion, or production proof.

Key immutable proofs:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/MORNING_SHADOW_CALENDAR_PRODUCTION_LIVE_PROOF_2026-09-05.md`

Calendar ↔ Moodle ↔ manual academic correlation is integrated. Identity remains explicit-confirmed or exact-normalized unique-title only; fuzzy/time-proximity guessing, silent overwrite, and auto-resolution are forbidden.

## Gmail architecture integrated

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

- verified source backup
- stage-derived candidate
- full Gmail World State verifier must be `verified_promotable`
- non-Gmail durable state preserved
- explicit `--apply`
- post-swap verification
- automatic replay-verified rollback on failure

Protocol: `docs/jarvis/GMAIL_PRODUCTION_PROMOTION_PROTOCOL.md`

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

Runbook: `docs/jarvis/GMAIL_MORNING_SHADOW_PRODUCTION_VERIFIER.md`

### PR #12 — bounded first-live Gmail operator gate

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

Protocol: `docs/jarvis/GMAIL_STAGE_OPERATOR_GATE.md`

## Gmail first real staged World State — COMPLETED

Do not rerun provider acquisition merely because chat context is missing.

Immutable proof:

`docs/jarvis/proofs/GMAIL_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-06.md`

Verified staged evidence:

- source account: `gmail.8bd6868c905077d10772a7d9`
- lookback: 7 days
- inserted: 5
- receipt/health counts: 4 / 1
- health state: `healthy`
- zero matching messages: false
- scope complete: true
- stage replay digest: `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`
- source World State unchanged: true
- non-Gmail durable state unchanged: true
- integrity `ok`, schema 3, active locks 0
- checkpoint/query/bootstrap/projection/replay lineage verified
- failure codes empty
- no raw body/HTML/headers/addresses/URLs persisted
- attachments not downloaded
- content trust `untrusted`; instruction authority `none`
- no external/Gmail/production write authority
- no Gmail-global / Teams absence authority
- final parent shell `halt + network=false`

## Gmail production-promotion preflight — COMPLETED

Immutable proof:

`docs/jarvis/proofs/GMAIL_PRODUCTION_PROMOTION_PREFLIGHT_PROOF_2026-09-06.md`

Verified preflight:

- retained stage re-verified `verified_stage_evidence`
- Gmail verifier `verified_promotable`
- source/stage/backup/candidate replay matched
- source↔backup digest matched
- stage↔candidate digest matched
- Gmail evidence digest matched
- non-Gmail state unchanged
- backup/candidate/manifest created and retained
- integrity `ok`, schema 3, locks 0
- network/provider/credentials absent
- production World State not mutated during preflight
- apply authority false during preflight

Retained artifacts:

- backup: `gmail-production-backup-20260906-002718.sqlite`
- manifest: `gmail-production-candidate-20260906-002718.sqlite.gmail-promotion.json`
- stage + stage manifest retained

## Gmail production promotion — COMPLETED

**Do not rerun promotion.**

Immutable proof:

`docs/jarvis/proofs/GMAIL_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-06.md`

The exact reviewed promotion manifest was applied offline with explicit `--apply`, then independently verified.

Apply evidence:

- status: `verified_production_gmail_state`
- source account: `gmail.8bd6868c905077d10772a7d9`
- production replay matched: true
- production replay digest: `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`
- stage replay digest match: true
- non-Gmail state unchanged: true
- Gmail evidence digest match: true
- Gmail verifier: `verified_promotable`
- integrity `ok`, schema 3, active locks 0
- entity/receipt/health counts: 5 / 4 / 1
- health state: `healthy`
- zero matching messages: false
- scope complete: true
- checkpoint/query/bootstrap/projection/replay lineage valid
- failure codes empty
- local promotion apply authorized: true
- production World State mutated: true
- rollback archive retained: true
- verified backup retained: true
- staged evidence retained: true
- network/provider/credentials false
- external/Gmail writes false
- Gmail-global / Teams absence authority false

Independent verifier immediately returned the same `verified_production_gmail_state` evidence with matching replay/Gmail/non-Gmail invariants.

Final shell:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

## Exact next operation

Next gate is **offline production Gmail → Morning Shadow verification**.

Do not perform another Gmail provider read. Do not rerun promotion.

Required boundary:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`
- no Gmail credential variables in process env
- no external-write flags present/authorized
- canonical DB path via existing config must remain `data\smoke-fallback.sqlite`
- Gmail account: `gmail.8bd6868c905077d10772a7d9`

Run the existing repository verifier:

`node .\jarvis-core\src\cli\verify-morning-shadow-gmail-production.js --gmail-account gmail.8bd6868c905077d10772a7d9 --horizon-days 14`

Required success status:

`verified_gmail_morning_shadow_health_integration`

The verifier must prove:

1. full production Gmail World State remains `verified_promotable`;
2. production DB is integrity `ok`, schema 3, locks 0, and read only during verification;
3. Gmail read-model durable contract aligns with full verifier;
4. Gmail changes only Morning Shadow source-health / overall-health surfaces;
5. the Morning Shadow semantic academic fingerprint is identical with Gmail enabled vs disabled;
6. Gmail semantic content remains unavailable and semantic recognition unauthorized;
7. `contentTrust=untrusted`, `instructionAuthority=none`;
8. no provider/network/credential/content logging/write/absence authority is used;
9. snapshot consistency is verified and any concurrent SQLite commit fails closed.

After a successful run, record an immutable Morning Shadow Gmail production proof and advance continuity again.

## Authority state

Standing development authority covers repository work and bounded local Jarvis World State development mutations that pass repository gates. It does not silently broaden provider authority.

- repository/development work: authorized
- bounded local Jarvis World State development mutations: authorized subject to verified gates
- first real Gmail staged provider read: completed under explicit approval
- repeat Gmail provider read: not authorized merely to refresh evidence
- Gmail production preflight: completed
- Gmail production promotion: completed
- Gmail production Morning Shadow verifier: next; offline/read-only
- Google Calendar writes: not authorized
- Gmail/Moodle/Teams/M365 external writes: not authorized
- broader OAuth scopes: not authorized
- arbitrary remote shell authority: not authorized
- Gmail/Teams/global absence claims: not authorized

## Other pending areas

- Gmail production Morning Shadow verifier: next
- manual ATDS/ISDB commitment local apply: pending
- Teams/M365 live ingestion: not started; current partial paths remain non-authoritative
