# Jarvis — Continuity State

```yaml
project: Jarvis
updated_at: 2026-09-04
phase: Phase 3 academic shadow operation / maximum-context expansion
status: maximum_context_slice_verified_moodle_discovery_ready

verified_environment:
  repository: MarilynMonroe11/jarvis-personal-core
  branch: main
  windows_path: C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint
  node: 24.18.0
  powershell: 7.6.5
  connector: VU Moodle 0.1.12 audited read-only

verified_state:
  checkpoint_commit: dc611f9bd216638f2d5e94a9088dcf6422d28f20
  tests_total: 391
  connector_tests: 53
  core_tests: 338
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
  first_live_shadow_material_changes: 6
  first_live_shadow_new_entities: 4
  first_live_shadow_changed_entities: 2
  first_live_shadow_removed_entities: 0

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
  - The specific audited Moodle calendar function core_calendar_get_calendar_upcoming is unavailable to the current token; this does not prove all Moodle Calendar read surfaces are unavailable.
  - Assignment 3056 remains a surfaced provider conflict: title says 21 December while structured due says 21 September 2026.
  - Native SQLite verified backup/restore is proven.
  - Schema v3 deterministic replay/rebuild is proven on Windows and remains replay-consistent after live shadow ingestion.
  - academic-v1 freshness is proven offline with no World State mutation.
  - Freshness age comes from the last successful checkpoint, not a later failed-refresh timestamp.
  - Phase 3 dry-run Moodle shadow refresh planner is Windows-verified.
  - Shadow evidence snapshot is Windows-verified with replayMatched=true.
  - Morning Shadow text view is Windows-verified; actionRequired remains 35 and limitations are explicit.
  - Shadow evaluator, semantic/evidence fingerprints, delivery gate and shadow run-record contracts are fixture-verified.
  - Academic email commitment normalizer is fixture-verified with source evidence validation and body non-retention.
  - Assignment refresh is local-first and no longer rereads Moodle courses during the assignment source step.
  - Assignment refresh capability-gates assignments and submission refresh capability-gates assignment_status.
  - The first explicit read-only Moodle shadow runner execution is Windows-verified: 6 source refreshes verified, 2 fresh sources skipped, 1 replan after assignments, 0 failures/blocks, evaluator hard-pass, no external write authorization, final freshness=fresh, replayMatched=true.
  - The first live Moodle shadow run changed the World State digest from 43fa99... to 4d959c... because provider facts actually changed; replay rebuilt the new 8-scope / 231-entity state exactly.
  - Shadow change counters, local audit support and the offline source-run inspector are Windows-verified.
  - Offline inspection proved the first live shadow run had exactly 2 changed assignments + 4 new course-update facts, while submissions/completion were duplicate-only and quizzes/announcements remained verified empty; this exactly explains +6 observation events and +4 current entities.
  - Google Calendar contracts, GET-only transport, exact calendar.readonly OAuth bootstrap, token refresh single-flight, registry/occurrence ingestion, calendar-v1 freshness, calendar-role-v1, race-guarded Calendar shadow planning and cross-source Morning Shadow v3 are Windows-verified on fixtures/offline.
  - Calendar remains not_connected in real Jarvis World State; offline plan correctly reports two uninitialized sources and performs no network access or DB mutation.
  - Local manual commitments source, read model and Morning Shadow sections are Windows-verified; real manual source remains uninitialized rather than fabricated empty.
  - email-notice-v1 is Windows-verified on fixtures; email content is untrusted data with no instruction authority.
  - Cross-source Morning Shadow v3 keeps Moodle workload, Calendar schedule/reference and manual commitments semantically independent.
  - CONTEXT_FUSION.md establishes the project direction: maximize useful read-only context, preserve provenance/freshness/uncertainty, correlate deeply, and keep writes narrow.
  - TEAMS_INTEGRATION.md and TEAMS_RELIABILITY.md define a multipath Teams strategy with fail-loud source health rather than assuming any one fallback is complete.
  - Maximum-Context slice is Windows-verified at dc611f9: 53 Connector + 338 Core = 391/391 tests, replay digest byte-identical before/after, all DB counters unchanged, Core halt/network=false and Git clean.
  - Moodle maximum-context candidate catalog currently defines 18 discoverable-but-not-authorized read surfaces. Every candidate remained connectorAuthorization=not_allowlisted and runtimeStatus=untried at the verified offline checkpoint.
  - Old source_capabilities snapshot is correctly treated as predating maximum-context discovery: all 18 new candidate surfaces remain unknown rather than being misreported absent.
  - Teams signal-v1, teams-coverage-v1, course correlation graph v1 and critical academic conflict v1 are fixture-verified on Windows.
  - Teams multipath coverage does not permit a no-new-messages claim unless a relevant scope has an authoritative complete read path.
  - Critical conflict v1 treats earlier exam/resit/deadline moves and cancellations as fail-loud signals and never auto-resolves provider disagreement.

current_work:
  goal: Refresh the existing Moodle source_capabilities scope through the already audited core_webservice_get_site_info function so Jarvis can discover which of the 18 maximum-context candidate surfaces the VU token advertises, without invoking any new candidate function.
  principles:
    - Read broadly, correlate deeply, write narrowly.
    - Every source receives an explicit capability inventory rather than a single narrow adapter.
    - Discovery does not authorize execution.
    - Candidate -> advertised -> audited/allowlisted -> runtime_verified are separate stages.
    - Provider facts remain separate from derived relationships and conflicts.
    - Unknown is never converted to empty; degraded coverage must be visible.
    - Critical changes such as earlier exams, moved deadlines, cancellations and room changes must fail loud when evidence conflicts or source coverage is incomplete.
  moodle_maximum_context_state:
    - Candidate catalog contains 18 surfaces spanning communication, schedule, course content, interactive content and competencies.
    - Highest-priority candidates include forum_replies, calendar_action_events, calendar_upcoming_view, resource_files, pages, urls, labels and books.
    - No candidate function is currently in READ_ONLY_FUNCTIONS merely because it appears in the catalog.
    - A fresh site-info capability snapshot is required before interpreting provider advertisement status for these candidates.
  google_calendar_state:
    - Full Calendar package is Windows-verified offline.
    - No Jarvis-local Google OAuth/bootstrap or Calendar World State ingestion has been performed yet.
    - Separate bounded provider-reality reads through the assistant established primary, holiday, VU timetable and Moodle-deadline calendar categories, including real zero-duration deadline points.
    - No Google Calendar write occurred.
  manual_state:
    - Manual commitments implementation is verified.
    - Real manual commitments have not yet been imported into the primary smoke DB; current status is uninitialized by design.
  teams_state:
    - Direct VU Teams/Outlook integration is constrained by tenant/admin policy.
    - Target is multipath coverage: Teams UI shadow reader, Windows notifications, Teams missed-activity mail through the existing VU Outlook -> Gmail forwarding path, synchronized SharePoint/OneDrive files, and direct Graph/RSC only where tenant policy permits.
    - teams-signal-v1 and teams-coverage-v1 are verified contracts; no live Teams ingestion exists yet.
    - No fallback channel may be treated as complete; each path must expose heartbeat/freshness/coverage.
  correlation_state:
    - context-correlation v1 supports only manual_confirmed and exact_normalized_name links; fuzzy name similarity remains unlinked/review-required.
    - critical-academic-conflicts v1 is fixture-verified and never authorizes automatic conflict resolution.
  verification_policy:
    - Keep all external writes disabled unless separately authorized.
    - The upcoming Moodle discovery refresh may call only the already audited source-capability path; it must not invoke any newly discovered candidate function.
    - Existing Moodle shadow runner remains the verified provider execution path.
    - Do not replace existing production automations during shadow development.

next:
  - Perform one explicit read-only source_capabilities refresh using only core_webservice_get_site_info and inspect candidateReadSurfaces.
  - Classify advertised candidates by value/risk and audit the highest-value functions before any allowlist expansion.
  - Prefer forum replies, alternative calendar reads and course-resource/content surfaces when advertised.
  - Build the first real Teams read path only after its local Windows boundary is fixture-hardened; keep multipath coverage semantics.
  - Continue course-centric correlation graph contracts and wire verified source facts only after ingestion paths exist.
  - Separately bootstrap Google Calendar read-only and ingest registry/occurrences after the Moodle discovery checkpoint.
  - Import manually confirmed ATDS/ISDB resits as local commitments through the explicit --apply-local gate.
  - Observe a later Moodle shadow run after TTL expiry.

blocked:
  - vu_moodle/upcoming audited endpoint: core_calendar_get_calendar_upcoming is not advertised; alternative calendar candidates are not yet discovered on a fresh snapshot.
  - vu_moodle/active_grade_items: real provider call returned nopermissions.
  - VU Microsoft tenant may require admin approval for direct Teams/Outlook Graph access; maximum-context design must not depend on that single path.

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
  - Do not treat assistant-side provider reality checks as Jarvis-local Calendar ingestion.
  - Do not treat the Moodle-deadline Google calendar as assignment authority or blanket busy time.
  - Do not treat Teams notifications, mail summaries or UI scraping individually as complete Teams coverage.
  - Do not silently choose one provider when critical cross-source facts disagree.
  - Do not equate an advertised Moodle candidate function with audited or runtime-verified permission.
```
