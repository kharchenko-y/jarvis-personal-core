# Jarvis — Main HQ ACQ-2 continuity checkpoint

**Recorded:** 2026-10-17 (Europe/Vilnius)  
**Owner:** primary-development / Main HQ  
**Purpose:** durable GitHub-grounded context for replaceable chats and parallel workstreams; no runtime permission is granted.

## Recovery order and source of truth

Before substantive work, independently live-sync the HEAD of protected main, active PRs, latest CI, Issues #135/#136/#138/#132/#129 and any newer operator-local evidence. Read CURRENT_OPERATION_STATE.md and WORKSTREAM_COORDINATION.md. Immutable proof docs control exact historical provider evidence; issue/PR reviews control implementation decisions. No chat or handoff grants provider/task/OAuth/World State authority.

## Exact canonical integration checkpoint

- Repository: MarilynMonroe11/jarvis-personal-core.
- main verified when recorded: **22b97301dbece63973c84e905217333f713c3c9c**.
- PR #137 was merged with exact independently reviewed head **687bba9352f7d165122fb02b18e718db8af631e3**. Its merge parents are old main **4bf2129329ff5f08bb7bbf0565a7bdcb86b9e3ca** and the reviewed PR head.
- PR #137 changed exactly seven approved files: two academic scheduler journal/reconciliation sources, three adversarial accounting/concurrency tests, the PowerShell synthetic task manager, and Windows lifecycle regression.
- Integrated C0 F2/F3/F4: current journal reread after single-flight, under-mutation-lock revision and eligibility recheck; explicit scheduled-acquisition-journal-v2 with conservatively charged trailing budgets; preserved uncertain/unresolved evidence, fail-closed storage caps; closed synthetic Windows v2 provenance validation.
- Historical scheduled-acquisition-journal-v1 may have lost budget history via fixed-window reset. **Never accept it as fresh, auto-migrate, zero counters, erase uncertain evidence or delete operator fixtures.** Separate authorization is needed for any eventual legacy handling.
- Premerge Gate #860, run 39014311152: **4/4 PASS**, Ubuntu/Windows Node 22.16.0 and 22.23.2, 1401 counted tests in each lane, no failures.
- **Postmerge Gate #861, run 39016718278: FAILED 2/4.** Ubuntu 2/2 PASS, Windows 2/2 FAIL test #1080 (hosted synthetic lifecycle). Windows Node 22.23.2 failure: "empty-units changed fixture inventory"; Node 22.16.0 failure: "legacy-v1 changed fixture inventory". Separate hosted B4 test #1081 PASS in both Windows jobs; each Windows Node suite had 1312 passes and 1 failure among 1313 tests.
- Do NOT call C0 closed or the merge post-verified. **Issue #136 stays OPEN.** A premerge green test does not erase the actual postmerge red status.

## Immediate workstream / collision prevention

**Issue #138, Reliability Lab** is the only currently dispatched correction. The user handed the task to the lab; GitHub is to be checked again for an actual branch/PR.

- Proposed branch: fix/acq2c0-postmerge-windows-receipt-race-v1, based on the above main after independent LIVE-SYNC.
- Initial owned file is only jarvis-core/test/scheduled-acquisition-windows-lifecycle.test.js.
- Mission: independently establish if scheduled synthetic worker receipt rotation caused the changing inventory during many sequential negative-case tests. Hypothesis is **not proven**. Alternate explanations include unsafe manager mutation or another actor.
- Require deterministic quiescence and exact **intended journal-validation refusal**, not an arbitrary nonzero exit caused by Running/unknown artifact/lock.
- Preserve enabled-task Remove negative proof, exact Task XML and journal/unknown-file immutability, B3/B4, IgnoreNew, hosted Task Scheduler and provider-free execution. No skipping, hidden exceptions for changing receipts, general timeout increase or weakening security assertions.
- Any manager/worker/script/workflow edit beyond this one owned test needs STOP and a new Main-HQ addendum.
- Completion requires separate PR, exact-head four-lane CI, Main-HQ review/merge, and accepted **postmerge** four-lane CI. If runtime mutated invalid fixture during denied teardown, escalate as security-correctness defect.
- Related Issue #132 CI-R1 is open for earlier hosted Windows startup/readiness and retirement-residue flakiness. Do not conflate root causes or allow parallel edits to this same lifecycle file.

## Program status

| Area | Verified state / caveat |
|---|---|
| ACQ-1 supervised read-only acquisition | Completed and provider-backed two-cycle proof on 2026-10-01; no standing recurring provider-read grant |
| Academic Refresh v2 | Local read-only MCP/ChatGPT transport proven historically; the MCP does not acquire fresh data; source freshness can expire |
| ACQ-2 architecture | Ratified contract in ACQ2_SCHEDULED_ACQUISITION_CONTRACT_V1.md |
| ACQ-2A | Offline synthetic scheduler, budgets/grants and admission integrated |
| ACQ-2B | Windows headless synthetic integrated; awake/unlocked and locked-but-awake operator local passes. S3 sleep/resume, reboot/logon and safe local disabled teardown are still unproven (#129) |
| ACQ-2C-0 | F2/F3/F4 merged in #137, **postmerge Windows gate failed**, correction #138 active, #136 open |
| ACQ-2C recurring live provider read | Not activated or authorized |
| Model / notification / semantic Gmail | Outside ACQ v1 and denied by default |

## Local hardware / provider authority boundaries

- Most recent operator-provided Windows observation: only synthetic task **Jarvis ACQ2B Synthetic Lifecycle** was **Disabled / Enabled=False**. This is historical point-in-time evidence, not a live query performed here. Do not enable/disable/change that task during GitHub work or infer it is still disabled without checking when authorized.
- **Jarvis Academic Refresh MCP** is a different protected production transport Scheduled Task. Do not disable, stop, repoint, delete or modify it.
- 2026-10-14 attempted S3 transition instead reached Away Mode. A subsequent Power Button last-wake answer without matching recent event history does not prove the attempted S3. Locked != slept. Issue #129 remains pending.
- ACQ-1 final 2026-10-01 proof had due Moodle and Calendar reads (Calendar five provider and one OAuth attempt), followed by second-cycle all-fresh no-op with zero provider attempts. The earlier September Calendar refresh-token failure and archived OAuth advice do **not** prove current credential state. Present *local* Calendar/Gmail/Moodle account/credential/capability readiness for ACQ-2C is NOT attested.
- A connected ChatGPT Gmail/Calendar account is not the Jarvis local OAuth credential, permission, source binding or recurring grant. VU imported calendars should not be assumed freshly synchronized.
- User-provided historical text file "Собери контекст Main HQs.txt" contained an earlier proposed one-off OAuth check; preserve as context ONLY, do not run that diagnostic without new specific permission or publish secrets.

**Default halt posture:** JARVIS_OPERATION_MODE=halt and JARVIS_ALLOW_NETWORK=false in offline fixtures. No local live provider acquisition, OAuth bootstrap, production World State mutation, provider/external writes, semantic email, model calls or notifications. Never schedule ACQ-1 two-cycle proof CLI. Wake/tick != provider permission. Every future live proof requires a separate finite, exact source/account/budget/operator authorization and fail-closed preflight.

## Operator product objective: first usable Jarvis ACQ v1

The operator rejected a ChatGPT daily summary as a substitute for an actual local automated academic state refresher and chose **correctness over speed**. ACQ-2 complete means:

1. A local and exactly controlled recurring Task Scheduler tick re-evaluates freshness and due work, using a separately authorized, bounded, revocable recurring-read grant.
2. Real Moodle scopes, Calendar and Gmail health/query metadata are acquired only when admitted; actual HTTP/OAuth telemetry, freshness, provenance and verified World State publication are durable.
3. All-fresh tick causes zero provider/OAuth requests. Paused/revoked/expired grant also yields zero later provider access.
4. Single-flight, crash/restart recovery, monotonic elapsed deadlines, budget/retry discipline and whole process-tree containment are proven.
5. User-readable current source status separates last actual provider contact, provider failures, publication result, age/coverage, stale/unknown and absence authority.
6. No unreviewed historical journal migration; no provider writes, semantic Gmail, notifications or LLM action hooks.

## Next authorized work and proposed sequence

1. **NOW: #138**, targeted hosted Windows #1080 correctness/reliability -> review -> merge -> accepted postmerge. Only then close C0 #136.
2. **NEXT PROPOSED ONLY, NOT IMPLEMENTATION-AUTHORIZED:** C1 (F5/F9) outcome and clock contracts. Main HQ must first ratify operational per-source outcome vs cycle recovery and active monotonic vs UTC persisted time. Codex Astra's exact proposed owned files and tests are in #135 comment #6215934798. Do not silently change runner or World State ownership.
3. C2: closed scheduled provider transport gate, retry/Retry-After/HTTP/OAuth accounting and grant revocation before network.
4. C3: offline installation/source/account/credential epoch readiness and identity attestation; separately approved bounded live OAuth checks later.
5. C4: bounded production one-cycle ACQ-1 coordinator bridge with synthetic provider fixtures and robust artifact/World State semantics.
6. C5: read-only acquisition-status and evidence receipt exposed honestly to operator.
7. W1: whole Windows root containment and disabled-first teardown; R1: CI-R1 corrections, only with non-overlapping file ownership.
8. C6: exact new production Windows task/action contract, initially disabled, followed by **separate** operator-approved live proofs.
9. C7: final release/runbook documentation after actual production proofs; MORNING-1 and richer actions remain separately scoped.

No package beyond #138 is newly authorized by this checkpoint. The next Main HQ should ask **what #138 proved** rather than jump to C1 activation.

## Links and authoritative evidence

- ACQ-2 contract/program: https://github.com/MarilynMonroe11/jarvis-personal-core/issues/122
- ACQ-2B integration/proof: https://github.com/MarilynMonroe11/jarvis-personal-core/issues/125 ; https://github.com/MarilynMonroe11/jarvis-personal-core/issues/129
- Astra ACQ-2C review and work-package dependency map: https://github.com/MarilynMonroe11/jarvis-personal-core/issues/135#issuecomment-6215934798
- C0 and amendment: https://github.com/MarilynMonroe11/jarvis-personal-core/issues/136
- Merged PR #137: https://github.com/MarilynMonroe11/jarvis-personal-core/pull/137
- Premerge Gate #860 PASS: https://github.com/MarilynMonroe11/jarvis-personal-core/actions/runs/39014311152
- Postmerge Gate #861 FAIL: https://github.com/MarilynMonroe11/jarvis-personal-core/actions/runs/39016718278
- Active correction #138: https://github.com/MarilynMonroe11/jarvis-personal-core/issues/138
- CI-R1 #132: https://github.com/MarilynMonroe11/jarvis-personal-core/issues/132
- Historical authoritative ACQ-1 proof: docs/jarvis/proofs/ACQ1_FINAL_TWO_CYCLE_LIVE_PROOF_2026-10-01.md

**Continuity invariants:** UNKNOWN != EMPTY; STALE != FRESH; PARTIAL != COMPLETE; failed refresh != no change; receipt != provider evidence; CI PASS != live provider proof; grant/request/review != authority; operator-local actions require separate consent.
