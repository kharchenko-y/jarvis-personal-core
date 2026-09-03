# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-04
phase: Phase 2 state foundation
status: course_updates_fix_pending_verification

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
  - Gradebook live read returned provider nopermissions although gradereport_user_get_grade_items was advertised; runtime learning now blocks repeat grade execution locally before MoodleClient creation.
  - Course projection preserves tri-state provider completion flags without guessing missing values.
  - Live activity_completion_states is runtime_verified with 32 tracked activities: 32 incomplete, 0 complete/pass/fail/unknown; 21 manual and 11 automatic.
  - Completion is informational in Academic Brief and does not inflate action-required work; live Brief remains 35 action required.
  - Windows announcement checkpoint passed 138 tests: VU Moodle Connector 48/48 and Jarvis Core 90/90.
  - recent_announcements is runtime_verified and currently verified empty; repeated live refresh also remained empty.
  - Academic Brief now exposes announcements as a separate informational signal without creating tasks.
  - First rolling course-update implementation passed 147 tests before live integration: Connector 48/48 and Core 99/99.
  - First live recent_course_updates probe failed with connector_failure; the scope remained uninitialized and no events/checkpoints/current entities were created for it.
  - That failed probe was fail-closed: existing seven scopes stayed healthy and the database remained integrity ok with runs 14, events 152, checkpoints 7, currentEntities 110, projectionScopes 7, staleProjectionScopes 0 and activeLocks 0.
  - Core returned to halt and Git working tree was clean after the failed course-update probe.
  - Moodle 5.2 source confirms core_course_get_updates_since can return missingcallback warnings for visible modules whose plugins do not implement check_updates_since; this is an explicit coverage gap rather than necessarily a failed API call.

in_progress:
  item: Reconcile Moodle course-update warning semantics with Jarvis rolling World State and re-probe once.
  last_verified_result: Seven healthy local scopes remain intact; recent_course_updates is uninitialized after one fail-closed live probe.
  unverified_code_since_last_checkpoint:
    - Treat Moodle missingcallback warnings as explicit academic_course_update_gap provider facts instead of failing the whole refresh.
    - Keep every other unexpected warning fail-closed with error_code course_update_provider_warning.
    - Give malformed course-update payloads invalid_provider_shape and invalid future checkpoints invalid_course_update_checkpoint instead of generic connector_failure.
    - Expose coverageGaps and coursesWithCoverageGaps separately from actual recent update counts in current:moodle:course-updates.
    - Preserve rolling 7-day update retention, per-course checkpoints, bounded concurrency 2, stable item-id normalization and overlap deduplication.

pending:
  - Windows-verify the missingcallback coverage-gap fix; expected suite is 149 tests if no further code is added before checkpoint.
  - Re-run one controlled recent_course_updates read. If diagnosis is correct the scope should verify and report actual updates plus explicit coverage gaps.
  - If the re-probe still fails, use the new safe error_code to fix the exact provider-shape issue rather than guessing.
  - Only after a real verified update sample exists, decide which update names are useful enough for Academic Brief and which are technical noise.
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
  - Do not hide missingcallback coverage gaps or claim full update observability where Moodle itself reports unsupported modules.
  - Do not attempt core_calendar_get_calendar_upcoming unless a future capability snapshot advertises it.
```
