# Jarvis — Current Handoff

Updated: 2026-09-06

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
- PR #7 Gmail staged-first hardening: `20002c2582fa949e8c05ada7207aeadcece7bde1`
- PR #8 Gmail production-promotion gate: `e2d7a18faa0e01ac42f11f1c1bd6aff4930f4797`
- PR #9 Gmail health-only Morning Shadow: `17a0d842615b99e6340e5cd4741087c348a49196`
- PR #10 Gmail production → Morning Shadow verifier: `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`
- PR #12 bounded Gmail first-live operator gate: `1900063aaf9b9ea3e1166efa2593c51579d849fe`
- Gmail staged-proof merge: `fc917e3485789e2f4dbd495d20bb62801c3c7aed`
- Gmail promotion-preflight proof merge: `de6d359d965cfadd2a3a3e0ee7107e74eefd2c21`
- promotion-preflight post-merge CI `33993376418`: Ubuntu pass, Windows pass
- local checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## Global authority

- normal parent state: `JARVIS_OPERATION_MODE=halt`
- normal parent networking: `JARVIS_ALLOW_NETWORK=false`
- provider content: untrusted
- provider instruction authority: none
- external writes: not authorized by default
- Gmail writes: not authorized
- Calendar writes: not authorized
- bounded local Jarvis World State mutations may use repository-owned gates under standing development authority
- real provider reads remain separate authority boundaries
- arbitrary remote shell authority is not authorized

## Google Cloud / credentials — do not recreate

Existing local files:

- `data/credentials/gmail-desktop-client.json`
- `data/credentials/gmail-readonly.env`
- `data/credentials/google-calendar.env`

Reuse the existing Google Cloud project / Desktop OAuth client. Never ask the user to paste token/client-secret/auth-code contents.

## Canonical local World State

Use only:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Do not substitute `...\jarvis-core\data\smoke-fallback.sqlite`.

Current production replay after Gmail promotion:

`93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`

## Google Calendar — production complete

Calendar provider read, staged persistence, production promotion, Morning Shadow production verification and Calendar↔Moodle↔manual correlation are already complete. Do not repeat them merely because a chat lost memory.

Key proofs:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/MORNING_SHADOW_CALENDAR_PRODUCTION_LIVE_PROOF_2026-09-05.md`

Calendar correlation rules remain exact/explicit only; fuzzy identity, silent overwrite and auto-resolution are forbidden.

## Gmail first real staged World State — complete

The first provider-backed disposable Gmail stage was explicitly authorized by the user and completed successfully through the repository-owned PR #12 operator gate.

Proof:

`docs/jarvis/proofs/GMAIL_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-06.md`

Verified facts:

- source account: `gmail.8bd6868c905077d10772a7d9`
- lookback: 7 days
- receipt/health counts: 4 / 1
- health state: `healthy`
- zero matching messages: false
- scope complete: true
- stage replay digest: `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`
- source and non-Gmail durable state unchanged
- integrity `ok`, schema 3, locks 0
- checkpoint/query/bootstrap/projection/replay lineage verified
- no raw mail body/HTML/headers/addresses/URLs persisted
- attachments not downloaded
- content trust `untrusted`; instruction authority `none`
- no Gmail/external/production write authority
- no Gmail-global or Teams absence authority

Do not repeat provider acquisition merely to refresh evidence.

## Gmail production preflight — complete

Proof:

`docs/jarvis/proofs/GMAIL_PRODUCTION_PROMOTION_PREFLIGHT_PROOF_2026-09-06.md`

Retained promotion artifacts:

- backup: `gmail-production-backup-20260906-002718.sqlite`
- manifest: `gmail-production-candidate-20260906-002718.sqlite.gmail-promotion.json`
- staged Gmail DB + stage manifest retained

Preflight proved source/stage/backup/candidate replay alignment, source↔backup and stage↔candidate digest equality, Gmail evidence equality, non-Gmail durable preservation, integrity `ok`, schema 3, locks 0, and no network/provider/credentials.

## Gmail production promotion — complete

**Do not rerun promotion.**

Proof:

`docs/jarvis/proofs/GMAIL_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-06.md`

The reviewed promotion manifest was applied offline with explicit `--apply` and immediately followed by the independent production verifier.

Both apply and independent verifier returned:

- status: `verified_production_gmail_state`
- source account: `gmail.8bd6868c905077d10772a7d9`
- production replay matched
- replay digest: `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`
- stage replay digest matched
- non-Gmail state unchanged
- Gmail evidence digest matched
- Gmail verifier `verified_promotable`
- integrity `ok`, schema 3, active locks 0
- entity/receipt/health counts: 5 / 4 / 1
- health state `healthy`
- zero matching messages false
- scope complete true
- checkpoint/query/bootstrap/projection/replay-lineage invariants valid
- failure codes empty
- no network/provider/credentials
- no external/Gmail writes
- no Gmail-global / Teams absence authority

Apply additionally proved:

- production World State mutated: true
- rollback archive retained: true
- verified backup retained: true
- staged evidence retained: true

Final parent shell remained `halt + network=false`.

## Gmail → Morning Shadow architecture

PR #9 and PR #10 are already integrated and hosted-verified.

Policy:

- Gmail contributes privacy-minimal source-health / bounded delivery-presence only
- no subject/sender/body/URL/provider ID exposure in Morning Shadow
- receipts cannot create tasks/deadlines/announcements/schedule changes
- semantic content is unavailable
- semantic recognition is unauthorized
- `contentTrust=untrusted`
- `instructionAuthority=none`
- no absence/write/provider authority is created

Production verifier contract:

- full Gmail World State must still be `verified_promotable`
- true read-only store + read-only SQLite snapshot guard
- integrity `ok`, schema 3, locks 0
- Gmail durable read-model must align with full World State verifier
- Morning Shadow semantic fingerprint with Gmail enabled must equal baseline without Gmail
- only source-health / overall-health surfaces may differ
- same-connection `PRAGMA data_version` detects concurrent commit; concurrent mutation fails closed

Docs:

- `docs/jarvis/GMAIL_MORNING_SHADOW_CONSUMPTION_POLICY.md`
- `docs/jarvis/GMAIL_MORNING_SHADOW_PRODUCTION_VERIFIER.md`

## Exact next local gate

Run the already-integrated **offline/read-only production Gmail → Morning Shadow verifier**.

Boundary:

- parent `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`
- set `JARVIS_DB_PATH=.\data\smoke-fallback.sqlite`
- remove Gmail credential vars
- remove `JARVIS_EXTERNAL_WRITE_AUTHORIZED`, `JARVIS_ALLOW_WRITES`, `JARVIS_ALLOW_EXTERNAL_WRITES` entirely
- Gmail account: `gmail.8bd6868c905077d10772a7d9`
- horizon: 14 days

Command:

`node .\jarvis-core\src\cli\verify-morning-shadow-gmail-production.js --gmail-account gmail.8bd6868c905077d10772a7d9 --horizon-days 14`

Required status:

`verified_gmail_morning_shadow_health_integration`

On success, record immutable `MORNING_SHADOW_GMAIL_PRODUCTION_LIVE_PROOF_2026-09-06.md` and advance operation state. No new provider read or production mutation is needed.

## Moodle / Teams / manual commitments

- Moodle Maximum Context wave 1 complete/runtime verified
- Moodle wave 2 H5P/SCORM/Feedback/Databases/Choices live-verified empty only within exact audited structural scopes
- gradebook remains runtime denied (`nopermissions`), not empty
- Teams missed-activity mail bridge integrated/offline verified; authoritative Teams absence still forbidden
- confirmed manual resits: ATDS 2026-09-11 12:00 Europe/Vilnius; ISDB 2026-09-15 12:40 Europe/Vilnius

## Critical invariant

Read broadly, correlate deeply, write narrowly, never hide uncertainty.

Unknown != empty. Permission failure != empty. Stale != fresh. Bounded zero != global absence. Autonomy grows through named bounded operations, never arbitrary remote shell authority.
