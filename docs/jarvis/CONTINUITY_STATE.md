# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow operation / maximum-context expansion
status: gmail_live_provider_verified_acquisition_dry_run_prepared

repository:
  name: MarilynMonroe11/jarvis-personal-core
  verified_code_baseline_commit: 88b1dfc4600d1115dee8b76d4ba30998203f2438
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint

verified_code_baseline:
  hosted_ci:
    workflow_run_id: 33915470323
    ubuntu: pass
    windows: pass
    connector_tests: 88
    core_tests: 463
    tests_total: 551
  safety:
    operation_mode: halt
    network: false
    external_write_authorized: false
    provider_secrets_present: []
    tracked_tree_mutation: false

verified_world_state:
  proof: trusted_local_manual_post_choice
  source: operator_console_transcript
  commit: b3ef9e5023d43a231d906754a1207529132562b8
  platform: windows-x64
  node: 24.18.0
  database_file: smoke-fallback.sqlite
  schema_version: 3
  integrity: ok
  runs: 34
  events: 343
  checkpoints: 18
  current_entities: 298
  projection_scopes: 18
  scope_commits: 26
  stale_scopes: 0
  active_locks: 0
  replay_matched: true
  replay_digest: bec76285f51975768c61e6e41bb062cb3e7b2dcbbf6c252ff483f96f3ba644a3
  semantic_mutation: false
  network_used: false
  external_write_authorized: false
  provider_secrets_present: []
  operation_mode: halt
  allow_network: false
  verifier_exit_code: 0

level2_self_hosted_world_state:
  status: previously_verified_live
  workflow_run_id: 33898354899
  workflow_attempt: 2
  job_id: 101127810743
  runner: jarvis-windows-local
  database_file: smoke-fallback.sqlite
  schema_version: 3
  integrity: ok
  replay_matched: true
  semantic_mutation: false
  network_used: false
  external_write_authorized: false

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
  connector_allowlist_size: 26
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
      contract_ready: 5
      provider_probe_authorized: 5
      blocked_on_authorization: 0
      live_verification: passed
      h5p_activities:
        status: live_verified_empty
        run_id: 1c7beef6-69f8-4722-b0e6-1f287861fa5a
      scorm_packages:
        status: live_verified_empty
        run_id: f0ba01c8-4a9e-4e28-9c1f-1d685892a9e2
      feedback_forms:
        status: live_verified_empty
        run_id: 238e4c15-9627-4105-a3bd-acd346c44404
      databases:
        status: live_verified_empty
        run_id: 964f577a-3714-43ed-b724-94a1f1891e88
      choices:
        status: live_verified_empty
        run_id: e7f769f8-4ec9-44ec-b2e9-9a982efe1ffd
      latest_provider_read_cleanup:
        operation_mode_after_read: halt
        network_after_read: false
        token_after_read: removed
      privacy_boundary:
        h5p_attempts_and_results: excluded
        scorm_launch_extradata_attempts_and_tracking: excluded
        feedback_responses_analysis_and_respondents: excluded
        database_entries_and_user_generated_contents: excluded
        choice_results_counts_and_authenticated_user_response_state: excluded
      interpretation: verified_empty applies only to each bounded audited structural scope at the recorded provider read; it is not a blanket absence claim for Moodle content or user activity.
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
  oauth_scope: https://www.googleapis.com/auth/gmail.readonly
  live_oauth_bootstrap: verified_local
  live_provider_connectivity: verified_body_read
  list_read_proven: true
  message_get_full_proven: true
  provider_content_returned_to_operator: false
  provider_content_persisted_by_connectivity_probe: false
  provider_content_logged_by_connectivity_probe: false
  live_acquisition_dry_run: prepared_awaiting_trusted_local_proof
  authoritative_world_state_ingestion: blocked
  checkpoint_persistence: blocked_until_complete_bounded_scope_proof
  absence_claim_allowed: false
  teams_absence_claim_allowed: false
  content_trust: untrusted
  instruction_authority: none
  external_write_authorized: false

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
  level2_self_hosted_world_state: verified_live_on_real_windows_and_real_sqlite
  level2_execution: manual_dispatch_or_explicit_safe_rerun_only
  trusted_manual_verifier: verified_post_choice_on_real_windows_and_real_sqlite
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
  - Run the prepared bounded Gmail live acquisition dry-run on the trusted local host with the existing local credential file; do not persist provider content or a checkpoint.
  - If the dry-run is complete and healthy, design the separate authoritative Gmail normalization/checkpoint/World-State gate; require replay verification after the first authoritative refresh.
  - Preserve false absence claims: a healthy Gmail path does not prove complete Teams or forwarded VU Outlook coverage.
  - Bootstrap Google Calendar local read-only connection through its existing dedicated gate, then verify World State/replay after the first provider read.
  - Import confirmed manual ATDS/ISDB commitments through the explicit local apply gate.
  - Keep Level 3 bounded to named operations; any future operation must receive its own schema, authority, privacy and side-effect review.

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
