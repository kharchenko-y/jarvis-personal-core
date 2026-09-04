# Jarvis — Phase 3 Status

Status: **Moodle shadow execution verified; maximum-context expansion started**  
Started: **2026-09-04**

## Goal

Build the academic vertical slice in **shadow mode** and expand it into a maximum-context World Model: Jarvis should produce a useful, source-linked academic brief alongside the established workflow without replacing it, without external writes and without fabricating certainty where source coverage is missing.

The integration strategy is now source-wide rather than feature-narrow: inventory as much useful read-only surface area as each service permits, ingest privacy-minimal provider facts, preserve freshness/provenance/coverage, and derive cross-source relationships/conflicts separately.

## Verified Phase 3 baseline

The latest Windows checkpoint at commit `e701f7f7af9607fe5b0ffc1a3e6bd06acd9e1765` verifies:

- 48/48 VU Moodle connector tests;
- 306/306 Core tests;
- **354/354 total tests**;
- schema v3 replay matched before and after every offline view;
- replay digest remained `4d959cf8f6550630a3f15d0e595597953643ef8e73cfc34ee24d49e3c926fd61`;
- database counters remained unchanged by the complete offline checkpoint: 21 runs, 275 events, 8 checkpoints, 231 current entities, 8 projection scopes, 14 scope commits, zero stale scopes and zero locks;
- Core finished in `halt` with network disabled and Git clean;
- cross-source Morning Shadow v3 runs offline and keeps Moodle, Calendar and manual-source semantics independent;
- Calendar correctly remains `not_connected` rather than fabricated empty;
- manual commitments correctly remain `uninitialized` rather than verified empty;
- offline Calendar plan reports two uninitialized read-only sources, requires `calendarRegistry -> replan -> calendarOccurrences`, uses no network and authorizes no external writes;
- Google Calendar transport/OAuth/runtime/ingestion/planner contracts are fixture-verified;
- manual commitment source and email-notice contracts are fixture-verified;
- dynamic source text is sanitized at the text-rendering boundary.

The first live Moodle shadow run id was `7a12319b-8471-4ee5-b64f-b7ea11a5ace6`. It moved replayable World State from 227 to 231 current entities and changed replay digest from `43fa99...` to `4d959c...` because provider facts actually changed. Later offline inspection proved exactly six material observations: two changed assignment entities and four newly observed course-update entities.

## Verified implementation

### Moodle / Core

- shared effective Moodle capability view;
- `academic-v1` per-source freshness;
- dependency-aware Moodle shadow refresh planner and orchestrator;
- race-guarded snapshot/replay gates;
- deterministic Morning Shadow;
- local-first assignments and submissions;
- exact source-run stats and change summaries;
- append-only shadow audit support and offline source-run inspector;
- first explicit live read-only Moodle shadow execution with six verified refreshes, two skips, one replan, no failures/blocks and no external write authorization.

### Google Calendar — offline verified, live local connection not yet established

- privacy-preserving local connection alias;
- `calendar_registry` and `calendar_occurrences` authoritative scopes;
- `calendar-v1` freshness independent from Moodle workload freshness;
- GET-only Calendar transport with bounded pagination/response size and transient-only retry;
- exact `calendar.readonly` OAuth Desktop bootstrap using loopback + state + PKCE;
- refresh token persisted only to ignored credential storage, access token kept in memory;
- single-flight token refresh;
- local-first occurrence ingestion using verified registry;
- stable move/cancel/recurrence identity;
- valid zero-duration point-in-time events that never block time;
- `calendar-role-v1` schedule/reference role separation;
- race-guarded Calendar shadow planner/executor/runner;
- cross-source Morning Shadow v3 schedule/reference rendering.

No Jarvis-local Google Calendar OAuth/bootstrap or World State ingestion has yet been performed.

### Manual commitments

- authoritative local JSON source with explicit `--apply-local` gate;
- missing file is failure/unknown, valid empty file is authoritative empty;
- required/optional/unknown obligation classes;
- timed, point-in-time and date-only commitments with timezone-safe semantics;
- no artificial TTL; structural verified/stale/uninitialized state only;
- replayable complete-scope lifecycle with removals/restores;
- separate Morning Shadow sections without changing Moodle workload count.

The real primary DB manual source is still uninitialized.

### Email contracts

- academic email commitment normalizer with source-grounded evidence and no body retention;
- `email-notice-v1` for administrative deadlines, account-security notices, optional events and informational notices;
- source content is explicitly untrusted and has no instruction authority;
- source URLs must exist in the original message and are sanitized before persistence.

No live Jarvis Gmail ingestion has yet been performed.

## Maximum-context direction

`CONTEXT_FUSION.md` is now the default architecture direction:

- Read broadly.
- Correlate deeply.
- Write narrowly.
- Never hide uncertainty.

Every source should receive a capability inventory rather than one narrow adapter. Provider facts remain independent durable evidence. Cross-source relationships, duplicate links, conflicts and planning meaning live in a separate derived correlation layer.

### Moodle target

Systematically inventory and, where valuable/available, cover:

- profile/account identity;
- courses and course structure/modules;
- assignments, submission state and extensions;
- quizzes;
- activity completion;
- announcements;
- forum discussions/replies;
- course resources/files/downloads;
- grades/feedback only where runtime permission allows;
- changed resources/course updates;
- future read-only capabilities exposed by provider capability discovery.

Advertised capability remains distinct from real runtime permission.

### Teams / Microsoft 365 target

Direct Teams/Outlook API access may be blocked by the VU tenant, so Teams is designed as **multipath maximum-context coverage**:

- Teams Activity/channel UI shadow reader;
- Windows Teams notification bridge;
- Teams missed-activity mail through the existing VU Outlook -> Gmail forwarding chain;
- SharePoint/OneDrive synchronized course files and local file change tracking;
- direct Graph/RSC only where tenant policy permits;
- explicit health/freshness for every bridge.

Target Teams context includes joined course Teams, channels, posts/replies, chats when permitted, mentions/activity, assignments when visible, meeting/schedule changes, file/attachment references and synchronized course materials.

No single fallback channel may be treated as complete coverage. `No change detected` is forbidden when relevant coverage cannot be proven healthy.

## First correlation layer target

The first course-centric graph should support explainable relationships such as:

- Moodle course <-> Teams team/channel;
- Moodle assignment <-> Teams post <-> attached/synced file;
- Moodle course <-> Calendar timetable event;
- manual exam commitment <-> Teams/email schedule-change notice;
- Teams file <-> local synchronized file;
- email schedule/location/cancellation notice <-> existing course/event;
- Moodle course-update signal <-> changed resource/file.

Relationship evidence must state whether the link is exact, deterministic, manually confirmed or heuristic/review-required. Heuristics may never silently rewrite provider facts.

## Critical conflict policy

High-priority conflicts include:

- exam moved earlier;
- deadline changed;
- cancellation;
- location/room changed;
- timetable collision;
- provider disagreement;
- source says complete while another still requires action.

For example, manual `ATDS 11 Sep 12:00` plus Teams `exam moved to 9 Sep` must produce a critical conflict rather than silently choosing a date.

## Explicit blocked coverage

### Moodle upcoming calendar

Status: `unavailable` to current token because `core_calendar_get_calendar_upcoming` is not advertised.

### Moodle gradebook

Status: advertised but effective `runtime_denied` after real `nopermissions` response. Automatic retries remain blocked until capability evidence changes.

### VU Teams/Outlook direct Graph

Tenant/admin policy may block direct OAuth/API access. The architecture must remain useful through independent user-visible read paths and must expose degraded coverage when those paths are incomplete.

## Next development sequence

1. **Moodle Maximum-Capability Audit** — classify existing audited functions, advertised/runtime state and candidate read-only surfaces; prioritize high-value missing context.
2. **Teams maximum-context source contracts** — normalize UI/notification/mail/file facts and source-health without claiming complete coverage.
3. **Course-centric correlation graph v1** — deterministic/explainable links without provider mutation.
4. **Critical change/conflict v1** — earlier exams, deadlines, cancellations and locations.
5. Offline Windows checkpoint for the new code.
6. Separate explicit Google Calendar local OAuth/read-only ingestion gate.
7. Explicit local import of confirmed manual ATDS/ISDB commitments.
8. Later Moodle shadow run after TTL expiry.

## Replacement gate

Phase 3 still does **not** authorize replacement of the established report or automations.

Replacement requires stable shadow runs, no important unexplained academic misses in evaluation, explicit source limitations, controlled duplicate delivery, real morning/evening observation and an explicit user decision.

Until then, rollback remains trivial: stop/ignore the shadow path and leave the established workflow unchanged.
