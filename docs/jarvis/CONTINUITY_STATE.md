# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-04
phase: Phase 2 state foundation
status: freshness_policy_pending_windows_verification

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
  - Complete authoritative reads update current state atomically; failed/incomplete reads preserve last-known state and never invent empty projections.
  - Live active_courses proved 7 courses; live active_assignments proved 35 assignments; submission state reports 35 not_submitted and 0 unknown.
  - Effective deadlines use extension, then due, then cutoff; assignment 3056 remains a high-confidence provider conflict because its title says 21 December while structured due is 21 September 2026.
  - WAL-safe verified backup/restore works offline.
  - Capability snapshot advertised 11/12 audited functions; calendar upcoming is unavailable. Gradebook is advertised but runtime_denied after provider nopermissions, and repeat grade execution is blocked locally before MoodleClient creation.
  - active_quizzes is verified empty. activity_completion_states is runtime_verified with 32 tracked activities: 32 incomplete, 21 manual and 11 automatic. recent_announcements is runtime_verified and verified empty.
  - Academic Brief is verified offline in halt mode, separates dated and undated work, keeps completion/announcements/course updates informational, and remains at 35 action-required assignments.
  - recent_course_updates is runtime_verified with 111 update facts across 3 courses plus 6 explicit missingcallback coverage gaps across 2 courses.
  - Course-update timing semantics are verified: 27 exact provider timestamps, 84 interval-bounded untimed signals, 3 exact facts within 24h, all 27 exact facts within 7d; kinds are submissions 35, contentfiles 32, configuration 27, introattachmentfiles 13, introfiles 4.
  - Windows replay checkpoint passed 158 tests: VU Moodle Connector 48/48 and Jarvis Core 110/110.
  - Before replay migration a verified schema-v2 backup preserved runs 15, events 269, checkpoints 8, currentEntities 227, projectionScopes 8, stale 0, locks 0.
  - Primary World State migrated v2->v3 in halt/network-off mode. Migration created 8 explicit migration_baseline scope commits without changing runs/events/checkpoints/current entities/projection scopes.
  - Primary replay:verify matched expected and actual digest 43fa99a2f24ee0ebfa7b8aabe71e100d070cd4aea497776b642052f89c120855 with 8 replayable scopes, 227 replayable entities and no unreplayable projection/checkpoint/entity scopes.
  - Post-migration verified snapshot contained scopeCommits 8 and scopeCommitMembers 227.
  - Destructive replay proof was run only on that snapshot: projections/checkpoints were deleted and deterministically rebuilt as 8 scopes / 227 entities; beforeDigest, expectedDigest and afterDigest were byte-identical.
  - replay:verify remained matched after rebuild and the Academic Brief captured through the same pipeline was byte-identical before and after rebuild.
  - Primary database was never destructively rebuilt during proof and remained schemaVersion 3, integrity ok, runs 15, events 269, checkpoints 8, currentEntities 227, projectionScopes 8, scopeCommits 8, stale 0, locks 0 afterward.
  - Git working tree was clean after the Windows replay proof.
  - PowerShell pipeline can still render Norwegian På vei as mojibake in some captured output; replay digest equality proves the World State payload did not change, and direct Node output had previously rendered Unicode correctly.

in_progress:
  item: Add explicit query-time freshness semantics without mutating replayable provider history.
  last_verified_result: Schema v3 replay/rebuild is proven on Windows; eight academic scopes and 227 current entities are reproducible from immutable scope-commit history.
  unverified_code_since_last_checkpoint:
    - Add versioned academic-v1 freshness policy with explicit TTLs: courses/capabilities 24h; assignments/submissions/quizzes/activity completion 6h; announcements/course updates 2h.
    - Keep structural projection status separate from query-time freshness: verified may coexist with expired.
    - Query-time freshness states are fresh, expired, stale, uninitialized and unknown; expiration never edits projection tables, journals or replay digests.
    - Required workload freshness aggregates courses, assignments, submissions, quizzes and capabilities; optional completion/announcement/course-update expiration becomes a limitation without degrading core workload freshness by itself.
    - Add offline current:moodle:freshness with policy ID, TTL, age, expiry, reason codes and per-source states.
    - Academic Brief now exposes freshnessPolicyId/sourceFreshness and changes top-level workload freshness from structural verified to fresh/expired/stale/incomplete.
    - Add FRESHNESS_POLICY.md documenting semantics, aggregation and calibration boundary.

pending:
  - Windows-run full verify after freshness changes; expected total is about 167 tests if no further tests are added before checkpoint, but exact count must come from output.
  - Run current:moodle:freshness entirely offline on the primary v3 database and inspect the real age/TTL state of all eight academic scopes.
  - Run Academic Brief offline and confirm it reports policy academic-v1, leaves coverage as verified, preserves 35 action-required work and labels any time-expired sources explicitly.
  - Confirm replay:verify digest is unchanged by the passage-of-time freshness layer; freshness is derived and must not alter World State history.
  - After freshness is proven, define Phase 2 status/acceptance and begin shadow-operation orchestration rather than expanding Moodle source breadth.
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
  - Do not hide missingcallback coverage gaps or claim full update observability where Moodle reports unsupported modules.
  - Do not treat firstSeen as changedAt for Moodle updates that omit provider timestamps.
  - Do not conflate time-based expiration with provider-failure stale state.
  - Do not mutate World State merely because freshness TTL elapsed; freshness is query-time derived state.
  - Do not run replay rebuild first against the primary working database; use a verified snapshot for destructive proofs.
  - Do not attempt core_calendar_get_calendar_upcoming unless a future capability snapshot advertises it.
```
