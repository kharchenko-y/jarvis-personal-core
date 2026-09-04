# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow operation / maximum-context expansion
status: moodle_wave2_scorm_live_verified

verified_environment:
  repository: MarilynMonroe11/jarvis-personal-core
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint
  node: 24.18.0
  powershell: 7.6.5
  connector: VU Moodle 0.1.12 audited read-only

verified_code_baseline:
  checkpoint_commit: 87aafbbaae4f74830ddccb4d5df1501a1a06d2f0
  connector_tests: 80
  core_tests: 386
  tests_total: 466
  windows_result: pass
  note: Narrow SCORM authorization package passed full Windows verification before the live provider proof. H5P and SCORM were the only provider-authorized Wave-2 surfaces; SCORM user-tracking functions and all remaining Wave-2 surfaces stayed blocked.

verified_world_state:
  schema_version: 3
  integrity: ok
  runs: 30
  events: 343
  checkpoints: 15
  current_entities: 298
  projection_scopes: 15
  scope_commits: 22
  stale_scopes: 0
  active_locks: 0
  replay_matched: true
  replay_digest: b4bd6c914c882afe8042afb5875879221dcdffb6933b8531dd408515aef91d7b
  parent_mode: halt
  parent_network: false
  note: Run 29 is the live H5P provider read. Run 30 is the live SCORM provider read. The SCORM halt-path proof used a disposable DB copy and did not alter the primary run history.

first_live_shadow:
  shadow_run_id: 7a12319b-8471-4ee5-b64f-b7ea11a5ace6
  status: shadow_valid
  verified_sources: 6
  skipped_sources: 2
  failed_sources: 0
  blocked_sources: 0
  replans: 1
  external_write_authorized: false
  evaluator_hard_pass: true
  final_freshness: fresh
  action_required: 35
  material_changes: 6

moodle_current_state:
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
  candidate_surfaces: 18
  discovery_result: all 18 candidates advertised by the VU token on fresh site-info discovery
  lifecycle: candidate -> advertised -> audited -> allowlisted -> runtime_verified

  wave1:
    status: complete_runtime_verified
    surfaces:
      resource_files:
        scope: course_resources
        runtime: verified
        live_run_id: 73e63679-3df0-45e2-86b2-43049a180572
        count: 47
      pages:
        scope: course_pages
        runtime: verified_empty
        live_run_id: e577e1ac-0fa2-4a73-9b39-094f17dd8274
        count: 0
      urls:
        scope: course_urls
        runtime: verified
        live_run_id: 83436166-0d5d-4f40-8715-fe0a6e2c8d51
        count: 20
      labels:
        scope: course_labels
        runtime: verified_empty
        live_run_id: aa0942c5-435d-4c05-bd1d-5f57a34848f3
        count: 0
      books:
        scope: course_books
        runtime: verified_empty
        live_run_id: 2e7e2acd-0445-4aa7-9660-f9a084b0bd7c
        count: 0
    material_facts: 67

  wave2:
    h5p_activities:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: verified_empty
      scope: course_h5p_activities
      live_run_id: 1c7beef6-69f8-4722-b0e6-1f287861fa5a
      count: 0
      privacy_boundary: activity discovery only; no attempts or result records
    scorm_packages:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: verified_empty
      scope: course_scorm_packages
      live_run_id: f0ba01c8-4a9e-4e28-9c1f-1d685892a9e2
      count: 0
      privacy_boundary: package/SCO structure only; launch, extradata, attempts and user tracking excluded
    feedback_forms:
      contract_ready: true
      authorization: blocked
    databases:
      contract_ready: true
      authorization: blocked
    choices:
      contract_ready: true
      authorization: blocked
    rule: H5P and SCORM proofs do not authorize peer Wave-2 surfaces.

  blocked_or_constrained:
    forum_replies: rejected_semantic_write_risk because provider read can mark posts read
    wikis: rejected_semantic_write_risk because page enumeration can refresh cached rendered content
    lesson: audited_safe_read_with_parameter_contract
    workshop: audited_safe_read_with_parameter_contract
    calendar_action_events: audited_safe_read_with_parameter_contract but not allowlisted
    calendar_upcoming_view: audited_safe_read_limited_coverage but not allowlisted

  live_proof_doc: docs/jarvis/MOODLE_MAXIMUM_CONTEXT_LIVE_PROOFS.md

course_context_v1:
  status: windows_verified
  source: offline read model over verified active_courses + five Wave-1 material scopes
  network_used: false
  external_write_authorized: false
  active_courses: 7
  total_material_facts: 67
  courses_with_materials: 3
  courses_verified_empty_across_wave: 4
  verified_material_surfaces: 5
  epistemic_rule: verified_empty is knowledge; uninitialized is uncertainty

calendar_state:
  google_calendar_package: Windows-verified offline
  jarvis_local_oauth: not_started
  jarvis_local_calendar_world_state: not_connected
  provider_reality_checks: bounded read-only assistant-side checks only
  calendar_role_policy: timetable/primary schedule; deadline/holiday/unknown-secondary reference-only by default
  moodle_calendar_rnd:
    action_events_by_timesort: audited_safe_read_with_parameter_contract, actionable workload only, not full calendar
    upcoming_view: audited_safe_read_limited_coverage, never authoritative for absence
    monthly_view: future candidate pending dedicated audit/discovery package

manual_state:
  implementation: Windows-verified
  real_source: uninitialized
  semantics: required/optional/unknown commitments, no artificial TTL, explicit --apply-local gate
  confirmed_resits:
    ATDS_CST: 2026-09-11T12:00 Europe/Vilnius
    ISDB: 2026-09-15T12:40 Europe/Vilnius

email_state:
  email_commitment_contract: fixture-verified
  email_notice_v1: fixture-verified
  live_gmail_ingestion: not_started
  content_trust: untrusted
  instruction_authority: none
  parallel_assignment: Gmail read-only acquisition + health contract v1 requested in second chat; handoff pending

teams_state:
  direct_graph_constraint: VU tenant/admin policy may block direct access
  target: multipath maximum-context coverage
  teams_signal_v1: fixture-verified
  teams_coverage_v1: fixture-verified
  no_new_message_claim: forbidden unless an authoritative complete path covers the relevant scope
  live_ingestion: not_started
  clean_integration_package:
    branch: integration/teams-mail-bridge-v1
    base_main: 97af5189f9fd339bd48477b173fa639ed0e38053
    head: 814b7e10cc1fa384e12220610b0e7bab7c7fbd26
    files: 5
    linux_verify: 74 connector + 394 core = 468 total pass
    windows_verified: false
    provider_calls: 0
    integration_policy: reconcile only the five reviewed files onto current main; never merge the diverged branch wholesale

correlation_state:
  course_linking_v1:
    allowed: manual_confirmed, exact_normalized_name
    fuzzy_matching: forbidden_without_review
  critical_conflicts_v1:
    earlier_exam_or_resit: critical
    earlier_deadline: critical
    cancellation: critical
    later_extension_or_move: high
    location_change: high
    exact_match: no_conflict
    auto_resolve_authorized: false

verification_policy:
  - No external writes without explicit user approval.
  - Discovery does not authorize execution.
  - Audit does not authorize execution.
  - Every new Moodle Maximum-Context surface receives a semantic side-effect/privacy audit and separate runtime proof.
  - Provider permission failure is not verified empty.
  - Unknown is never converted to empty.
  - Nested detail failure must not silently erase independently verified activity inventory.
  - Replays must match after every authoritative refresh.
  - Parent process returns to halt/network=false after every live read.
  - Existing production automations remain untouched during shadow development.

next:
  - Fast-forward the live-verified SCORM gate into main.
  - Open the next narrow Wave-2 authorization package; Feedback is the preferred next candidate.
  - Reconcile the five-file Teams missed-activity mail package onto the fresh main and Windows-verify it offline before any Gmail live acquisition.
  - Review the Gmail read-only acquisition/health handoff from the parallel chat when ready.
  - Bootstrap Google Calendar local read-only connection after the current Moodle gate sequence reaches a stable checkpoint.
  - Import confirmed manual ATDS/ISDB commitments through the explicit local gate.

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
```
