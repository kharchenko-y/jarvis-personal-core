# Jarvis — Phase 3 Status

Status: **Moodle shadow execution verified; Google Calendar read-only integration in progress**  
Started: **2026-09-04**

## Goal

Build the academic vertical slice in **shadow mode**: Jarvis should produce a useful, source-linked academic brief alongside the established workflow without replacing it, without external writes and without fabricating certainty where source coverage is missing.

## Verified Phase 3 baseline

The 2026-09-04 Windows checkpoints now verify:

- 48/48 VU Moodle connector tests;
- 221/221 Core tests;
- 269/269 total tests at the latest verified checkpoint;
- schema v3 replay matched before and after a real multi-source Moodle shadow refresh;
- dry-run shadow planner;
- race-guarded shadow evidence snapshot;
- deterministic Morning Shadow text;
- dependency-aware read-only Moodle shadow runner;
- one explicit live Moodle shadow execution with six verified source refreshes, two fresh-source skips, one bounded replan and zero failed/blocked sources;
- evaluator hard-pass with zero warnings/failures;
- `externalWriteAuthorized=false` throughout;
- final freshness returned to fresh for all eight established Moodle sources;
- Core returned to halt/network=false in the parent PowerShell session;
- final database integrity remained ok with zero stale scopes and zero locks;
- offline source-run inspection reconstructed the exact first-run change composition without mutating World State.

The first live Moodle shadow run id was `7a12319b-8471-4ee5-b64f-b7ea11a5ace6`. It moved the replayable World State from 227 to 231 current entities and changed the replay digest from `43fa99...` to `4d959c...` because provider facts actually changed. `actionRequired` remained 35.

The later offline inspection proved exactly six material observations: two changed assignment entities and four newly observed course-update entities. Submission state (35), completion state (32), quizzes and announcements were duplicate-only/verified-empty as applicable. This exactly explained the +6 observation events and +4 current entities.

## Current implementation

### Verified on Windows

- shared effective Moodle capability view;
- `academic-v1` per-source freshness;
- pure Moodle shadow refresh planner with source order, dependency metadata and replan boundaries;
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
- exact ingestion counter propagation and deterministic shadow change summary;
- atomic privacy-minimal local shadow audit artifact support;
- offline source-run inspector;
- Google Calendar occurrence/schedule contracts on fixtures, including Europe/Vilnius DST semantics;
- academic email commitment normalizer on fixtures with source evidence validation and no body retention.

No Jarvis-local Google Calendar OAuth/bootstrap or World State ingestion has been performed yet. No live Gmail read has been performed.

### Google Calendar provider-reality checks

Separate bounded read-only checks were performed through the already connected assistant Calendar integration solely to validate provider shape before wiring Jarvis-local OAuth. No Calendar write occurred.

They established that the account exposes a primary calendar, a holiday calendar, an imported VU timetable calendar and an existing Moodle-deadline calendar. The VU timetable contains ordinary timed lecture occurrences with rooms. The Moodle-deadline calendar is heterogeneous: it includes both point-in-time deadlines and other timed Moodle calendar signals. One real assignment deadline arrived with `start == end`, proving that zero-duration timed occurrences are valid provider facts and must not be rejected or treated as busy intervals.

These checks are not Jarvis World State ingestion and are not treated as a verified local Calendar projection.

### New Calendar code awaiting Windows proof

- privacy-preserving local Calendar connection alias (`default` unless explicitly configured), rather than storing an account email as source identity;
- `calendar_registry` and `calendar_occurrences` authoritative World State scopes;
- `calendar-v1` query-time freshness: registry 24h, occurrences 1h, independent from Moodle workload freshness;
- local Calendar read model preserving `uninitialized != verified empty`, stale/expired last-known schedule and explicit limitations;
- GET-only Google Calendar transport with bearer token only in the Authorization header, bounded pagination/response size and transient-only retries;
- no create/update/delete/respond Calendar methods in the Jarvis transport;
- refresh-token provider with in-memory token caching and single-flight concurrent refresh;
- loopback Desktop OAuth bootstrap using state + PKCE and exact `calendar.readonly` scope only;
- OAuth scope widening is rejected even if `calendar.readonly` is also returned;
- bootstrap credentials default to ignored `data/credentials/google-calendar.env`; access tokens are not persisted;
- registry ingestion and local-first occurrence ingestion using only verified local `calendar_registry`;
- stable single-event identity across rescheduling;
- recurring occurrence identity anchored to `originalStartTime`;
- deleted/cancelled provider tombstones may be represented without ordinary start/end while remaining nonblocking;
- zero-duration timed events remain visible point-in-time facts but never create busy time or overlap conflicts;
- `calendar-role-v1`: primary/timetable-like calendars may block schedule time, deadline/holiday calendars are reference-only, unknown secondary calendars default to reference-only with an explicit limitation;
- provider facts remain unchanged by Calendar roles; planning semantics are query-time derived;
- Calendar shadow planner, race-guarded snapshot, source executor and explicit `--apply-read-only` runner with `calendarRegistry -> replan -> calendarOccurrences` dependency order;
- Calendar fixture ingestion proves registry/occurrences use normal Core transactions, duplicate-only commits remain replayable, and a single event can move then cancel while remaining one stable entity.

## Moodle shadow source order

1. source capabilities;
2. courses;
3. assignments;
4. submission states;
5. quizzes;
6. activity completion;
7. announcements;
8. course updates.

A successful refresh of capabilities, courses or assignments is a replan boundary. Already processed sources are never repeated in the same shadow run. A failed/blocked prerequisite prevents only dependent sources; unrelated sources may continue.

## Explicit blocked Moodle coverage

### Moodle upcoming calendar

Status: `unavailable` to the current token.

Consequence: calendar-only Moodle events are not represented as verified absence. The separate Google Calendar integration is intended to provide schedule/reference coverage without pretending this Moodle capability exists.

### Moodle gradebook

Status: advertised by provider, but effective `runtime_denied` after a real `nopermissions` response.

Consequence: no automatic retries until capability evidence changes.

## First Moodle runner proof result

The first live runner proof satisfied all intended gates:

- full test suite passed first;
- only existing VU Moodle read-only access was used;
- exactly six plan-approved Moodle sources refreshed;
- capabilities and courses were skipped because still fresh;
- assignments refreshed first and triggered exactly one replan;
- submissions, quizzes, activity completion, announcements and course updates then refreshed;
- no Jarvis-local Google Calendar/Gmail reads occurred in that runner;
- no external writes occurred or were authorized;
- every executed source returned a real Core run id;
- final evaluator hard-pass was true;
- delivery policy returned an advisory `candidate` only;
- replay matched the new World State exactly;
- parent PowerShell returned to halt/network=false;
- final DB: schema v3, 21 runs, 275 events, 231 current entities, 14 scope commits, zero stale scopes, zero locks.

## Phase 3 work still required

### Shadow orchestration

- observe at least one later evening Moodle shadow run after TTL expiry using the now-verified change/audit package;
- keep local shadow-run history append-only and separate from mutable World State;
- Windows-verify the new Calendar package before any Jarvis-local OAuth/bootstrap.

### Cross-source academic integration

- perform a separate explicit Google Calendar read-only OAuth/bootstrap gate;
- run first local `calendar_registry` then `calendar_occurrences` ingestion and prove replay/freshness/role semantics on real data;
- only after that, integrate verified Calendar schedule into Morning Shadow;
- connect Gmail read-only after a separate integration gate;
- reconcile Moodle, mail and calendar facts without silent source override;
- keep calendar busy time separate from academic action-required work;
- do not treat the existing Moodle-deadline calendar as a new authoritative source of assignments or as blanket busy time.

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
