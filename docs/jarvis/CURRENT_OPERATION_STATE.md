# Jarvis — Current Operation State

Updated: **2026-10-17** (Main HQ / GitHub continuity reconciliation)

This is the highest-precedence compact operational handoff. **Always LIVE-SYNC GitHub main, issues, branches and CI before acting.** This is a point-in-time snapshot, not a recurring provider grant. Full dated evidence and exact source links:

[Main HQ ACQ-2 continuity checkpoint](MAIN_HQ_ACQ2_CONTINUITY_2026-10-17.md).

Historical ACQ-1 and Academic Refresh details remain available in CURRENT_HANDOFF.md, CONTINUITY_STATE.md and immutable proofs. Older October 3 claims that ACQ-2A implementation had not yet begun are superseded.

## Canonical repository / integration

- Repository: MarilynMonroe11/jarvis-personal-core; protected main.
- **Confirmed main at this checkpoint: 22b97301dbece63973c84e905217333f713c3c9c**. Do not reuse this SHA without new live-sync.
- PR #137 / ACQ-2C-0 merged at that commit with exact reviewed PR head 687bba9352f7d165122fb02b18e718db8af631e3.
- C0 F2/F3/F4 fixes now in main: current journal admission reread/CAS, conservative trailing budget and protected uncertain evidence; ACQ-2B synthetic strict v2 journal handling.
- **Gate #860**: premerge 4/4 PASS, run 39014311152.
- **Gate #861**: postmerge **2/4 FAIL**, run 39016718278. Both Ubuntu lanes PASS; both Windows lanes fail synthetic hosted lifecycle test #1080 on fixture receipt inventory difference. Separate B4 #1081 PASS. This is an unresolved postmerge gate, NOT a completed C0 release.
- **Issue #136 remains OPEN**, and corrective Reliability Lab scope is authorized in **Issue #138**. User has forwarded the #138 task to the lab; check GitHub for actual branch/PR. Do not declare closure without exact new PR review plus accepted postmerge CI.

## Active ownership and collision constraints

- **Main HQ / primary-development:** authority for architecture, code scope, reviewed integration, canonical docs, merges, operational gates.
- **Reliability Lab:** Issue #138, proposed branch fix/acq2c0-postmerge-windows-receipt-race-v1. Initially owns **only** jarvis-core/test/scheduled-acquisition-windows-lifecycle.test.js; diagnose receipt-inventory drift and fix hosted negative verification without weakening Task Scheduler/teardown invariants. Do not change manager/worker/scripts/workflow without new Main-HQ addendum.
- **Codex Astra / security-review:** finished cross-cutting ACQ-2C audit in Issue #135 comment #6215934798; implementation package proposals beyond C0 remain unauthorised.
- **Issue #132 / CI-R1:** open, independent earlier Windows timing/retirement-residue investigation. Do not dispatch concurrent changes to the same Windows lifecycle test without coordination.
- **Issue #129 / ACQ-2B local proof:** remains open. Synthetic task on user's Windows was last reported Disabled/False; no fresh inspection after that point.
- Feature Lab and other workstreams are not granted provider/task authority by an ownership entry.

## ACQ program milestones

**ACQ-1 — COMPLETE.** Authorized provider-backed two-cycle proof on 2026-10-01: canonical due Moodle and Calendar read in first cycle, second all-fresh no-op, zero later provider attempts, verified replay and no recovery residue. This evidence does not authorize recurring acquisition. Proof: docs/jarvis/proofs/ACQ1_FINAL_TWO_CYCLE_LIVE_PROOF_2026-10-01.md. Do NOT rerun ACQ-1 to recreate context.

**Academic Refresh v2 — READ SIDE ALREADY PROVEN.** Local MCP/secure tunnel historically works as read-only access to admitted production state; does not perform fresh provider reads, and may legitimately show expired/stale data. Gmail remains health-only; source coverage remains partial, no global absence claims.

**ACQ-2 architecture — RATIFIED.** Fixed local reconciliation tick, independent freshness vs read-attempt eligibility, finite recurring grant, one-time state/plan-bound invocation, scheduler single-flight, separate operational journal, zero coordinator retries, monotonic runtime deadlines and durable UTC receipts. Contract: ACQ2_SCHEDULED_ACQUISITION_CONTRACT_V1.md.

**ACQ-2A — integrated offline scheduler and admission foundation.** A local tick alone does not contact providers.

**ACQ-2B — integrated synthetic Windows path.** Actual headless awake/unlocked and locked-but-awake operator proofs passed previously. Attempted Sleep/Resume instead entered Away Mode; S3, reboot/logon and safe disabled legacy-v1 teardown are not closed (#129). Hosted CI is not local operator-laptop evidence.

**ACQ-2C-0 — MERGED BUT NOT POSTMERGE-VERIFIED.** Exact seven-file code scope merged via PR #137; #138 correction in progress; #136 cannot close yet.

**ACQ-2C live recurring provider acquisition — NOT YET AUTHORIZED OR IMPLEMENTED.** No real automatic Moodle/Calendar/Gmail scheduled read claim. The existing ACQ-2B worker is synthetic, not a production executor.

## Next integration sequence

1. Review Issue #138 forensic outcome and corrected PR; require fail-closed negative cases, exact-head four-lane CI, Main-HQ controlled merge, then genuine postmerge green CI. Close #136 only after this.
2. Next code package proposal: **C1 outcome and clock contracts** (Astra F5/F9). First ratify per-unit result/failed/not-attempted contract and monotonic vs UTC semantics; exact file ownership separately authorized.
3. Follow-up C2 request/OAuth transport budgets and Retry-After; C3 local source/credential identity attestations; C4 closed ACQ-1 one-cycle production bridge; C5 truthful read-only acquisition status; W1/R1 Windows containment/reliability; C6 separate disabled-first production task and finite live proof; C7 release runbook.
4. Do not auto-create all proposed branches or grant future packages. Do not merge unfinished historic PRs (#40/#41/#43/#46/#48) into acquisition without separate decisions.

## Operator product objective

First genuinely usable Jarvis release must **locally and autonomously refresh verified academic World State**, only from authorized Moodle, Google Calendar and Gmail health/query scopes. User must see per-source last actual provider contact, source freshness/health/coverage, errors and uncertainty. Naturally due read, all-fresh zero-call no-op, expired/revoked/pause zero-access, bounded recovery, identity and process containment must be proven.

A ChatGPT-only scheduled study brief does not satisfy the accepted product scope. No premature "ready" or fabricated fresh-absence claim.

## Exact safety posture

- Offline/default: JARVIS_OPERATION_MODE=halt; JARVIS_ALLOW_NETWORK=false.
- Protected task **Jarvis Academic Refresh MCP**: independent read-only transport; **never touch, stop, disable or repoint**.
- Synthetic task **Jarvis ACQ2B Synthetic Lifecycle**: operator's last confirmed state Disabled/False; do not assume current state, and **do not manipulate it** under docs/CI authorization.
- Existing v1 scheduler journals are legacy untrusted accounting; fail closed, no auto-migration/erase/teardown. Version v2 is only for new safely initialized journals.
- Current local Calendar OAuth / provider identity readiness is unproven; historical September failure was followed by successful 2026-10-01 Calendar reads. ChatGPT-connected Calendar/Gmail integrations do not attest local Jarvis credential status.
- Never access real providers, secrets, World State or Windows tasks for this documentation/CI package. Provider-write, external-write, semantic email, model execution and notifications are **not authorized**.
- Production World State SQLite is never to be direct-edited. Preserve all existing World State ownership/publication recovery boundaries.

## Critical invariants

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**

UNKNOWN != EMPTY; STALE != FRESH; PARTIAL != COMPLETE; provider failure != verified no change; calendar import != fresh source; receipt != provider fact; CI PASS != live deployment proof; scheduler wake != provider-read grant; a review/comment/doc/branch != operator authorization; user-local hardware remains separate from GitHub-hosted CI.
