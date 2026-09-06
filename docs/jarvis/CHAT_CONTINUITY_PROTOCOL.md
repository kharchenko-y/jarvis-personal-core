# Jarvis — Chat Continuity Protocol

Updated: **2026-09-06**

## Purpose

Jarvis development moves between chats, models and parallel R&D workstreams. Chat memory is therefore never authoritative project state.

The repository is the continuity boundary.

## Source-of-truth order

When any primary or auxiliary workstream starts or recovers, reconstruct state in this order:

1. current GitHub `main` HEAD;
2. `docs/jarvis/CURRENT_OPERATION_STATE.md` for exact current status, authority and next sequence;
3. `docs/jarvis/WORKSTREAM_COORDINATION.md` for ownership, collision rules and integration queue;
4. `docs/jarvis/CONTINUITY_STATE.md` for deeper accumulated state;
5. `docs/jarvis/PHASE_3_STATUS.md`;
6. active branch/PR and its CI;
7. gate/protocol docs for the active integration;
8. immutable proof documents for cited live evidence;
9. prior-chat handoff text only as supplementary historical context.

`CURRENT_OPERATION_STATE.md` has precedence for current status/next-step statements. Immutable proof docs retain precedence for the exact evidence they record.

If chat memory conflicts with GitHub, GitHub wins unless the operator explicitly reports a newer local uncommitted action.

## Stable workstream identity

Chat names and numbers are disposable. Stable identities are:

- `primary-development` / Main HQ;
- `research` / `security-review` / `docs-watchtower`;
- `feature-lab-1`;
- `dev-lab-2` / `reliability-lab`;
- future named workstreams explicitly registered in `WORKSTREAM_COORDINATION.md`.

A replacement chat inherits the workstream identity, not authority from the old chat session.

## Startup live-sync rule

Before every substantial new task, the workstream must check:

1. exact current `main` SHA;
2. current operation state;
3. active branches and open PRs;
4. current CI;
5. surfaces owned by other workstreams;
6. whether the task touches shared/foundational contracts;
7. smallest safe next action and whether fresh provider/operator authority is required.

If foundational overlap is found, stop implementation and report `PARALLEL WORK COLLISION` according to `WORKSTREAM_COORDINATION.md`.

## Required material handoff

Before a workstream intentionally migrates or returns substantial work to Main HQ, record:

- stable `ORIGIN_WORKSTREAM`;
- exact base `main` SHA;
- branch and exact HEAD;
- changed files/scope;
- architectural contract;
- tests and verify result;
- hosted CI state when applicable;
- security/privacy boundary;
- World State/replay impact;
- provider/live-read impact;
- known limitations and integration risks;
- dependencies and recommended merge order;
- exact next possible step.

Use the standardized Integration Handoff format in `WORKSTREAM_COORDINATION.md`.

Handoff provenance is descriptive. It never grants merge, provider, production, OAuth, external-write or absence authority.

## Primary vs auxiliary workstreams

`primary-development` owns architecture, final integration/merge order, canonical operational docs and `main` acceptance decisions.

Auxiliary workstreams may perform bounded R&D, review or isolated implementation on separate branches. They must not independently broaden provider authority, mutate production World State, or merge substantial runtime work into `main`.

Main HQ should integrate from the package PR/handoff and must not need to read entire auxiliary chat histories.

## Live-operation continuity

A live provider read is recorded only after an actual provider-backed proof. Code presence, test fixtures and hosted CI are not live-read evidence.

After a live operation, continuity must record the restored safe execution boundary. Default expected parent state remains:

- operation mode `halt`;
- network disabled.

Provider-specific absence authority remains false unless separately and explicitly proven.

A staged World State proof is evidence only. Development permission, staged-ingestion permission, production-promotion permission, provider-read permission and external-write permission are distinct authorities.

## External setup reuse

Do not recreate external projects, OAuth clients, app registrations, connectors, forwarding rules or similar infrastructure merely because a chat lacks memory.

First check current continuity/runbook docs and privacy-safe local filename evidence. Reuse compatible existing infrastructure; obtain a separate credential/grant when the authority boundary requires it.

Never copy secret values into continuity docs, handoffs, commits or auxiliary packages.

## Fast-moving operational updates

Update `CURRENT_OPERATION_STATE.md` when any of these materially changes:

- verified `main` baseline;
- live provider proof;
- production World State state;
- security/authority boundary;
- exact next development sequence;
- active workstream ownership when it affects collision risk.

Update `WORKSTREAM_COORDINATION.md` when stable ownership, active package state or integration queue changes materially.

Do not leave the newest operational truth only in chat.

## Recovery when a chat disappears without handoff

Reconstruct from GitHub rather than guessing:

1. `main` and recent merged PRs;
2. active branch commits;
3. PR descriptions/review threads;
4. CI runs/artifacts;
5. current operation + coordination docs;
6. immutable proofs;
7. open security/coordination issues.

Never infer missing authority from the disappearance of a chat.

## Continuity invariants

- `UNKNOWN != EMPTY`
- `STALE != FRESH`
- `PARTIAL != COMPLETE`
- permission failure != verified empty
- failed refresh != nothing changed
- bounded zero != global absence
- audit/discovery != execution authority
- code integration != live provider proof
- review/provenance != provider/task/write authority

The project is recoverable only when important state is repository-resident and every workstream can be replaced without inventing facts or authority.
