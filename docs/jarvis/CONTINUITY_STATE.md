# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-03T22:47:00+03:00
phase: Phase 2 state foundation
status: live_read_only_slice_verified

confirmed_facts:
  - Architecture v1 and its modular, local-first direction were accepted by the user.
  - The original VU Moodle Connector archive is internally version 0.1.12.
  - Archive SHA-256 is d2a8c1ad0cccb7325d378107bebaa087aad70f371c9f97dfe3c21a549d5c4f46.
  - The audited connector source is preserved under vu-moodle-connector without logic changes.
  - Repository is MarilynMonroe11/jarvis-personal-core, private, with main as the default branch.
  - Annotated tag connector-v0.1.12-audited is published and resolves to commit 68a509d12fcc1c29032acdae60cc6aecc650cdd1.
  - Annotated tag phase1-core-v0.1.0 is published and resolves to commit 891e7f3cabcccdbb0f5c4db845e7a489641ddd95.
  - Annotated tag phase1-checkpoint-2026-09-03 is published and resolves to commit 26aee831af112ccba3d087164057df40c62a393e.
  - Windows production-development checkout is C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint.
  - Windows environment verified with PowerShell 7.6.5, Node.js v24.18.0, npm via npm.cmd and Git 2.55.0.windows.3.
  - Jarvis Core uses Node built-in SQLite, WAL, migrations and no new runtime dependency.
  - Jarvis starts in halt mode and v1 exposes no write operation mode.
  - Live network reads require both read_only mode and explicit JARVIS_ALLOW_NETWORK=true.
  - Core defaults the Moodle origin to https://emokymai.vu.lt when VU_MOODLE_BASE_URL is absent, matching the audited connector behavior.
  - Moodle, email, calendar and other user-account integrations remain read-only unless the user separately approves a write action.
  - The 05:30 morning automation remains unchanged by Core.
  - Production Moodle configuration and existing production automations have not been modified by Core development.

completed:
  - Preserved and tagged the audited connector baseline.
  - Added the accepted architecture documents and evolvability ADR.
  - Added jarvis-core beside the connector.
  - Implemented fail-closed configuration and structured redacted logging.
  - Implemented SQLite tables for automation runs, observation events, checkpoints and ingestion locks.
  - Implemented atomic complete-scope ingestion and content-addressed deduplication.
  - Implemented a read-only active Moodle courses adapter and CLI.
  - Reconciled the Windows connector and merged platform-safe pathToFileURL entrypoint detection.
  - Added root .gitattributes with LF normalization for cross-platform reproducibility.
  - Fixed plugin validation to recognize an exact .env ignore entry with LF or CRLF.
  - Audited Git history without finding real secrets; .env.example detections are safe replace-with-* templates and real .env files are ignored.
  - Published and remotely verified all three Phase 1 annotated tags.
  - Verified fail-closed halt behavior on Windows: safe_mode_halt, zero inserted events, zero checkpoints and zero connector execution.
  - Performed the first controlled live read-only Moodle active-course ingestion through Core.
  - First live read inserted 7 active courses into a dedicated local SQLite smoke database.
  - Repeated the same live read immediately: inserted 0, duplicates 7, total events remained 7 and checkpoint count remained 1.
  - Live idempotency database reported integrity ok and zero active locks.
  - Returned Core to halt after live reads; Git working tree remained clean.
  - Found a compatibility gap where Core required VU_MOODLE_BASE_URL even though the audited connector defaults to the VU origin.
  - Added the same safe VU Moodle origin fallback to Core plus an explicit override regression test.
  - Re-verified the complete Windows workspace after the fallback fix: 58 passed, 0 failed.
  - Verification split after fallback fix: VU Moodle Connector 46 passed; Jarvis Core 12 passed.
  - Proved the fallback against live Moodle with VU_MOODLE_BASE_URL removed from the process environment: 7 courses inserted, integrity ok, one checkpoint, zero locks.
  - Returned Core to halt after the fallback live test and left the Git working tree clean.

in_progress:
  item: Add a deterministic current-entity projection so Jarvis can answer current state from local memory without another Moodle call.
  last_verified_result: Live read-only Core slice and Moodle-origin fallback both verified on Windows against 7 active courses.

pending:
  - Add a versioned current_entity projection migration.
  - Update the projection atomically only after a complete source scope is committed.
  - Preserve historical observation events while marking entities absent from a later complete scope inactive.
  - Ensure failed or incomplete reads leave last-known current state untouched.
  - Add a local current-state CLI that performs no network access.
  - Verify migration, projection, disappearance and partial-failure semantics on Windows.
  - Exercise current-state output against the existing 7-course smoke database without contacting Moodle.
  - Add backup/restore verification after the projection slice.
  - Expand the academic slice to assignments, quizzes, changes and calendar only after current-state semantics are proven.
  - Run the academic Core in shadow mode before replacing any established report.

blocked: []

next_exact_action: Implement and test the version-2 current_entity projection and an offline current-state command, then migrate the existing live smoke database and confirm it can report the seven active courses without a network read.

do_not_repeat:
  - Do not modify or move the preserved annotated tags.
  - Do not enable any Moodle, email, calendar or other external write action without separate user approval.
  - Do not force-push or rewrite repository history as part of ordinary development.
  - Do not replace existing production automations before shadow comparison.
  - Do not begin World Awareness or Jarvis Lab before the Core state foundation is proven.
```
