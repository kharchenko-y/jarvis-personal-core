# Jarvis — Workstream Coordination

Updated: **2026-10-21**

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

## Current workstream register — 2026-10-21

This section supersedes prior dated workstream queue statements. Exact source-of-truth state is [CURRENT_OPERATION_STATE.md](CURRENT_OPERATION_STATE.md), with historical October 17 context in [MAIN_HQ_ACQ2_CONTINUITY_2026-10-17.md](MAIN_HQ_ACQ2_CONTINUITY_2026-10-17.md). Every developer or reviewer must first independently LIVE-SYNC current main/PRs/CI/issue decisions.

### primary-development / Main HQ

- Last GitHub-confirmed protected main: **55ffcf1840b9b18fcd4d60cd5ed7382790076136**, PR #143 merged.
- C0 **Issues #136/#138/#141 CLOSED** following **postmerge Gate #870 4/4 PASS** (run 39034648605). Previous Gates #861/#868 failed and remain historical reliability evidence, not unresolved C0 merge blockers.
- Open ACQ-2C work is now C1a: Issue #144 implementation delivered in Draft PR #145 HEAD 5350aeb8ef5ecc1d59aab1c5a0831513c4eb9c58. Gate #873 4/4 PASS, but Main HQ 6 explicitly issued **REQUEST CHANGES** on source semantics (PR #145 comment 6319337465): ambiguous provider contact/publication must force uncertainty/recovery; independently null HTTP/OAuth counters must be handled properly. No merge until corrected exact-head review/CI.
- Separate #142 remains open for C1b/C1c design, explicit journal compatibility decision, per-unit producer trust, and independent clock integration. No C1b/C1c code authorized.
- Main HQ retains exclusive authority for exact-file ownership, code review, integration, merge, CI acceptance, protected operational runbooks and future operator grants.

### dev-lab-2 / reliability-lab — DEV LAB 6

- Last assigned code authorization **#144**, branch feature/acq2c1a-pure-outcome-clock-contracts-v1, owned exactly four NEW contract/test files:
  - jarvis-core/src/academic/scheduled-acquisition-unit-outcome-contract.js
  - jarvis-core/test/scheduled-acquisition-unit-outcome-contract.test.js
  - jarvis-core/src/academic/scheduled-acquisition-clock-contract.js
  - jarvis-core/test/scheduled-acquisition-clock-contract.test.js
- Existing Draft PR #145 still the only C1a implementation package; corrections to P1/P2 are explicitly authorized **within the same four files** by PR #145 review and Issue #144 comment. Preserve branch, request fresh exact-head CI. Do not start a substitute PR or touch runtime/journal/World State/Windows/OAuth code.
- No implementation work outside this bounded scope, no independent merge or changes to protected local Scheduled Tasks.
- Other reliability work Issue #132 remains open; it does not grant permission to edit Windows lifecycle concurrently while working on C1a.

### research/security review — Codex Astra and independent reviewers

- ACQ-2C whole-program architectural/security review: Issue #135 comment #6215934798.
- C1a correctness has a current independent Main HQ 6 review in PR #145 comment #6319337465. Remediation must not be treated as accepted merely because CI green on previous HEAD.
- Future C1b/C1c integration is a separate architectural decision: whether to use journal-v3, a versioned attested sidecar or isolated production journal. No silent redefinition of journal-v2; old v1 still fail-closed.
- Security review may read/recommend but does not grant provider reads, credentials, operator local tasks or merge decisions.

### operator-local / Control Room

- Local ACQ-1 provider proof historical complete 2026-10-01; no standing recurring read grant.
- Task **Jarvis Academic Refresh MCP** is a protected production read-only transport and must not be touched by ACQ-2 development.
- Distinct synthetic task **Jarvis ACQ2B Synthetic Lifecycle** was last operator-reported Disabled/False, not recently re-queried. No operator machine changes approved.
- Sleep/S3, reboot/logon, synthetic disabled teardown #129 remain open. GitHub-hosted Test Scheduler green is not operator hardware proof.
- Local OAuth, credential/source binding and current provider readiness for autonomous recurring use remain unproven; ChatGPT connectors are separate identities.

### docs/continuity

- Main HQ docs-only PR #140 is OPEN/DRAFT and owns canonical operational docs. Reconcile old Oct17 checkpoint as historical with current October21 status. No CI bypass or opportunistic merging.
- Old draft PR #48 overlaps CURRENT_HANDOFF.md; not authorized as a parallel merge. Preserve older content as historical until explicitly reconciled.

## Integration order, not authority

1. **Now:** DEV LAB 6 fixes PR #145 outcome P1/P2, new HEAD + full gate, Main HQ independent review/merge/postmerge.
2. Complete independent design for **C1b/C1c** (trusted producer, per-unit durable records, actual completion UTC/monotonic waits, journal-v3/sidecar migration safety). Explicit exact ownership and approval required before edits.
3. C2 bounded closed provider transport, per-request OAuth/HTTP accounting, retry-after, pause/revoke; C3 installation/account/OAuth identity readiness; C4 closed ACQ-1 production one-cycle bridge; C5 meaningful source provenance/status.
4. W1/R1 containment and CI reliability, remaining real-machine ACQ-2B #129 proofs; C6 fixed disabled-first production Windows task with independent finite operator live authorization; C7 release evidence/runbook.
5. User product goal: local autonomous Moodle, Calendar, Gmail health/query refresh with honest status. ChatGPT scheduled brief, notifications, semantic Gmail and model execution are not substitutes or implicitly authorized.

## Shared invariants

- Provider-free tests use JARVIS_OPERATION_MODE=halt and JARVIS_ALLOW_NETWORK=false.
- Scheduler wake/TTL expiry do not authorize HTTP/OAuth. Real local provider read needs separate time-limited, revocable, account/installation/DB-bound operator approval.
- A parsed string "verified_published", "zero_attested" or "clock consistent" is NOT a locally trusted proof. Unknown contact/publication requires recovery rather than ordinary stopped/safe completion.
- C0 journal-v2 is strict, legacy v1 remains untrusted/fail-closed; no silent migration, counter reset, evidence deletion or collateral fixture cleanup.
- No provider/external writes, model invocation, semantic email, notifications or arbitrary shell access.
- Parallel workstreams must not modify overlapping files without Main HQ review; checks and PR comments are not permission to merge.
