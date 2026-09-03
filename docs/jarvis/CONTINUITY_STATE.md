# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-03T23:52:00+03:00
phase: Phase 2 state foundation
status: quiz_world_state_verified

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
  - Capability checkpoint passed 100 tests and recorded 11 of 12 audited read-only Moodle functions as available.
  - The only unavailable audited function is core_calendar_get_calendar_upcoming; therefore upcoming and the connector composite study_brief capability are unavailable.
  - Verified available capabilities include courses, course contents, course updates, activity completion, assignments, assignment status, quizzes, grades and announcements.
  - New source CLIs can use a reusable fail-closed capability gate: stale, uninitialized or unavailable capability state blocks source execution.
  - Capability-gated quiz ingestion uses verified local active_courses instead of rereading courses and makes only mod_quiz_get_quizzes_by_courses for the provider fact it lacks.
  - Quiz Windows checkpoint passed 108 tests: VU Moodle Connector 48/48 and Jarvis Core 60/60.
  - First controlled live active_quizzes refresh completed verified with inserted 0, duplicates 0, changed 0, restored 0 and removed 0.
  - active_quizzes is therefore a verified empty scope: Moodle was checked and there are currently 0 active quizzes in the 7 verified active courses.
  - After the quiz checkpoint the live World State reports integrity ok, schemaVersion 2, runs 8, events 113, checkpoints 5, currentEntities 78, projectionScopes 5, staleProjectionScopes 0 and activeLocks 0.
  - Core returned to halt after the quiz refresh and the Git working tree remained clean.

in_progress:
  item: Build and Windows-verify a fully offline Academic Brief derived from verified courses, assignments, submission states, quizzes, capabilities and source-conflict signals.
  last_verified_result: Jarvis has five healthy local scopes and can distinguish a verified empty quiz scope from an uninitialized or failed source.

pending:
  - Verify current:moodle:brief against the existing live World State without any Moodle call.
  - Brief must expose freshness separately from source coverage; unavailable Moodle calendar coverage must be reported as a limitation rather than making verified local projections stale.
  - Brief must merge outstanding assignments and active quizzes deterministically, exclude student-complete work, surface source conflicts and remain fully offline in halt mode.
  - After the brief is proven, consider capability-gated grades, activity completion, announcements and course updates according to value and call cost.
  - Do not add Moodle calendar ingestion while core_calendar_get_calendar_upcoming remains unavailable to this token.
  - Run the academic Core in shadow mode before replacing any established report or automation.

blocked:
  - source: vu_moodle/upcoming
    reason: core_calendar_get_calendar_upcoming is not advertised to the current token.

next_exact_action: Pull the Academic Brief implementation on Windows, run the full verification suite, then query current:moodle:brief against smoke-fallback.sqlite in halt mode with network disabled and inspect freshness, coverage, nextItems, sourceConflicts and limitations.

do_not_repeat:
  - Do not modify or move the preserved annotated Phase 1 tags.
  - Do not enable Moodle, email, calendar or other external write actions without separate user approval.
  - Do not force-push or rewrite repository history during ordinary development.
  - Do not replace existing production automations before shadow comparison.
  - Do not attempt core_calendar_get_calendar_upcoming again unless a future capability snapshot advertises it.
  - Do not begin World Awareness or Jarvis Lab before the Core academic state foundation is proven.
```
