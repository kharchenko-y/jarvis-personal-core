# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-03T23:03:00+03:00
phase: Phase 2 state foundation
status: offline_world_state_verified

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
  - Proved live idempotency: immediate identical read inserted 0 and reported 7 duplicates while event count remained 7.
  - Added and live-verified the safe VU Moodle origin fallback for the existing production .env.
  - Added schema migration v2 with generic current_entity and projection_scope tables.
  - Current projection is updated only by a complete authoritative scope commit.
  - Complete-scope changes record observed, changed, removed and restored transitions while preserving historical observation events.
  - Failed or incomplete refreshes preserve last-known current entities and mark an existing projection scope stale.
  - A migrated v1 database does not invent current state; projection remains uninitialized until a fresh complete read.
  - Added offline current:moodle:courses CLI that imports no Moodle client and reports networkUsed=false.
  - Discovered an integration bug where relative JARVIS_DB_PATH resolved differently under direct-node and npm-workspace execution.
  - Fixed relative database path resolution to use a stable repository root and added regression coverage for cross-working-directory execution.
  - Final Windows verification after the path fix passed 64 tests: VU Moodle Connector 46/46 and Jarvis Core 18/18.
  - Existing live smoke database reports schemaVersion 2, integrity ok, runs 2, events 7, checkpoints 1, currentEntities 7, projectionScopes 1, staleProjectionScopes 0 and activeLocks 0.
  - In halt mode with JARVIS_ALLOW_NETWORK=false, offline World State successfully returned all 7 active Moodle courses with projection status verified and networkUsed=false.
  - Git working tree remained clean after the verified World State checkpoint.

in_progress:
  item: Expand the academic World State from courses to assignment/deadline observations while preserving the same read-only and offline-query boundary.
  last_verified_result: Jarvis can answer the current 7-course Moodle state from local memory while halted and with network disabled.

pending:
  - Add a bounded read-only active-assignment adapter using the audited Moodle function mod_assign_get_assignments.
  - Normalize assignment provider IDs, course IDs, instructions, submission-open time, due time, cutoff time, modified time and attachment metadata.
  - Add complete-scope assignment ingestion with current projection and the existing stale/absence semantics.
  - Add an offline current:moodle:assignments command ordered by deadline.
  - Verify assignment ingestion against fixtures before any live read.
  - Perform one controlled live read-only assignment refresh and then prove offline deadline state in halt mode.
  - Add source capability snapshots and backup/restore verification before broader academic expansion.
  - Expand later to quizzes, submission status, course changes and calendar events.
  - Run the academic Core in shadow mode before replacing any established report.

blocked: []

next_exact_action: Implement and fixture-test the read-only assignment/deadline projection and offline assignment query, then run one bounded Windows live-read checkpoint.

do_not_repeat:
  - Do not modify or move the preserved annotated Phase 1 tags.
  - Do not enable any Moodle, email, calendar or other external write action without separate user approval.
  - Do not force-push or rewrite repository history as part of ordinary development.
  - Do not replace existing production automations before shadow comparison.
  - Do not begin World Awareness or Jarvis Lab before the Core academic state foundation is proven.
```
