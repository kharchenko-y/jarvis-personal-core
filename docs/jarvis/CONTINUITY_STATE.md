# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-06
phase: Phase 3 academic shadow / maximum-context expansion
status: rds1_integrations_complete_waiting_for_rds2

repository:
  name: MarilynMonroe11/jarvis-personal-core
  canonical_branch: main
  exact_head_policy: live_sync_before_substantial_work
  latest_integrated_runtime_process_baseline: ebc184ba0190e4cf010d2f545da5aecf048234d6
  note: docs-only merges may advance main; do not recursively churn continuity to pin their SHA.

verification:
  ci_economy_pr38:
    merge_commit: 63bce3a149b2053882b4a7b5053ec7ba06d59fce
    post_merge_run: 34028781139
    run_number: 529
    ubuntu: pass
    windows: pass
  source_health_pr35:
    candidate_head: faf01b2d48cb94a0d3482100ca4c720659b4ea95
    pre_merge_run: 34029320585
    pre_merge_run_number: 533
    pre_merge_ubuntu: pass
    pre_merge_windows: pass
    merge_commit: ebc184ba0190e4cf010d2f545da5aecf048234d6
    post_merge_run: 34031255928
    post_merge_run_number: 534
    post_merge_ubuntu: pass
    post_merge_windows: pass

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
  context_pack_v1:
    pr: 37
    merge_commit: 67945a426612830f260f730d9c6ad0e323ce1b28
    status: integrated_standalone
    source_of_truth: false
    provider_access: false
    world_state_adapter: false
    morning_shadow_adapter: false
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
    historical_success_allowed_with_mixed_uninitialized_state: true
    grants_absence_authority: false
    provider_access: false
    world_state_mutation: false

production_world_state:
  canonical_database: smoke-fallback.sqlite
  latest_known_replay_digest: 93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd
  schema_version: 3
  integrity: ok
  active_locks: 0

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
  direct_graph_constraint: tenant_or_admin_policy_may_block
  signal_contracts: verified
  coverage_contracts: verified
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
    state: waiting_for_RDS_2
    final_merge_order_authority: true
  feature-lab-1:
    last_task: ContextPack_v1
    status: completed_integrated
    next_substantive_task: none_until_RDS
  dev-lab-2:
    role: reliability_lab
    last_task: Source_Health_Diagnostics_v1
    status: completed_integrated
    next_substantive_task: none_until_RDS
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

pending_independent_work:
  - RDS_2_architecture_decision
  - manual_commitment_local_apply
  - Teams_M365_coverage_expansion
  - branch_protection_issue_23_negative_test_evidence
  - future_bounded_semantic_email_live_gate_not_yet_authorized

next_sequence:
  - stop_substantive_development
  - wait_for_RDS_2
  - do_not_start_Morning_Brief_Context_Assembly_without_RDS_dispatch

critical_invariant: Read broadly, correlate deeply, write narrowly, never hide uncertainty.
```

## Proof precedence

This file summarizes current state. Immutable proof documents and GitHub Actions/PR history remain authoritative for exact evidence. `CURRENT_OPERATION_STATE.md` has precedence for the active task boundary; exact current `main` must always be obtained by live GitHub sync.
