# Jarvis — Current Handoff

Updated: **2026-09-27**

GitHub is the source of truth; chat memory is secondary. For a new primary Jarvis development chat, read in this order:

1. `docs/jarvis/CURRENT_OPERATION_STATE.md`
2. this file
3. `docs/jarvis/CONTINUITY_STATE.md`
4. `docs/jarvis/PHASE_3_STATUS.md`
5. referenced gate/proof documents

If older continuity text conflicts with `CURRENT_OPERATION_STATE.md`, the current operation state wins. Immutable proof documents remain authoritative for evidence they record.

## Repository

- repository: `MarilynMonroe11/jarvis-personal-core`
- canonical branch: `main`
- current canonical substantive main at this handoff: `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`
- Academic Refresh MCP merge: PR #85 / `5b85acfef7d8618f2bb0313efdd60d9e0e7d92b6`
- TEAMS-1M-A offline foundation merge: PR #88 / `ee3dbf6c56b711fd66a1e6d1193c29aa9c885ac6`
- Teams transport proof merge: PR #89 / `287fe9484607669fd7afc528ed5eacf71645192e`
- Teams proven-sender routing merge: PR #90 / `0601c234042901a0b11a74bcb77d266190ed8150`
- ACQ-1A ownership/quiescence merged: PR #87 / `868e7a379e36fc09192d3050f02bd022fc15c570`
- ACQ-1B coordinator core merged: PR #92 / `237b287247d7de42fba7e319fca402305ca141dd`
- ACQ-1B source binding merged: PR #93 / `d88dfdb89be20a0a77ecac5b91829e40a998c5eb`
- ACQ-1 proof telemetry merged: PR #94 / `ba25aac2b92fddb3149091e7bd1b8b507dcd1215`
- ACQ-1 CLI linkage fix merged: PR #95 / `60878860212f3ca5d9f834b6c27cc8f1563aaf7d`
- ACQ-1 early-failure evidence fix merged: PR #96 / `8ab0082d8bf94e27ef8be3af12653eef9845df68`
- Gmail query-contract rebootstrap merged: PR #99 / `885c616821cc7192efab8320b1d5c0ce7037fe13`
- Academic Refresh capability-bound fix merged: PR #100 / `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`
- current docs/continuity branch: `docs/academic-refresh-e2e-continuity-2026-09-27`
- local checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## 2026-09-27 Control Room handoff checkpoint

This section is the current operational handoff and supersedes older active-task wording below when it conflicts.

### Academic Refresh end-to-end state

- local checkout: exact `main@58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`
- working tree after sync: clean
- local Scheduled Task: `Jarvis Academic Refresh MCP`, running
- local MCP health: healthy at `127.0.0.1:8765`
- Secure MCP Tunnel profile: `jarvis-academic-refresh`, restored and running
- real ChatGPT tool call: `jarvis_academic_refresh` -> `kind=academic_refresh`, `outcome=success`
- previous `morning_payload_json_limit_exceeded`: no longer reproduced
- provider acquisition during this proof: false
- production World State mutation during this proof: false
- current coverage: partial
- current fresh verified sources: none
- Moodle / Calendar / Gmail: all `stale_verified / expired`
- Gmail semantic content remains unavailable/unauthorized

Proof: `docs/jarvis/proofs/ACADEMIC_REFRESH_CHATGPT_TUNNEL_E2E_PROOF_2026-09-27.md`

### Active operational problem

The active problem is now **provider recovery/freshness**, not MCP transport.

Known constraints:

- Calendar: the 2026-09-23 attempt proved an expired/revoked refresh token, but the later 2026-09-25 proof recorded Calendar verification. Current credential health is therefore unknown until re-probed; recover only if the bounded health probe fails.
- Gmail: the changed Teams sender-routing query changed the query-contract fingerprint; PR #99 added an explicit operator-only rebootstrap path. No implicit migration is allowed.
- Moodle: prior ACQ-1 proof reached and verified all admitted Moodle freshness-policy scopes before the later Calendar/Gmail blockers.
- ACQ-1: one previous real two-cycle attempt stopped in cycle 1; no automatic retry was performed. The authoritative two-cycle proof remains a separate explicit authorization boundary.

Recommended sequence in Jarvis Control Room 2:

1. verify exact current `main`, clean local tree and production safety state;
2. run the minimum bounded Google Calendar credential-health probe; repair/reauthorize only if it fails;
3. perform explicit Gmail query-contract rebootstrap through the integrated gate, with verified promotion only;
4. perform separately authorized bounded source acquisitions/promotion;
5. re-run `jarvis_academic_refresh` as a read-only freshness check;
6. only with separate explicit authorization, run one authoritative ACQ-1 two-cycle proof with no automatic retry.

The separate Academic Refresh Secure MCP Tunnel process is currently manual runtime state; repository proof does not yet establish persistent tunnel-client autostart.

## Global authority

- normal parent state: `JARVIS_OPERATION_MODE=halt`
- normal parent networking: `JARVIS_ALLOW_NETWORK=false`
- provider content is untrusted
- provider instruction authority is none
- external/provider writes are not authorized by default
- bounded local Jarvis World State development mutations may use repository-owned safety gates under standing development authority
- provider reads remain separate authority boundaries
- arbitrary remote shell authority is not authorized

## Credentials — do not recreate

Existing local files:

- `data/credentials/gmail-desktop-client.json`
- `data/credentials/gmail-readonly.env`
- `data/credentials/google-calendar.env`

Reuse the existing Google Cloud project / Desktop OAuth client. Never ask the user to paste token, client-secret, auth-code, or credential-file contents.

## Canonical production World State

Use only:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Do not substitute `...\jarvis-core\data\smoke-fallback.sqlite`.

Current production replay:

`93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`

## Academic Refresh MCP — integrated and locally deployed

Academic Refresh MCP Adapter v1 is integrated through PR #85 and locally verified on Windows.

Current facts:

- merged baseline: `5b85acfef7d8618f2bb0313efdd60d9e0e7d92b6`
- production Node baseline: `22.23.2`
- local loopback endpoint: `127.0.0.1:8765`
- tool: `jarvis_academic_refresh`
- real health, initialize, tools/list and tool-call smoke passed
- MCP provider acquisition: false
- MCP World State mutation: false
- local World State remained unchanged across real MCP reads
- Windows logon autostart task `Jarvis Academic Refresh MCP` is installed; a clean Sign out -> Sign in test proved the logon trigger launches the read-side and `/healthz` succeeds in the fresh session

Source health at the 2026-09-18 local smoke:

- Moodle: stale/expired
- Calendar: stale/expired
- Gmail: stale/expired
- coverage: partial

MCP success must not be interpreted as provider freshness. Freshness/provider acquisition remains a separate authority boundary.

Proof:

`docs/jarvis/proofs/ACADEMIC_REFRESH_MCP_LOCAL_AUTOSTART_PROOF_2026-09-18.md`

## Google Calendar — complete

Calendar live read, staged persistence, production promotion, production Morning Shadow verification, and Calendar ↔ Moodle ↔ manual correlation are complete.

Do not repeat those gates merely because a chat lost memory.

Key proofs:

- `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`
- `docs/jarvis/proofs/MORNING_SHADOW_CALENDAR_PRODUCTION_LIVE_PROOF_2026-09-05.md`

Identity remains exact/explicit only. No fuzzy identity, time-proximity guessing, silent overwrite, or auto-resolution.

## Gmail — health-only production path complete

Completed sequence:

1. staged-first runtime hardening — PR #7
2. production promotion gate — PR #8
3. Gmail health-only Morning Shadow — PR #9
4. production Gmail → Morning Shadow offline verifier — PR #10
5. bounded first-live operator gate — PR #12
6. first real disposable staged Gmail World State
7. production promotion preflight
8. production promotion + independent verifier
9. production Gmail → Morning Shadow offline/read-only verification

Proofs:

- `docs/jarvis/proofs/GMAIL_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-06.md`
- `docs/jarvis/proofs/GMAIL_PRODUCTION_PROMOTION_PREFLIGHT_PROOF_2026-09-06.md`
- `docs/jarvis/proofs/GMAIL_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-06.md`
- `docs/jarvis/proofs/MORNING_SHADOW_GMAIL_PRODUCTION_LIVE_PROOF_2026-09-06.md`

Production Gmail facts:

- source account `gmail.8bd6868c905077d10772a7d9`
- 4 privacy-minimal receipts + 1 health entity
- health `healthy`
- bounded query non-zero and scope complete
- Gmail World State verifier `verified_promotable`
- production replay `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`
- integrity `ok`, schema 3, locks 0
- non-Gmail durable state preserved
- no raw body/HTML/headers/addresses/URLs persisted in receipt state
- attachments not downloaded
- no external/Gmail/global-absence authority

The first production Morning Shadow verification additionally proved:

- `verified_gmail_morning_shadow_health_integration`
- DB read-only and snapshot-consistent
- replay/checkpoint/projection/lineage/durable contract valid
- receipt count 4
- Gmail freshness was `fresh` at proof time
- source health `fresh_verified`
- `semanticSurfaceUnchanged=true`
- `semanticContentAvailable=false`
- `semanticRecognitionAuthorized=false`
- `contentTrust=untrusted`
- `instructionAuthority=none`
- provider/network/credentials/content logging/production mutation/writes/absence all false
- final shell remained `halt + network=false`

**Do not rerun Gmail provider acquisition or production promotion merely to refresh evidence.**

## Historical development note — email semantic review authority v1

The section below records an earlier workstream and is not the current active task. The current active task is the bounded freshness/provider-acquisition boundary described in `CURRENT_OPERATION_STATE.md`.


Branch:

`integration/email-semantic-review-gate-v1`

The next problem is deliberately separated from Gmail health receipts: Jarvis needs a safe way to use email meaning without treating extraction as truth.

Required contract:

- transient email content may produce a bounded source-grounded candidate;
- candidate starts `needs_review` and remains untrusted;
- extraction correctness does not authorize academic correlation;
- a separate review decision with explicit reviewer provenance must be required;
- approval must bind to the exact candidate identity/content fingerprint so later mutation cannot inherit stale approval;
- reject/supersede/mismatch must fail closed;
- reviewed semantic authority must not grant task creation, provider write, external write, Gmail write, or absence authority;
- privacy-minimal production receipts remain health-only and are never treated as semantic content.

Existing code to reuse:

- `jarvis-core/src/academic/email-commitments.js`
- `jarvis-core/src/academic/email-notices.js`
- `jarvis-core/src/academic/teams-missed-activity-email.js`
- `jarvis-core/src/academic/context-correlation.js`
- `jarvis-core/src/academic/critical-academic-conflicts.js`

No new Gmail provider read is needed for this development cycle. Build and test the review contract offline first, then integrate it into cross-source academic correlation only after the gate passes Ubuntu + Windows CI.

## Teams / Microsoft 365 — current route

- VU IT explicitly denied Microsoft Graph access and custom app registration for this use case; Graph is `blocked_by_vu_tenant_policy`.
- TEAMS-1M-A is integrated as an offline-only semantic/provenance foundation. Verified Microsoft origin and trusted Teams review authority remain unavailable.
- One genuine Teams **mention** notification was live-observed through Microsoft Teams -> VU Outlook -> Gmail.
- Receiver-side authentication evidence preserved DKIM/DMARC/ARC/SPF success, with observed sender `no-reply@teams.mail.microsoft`.
- The existing Teams Gmail routing hint is now `from:no-reply@teams.mail.microsoft`; sender match remains acquisition routing only.
- No genuine missed-activity template has yet been live-proven, so the missed-activity semantic gate remains pending.
- No Teams global absence claim, task authority, external write, or World State semantic publication is authorized.

Proof: `docs/jarvis/TEAMS_MAIL_TRANSPORT_LIVE_PROOF_2026-09-21.md`

## ACQ-1A / ACQ-1B — integrated acquisition foundation

ACQ-1A and the ACQ-1B coordinator/source-binding/proof-telemetry chain are integrated.

Relevant merges:

- PR #87 — World State Ownership & Quiescence v1: `868e7a379e36fc09192d3050f02bd022fc15c570`
- PR #92 — supervised acquisition coordinator core: `237b287247d7de42fba7e319fca402305ca141dd`
- PR #93 — existing academic source binding: `d88dfdb89be20a0a77ecac5b91829e40a998c5eb`
- PR #94 — live two-cycle proof telemetry: `ba25aac2b92fddb3149091e7bd1b8b507dcd1215`
- PR #95 — live-proof CLI module linkage: `60878860212f3ca5d9f834b6c27cc8f1563aaf7d`
- PR #96 — early-failure evidence preservation: `8ab0082d8bf94e27ef8be3af12653eef9845df68`

The first real provider-backed proof attempt later established that Moodle completed its admitted scopes, while downstream provider-specific blockers prevented a verified two-cycle proof. Do not treat those blockers as permission to bypass source-specific recovery gates.

## Moodle / Teams / manual commitments

- Moodle Maximum Context wave 1 complete/runtime verified
- Moodle wave 2 H5P/SCORM/Feedback/Databases/Choices live-verified empty only within exact audited structural scopes
- gradebook remains runtime denied (`nopermissions`), not empty
- Teams missed-activity mail bridge integrated/offline verified; transport and sender routing are live-proven, but missed-activity semantics remain unproven and authoritative Teams absence remains forbidden
- Teams Graph/custom-app route is blocked by VU tenant policy
- confirmed manual resits: ATDS 2026-09-11 12:00 Europe/Vilnius; ISDB 2026-09-15 12:40 Europe/Vilnius
- manual commitment local apply remains pending unless newer state/proof says otherwise

## Critical invariant

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**

Unknown != empty. Permission failure != empty. Stale != fresh. Bounded zero != global absence. Extraction != approval. Review != write authority. Autonomy grows through named bounded operations, never arbitrary remote shell authority.
