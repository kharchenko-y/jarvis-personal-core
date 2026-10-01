# Jarvis — Current Operation State

Updated: **2026-10-01**

This is the highest-precedence compact operational handoff. Always live-sync GitHub `main` before substantial work; do not recursively edit continuity merely to pin a docs-only merge SHA.

## Integrated runtime / process baseline

The current canonical substantive integration baseline is:

`1eeb6523a0cfd8e2cd0d8f5aca47022c0f083043`

## 2026-10-01 ACQ-1 final live-proof closeout checkpoint

This is the highest-precedence ACQ-1/provider-acquisition checkpoint and supersedes older statements below that call the authoritative two-cycle proof unproven or pending.

- Issue #118 / PR #119 corrected the authoritative proof harness so each cycle honors the canonical due/skip plan and cycle 2 replans from the exact verified cycle-1 successor generation.
- corrected canonical execution baseline: `main@1eeb6523a0cfd8e2cd0d8f5aca47022c0f083043`.
- one explicitly authorized final provider-backed ACQ-1 invocation was executed on that exact baseline; no automatic rerun occurred.
- authoritative result: `verified_two_cycle_live_proof`.
- evidence authority: `repository_controlled_local_cli_v1`.
- proof planning mode: `canonical_due_skip_recomputed_each_cycle`.
- proof status: `verified_two_cycle_sequence`; cycle count `2`; `continuityVerified=true`.
- initial replay digest: `91ea52c8ae0032c8e08e982c1e5adb95014c554d6c18da671cdb99a245daed19`.
- final replay digest: `f8a11a155f41e2109d958009e56b26b538bedfaaa0ed1b34def9ee1327dfbe61`.
- cycle 1 canonical plan: Moodle refresh for the six due policy keys, Calendar refresh for registry+occurrences, Gmail skip.
- cycle 1 outcomes: Moodle `verified/generation_advance`, Calendar `verified/publication_complete`, Gmail `skipped/plan`; coordinator retry count `0`.
- skipped Gmail produced exactly zero provider/OAuth HTTP attempts.
- cycle 2 canonical replan: Moodle skip, Calendar skip, Gmail skip; result `no_op/all_sources_fresh_or_not_due`.
- cycle 2 produced zero provider/OAuth HTTP attempts for all three sources.
- both cycles canonically replay-verified and cleared ownership; no recovery was required.
- independent post-run safety: owner absent, publication barrier absent, leases `0`, ingestion locks `0`, integrity/replay PASS.
- provider writes, external writes, scheduler authority and model execution remained false.
- Academic Refresh MCP v2 was restored healthy and Running after the proof.
- the one-shot live authorization is consumed; ACQ-1 does not need another proof rerun.
- Gmail was correctly skipped because it was not due. This run therefore proves skip semantics rather than a new Gmail connectivity probe.
- coverage remains partial; Gmail remains health-only; semantic Gmail/Teams and global absence authority remain unavailable/unauthorized.

Durable proof:
- `docs/jarvis/proofs/ACQ1_FINAL_TWO_CYCLE_LIVE_PROOF_2026-10-01.md`

## 2026-10-01 high-precedence operational checkpoint

This checkpoint supersedes older Academic Refresh / CI / deployment status below when they conflict.

- Deadline-conflict review v1 + Academic Refresh v2 is **integrated** through PR #108.
- reviewed implementation head: `2dce35976847aea44407c1bdceab4a1a864ee541`.
- merge commit / canonical main: `b9abe146b404de14d66257ec08865ba6d2fa2629`.
- Astra implementation review #109: **PASS**; R1-R3 and earlier F1-F7 findings closed with no remaining actionable finding.
- exact-SHA local verification before merge: focused **156/156**, Moodle **88/88**, Jarvis Core **1218/1218**, full verify PASS, tracked mutation none.
- GitHub Actions quota incident #104 is **resolved**. After the 2026-10-01 allowance reset, the frozen PR #108 head received genuine hosted runner execution and all four Ubuntu/Windows Node matrix jobs passed.
- post-merge Verification Gate #770 on `main@b9abe146...` also passed all four required matrix jobs.
- Issues #102, #107 and #109 are closed/completed.
- the production Academic Refresh runtime checkout was pinned directly to `main@b9abe146...` and locally re-verified: Moodle **88/88**, Jarvis Core **1218/1218**, tracked mutation none.
- the existing `Jarvis Academic Refresh MCP` Scheduled Task was cleanly restarted; `/healthz` reports `academic-refresh-mcp-adapter-v2`.
- a real ChatGPT -> Secure MCP Tunnel -> local MCP call returned:
  - wire `academic-refresh-mcp-wire-v2`;
  - core `academic-refresh-v2`;
  - `outcome=success`;
  - `providerAcquisitionPerformed=false`;
  - the additive `deadlineConflictReviews` surface present.
- assignment 3056 is now surfaced conservatively as review-required conflict evidence: no winner selected and no urgency-adjustment authority.
- provider freshness was **not** refreshed by deployment. Current admitted source state remains Moodle / Calendar / Gmail `stale_verified / expired`, coverage partial, `freshVerifiedSources=[]`, Gmail health-only.
- Academic Refresh transport/runtime deployment is therefore **closed for v2**. The next active boundary is provider freshness / supervised acquisition and remains separately authorized.

Proof:
- `docs/jarvis/proofs/ACADEMIC_REFRESH_V2_CHATGPT_E2E_PROOF_2026-10-01.md`

## 2026-09-27 high-precedence operational checkpoint

This checkpoint supersedes older task-status statements below when they conflict.

- ACQ-1A World State Ownership & Quiescence v1 is **integrated** through PR #87 / merge `868e7a379e36fc09192d3050f02bd022fc15c570`.
- ACQ-1B-A supervised acquisition coordinator core is **integrated** through PR #92 / merge `237b287247d7de42fba7e319fca402305ca141dd`.
- ACQ-1B-B existing academic source binding is **integrated** through PR #93 / merge `d88dfdb89be20a0a77ecac5b91829e40a998c5eb`.
- ACQ-1 live two-cycle proof telemetry is **integrated** through PR #94 / merge `ba25aac2b92fddb3149091e7bd1b8b507dcd1215`.
- ACQ-1 live-proof CLI linkage fix is **integrated** through PR #95 / merge `60878860212f3ca5d9f834b6c27cc8f1563aaf7d`.
- ACQ-1 early-failure evidence preservation is **integrated** through PR #96 / merge `8ab0082d8bf94e27ef8be3af12653eef9845df68`.
- Gmail explicit query-contract rebootstrap is **integrated** through PR #99 / merge `885c616821cc7192efab8320b1d5c0ce7037fe13`.
- Academic Refresh capability payload-bound fix is **integrated and production-read proven** through PR #100 / merge `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`.
- PR #100 local verification: focused **26/26**, Moodle **88/88**, Jarvis Core **1135/1135**, full verify PASS.
- PR #100 hosted CI: pre-merge gate #729 / `36262231013` PASS in all four matrix jobs; post-merge gate #730 / `36263080497` PASS in all four matrix jobs.
- Local Windows checkout was synchronized to exact main `58ed9709...`; only the `Jarvis Academic Refresh MCP` task was restarted; `/healthz` returned healthy.
- Secure MCP Tunnel profile `jarvis-academic-refresh` was restored and a real ChatGPT `jarvis_academic_refresh` call returned `kind=academic_refresh`, `outcome=success`.
- The former `morning_payload_json_limit_exceeded` production blocker did not recur.
- The earlier E2E read performed **no provider acquisition** and **no World State mutation**; it truthfully reported stale/expired sources at that time.
- Later on 2026-09-27, bounded recovery verified Calendar credentials and Moodle provider access, then completed one coordinated Moodle + Calendar production refresh with Gmail explicitly skipped: `status=completed`, `recoveryRequired=false`, Moodle `verified/generation_advance`, Calendar `verified/publication_complete`, replay matched, ownership cleared, lease count 0, provider/external writes false.
- The local `Jarvis Academic Refresh MCP` service was restored and re-verified healthy on `127.0.0.1:8765`.
- A post-refresh real ChatGPT `jarvis_academic_refresh` call returned `outcome=success` and, at that proof moment, `fresh_verified / fresh` state for Moodle, Calendar and Gmail. Coverage remained **partial**; fresh did not mean complete.
- Moodle still reports bounded limitations `capability_unavailable` and `runtime_capability_denied`; Gmail remains health-only with semantic content unavailable/unauthorized.
- At the 2026-09-27 checkpoint the provider-freshness recovery episode was **closed** while the authoritative ACQ-1 two-cycle proof was still unproven; that historical status is superseded by the 2026-10-01 ACQ-1 closeout checkpoint above.
- On 2026-09-28, persistent Academic Refresh Secure MCP Tunnel logon autostart was proven end-to-end: the tunnel runtime key is stored DPAPI-protected for the current Windows user, Scheduled Task `Jarvis Academic Refresh Tunnel` starts the profile `jarvis-academic-refresh`, and a clean Windows sign-out/sign-in followed by a fresh ChatGPT `jarvis_academic_refresh` call returned `outcome=success` without a manual tunnel command.
- Issue #105 is closed as completed for the clean-logon lifecycle. Sleep/wake and reboot are future hardening, not proven by that closeout.
- By the 2026-09-28 post-logon read, the previously fresh provider state had naturally aged back to `stale_verified / expired` for Moodle, Calendar and Gmail. This is freshness-window aging, not a transport or recovery regression.
- PR #103 is still blocked from merge by GitHub Actions runner-admission incident #104: required jobs are failing before any workflow step executes. Main-HQ must not bypass repository protection.

Proofs:
- `docs/jarvis/proofs/ACADEMIC_REFRESH_CHATGPT_TUNNEL_E2E_PROOF_2026-09-27.md`
- `docs/jarvis/proofs/ACADEMIC_PROVIDER_RECOVERY_CLOSEOUT_2026-09-27.md`
- `docs/jarvis/proofs/ACADEMIC_REFRESH_TUNNEL_LOGON_AUTOSTART_PROOF_2026-09-28.md`

It contains:

- **ContextPack v1** integrated through PR #37 as a standalone, resource-bounded deterministic context selector;
- **CI economy** integrated through PR #38, removing duplicate automatic branch+PR verification while preserving PR verification, `main` post-merge verification and manual dispatch;
- **Source Health Diagnostics v1** integrated through PR #35 as a standalone deterministic interpretation layer over already-authoritative source metadata;
- **Morning Brief Context Assembly v1** integrated through PR #42 as a deterministic, bounded, offline, read-only composition layer over already-materialized Morning Shadow/read-model state;
- **RDS #3 bounded Morning materialization + Morning Brief Reasoning Projection v1** integrated through PR #67, including Package A/B/C and the accepted Watchtower corrections from Issues #68 and #69;
- **Academic Refresh MCP Adapter v2 + deadline-review surface** integrated through PR #108 and locally deployed on Windows; v1 remains historical compatibility;
- **TEAMS-1M-A offline Teams-mail semantic foundation** integrated through PR #88 with verified Microsoft origin and trusted Teams authority deliberately unavailable;
- **Teams mail transport proof** integrated through PR #89, proving a genuine Teams notification traversed Teams -> VU Outlook -> Gmail with receiver-side authentication evidence;
- **Teams sender-routed Gmail candidate acquisition hint** integrated through PR #90 using the live-observed `no-reply@teams.mail.microsoft` sender while keeping missed-activity recognition downstream;
- active repository ruleset **`main-protection`** requiring PR integration, resolved review threads, strict Ubuntu + Windows required checks, normal `merge` method, and no configured bypass actor.

RDS #3 verification evidence:

- PR #67 merged as `8fbe0c67aa3496ea1462a560a60a0b1f626f5cf9`;
- post-merge Verification Gate #558 / `35223779212` — Ubuntu SUCCESS, Windows SUCCESS on Node 22.16.0.

RDS #2 verification evidence remains historical proof:

- PR #42 pre-merge Verification Gate #541 / `34038352514` — Ubuntu SUCCESS, Windows SUCCESS;
- PR #42 post-merge Verification Gate #542 / `34038479358` — Ubuntu SUCCESS, Windows SUCCESS.

Earlier ContextPack/Source Health/CI-economy verification evidence remains valid historical evidence. Hosted CI proves repository code/test state only. It never implies provider access, production mutation, OAuth expansion, World State mutation, LLM authority or external-write authority.

## ContextPack v1

ContextPack is integrated as a standalone library. It selects already-normalized candidates under deterministic item/canonical-byte budgets and preserves UNKNOWN/STALE/PARTIAL/conflict signals.

Pre-canonicalization resource hardening bounds candidate/metadata counts, structural depth/nodes, object/array sizes, UTF-8 strings/keys, aggregate structural cost and cycles. The Main-HQ acceptance proof also covers worst-case diagnostic metadata under a zero payload budget.

ContextPack is **not** a source of truth, trust/authority/freshness engine, provider reader, World State adapter, LLM integration or action authority.

## Source Health Diagnostics v1

Source Health Diagnostics is integrated as a standalone read-only interpreter over bounded upstream metadata.

Its supplied axes remain independent:

- `health`;
- `freshness`;
- `coverage`;
- `absenceAuthority`;
- refresh-attempt facts;
- historical successful-observation facts.

A failed refresh does not force stale freshness, failed health, erase historical success, or prove nothing changed. Mixed states such as failed-refresh + fresh historical evidence remain valid when supplied upstream. Only universal envelope contradictions fail closed.

The diagnostic layer never becomes a second source-health/freshness authority, never grants absence authority, and has no provider, World State, checkpoint or write capability.

## Morning Brief Context Assembly v1 — RDS #2 complete

Morning Brief Context Assembly v1 is integrated through PR #42.

Its architecture is deliberately orthogonal:

**ContextPack selects.**  
**Source Health Diagnostics explains.**  
**Assembly composes; it does not adjudicate truth.**

The assembly consumes already-materialized `morning-shadow-read-model-v5` state. The Morning-brief candidate adapter projects bounded section-level candidates into ContextPack; the Morning source-health adapter explicitly translates compatible source-specific metadata into generic diagnostics. The two paths remain independent and are composed side-by-side by Main HQ.

The assembly fails closed on incompatible versions or inconsistent materialized snapshot representations rather than choosing which upstream representation is true.

RDS #2 granted **no new provider/OAuth/World-State/write/LLM authority**. In particular, the assembly does not:

- call or refresh Moodle, Gmail, Calendar or Teams;
- broaden OAuth scopes;
- mutate production or local World State/checkpoints;
- call an LLM or create live-inference prompts;
- send notifications or schedule actions;
- perform external writes;
- resolve source conflicts;
- invent trust, health, freshness, coverage or absence authority.

## RDS #3 — bounded Morning materialization + reasoning projection complete

RDS #3 is integrated through PR #67 on the canonical baseline `8fbe0c67aa3496ea1462a560a60a0b1f626f5cf9`.

Integrated work includes:

- **Package A / Issue #58** — bounded, read-only Morning materialization with whole-operation admission before usable `morning-shadow-read-model-v5` output;
- **Package B / Issue #64** — `Morning Brief Reasoning Projection v1`, built only from one admitted trusted Morning Shadow model through the canonical ContextPack and Source Health paths;
- **Package C / Issue #59** — RDS #3 conformance and adversarial test coverage;
- **Issue #68** — Watchtower blocker closed by bounding current-entity type-group preflight allocation before unbounded materialization;
- **Issue #69** — Watchtower blocker closed by adding the real Package A → Package B seam witnesses.

RDS #3 preserves the existing authority boundaries. It did **not** add provider/network calls, broaden OAuth, authorize World State writes, add provider/external writes, authorize LLM/model execution, create live prompt authority, or elevate trust/coverage/absence/conflict authority. The reasoning projection is a bounded deterministic projection, not an autonomous truth or action engine.

## Academic Refresh MCP Adapter v1 — integrated and locally deployed

Academic Refresh MCP Adapter v1 is integrated through PR #85 on merge commit `5b85acfef7d8618f2bb0313efdd60d9e0e7d92b6`.

The accepted implementation preserves a provider-free, read-only boundary:

- exactly one Jarvis-owned tool: `jarvis_academic_refresh`;
- HTTP/MCP admission -> bounded Worker -> read-only World State -> bounded Morning Shadow materialization -> Academic Refresh v1 -> closed public wire object;
- no provider/OAuth credential loading in the MCP process;
- no live provider refresh;
- no World State mutation;
- no provider/external writes;
- no LLM/model execution;
- Gmail remains health-only;
- omitted evidence is not converted into absence.

Production Node metadata now requires `>=22.23.2 <23`, while hosted compatibility/adversarial CI retains the Node 22.16 lanes.

### Trusted local Windows deployment proof — 2026-09-18

Local runtime proof is recorded in:

`docs/jarvis/proofs/ACADEMIC_REFRESH_MCP_LOCAL_AUTOSTART_PROOF_2026-09-18.md`

Verified locally:

- Node `v22.23.2`, npm `10.9.8`;
- full repository verification: Moodle **88/88**, Jarvis Core **1000/1000**, zero failures/skips/todo;
- canonical `data/smoke-fallback.sqlite`: schema 3, integrity `ok`, replay matched, locks 0;
- real `/healthz`, MCP `initialize`, `tools/list`, and `jarvis_academic_refresh` all succeeded;
- the World State hash was unchanged by the real MCP read;
- represented bindings: Moodle `emokymai.vu.lt`, Calendar `default`, Gmail `gmail.8bd6868c905077d10772a7d9`;
- source health at deployment time was truthfully `stale_verified / expired` for Moodle, Calendar and Gmail;
- coverage was partial and no source was represented as fresh;
- Gmail semantic mode remained `health_only`.

Windows autostart is installed for the read-side only:

- Scheduled Task: `Jarvis Academic Refresh MCP`;
- trigger: interactive user logon;
- launcher: `%LOCALAPPDATA%\Jarvis\start-academic-refresh.ps1`;
- persistent bearer key: `%LOCALAPPDATA%\Jarvis\academic-refresh.key`;
- endpoint: `127.0.0.1:8765`;
- task state after installation: running; health endpoint returned `ok=true`.

This autostart does **not** grant or schedule Moodle/Calendar/Gmail acquisition. Freshness/provider acquisition remains a separate authorization and design boundary.

## Production source state

### Google Calendar

Readonly production path remains established: OAuth, bounded reads, staged persistence, production promotion, Morning Shadow verification and conservative academic correlation. Recorded live proof saw 4 calendars and 17 bounded occurrences. No repeat provider read is required merely because chat context changed.

### Gmail

Production **health-only** path remains established: readonly connectivity, bounded acquisition, privacy-minimal receipts, production promotion and Morning Shadow health consumption. Recorded durable evidence contains 4 receipts + 1 health entity.

Semantic content is still unavailable/unauthorized in this path. Provider content remains untrusted with `instructionAuthority=none`. No Gmail-global or Teams-global absence claim is authorized.

### Moodle

Established read-only state remains: 26 allowlisted functions, 7 active courses and 35 assignments at the last authoritative refresh; Maximum-Context Wave 1 runtime-verified and Wave 2 bounded structural surfaces live-verified. Gradebook remains permission-denied; permission failure is not emptiness.

### Teams / Microsoft 365

Current Teams state is deliberately partial but materially stronger:

- VU IT has explicitly confirmed that Microsoft Graph access or custom app registration is not allowed in the VU tenant for this use case; direct Graph is therefore `blocked_by_vu_tenant_policy`;
- TEAMS-1M-A offline semantic intake/provenance foundation is integrated through PR #88;
- verified Microsoft-origin construction and trusted Teams review authority remain unavailable in that offline foundation;
- one genuine Teams **mention** notification was observed through Teams -> VU Outlook -> Gmail;
- Gmail-side authentication evidence showed DKIM/DMARC/ARC/SPF passing for the Microsoft/VU forwarding route and sender `no-reply@teams.mail.microsoft`;
- PR #90 narrows the Teams Gmail routing hint to that observed sender;
- sender/query match is routing only and does not establish missed-activity semantics;
- no genuine missed-activity template has yet been live-proven;
- complete authoritative Teams ingestion and Teams absence claims remain forbidden.

Proof: `docs/jarvis/TEAMS_MAIL_TRANSPORT_LIVE_PROOF_2026-09-21.md`.

## Email semantic authority security

The authority-bearing chain remains:

`provider content -> canonical normalizer -> durable candidate provenance -> review decision -> trusted operator authority -> academic correlation`

PR #16, #25, #26 and #28 remain integrated. No production semantic provenance/review/operator-authority event has been appended by those offline security gates. Existing Gmail production receipts remain health-only. Any future provider-backed semantic-email materialization requires a separate bounded gate.

## Repository protection

Ruleset `main-protection` is active. Current configuration requires:

- pull request before changing default branch;
- resolved review threads;
- strict required checks:
  - `verify / ubuntu-latest / node-22.16.0`;
  - `verify / windows-latest / node-22.16.0`;
- allowed merge method: `merge`;
- deletion and non-fast-forward protection;
- no configured bypass actors; current connected identity reports `current_user_can_bypass=never`.

Issue #23 remains open because its acceptance criteria also request practical negative-test evidence that direct push/force-update/delete and pending/failing-check merges are actually rejected. Configuration plus successful protected merges are positive evidence, but negative-test proof has not been fabricated or assumed.

## Parallel workstreams

GitHub is persistent project memory; chats are disposable workspaces.

- `primary-development` / Main HQ — ACQ-1A/1B foundations and the authoritative provider-backed two-cycle proof are complete; final architecture/integration/merge authority remains with HQ.
- `Jarvis Control Room 2` — the 2026-09-27 provider-freshness recovery handoff is closed by the recovery-closeout proof. The authoritative ACQ-1 two-cycle proof is now complete; any future live provider work remains a new operator-gated boundary.
- `reliability-lab` / DEV LAB — returns narrowly scoped reliability packages to Main HQ; no independent merge authority.
- `research` / `security-review` / `docs-watchtower` — coordination, adversarial review, continuity and collision detection remain non-merge authority.

## Next substantive work

**Academic Refresh transport, bounded read-side materialization, the 2026-09-27 provider-freshness recovery, and clean-logon tunnel autostart are proven end-to-end. Provider freshness from the recovery has since aged to `stale_verified / expired`; coverage remains deliberately partial.**

Current safe sequence:

1. keep parent/runtime defaults `halt + network=false` outside named provider operations;
2. treat ACQ-1 as completed evidence, not as standing authority to refresh providers again;
3. preserve retained source/data-quality conflicts without silently rewriting provider facts;
4. characterize Moodle `capability_unavailable` / `runtime_capability_denied` as coverage limitations, not empty data;
5. keep Gmail semantic content unavailable/unauthorized until a separately reviewed semantic materialization/review gate exists;
6. preserve the proven clean-logon tunnel autostart; sleep/wake and reboot lifecycle testing remain optional future hardening rather than reopening Issue #105;
7. select the next substantive package through Main-HQ architecture review rather than repeating completed provider proof work.

Do not infer completeness from freshness. Do not turn source conflicts into guessed corrections. Do not silently expand OAuth, semantic Gmail, provider-write, World-State-write, model-action, scheduler, notification or global-absence authority.

## Authority state

Repository development through isolated branches and protected verified merges is authorized. Repeat provider reads merely to refresh evidence, broader OAuth scopes, provider writes, World State mutation, LLM/live-prompt authority, arbitrary remote shell authority and global absence claims are not implicitly authorized by RDS #3.

## Critical invariants

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**

`UNKNOWN != EMPTY`  
`STALE != FRESH`  
`PARTIAL != COMPLETE`  
failed refresh != nothing changed  
permission failure != empty  
bounded zero != global absence  
extraction != canonical provenance  
review integrity != operator authority  
operator authority != provider/task/write authority