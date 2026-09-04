# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow operation / maximum-context expansion
status: feedback_live_verified_empty_database_gate_in_progress

repository:
  name: MarilynMonroe11/jarvis-personal-core
  verified_code_baseline_commit: de18faa05766a4a4b2f5590f2775fd8cb546baff
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint

verified_code_baseline:
  hosted_ci:
    workflow_run_id: 33903674837
    ubuntu: pass
    windows: pass
    connector_tests: 83
    core_tests: 437
    tests_total: 520
  safety:
    operation_mode: halt
    network: false
    external_write_authorized: false
    provider_secrets_present: []
    tracked_tree_mutation: false

verified_world_state:
  proof: self_hosted_windows_level2_post_feedback
  workflow_run_id: 33898354899
  workflow_attempt: 2
  job_id: 101127810743
  runner: jarvis-windows-local
  machine: MARILYNMONROE
  database_file: smoke-fallback.sqlite
  schema_version: 3
  integrity: ok
  runs: 32
  events: 343
  checkpoints: 16
  current_entities: 298
  projection_scopes: 16
  scope_commits: 24
  stale_scopes: 0
  active_locks: 0
  replay_matched: true
  replay_digest: 15cb8cb83304015d5f9b5f2412e45f1cd3db7450ad9358d6b29a194686e3bf7d
  semantic_mutation: false
  network_used: false
  external_write_authorized: false
  provider_secrets_present: []
  note: workflow rerun checked out a4fdda91470e9ff856d74382e6ddd154697158b9 because GitHub reruns preserve the original workflow SHA; compare through de18faa shows no changes to the Level-2 gate or replay implementation, so the proof is valid for the post-Feedback World State.

first_live_shadow:
  shadow_run_id: 7a12319b-8471-4ee5-b64f-b7ea11a5ace6
  status: shadow_valid
  verified_sources: 6
  skipped_sources: 2
  failed_sources: 0
  blocked_sources: 0
  replans: 1
  evaluator_hard_pass: true
  final_freshness: fresh
  action_required: 35
  material_changes: 6

moodle:
  connector: VU Moodle 0.1.12 audited read-only
  active_courses: 7
  assignments: 35
  submission_states: 35 not_submitted at last verified refresh
  quizzes: verified_empty
  activity_completion: 32 tracked, all incomplete, 21 manual, 11 automatic
  announcements: verified_empty
  course_updates: 115 rolling facts across 3 courses plus 6 missingcallback coverage gaps after first shadow run
  gradebook: advertised_but_runtime_denied_nopermissions
  assignment_3056_conflict: title says 21 December while structured provider due says 21 September 2026
  maximum_context:
    principle: Read broadly, correlate deeply, write narrowly, never hide uncertainty.
    wave1: complete_runtime_verified
    wave2:
      h5p_activities: live_verified_empty
      scorm_packages: live_verified_empty
      feedback_forms: live_verified_empty
      databases: offline_gate_in_progress_not_authorized_live
      choices: blocked_pending_separate_gate
    feedback_live_proof:
      runs:
        - 08d4f5bc-8dbd-45b0-a90d-ca39b3b95c80
        - 238e4c15-9627-4105-a3bd-acd346c44404
      status: verified_empty
      inserted: 0
      changed: 0
      removed: 0
      operation_mode_after_read: halt
      network_after_read: false
      token_after_read: removed
    feedback_boundary:
      allowed_functions:
        - mod_feedback_get_feedbacks_by_courses
        - mod_feedback_get_items
      excluded:
        - view/completion side effects
        - launch/process submission writes
        - temporary or finished response reads
        - reports, analysis and non-respondent lists
    constrained:
      forum_replies: rejected_semantic_write_risk
      wikis: rejected_semantic_write_risk
      lesson: audited_safe_read_with_parameter_contract_not_allowlisted
      workshop: audited_safe_read_with_parameter_contract_not_allowlisted
      calendar_action_events: audited_safe_read_with_parameter_contract_not_allowlisted
      calendar_upcoming_view: audited_safe_read_limited_coverage_not_allowlisted

calendar:
  google_calendar_offline_contracts: verified
  local_oauth: not_started
  local_world_state_ingestion: not_started
  role_policy: timetable/primary schedule; deadline/holiday/unknown-secondary reference-only by default

manual_commitments:
  implementation: verified
  real_source: uninitialized
  confirmed_resits:
    ATDS_CST: 2026-09-11T12:00 Europe/Vilnius
    ISDB: 2026-09-15T12:40 Europe/Vilnius

email:
  email_commitment_contract: fixture_verified
  email_notice_v1: fixture_verified
  gmail_readonly_acquisition_v1: offline_verified_and_registered_in_main
  gmail_readonly_health_v1: offline_verified_and_registered_in_main
  live_gmail_ingestion: not_started
  content_trust: untrusted
  instruction_authority: none

teams:
  direct_graph_constraint: VU tenant/admin policy may block direct access
  target: multipath maximum-context coverage
  teams_signal_v1: fixture_verified
  teams_coverage_v1: fixture_verified
  missed_activity_mail_bridge: integrated_and_offline_verified
  no_new_message_claim: forbidden unless an authoritative complete path covers the relevant scope
  live_ingestion: not_started

correlation:
  course_linking:
    allowed: [manual_confirmed, exact_normalized_name]
    fuzzy_matching: forbidden_without_review
  critical_conflicts:
    earlier_exam_or_resit: critical
    earlier_deadline: critical
    cancellation: critical
    later_extension_or_move: high
    location_change: high
    exact_match: no_conflict
    auto_resolve_authorized: false

autonomous_verification:
  level1_hosted_ci: verified
  level2_self_hosted_world_state: verified_live_on_real_windows_and_real_sqlite_post_feedback
  level2_execution: manual_dispatch_or_explicit_safe_rerun_only
  level3_local_verifier_agent:
    contract: integrated
    oneshot_boundary: hosted_verified
    named_operation: verify_world_state
    arbitrary_shell: forbidden
    arbitrary_executable_path_env_args: forbidden
    daemon_or_network_transport: not_implemented
    provider_credential_bridge: not_implemented
  rule: autonomy increases through named bounded operations, not arbitrary remote shell authority

verification_policy:
  - No external writes without explicit user approval.
  - Discovery does not authorize execution.
  - Audit does not authorize execution.
  - Every new Moodle Maximum-Context surface receives a semantic side-effect/privacy audit and separate runtime proof.
  - Provider permission failure is not verified empty.
  - Unknown is never converted to empty.
  - Stale is never presented as fresh.
  - Nested detail failure must not silently erase independently verified activity inventory.
  - Replays must match after every authoritative refresh.
  - Parent process returns to halt/network=false after every live read.
  - Existing production automations remain untouched during shadow development.

next:
  - Complete the separate Moodle Database authorization package for inventory plus field-schema reads only.
  - After hosted verification, obtain a trusted local live Database proof and verify replay/World State before Choice authorization.
  - Keep Choice blocked until its own gate and prior Wave-2 proof complete.
  - Prepare Gmail live read-only acquisition gate without placing provider credentials in hosted/self-hosted CI.
  - Bootstrap Google Calendar local read-only connection after a dedicated gate.
  - Import confirmed manual ATDS/ISDB commitments through the explicit local apply gate.
  - Continue Teams fallback coverage work without making absence claims from incomplete bridges.

do_not_repeat:
  - Do not retry runtime-denied grades without changed capability evidence.
  - Do not use forum reply API while its read call can mutate unread state.
  - Do not allowlist the current Wiki bundle.
  - Do not interpret incremental update omission as deletion.
  - Do not hide Moodle missingcallback coverage gaps.
  - Do not use firstSeen as provider change time for untimed updates.
  - Do not treat assistant-side Calendar reality checks as Jarvis-local ingestion.
  - Do not treat Moodle-deadline calendar entries as blanket busy time.
  - Do not treat Teams mail/notifications/UI individually as complete coverage.
  - Do not silently resolve critical cross-source disagreements.
  - Do not broaden Level 3 into arbitrary host command execution.
```
