# Jarvis — Phase 3 Status

Status: **first read-only shadow runner proof verified**  
Started: **2026-09-04**

## Goal

Build the academic vertical slice in **shadow mode**: Jarvis should produce a useful, source-linked academic brief alongside the established workflow without replacing it, without external writes and without fabricating certainty where source coverage is missing.

## Verified Phase 3 baseline

The 2026-09-04 morning Windows checkpoints now verify:

- 48/48 VU Moodle connector tests;
- 208/208 Core tests;
- 256/256 total tests;
- schema v3 replay matched before and after a real multi-source shadow refresh;
- dry-run shadow planner;
- race-guarded shadow evidence snapshot;
- deterministic Morning Shadow text;
- dependency-aware read-only shadow runner;
- one explicit live Moodle shadow execution with six verified source refreshes, two fresh-source skips, one bounded replan and zero failed/blocked sources;
- evaluator hard-pass with zero warnings/failures;
- `externalWriteAuthorized=false` throughout;
- final freshness returned to fresh for all eight established sources;
- Core returned to halt/network=false in the parent PowerShell session;
- final database integrity remained ok with zero stale scopes and zero locks.

The first live shadow run id was `7a12319b-8471-4ee5-b64f-b7ea11a5ace6`. It moved the replayable World State from 227 to 231 current entities and changed the replay digest from `43fa99...` to `4d959c...` because new provider facts were actually observed. `actionRequired` remained 35.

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
- local-first assignment refresh using verified `active_courses` rather than rereading the Moodle course list;
- assignment capability gate and submission-status capability gate;
- dependency-aware shadow refresh orchestrator with bounded revisions and dependency-order validation;
- Moodle source executor reusing existing audited `ingest-moodle-*` CLIs and real Core run IDs;
- explicit live-run gate requiring `read_only`, network=true and `--apply-read-only`;
- Google Calendar registry, occurrence and schedule/conflict contracts on fixtures, including Europe/Vilnius DST semantics;
- academic email commitment normalizer on fixtures with source evidence validation and no body retention.

No live Google Calendar or Gmail read has been performed.

### New code awaiting the next Windows proof

- verified source outcomes now carry exact ingestion counters (`inserted`, `duplicates`, `changed`, `restored`, `removed`);
- deterministic shadow change summary derives mutually-exclusive `new`, `changed`, `restored`, `removed` counts without double-counting inserted observations;
- completed shadow runs persist an atomic privacy-minimal local audit artifact under the DB-adjacent `shadow-runs/` directory;
- offline source-run inspector can reconstruct exact change summaries from existing `automation_run.stats_json`, including the first live shadow run whose console transcript predated local audit persistence.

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

## First runner proof result

The first live runner proof satisfied all intended gates:

- full test suite passed first;
- only existing VU Moodle read-only access was used;
- exactly six plan-approved Moodle sources refreshed;
- capabilities and courses were skipped because still fresh;
- assignments refreshed first and triggered exactly one replan;
- submissions, quizzes, activity completion, announcements and course updates then refreshed;
- no Google Calendar/Gmail reads occurred;
- no external writes occurred or were authorized;
- every executed source returned a real Core run id;
- final evaluator hard-pass was true;
- delivery policy returned an advisory `candidate` only;
- replay matched the new World State exactly;
- parent PowerShell returned to halt/network=false;
- final DB: schema v3, 21 runs, 275 events, 231 current entities, 14 scope commits, zero stale scopes, zero locks.

## Phase 3 work still required

### Shadow orchestration

- Windows-verify source counter propagation, change summary and local audit persistence;
- recover the exact change composition of the first live shadow run from its six Core run IDs;
- observe at least one later evening shadow run after TTL expiry;
- keep local shadow-run history append-only and separate from mutable World State.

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
