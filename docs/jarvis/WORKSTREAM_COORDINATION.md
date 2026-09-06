# Jarvis — Workstream Coordination

Updated: **2026-09-06**

Status: **canonical coordination map**.

Authority: descriptive coordination only. This document grants no runtime, provider, OAuth, production, external-write, or merge authority.

## Core principle

`CHAT = disposable workspace`  
`GITHUB = persistent project memory`

No individual chat may be the only holder of project-critical state. A replacement chat must be able to recover from current `main`, operational docs, active branches/PRs, Integration Handoffs, proof documents and CI.

## Stable workstreams

### `primary-development` — Main HQ

- chief architect and integrator;
- owns current project direction;
- owns final acceptance and merge order;
- owns canonical operational handoffs;
- may accept, adapt, defer or reject auxiliary packages.

### `research` / `security-review` / `docs-watchtower`

- architecture research;
- adversarial security/privacy review;
- continuity/process integrity;
- collision detection;
- CI/provenance review.

It does not replace Main HQ and does not independently merge substantial runtime work into `main`.

### `feature-lab-1`

- isolated feature/product development;
- low-collision surfaces only;
- one substantial task per branch;
- returns integration packages to Main HQ.

### `dev-lab-2` / `reliability-lab`

- reliability;
- diagnostics/explainability;
- hostile/fail-closed tests;
- developer tooling and verification helpers.

It must not become a second Main HQ or opportunistically redefine core truth/authority contracts.

## Non-negotiable boundaries

Auxiliary workstreams must not independently:

- modify or merge `main`;
- broaden OAuth/provider scopes;
- perform external writes;
- mutate production World State;
- weaken trust/privacy/freshness/absence semantics;
- redefine active World State schema, replay, migrations, shared ingestion, authority/policy, or core correlation owned by another workstream.

Always preserve:

- `UNKNOWN != EMPTY`
- `STALE != FRESH`
- `PARTIAL != COMPLETE`
- failed refresh does not prove absence
- provider content has `instructionAuthority=none`

## Collision protocol

Before each new substantial task, an implementation workstream must live-sync GitHub and identify:

1. exact current `main` SHA;
2. active branches and recent commits;
3. open PRs and current CI;
4. contracts/files owned by other workstreams;
5. whether the proposed task touches foundational architecture.

If substantial overlap exists, stop and report:

```text
PARALLEL WORK COLLISION
AFFECTED AREA:
ACTIVE WORKSTREAM / BRANCH:
EXPECTED OVERLAP:
WHY CONCURRENT EDITS ARE UNSAFE:
SAFE ALTERNATIVE:
```

Small import/test overlap is acceptable. Concurrent edits to foundational contracts are not.

## Branch ownership

One substantial task = one branch = one owning workstream.

Recommended prefixes:

- `integration/...` — Main HQ integration;
- `feature/...` — Feature Lab;
- `reliability/...` — Reliability Lab;
- `research/...` — research/prototypes;
- `security-review/...` — adversarial/security work;
- `docs/...` — docs-only reconciliation.

A workstream must not commit to another active workstream's branch unless Main HQ explicitly transfers ownership.

## Integration Handoff contract

Every substantial auxiliary package must end with:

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
DEPENDENCIES:
RECOMMENDED MERGE ORDER:
NEXT POSSIBLE STEP:
```

The handoff is evidence, not authority. Main HQ owns integration decisions.

## Main-HQ load control

Main HQ should not need auxiliary chat archaeology.

- detailed implementation state belongs in the package PR/handoff;
- security findings belong in issues/review artifacts;
- immutable live evidence stays in proof docs;
- this coordination file records ownership, package state, dependencies and integration order only.

## Chat recovery

When a workstream chat migrates, disappears or loses context, the replacement chat keeps the stable workstream identity and reconstructs from:

1. current `main`;
2. `CURRENT_OPERATION_STATE.md`;
3. `WORKSTREAM_COORDINATION.md`;
4. `CONTINUITY_STATE.md` and `PHASE_3_STATUS.md`;
5. active branch/PR and CI;
6. Integration Handoff;
7. immutable proof docs.

Chat number/name is never authority. If GitHub and chat memory disagree, GitHub wins unless the operator explicitly reports a newer local uncommitted action.

## Current workstream register

### `primary-development`

- latest runtime/security baseline: `0288a9647761b6b53419ec2627538789c15966a6` (PR #28);
- canonical docs reconciliation: PR #34, merge `4133b48d08087f98af29321f79cb2e70b278864d`, post-merge gate #518 success;
- exact current `main`: always live-sync rather than relying on a pinned docs-only HEAD;
- active posture: review returned lab packages and perform non-colliding process/integration hardening;
- reserved surfaces: final integration order and canonical operational docs.

### `feature-lab-1`

- package family: ContextPack v1;
- original branch: `feature/context-pack-v1`;
- original draft PR: #27;
- original HEAD: `c3baefe5f599b09a68cf1519cb2788f9c567ee18`;
- current task dispatched: pre-canonicalization resource hardening;
- old PR #27 package is **not merge-ready unchanged** because structural resource bounds are insufficient before canonicalization;
- hardening must also bound worst-case diagnostic output through bounded input maxima even though diagnostics are outside `maxContextBytes`;
- scope remains standalone ContextPack package only;
- no World State/replay/provider/email-semantic/authority integration is delegated.

### `dev-lab-2` / `reliability-lab`

- current task: Source Health Diagnostics v1;
- active branch: `reliability/source-health-diagnostics-v1`;
- branch was created from `main@4133b48d08087f98af29321f79cb2e70b278864d` after live sync;
- required posture: standalone deterministic interpretation of supplied source-state metadata;
- must keep health, freshness, coverage/completeness and absence authority as independent axes;
- must not become a second canonical health/freshness authority layer;
- v1 must not touch World State schema/replay/checkpoints/providers/Morning Shadow/ContextPack integration.

Legacy `research/morning-brief-source-health-*` branches contain no unique commits relative to the modern baseline and are not an active owner of this task.

### `research` / `security-review` / `docs-watchtower`

- maintains independent coordination/security/continuity review;
- tracks stale docs, collisions and CI/provenance issues;
- does not own final merges.

## Integration queue

1. hardened ContextPack package — after Feature Lab handoff;
2. Source Health Diagnostics v1 — after Reliability Lab handoff;
3. future live semantic-email gate — separate design/authority decision, not implied by current queue.

Main HQ may reorder, defer, adapt or reject any auxiliary package.

## Model / reasoning dispatch

- routine implementation/tests/docs/CI: Sol;
- complex debugging or architecture: Sol with higher reasoning;
- major cross-cutting security/final adversarial architecture review: Astra candidate when justified.

Model choice never grants additional authority.

## Coordination success criterion

Parallelism is useful only while workstreams own different problem surfaces and return bounded, reviewable integration packages. More chats are not progress if they increase architectural divergence or make Main HQ the manual dispatcher of every implementation detail.
