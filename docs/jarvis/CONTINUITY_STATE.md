# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow operation / maximum-context expansion
status: course_context_v1_windows_verified_moodle_wave1_complete

verified_environment:
  repository: MarilynMonroe11/jarvis-personal-core
  branch: main
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint
  node: 24.18.0
  powershell: 7.6.5
  connector: VU Moodle 0.1.12 audited read-only

verified_code_baseline:
  checkpoint_commit: f18fb49a36c4fd6ac8d143657aaeec7fd9899e2b
  connector_tests: 74
  core_tests: 364
  tests_total: 438
  windows_result: pass
  note: Final Course Context / Maximum-Context R&D integration proof passed on the real Windows checkout with network disabled.

verified_world_state:
  schema_version: 3
  integrity: ok
  runs: 27
  events: 343
  checkpoints: 13
  current_entities: 298
  projection_scopes: 13
  scope_commits: 20
  stale_scopes: 0
  active_locks: 0
  replay_matched: true
  replay_digest: 502d0d1581611ffc8a31fad13b2ae43603483e36a29db9c6c20573a49c1a8415
  parent_mode: halt
  parent_network: false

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
  new_entities: 4
  changed_entities: 2
  removed_entities: 0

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
  discovery_result: all 18 candidates were advertised by the VU token on fresh site-info capability discovery
  lifecycle: candidate -> advertised -> audited -> allowlisted -> runtime_verified
  first_content_wave:
    resource_files:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: verified
      scope: course_resources
      live_run_id: 73e63679-3df0-45e2-86b2-43049a180572
      count: 47
      by_course:
        - course_id: 811
          count: 22
        - course_id: 1204
          count: 25
    pages:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: verified
      scope: course_pages
      live_run_id: e577e1ac-0fa2-4a73-9b39-094f17dd8274
      count: 0
      interpretation: verified_empty_across_all_7_active_courses
    urls:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: verified
      scope: course_urls
      live_run_id: 83436166-0d5d-4f40-8715-fe0a6e2c8d51
      count: 20
      by_course:
        - course_id: 1204
          count: 2
        - course_id: 1543
          count: 18
    labels:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: verified
      scope: course_labels
      live_run_id: aa0942c5-435d-4c05-bd1d-5f57a34848f3
      count: 0
      interpretation: verified_empty_across_all_7_active_courses
    books:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: verified
      scope: course_books
      live_run_id: 2e7e2acd-0445-4aa7-9660-f9a084b0bd7c
      count: 0
      interpretation: verified_empty_across_all_7_active_courses
  first_wave_summary:
    verified_surfaces: 5
    uninitialized_surfaces: 0
    runtime_denied_surfaces: 0
    material_facts: 67
    limitations: 0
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
  distribution:
    - course_id: 811
      resource_files: 22
      urls: 0
      total: 22
    - course_id: 1204
      resource_files: 25
      urls: 2
      total: 27
    - course_id: 1543
      resource_files: 0
      urls: 18
      total: 18
  epistemic_rule: verified_empty is knowledge; uninitialized is uncertainty

calendar_state:
  google_calendar_package: Windows-verified offline
  jarvis_local_oauth: not_started
  jarvis_local_calendar_world_state: not_connected
  provider_reality_checks: bounded read-only assistant-side checks only
  calendar_role_policy: timetable/primary schedule; deadline/holiday/unknown-secondary reference-only by default
  zero_duration_events: valid point-in-time references that never block time
  moodle_calendar_rnd:
    action_events_by_timesort: audited_safe_read_with_parameter_contract, actionable workload only, not full calendar
    upcoming_view: audited_safe_read_limited_coverage, never authoritative for absence
    monthly_view: promising future standard-event candidate pending dedicated audit/discovery package
    security: strip sesskey-bearing edit/action URLs before logs or persistence

manual_state:
  implementation: Windows-verified
  real_source: uninitialized
  semantics: required/optional/unknown commitments, no artificial TTL, explicit --apply-local gate

email_state:
  email_commitment_contract: fixture-verified
  email_notice_v1: fixture-verified
  live_gmail_ingestion: not_started
  content_trust: untrusted
  instruction_authority: none

teams_state:
  direct_graph_constraint: VU tenant/admin policy may block direct access
  target: multipath maximum-context coverage
  bridges:
    - Teams UI shadow reader
    - Windows notification bridge
    - Teams missed-activity mail through VU Outlook -> Gmail forwarding
    - SharePoint/OneDrive synchronized files
    - direct Graph/RSC where tenant policy permits
  teams_signal_v1: fixture-verified
  teams_coverage_v1: fixture-verified
  no_new_message_claim: forbidden unless an authoritative complete path covers the relevant scope
  live_ingestion: not_started
  research_status: research/expansion assigned to Teams/Microsoft 365 Maximum-Context R&D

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

integration_branch:
  branch: integration/moodle-wave2
  purpose: isolated offline development for Wave 2 before any provider authorization
  candidate_surfaces:
    - h5p_activities
    - scorm_packages
    - feedback_forms
    - databases
    - choices
  authorization_status: no new provider functions allowlisted
  privacy_boundary: inventory/structure only; no attempts, responses, entries, user tracking or results
  design_note: activity inventory and nested structure coverage are being separated so one unavailable detail does not erase known activity inventory

research_branch:
  branch: research/expansion
  completed_packages:
    - Moodle remaining-surface semantic side-effect audit
    - Moodle Calendar Maximum-Context audit
  current_assignment: Teams / Microsoft 365 Maximum-Context R&D
  merge_policy: Main chat reviews and integrates; research branch never merges itself into main.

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
  - Finish Wave-2 offline contracts/normalizers/tests in integration/moodle-wave2.
  - Port only reviewed offline Wave-2 files to main; keep new Moodle provider functions blocked.
  - Windows-verify Wave-2 offline package before any authorization expansion.
  - After Windows proof, authorize and live-probe Wave-2 surfaces one at a time, beginning with H5P discovery.
  - Review Teams/Microsoft 365 R&D handoff when research/expansion completes it.
  - Build Moodle Calendar runtime package separately after its parameter/redaction contracts are fixture-proven.
  - Later bootstrap Google Calendar local read-only connection and import manual ATDS/ISDB commitments through explicit gates.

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
