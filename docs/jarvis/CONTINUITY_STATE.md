# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-04
phase: Phase 2 state foundation
status: academic_brief_verified

confirmed_facts:
  - Repository is MarilynMonroe11/jarvis-personal-core, private, default branch main.
  - Windows production-development checkout is C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint.
  - Verified Windows environment: PowerShell 7.6.5, Node.js v24.18.0, npm via npm.cmd, Git 2.55.0.windows.3.
  - The preserved audited VU Moodle Connector baseline is version 0.1.12 and exposes only an audited read-only allowlist.
  - Jarvis Core is local-first, uses Node built-in SQLite in WAL mode, starts in halt mode and has no external write operation mode.
  - Network reads require read_only plus explicit JARVIS_ALLOW_NETWORK=true.
  - Moodle, email, calendar and other user-account integrations remain read-only unless the user separately approves a write action.
  - Existing production Moodle configuration and production automations remain unchanged.
  - Relative JARVIS_DB_PATH values resolve against repository root so direct-node and npm-workspace CLIs address the same database.
  - Core defaults Moodle origin to https://emokymai.vu.lt when VU_MOODLE_BASE_URL is absent, matching the audited connector.

completed:
  - Phase 1 fail-closed boundary, redacted logging, SQLite run journal, checkpoints, ingestion locks and annotated baseline tags were implemented and verified.
  - Controlled live course ingestion proved 7 active courses and immediate idempotency: second read inserted 0, duplicates 7.
  - Schema v2 added current_entity and projection_scope while preserving immutable observation history.
  - Complete authoritative reads update current state atomically; failed or incomplete reads preserve last-known entities and mark existing scopes stale.
  - Migrated v1 databases do not invent current state; projections remain uninitialized until a fresh complete read.
  - Offline current:moodle:courses is verified in halt mode with network disabled.
  - A Windows integration bug where relative JARVIS_DB_PATH differed between direct-node and npm-workspace execution was fixed and regression-tested.
  - Controlled live assignment ingestion produced 35 active assignments; immediate second read proved idempotency with 35 duplicates and no new events.
  - Effective deadline semantics use due first and cutoff when due is absent; personal extensions override only planning views, not provider facts.
  - Cutoff-only Mobile Applications soft deadlines are correctly treated as real deadlines rather than no-deadline work.
  - Submission-state ingestion is bounded to 50 assignments with concurrency 3 and excludes heavy submission plugin bodies.
  - Live submission integration exposed Moodle's lastattempt response shape; parser was corrected and unknown shapes now fail closed.
  - Corrected submission refresh recorded 35 changed observations while keeping current state compact; current submission summary is 35 notSubmitted, 0 draft, 0 reopened, 0 submitted, 0 graded, 0 unknown.
  - Offline current:moodle:work in halt reports 35 actionRequired, 0 studentComplete, 0 manualCheck and 0 unknown.
  - Conservative source-conflict detection preserves provider facts and flags strong title-vs-structured deadline contradictions.
  - Exactly one current high-confidence conflict is known: assignment 3056 title says 21st of December while structured Moodle due is 21 September 2026.
  - WAL-safe SQLite backup uses native SQLite backup API; it refuses source=target, silent overwrite and active ingestion locks and verifies the restored snapshot.
  - Windows backup/restore checkpoint passed 95 tests and restored the same 6 runs, 112 events, 3 checkpoints, 77 current entities and 3 projection scopes entirely offline.
  - Technical source-capability snapshot stores no token or user profile fields and shares readiness semantics with the connector through regression coverage.
  - Capability checkpoint passed 100 tests and recorded 11 of 12 audited read-only Moodle functions as advertised available.
  - The only function absent from the advertised list is core_calendar_get_calendar_upcoming; upcoming and connector composite study_brief are therefore provider-advertised unavailable.
  - Capability-gated quiz ingestion uses verified local active_courses and active_quizzes is a verified empty scope with 0 active quizzes.
  - Quiz Windows checkpoint passed 108 tests; World State then reported 8 runs, 113 events, 5 checkpoints, 78 current entities and 5 verified projection scopes.
  - First fully offline Academic Brief was Windows-verified in halt mode with network disabled.
  - Academic Brief checkpoint passed 111 tests and reported 7 active courses, 35 assignments, 35 action required, 0 active quizzes and 1 source-conflict candidate.
  - Improved Brief Windows checkpoint passed 118 tests: VU Moodle Connector 48/48 and Jarvis Core 70/70.
  - Human --text Brief preserves Unicode such as På vei and separates one dated item from two undated Language Cafe actions.
  - Improved Brief reports undatedActionRequired 2 and never presents assignment opening time as a deadline.
  - First capability-gated live grade read failed with provider error code nopermissions even though site_info advertised gradereport_user_get_grade_items.
  - Grade failure was fail-closed: active_grade_items remained uninitialized; no events, checkpoints, current entities or projection scopes were created or removed.
  - After grade denial the live database remained integrity ok with runs 9, events 113, checkpoints 5, currentEntities 78, projectionScopes 5, staleProjectionScopes 0 and activeLocks 0; Core returned to halt and Git was clean.

in_progress:
  item: Distinguish provider-advertised capabilities from runtime-proven capability evidence, then add bounded activity-completion World State.
  last_verified_result: Improved Academic Brief is verified; gradebook is provider-advertised but runtime-denied with nopermissions, and existing World State remained untouched.
  unverified_code_since_last_checkpoint:
    - Add latest verified/failed source-scope run lookup so runtime capability evidence is derived from immutable run history without a new table.
    - Treat only deterministic provider nopermissions as runtime denial; transient failures remain inconclusive.
    - Ignore newer blocked/halt runs when selecting provider runtime evidence.
    - Expose advertisedStatus and effectiveStatus separately in offline current:moodle:capabilities so provider facts are never overwritten.
    - Make capability gate block a previously runtime-denied source before creating a Moodle client.
    - Add bounded activity_completion_states adapter using verified active_courses, concurrency 2 and tracked visible Moodle completion facts only.
    - Add offline current:moodle:completion view.

pending:
  - Windows-verify runtime capability learning against the existing grade nopermissions run; grades should show advertised available but effective runtime_denied without any new Moodle call.
  - Prove a repeat grade command is blocked locally before network by the new runtime capability gate.
  - Run one controlled activity-completion refresh. MoodleClient requires one cached site-info read for userid plus up to seven course completion reads, bounded to concurrency 2.
  - If completion succeeds, inspect provider-recorded incomplete/complete/pass/fail states before integrating them into Academic Brief.
  - Expand later to announcements and course updates according to value and call cost.
  - Do not add Moodle calendar ingestion while core_calendar_get_calendar_upcoming remains unavailable to this token.
  - Run the academic Core in shadow mode before replacing any established report or automation.

blocked:
  - source: vu_moodle/upcoming
    reason: core_calendar_get_calendar_upcoming is not advertised to the current token.
  - source: vu_moodle/active_grade_items
    reason: gradereport_user_get_grade_items is advertised by site_info but the real provider call returned nopermissions on 2026-09-04 local development session.

next_exact_action: Pull runtime capability learning plus activity completion slice on Windows, run full verification, inspect current:moodle:capabilities offline, prove grade retry is locally blocked without loading the Moodle token, then perform one bounded read-only activity completion refresh and inspect it after returning Core to halt.

do_not_repeat:
  - Do not modify or move the preserved annotated Phase 1 tags.
  - Do not enable Moodle, email, calendar or other external write actions without separate user approval.
  - Do not force-push or rewrite repository history during ordinary development.
  - Do not replace existing production automations before shadow comparison.
  - Do not retry runtime-denied grades unless policy or provider evidence changes.
  - Do not attempt core_calendar_get_calendar_upcoming again unless a future capability snapshot advertises it.
  - Do not begin World Awareness or Jarvis Lab before the Core academic state foundation is proven.
```
