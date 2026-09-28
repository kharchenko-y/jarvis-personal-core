# Jarvis — Workstream Coordination

Updated: **2026-09-28**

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

### `primary-development` / Main HQ

- current substantive runtime baseline: `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`;
- PR #100 Academic Refresh capability payload-bound fix is merged and real ChatGPT -> Secure MCP Tunnel -> local MCP -> production read-side success is proven;
- ACQ-1A/1B foundations and failure-evidence hardening are integrated through PRs #87/#92/#93/#94/#95/#96;
- Gmail explicit query-contract rebootstrap is integrated through PR #99;
- final architecture, integration order, canonical docs and merge authority remain reserved to Main HQ.

### `Jarvis Control Room 2`

- historical/standby operational recovery surface, not a second architecture authority;
- the 2026-09-27 Calendar/Moodle provider-freshness recovery is closed successfully;
- Academic Refresh clean-logon Secure MCP Tunnel autostart is proven on 2026-09-28 and Issue #105 is closed;
- any future bounded provider acquisition/promotion still requires explicit live-operation authorization;
- authoritative ACQ-1 two-cycle live proof remains separately authorized and must not auto-retry;
- stale-by-age source state does not itself grant standing refresh authority;
- may consume Main-HQ handoffs and exact repository state but must not weaken source-specific gates.

### `dev-lab-2` / `reliability-lab`

- current posture: no standing active package after PR #100;
- owns narrowly scoped reliability/debugging work when dispatched;
- must return exact-base/head, changed-file scope, tests and limitations to Main HQ;
- does not independently redefine truth/authority contracts or merge substantial runtime work.

### `feature-lab-1`

- no current active package in this checkpoint;
- remains available for isolated product/feature work only after Main-HQ dispatch.

### `research` / `security-review` / `docs-watchtower`

- maintains independent coordination/security/continuity review;
- tracks stale docs, collisions and CI/provenance issues;
- does not own final merges.

## Integration queue

1. docs-only reconciliation for the 2026-09-27 Academic Refresh E2E milestone;
2. Calendar credential-health recheck, with recovery only if unhealthy — explicit operator/provider operation, not implied by docs integration;
3. Gmail query-contract rebootstrap using the integrated explicit gate;
4. bounded source acquisition and verified promotion/publication after explicit authorization;
5. Academic Refresh read-only verification of refreshed admitted state;
6. authoritative ACQ-1 two-cycle live proof only under separate explicit authorization.

Main HQ may reorder, defer, adapt or reject any auxiliary package. No live provider operation is authorized merely by appearing in this queue.

## Model / reasoning dispatch

- routine implementation/tests/docs/CI: Sol;
- complex debugging or architecture: Sol with higher reasoning;
- major cross-cutting security/final adversarial architecture review: Astra candidate when justified.

Model choice never grants additional authority.

## Coordination success criterion

Parallelism is useful only while workstreams own different problem surfaces and return bounded, reviewable integration packages. More chats are not progress if they increase architectural divergence or make Main HQ the manual dispatcher of every implementation detail.
