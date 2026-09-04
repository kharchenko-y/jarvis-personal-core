# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow preparation
status: shadow_planner_and_morning_view_verified_runner_in_progress

verified_environment:
  repository: MarilynMonroe11/jarvis-personal-core
  branch: main
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint
  node: 24.18.0
  powershell: 7.6.5
  connector: VU Moodle 0.1.12 audited read-only

verified_state:
  checkpoint_commit: 2b2fe6dfd46d6c1ced74fba51e81fbb364166f88
  tests_total: 241
  connector_tests: 48
  core_tests: 193
  schema_version: 3
  integrity: ok
  runs: 15
  events: 269
  checkpoints: 8
  current_entities: 227
  projection_scopes: 8
  scope_commits: 8
  stale_scopes: 0
  active_locks: 0
  replay_digest: 43fa99a2f24ee0ebfa7b8aabe71e100d070cd4aea497776b642052f89c120855
  morning_checkpoint_evaluated_at: 2026-09-04T07:25:33Z
  morning_workload_freshness: expired
  morning_action_required: 35

completed:
  - Phase 1 fail-closed Core boundary, redacted logs, run journal, locks and baseline tags.
  - Transactional complete-scope World State with append-only observations and authoritative removal tombstones.
  - Live active courses: 7.
  - Live assignments: 35.
  - Live submission states: 35 not_submitted, 0 unknown at last refresh.
  - active_quizzes is verified empty.
  - activity_completion_states is runtime_verified with 32 tracked activities: 32 incomplete, 21 manual, 11 automatic.
  - recent_announcements is runtime_verified and verified empty.
  - recent_course_updates is runtime_verified with 111 update facts and 6 missingcallback coverage gaps.
  - Course-update timing is conservative: 27 exact provider timestamps and 84 interval-bounded untimed signals.
  - Gradebook is advertised but runtime_denied after provider nopermissions; retries are blocked locally.
  - Moodle upcoming calendar capability is unavailable to the current token.
  - Assignment 3056 remains a surfaced provider conflict: title says 21 December while structured due says 21 September 2026.
  - Native SQLite verified backup/restore is proven.
  - Schema v3 deterministic replay/rebuild is proven on Windows: 8 scopes / 227 entities rebuild to the identical digest and byte-identical Academic Brief.
  - academic-v1 freshness is proven offline with no World State mutation.
  - Freshness age comes from the last successful checkpoint, not a later failed-refresh timestamp.
  - Freshness-only reads preserve DB counters and replay digest.
  - Phase 3 dry-run shadow refresh planner is Windows-verified.
  - Morning checkpoint correctly detected 6 expired sources, 2 fresh sources, 3 required refreshes and 3 optional refreshes without authorizing execution.
  - Shadow evidence snapshot is Windows-verified with replayMatched=true and stable World State digest.
  - First real Morning Shadow text view is Windows-verified; actionRequired remains 35 and limitations are explicit.
  - Shadow evaluator, semantic/evidence fingerprints, delivery gate and shadow run-record contracts are fixture-verified.
  - Google Calendar registry/occurrence/schedule contracts are fixture-verified, including recurrence identity, privacy minimization, overlap detection and Europe/Vilnius DST semantics; no live Google Calendar read has been performed.
  - Academic email commitment normalizer is fixture-verified with source-evidence validation and body non-retention; no live Gmail read has been performed.
  - PHASE_2_STATUS.md records the state foundation as accepted for Phase 3 shadow entry with roadmap deferrals explicit.

current_work:
  goal: Prove one explicit read-only Moodle shadow refresh run without replacing or modifying any production automation.
  new_unverified_code_since_241_checkpoint:
    - Assignment refresh is local-first: verified active_courses is the only course dependency and assignments no longer reread Moodle courses.
    - Assignment refresh now capability-gates the assignments capability and malformed provider shape fails closed.
    - Submission refresh now capability-gates assignment_status.
    - Dependency-aware shadow runner with bounded replan revisions and dependency-order validation.
    - Moodle shadow source executor reuses existing ingest-moodle-* CLIs and captures their real run IDs/error codes.
    - Race-guarded shadow snapshot helper shared by evidence and runner paths.
    - Explicit run-moodle-shadow CLI requires read_only + network=true + --apply-read-only.
    - Runner never authorizes delivery or any external write; delivery result is advisory candidate/suppress only.
  verification_policy:
    - Run npm verify before the first live shadow execution.
    - First runner proof may read Moodle only; no Gmail/Calendar live reads and no external writes.
    - Always return parent PowerShell environment to halt/network=false in finally.

next:
  - Windows-verify the runner package and local-first assignment refactor.
  - Execute exactly one explicit read-only shadow run against the existing smoke-fallback database.
  - Confirm assignments replan boundary, source run IDs, final fresh workload, replay match, no locks and no external writes.
  - Record the exact shadow run transcript and resulting DB counters.
  - Only after the Moodle runner proof, consider live Google Calendar and Gmail connector integration.

blocked:
  - vu_moodle/upcoming: core_calendar_get_calendar_upcoming is not advertised.
  - vu_moodle/active_grade_items: real provider call returned nopermissions.

do_not_repeat:
  - No external writes without separate user approval.
  - Do not modify existing production automations during shadow preparation.
  - Do not retry runtime-denied grades without changed provider/policy evidence.
  - Do not interpret incremental update omission as deletion.
  - Do not hide missingcallback coverage gaps.
  - Do not use firstSeen as provider change time for untimed Moodle updates.
  - Do not conflate freshness expiration with provider-failure stale state.
  - Do not mutate World State merely because a TTL elapsed.
  - Do not destructively replay the primary DB before an isolated snapshot proof.
  - Do not call live Google Calendar or Gmail until their connector wiring has a separate verified read-only gate.
```
