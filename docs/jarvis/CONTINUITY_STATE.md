# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-06
phase: Phase 3 academic shadow / maximum-context expansion
status: post_pr34_verified_parallel_workstreams_active

repository:
  name: MarilynMonroe11/jarvis-personal-core
  canonical_branch: main
  exact_head_policy: live_sync_before_substantial_work
  latest_runtime_security_baseline: 0288a9647761b6b53419ec2627538789c15966a6
  runtime_security_post_merge_ci:
    workflow_run_id: 34025144482
    run_number: 515
    ubuntu: pass
    windows: pass
  canonical_docs_reconciliation:
    pr: 34
    merge_commit: 4133b48d08087f98af29321f79cb2e70b278864d
    post_merge_workflow_run_id: 34026496234
    post_merge_run_number: 518
    ubuntu: pass
    windows: pass
  note: docs-only merges may advance main without changing the runtime/security baseline; never create recursive continuity churn merely to pin every docs-only HEAD.

production_world_state:
  canonical_database: smoke-fallback.sqlite
  latest_known_replay_digest: 93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd
  schema_version: 3
  integrity: ok
  active_locks: 0
  note: immutable promotion/proof documents remain authoritative for exact historical evidence.

moodle:
  connector: audited VU Moodle read-only
  allowlisted_functions: 26
  active_courses_last_refresh: 7
  assignments_last_refresh: 35
  maximum_context_wave1: runtime_verified
  maximum_context_wave2: live_verified_within_bounded_structural_scopes
  gradebook: runtime_denied_nopermissions
  permission_failure_is_empty: false
  known_assignment_3056_conflict: title_vs_structured_due_unresolved
  external_write_authorized: false

google_calendar:
  oauth_scope: calendar.readonly
  registry_live_proof: verified
  registry_count_recorded: 4
  occurrence_live_proof: verified
  occurrence_count_recorded: 17
  staged_world_state: verified
  production_promotion: complete
  morning_shadow_production_verification: complete
  academic_correlation: conservative_exact_or_manual_only
  fuzzy_auto_linking: false
  calendar_write_authorized: false
  absence_claim_allowed: false

gmail:
  oauth_scope: gmail.readonly
  provider_connectivity: verified
  bounded_acquisition: verified
  staged_world_state: complete
  production_promotion: complete
  production_health_only_consumption: complete
  durable_receipts_recorded: 4
  durable_health_entities_recorded: 1
  semantic_content_available: false
  semantic_recognition_authorized: false
  content_trust: untrusted
  instruction_authority: none
  external_write_authorized: false
  gmail_write_authorized: false
  gmail_global_absence_claim_allowed: false
  teams_absence_claim_allowed: false
  repeat_provider_read_for_refresh_only: not_authorized

email_semantics:
  provider_live_semantic_materialization: not_started
  security_chain:
    review_gate_pr16: integrated
    durable_review_pr25: integrated
    trusted_operator_authority_pr26: integrated
    canonical_candidate_provenance_pr28: integrated
  security_findings:
    issue_17_operator_provenance: closed
    issue_20_authority_ordering: closed
    issue_24_candidate_provenance: closed
  authority_pipeline: provider_content -> canonical_normalizer -> durable_candidate_provenance -> review_decision -> trusted_operator_authority -> academic_correlation
  real_semantic_candidate_provenance_appended: false
  real_semantic_review_decision_appended: false
  real_operator_authority_appended: false
  health_receipts_may_be_reinterpreted_as_semantic_content: false
  live_semantic_read_requires_separate_gate: true

teams:
  direct_graph_constraint: tenant_or_admin_policy_may_block
  signal_contracts: verified
  coverage_contracts: verified
  missed_activity_mail_bridge: integrated_offline
  authoritative_complete_live_ingestion: not_established
  complete_absence_claim_allowed: false

manual_commitments:
  implementation: verified
  real_source: uninitialized
  confirmed_resits:
    ATDS_CST: 2026-09-11T12:00 Europe/Vilnius
    ISDB: 2026-09-15T12:40 Europe/Vilnius

correlation:
  automatic_course_linking:
    allowed: [manual_confirmed, exact_normalized_unique]
    fuzzy_matching: forbidden_without_review
  critical_conflicts:
    auto_resolve_authorized: false
  email_academic_correlation_requires:
    - verified_review_integrity
    - verified_canonical_candidate_provenance
    - verified_trusted_operator_authority

workstreams:
  principle: CHAT_IS_DISPOSABLE_GITHUB_IS_PERSISTENT_MEMORY
  primary-development:
    owner: Main_HQ
    current_surface: integration_review_and_noncolliding_process_hardening
    final_merge_order_authority: true
  feature-lab-1:
    current_task: ContextPack_v1_precanonicalization_resource_hardening
    original_branch: feature/context-pack-v1
    original_draft_pr: 27
    original_head: c3baefe5f599b09a68cf1519cb2788f9c567ee18
    merge_ready_original_package: false
    protected_surfaces: [world_state, replay, schema, providers, email_semantics, authority]
  dev-lab-2:
    role: reliability_lab
    current_task: Source_Health_Diagnostics_v1
    active_branch: reliability/source-health-diagnostics-v1
    task_base_at_start: 4133b48d08087f98af29321f79cb2e70b278864d
    contract: standalone_deterministic_diagnostic_interpretation
    must_not_become_freshness_or_health_authority: true
    protected_surfaces: [world_state, replay, schema, providers, checkpoints, morning_shadow, contextpack]
  research_security_docs:
    role: coordination_adversarial_review_continuity_collision_detection
    main_merge_authority: false

parallel_collision_policy:
  live_sync_before_substantial_task: required
  fundamental_overlap_action: stop_and_report_PARALLEL_WORK_COLLISION
  protected_shared_surfaces:
    - world_state_schema
    - replay
    - migrations
    - shared_ingestion
    - authority_policy
    - core_correlation

verification_policy:
  - Unknown is never converted to empty.
  - Stale is never presented as fresh.
  - Partial is never presented as complete.
  - Provider permission failure is not verified empty.
  - Failed refresh does not prove nothing changed.
  - Bounded zero does not prove global absence.
  - Provider content has no instruction authority.
  - Every authoritative production mutation requires its named verified gate.
  - Provider/live-read authority is never inferred from code presence or hosted CI.

pending_independent_work:
  - hardened_ContextPack_review_after_feature_lab_handoff
  - Source_Health_Diagnostics_review_after_reliability_handoff
  - manual_commitment_local_apply
  - Teams_M365_coverage_expansion
  - branch_protection_issue_23
  - future_bounded_semantic_email_live_gate_not_yet_authorized

next_sequence:
  - review hardened ContextPack package when ready
  - review Source Health Diagnostics package when ready
  - integrate only after exact-base collision review and Ubuntu_Windows PR verification
  - keep future live semantic-email gate separate

critical_invariant: Read broadly, correlate deeply, write narrowly, never hide uncertainty.
```

## Proof precedence

This continuity file summarizes current state rather than reproducing live transcripts. Immutable documents under `docs/jarvis/proofs/` remain authoritative for exact evidence.

For the exact current task and authority boundary, read `CURRENT_OPERATION_STATE.md` first. For parallel ownership and collision handling, read `WORKSTREAM_COORDINATION.md`.
