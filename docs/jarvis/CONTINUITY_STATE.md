# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow operation
status: moodle_shadow_verified_google_calendar_read_only_in_progress

verified_environment:
  repository: MarilynMonroe11/jarvis-personal-core
  branch: main
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint
  node: 24.18.0
  powershell: 7.6.5
  connector: VU Moodle 0.1.12 audited read-only

verified_state:
  checkpoint_commit: 0625021171e88068ae357c9f27f2a56455776fb9
  tests_total: 269
  connector_tests: 48
  core_tests: 221
  schema_version: 3
  integrity: ok
  runs: 21
  events: 275
  checkpoints: 8
  current_entities: 231
  projection_scopes: 8
  scope_commits: 14
  stale_scopes: 0
  active_locks: 0
  replay_digest: 4d959cf8f6550630a3f15d0e595597953643ef8e73cfc34ee24d49e3c926fd61
  first_live_shadow_run_id: 7a12319b-8471-4ee5-b64f-b7ea11a5ace6
  first_live_shadow_status: shadow_valid
  first_live_shadow_sources_verified: 6
  first_live_shadow_sources_skipped: 2
  first_live_shadow_sources_failed: 0
  first_live_shadow_sources_blocked: 0
  first_live_shadow_replans: 1
  first_live_shadow_external_write_authorized: false
  first_live_shadow_evaluator_hard_pass: true
  first_live_shadow_after_freshness: fresh
  first_live_shadow_action_required: 35
  first_live_shadow_material_changes: 6
  first_live_shadow_new_entities: 4
  first_live_shadow_changed_entities: 2
  first_live_shadow_removed_entities: 0

completed:
  - Phase 1 fail-closed Core boundary, redacted logs, run journal, locks and baseline tags.
  - Transactional complete-scope World State with append-only observations and authoritative removal tombstones.
  - Live active courses: 7.
  - Live assignments: 35.
  - Live submission states: 35 not_submitted, 0 unknown at last refresh.
  - active_quizzes is verified empty.
  - activity_completion_states is runtime_verified with 32 tracked activities: 32 incomplete, 21 manual, 11 automatic.
  - recent_announcements is runtime_verified and verified empty.
  - recent_course_updates is runtime_verified; after the first live shadow run it contains 115 update facts across 3 courses and 6 missingcallback coverage gaps.
  - Course-update timing remains conservative; the first live shadow report showed 4 exact-timed facts within 24h and 86 interval-bounded untimed signals.
  - Gradebook is advertised but runtime_denied after provider nopermissions; retries are blocked locally.
  - Moodle upcoming calendar capability is unavailable to the current token.
  - Assignment 3056 remains a surfaced provider conflict: title says 21 December while structured due says 21 September 2026.
  - Native SQLite verified backup/restore is proven.
  - Schema v3 deterministic replay/rebuild is proven on Windows and remains replay-consistent after live shadow ingestion.
  - academic-v1 freshness is proven offline with no World State mutation.
  - Freshness age comes from the last successful checkpoint, not a later failed-refresh timestamp.
  - Phase 3 dry-run Moodle shadow refresh planner is Windows-verified.
  - Shadow evidence snapshot is Windows-verified with replayMatched=true.
  - Morning Shadow text view is Windows-verified; actionRequired remains 35 and limitations are explicit.
  - Shadow evaluator, semantic/evidence fingerprints, delivery gate and shadow run-record contracts are fixture-verified.
  - Academic email commitment normalizer is fixture-verified with source evidence validation and body non-retention; no live Gmail read has been performed.
  - Assignment refresh is local-first and no longer rereads Moodle courses during the assignment source step.
  - Assignment refresh capability-gates assignments and submission refresh capability-gates assignment_status.
  - The first explicit read-only Moodle shadow runner execution is Windows-verified at commit acf2273: 6 source refreshes verified, 2 fresh sources skipped, 1 replan after assignments, 0 failures/blocks, evaluator hard-pass, no external write authorization, final freshness=fresh, replayMatched=true.
  - The first live Moodle shadow run changed the World State digest from 43fa99... to 4d959c... because provider facts actually changed; replay rebuilt the new 8-scope / 231-entity state exactly.
  - Shadow change counters, local audit support and the offline source-run inspector are Windows-verified at 269/269.
  - Offline inspection proved the first live shadow run had exactly 2 changed assignments + 4 new course-update facts, while submissions/completion were duplicate-only and quizzes/announcements remained verified empty; this exactly explains +6 observation events and +4 current entities.
  - PHASE_2_STATUS.md records the state foundation as accepted for Phase 3 shadow entry with roadmap deferrals explicit.

current_work:
  goal: Add Google Calendar as a separate read-only schedule/reference source without changing Moodle workload authority or existing automations.
  google_calendar_provider_reality_checks:
    - Bounded read-only checks were performed through the connected assistant Calendar integration only to validate provider shape; they are not Jarvis World State ingestion.
    - The account exposes primary, holiday, VU timetable and Moodle-deadline calendar categories.
    - VU timetable data contains ordinary timed class occurrences with locations.
    - The existing Moodle-deadline calendar is heterogeneous and must not be treated as blanket busy time or as a replacement assignment authority.
    - A real deadline occurrence had start == end, so zero-duration timed events are valid point-in-time facts.
    - No Google Calendar write occurred.
  new_unverified_code_since_269_checkpoint:
    - Privacy-preserving Calendar connection alias; no account email is used as sourceAccount.
    - calendar_registry and calendar_occurrences authoritative scopes.
    - calendar-v1 freshness: registry 24h and occurrences 1h, independent from academic-v1 workload freshness.
    - Local Calendar read model with uninitialized != verified-empty, stale/expired last-known schedule and explicit limitations.
    - GET-only Google Calendar transport with bounded pagination/body size and transient-only retry.
    - Calendar transport exposes no create/update/delete/respond API and rejects ambiguous credential sources.
    - Refresh-token provider caches short-lived access tokens only in memory and now single-flights concurrent refreshes.
    - Desktop OAuth bootstrap uses 127.0.0.1 loopback, state, PKCE and exact calendar.readonly scope; additional scopes fail closed.
    - Bootstrap persists only client/refresh credentials to ignored data/credentials/google-calendar.env by default; access token is not persisted and secrets are not printed.
    - Registry ingestion and local-first occurrence ingestion use ordinary Core runIngestion transactions and verified local registry prerequisites.
    - Stable single event identity survives rescheduling; recurring identity is anchored to originalStartTime.
    - Cancelled provider tombstones without ordinary start/end remain valid nonblocking facts when identity is sufficient.
    - Zero-duration timed events are visible point-in-time facts but never busy/conflicting intervals.
    - calendar-role-v1: primary/timetable-like calendars may block time; deadline/holiday calendars are reference-only; unknown secondary calendars are reference-only with explicit limitation; explicit local override is supported.
    - Calendar role decisions are query-time derived and do not rewrite provider facts.
    - Calendar fixture ingestion proves registry/occurrences are replayable and a single event can move then cancel while remaining one stable current entity.
    - Calendar shadow planner, executor and race-guarded snapshot implement calendarRegistry -> replan -> calendarOccurrences.
    - Explicit Calendar runner requires read_only + network=true + --apply-read-only and never authorizes external writes.
  verification_policy:
    - Keep all external writes disabled.
    - Existing Moodle shadow runner remains unchanged by the Calendar package.
    - Do not perform Jarvis-local Calendar OAuth/bootstrap until the new package passes a Windows offline verify checkpoint.
    - Any live Calendar integration must be a separate explicit read-only gate and must return the parent PowerShell session to halt/network=false.
    - Do not enable scheduling or replace existing automations during Calendar integration.
    - Gmail live integration remains deferred until Calendar schedule reconciliation is proven.

next:
  - Complete static review and fixture hardening of Google Calendar package.
  - Windows-verify the full package offline; Calendar scopes must still be uninitialized and no DB/replay mutation may occur from plan/view commands.
  - Then perform one explicit Google Desktop OAuth read-only bootstrap using a downloaded Desktop client JSON and store credentials only under ignored data/credentials.
  - Run registry then occurrence ingestion through the explicit Calendar shadow runner.
  - Confirm expected calendar roles and that the existing Moodle-deadline calendar does not create blanket busy conflicts.
  - Confirm replay gains exactly two Calendar scopes and remains matched.
  - Only after real Calendar proof, integrate verified schedule into Morning Shadow.
  - Observe a later Moodle evening shadow run separately after TTL expiry.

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
  - Do not treat assistant-side provider reality checks as Jarvis-local Calendar ingestion.
  - Do not treat the Moodle-deadline Google calendar as assignment authority or blanket busy time.
  - Do not call live Gmail until its connector wiring has a separate verified read-only gate.
```
