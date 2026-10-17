# Jarvis — Workstream Coordination

Updated: **2026-10-17**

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

## Current workstream register — 2026-10-17

**Current detailed checkpoint:** [Main HQ ACQ-2 continuity](MAIN_HQ_ACQ2_CONTINUITY_2026-10-17.md). This section supersedes the previous October 3 "ACQ-2A not started" workstream queue. Independently LIVE-SYNC exact main and newest issues/PRs before acting.

### primary-development / Main HQ

- Latest verified canonical integration checkpoint: main@22b97301dbece63973c84e905217333f713c3c9c, merge of PR #137 from exact reviewed head 687bba9352f7d165122fb02b18e718db8af631e3.
- F2/F3/F4 and strict v2 journal handling integrated in code; legacy v1 is fail-closed.
- **Postmerge Gate #861 FAILED Windows 2/2** (#1080 fixture inventory), Ubuntu 2/2 PASS. C0 Issue #136 remains open; incident corrective package #138 authorized. Premerge Gate #860 was green, but does not override postmerge failure.
- Main HQ retains exclusive integration, runbook/protocol authority, code ownership exceptions and merge decisions.
- Source of truth: Issue #135 (Astra review), #136 (C0 + v2 addendum), #138 (postmerge corrective dispatch).

### reliability-lab / DEV LAB 2

- **Active dispatch:** Issue #138, isolated proposed branch fix/acq2c0-postmerge-windows-receipt-race-v1, initial ownership only jarvis-core/test/scheduled-acquisition-windows-lifecycle.test.js.
- Task: classify whether enabled scheduled synthetic wake rotated bounded receipts during malformed-v2 refusal tests; establish deterministic quiescence and exact fail-closed error evidence before accepting corrections.
- One-file initial scope only. Manager/worker/CI changes require a fresh Main-HQ addendum. No arbitrary skip, timeout inflation, accepting any nonzero exit, deleting foreign fixture artifacts or live provider access.
- Also related open Issue #132 CI-R1 on earlier Windows start/readiness and retirement-residue flakiness; do not concurrently modify the same lifecycle test file across two branches.
- Must return exact base/HEAD, changed files, test evidence, GitHub CI and explicit residual risk. No independent merge.

### research / security-review / Codex Astra

- ACQ-2C whole-system review completed: Issue #135 comment #6215934798.
- Its C1–C7/W1/R1 implementation mapping is a proposal, NOT a code or operator grant.
- Independent architecture/security review owner; no direct changes to tasks/credentials/provider authority. Avoid overlapping Reliability Lab #138 ownership.

### Jarvis Control Room 2 / operator-local runtime

- Historical supervisory/recovery lane only; not a second Main HQ.
- ACQ-1 2026-10-01 proof complete. Do not rerun merely to regenerate evidence.
- The protected Windows task **Jarvis Academic Refresh MCP** must remain untouched.
- Separate synthetic **Jarvis ACQ2B Synthetic Lifecycle** was last reported **Disabled / False** by operator; no newer verified local inspection in this checkpoint. No local task enable/disable/change authorized by current GitHub package.
- Actual ACQ-2B sleep S3, reboot/logon and disabled teardown proofs remain open (#129).
- Local OAuth/account source readiness not re-proven for recurring ACQ-2C; a ChatGPT connected service is not the Jarvis local credential/installation identity.

### feature-lab-1 and legacy draft branches

- No current ACQ-2 ownership. Feature work should wait for bounded dispatch.
- Old review/draft PRs #40/#41/#43/#46/#48 remain separate legacy proposals, not part of the current acquisition queue. Never merge them opportunistically.

## Current integration queue

1. **NOW: #138** forensic investigation and deterministic hosted Windows #1080 correction, Main-HQ diff review, exact-head four-lane CI, code merge and accepted postmerge verification. Only then close C0 #136.
2. **NEXT PROPOSAL: C1 F5/F9** per-unit outcome/clock contracts. First ratify required semantics and exact owned-file scope, then assign implementation. No premature authority to mutate runner/World State ownership.
3. C2 closed request/OAuth transport and Retry-After budgets; C3 offline installation/source/credential identity; C4 one-cycle ACQ-1 production bridge; C5 accurate read-only operator status.
4. W1 whole process-root containment and disabled-first teardown, plus R1 CI-R1, with strict collision control around Windows lifecycle files.
5. C6 new exact production task contract, initially disabled; separate finite operator-controlled live acquisition proof. C7 release/runbook docs only after proof.
6. MORNING-1, model execution, notifications and semantic Gmail/Teams remain separate authorities.

No active provider read or World State mutation follows automatically from this queue.

## ACQ-2 boundaries for all workstreams

- Fixed local reconciliation tick is **not** provider polling authorization. Freshness TTL != admission.
- Explicit time-bound, account/installation/DB/scope/budget-bound operator grant before recurring provider access.
- New single-use invocation capability only after fresh state/plan eligibility, single-flight and journal accounting checks.
- Legacy scheduled-acquisition-journal-v1 remains untrusted, no invisible migration, evidence deletion or budget reset.
- Preserve read-only semantics; Moodle permission failure != absence; Calendar imported data != proven live source; Gmail health-only.
- Keep JARVIS_OPERATION_MODE=halt and JARVIS_ALLOW_NETWORK=false in provider-free tests. Never schedule ACQ-1 proof CLI.
- No provider/external write, model/notification invocation, semantic email, arbitrary command or new OAuth handling by implication.
- GitHub-hosted Task Scheduler proof != operator Windows S3/reboot proof.
- Only Main HQ merges; only a separate operator approval can authorize real local provider access.

## Model / reasoning dispatch

- Routine bounded implementation/tests/docs: a competent coding workstream.
- Cross-cutting architecture and security: independent high-reasoning review (Codex Astra when warranted).
- A model's role never expands source, runtime, task or merge authority.

## Coordination success criterion

Parallelism is useful only with disjoint owned files, bounded handoffs and independently verified CI. Chat contexts may disappear; authoritative status must survive in GitHub.
