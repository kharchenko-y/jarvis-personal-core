# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-03T23:27:00+03:00
phase: Phase 2 state foundation
status: backup_restore_verified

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
  - In halt mode with JARVIS_ALLOW_NETWORK=false, offline World State returns all 7 active Moodle courses with projection status verified and networkUsed=false.
  - Added bounded read-only active-assignment adapter using core_enrol_get_users_courses plus mod_assign_get_assignments.
  - Assignment scope includes assignments only from active courses and excludes assignments already closed by cutoff.
  - Added offline current:moodle:assignments query with deterministic deadline ordering.
  - First controlled live assignment read inserted 35 active assignments into the same local World State database.
  - Immediate second live assignment read proved idempotency: inserted 0, duplicates 35, changed 0, restored 0 and removed 0.
  - Assignment projection remains available offline in halt mode with network disabled.
  - Live data exposed cutoff-only Mobile Applications soft deadlines; Core now uses due as primary deadline and cutoff as fallback effective deadline.
  - Effective-deadline output explicitly records deadlineKind and effectiveDeadline.
  - Personal Moodle extension due dates override normal due/cutoff only in planning views without changing provider facts.
  - Effective-deadline Windows verification confirmed all six observed soft-deadline labs are ordered by cutoff instead of being reported as no-deadline work.
  - Effective-deadline summary over the live 35-assignment projection is total 35, upcoming 32, not open yet 1 and only 2 truly without due/cutoff.
  - Added bounded read-only assignment submission-state ingestion using mod_assign_get_submission_status with a maximum scope of 50 and concurrency 3.
  - Submission-state storage intentionally excludes submission plugin bodies and other heavy response contents.
  - Added tri-state provider semantics so absent booleans such as graded remain unknown instead of being silently coerced to false.
  - Added offline current:moodle:submissions and deterministic current:moodle:work derived views.
  - First live submission-state integration exposed a parser mismatch: Moodle returns the status under lastattempt rather than a top-level status object.
  - The first mismatched parser run safely preserved 35 unknown states rather than inventing submission facts.
  - Parser was corrected against Moodle's real lastattempt response structure and unknown response shapes now fail closed.
  - Windows verification after the parser correction passed 87 tests: VU Moodle Connector 46/46 and Jarvis Core 41/41.
  - Corrected live submission refresh inserted 35 immutable change events and reported changed 35, replacing all 35 current unknown states without increasing current entity count.
  - Verified submission projection reports total 35, notSubmitted 35, draft 0, reopened 0, submitted 0, graded 0 and unknown 0.
  - Offline current:moodle:work in halt mode reports freshness verified, totalAssignments 35, actionRequired 35, studentComplete 0, manualCheck 0 and unknown 0.
  - Current live World State database reports integrity ok, schemaVersion 2, runs 6, events 112, checkpoints 3, currentEntities 77, projectionScopes 3, staleProjectionScopes 0 and activeLocks 0.
  - Immutable history retains both the original unknown submission observations and corrected change observations while current state remains compact at 77 entities.
  - Added conservative title-vs-structured deadline conflict detection that never mutates provider facts.
  - Live World State contains exactly one high-confidence source-conflict candidate: assignment 3056 says 21st of December in its title while structured Moodle due is 21 September 2026; providerFactPreserved is true.
  - Added a WAL-safe verified SQLite backup using Node's native SQLite backup API rather than copying only the main database file.
  - Backup refuses source=target, silent overwrite and active ingestion locks; failed verification removes an incomplete target.
  - Backup verification checks integrity and compares schemaVersion, runs, events, checkpoints, currentEntities, projectionScopes, staleProjectionScopes and activeLocks.
  - Windows backup/restore checkpoint passed 95 tests: VU Moodle Connector 46/46 and Jarvis Core 49/49.
  - Verified snapshot world-state-2026-09-03.sqlite contains the same 6 runs, 112 events, 3 checkpoints, 77 current entities, 3 projection scopes, 0 stale scopes and 0 active locks as the source.
  - The restored snapshot was opened as JARVIS_DB_PATH while Core remained in halt mode with network disabled; current:moodle:work reproduced freshness verified and the same 35 action-required assignments.
  - After restore verification, JARVIS_DB_PATH was returned to the original smoke-fallback.sqlite and the original database remained integrity ok.
  - Git working tree remained clean after the backup/restore checkpoint.

in_progress:
  item: Add a source capability snapshot so later academic adapters can fail closed before invoking Moodle functions that are unavailable to the token.
  last_verified_result: The complete 77-entity academic World State can be backed up, restored and queried offline with identical verified projections and no Moodle access.

pending:
  - Add a narrow read-only Moodle capability adapter based on core_webservice_get_site_info and the connector's capability requirements.
  - Persist a provider-advertised function/capability snapshot without storing the Moodle token.
  - Add an offline current:moodle:capabilities view and explicit available/unavailable/unknown semantics.
  - Use the capability snapshot as a precondition before expanding to quizzes, course changes, grades and Moodle calendar events.
  - Add a compact academic brief derived from verified local projections after enough source scopes are proven.
  - Run the academic Core in shadow mode before replacing any established report.

blocked: []

next_exact_action: Implement and fixture-test the read-only source capability snapshot, then run one bounded site-info live read to record which audited Moodle functions are actually advertised to the current token.

do_not_repeat:
  - Do not modify or move the preserved annotated Phase 1 tags.
  - Do not enable any Moodle, email, calendar or other external write action without separate user approval.
  - Do not force-push or rewrite repository history as part of ordinary development.
  - Do not replace existing production automations before shadow comparison.
  - Do not begin World Awareness or Jarvis Lab before the Core academic state foundation is proven.
```
