# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-04
phase: Phase 2 state foundation
status: course_updates_verified_semantic_timing_pending_offline_verification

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
  - Gradebook live read returned provider nopermissions although gradereport_user_get_grade_items was advertised; runtime learning blocks repeat grade execution locally before MoodleClient creation.
  - Live activity_completion_states is runtime_verified with 32 tracked activities: 32 incomplete, 0 complete/pass/fail/unknown; 21 manual and 11 automatic.
  - Completion is informational in Academic Brief and does not inflate action-required work; live Brief remains 35 action required.
  - recent_announcements is runtime_verified and currently verified empty; repeated live refresh also remained empty.
  - Academic Brief exposes announcements as a separate informational signal without creating tasks.
  - First recent_course_updates live probe failed fail-closed because missingcallback warnings were initially treated as fatal; existing World State remained untouched.
  - Moodle source confirmed missingcallback is a normal explicit coverage gap when a visible module plugin lacks check_updates_since support.
  - Missingcallback handling was corrected to academic_course_update_gap provider facts while other warning codes remain fail-closed with safe diagnostic codes.
  - Windows re-probe passed 149 tests: VU Moodle Connector 48/48 and Jarvis Core 101/101.
  - recent_course_updates is now runtime_verified and contains 111 rolling academic_course_update facts across 3 courses plus 6 academic_course_update_gap facts across 2 courses.
  - The successful course-update run inserted 117 current facts and left Core in halt with Git clean.
  - Current live World State after course updates: schemaVersion 2, integrity ok, runs 15, events 269, checkpoints 8, currentEntities 227, projectionScopes 8, staleProjectionScopes 0, activeLocks 0.
  - Live course-update sample exposed a second semantic issue: many valid Moodle updates such as contentfiles and submissions omit timeupdated, so firstSeen must not be presented as provider change time.
  - Moodle source confirms several update callbacks return updated=true plus itemids without an exact timeupdated; these facts are interval-bounded by querySinceUnix..checkedAtUnix rather than exactly timed.

in_progress:
  item: Make course-update timing semantics honest and expose the verified source conservatively in Academic Brief.
  last_verified_result: Eight healthy local scopes exist; course_updates is runtime_verified with 111 update facts and 6 explicit coverage gaps.
  unverified_code_since_last_checkpoint:
    - Add academic/course-updates derived semantics that distinguish provider_timestamp from query_interval timing precision.
    - Derive observation windows for already-stored untimed updates from immutable evidence querySinceUnix and checkedAtUnix without another Moodle read.
    - Make current:moodle:course-updates count within24Hours/within7Days only from exact provider timestamps and report untimedSignals separately.
    - Aggregate updateKinds without treating technical update facts as tasks or attention items.
    - Add courseUpdates coverage and an informational course-update signal to Academic Brief without changing actionRequired or nextItems.

pending:
  - Windows-verify the semantic timing layer entirely offline; expected suite is 153 tests if no further code is added before checkpoint.
  - Inspect the corrected split of providerTimed versus untimedSignals and the top updateKinds from the existing 111 stored facts.
  - Confirm Academic Brief keeps actionRequired at 35 while showing courseUpdates=verified as an informational signal only.
  - After this source semantics checkpoint, stop adding source breadth temporarily and implement deterministic replay/rebuild plus explicit freshness policy for Phase 2 state correctness.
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
  - Do not treat firstSeen as changedAt for Moodle updates that omit provider timestamps.
  - Do not attempt core_calendar_get_calendar_upcoming unless a future capability snapshot advertises it.
```
