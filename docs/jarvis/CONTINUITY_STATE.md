# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow preparation
status: shadow_refresh_planner_pending_windows_verification

verified_environment:
  repository: MarilynMonroe11/jarvis-personal-core
  branch: main
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint
  node: 24.18.0
  powershell: 7.6.5
  connector: VU Moodle 0.1.12 audited read-only

verified_state:
  tests_total: 168
  connector_tests: 48
  core_tests: 120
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
  - First real freshness evaluation found all 8 established sources fresh and workloadFreshness=fresh.
  - Freshness-only reads preserved actionRequired=35, all DB counters and replay digest.
  - PHASE_2_STATUS.md records the state foundation as accepted for Phase 3 shadow entry with roadmap deferrals explicit.

current_work:
  goal: Prepare additive Phase 3 shadow operation without replacing production automations.
  new_unverified_code:
    - Shared buildEffectiveCapabilityView helper for advertised plus runtime capability facts.
    - Pure academic shadow refresh planner with deterministic source order and dependencies.
    - Offline current:moodle:shadow-plan CLI with networkUsed=false.
    - Planner decisions: skip fresh, refresh expired/stale/uninitialized/unknown, block unavailable/runtime_denied/unknown capability.
    - Grades and Moodle upcoming calendar remain explicit blocked capabilities rather than empty sources.
    - SHADOW_OPERATION.md defines no-write/no-replacement boundaries and future runner stop conditions.
  verification_policy:
    - Do not ask the user for another Windows checkpoint while they are resting.
    - Accumulate a meaningful shadow-operation package first.

next:
  - Self-review planner fixtures and package wiring.
  - Later verify current:moodle:shadow-plan on Windows when convenient.
  - Only after planner verification, build a read-only shadow runner that executes existing ingestion sources in dependency order and stops on prerequisite failure.
  - Add a shadow-run summary/evaluation record before any scheduling or replacement.
  - Add Gmail and Google Calendar reads later with minimal retention, recurrence/timezone semantics and Europe/Vilnius DST tests.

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
```
