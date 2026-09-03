# Jarvis — Phase 3 Status

Status: **shadow preparation in progress**  
Started: **2026-09-04**

## Goal

Build the academic vertical slice in **shadow mode**: Jarvis should produce a useful, source-linked academic brief alongside the established workflow without replacing it, without external writes and without fabricating certainty where source coverage is missing.

## Entry state

Phase 3 starts from a verified Phase 2 state foundation:

- schema v3 replay/rebuild proven;
- 168/168 Windows tests at the phase-entry checkpoint;
- replay digest stable across freshness-only reads;
- verified local backup/restore;
- query-time `academic-v1` freshness;
- eight established Moodle World State scopes;
- deterministic Academic Brief;
- runtime capability learning and explicit source limitations.

See `PHASE_2_STATUS.md` for the acceptance matrix and carried debt.

## Current implementation

### Proven before Phase 3

The existing Academic Brief already combines:

- active courses;
- assignments and effective deadlines;
- submission states;
- quizzes;
- activity-completion signal;
- announcements signal;
- rolling course-update signal;
- source conflicts;
- provider/runtime capability limitations;
- per-source query-time freshness.

### New Phase 3 shadow-preparation code

Unverified on Windows after the phase boundary:

- shared effective capability view for all local consumers;
- pure academic shadow refresh planner;
- deterministic source order and dependency metadata;
- explicit dry-run policy (`executionAuthorized=false`);
- per-source `skip`, `refresh`, `blocked` decisions;
- replan boundaries after capabilities, courses and assignments refresh;
- offline `current:moodle:shadow-plan` CLI;
- `SHADOW_OPERATION.md` contract.

No automatic network runner has been enabled.

## Shadow source order

Planned order:

1. source capabilities;
2. courses;
3. assignments;
4. submission states;
5. quizzes;
6. activity completion;
7. announcements;
8. course updates.

The planner is advisory only. A future runner must replan after capability/course/assignment changes and stop downstream work when a required prerequisite fails.

## Explicit blocked coverage

### Moodle upcoming calendar

Status: `unavailable` to the current token.

Consequence: calendar-only Moodle events are not represented as verified absence.

### Moodle gradebook

Status: advertised by provider, but effective `runtime_denied` after a real `nopermissions` response.

Consequence: no automatic retries until capability evidence changes.

## Phase 3 work still required

### Shadow orchestration

- Windows-verify the dry-run planner when convenient.
- Implement the read-only runner only after planner verification.
- Record one shadow-run summary containing plan decisions, executed run IDs, source outcomes and before/after freshness.
- Preserve fail-closed prerequisite behavior.

### Cross-source academic integration

- Gmail academic commitment extraction with minimal body retention and message evidence locators.
- Google Calendar read integration.
- recurrence/timezone handling and Europe/Vilnius DST fixtures.
- reconciliation between Moodle, mail and calendar facts without silent source override.

### Evaluation

- compare shadow brief with the established academic report;
- track missed known deadlines/events;
- track false urgency and fabricated absence;
- confirm deterministic fallback remains useful without LLM reasoning;
- observe at least one real morning and evening shadow execution;
- collect explicit user rating/correction before replacement.

## Replacement gate

Phase 3 does **not** authorize replacement of the established report or automations.

Replacement requires all of:

- stable shadow runs;
- no important known academic event missed in the evaluation set;
- explicit source limitations;
- controlled duplicate delivery;
- real morning/evening observation;
- explicit user decision to replace the previous workflow.

Until then, the rollback strategy is trivial: stop/ignore the shadow Core and leave the established workflow unchanged.
