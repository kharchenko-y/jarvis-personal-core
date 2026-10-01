# Jarvis — Phase 3 Status

Updated: **2026-10-01**

Status: **Phase 3 academic read-side is end-to-end reachable from ChatGPT through the Secure MCP Tunnel, and ACQ-1 is now complete with an authoritative provider-backed two-cycle live proof. Canonical due/skip replanning, real Moodle/Calendar acquisition, all-fresh cycle-2 no-op behavior, replay continuity, ownership cleanup, and zero coordinator retry are live-proven while coverage remains deliberately partial.**

## Current substantive baseline

Always live-sync exact `main` before substantial work. The current canonical runtime/process baseline is:

`1eeb6523a0cfd8e2cd0d8f5aca47022c0f083043`

Key completed integrations:

- PR #37 — ContextPack v1, standalone deterministic resource-bounded context selection;
- PR #38 — CI economy, removing duplicate automatic branch/PR runs while preserving PR, `main` post-merge and manual verification;
- PR #35 — Source Health Diagnostics v1, standalone deterministic interpretation over supplied source metadata;
- PR #42 — Morning Brief Context Assembly v1, deterministic bounded offline read-only composition over already-materialized Morning Shadow/read-model state;
- PR #67 — RDS #3 bounded Morning materialization + Morning Brief Reasoning Projection v1, including Package A/B/C and Watchtower blocker corrections #68/#69.

RDS #3 post-merge verification:

- PR #67 merge commit: `8fbe0c67aa3496ea1462a560a60a0b1f626f5cf9`;
- Verification Gate #558 / `35223779212`: Ubuntu SUCCESS, Windows SUCCESS on Node 22.16.0.

RDS #2 verification remains historical proof:

- PR #42 pre-merge Gate #541 / `34038352514`: Ubuntu SUCCESS, Windows SUCCESS;
- PR #42 post-merge Gate #542 / `34038479358`: Ubuntu SUCCESS, Windows SUCCESS.

Docs-only reconciliation commits may advance `main`; do not recursively churn docs merely to pin their SHA. The substantive baseline remains the latest runtime/process integration.

## 2026-10-01 ACQ-1 completion checkpoint

The ACQ-1 architecture and live-proof milestone is complete.

Latest substantive chain:

- PR #108 — Academic deadline review v1 + Academic Refresh v2;
- PR #111 — preserve authoritative early coordinator failure evidence;
- PR #116 — Gmail credential-rotation verifier correction;
- PR #119 — canonical due/skip two-cycle proof correction;
- canonical proof baseline: `1eeb6523a0cfd8e2cd0d8f5aca47022c0f083043`.

Final provider-backed proof:

- one authorized invocation only; no automatic rerun;
- `status=verified_two_cycle_live_proof`;
- `authoritativeLiveProof=true`;
- `proofPlanningMode=canonical_due_skip_recomputed_each_cycle`;
- `cycleCount=2`;
- `continuityVerified=true`;
- cycle 1: Moodle refresh, Calendar refresh, Gmail skip;
- cycle 2: all sources skip, `no_op/all_sources_fresh_or_not_due`;
- skipped sources generated zero provider/OAuth HTTP attempts;
- coordinator retries: zero;
- both cycles replay-verified and ownership-cleared;
- no provider/external writes, scheduler authority, or model execution;
- post-run World State integrity/replay passed with no owner/publication/lease/lock residue;
- Academic Refresh MCP v2 restored healthy.

Durable proof:

`docs/jarvis/proofs/ACQ1_FINAL_TWO_CYCLE_LIVE_PROOF_2026-10-01.md`

## 2026-09-27 integration checkpoint

Since the earlier RDS #3 baseline, the following runtime/reliability chain has been integrated:

- PR #85 — Academic Refresh MCP Adapter v1;
- PR #87 — ACQ-1A World State Ownership & Quiescence v1;
- PR #92 — ACQ-1B supervised acquisition coordinator core;
- PR #93 — existing academic source binding;
- PR #94 — ACQ-1 live two-cycle proof telemetry;
- PR #95 — live-proof CLI module linkage fix;
- PR #96 — early-failure evidence preservation;
- PR #99 — explicit Gmail query-contract rebootstrap;
- PR #100 — closed Academic Refresh capability-snapshot payload bound.

PR #100 preserved the ordinary 16384-byte per-entity payload limit and added a 32768-byte ceiling only for the exact `vu_moodle / source_capabilities / source_capability_snapshot` tuple. The observed production snapshot was 17197 bytes.

Verification of PR #100:

- local focused tests: 26/26;
- Moodle: 88/88;
- Jarvis Core: 1135/1135;
- full verify: PASS;
- pre-merge gate #729 / `36262231013`: all four matrix jobs PASS;
- post-merge gate #730 / `36263080497`: all four matrix jobs PASS.

After the local Windows service was synchronized and restarted on exact main `58ed9709...`, the Secure MCP Tunnel was restored and a real ChatGPT `jarvis_academic_refresh` call returned `kind=academic_refresh`, `outcome=success`.

The former `morning_payload_json_limit_exceeded` did not recur.

That earlier call proved the read-side route end-to-end but, correctly, did not prove freshness and reported stale/expired sources at that time.

Later on 2026-09-27, a bounded recovery session verified Calendar credentials and Moodle provider access, completed a coordinated Moodle + Calendar production refresh, restored the local Academic Refresh MCP service, and re-read current admitted state through ChatGPT. The post-refresh read reported Moodle, Calendar and Gmail as `fresh_verified / fresh` with coverage still partial.

Proofs:
- `docs/jarvis/proofs/ACADEMIC_REFRESH_CHATGPT_TUNNEL_E2E_PROOF_2026-09-27.md`
- `docs/jarvis/proofs/ACADEMIC_PROVIDER_RECOVERY_CLOSEOUT_2026-09-27.md`
- `docs/jarvis/proofs/ACADEMIC_REFRESH_TUNNEL_LOGON_AUTOSTART_PROOF_2026-09-28.md`

On 2026-09-28 the Secure MCP Tunnel control-plane credential was persisted with Windows DPAPI for the current user, the `Jarvis Academic Refresh Tunnel` logon task was proven running, and a clean Windows sign-out/sign-in was followed by a successful ChatGPT `jarvis_academic_refresh` call without a manual tunnel command. Issue #105 was closed for this clean-logon lifecycle. The post-logon read showed Moodle, Calendar and Gmail as `stale_verified / expired` because the prior provider verification had aged beyond its freshness window; transport remained successful and no provider acquisition was performed.

## ContextPack v1

ContextPack remains the bounded deterministic selector downstream of already-normalized facts.

It:

- packs by priority + stable ID under item/canonical-byte budgets;
- preserves UNKNOWN/STALE/PARTIAL/conflict signals;
- performs bounded pre-canonicalization structural validation;
- remains `sourceOfTruth=false` and cannot mutate trust, authority or freshness.

It does not read providers or World State, resolve conflicts, call an LLM, create writes, or grant action authority.

## Source Health Diagnostics v1

Source Health Diagnostics remains a deterministic read-only explanation layer over already-authoritative metadata.

The supplied axes remain independent:

- health;
- freshness;
- coverage;
- absence authority;
- latest refresh-attempt facts;
- historical successful-observation facts.

A failed refresh supplies no new successful evidence but does not force stale freshness or failed health, erase earlier success, or prove nothing changed. The package grants no health/freshness/coverage/trust/absence authority and has no provider, World State, checkpoint or external-write capability.

## Morning Brief Context Assembly v1 — RDS #2 complete

RDS #2 introduced one bounded composition layer over already-materialized `morning-shadow-read-model-v5` state.

The architecture remains explicit:

**ContextPack selects.**  
**Source Health Diagnostics explains.**  
**Assembly composes; it does not adjudicate truth.**

The Feature Lab adapter projects bounded Morning Shadow sections into ContextPack candidates without selecting truth. The Reliability Lab adapter explicitly translates compatible existing Morning source-health metadata into generic diagnostics without replacing `morning-source-health-v1` or creating a canonical health engine. Main HQ composes the accepted outputs side-by-side and fails closed on incompatible versions or inconsistent materialized snapshot representations.

RDS #2 did **not** authorize or add:

- provider calls or provider refresh;
- broader OAuth scopes;
- production or local World State/checkpoint mutation;
- provider/external writes;
- LLM calls or live inference prompts;
- notifications or scheduling;
- source-conflict resolution;
- invented trust, health, freshness, coverage or absence authority.

The package remains an offline/read-only architectural bridge, not an autonomous reasoning or action layer.

## RDS #3 — integrated through PR #67

RDS #3 completes the bounded Morning materialization → reasoning-projection path without expanding source or action authority.

Completed packages:

- **Package A / Issue #58** — bounded Morning materialization and whole-operation admission before usable `morning-shadow-read-model-v5` output;
- **Package B / Issue #64** — Morning Brief Reasoning Projection v1 over one admitted Morning Shadow model, using the canonical ContextPack and Source Health paths;
- **Package C / Issue #59** — focused RDS #3 conformance/adversarial coverage;
- **Watchtower Issue #68** — completed preflight allocation correction bounding `current_entity` type-group materialization before large allocation;
- **Watchtower Issue #69** — completed real Package A → Package B seam verification.

The accepted integrated pipeline preserves boundedness, deterministic ordering, exact finite domains, fail-closed materialization and `absence=NOT_PROVEN` semantics in the reasoning projection. ContextPack remains the sole payload-selection/budget authority.

RDS #3 did **not** authorize or add:

- provider/network calls or provider refresh;
- OAuth scope expansion;
- World State mutation/write authority;
- provider/external writes;
- LLM/model execution or live prompt authority;
- notification/scheduler behavior;
- conflict resolution or winner selection;
- new trust, health, freshness, coverage or absence authority.

## Repository verification / protection

CI economy from PR #38 keeps full Ubuntu + Windows verification on every pull request, every push to `main`, and explicit manual dispatch. Automatic duplicate push verification for `integration/**`, `research/**` and `infra/**` remains removed.

Active ruleset `main-protection` requires PR integration, resolved review threads, strict Ubuntu + Windows checks and normal `merge`; deletion/non-fast-forward protection is enabled and no bypass actor is configured.

Issue #23 remains open because practical negative-test evidence requested by that issue has not yet been completed. Successful protected merges and active configuration are positive evidence, not fabricated proof that every forbidden mutation has been experimentally rejected.

## Source state

### Moodle

Audited VU Moodle read-only connector remains established: 26 allowlisted functions; 7 active courses and 35 assignments at last authoritative refresh; Maximum-Context Wave 1 runtime-verified; Wave 2 bounded structural surfaces live-verified. Gradebook remains permission-denied. Permission failure is not verified empty.

### Google Calendar

Readonly production path remains complete: OAuth, registry/occurrence reads, staged persistence, production promotion, Morning Shadow verification and conservative Calendar ↔ academic correlation. Recorded proof saw 4 calendars and 17 bounded occurrences. Calendar writes and global absence claims remain unauthorized.

### Gmail / forwarded VU Outlook

Production health-only path remains complete: exact `gmail.readonly`, bounded acquisition, privacy-minimal receipts, production promotion and Morning Shadow health-only verification. Recorded durable evidence remains 4 receipts + 1 health entity.

Semantic content remains unavailable/unauthorized in the health path. Provider-derived content remains untrusted with `instructionAuthority=none`. Healthy bounded evidence never proves Gmail-global, forwarded-VU-global or Teams-global absence.

### Teams / Microsoft 365

Signal/coverage and missed-activity mail contracts exist; complete authoritative Teams live ingestion remains unestablished and may still be tenant/admin constrained.

## Email semantic authority security

The authority-bearing pipeline remains:

`provider content -> canonical normalizer -> durable candidate provenance -> review decision -> trusted operator authority -> academic correlation`

PR #16, #25, #26 and #28 remain integrated. No live semantic-email materialization or real production semantic review/provenance/operator-authority event was performed by those offline security gates. Any future semantic provider operation requires a separate bounded gate.

## Workstream state after the Academic Refresh E2E milestone

- `primary-development` / Main HQ — repository-side acquisition integration through PR #119 and the final ACQ-1 provider-backed two-cycle proof are complete; architecture/integration/merge-order authority remains with HQ.
- `Jarvis Control Room 2` — 2026-09-27 provider recovery is closed; future live provider operations remain explicitly gated.
- `dev-lab-2` / reliability — used for narrowly scoped reliability patches; no independent merge authority.
- `research` / `security-review` / `docs-watchtower` retain coordination/adversarial/continuity roles without independent merge authority.

`CHAT = disposable workspace`; `GITHUB = persistent project memory`.

## Next architecture work

**Provider recovery is no longer the active blocker.** The next work should improve confidence and usefulness without weakening source authority.

Current sequence:

1. treat ACQ-1 as completed evidence; do not repeat provider acquisition merely to refresh proof artifacts;
2. preserve retained Moodle source/data-quality conflicts without rewriting provider facts;
3. characterize and, where repository-safe, improve the bounded Moodle `capability_unavailable` / `runtime_capability_denied` coverage path;
4. preserve Gmail as health-only until a separately authorized semantic materialization/review path exists;
5. preserve the proven clean-logon Secure MCP Tunnel autostart; sleep/wake and reboot remain optional future hardening;
6. select the next substantive package through Main-HQ architecture review while preserving explicit authorization for any future provider operation.

Current transport health is not provider freshness: the 2026-09-28 post-logon read succeeded end-to-end while Moodle, Calendar and Gmail were `stale_verified / expired` by age. The successful 2026-09-27 recovery remains valid historical evidence; semantic/permission coverage is still partial and global absence claims remain unauthorized.

No provider/OAuth/World-State-write/semantic-Gmail/LLM/scheduler/notification/external-write expansion is implied by this transition. Any such expansion still requires a separate explicit Main-HQ gate.

## Non-negotiable invariants

- `UNKNOWN != EMPTY`
- `STALE != FRESH`
- `PARTIAL != COMPLETE`
- failed refresh != nothing changed
- permission failure != verified empty
- bounded zero != global absence
- extraction != canonical provenance
- review integrity != operator authority
- operator authority != provider/task/write authority
- ContextPack selection != truth authority
- diagnostics explanation != source authority
- assembly composition != truth adjudication
- reasoning projection != truth/action/LLM authority

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**