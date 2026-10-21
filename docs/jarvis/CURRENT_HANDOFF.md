# Jarvis — Current Handoff

Updated: **2026-10-21 (current-pointer update; historical detailed body dated 2026-10-01)**

> **ACTIVE CONTINUITY OVERRIDE:** Before relying on the older material below, read [CURRENT_OPERATION_STATE.md](CURRENT_OPERATION_STATE.md) and [WORKSTREAM_COORDINATION.md](WORKSTREAM_COORDINATION.md), independently live-sync GitHub main and review active PRs. The [Main HQ ACQ-2 checkpoint dated 2026-10-17](MAIN_HQ_ACQ2_CONTINUITY_2026-10-17.md) is historical, NOT today's integration state. Latest GitHub main at this pointer: 55ffcf1840b9b18fcd4d60cd5ed7382790076136; ACQ-2C-0 CLOSED after Gate #870 4/4; pure-contract PR #145 remains Draft with Main HQ 6 semantic changes requested. No recurring provider read or operator-local Windows task authority follows.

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
- current canonical substantive main at this handoff: `1eeb6523a0cfd8e2cd0d8f5aca47022c0f083043`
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
- current docs/continuity branch: `docs/acq1-final-live-proof-closeout-2026-10-01`
- local checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## 2026-10-01 ACQ-1 final provider-backed proof checkpoint

This section supersedes older handoff statements that describe the authoritative ACQ-1 two-cycle proof as pending.

- corrected canonical execution baseline: `main@1eeb6523a0cfd8e2cd0d8f5aca47022c0f083043`;
- Issue #118 / PR #119 integrated canonical due/skip planning into the authoritative proof harness;
- exactly one final authorized provider-backed proof invocation executed; no automatic rerun occurred;
- result: `verified_two_cycle_live_proof`;
- `authoritativeLiveProof=true`;
- planning mode: `canonical_due_skip_recomputed_each_cycle`;
- proof sequence: `verified_two_cycle_sequence`, two cycles, continuity verified;
- cycle 1 refreshed only due sources: six Moodle policy keys plus Calendar registry/occurrences; Gmail was correctly skipped;
- cycle 1 provider telemetry: Moodle 68 provider HTTP attempts; Calendar 5 provider + 1 OAuth; Gmail 0 provider/OAuth attempts;
- cycle 2 replanned from the exact verified cycle-1 successor and skipped Moodle, Calendar and Gmail as fresh/not due;
- cycle 2 provider/OAuth attempts: zero for every source;
- coordinator retries: zero;
- recovery required: false;
- final replay: `f8a11a155f41e2109d958009e56b26b538bedfaaa0ed1b34def9ee1327dfbe61`;
- final owner/publication residue: none; leases 0; ingestion locks 0;
- provider/external writes, scheduler authority and model execution: false;
- Academic Refresh MCP v2 restored healthy and Running;
- ACQ-1 is complete and must not be rerun merely to refresh evidence;
- coverage remains partial and Gmail remains health-only.

Durable proof:

`docs/jarvis/proofs/ACQ1_FINAL_TWO_CYCLE_LIVE_PROOF_2026-10-01.md`

## 2026-10-01 Academic Refresh v2 integration/deployment checkpoint

This section supersedes older Academic Refresh implementation/deployment and CI-blocker wording below when it conflicts.

- PR #108 merged reviewed deadline-conflict review v1 + Academic Refresh v2.
- reviewed implementation head: `2dce35976847aea44407c1bdceab4a1a864ee541`.
- canonical main / merge commit: `b9abe146b404de14d66257ec08865ba6d2fa2629`.
- Astra #109 verdict: **PASS**.
- local exact-SHA verification before merge: focused 156/156, Moodle 88/88, Core 1218/1218, full verify PASS.
- GitHub Actions quota incident #104 resolved after the 2026-10-01 monthly reset; real protected pre-merge and post-merge hosted matrices passed.
- local production runtime is pinned to the exact canonical merge commit, not a moving branch.
- local full verify after deployment pin: Moodle 88/88, Core 1218/1218.
- `Jarvis Academic Refresh MCP` reports `academic-refresh-mcp-adapter-v2` and is Running.
- real ChatGPT tunnel read returns `academic-refresh-mcp-wire-v2` / `academic-refresh-v2` with `outcome=success`.
- public v2 state includes `deadlineConflictReviews`; assignment 3056 is review-required without a selected winner or urgency rewrite.
- deployment proof performed no provider acquisition and no World State mutation.
- current provider data has aged to stale/expired for Moodle, Calendar and Gmail; coverage remains partial and Gmail health-only.
- next live boundary remains supervised provider freshness/acquisition. Do not infer refresh authority from this deployment proof.

Durable proof:

`docs/jarvis/proofs/ACADEMIC_REFRESH_V2_CHATGPT_E2E_PROOF_2026-10-01.md`

## 2026-09-28 provider recovery + tunnel autostart checkpoint

This section is the current operational handoff and supersedes older provider-recovery/tunnel-runtime wording below when it conflicts.

### Provider recovery state

- canonical GitHub `main` at recovery-closeout start: `0acefd42402d76e523279bdfa033469bba7e62a7`; latest substantive runtime/process integration remains PR #100 / `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`
- Calendar bounded credential/registry probe: `verified_registry_read`
- Moodle bounded site-info probe: `verified_site_info`
- coordinated Moodle + Calendar refresh: `completed`, no recovery required, zero retries
- Moodle outcome: `verified / generation_advance`
- Calendar outcome: `verified / publication_complete`
- Gmail in that coordinated cycle: intentionally `skipped`
- post-cycle replay: matched
- ownership/publication: cleared
- leases: 0
- provider/external write authorization: false
- post-refresh ChatGPT read: `outcome=success`
- at that proof moment Moodle, Calendar and Gmail were `fresh_verified / fresh`
- coverage remained partial; Gmail remained health-only

Durable recovery proof:

`docs/jarvis/proofs/ACADEMIC_PROVIDER_RECOVERY_CLOSEOUT_2026-09-27.md`

### Academic Refresh transport and autostart state

- local Scheduled Task: `Jarvis Academic Refresh MCP`
- local endpoint: `127.0.0.1:8765`
- Secure MCP Tunnel profile: `jarvis-academic-refresh`
- persistent tunnel task: `Jarvis Academic Refresh Tunnel`
- tunnel control-plane key storage: Windows DPAPI under the current Windows user
- plaintext control-plane key is not stored in the launcher or GitHub
- tunnel launcher: `%LOCALAPPDATA%\Jarvis\start-academic-refresh-tunnel.ps1`
- task policy: at-logon, limited interactive user, restart up to 5 times at 1-minute intervals
- current-session proof: task `Running`, `LastTaskResult=267009`, exactly one matching `tunnel-client.exe`, doctor exit 0
- clean Windows sign-out -> sign-in proof: no manual tunnel command; a fresh ChatGPT `jarvis_academic_refresh` call returned `outcome=success`
- Issue #105: closed/completed for clean-logon autostart
- sleep/wake and reboot are not independently proven by this closeout and remain optional future hardening

Durable tunnel proof:

`docs/jarvis/proofs/ACADEMIC_REFRESH_TUNNEL_LOGON_AUTOSTART_PROOF_2026-09-28.md`

### Current source-health interpretation

The 2026-09-27 recovery was successful. By the 2026-09-28 post-logon read, the same admitted state had naturally aged beyond its freshness window:

- Moodle: `stale_verified / expired`
- Calendar: `stale_verified / expired`
- Gmail: `stale_verified / expired`
- coverage: partial
- Moodle retains `capability_unavailable` and `runtime_capability_denied`
- Gmail remains health-only; semantic content unavailable/unauthorized
- global absence claims remain forbidden

This is expected data aging, not evidence that provider recovery or the tunnel failed.

### Current blockers / follow-up

1. ACQ-1 is complete; do not repeat provider acquisition merely to refresh proof evidence.
2. Preserve Moodle title-vs-structured deadline conflicts and other provider contradictions without silently selecting a winner.
3. Characterize Moodle capability/runtime-denied warnings as partial coverage, not emptiness.
4. Gmail remains health-only until a separately reviewed semantic materialization/review gate exists.
5. Any future provider refresh remains a separate live-operation boundary; freshness aging is not standing authority to refresh.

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

`f8a11a155f41e2109d958009e56b26b538bedfaaa0ed1b34def9ee1327dfbe61`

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

The section below records an earlier workstream and is not the current active task. Current priorities and authority boundaries are defined by the 2026-09-28 checkpoint in `CURRENT_OPERATION_STATE.md`; provider acquisition remains explicit rather than a standing active task.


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
