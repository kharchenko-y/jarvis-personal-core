# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-04
phase: Phase 2 state foundation
status: announcements_verified

confirmed_facts:
  - Repository is MarilynMonroe11/jarvis-personal-core, private, default branch main.
  - Windows production-development checkout is C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint.
  - Verified Windows environment: PowerShell 7.6.5, Node.js v24.18.0, npm via npm.cmd, Git 2.55.0.windows.3.
  - The preserved audited VU Moodle Connector baseline is 0.1.12 and exposes only an audited read-only allowlist.
  - Jarvis Core is local-first, SQLite/WAL-backed, starts in halt and has no external write operation mode.
  - Network reads require read_only plus explicit JARVIS_ALLOW_NETWORK=true.
  - Moodle and other user-account integrations remain read-only unless the user separately approves a write action.
  - Relative JARVIS_DB_PATH values resolve against repository root so direct-node and npm-workspace CLIs address the same database.
  - Provider-advertised capability and runtime-proven capability are distinct facts; provider claims are never overwritten by runtime evidence.

completed:
  - Phase 1 fail-closed boundary, redacted logging, SQLite run journal, checkpoints, ingestion locks and baseline tags were implemented and verified.
  - World State schema v2 provides immutable observation history plus transactional current_entity and projection_scope projections.
  - Complete authoritative reads update current state atomically; failed/incomplete reads preserve last-known state and never invent empty projections.
  - Live active_courses proved 7 courses and idempotency; live active_assignments proved 35 assignments and idempotency.
  - Submission-state integration was corrected to Moodle lastattempt semantics and now reports 35 not_submitted, 0 unknown.
  - Effective assignment deadlines use due, then cutoff; personal extensions are planning overrides only; strong title-vs-structured deadline conflicts are surfaced without changing provider facts.
  - One current high-confidence conflict remains assignment 3056: title says 21 December while structured Moodle due is 21 September 2026.
  - WAL-safe verified backup/restore works offline and preserves the same World State.
  - Capability snapshot recorded 11/12 audited read-only functions advertised; core_calendar_get_calendar_upcoming is not advertised.
  - active_quizzes is a verified empty scope with 0 current quizzes.
  - Academic Brief is verified offline in halt mode; human --text output preserves Unicode and separates dated work from two undated Language Cafe actions.
  - Gradebook live read returned provider nopermissions although gradereport_user_get_grade_items was advertised.
  - Runtime capability learning derives evidence from immutable automation_run history: grades are advertised available but effective runtime_denied.
  - Repeat grade execution was Windows-proven to fail locally with source_capability_runtime_denied while VU_MOODLE_TOKEN was absent, proving no retry reached Moodle.
  - Blocked/halt runs do not mask the latest verified/failed provider outcome used for runtime capability evidence.
  - Course projection preserves tri-state provider completion flags without guessing missing values.
  - Live course refresh recorded completion flags for all 7 active courses; only Creation of Information Systems on the Basis of Team Work has completionEnabled=true.
  - Activity-completion adapter skips courses with completion explicitly disabled, uses bounded concurrency 2 and stores only visible tracked provider completion facts.
  - Live activity_completion_states refresh is runtime_verified with 32 tracked activities: 32 incomplete, 0 complete, 0 pass, 0 fail, 0 unknown; 21 manual and 11 automatic.
  - Completion is integrated into Academic Brief as an informational provider signal and does not create action-required tasks; live Brief remained at 35 action required while reporting 32 tracked incomplete completion markers separately.
  - Announcements use rolling recent_announcements scope, bounded forum reads and minimized message storage rather than full HTML bodies.
  - Windows announcement checkpoint passed 138 tests: VU Moodle Connector 48/48 and Jarvis Core 90/90.
  - recent_announcements is runtime_verified and currently a verified empty scope with 0 recent announcement/news discussions.
  - A second live announcement refresh also verified empty with inserted 0, duplicates 0, changed 0, restored 0 and removed 0.
  - Current live World State after announcement checkpoint: schemaVersion 2, integrity ok, runs 13, events 152, checkpoints 7, currentEntities 110, projectionScopes 7, staleProjectionScopes 0 and activeLocks 0.
  - Core returned to halt after every controlled live read and Git working tree was clean.

in_progress:
  item: Integrate verified announcements into Academic Brief and build safe incremental course-update World State.
  last_verified_result: Seven healthy local scopes exist; activity_completion and announcements are runtime_verified, grades are runtime_denied, calendar upcoming is advertised unavailable.
  design_constraints:
    - Do not convert incomplete completion markers into independent action-required work.
    - Empty verified announcements means checked-and-empty, not unknown.
    - core_course_get_updates_since is incremental and must not be fed directly into complete-scope deletion semantics.
    - recent_course_updates must merge provider deltas with retained local observations inside a bounded rolling window before committing a complete derived scope.

pending:
  - Add announcement coverage/counts to Academic Brief; because the current verified scope is empty this should add coverage without inventing attention items.
  - Build recent_course_updates as a rolling 7-day derived scope using per-course checkpoints, verified active_courses and bounded core_course_get_updates_since reads.
  - First course-update refresh should backfill the rolling window; later refreshes should request only deltas since each course's last successful checkpoint.
  - Provider update absence in an incremental response must never be interpreted as provider deletion; local retention/window expiry determines rolling-scope removal.
  - Learn course_updates runtime capability from controlled provider outcomes exactly as grades/activity_completion/announcements do.
  - Do not add Moodle calendar ingestion while core_calendar_get_calendar_upcoming remains unavailable to this token.
  - Run the academic Core in shadow mode before replacing any established report or automation.

blocked:
  - source: vu_moodle/upcoming
    reason: core_calendar_get_calendar_upcoming is not advertised to the current token.
  - source: vu_moodle/active_grade_items
    reason: gradereport_user_get_grade_items is advertised but the real provider call returned nopermissions; runtime gate blocks retries locally.

do_not_repeat:
  - Do not modify or move the preserved annotated Phase 1 tags.
  - Do not enable external write actions without separate user approval.
  - Do not force-push or rewrite repository history during ordinary development.
  - Do not retry runtime-denied grades unless provider or policy evidence changes.
  - Do not treat incomplete Moodle completion markers as independent deadlines/tasks.
  - Do not treat incremental course-update omissions as deletions.
  - Do not attempt core_calendar_get_calendar_upcoming unless a future capability snapshot advertises it.
```
