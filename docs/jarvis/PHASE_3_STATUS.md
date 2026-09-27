# Jarvis — Phase 3 Status

Updated: **2026-09-27**

Status: **Phase 3 academic read-side is end-to-end reachable from ChatGPT through the Secure MCP Tunnel. ACQ-1A/1B acquisition foundations are integrated; the Academic Refresh capability payload-bound defect is fixed and production-read proven. Current admitted source state is stale/partial, so provider credential recovery and explicitly authorized bounded refresh are the next operational concern.**

## Current substantive baseline

Always live-sync exact `main` before substantial work. The current canonical runtime/process baseline is:

`58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`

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

This proves the read-side route end-to-end but does not prove freshness. The successful read itself performed no provider acquisition and reported all three represented sources as stale/expired with partial coverage.

Proof: `docs/jarvis/proofs/ACADEMIC_REFRESH_CHATGPT_TUNNEL_E2E_PROOF_2026-09-27.md`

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

- `primary-development` / Main HQ — repository-side integration through PR #100 is complete; architecture/integration/merge-order authority remains with HQ.
- `Jarvis Control Room 2` — next operational recovery surface: Calendar credential recovery, Gmail explicit query-contract rebootstrap, bounded provider refresh/promotion, and later ACQ-1 proof only under explicit authorization.
- `dev-lab-2` / reliability — used for narrowly scoped reliability patches; no independent merge authority.
- `research` / `security-review` / `docs-watchtower` retain coordination/adversarial/continuity roles without independent merge authority.

`CHAT = disposable workspace`; `GITHUB = persistent project memory`.

## Next architecture work

**The next work is provider recovery/freshness under the already-integrated bounded acquisition architecture.**

Current sequence:

1. re-check Google Calendar credential health with a minimum bounded probe; an earlier expired/revoked-token failure was followed by a later verified Calendar cycle, so recover only if the current probe fails;
2. perform the explicit Gmail query-contract rebootstrap added by PR #99 rather than any implicit migration;
3. run only explicitly authorized bounded Moodle/Calendar/Gmail acquisition and verified promotion/publication paths;
4. use the now-proven Academic Refresh read-side to inspect refreshed admitted state;
5. run one authoritative ACQ-1 two-cycle proof only under separate explicit authorization and without automatic retry.

The Secure MCP Tunnel daemon is currently a manual runtime process; persistent tunnel-client autostart remains separate future operational hardening.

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