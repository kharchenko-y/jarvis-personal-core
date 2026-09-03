# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-03T23:02:57+03:00
phase: Phase 2 state foundation
status: assignment_world_state_verified

confirmed_facts:
  - Architecture v1 and its modular, local-first direction were accepted by the user.
  - The original VU Moodle Connector archive is internally version 0.1.12.
  - Archive SHA-256 is d2a8c1ad0cccb7325d378107bebaa087aad70f371c9f97dfe3c21a549d5c4f46.
  - Repository is MarilynMonroe11/jarvis-personal-core, private, with main as the default branch.
  - Annotated Phase 1 tags are published and remotely verified.
  - Windows production-development checkout is C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint.
  - Windows environment verified with PowerShell 7.6.5, Node.js v24.18.0, npm via npm.cmd and Git 2.55.0.windows.3.
  - Jarvis Core uses Node built-in SQLite in WAL mode and remains local-first.
  - Jarvis starts in halt mode and v1 exposes no external write operation mode.
  - Live network reads require both read_only mode and explicit JARVIS_ALLOW_NETWORK=true.
  - Core defaults the Moodle origin to https://emokymai.vu.lt when VU_MOODLE_BASE_URL is absent, matching the audited connector.
  - Relative JARVIS_DB_PATH values resolve against the repository root so root and npm-workspace CLIs address the same database.
  - Moodle, email, calendar and other user-account integrations remain read-only unless the user separately approves a write action.
  - Existing production Moodle configuration and production automations remain unchanged by Core development.

completed:
  - Preserved and tagged the audited Moodle connector baseline.
  - Implemented fail-closed configuration, redacted logs, SQLite run journal, checkpoints and ingestion locks.
  - Implemented atomic complete-scope ingestion, content-addressed deduplication and read-only Moodle active-course adapter.
  - Verified fail-closed halt behavior on Windows with no connector execution.
  - Performed controlled live read-only course ingestion against the real VU Moodle account: 7 active courses.
  - Proved live course idempotency: immediate identical read inserted 0 and reported 7 duplicates while event count remained 7.
  - Added and live-verified the safe VU Moodle origin fallback for the existing production .env.
  - Added schema migration v2 with generic current_entity and projection_scope tables.
  - Current projection is updated only by a complete authoritative scope commit.
  - Complete-scope changes record observed, changed, removed and restored transitions while preserving historical observation events.
  - Failed or incomplete refreshes preserve last-known current entities and mark an existing projection scope stale.
  - A migrated v1 database does not invent current state; projection remains uninitialized until a fresh complete read.
  - Added offline current:moodle:courses CLI that imports no Moodle client and reports networkUsed=false.
  - Discovered and fixed an integration bug where relative JARVIS_DB_PATH resolved differently under direct-node and npm-workspace execution.
  - Added regression coverage for stable database paths across working directories.
  - World State Windows checkpoint passed 64 tests: VU Moodle Connector 46/46 and Jarvis Core 18/18.
  - In halt mode with JARVIS_ALLOW_NETWORK=false, offline World State returned all 7 active Moodle courses with projection status verified and networkUsed=false.
  - Added bounded read-only active-assignment adapter using core_enrol_get_users_courses plus mod_assign_get_assignments.
  - Assignment scope includes assignments only from active courses and excludes assignments already closed by cutoff.
  - Added offline current:moodle:assignments query with deadline-oriented summary and deterministic ordering.
  - Assignment fixture verification increased the complete Windows suite to 66 passing tests: VU Moodle Connector 46/46 and Jarvis Core 20/20.
  - First controlled live assignment read inserted 35 active assignments into the same local World State database.
  - Immediate second live assignment read proved idempotency: inserted 0, duplicates 35, changed 0, restored 0 and removed 0.
  - Combined database after the live assignment checkpoint reported integrity ok, runs 4, events 42, checkpoints 2, currentEntities 42, projectionScopes 2, staleProjectionScopes 0 and activeLocks 0.
  - After returning Core to halt, offline assignment state remained available with projection status verified and networkUsed=false.
  - Offline assignment summary from the verified live projection: total 35, overdue open 0, due within 24 hours 0, upcoming 26, not open yet 1 and 8 records originally classified as no due date.
  - Live data exposed a deadline-semantics issue: several Mobile Applications soft-deadline assignments have no due field but do have a cutoff field.
  - Core now treats due as the primary effective deadline and cutoff as the effective deadline when due is absent; output includes deadlineKind and effectiveDeadline.
  - Added regression tests for due, cutoff-only soft deadlines, overdue cutoff, no-deadline and future-open timing semantics.
  - Live data also exposed at least one source inconsistency candidate: an assignment title says 21st of December while Moodle's structured due field is 21 September; Core preserves the provider field and must not silently guess a correction.
  - Git working tree remained clean after the verified live assignment checkpoint.

in_progress:
  item: Verify the effective-deadline semantic fix on Windows, then add submission-state awareness so Jarvis can distinguish assigned work from work already submitted.
  last_verified_result: Jarvis can answer 7 current courses and 35 current assignments from local memory while halted and with network disabled.

pending:
  - Run the Windows verification suite after the effective-deadline fix and inspect the existing assignment projection offline without another Moodle call.
  - Add source-conflict candidate detection for strong contradictions between provider structured fields and human-readable assignment titles, without auto-correcting provider facts.
  - Add bounded read-only submission-state ingestion using mod_assign_get_submission_status with conservative call limits/concurrency.
  - Reconcile assignment projection with provider-recorded submission state so completed work is not presented as outstanding merely because its deadline is future.
  - Add source capability snapshots and backup/restore verification before broader academic expansion.
  - Expand later to quizzes, course changes and Moodle calendar events.
  - Run the academic Core in shadow mode before replacing any established report.

blocked: []

next_exact_action: Pull the effective-deadline fix on Windows, run the full verification suite, then query current:moodle:assignments offline to confirm cutoff-only soft deadlines are now categorized by their effective cutoff deadline without a new Moodle read.

do_not_repeat:
  - Do not modify or move the preserved annotated Phase 1 tags.
  - Do not enable any Moodle, email, calendar or other external write action without separate user approval.
  - Do not force-push or rewrite repository history as part of ordinary development.
  - Do not replace existing production automations before shadow comparison.
  - Do not begin World Awareness or Jarvis Lab before the Core academic state foundation is proven.
```
