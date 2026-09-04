# Jarvis — Phase 3 Status

Status: **first read-only shadow runner proof pending**  
Started: **2026-09-04**

## Goal

Build the academic vertical slice in **shadow mode**: Jarvis should produce a useful, source-linked academic brief alongside the established workflow without replacing it, without external writes and without fabricating certainty where source coverage is missing.

## Verified Phase 3 baseline

The 2026-09-04 morning Windows checkpoint verified:

- 48/48 VU Moodle connector tests;
- 193/193 Core tests;
- 241/241 total tests;
- schema v3 replay digest still matched across all 8 established Moodle scopes / 227 current entities;
- dry-run shadow planner;
- race-guarded shadow evidence snapshot;
- deterministic Morning Shadow text;
- workload freshness correctly expired after the overnight TTL window;
- planner recommended exactly 6 refreshes, while keeping 2 sources fresh;
- no World State write occurred during offline planning/evidence/rendering;
- Core remained in halt/network=false after the checkpoint.

The verified morning plan showed required refreshes for assignments, submissions and quizzes, optional refreshes for completion, announcements and course updates, while capabilities and courses remained fresh. Grades remained runtime-denied and Moodle upcoming calendar remained unavailable.

## Current implementation

### Verified on Windows

- shared effective capability view;
- `academic-v1` per-source freshness;
- pure shadow refresh planner with source order, dependency metadata and replan boundaries;
- offline `current:moodle:shadow-plan`;
- shadow evaluator hard gates;
- semantic vs audit evidence fingerprints;
- delivery candidate/suppression policy with `externalWriteAuthorized=false`;
- evidence-backed shadow run-record model;
- race-guarded shadow evidence snapshot;
- deterministic Morning Shadow brief/text;
- Google Calendar registry, occurrence and schedule/conflict contracts on fixtures, including Europe/Vilnius DST semantics;
- academic email commitment normalizer on fixtures with source evidence validation and no body retention.

No live Google Calendar or Gmail read has been performed.

### New code awaiting the next Windows proof

- assignment refresh is now local-first and no longer rereads Moodle courses;
- assignment refresh capability-gates `assignments` and fails closed on malformed provider shape;
- submission refresh capability-gates `assignment_status`;
- dependency-aware shadow refresh orchestrator with bounded replan revisions;
- dependency order is validated before any provider execution;
- Moodle shadow source executor reuses the existing audited `ingest-moodle-*` CLIs and their real Core run IDs;
- read-only runner requires all three gates: `read_only`, network=true and explicit `--apply-read-only`;
- runner captures before/after evidence, replans at boundaries, evaluates the final Brief, emits a run transcript and never authorizes delivery or any external write.

## Shadow source order

1. source capabilities;
2. courses;
3. assignments;
4. submission states;
5. quizzes;
6. activity completion;
7. announcements;
8. course updates.

A successful refresh of capabilities, courses or assignments is a replan boundary. Already processed sources are never repeated in the same shadow run. A failed/blocked prerequisite prevents only dependent sources; unrelated sources may continue.

## Explicit blocked coverage

### Moodle upcoming calendar

Status: `unavailable` to the current token.

Consequence: calendar-only Moodle events are not represented as verified absence.

### Moodle gradebook

Status: advertised by provider, but effective `runtime_denied` after a real `nopermissions` response.

Consequence: no automatic retries until capability evidence changes.

## First runner proof gate

The first live runner proof must:

- run the full test suite first;
- use only the existing VU Moodle read-only token;
- execute only plan-approved Moodle reads;
- perform no Google Calendar/Gmail reads;
- perform no external writes;
- refresh assignments from the verified local course projection without an extra course-list read;
- replan after the assignment refresh;
- record real source run IDs;
- return to `halt` and network=false in the parent PowerShell session even if a source fails;
- finish with replay matched, zero active locks and a truthful final freshness state.

## Phase 3 work still required

### Shadow orchestration

- complete the first runner proof above;
- record exact source outcomes, plan revisions and before/after semantic evidence;
- observe at least one later morning and evening shadow run;
- add persistent shadow-run history only if the evidence model proves useful; do not create a parallel mutable World State.

### Cross-source academic integration

- connect Google Calendar read-only after a separate integration gate;
- connect Gmail read-only after a separate integration gate;
- reconcile Moodle, mail and calendar facts without silent source override;
- keep calendar busy time separate from academic action-required work.

### Evaluation

- compare shadow brief with the established academic report;
- track missed known deadlines/events;
- track false urgency and fabricated absence;
- confirm deterministic fallback remains useful without LLM reasoning;
- collect explicit user rating/correction before replacement.

## Replacement gate

Phase 3 does **not** authorize replacement of the established report or automations.

Replacement requires stable shadow runs, no important unexplained academic misses in the evaluation set, explicit source limitations, controlled duplicate delivery, real morning/evening observation and an explicit user decision.

Until then, rollback remains trivial: stop/ignore the shadow path and leave the established workflow unchanged.
