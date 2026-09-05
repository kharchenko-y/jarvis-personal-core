# Jarvis — Current Operation State

Updated: **2026-09-06**

This is the highest-precedence compact operational handoff for the primary Jarvis development chat. It overrides older status/next-step statements when they conflict. Immutable proof documents remain authoritative for evidence they record.

## Repository

- Repository: `MarilynMonroe11/jarvis-personal-core`
- Canonical branch: `main`
- Latest fully hosted-verified runtime merge: `1900063aaf9b9ea3e1166efa2593c51579d849fe` (PR #12 Gmail first-live operator gate)
- Latest canonical main pulled before real Gmail stage: `5e515c6608846d3f3c6c115ca5d9fc7c791bf0eb`
- PR #12 pre-merge CI `33990697988`: Ubuntu pass, Windows pass
- PR #12 post-merge CI `33990861139`: Ubuntu pass, Windows pass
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

Integrated and hosted-verified, but **not yet applied to the real Gmail stage**.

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

User explicitly approved the first real Gmail staged read, and the repository-owned PR #12 operator gate was executed successfully against a fresh disposable stage derived from the canonical production World State.

Immutable proof:

`docs/jarvis/proofs/GMAIL_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-06.md`

Preflight evidence:

- status: `staged_snapshot_verified`
- source replay matched: true
- stage replay matched: true
- replay digest match: true
- non-Gmail durable state unchanged: true
- schema: 3
- active locks: 0
- network used: false
- credentials loaded: false
- production World State mutated: false
- structural counts before Gmail stage: runs 36, events 364, checkpoints 20, currentEntities 319, projectionScopes 20, scopeCommits 28, scopeCommitMembers 539, staleProjectionScopes 0

First real bounded Gmail staged evidence:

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
- projection status: `verified`
- stage replay digest: `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`
- source World State unchanged: true
- non-Gmail durable state unchanged: true
- SQLite integrity: `ok`
- schema: 3
- active locks: 0
- checkpoint present/valid: true/true
- query contract bound: true
- bootstrap provenance present: true
- projection valid: true
- replay eligible: true
- verification lineage valid: true
- failure codes: empty

Privacy / authority remained bounded:

- provider content persisted to disposable stage: true
- provider content persisted to production: false
- raw body/HTML/headers/addresses/URLs: not persisted
- attachments: not downloaded
- provider content returned/logged: false/false
- content trust: `untrusted`
- instruction authority: `none`
- external/Gmail/production writes authorized: false/false/false
- stage promotion authorized: false
- Gmail-global absence authority: false
- Teams absence authority: false
- parent environment mutation attempted: false
- secret values printed: false

Final parent shell state was verified:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

### Retained disposable stage

The real Gmail disposable stage and `.gmail-stage.json` manifest were retained under local `data\stages` as instructed. The exact path was intentionally not printed in privacy-minimal operator evidence.

If the current PowerShell session still exists, reuse its exact `$stage` value. If not, do **not** guess by filename alone: locate candidate `gmail-first-live-*.sqlite` + manifest pairs and run the repository verifier/preflight binding before using one.

## Exact next operation

Next gate is **offline Gmail production-promotion preflight only**.

Do not perform another Gmail provider read. Do not promote in the same command as preflight.

Required boundary:

- parent `JARVIS_OPERATION_MODE=halt`
- parent `JARVIS_ALLOW_NETWORK=false`
- no Gmail credential variables in process env
- no external-write flags
- exact retained verified Gmail stage + manifest
- canonical production source unchanged since stage proof

Next sequence:

1. identify the exact retained verified Gmail stage without guessing;
2. run the repository-owned Gmail production-promotion **prepare/preflight** CLI offline;
3. require stage evidence still `verified_promotable`, source unchanged, non-Gmail durable state unchanged, integrity `ok`, schema 3, active locks 0;
4. create/verify backup and candidate only as allowed by the existing protocol;
5. review promotion preflight evidence;
6. **do not run `--apply` until that preflight evidence has been reviewed as a separate decision**.

No provider/network access is required for promotion preflight.

## Authority state

Standing development authority covers repository work and bounded local Jarvis development mutations that pass repository gates. It does not silently broaden provider authority.

- repository/development work: authorized
- bounded local Jarvis World State development mutations: authorized subject to verified gates
- first real Gmail staged provider read: completed under explicit approval
- repeat Gmail provider read: not authorized by this proof; do not rerun without a new reason/decision
- Gmail production promotion: not yet executed; separate gate/preflight review required
- Google Calendar writes: not authorized
- Gmail/Moodle/Teams/M365 external writes: not authorized
- broader OAuth scopes: not authorized
- arbitrary remote shell authority: not authorized
- Gmail/Teams/global absence claims: not authorized

## Other pending areas

- Gmail offline production-promotion preflight: next
- Gmail production promotion: after verified preflight review
- Gmail production Morning Shadow verifier: after successful production promotion
- manual ATDS/ISDB commitment local apply: pending
- Teams/M365 live ingestion: not started; current partial paths remain non-authoritative
