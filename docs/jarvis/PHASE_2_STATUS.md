# Jarvis — Phase 2 Status

Status: **state foundation accepted for Phase 3 shadow entry; roadmap deferrals remain open**  
Evidence date: **2026-09-04**  
Primary verified environment: Windows 10, PowerShell 7.6.5, Node.js 24.18.0.

## 1. Verdict

The Phase 2 **state foundation** is accepted. Jarvis now has a replayable local World State, explicit provider/runtime capability semantics, source completeness rules, query-time freshness, verified backup/restore, fail-closed ingestion and an offline academic brief over the currently supported Moodle sources.

This is **not** a claim that every breadth item originally listed under Phase 2 in `IMPLEMENTATION_ROADMAP.md` is complete. Gmail/Calendar adapter breadth, encrypted backup-at-rest, calendar/DST fixtures and typed connector contracts remain explicit deferrals. Those deferrals do not block entering Phase 3 in **shadow mode**, because the shadow slice can remain additive, local-first and read-only while the missing integrations are introduced later.

## 2. Windows verification baseline

Latest completed checkpoint before Phase 3 shadow-planning work:

- VU Moodle Connector: **48/48** tests passed;
- Jarvis Core: **120/120** tests passed;
- total: **168/168**;
- Git working tree clean after verification;
- Core operation mode: `halt`;
- network disabled for freshness/replay proof.

Primary database after the verified checkpoint:

| Metric | Value |
| --- | ---: |
| Schema | 3 |
| Integrity | `ok` |
| Runs | 15 |
| Observation events | 269 |
| Checkpoints | 8 |
| Current entities | 227 |
| Projection scopes | 8 |
| Scope commits | 8 |
| Stale scopes | 0 |
| Active locks | 0 |

The replay digest remained:

`43fa99a2f24ee0ebfa7b8aabe71e100d070cd4aea497776b642052f89c120855`

before and after freshness-only reads.

## 3. Proven state invariants

### 3.1 Complete-scope semantics

- Complete authoritative reads commit current projection, checkpoint and immutable history atomically.
- Missing entities are removed only after a complete authoritative same-scope read and receive journal tombstones.
- Partial/incomplete reads never imply deletion.
- Failed reads preserve the last-known projection and mark the scope stale when a previous successful projection exists.
- A failed first read does not invent an empty projection or advance a checkpoint.

### 3.2 Idempotency and duplicate safety

- Identical complete reads do not create duplicate current entities.
- Duplicate-only refreshes can refresh verification/evidence without inventing a content-change observation.
- Same-scope concurrent ingestion is blocked by an ingestion lock.

### 3.3 Replay/rebuild

Schema v3 adds append-only `scope_commit` and `scope_commit_member` history. Existing schema-v2 projections were migrated into explicit `migration_baseline` commits rather than fabricated historical provider events.

The Windows replay proof demonstrated:

- 8 replayable scopes;
- 227 replayable current entities;
- 8 migration baselines;
- 227 scope-commit members in the verified post-migration snapshot;
- expected digest equals actual digest before rebuild;
- a destructive projection/checkpoint rebuild on an isolated snapshot reconstructed exactly 8 scopes and 227 entities;
- before, expected and after digests were byte-identical;
- the Academic Brief was byte-identical before and after rebuild;
- the primary working database was never destructively rebuilt during the proof.

### 3.4 Backup and restore

- SQLite snapshots use the native SQLite backup API rather than copying a WAL database file directly.
- Backup is allowed only in `halt` with network disabled.
- Backup refuses an active ingestion lock, same source/target path and silent target overwrite.
- Snapshot verification checks database integrity and World State counters, including schema-v3 replay journal counts.
- A restored snapshot has already produced the same offline World State.

### 3.5 Freshness

`academic-v1` separates structural provider verification from query-time age:

- projection status remains `verified`, `stale` or `uninitialized`;
- query-time source freshness is `fresh`, `expired`, `stale`, `uninitialized` or `unknown`;
- expiration never mutates provider history, projections, events, checkpoints or replay digest;
- age is measured from the last successful checkpoint, not from a later failed refresh timestamp;
- required workload sources determine top-level Academic Brief freshness;
- optional completion/announcement/course-update signals may expire without pretending the core workload facts disappeared.

The first real Windows freshness query evaluated all eight established academic scopes as `fresh` and produced zero database writes.

## 4. Current academic World State

Verified current source scopes:

1. `active_courses` — 7 active courses.
2. `active_assignments` — 35 assignments.
3. `assignment_submission_states` — 35 `not_submitted`, 0 unknown at the last live refresh.
4. `source_capabilities` — 11/12 audited read-only functions advertised.
5. `active_quizzes` — verified empty.
6. `activity_completion_states` — 32 tracked activities, all currently incomplete; 21 manual and 11 automatic.
7. `recent_announcements` — runtime-verified and currently empty.
8. `recent_course_updates` — 111 rolling update facts plus 6 explicit `missingcallback` coverage gaps.

Course-update timing is intentionally conservative:

- 27 facts have exact provider timestamps;
- 84 facts are interval-bounded untimed signals;
- only exact provider timestamps contribute to `within24Hours` / `within7Days` counts.

Known source limitations:

- Moodle calendar upcoming API is not advertised to the current token.
- Moodle advertises the gradebook function, but the real call returned `nopermissions`; the effective grade capability is `runtime_denied` and retries are locally blocked.
- Assignment 3056 has a high-confidence provider contradiction: title says 21 December while structured Moodle due says 21 September 2026. Jarvis preserves the provider fact and surfaces the conflict instead of silently correcting it.

## 5. Acceptance matrix against the Phase 2 roadmap

| Phase 2 criterion | Status | Evidence / note |
| --- | --- | --- |
| SQLite schema/migrations for academic state | **met** | Schema v3, forward migration from v1/v2 tested. |
| Run/event/projection/checkpoint/evidence model | **met** | Live World State plus fixture coverage. |
| Scope-complete commits and idempotency | **met** | Live duplicate proofs and automated tests. |
| Duplicate-trigger locks | **met** | Same-scope concurrency test and lock-aware maintenance. |
| Capability advertised vs effective access | **met** | Grade `nopermissions` became runtime denial without rewriting advertised state. |
| Deterministic freshness/conflict rules | **met** | `academic-v1`, source conflict detector and course-update timing semantics. |
| Backup/integrity/restore drill | **met for local consistency** | Native SQLite verified snapshot and isolated restore/rebuild proof. |
| Event/commit replay creates same projection | **met** | Exact digest + byte-identical Academic Brief proof. |
| Partial source failure preserves state | **met** | Generic and source-specific fail-closed tests; live course-update first probe preserved state. |
| Cursor advances only on complete scope | **met** | Ingestion transaction contract/tests. |
| Gmail read adapter | **deferred** | Phase 3 integration prerequisite; no claim of implementation. |
| Calendar read adapter | **blocked/deferred** | Moodle calendar capability unavailable; external Google Calendar integration belongs to Phase 3. |
| TypeScript connector contracts | **deferred** | Current implementation uses validated JavaScript adapter contracts. |
| Notification records/router | **deferred** | No production delivery replacement yet; appropriate for shadow phase. |
| Encrypted backup at rest | **deferred** | Snapshot consistency is proven; encryption/secret-store topology is not yet implemented. |
| Europe/Vilnius DST fixtures | **deferred** | Must be added with real calendar-occurrence integration rather than synthetic dead code. |

## 6. Phase-boundary decision

Jarvis may proceed into **Phase 3 shadow-operation engineering** under these conditions:

- existing production automations are not replaced or modified;
- new outputs remain read-only and additive;
- network refresh remains explicitly gated by `read_only` + network permission + source capability;
- unavailable/runtime-denied sources remain visible limitations rather than fabricated absence;
- shadow comparisons retain run IDs/evidence and can be disabled without affecting the existing workflow;
- no external write action is introduced.

## 7. Remaining Phase 2 debt carried forward

The following are tracked debt, not forgotten work:

- encrypted local backup-at-rest design and restore-key procedure;
- Gmail source contract and minimal-retention commitment extraction;
- Google Calendar source contract, recurrence/timezone semantics and Europe/Vilnius DST fixtures;
- notification/action-record slice when delivery is introduced;
- typed/static connector contract strategy if/when the repository moves to TypeScript or generated schemas.

These should be implemented as real vertical-slice dependencies rather than added prematurely as unused abstractions.
