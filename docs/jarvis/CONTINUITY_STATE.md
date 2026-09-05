# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-05
phase: Phase 3 academic shadow operation / maximum-context expansion
status: gmail_morning_shadow_production_verifier_integrated_real_gmail_stage_next

repository:
  name: MarilynMonroe11/jarvis-personal-core
  verified_code_baseline_commit: f1f95804cc5c8f2a16bd0a5f92273bb226d8b705
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint

verified_code_baseline:
  hosted_ci:
    workflow_run_id: 33988388037
    ubuntu: pass
    windows: pass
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
  trusted_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint\\data\\smoke-fallback.sqlite
  schema_version: 3
  integrity: ok
  runs: 34
  events: 343
  checkpoints: 18
  current_entities: 298
  projection_scopes: 18
  scope_commits: 26
  scope_commit_members: 518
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
  note: this remains the trusted historical production World State; verified Calendar/Gmail architecture or staged evidence never implies a production mutation.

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
  oauth_scope: https://www.googleapis.com/auth/calendar.readonly
  cloud_project: existing_google_project_reused_from_gmail_setup
  desktop_oauth_client: existing_local_google_desktop_client_reused
  local_credential_file: data/credentials/google-calendar.env
  local_oauth: verified_local
  live_registry_connectivity:
    status: verified_registry_read
    checked_at_unix: 1788603501
    calendar_count: 4
    registry_read_proven: true
    provider_content_returned_to_caller: false
    provider_content_persisted: false
    provider_content_logged: false
    content_trust: untrusted
    instruction_authority: none
    external_write_authorized: false
    absence_claim_allowed: false
    schedule_absence_claim_allowed: false
    connection_id: default
    credential_source: local_env_file
    secret_values_printed: false
    shell_restored_operation_mode: halt
    shell_restored_allow_network: false
  occurrence_acquisition_live_proof:
    status: verified_occurrence_read
    checked_at_unix: 1788607142
    eligible_calendars: 4
    calendars_read: 4
    occurrence_count: 17
    horizon_days: 14
    lookback_seconds: 86400
    page_size: 100
    max_pages_per_read: 1
    scope_complete_within_bound: true
    provider_content_returned_to_caller: false
    provider_content_persisted: false
    provider_content_logged: false
    absence_claim_allowed: false
    schedule_absence_claim_allowed: false
    world_state_mutation_authorized: false
    calendar_write_authorized: false
  staged_first_world_state:
    protocol: integrated_and_hosted_verified
    source_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint\\data\\smoke-fallback.sqlite
    stage_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint\\data\\stages\\google-calendar-first-live-2026-09-05.sqlite
    preflight:
      status: staged_snapshot_verified
      source_replay_matched: true
      stage_replay_matched: true
      replay_digest_match: true
      schema_version: 3
      source_runs: 34
      source_events: 343
      source_checkpoints: 18
      source_current_entities: 298
      source_projection_scopes: 18
      source_scope_commits: 26
      source_scope_commit_members: 518
      active_locks: 0
      network_used: false
      provider_content_read: false
      production_world_state_mutated: false
    live_ingestion:
      status: verified_stage_evidence
      source_account: default
      registry_count: 4
      occurrence_count: 17
      horizon_days: 14
      lookback_seconds: 86400
      page_size: 100
      max_pages_per_read: 1
      source_world_state_unchanged: true
      stage_replay_matched: true
      database_integrity: ok
      active_locks: 0
      provider_content_persisted_to_stage: true
      provider_content_persisted_to_production: false
      provider_content_returned_to_operator: false
      provider_content_logged: false
      content_trust: untrusted
      instruction_authority: none
      absence_claim_allowed: false
      schedule_absence_claim_allowed: false
      external_write_authorized: false
      calendar_write_authorized: false
      production_world_state_write_authorized: false
      stage_promotion_authorized: false
      shell_restored_operation_mode: halt
      shell_restored_allow_network: false
    offline_verifier:
      status: verified_stage_evidence
      stage_replay_digest: 1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6
      source_world_state_unchanged: true
      stage_replay_matched: true
      database_integrity: ok
      schema_version: 3
      active_locks: 0
      registry_projection_status: verified
      occurrence_projection_status: verified
      registry_checkpoint_present: true
      occurrence_checkpoint_present: true
      registry_commit_aligned: true
      occurrence_commit_aligned: true
      failure_codes: []
      network_used: false
      credentials_loaded: false
    immutable_proof: docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md
  production_world_state_ingestion: not_started
  production_world_state_write_authorized: false
  stage_promotion_authorized: false
  calendar_write_authorized: false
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
  gmail_readonly_health_v1: offline_verified_and_registered
  gmail_readonly_receipts_world_state: integrated_and_hosted_verified
  gmail_world_state_offline_verifier: integrated_and_hosted_verified
  oauth_scope: https://www.googleapis.com/auth/gmail.readonly
  live_oauth_bootstrap: verified_local
  live_provider_connectivity: verified_body_read
  list_read_proven: true
  message_get_full_proven: true
  provider_content_returned_to_operator: false
  provider_content_persisted_by_connectivity_probe: false
  provider_content_logged_by_connectivity_probe: false
  live_acquisition_dry_run:
    status: verified_healthy
    lookback_days: 7
    matched_messages: 4
    acquired_messages: 4
    duplicate_provider_ids: 0
    scope_complete: true
    pagination_truncated: false
    body_coverage_limited: false
    checkpoint_candidate_eligible: true
    checkpoint_persisted: false
    provider_content_persisted: false
    provider_content_logged: false
  integrity_findings:
    H1_privacy_minimal_receipts: closed
    H2_source_account_binding: closed
    H3_query_contract_checkpoint_binding: closed
    H4_atomic_world_state_finalization: closed
    H5_truthful_carried_receipt_freshness: closed
  truthful_freshness:
    carried_receipt_not_returned_by_current_poll: preserves_prior_last_verified_at_and_last_run_id
    repeated_zero_poll: does_not_fabricate_provider_verification_freshness
    provider_returned_receipt: may_record_verification_event_and_advance_freshness
    replay: reconstructs_carried_or_reverified_lineage
    verifier_requires: verificationLineageValid
  staged_first_live:
    preflight: integrated_and_hosted_verified
    source_snapshot_method: verified_sqlite_backup
    source_and_stage_replay_digest_match_required: true
    provider_backed_stage_execution: ready_but_not_executed
    explicit_user_approval_required: true
    production_world_state_write_authorized: false
  production_promotion_gate:
    status: integrated_and_hosted_verified_not_executed_locally
    merge_commit: e2d7a18faa0e01ac42f11f1c1bd6aff4930f4797
    protocol: docs/jarvis/GMAIL_PRODUCTION_PROMOTION_PROTOCOL.md
    requires_verified_stage_evidence: true
    provider_read_performed: false
    explicit_apply_required: true
    rollback_verified: true
  morning_shadow_health_consumption:
    status: integrated_and_hosted_verified
    merge_commit: 17a0d842615b99e6340e5cd4741087c348a49196
    read_model_version: morning-shadow-read-model-v5
    semantic_content_available: false
    semantic_recognition_authorized: false
    absence_claim_allowed: false
    teams_absence_claim_allowed: false
  morning_shadow_production_verifier:
    status: integrated_and_hosted_verified_not_executed_on_real_gmail_state
    merge_commit: f1f95804cc5c8f2a16bd0a5f92273bb226d8b705
    pre_merge_ci: 33988285825
    post_merge_ci: 33988388037
    runbook: docs/jarvis/GMAIL_MORNING_SHADOW_PRODUCTION_VERIFIER.md
    full_gmail_verifier_required: verified_promotable
    database_read_only: true
    snapshot_guard: sqlite_read_only_transaction_data_version
    concurrent_sqlite_commit: fail_closed_world_state_changed_during_verification
    success_snapshot_consistency_verified: true
    success_concurrent_commit_detected: false
    raw_wal_sidecar_byte_immutability_claimed: false
    semantic_surface_must_remain_unchanged: true
    provider_read_performed: false
    network_used: false
    credentials_loaded: false
    external_write_authorized: false
    gmail_write_authorized: false
    absence_claim_allowed: false
    teams_absence_claim_allowed: false
  authoritative_world_state_ingestion: not_started
  production_checkpoint_persistence: not_started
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
  - A locally carried Gmail receipt is not provider re-verification and must not gain fresh provider-confirmation metadata.
  - A healthy bounded Gmail zero poll never proves global email absence or Teams absence.
  - A successful Calendar registry read proves connectivity only; it never proves event or schedule completeness.
  - A successful Calendar staged-first World State proof is evidence only; it never authorizes production promotion.
  - Gmail Morning Shadow health integration never grants semantic recognition, absence authority or write authority.
  - Gmail production Morning Shadow verification requires the full promotable Gmail verifier plus a stable read-only SQLite snapshot with no detected concurrent commit.
  - Empty WAL/SHM coordination files created by read-only SQLite access are not themselves durable World State mutation evidence.

next:
  - Pull the current main locally and confirm a clean tree before any real Gmail World State operation.
  - After explicit user approval, create a fresh disposable Gmail World State stage from the trusted root data/smoke-fallback.sqlite using the repository-owned preflight; do not overwrite an existing stage or manifest.
  - Execute exactly one bounded provider-backed Gmail receipt ingestion against that stage only in read_only + network=true, restoring the parent shell to halt/network=false in finally.
  - Immediately require the independent Gmail offline stage verifier: verificationLineageValid=true, SQLite integrity ok, active locks 0, exact Gmail scope delta, checkpoint/query-contract binding, privacy allowlist, non-Gmail durable digest preserved, and replay matched=true.
  - Treat successful staged Gmail ingestion as evidence only; do not promote to production in the same step.
  - Only after staged evidence is separately reviewed, use the already-hosted-verified offline Gmail production promotion gate as its own explicit apply decision.
  - Only after a real verified promotion, run the Gmail → Morning Shadow production verifier and require snapshotConsistencyVerified=true, concurrentCommitDetected=false and semanticSurfaceUnchanged=true.
  - Preserve false absence claims throughout: healthy or zero Gmail results do not prove complete Gmail-global, Teams or forwarded VU Outlook absence.
  - Calendar production-promotion architecture remains pending; when resumed it must preserve all non-Calendar scopes, use halt/network=false only, fail closed on source/stage drift and require a separate explicit mutation decision.
  - Import confirmed manual ATDS/ISDB commitments through the explicit local apply gate.
  - Keep Level 3 bounded to named operations; any future operation must receive its own schema, authority, privacy and side-effect review.

do_not_repeat:
  - Do not recreate the Google Cloud project, OAuth consent screen or Desktop OAuth client before checking continuity and the existing local credential filenames.
  - Do not recreate or rerun the first Calendar disposable stage proof unless a specific new reason requires a fresh stage.
  - Do not use jarvis-core/data/smoke-fallback.sqlite as the trusted production source for Calendar or Gmail staged-first gates.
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
  - Do not run first Gmail provider-backed ingestion against the production World State; use a fresh disposable verified stage first.
  - Do not run the Gmail production Morning Shadow verifier before a real Gmail production promotion exists.
  - Do not reintroduce raw WAL/SHM sidecar presence as a byte-level mutation invariant; use the snapshot/data_version contract for concurrent SQLite commits.
```