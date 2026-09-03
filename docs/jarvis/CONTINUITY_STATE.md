# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-04
phase: Phase 2 state foundation
status: replay_v3_pending_windows_verification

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
  - World State schema v2 established immutable observation history plus transactional current_entity and projection_scope projections.
  - Complete authoritative reads update current state atomically; failed/incomplete reads preserve last-known state and never invent empty projections.
  - Live active_courses proved 7 courses; live active_assignments proved 35 assignments; submission state reports 35 not_submitted and 0 unknown.
  - Effective deadlines use extension, then due, then cutoff; assignment 3056 remains a high-confidence provider conflict because its title says 21 December while structured due is 21 September 2026.
  - WAL-safe verified backup/restore works offline.
  - Capability snapshot advertised 11/12 audited functions; calendar upcoming is unavailable. Gradebook is advertised but runtime_denied after provider nopermissions, and repeat grade execution is blocked locally before MoodleClient creation.
  - active_quizzes is verified empty. activity_completion_states is runtime_verified with 32 tracked activities: 32 incomplete, 21 manual and 11 automatic. recent_announcements is runtime_verified and verified empty.
  - Academic Brief is verified offline in halt mode, preserves Unicode, separates dated and undated work, keeps completion/announcements/course updates informational, and remains at 35 action-required assignments.
  - recent_course_updates recovered from the initial missingcallback integration mismatch and is now runtime_verified.
  - Windows course-update checkpoint passed 153 tests: VU Moodle Connector 48/48 and Jarvis Core 105/105.
  - The rolling course-update scope contains 111 update facts across 3 courses plus 6 explicit missingcallback coverage gaps across 2 courses.
  - Course-update timing semantics are now verified offline: 27 facts have exact provider timestamps, 84 are interval-bounded untimed signals, 3 exact facts fall within 24h and all 27 exact facts fall within 7d.
  - Verified update kinds are submissions 35, contentfiles 32, configuration 27, introattachmentfiles 13 and introfiles 4.
  - Academic Brief now reports courseUpdates=verified and the exact/interval/gap split without creating tasks or false recency.
  - Current live World State before replay migration: schemaVersion 2, integrity ok, runs 15, events 269, checkpoints 8, currentEntities 227, projectionScopes 8, staleProjectionScopes 0, activeLocks 0. Core is halt and Git was clean.

in_progress:
  item: Add deterministic replay/rebuild and schema v3 scope-commit history without risking the working World State.
  last_verified_result: Eight healthy local projection scopes exist; all current academic source semantics are verified enough to pause source expansion.
  unverified_code_since_last_checkpoint:
    - Schema v3 adds append-only scope_commit and scope_commit_member journals plus atomic SQLite triggers on successful source_checkpoint commits.
    - Existing v2 projection/checkpoint state is backfilled as explicit migration_baseline commits rather than invented historical provider events.
    - Scope commit members snapshot payload/evidence/content hash/first observation/last event reference so duplicate-only complete reads are exactly replayable.
    - replay verify derives expected projection/checkpoint/entity state from immutable commit/run journals and compares deterministic digests.
    - replay rebuild deletes and reconstructs only replayable projection tables in one transaction while suppressing scope-commit triggers; observation_event, automation_run and scope_commit journals remain untouched.
    - Failed provider runs after the latest complete commit are replayed as stale projection state while preserving the last good checkpoint/current entities.
    - Replay maintenance requires halt and network=false; rebuild additionally requires explicit --apply.
    - Backup verification now includes scope_commit and scope_commit_member counts when schema v3 is present.

pending:
  - Windows-run the full suite after schema v3/replay changes; exact count must be taken from output rather than assumed.
  - On the real database, run replay:verify first. This performs the v2->v3 migration and must create 8 migration baselines while leaving 269 events, 227 current entities and 8 projection scopes unchanged.
  - Create a verified SQLite snapshot after migration and run the destructive replay:rebuild proof only on that snapshot, never first on the working database.
  - Confirm the rebuilt snapshot has the same replay digest, Academic Brief, World State counts and zero new provider/network activity.
  - After replay is proven, implement an explicit source freshness policy; do not hide age behind the generic verified label indefinitely.
  - Do not add more Moodle source breadth until replay and freshness are closed.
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
  - Do not hide missingcallback coverage gaps or claim full update observability where Moodle reports unsupported modules.
  - Do not treat firstSeen as changedAt for Moodle updates that omit provider timestamps.
  - Do not run replay rebuild first against the primary working database; prove it on a verified snapshot.
  - Do not attempt core_calendar_get_calendar_upcoming unless a future capability snapshot advertises it.
```
