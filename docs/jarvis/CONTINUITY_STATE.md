# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow operation
status: first_live_shadow_run_verified_change_audit_pending_windows_verification

verified_environment:
  repository: MarilynMonroe11/jarvis-personal-core
  branch: main
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint
  node: 24.18.0
  powershell: 7.6.5
  connector: VU Moodle 0.1.12 audited read-only

verified_state:
  checkpoint_commit: acf227313023b56862bd37b67440bdbd0d4f5030
  tests_total: 256
  connector_tests: 48
  core_tests: 208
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
  - Phase 3 dry-run shadow refresh planner is Windows-verified.
  - Shadow evidence snapshot is Windows-verified with replayMatched=true.
  - Morning Shadow text view is Windows-verified; actionRequired remains 35 and limitations are explicit.
  - Shadow evaluator, semantic/evidence fingerprints, delivery gate and shadow run-record contracts are fixture-verified.
  - Google Calendar registry/occurrence/schedule contracts are fixture-verified, including recurrence identity, privacy minimization, overlap detection and Europe/Vilnius DST semantics; no live Google Calendar read has been performed.
  - Academic email commitment normalizer is fixture-verified with source-evidence validation and body non-retention; no live Gmail read has been performed.
  - Assignment refresh is now local-first and no longer rereads Moodle courses during the assignment source step.
  - Assignment refresh capability-gates assignments and submission refresh capability-gates assignment_status.
  - The first explicit read-only Moodle shadow runner execution is Windows-verified at commit acf2273: 6 source refreshes verified, 2 fresh sources skipped, 1 replan after assignments, 0 failures/blocks, evaluator hard-pass, no external write authorization, final freshness=fresh, replayMatched=true.
  - The first live shadow runner returned real Core run IDs for assignments, submissions, quizzes, activity completion, announcements and course updates.
  - The first live shadow run changed the World State digest from 43fa99... to 4d959c... because provider facts actually changed; replay rebuilt the new 8-scope / 231-entity state exactly.
  - PHASE_2_STATUS.md records the state foundation as accepted for Phase 3 shadow entry with roadmap deferrals explicit.

current_work:
  goal: Turn verified shadow execution into an explainable, auditable change report before adding new live sources or scheduling.
  new_unverified_code_since_256_checkpoint:
    - Moodle shadow source executor now requires and preserves exact ingestion counters for every verified child run.
    - Shadow runner carries per-source inserted/duplicates/changed/restored/removed counters through its outcomes.
    - shadow-change-summary-v1 derives mutually exclusive new/changed/restored/removed counts and rejects impossible counter combinations.
    - Shadow run record includes deterministic aggregate and per-source material-change summaries.
    - Completed future shadow runs atomically persist a privacy-minimal local audit JSON under the DB-adjacent shadow-runs/ directory; this is a local audit write, not an external write.
    - Audit artifacts are idempotent by shadowRunId + audit fingerprint and refuse conflicting overwrite.
    - Offline shadow source-run inspector reconstructs change summaries from automation_run.stats_json.
    - current:moodle:shadow-run-changes CLI can inspect the six Core run IDs from the first live shadow run without network or World State mutation.
  verification_policy:
    - Keep external writes disabled.
    - Preserve the explicit --apply-read-only gate for any live shadow refresh.
    - Next checkpoint is offline only: full verify plus first-run source stats recovery. Do not rerun Moodle while all sources are still fresh.
    - Do not enable scheduling or replace existing automations until at least one real morning and one real evening observation are accepted.
    - Any new Google Calendar/Gmail live integration must have its own read-only gate and privacy review.

next:
  - Windows-verify the change-summary/audit/inspector package.
  - Recover exact material changes of first live shadow run from its six existing source run IDs.
  - On a later TTL-expired run, verify the new live transcript counters and creation of one local audit artifact.
  - Observe one real evening shadow execution after source TTL expiry.
  - Only then begin live Google Calendar read integration; Gmail live integration follows after Calendar schedule reconciliation is proven.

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
