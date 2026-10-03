# Jarvis — Workstream Coordination

Updated: **2026-10-03**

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

- current canonical main at ACQ-2 architecture review: `06e8303bd688512196c234b81f05ab59b05af570`;
- latest substantive acquisition runtime/proof baseline remains `1eeb6523a0cfd8e2cd0d8f5aca47022c0f083043`;
- Academic Refresh v2 and deadline-review surface are integrated through PR #108;
- ACQ-1A/1B foundations, failure-evidence hardening, Gmail credential/query recovery fixes, and canonical due/skip proof correction are integrated through PR #119;
- the final authorized ACQ-1 provider-backed two-cycle proof is verified and complete;
- durable ACQ-1 proof: `docs/jarvis/proofs/ACQ1_FINAL_TWO_CYCLE_LIVE_PROOF_2026-10-01.md`;
- independent Astra post-ACQ-1 architecture review returned `PASS_WITH_REQUIRED_CHANGES` for scheduled acquisition;
- Main-HQ ratified `docs/jarvis/ACQ2_SCHEDULED_ACQUISITION_CONTRACT_V1.md` on branch `docs/acq2-contract-checkpoint-v1`;
- final architecture, integration order, canonical docs and merge authority remain reserved to Main HQ.

### `Jarvis Control Room 2`

- historical/standby operational recovery surface, not a second architecture authority;
- the 2026-09-27 Calendar/Moodle provider-freshness recovery is closed successfully;
- Academic Refresh clean-logon Secure MCP Tunnel autostart is proven on 2026-09-28 and Issue #105 is closed;
- the final ACQ-1 provider-backed two-cycle proof is completed and must not be repeated merely to refresh evidence;
- ACQ-2 recurring provider activation is **not** authorized by the architecture contract or docs branch;
- any future bounded recurring provider activation requires the separate ACQ-2C operator gate;
- stale-by-age source state does not itself grant standing refresh authority;
- may consume Main-HQ handoffs and exact repository state but must not weaken source-specific gates.

### `dev-lab-2` / `reliability-lab`

- next intended package after ACQ-2 contract integration: provider-free ACQ-2A admission/reconciliation reliability work;
- owns narrowly scoped authority/accounting/crash/backoff hostile testing when dispatched;
- must not load provider credentials, install Windows tasks or perform provider access under ACQ-2A;
- must return exact-base/head, changed-file scope, tests and limitations to Main HQ;
- does not independently redefine recurring authority or merge substantial runtime work.

### `feature-lab-1`

- no active ACQ-2 package in this checkpoint;
- remains available for later isolated Morning/product work after Main-HQ dispatch.

### `research` / `security-review` / `docs-watchtower`

- Astra post-ACQ-1 autonomy-boundary review is complete;
- maintains independent coordination/security/continuity review;
- future separate review boundaries include semantic Gmail/Teams, notification/action authority, model/action broker and 24/7 topology;
- does not own final merges.

## Integration queue

The ACQ-1 recovery/proof queue is complete. The active sequence is now:

1. integrate `ACQ2_SCHEDULED_ACQUISITION_CONTRACT_V1.md` through the protected docs PR/CI workflow;
2. open and implement **ACQ-2A — Offline admission/reconciliation** from the exact integrated contract baseline;
3. separately review/fix only cross-cutting prerequisites required by ACQ-2A findings, such as monotonic bounded waits, retry-after interaction and process-containment support;
4. complete **ACQ-2B — Windows lifecycle** with synthetic workers and no live academic-provider activation;
5. request a separate explicit operator gate for **ACQ-2C — Finite recurring-read activation**;
6. after scheduled acquisition is safe, proceed independently with **MORNING-1** deterministic snapshot/orchestration binding;
7. keep MORNING-2 model execution, NOTIFY-1 delivery authority and semantic Gmail/Teams outside ACQ-2.

No live provider operation is authorized merely by appearing in this queue.

## ACQ-2 architectural boundaries

Current Main-HQ ratification requires:

- fixed local reconciliation tick for v1; cadence configurable and not equivalent to polling frequency;
- freshness TTL remains evidence-age policy;
- `on_nonfresh` is the initial refresh-candidate mode;
- attempt eligibility/backoff/budgets remain separate from freshness;
- explicit recurring operator grant before autonomous provider reads;
- fresh single-use plan/state-bound invocation capability per admitted provider execution;
- scheduler single-flight before ACQ ownership;
- separate operational scheduler journal; journal state is not academic evidence;
- zero coordinator retries; later attempts are new invocations;
- missed ticks collapse to one current reconciliation;
- recovery-required state blocks recurrence until explicit recovery;
- dedicated one-cycle runner; never schedule the ACQ-1 proof CLI;
- no model, notification, semantic-email, provider-write or external-write authority.

## Model / reasoning dispatch

- routine implementation/tests/docs/CI: Sol-class model;
- complex debugging or architecture: high-reasoning Sol/Astra-class model;
- major cross-cutting security/final adversarial architecture review: Astra-class review when justified.

Model choice never grants additional authority.

## Coordination success criterion

Parallelism is useful only while workstreams own different problem surfaces and return bounded, reviewable integration packages. More chats are not progress if they increase architectural divergence or make Main HQ the manual dispatcher of every implementation detail.
