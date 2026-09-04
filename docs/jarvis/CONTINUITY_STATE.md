# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow operation / maximum-context expansion
status: two_moodle_maximum_context_surfaces_runtime_verified

verified_environment:
  repository: MarilynMonroe11/jarvis-personal-core
  branch: main
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint
  node: 24.18.0
  powershell: 7.6.5
  connector: VU Moodle 0.1.12 audited read-only

verified_code_baseline:
  checkpoint_commit: b171f85373005bd2866e76f208cf19f2c384b954
  connector_tests: 71
  core_tests: 362
  tests_total: 433
  note: First Moodle Maximum-Context Content Wave is Windows-verified before any new provider reads.

verified_world_state:
  schema_version: 3
  integrity: ok
  runs: 24
  events: 323
  checkpoints: 10
  current_entities: 278
  projection_scopes: 10
  scope_commits: 17
  stale_scopes: 0
  active_locks: 0
  replay_digest: 244d86bf4afc3ac94eaa08c401ef0f5b419ed4cac0e4ceb9afb0ff213841957a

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
  audited_upcoming_endpoint: core_calendar_get_calendar_upcoming not advertised
  assignment_3056_conflict: title says 21 December while structured provider due says 21 September 2026

maximum_context:
  principle: Read broadly, correlate deeply, write narrowly, never hide uncertainty.
  candidate_surfaces: 18
  discovery_result: all 18 advertised by the VU token on fresh site-info capability discovery
  lifecycle: candidate -> advertised -> audited/allowlisted -> runtime_verified
  first_content_wave:
    resource_files:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: verified
      scope: course_resources
      live_run_id: 73e63679-3df0-45e2-86b2-43049a180572
      inserted: 47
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
      inserted: 0
      count: 0
      interpretation: verified_empty_across_all_7_active_courses
    urls:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: untried
    labels:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: untried
    books:
      discovery: advertised
      audit: audited_safe_read
      authorization: allowlisted
      runtime: untried
  blocked_or_pending:
    forum_replies: rejected_semantic_write_risk because provider read can mark posts read
    alternative_calendar: advertised but still under semantic side-effect audit
  live_proof_doc: docs/jarvis/MOODLE_MAXIMUM_CONTEXT_LIVE_PROOFS.md

resource_live_proof:
  pre_state:
    runs: 22
    events: 276
    checkpoints: 8
    current_entities: 231
    projection_scopes: 8
    scope_commits: 15
    replay_digest: e20477adcd34f1284f13d8bf7cd3d7b05ead5b97b3e365f92473ab10ca90f623
  result:
    status: verified
    inserted: 47
    duplicates: 0
    changed: 0
    restored: 0
    removed: 0
  post_state:
    runs: 23
    events: 323
    checkpoints: 9
    current_entities: 278
    projection_scopes: 9
    scope_commits: 16
    stale_scopes: 0
    active_locks: 0
    replay_matched: true
    replay_digest: a7f22473f3c055c660016a2a503028fae2d644e606973bfffe655d3d62847c19
    parent_mode: halt
    parent_network: false

pages_live_proof:
  pre_state:
    runs: 23
    events: 323
    checkpoints: 9
    current_entities: 278
    projection_scopes: 9
    scope_commits: 16
    replay_digest: a7f22473f3c055c660016a2a503028fae2d644e606973bfffe655d3d62847c19
  result:
    status: verified
    inserted: 0
    duplicates: 0
    changed: 0
    restored: 0
    removed: 0
    interpretation: verified_empty
  post_state:
    runs: 24
    events: 323
    checkpoints: 10
    current_entities: 278
    projection_scopes: 10
    scope_commits: 17
    stale_scopes: 0
    active_locks: 0
    replay_matched: true
    replay_digest: 244d86bf4afc3ac94eaa08c401ef0f5b419ed4cac0e4ceb9afb0ff213841957a
    parent_mode: halt
    parent_network: false
  interpretation:
    - Verified empty is provider-backed knowledge, not absence inferred from an uninitialized source.
    - Empty authoritative scopes advance checkpoint/scope-commit history without inventing observations or current entities.

calendar_state:
  google_calendar_package: Windows-verified offline
  jarvis_local_oauth: not_started
  jarvis_local_calendar_world_state: not_connected
  provider_reality_checks: bounded read-only assistant-side checks only
  calendar_role_policy: timetable/primary schedule; deadline/holiday/unknown-secondary reference-only by default
  zero_duration_events: valid point-in-time references that never block time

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

research_branch:
  branch: research/expansion
  latest_known_package: Moodle remaining-surface R&D audit
  important_findings:
    - Wiki bundle has semantic provider-write risk through cached-content refresh and should not be integrated wholesale.
    - Glossary, Choice, Feedback structure, H5P discovery, SCORM structure, Database schema and course competencies were identified as safe-read candidates pending main-branch review.
    - Lesson and Workshop require strict parameter contracts.
  merge_policy: Main chat reviews and integrates; research branch never merges itself into main.

verification_policy:
  - No external writes without explicit user approval.
  - Discovery does not authorize execution.
  - Every new Moodle Maximum-Context surface receives its own semantic side-effect audit and separate runtime proof.
  - Provider permission failure is not verified empty.
  - Unknown is never converted to empty.
  - Replays must match after every authoritative refresh.
  - Parent process returns to halt/network=false after every live read.
  - Existing production automations remain untouched during shadow development.

next:
  - Perform a separate read-only live proof for `urls` only.
  - If successful, continue one surface at a time: Labels -> Books.
  - Inspect material facts and build course-centric content correlation only after individual surfaces are runtime-proven.
  - Review the research/expansion audit package as input for the next Moodle wave; do not bulk-allowlist it.
  - Continue separate Moodle Calendar semantic side-effect audit.
  - Later bootstrap Google Calendar local read-only connection and import manual ATDS/ISDB commitments through their explicit gates.
  - Build the first live Teams read path only after Windows fixture hardening and source-health semantics are in place.

do_not_repeat:
  - Do not retry runtime-denied grades without changed capability evidence.
  - Do not use forum reply API while its read call can mutate unread state.
  - Do not interpret incremental update omission as deletion.
  - Do not hide Moodle missingcallback coverage gaps.
  - Do not use firstSeen as provider change time for untimed updates.
  - Do not treat assistant-side Calendar reality checks as Jarvis-local ingestion.
  - Do not treat Moodle-deadline calendar entries as blanket busy time.
  - Do not treat Teams mail/notifications/UI individually as complete coverage.
  - Do not silently resolve critical cross-source disagreements.
```
