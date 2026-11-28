# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-11-08
phase: Phase 3 academic shadow / maximum-context expansion
status: academic_refresh_v2_merged_deployed_chatgpt_e2e_proven_stale_partial

# 2026-11-08 reset. This block wins over older entries below; CURRENT_OPERATION_STATE.md has detail.
reset_2026_11_08:
  authority: claude_lead_engineer_with_autonomy_merge_on_green_ci
  dangerous_changes_need: codex_review_or_owner_yes
  owner_only: [money, new_permissions_or_accounts, external_writes, data_deletion, secrets]
  repository: kharchenko-y/jarvis-personal-core
  live_writer:
    name: SDR-1 supervised read-only refresh
    schedule: "06:00 and 15:00 local"
    runs_from: dev_clone_branch_feature/sdr1-supervised-twice-daily-refresh@64a8bff
    grant_sources: [moodle, calendar]
    grant_expires: 2026-11-21
    gmail: removed_from_grant_response_too_large
  live_reader:
    name: Academic Refresh MCP
    runs_from: production_checkout@d9c493a
    behind_main_commits: 248
  world_state_backup:
    last_verified: 2026-11-08
    previous: 2026-09-04
  teams_access:
    graph: refused_by_vu_it
    files: onedrive_sync_of_vu_account
    messages: gmail_notification_evidence_only_never_authoritative_absence
  open_prs:
    - "#175 SDR-1 into main"
    - "#176 CI-R1 non-blocking Windows lifecycle lane"
    - "#177 draft, held until MCP last-good snapshot: Codex single-attempt Moodle transport"
  next_sequence: [release_folder_and_deploy, mcp_last_good_snapshot, auto_backup, chatgpt_project_instruction, gmail_partial_coverage, security_audit]

repository:
  name: MarilynMonroe11/jarvis-personal-core
  canonical_branch: main
  exact_head_policy: live_sync_before_substantial_work
  latest_integrated_runtime_process_baseline: b9abe146b404de14d66257ec08865ba6d2fa2629
  note: docs-only merges may advance main; do not recursively churn continuity to pin their SHA.

verification:
  academic_refresh_v2_pr108:
    reviewed_head: 2dce35976847aea44407c1bdceab4a1a864ee541
    merge_commit: b9abe146b404de14d66257ec08865ba6d2fa2629
    astra_issue_109: pass
    local_focused: 156_pass
    local_moodle: 88_pass
    local_core: 1218_pass
    local_full_verify: pass
    protected_pr_matrix: pass_4_of_4
    post_merge_run_number: 770
    post_merge_matrix: pass_4_of_4
    production_checkout_pinned_to_merge: true
    production_moodle_verify: 88_pass
    production_core_verify: 1218_pass
    production_health_version: academic-refresh-mcp-adapter-v2
    chatgpt_wire_version: academic-refresh-mcp-wire-v2
    chatgpt_core_version: academic-refresh-v2
    chatgpt_outcome: success
    deadline_conflict_reviews_surface: present
    provider_acquisition_performed: false
    current_coverage: partial
    fresh_verified_sources: 0
    current_moodle: stale_verified_expired
    current_calendar: stale_verified_expired
    current_gmail: stale_verified_expired_health_only
    proof: docs/jarvis/proofs/ACADEMIC_REFRESH_V2_CHATGPT_E2E_PROOF_2026-10-01.md
  academic_refresh_mcp_pr85:
    integration_head: 530d1e80984a7fc840a801500006eeb9fc3fa313
    merge_commit: 5b85acfef7d8618f2bb0313efdd60d9e0e7d92b6
    post_merge_run: 35379568045
    post_merge_run_number: 634
    post_merge_ubuntu_22_16: pass
    post_merge_windows_22_16: pass
    post_merge_ubuntu_22_23_2: pass
    post_merge_windows_22_23_2: pass
    production_node_engine: ">=22.23.2 <23"
    local_windows_2026_09_18:
      node: 22.23.2
      npm: 10.9.8
      full_verify_moodle: 88_pass
      full_verify_core: 1000_pass
      failures: 0
      world_state_replay_matched: true
      mcp_healthz: pass
      mcp_initialize: pass
      mcp_tools_list: pass
      mcp_tool_call: pass
      world_state_hash_unchanged: true
      autostart_task: running
      clean_logon_autostart_proof: verified
      proof: docs/jarvis/proofs/ACADEMIC_REFRESH_MCP_LOCAL_AUTOSTART_PROOF_2026-09-18.md
  academic_refresh_secure_tunnel_logon_autostart_2026_09_28:
    profile: jarvis-academic-refresh
    tunnel_task: Jarvis Academic Refresh Tunnel
    trigger: interactive_user_logon
    control_plane_key_storage: windows_dpapi_current_user
    plaintext_key_persisted_in_launcher_or_github: false
    current_session_task_running: true
    current_session_last_task_result: 267009
    current_session_matching_tunnel_processes: 1
    tunnel_doctor_exit_code: 0
    clean_signout_signin_no_manual_tunnel_command: verified
    post_logon_chatgpt_tool_call: success
    provider_acquisition_performed_by_proof: false
    external_write_authorized: false
    issue_105: closed_completed
    proof: docs/jarvis/proofs/ACADEMIC_REFRESH_TUNNEL_LOGON_AUTOSTART_PROOF_2026-09-28.md
  rds3_pr67:
    integration_head: 97d5b2b321320e26998ad40b933bf4e441b7b20b
    merge_commit: 8fbe0c67aa3496ea1462a560a60a0b1f626f5cf9
    post_merge_run: 35223779212
    post_merge_run_number: 558
    post_merge_ubuntu: pass
    post_merge_windows: pass
    node: 22.16.0
    packages:
      package_a_issue_58: complete
      package_b_issue_64: complete
      package_c_issue_59: complete
    watchtower_blockers:
      issue_68: complete
      issue_69: complete
  rds2_morning_brief_context_assembly_pr42:
    integration_head: 823f0524f488e0280b1789793ddb97835e926b23
    pre_merge_run: 34038352514
    pre_merge_run_number: 541
    pre_merge_ubuntu: pass
    pre_merge_windows: pass
    merge_commit: 7ecb1037b51fe2cf3f6948c625cf1f264336c78f
    post_merge_run: 34038479358
    post_merge_run_number: 542
    post_merge_ubuntu: pass
    post_merge_windows: pass
  earlier_verified_integrations:
    context_pack_pr37: integrated
    ci_economy_pr38: integrated
    source_health_pr35: integrated

main_protection:
  ruleset: main-protection
  enforcement: active
  pull_request_required: true
  required_review_thread_resolution: true
  strict_required_status_checks: true
  required_checks:
    - verify / ubuntu-latest / node-22.16.0
    - verify / windows-latest / node-22.16.0
  allowed_merge_methods: [merge]
  deletion_protected: true
  non_fast_forward_protected: true
  bypass_actors: []
  connected_identity_can_bypass: never
  issue_23: open_pending_practical_negative_test_evidence

integrated_packages:
  academic_refresh_v2:
    pr: 108
    reviewed_head: 2dce35976847aea44407c1bdceab4a1a864ee541
    merge_commit: b9abe146b404de14d66257ec08865ba6d2fa2629
    status: integrated_locally_deployed_chatgpt_e2e_proven
    deadline_review_version: academic-deadline-review-v1
    mcp_adapter_version: academic-refresh-mcp-adapter-v2
    mcp_wire_version: academic-refresh-mcp-wire-v2
    core_version: academic-refresh-v2
    provider_access_by_read_side: false
    provider_refresh_by_read_side: false
    world_state_mutation_by_read_side: false
    external_writes: false
    gmail_semantic_content: false
  academic_refresh_mcp_v1:
    pr: 85
    merge_commit: 5b85acfef7d8618f2bb0313efdd60d9e0e7d92b6
    status: integrated_and_locally_deployed
    node_production_baseline: 22.23.2
    provider_access: false
    provider_refresh: false
    world_state_mutation: false
    external_writes: false
    llm_calls: false
    gmail_semantic_content: false
    local_endpoint: 127.0.0.1:8765
    windows_autostart_task: Jarvis Academic Refresh MCP
    local_source_health_2026_09_18:
      moodle: stale_verified_expired
      calendar: stale_verified_expired
      gmail: stale_verified_expired
      coverage: partial
  context_pack_v1:
    pr: 37
    merge_commit: 67945a426612830f260f730d9c6ad0e323ce1b28
    status: integrated_standalone
    source_of_truth: false
    provider_access: false
    authority_mutation: false
    resource_hardening: precanonicalization_bounded
  source_health_diagnostics_v1:
    pr: 35
    merge_commit: ebc184ba0190e4cf010d2f545da5aecf048234d6
    status: integrated_standalone
    interpretation_only: true
    independent_axes:
      - health
      - freshness
      - coverage
      - absenceAuthority
      - refresh_attempt_facts
      - historical_success_facts
    failed_refresh_forces_stale: false
    failed_refresh_forces_failed_health: false
    grants_absence_authority: false
    provider_access: false
    world_state_mutation: false
  morning_brief_context_assembly_v1:
    pr: 42
    merge_commit: 7ecb1037b51fe2cf3f6948c625cf1f264336c78f
    status: integrated
    deterministic: true
    bounded: true
    offline: true
    read_only: true
    consumes_materialized_read_model_only: true
    architectural_invariant:
      context_pack_selects: true
      source_health_diagnostics_explains: true
      assembly_composes_not_adjudicates_truth: true
    snapshot_inconsistency: fail_closed
    provider_calls: false
    provider_refresh: false
    oauth_expansion: false
    world_state_mutation: false
    external_writes: false
    llm_calls: false
    live_prompt_creation: false
    notifications: false
    scheduling: false
    conflict_resolution: false
    trust_freshness_coverage_absence_authority_invention: false
  rds3_bounded_morning_materialization:
    pr: 67
    package: A
    issue: 58
    status: integrated
    bounded: true
    deterministic: true
    offline: true
    read_only: true
    output: morning-shadow-read-model-v5
    whole_operation_overflow: fail_closed_no_usable_snapshot
    watchtower_issue_68: complete
  morning_brief_reasoning_projection_v1:
    pr: 67
    package: B
    issue: 64
    status: integrated
    bounded: true
    deterministic: true
    context_pack_payload_authority_only: true
    absence_proven_available: false
    llm_calls: false
    action_authority: false
  rds3_conformance:
    pr: 67
    package: C
    issue: 59
    status: integrated
    watchtower_real_a_to_b_seam_issue_69: complete
  rds3_authority_expansion:
    provider_calls: false
    provider_refresh: false
    oauth_expansion: false
    world_state_write_authority: false
    external_writes: false
    llm_execution: false
    live_prompt_authority: false
    conflict_resolution: false
    trust_freshness_coverage_absence_authority_invention: false

production_world_state:
  canonical_database: smoke-fallback.sqlite
  latest_known_replay_digest: not_pinned_after_2026_09_27_provider_refresh
  latest_replay_verification: matched_after_provider_refresh
  schema_version: 3
  integrity: ok
  active_locks: 0
  rds2_mutated_world_state: false
  rds3_mutated_world_state: false
  academic_refresh_mcp_mutated_world_state: false
  local_windows_verifier_2026_09_18: verified

moodle:
  connector: audited_VU_Moodle_read_only
  allowlisted_functions: 26
  active_courses_last_refresh: 7
  assignments_last_refresh: 35
  maximum_context_wave1: runtime_verified
  maximum_context_wave2: live_verified_within_bounded_structural_scopes
  gradebook: runtime_denied_nopermissions
  permission_failure_is_empty: false

google_calendar:
  oauth_scope: calendar.readonly
  registry_live_proof: verified
  occurrence_live_proof: verified
  recorded_calendars: 4
  recorded_occurrences: 17
  staged_world_state: verified
  production_promotion: complete
  morning_shadow_production_verification: complete
  academic_correlation: conservative_exact_or_manual_only
  calendar_write_authorized: false
  absence_claim_allowed: false

gmail:
  oauth_scope: gmail.readonly
  provider_connectivity: verified
  bounded_acquisition: verified
  production_promotion: complete
  production_health_only_consumption: complete
  durable_receipts_recorded: 4
  durable_health_entities_recorded: 1
  semantic_content_available: false
  semantic_recognition_authorized: false
  content_trust: untrusted
  instruction_authority: none
  gmail_write_authorized: false
  global_absence_claim_allowed: false
  repeat_provider_read_for_refresh_only: not_authorized

email_semantics:
  provider_live_semantic_materialization: not_started
  security_chain:
    review_gate_pr16: integrated
    durable_review_pr25: integrated
    trusted_operator_authority_pr26: integrated
    canonical_candidate_provenance_pr28: integrated
  authority_pipeline: provider_content -> canonical_normalizer -> durable_candidate_provenance -> review_decision -> trusted_operator_authority -> academic_correlation
  real_semantic_candidate_provenance_appended: false
  real_semantic_review_decision_appended: false
  real_operator_authority_appended: false
  live_semantic_read_requires_separate_gate: true

teams:
  direct_graph_constraint: blocked_by_vu_tenant_policy
  graph_or_custom_app_registration_allowed: false
  signal_contracts: verified
  coverage_contracts: verified
  teams_1m_a:
    pr: 88
    merge_commit: ee3dbf6c56b711fd66a1e6d1193c29aa9c885ac6
    status: integrated_offline_foundation
    verified_microsoft_origin_available: false
    trusted_teams_authority_available: false
  mail_transport_live_proof:
    pr: 89
    merge_commit: 287fe9484607669fd7afc528ed5eacf71645192e
    route: teams_to_vu_outlook_to_gmail
    observed_notification_kind: mention
    observed_sender: no-reply@teams.mail.microsoft
    receiver_authentication: dkim_dmarc_arc_spf_pass
    missed_activity_template_proven: false
  gmail_sender_routing:
    pr: 90
    merge_commit: 0601c234042901a0b11a74bcb77d266190ed8150
    query_hint: from:no-reply@teams.mail.microsoft
    semantic_recognition_still_downstream: true
    query_match_grants_semantic_authority: false
  missed_activity_mail_bridge: integrated_offline
  authoritative_complete_live_ingestion: not_established
  complete_absence_claim_allowed: false

manual_commitments:
  real_source: uninitialized
  confirmed_resits:
    ATDS_CST: 2026-09-11T12:00 Europe/Vilnius
    ISDB: 2026-09-15T12:40 Europe/Vilnius

workstreams:
  principle: CHAT_IS_DISPOSABLE_GITHUB_IS_PERSISTENT_MEMORY
  primary-development:
    owner: Main_HQ
    state: academic_refresh_recovery_closed_tunnel_logon_autostart_proven_stale_partial
    final_merge_order_authority: true
  rds3:
    integration_pr: 67
    state: complete
    package_a_issue_58: complete
    package_b_issue_64: complete
    package_c_issue_59: complete
    watchtower_issue_68: complete
    watchtower_issue_69: complete
  academic_refresh_orchestration_coverage_v1:
    state: mcp_read_side_complete_freshness_provider_acquisition_boundary_next
    implementation_issue: 73
    source_availability_rnd_issue: 65
    provider_oauth_write_expansion_authorized: false
  research_security_docs:
    role: coordination_adversarial_review_continuity_collision_detection
    main_merge_authority: false

verification_policy:
  - Unknown is never converted to empty.
  - Stale is never presented as fresh.
  - Partial is never presented as complete.
  - Failed refresh does not prove nothing changed.
  - Provider permission failure is not verified empty.
  - Bounded zero does not prove global absence.
  - Provider content has no instruction authority.
  - Hosted CI never grants provider/live-read/write authority.
  - ContextPack selection does not create truth authority.
  - Source Health Diagnostics explanation does not create source authority.
  - Assembly composition does not adjudicate truth.
  - RDS3 reasoning projection does not create truth/action/LLM authority.

pending_independent_work:
  - authoritative_ACQ_1_two_cycle_live_proof_separately_authorized
  - github_actions_runner_admission_issue_104
  - secure_tunnel_sleep_wake_reboot_optional_hardening
  - Moodle_source_conflict_data_quality_issue_102
  - Moodle_partial_coverage_capability_runtime_denied_characterization
  - manual_commitment_local_apply
  - Teams_missed_activity_one_message_live_semantic_proof
  - Teams_M365_coverage_expansion
  - branch_protection_issue_23_negative_test_evidence
  - future_bounded_semantic_email_live_gate_not_yet_authorized
next_sequence:
  - live_sync_current_main_before_substantial_work
  - treat_current_stale_verified_age_as_expected_aging_not_recovery_regression
  - investigate_retained_Moodle_source_conflict_without_silent_correction
  - characterize_Moodle_capability_unavailable_and_runtime_capability_denied_as_partial_coverage
  - keep_Gmail_health_only_until_separately_authorized_semantic_gate
  - run_authoritative_ACQ_1_two_cycle_proof_only_with_separate_explicit_authorization
  - preserve_proven_clean_logon_tunnel_autostart_without_manual_start
  - keep_pr103_unmerged_until_required_CI_jobs_actually_execute_and_pass
  - preserve_local_read_side_without_provider_credentials_or_write_authority
  - do_not_expand_provider_OAuth_World_State_write_semantic_Gmail_or_LLM_authority_without_explicit_gate
latest_checkpoint_2026_09_27:
  canonical_main_at_provider_recovery_start: 0acefd42402d76e523279bdfa033469bba7e62a7
  latest_substantive_runtime_process_baseline: 58ed9709f7fc689ecf28651a5d31d57b1cedc2cc
  integrated_chain:
    acq1a_world_state_ownership_pr87: 868e7a379e36fc09192d3050f02bd022fc15c570
    acq1b_coordinator_pr92: 237b287247d7de42fba7e319fca402305ca141dd
    acq1b_source_binding_pr93: d88dfdb89be20a0a77ecac5b91829e40a998c5eb
    acq1_proof_telemetry_pr94: ba25aac2b92fddb3149091e7bd1b8b507dcd1215
    acq1_cli_linkage_pr95: 60878860212f3ca5d9f834b6c27cc8f1563aaf7d
    acq1_early_failure_evidence_pr96: 8ab0082d8bf94e27ef8be3af12653eef9845df68
    gmail_query_contract_rebootstrap_pr99: 885c616821cc7192efab8320b1d5c0ce7037fe13
    academic_refresh_payload_bound_pr100: 58ed9709f7fc689ecf28651a5d31d57b1cedc2cc
  academic_refresh_payload_bound:
    ordinary_entity_limit_bytes: 16384
    exact_capability_snapshot_limit_bytes: 32768
    observed_production_capability_snapshot_bytes: 17197
    local_focused_tests: 26_pass
    local_moodle_tests: 88_pass
    local_core_tests: 1135_pass
    full_verify: pass
    pre_merge_gate_729_run_36262231013: pass_all_four_matrix_jobs
    post_merge_gate_730_run_36263080497: pass_all_four_matrix_jobs
  local_windows_runtime:
    checkout_exact_main: true
    working_tree_clean_after_sync: true
    academic_refresh_task_running: true
    academic_refresh_healthz: pass
    local_mcp_endpoint: 127.0.0.1:8765
    secure_tunnel_profile: jarvis-academic-refresh
    secure_tunnel_running: true
    secure_tunnel_persistent_autostart_proven: false
  chatgpt_e2e:
    tool: jarvis_academic_refresh
    result_kind: academic_refresh
    result_outcome: success
    previous_payload_limit_failure_recurred: false
    provider_acquisition_performed: false
    world_state_mutation_performed: false
    external_write_authorized: false
    model_action_authority: none
    proof: docs/jarvis/proofs/ACADEMIC_REFRESH_CHATGPT_TUNNEL_E2E_PROOF_2026-09-27.md
  current_source_health:
    coverage: partial
    fresh_verified_sources: [moodle, calendar, gmail]
    moodle: fresh_verified_fresh
    calendar: fresh_verified_fresh
    gmail: fresh_verified_fresh
    moodle_limitations: [capability_unavailable, runtime_capability_denied]
    gmail_semantic_content: unavailable_unauthorized_health_only
    global_absence_claim_allowed: false
  provider_recovery:
    status: closed_2026_09_27
    calendar: verified_registry_read_then_verified_publication_complete
    moodle: verified_site_info_then_verified_generation_advance
    gmail: fresh_verified_in_read_side_skipped_in_moodle_calendar_closeout_cycle
    coordinated_cycle_status: completed
    recovery_required: false
    coordinator_retry_count: 0
    replay_matched: true
    ownership_cleared: true
    lease_count: 0
    provider_write_authorized: false
    external_write_authorized: false
    academic_refresh_service_restored: true
    post_refresh_chatgpt_read_outcome: success
    proof: docs/jarvis/proofs/ACADEMIC_PROVIDER_RECOVERY_CLOSEOUT_2026-09-27.md
    automatic_live_retry_allowed: false
    authoritative_acq1_two_cycle_proof_requires_fresh_explicit_authorization: true

latest_checkpoint_2026_09_28:
  canonical_main_live_checked: 0acefd42402d76e523279bdfa033469bba7e62a7
  docs_reconciliation:
    pr: 103
    branch: docs/provider-recovery-closeout-2026-09-27
    runtime_code_changed: false
    merge_state: blocked
    blocker_issue: 104
    blocker_reason: hosted_runner_admission_failed_before_any_workflow_step
    merge_bypass_allowed: false
  secure_tunnel:
    profile: jarvis-academic-refresh
    local_mcp_task: Jarvis Academic Refresh MCP
    tunnel_task: Jarvis Academic Refresh Tunnel
    tunnel_logon_autostart: proven
    dpapi_control_plane_credential: proven
    post_logon_chatgpt_e2e: success
    issue_105: closed_completed
    sleep_wake_proven: false
    reboot_logon_proven: false
    proof: docs/jarvis/proofs/ACADEMIC_REFRESH_TUNNEL_LOGON_AUTOSTART_PROOF_2026-09-28.md
  current_read_side:
    outcome: success
    coverage: partial
    fresh_verified_sources: []
    moodle: stale_verified_expired
    calendar: stale_verified_expired
    gmail: stale_verified_expired
    stale_reason: age_crossed_freshness_window_after_successful_recovery
    transport_failure: false
    provider_recovery_regression_proven: false
    provider_acquisition_performed_by_read: false
    gmail_semantic_content: unavailable_unauthorized_health_only
    global_absence_claim_allowed: false
  provider_recovery_2026_09_27_remains:
    status: successfully_closed
    proof_snapshot_was_fresh_verified: true
    repeat_refresh_standing_authority: false
  data_quality:
    moodle_deadline_conflict_issue_102: open
  ci:
    hosted_runner_incident_issue_104: open
    required_checks_currently_genuine_green: false


critical_invariant: Read broadly, correlate deeply, write narrowly, never hide uncertainty.
```

## Proof precedence

This file summarizes current state. Immutable proof documents and GitHub Actions/PR history remain authoritative for exact evidence. `CURRENT_OPERATION_STATE.md` has precedence for the active task boundary; exact current `main` must always be obtained by live GitHub sync.