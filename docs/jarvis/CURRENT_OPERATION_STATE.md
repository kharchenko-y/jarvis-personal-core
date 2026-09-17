# Jarvis — Current Operation State

Updated: **2026-09-17**

This is the highest-precedence compact operational handoff. Always live-sync GitHub `main` before substantial work; do not recursively edit continuity merely to pin a docs-only merge SHA.

## Integrated runtime / process baseline

The current canonical substantive integration baseline is:

`8fbe0c67aa3496ea1462a560a60a0b1f626f5cf9`

It contains:

- **ContextPack v1** integrated through PR #37 as a standalone, resource-bounded deterministic context selector;
- **CI economy** integrated through PR #38, removing duplicate automatic branch+PR verification while preserving PR verification, `main` post-merge verification and manual dispatch;
- **Source Health Diagnostics v1** integrated through PR #35 as a standalone deterministic interpretation layer over already-authoritative source metadata;
- **Morning Brief Context Assembly v1** integrated through PR #42 as a deterministic, bounded, offline, read-only composition layer over already-materialized Morning Shadow/read-model state;
- **RDS #3 bounded Morning materialization + Morning Brief Reasoning Projection v1** integrated through PR #67, including Package A/B/C and the accepted Watchtower corrections from Issues #68 and #69;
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

## Production source state

### Google Calendar

Readonly production path remains established: OAuth, bounded reads, staged persistence, production promotion, Morning Shadow verification and conservative academic correlation. Recorded live proof saw 4 calendars and 17 bounded occurrences. No repeat provider read is required merely because chat context changed.

### Gmail

Production **health-only** path remains established: readonly connectivity, bounded acquisition, privacy-minimal receipts, production promotion and Morning Shadow health consumption. Recorded durable evidence contains 4 receipts + 1 health entity.

Semantic content is still unavailable/unauthorized in this path. Provider content remains untrusted with `instructionAuthority=none`. No Gmail-global or Teams-global absence claim is authorized.

### Moodle

Established read-only state remains: 26 allowlisted functions, 7 active courses and 35 assignments at the last authoritative refresh; Maximum-Context Wave 1 runtime-verified and Wave 2 bounded structural surfaces live-verified. Gradebook remains permission-denied; permission failure is not emptiness.

### Teams / Microsoft 365

Signal/coverage and missed-activity mail contracts exist, but complete authoritative Teams live ingestion is not established. Partial/forwarded-mail evidence cannot prove complete Teams absence.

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

- `primary-development` / Main HQ — RDS #3 integration complete; final architecture, integration and merge-order authority remains with HQ;
- RDS #3 Package A/B/C and Watchtower corrections #68/#69 are completed and no longer preparatory workstreams;
- `research` / `security-review` / `docs-watchtower` — coordination, adversarial review, continuity and collision detection remain non-merge authority.

## Next substantive work

**RDS #3 is COMPLETE. The next product-facing work is Academic Refresh Orchestration / Coverage v1.**

The source-availability R&D basis is Issue #65, which distinguishes connector installation/authentication/exposure/current-conversation permission/action permission/provider success and requires one-source failure not to erase successful evidence from other sources. The current implementation dispatch is Issue #73.

This next package must preserve current read-only and epistemic boundaries. Any provider/OAuth expansion, World State write authority, semantic Gmail authority, LLM execution, scheduler/notification behavior or external-write capability requires a separate explicit authorization path.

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