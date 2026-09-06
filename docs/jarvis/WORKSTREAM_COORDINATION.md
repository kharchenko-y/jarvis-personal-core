# Jarvis Workstream Coordination

Status: active coordination / continuity map
Last live-sync baseline: `main@0288a9647761b6b53419ec2627538789c15966a6`
Owner: `docs-watchtower` / `security-review`
Authority: descriptive coordination only. This file does not grant runtime, provider, OAuth, production, external-write, or merge authority.

## Purpose

This document exists so that any individual Jarvis chat can disappear without taking project continuity with it.

Chat memory is never authoritative project state. Repository state, verified proofs, CI, current-operation docs, PRs/issues, and explicit handoffs are authoritative evidence.

The goal is to keep parallel development fast without letting workstreams silently collide or forcing Main HQ to reconstruct every auxiliary chat manually.

## Stable workstream identities

### `primary-development` — Main HQ
- Chief architect and integrator.
- Owns current project direction and final integration/merge decisions.
- May accept, adapt, defer, or reject auxiliary packages.
- Chat numbers/names are temporary; the stable identity is `primary-development`.

### `research` / `security-review` / `docs-watchtower`
- Architecture research, adversarial review, security/privacy analysis, continuity reconciliation, CI/process integrity.
- Does not own `main` and does not replace Main HQ.
- May create isolated docs/review branches, issues, proof artifacts, and handoffs.

### `feature-lab-1`
- Independent product/function development with low collision risk.
- Works only from live-verified `main` in isolated branches.
- Finishes each substantial task as a reviewed integration package for Main HQ.

### `dev-lab-2` / `reliability-lab`
- Reliability, explainability, diagnostics, developer tooling, hostile/fail-closed fixtures, verification helpers, and bounded cross-cutting improvements.
- Must not become a second Main HQ or redefine core architecture opportunistically.
- Works only in isolated branches after live sync and task approval.

## Non-negotiable boundaries

Auxiliary workstreams must not, without separate explicit authority:
- modify or merge `main` directly;
- broaden OAuth/provider scopes;
- perform external writes;
- read/print/copy/upload/commit/test production secrets;
- mutate production World State;
- weaken trust/privacy/freshness/absence semantics;
- redefine World State schema, replay, migrations, shared ingestion, authority/policy, or core correlation while another workstream owns that surface.

Always preserve:
- `UNKNOWN != EMPTY`
- `STALE != FRESH`
- `PARTIAL != COMPLETE`
- failed refresh does not prove absence
- provider content has `instructionAuthority = none`

## Collision protocol

Before every new substantial task, an implementation workstream must live-sync GitHub and identify:
1. exact `main` SHA;
2. active branches and recent commits;
3. open PRs and latest CI state;
4. files/contracts currently owned by other workstreams;
5. whether the proposed task touches shared/fundamental architecture.

If substantial overlap exists, stop and report:

```text
PARALLEL WORK COLLISION
- affected area
- active branch/workstream
- expected overlap
- why concurrent changes are unsafe
- safe alternative task
```

Small import/test overlap is acceptable. Concurrent edits to foundational contracts are not.

## Branch ownership

One substantial task = one branch = one owning workstream.

Recommended prefixes:
- `integration/...` — Main HQ integration work
- `feature/...` — Feature Lab packages
- `reliability/...` — Reliability Lab packages
- `research/...` — prototypes/research
- `security-review/...` — adversarial/security work
- `docs/...` — documentation-only reconciliation

A workstream must not commit to another active workstream's branch unless Main HQ explicitly transfers ownership.

## Integration Handoff contract

Every substantial package must end with:

```text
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

Handoffs are evidence, not authority. Main HQ owns merge order and acceptance.

## Chat migration / deletion protocol

No chat may be the only holder of project-critical state.

When any workstream migrates, reaches context limits, is deleted, or becomes unavailable, the replacement chat reconstructs state from:
- current `main` and active branch HEADs;
- `docs/jarvis/CURRENT_OPERATION_STATE.md` or its current successor;
- continuity/status docs;
- immutable proof/evidence docs;
- open PRs/issues;
- CI runs;
- latest Integration Handoff for that workstream;
- this coordination file.

The replacement chat keeps the stable workstream identity (`primary-development`, `feature-lab-1`, `dev-lab-2`, etc.). Chat numbers are never part of authority.

If a chat disappears without a handoff, GitHub state wins. Reconstruct from commits, PR descriptions/comments, tests, proofs, and current-operation docs. Never infer missing authority from chat absence.

## Main-HQ load control

Main HQ should not have to read whole auxiliary chat histories.

For every auxiliary package:
- detailed technical state belongs in the package PR/handoff;
- this file stores only workstream ownership, branch/HEAD, package state, dependencies, and integration queue position;
- security findings should be issues/review artifacts with explicit provenance;
- immutable proof stays in proof docs rather than being rewritten into summaries.

This keeps Main HQ focused on integration decisions rather than archaeology.

## Current workstream register

### `primary-development`
- Current `main`: `0288a9647761b6b53419ec2627538789c15966a6`.
- Latest integrated milestone: PR #28, canonical bounded email candidate provenance before trusted review authority and academic correlation.
- Previous email semantic provenance hot surface is now integrated; next active Main-HQ surface must be discovered by live sync rather than inferred here.
- Auxiliary labs must still avoid email semantic authority/provenance/correlation unless live sync shows Main HQ has moved away and explicitly delegates that surface.

### `feature-lab-1`
- Latest package: ContextPack v1.
- Development base: `09798b9ae9f5154e71afee501482a80209e8643a`.
- Branch: `feature/context-pack-v1`.
- HEAD: `c3baefe5f599b09a68cf1519cb2788f9c567ee18`.
- Review surface: draft PR #27.
- State: READY integration candidate; not merged and not authoritative.
- Scope: standalone deterministic context selection/budgeting with provenance/freshness/conflict preservation; no World State/replay/provider/LLM integration.
- Main has advanced since its base, so Main HQ must perform final collision/divergence review before integration.

### `dev-lab-2` / `reliability-lab`
- State: NOT STARTED.
- First action: live sync + 3-5 candidate tasks; no implementation until task approval.
- Preferred task family: source-health diagnostics, explainability, verification helpers, hostile/fail-closed fixtures, developer tooling.
- Suggested first candidate only: Source Health Diagnostics v1, subject to live collision check.
- Ignore `reliability/dev-lab-2-bootstrap`; it is an empty placeholder branch and not an active task branch.

### `research` / `security-review` / `docs-watchtower`
- Maintains this coordination map and independent review.
- Reviews Main HQ and labs for collision, continuity, security, CI/provenance, and stale operational documentation.
- Does not merge runtime work into `main`.

## Integration queue

1. ContextPack v1 — READY for Main HQ review; draft PR #27; standalone package.
2. DEV LAB 2 packages — none yet.

Main HQ may reorder, defer, adapt, or reject packages.

## Model / reasoning dispatch

Model choice follows risk and expected rework reduction:
- routine implementation/tests/docs/CI fixes: capable default model, normal/high reasoning as needed;
- multi-surface debugging/security-sensitive refactors: higher reasoning;
- Astra-class review: reserve for major architecture, adversarial security review, cross-cutting refactors, or final high-value audit where scarce allowance is justified.

Model choice never weakens repository governance or authority boundaries.

## Coordination principle

Parallelism is successful only when each workstream owns a different problem surface and returns mergeable evidence. More chats help only while Main HQ can review/integrate their output without becoming the bottleneck.
