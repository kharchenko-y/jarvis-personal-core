# Jarvis Workstream Coordination

Status: active coordination document
Owner: docs-watchtower / security-review workstream
Authority: descriptive coordination only; this document does not grant runtime, provider, OAuth, production, write, or merge authority.

## Purpose

This document is the continuity map for parallel Jarvis development. Its job is to make any individual chat disposable: if a chat is migrated, deleted, reaches context limits, or becomes unavailable, the project must still be able to resume from repository evidence and explicit handoffs.

Repository state, verified proofs, CI, and current operation documents remain source of truth. Chat memory is never authoritative project state.

## Workstream topology

### primary-development (Main HQ)
- Role: chief architect, integrator, owner of current project direction.
- Owns final integration decisions and merge order into `main`.
- May reject, adapt, defer, or integrate packages from auxiliary workstreams.
- Current chat label is operational only and may change; the stable identity is `primary-development`.

### research / security-review / docs-watchtower
- Role: architecture research, adversarial review, security/privacy analysis, continuity reconciliation, process integrity.
- Does not own `main` and does not merge substantial runtime changes into `main`.
- May create isolated review/docs branches, issues, proofs, and integration handoffs.
- Must avoid racing active primary-development runtime surfaces.

### feature-lab-1
- Role: independent product/function development with minimal overlap with Main HQ.
- Works from verified `main` in isolated branches.
- Must stop on fundamental collisions with active workstreams.
- Finishes with an Integration Handoff; Main HQ decides integration.

### dev-lab-2 / reliability-lab
- Role: reliability, explainability, diagnostics, test infrastructure, developer tooling, fail-closed fixtures, and other cross-cutting improvements that do not redefine core contracts.
- Works in isolated branches only.
- Must not become a second Main HQ or silently change core architecture.

## Non-negotiable authority boundaries

No auxiliary workstream may, without a separate explicit authority decision:
- modify or merge `main` directly;
- broaden OAuth/provider scopes;
- perform external writes;
- read, print, copy, summarize, upload, commit, or test production secrets;
- mutate production World State;
- weaken trust/privacy/freshness/absence semantics;
- redefine World State schema, replay, migrations, authority/policy, or shared ingestion while another workstream owns that surface.

`UNKNOWN != EMPTY`, `STALE != FRESH`, `PARTIAL != COMPLETE`, and failed refresh does not prove absence.

## Collision protocol

Before a new substantial task, every implementation workstream must live-sync GitHub and identify:
1. exact `main` commit SHA;
2. active branches and recent commits;
3. open PRs and current CI state;
4. files/contracts being modified by other workstreams;
5. whether the proposed task touches shared architecture.

If substantial overlap exists, stop and report:

```
PARALLEL WORK COLLISION
- affected area
- active branch/workstream
- expected overlap
- why concurrent changes are unsafe
- alternative safe task
```

Small import/test overlap is acceptable. Parallel edits to foundational contracts are not.

## Branch ownership

One substantial task = one branch = one owning workstream.

Recommended prefixes:
- `integration/...` for primary-development integration work;
- `feature/...` for product/function packages;
- `reliability/...` for diagnostics/testing/reliability work;
- `research/...` for prototypes/research;
- `security-review/...` for adversarial review fixes or proof branches;
- `docs/...` for documentation-only reconciliation.

A workstream must not commit to another active workstream's branch unless Main HQ explicitly transfers ownership.

## Handoff contract

Every completed package must provide:

```
FEATURE:
STATUS: READY / PARTIAL / BLOCKED
ORIGIN_WORKSTREAM:
EXACT BASE MAIN:
BRANCH:
HEAD:
COMMITS:
FILES CHANGED:
WHAT WAS IMPLEMENTED:
ARCHITECTURAL CONTRACT:
TESTS:
VERIFY:
CI:
SECURITY / PRIVACY:
WORLD STATE / REPLAY:
KNOWN LIMITATIONS:
INTEGRATION RISKS:
RECOMMENDED MERGE ORDER:
NEXT POSSIBLE STEP:
```

Handoffs are descriptive evidence, not merge authority.

## Chat migration / deletion protocol

No chat is allowed to be the only holder of project-critical state.

Before or immediately after migration of a workstream chat, rebuild continuity from:
- latest `main` and active branch HEADs;
- `docs/jarvis/CURRENT_OPERATION_STATE.md` or its current successor;
- continuity/status docs;
- immutable proof/evidence docs;
- open PRs/issues;
- CI runs;
- the latest Integration Handoff for the workstream.

The new chat should use the stable workstream identity (`primary-development`, `feature-lab-1`, `dev-lab-2`, etc.), not depend on a chat number.

If a chat disappears without handoff, GitHub state wins. Reconstruct from commits, PR descriptions/comments, tests, proofs, and current operation docs. Do not infer missing authority from chat absence.

## Coordination register

This section is intentionally compact. It should be updated when workstreams start/finish substantial packages or when ownership changes.

### primary-development
- Authority: final architecture/integration decisions.
- Current hot surface: email semantic candidate provenance / trusted review authority chain.
- Avoid: email semantic review/provenance, authority journal, correlation sink, shared trust contracts while active.

### feature-lab-1
- Latest completed package: ContextPack v1.
- Branch: `feature/context-pack-v1`.
- Handoff HEAD: `c3baefe5f599b09a68cf1519cb2788f9c567ee18`.
- Integration state: draft PR / review package only; not authoritative until Main HQ integrates.
- Scope: standalone deterministic context selection/budgeting; no World State/replay/provider/LLM integration.

### dev-lab-2 / reliability-lab
- Initial assignment: sync first, then propose 3-5 low-collision reliability/tooling tasks.
- Preferred first candidate: Source Health Diagnostics v1, subject to live collision check.
- No branch or implementation should begin until its initial sync report is reviewed.

### research / security-review / docs-watchtower
- Maintains this coordination map.
- Reviews active workstreams for security, continuity, CI, provenance, and collision risk.
- Does not replace Main HQ.

## Integration queue

Packages should enter this queue only when they have a complete handoff and verification evidence.

1. ContextPack v1 — ready for Main HQ review; standalone integration candidate.
2. Additional packages — append with exact branch/HEAD and dependencies.

Main HQ owns merge order. A package may be technically green yet still be deferred for architecture or sequencing reasons.

## Model / reasoning dispatch

Default engineering model choice should be proportional to task risk, not prestige.
- Routine implementation, tests, docs, CI fixes: capable default model / normal-high reasoning.
- Multi-surface debugging, security-sensitive refactors, architecture synthesis: higher reasoning.
- Astra-class review: reserve for high-value adversarial audits, cross-cutting architecture, major refactors, or final review where reduced rework justifies scarce allowance.

Model choice never weakens repository governance or authority boundaries.

## Current coordination principle

Parallelism is successful only when each workstream owns a different problem surface and produces mergeable evidence. More chats are useful only while Main HQ can still review and integrate their output without becoming the bottleneck.
