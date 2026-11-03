# Jarvis — Current Operation State

Updated: **2026-10-21** — Main HQ continuity reconciliation (read-only GitHub evidence).

**Source-of-truth rule:** Independently LIVE-SYNC current protected main, latest issue/PR comments and exact-head CI before every new action. This document is a dated handoff, not permanent authority. Historical [2026-10-17 checkpoint](MAIN_HQ_ACQ2_CONTINUITY_2026-10-17.md) remains historical evidence and must not be read as today's state.

## Canonical repository and verified milestones

- Repository: **MarilynMonroe11/jarvis-personal-core**.
- Protected **main@55ffcf1840b9b18fcd4d60cd5ed7382790076136** at 2026-10-21 live GitHub check. Always re-fetch before acting.
- ACQ-2C-0: F2/F3/F4 journal accounting fixes merged via PR #137; synthetic Windows correction PR #139 merged, then B3 phase/race fix PR #143 merged.
- PR #143 merge commit is the current main above (parents: 82ba01c7b1000d8a8fd8ade12f3a22a3b3a6ac92 and reviewed head 8f5feca13bc4a678777210c397a84a6403ce38db).
- Postmerge **Gate #870**, https://github.com/MarilynMonroe11/jarvis-personal-core/actions/runs/39034648605, **4/4 SUCCESS** on exact main SHA. Previous postmerge Gates #861/#868 genuinely failed and remain useful historical CI-R1 evidence, not current blocked gates.
- C0 Issues **#136, #138, #141 CLOSED**, as verified by GitHub. C0 completion does NOT authorize live provider reads.
- ACQ-2C parent **#135 OPEN**; architecture design **#142 OPEN**; CI-R1 broader Windows reliability **#132 OPEN**; operator-local Windows sleep/reboot/guarded teardown **#129 OPEN**.

## Active integration queue — 2026-10-21

**ACQ-2C-1a / pure outcome and clock contracts:**
- Main-HQ-approved bounded implementation Issue #144, four new files only:
  - jarvis-core/src/academic/scheduled-acquisition-unit-outcome-contract.js
  - jarvis-core/test/scheduled-acquisition-unit-outcome-contract.test.js
  - jarvis-core/src/academic/scheduled-acquisition-clock-contract.js
  - jarvis-core/test/scheduled-acquisition-clock-contract.test.js
- DEV LAB 6 presented **Draft PR #145**, branch feature/acq2c1a-pure-outcome-clock-contracts-v1, submitted HEAD **5350aeb8ef5ecc1d59aab1c5a0831513c4eb9c58**, base current main.
- Exact-head **Gate #873**, https://github.com/MarilynMonroe11/jarvis-personal-core/actions/runs/39615935932, **4/4 SUCCESS**, 1428 counted checks per lane. One green gate does not settle a semantic review blocker.
- **Main HQ 6 requested changes**: https://github.com/MarilynMonroe11/jarvis-personal-core/pull/145#issuecomment-6319337465. (P1) Unknown provider contact/publication may be classified as ordinary failed/stopped, bypassing recovery; (P2) one independently known zero HTTP/OAuth counter plus the other null is falsely rejected as unknown. Fix within original four files, new exact SHA and new four-lane verification required. **PR #145 currently Draft and NOT merge-authorized.** Check newest comments and HEAD before independent re-review.
- Pure contract outputs are *untrusted, non-authoritative declarations* even if they contain words "attested" or "verified"; they do not grant publication, budget refunds or proof.
- Next C1b/C1c design and journal-v3 versus sidecar decision remains UNAUTHORIZED for code until separate ratification under #142. No silent v1/v2 migration or permission escalation.

**Documentation continuity:** docs-only PR #140 remains OPEN/DRAFT, with Main HQ ownership and exactly five docs files. This document is being reconciled in PR #140; historical date-specific checkpoint stays a dated historical artifact. Old PR #48 overlaps CURRENT_HANDOFF.md and must not be opportunistically merged. After docs corrections, exact-head checks and independent review required before merge.

## Existing stable ACQ functionality / unresolved deployment work

- **ACQ-1 supervised acquisition** was provider-backed live-proven in the bounded 2026-10-01 two-cycle proof. This does not grant repeated read authority.
- **Academic Refresh MCP v2** is a read-only view of admitted World State and does not itself contact providers. Staleness/partial coverage must remain explicit; no stale "not submitted" warnings as live facts.
- **ACQ-2A** offline scheduling/admission and **ACQ-2B** provider-free synthetic Windows lifecycle integrated.
- Local ACQ-2B awake/unlocked and locked-but-awake synthetic evidence previously passed; genuine S3 sleep/resume, reboot/logon and safe disabled legacy-fixture teardown are not accepted (#129). Hosted Windows 4/4 CI is not local-device proof.
- **ACQ-2C production recurring provider acquisition is NOT implemented/activated/authorized.** C1a is pure interfaces, not real Moodle, Calendar or Gmail transport. The remaining envisioned sequence is C1a corrections/review -> C1b/C1c design/integration gates -> C2 bounded provider transport and OAuth accounting -> C3 identity readiness -> C4 closed ACQ-1 production bridge -> C5 truthful operator status -> W1/R1 Windows containment/reliability -> C6 disabled-first production task plus independently operator-authorized finite live proof -> C7 release evidence and runbooks.
- Morning brief/model/notification/semantic Gmail and provider writes remain separate ungranted capabilities.

## Ownership and invariants

- **Main HQ (primary-development)** alone approves architecture/scope, PR review, CI merge decisions, canonical docs and operator safety gates. DEV LAB 6 / reliability-lab works only inside authorized owned paths, no independent merge.
- Default safe/offline: JARVIS_OPERATION_MODE=halt; JARVIS_ALLOW_NETWORK=false. No credentials/OAuth, actual local provider calls, semantic Gmail, external writes, model or notification authority, nor direct production World State modification in code-review activities.
- Protected production task **Jarvis Academic Refresh MCP** must NEVER be stopped, disabled, repointed, changed or deleted.
- Distinct local synthetic task **Jarvis ACQ2B Synthetic Lifecycle** last user-reported Disabled/False; this is an OLD point-in-time observation, not current telemetry. No operator-local task work is approved by GitHub code/docs issue.
- Existing journal-v1 is untrusted for scheduling and remains fail-closed; journal-v2 is the C0 synthetic operational format. Do not auto-migrate, truncate uncertain evidence, accept lost budgets, or treat signed-looking external data as actual attestation.
- Local source account identity and current OAuth readiness remain unverified for autonomous Jarvis. Connected ChatGPT Gmail/Calendar apps use different permissions and cannot attest local scheduler provider access.
- **UNKNOWN != EMPTY; STALE != FRESH; PARTIAL != COMPLETE; CI green != live proof; selected != provider dispatched; provider response != verified published; clock claim != trusted monotonic attestation; scheduled tick != recurring read grant.**

## Durable pointers

- [Main-HQ historical continuity, 2026-10-17](MAIN_HQ_ACQ2_CONTINUITY_2026-10-17.md)
- [Workstream owners](WORKSTREAM_COORDINATION.md)
- [ACQ-2C Astra architecture review](https://github.com/MarilynMonroe11/jarvis-personal-core/issues/135#issuecomment-6215934798)
- [C1a implementation authority #144](https://github.com/MarilynMonroe11/jarvis-personal-core/issues/144)
- [C1a review blocker PR #145](https://github.com/MarilynMonroe11/jarvis-personal-core/pull/145#issuecomment-6319337465)
- [C0 closed postmerge Gate #870](https://github.com/MarilynMonroe11/jarvis-personal-core/actions/runs/39034648605)
