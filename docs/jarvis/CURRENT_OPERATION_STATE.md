# Jarvis — Current Operation State

Updated: **2026-09-06**

This is the highest-precedence compact operational handoff. Always live-sync GitHub `main` before substantial work; do not recursively edit continuity merely to pin a docs-only merge SHA.

## Integrated runtime / process baseline

The latest substantive integration baseline before this reconciliation is:

`ebc184ba0190e4cf010d2f545da5aecf048234d6`

It contains:

- **ContextPack v1** integrated through PR #37 as a standalone, resource-bounded deterministic context selector;
- **CI economy** integrated through PR #38, removing duplicate automatic branch+PR verification while preserving PR verification, `main` post-merge verification and manual dispatch;
- **Source Health Diagnostics v1** integrated through PR #35 as a standalone deterministic interpretation layer over already-authoritative source metadata;
- active repository ruleset **`main-protection`** requiring PR integration, resolved review threads, strict Ubuntu + Windows required checks, normal `merge` method, and no configured bypass actor.

Verification evidence for the current substantive baseline:

- PR #38 post-merge Verification Gate #529 / `34028781139` — Ubuntu SUCCESS, Windows SUCCESS;
- PR #35 pre-merge Verification Gate #533 / `34029320585` — Ubuntu SUCCESS, Windows SUCCESS;
- PR #35 post-merge Verification Gate #534 / `34031255928` — Ubuntu SUCCESS, Windows SUCCESS.

Hosted CI proves repository code/test state only. It never implies provider access, production mutation, OAuth expansion or external-write authority.

## ContextPack v1

ContextPack is integrated as a standalone library only. It selects already-normalized candidate facts under deterministic item/canonical-byte budgets and preserves UNKNOWN/STALE/PARTIAL/conflict signals.

Pre-canonicalization resource hardening bounds candidate/metadata counts, structural depth/nodes, object/array sizes, UTF-8 strings/keys, aggregate structural cost and cycles. The Main-HQ acceptance proof also covers worst-case diagnostic metadata under a zero payload budget.

ContextPack is **not** a source of truth, trust/authority/freshness engine, provider reader, World State adapter, Morning Shadow adapter, LLM integration or action authority.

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

- `primary-development` / Main HQ — final architecture, integration and merge-order authority;
- `feature-lab-1` — ContextPack v1 package completed/integrated; no new substantive task until RDS dispatch;
- `dev-lab-2` / Reliability Lab — Source Health Diagnostics v1 completed/integrated; no new substantive task until RDS dispatch;
- `research` / `security-review` / `docs-watchtower` — coordination, adversarial review, continuity and collision detection.

Auxiliary workstreams do not independently merge substantive runtime work into `main`.

## Next substantive decision

**STOP substantive development after this reconciliation and wait for RDS #2.**

Morning Brief Context Assembly is **not started** and is not implicitly authorized by ContextPack or Source Health integration.

Independent deferred work remains separate unless RDS explicitly prioritizes it: manual commitment apply, Teams/M365 coverage, future bounded semantic-email live gate, and practical completion evidence for issue #23.

## Authority state

Repository development through isolated branches and protected verified merges is authorized. Repeat provider reads merely to refresh evidence, broader OAuth scopes, provider writes, arbitrary remote shell authority and global absence claims are not implicitly authorized.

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
