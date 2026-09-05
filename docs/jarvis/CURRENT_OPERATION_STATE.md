# Jarvis — Current Operation State

Updated: **2026-09-05**

This is the compact operational handoff for the primary Jarvis development chat. It overrides older status/next-step statements in longer continuity documents when they conflict. Immutable proof documents remain authoritative for the evidence they record.

## Current repository state

- Repository: `MarilynMonroe11/jarvis-personal-core`
- Canonical branch: `main`
- Latest fully hosted-verified runtime merge: `1900063aaf9b9ea3e1166efa2593c51579d849fe`
- PR #7 Gmail staged-first hardening merge: `20002c2582fa949e8c05ada7207aeadcece7bde1`
- PR #8 Gmail production-promotion gate merge: `e2d7a18faa0e01ac42f11f1c1bd6aff4930f4797`
- PR #9 Gmail health-only Morning Shadow merge: `17a0d842615b99e6340e5cd4741087c348a49196`
- PR #10 Gmail production → Morning Shadow verifier merge: `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`
- PR #12 bounded Gmail first-live operator gate merge: `1900063aaf9b9ea3e1166efa2593c51579d849fe`
- PR #12 final pre-merge CI: `33990697988` — Ubuntu pass, Windows pass
- PR #12 post-merge CI: `33990861139` — Ubuntu pass, Windows pass
- Local Windows checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## Canonical World State

Canonical local production database:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Do not substitute the smaller workspace-local `jarvis-core\data\smoke-fallback.sqlite`.

## Calendar production — completed

Calendar is already a verified canonical production source. Do **not** repeat the first-live stage or production promotion merely because a new chat lacks memory.

Immutable proofs:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_PREFLIGHT_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/MORNING_SHADOW_CALENDAR_PRODUCTION_LIVE_PROOF_2026-09-05.md`

Verified production facts:

- status: `verified_production_calendar_state`
- replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- non-Calendar durable state unchanged: true
- SQLite integrity: `ok`
- schema: 3
- active locks: 0
- registry count: 4
- occurrence count: 17
- registry/occurrence projections + checkpoints + commits aligned
- bounded local production mutation: completed successfully
- promotion itself used no provider/network access
- Calendar/external writes remained unauthorized

Morning Shadow production proof:

- status: `verified_calendar_morning_shadow_integration`
- Calendar World State consumed: true
- schedule-role calendars: 2
- reference-role calendars: 2
- schedule-role occurrences: 9
- reference-role occurrences: 8
- time-blocking occurrences: 9
- freshness at proof time: `expired`
- source health: `stale_verified`
- no provider read/network/credentials during verifier
- no production mutation during verifier
- no schedule/global absence authority

## Calendar ↔ Moodle ↔ manual correlation — integrated

The cross-source correlation layer is integrated and hosted-verified.

Rules remain:

- explicit confirmed links or exact-normalized unique-title identity only
- no fuzzy matching / time-proximity guessing
- agreement is separate from conflict/change
- critical/high disagreements remain review-only
- no silent overwrite or auto-resolution
- stale/partial evidence remains visible

## Gmail architecture — code complete through bounded first-live operator execution

### Provider/acquisition evidence already proven

- exact OAuth scope: `https://www.googleapis.com/auth/gmail.readonly`
- local credential file: `data/credentials/gmail-readonly.env`
- 7-day bounded provider acquisition dry-run verified
- matched/acquired: 4
- duplicates: 0
- pagination not truncated
- body coverage not limited
- bounded scope complete
- checkpoint candidate eligible
- provider content not persisted/logged in dry-run
- Gmail/API writes unauthorized
- Gmail-global and Teams absence authority false

### PR #7 — staged-first hardening

Integrated and hosted-verified:

- source-bound disposable stage manifest
- source/stage replay verification before provider access
- stage-only persistence
- offline stage verifier
- non-Gmail durable digest
- fail-before-SQLite/provider authority boundary
- stage/source drift checks before credential loading
- privacy-minimal operator output
- zero-message does not become global absence

### PR #8 — production promotion gate

Integrated and hosted-verified but **not executed locally for Gmail**:

- verified source backup
- stage-derived promotion candidate
- full Gmail World State verifier must be `verified_promotable`
- non-Gmail durable state preserved
- explicit `--apply`
- post-swap verification
- automatic replay-verified rollback on failure

### PR #9 — Gmail health-only Morning Shadow consumption

Integrated and hosted-verified:

- Gmail contributes only privacy-minimal health / bounded delivery-presence evidence
- no subject/sender/body/URL/provider ID exposure
- semantic content unavailable
- semantic recognition unauthorized
- Gmail receipts cannot create tasks/deadlines/announcements/schedule changes
- materialized invalid state is `incomplete`, not fake empty/fresh
- no new provider/write/absence authority

### PR #10 — independent production Gmail → Morning Shadow verifier

Integrated and hosted-verified:

- full Gmail World State verifier required first
- true read-only World State facade
- Morning Shadow semantic surface must be identical with Gmail disabled/enabled
- only source-health / overall-health may change
- separate read-only SQLite snapshot guard across the verification window
- same-connection `PRAGMA data_version` detects concurrent SQLite commits
- concurrent commit fails closed as `world_state_changed_during_verification`
- success reports `snapshotConsistencyVerified=true`, `concurrentCommitDetected=false`
- raw WAL/SHM sidecar byte identity is intentionally **not** the race invariant

Runbook:

`docs/jarvis/GMAIL_MORNING_SHADOW_PRODUCTION_VERIFIER.md`

### PR #12 — bounded first-live Gmail operator gate

Integrated and fully hosted-verified on Ubuntu + Windows.

Protocol:

`docs/jarvis/GMAIL_STAGE_OPERATOR_GATE.md`

The operator shell remains `halt + network=false`. The repository gate itself launches exactly two fixed child processes:

1. one live staged child with `read_only + network=true`;
2. one independent verifier child with `halt + network=false`.

Safety properties:

- parent Gmail credential variables and external-write flags must be absent;
- child environments are allowlist-based and do not inherit unrelated secrets;
- stage/source replay and non-Gmail durable-state binding are re-proved before credential loading;
- exactly one live child is attempted; no automatic provider retry;
- live evidence and offline verifier evidence must agree;
- provider-derived state is persisted only to the disposable stage;
- production World State write authority remains false;
- stage promotion remains false;
- Gmail/Teams/global absence authority remains false;
- provider content remains untrusted with no instruction authority.

CI regression found and fixed before merge: the synthetic test harness bypassed the real staged-live CLI wrapper and therefore omitted `secretValuesPrinted=false`. The strict production evidence validator was preserved; only the harness was changed to model the real CLI-shaped evidence.

## Real Gmail execution state — critical

**No real provider-backed Gmail World State stage has yet been executed against the user's canonical local World State.**

**No real Gmail production promotion has been prepared or applied locally.**

Therefore the Gmail production → Morning Shadow verifier has not been run against real promoted Gmail production state either.

Do not claim otherwise.

## Exact next local operation

The next technical gate is **first real Gmail disposable staged evidence**. It includes a real external Gmail provider read, so generic development instructions do not silently authorize it. Execute it only after the user explicitly approves the bounded live Gmail staged read.

Once explicitly approved:

1. pull current `main`; require clean working tree;
2. parent shell must remain `JARVIS_OPERATION_MODE=halt`, `JARVIS_ALLOW_NETWORK=false`;
3. remove Gmail credential variables and external-write flags from the parent process env;
4. confirm canonical source and `data\credentials\gmail-readonly.env` exist;
5. create a fresh stage path under `data\stages`; do not reuse an existing stage/manifest;
6. run `prepare-gmail-readonly-stage.js --source <canonical> --stage <fresh-absolute-stage>`;
7. review preflight and require source/stage replay match, replay digest equality, non-Gmail state unchanged, integrity `ok`, schema 3, active locks 0;
8. while the **parent remains `halt + network=false`**, run exactly one repository-owned operator command:

   `node .\jarvis-core\src\cli\execute-gmail-readonly-stage-gate.js --stage <fresh-absolute-stage> --env .\data\credentials\gmail-readonly.env --lookback-days 7`

9. require final operator status `verified_stage_evidence`, independent live/verifier agreement, source/non-Gmail unchanged, and all production/write/absence authorities false;
10. retain the disposable stage + manifest for review;
11. do **not** run Gmail production promotion in the same step.

Do not manually toggle the parent shell to live mode anymore; PR #12 owns the bounded child authority transition.

If the operator gate fails, do not blindly rerun. Diagnose the bounded error code first. A zero or failed acquisition never proves Gmail-global or Teams absence.

## Authority state

The user's standing instruction authorizes Jarvis development, including repository work and bounded local production mutations that are part of verified development workflows.

This does **not** silently broaden external provider authority:

- local repository/development work: authorized
- bounded local Jarvis World State development mutations: authorized subject to repository gates
- real Gmail provider read for first staged persistence: requires explicit user approval
- Google Calendar writes: not authorized
- Gmail/Moodle/Teams/M365 external writes: not authorized
- broader OAuth scopes: not authorized
- arbitrary remote shell authority: not authorized
- Gmail/Teams/global absence claims: not authorized

## Other pending areas

- Gmail first real staged World State ingestion: technically ready; explicit live-read approval pending
- Gmail production promotion: after separately reviewed stage proof only
- Gmail production Morning Shadow verifier: after verified Gmail production promotion only
- manual ATDS/ISDB commitment local apply: pending
- Teams/M365 live ingestion: not started; partial paths remain non-authoritative
