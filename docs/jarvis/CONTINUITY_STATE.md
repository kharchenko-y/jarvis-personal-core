# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-03T22:31:00+03:00
phase: Phase 1 foundation
status: windows_checkpoint_verified

confirmed_facts:
  - Architecture v1 and its modular, local-first direction were accepted by the user.
  - The original VU Moodle Connector archive is internally version 0.1.12.
  - Archive SHA-256 is d2a8c1ad0cccb7325d378107bebaa087aad70f371c9f97dfe3c21a549d5c4f46.
  - The audited connector source is preserved under vu-moodle-connector without logic changes.
  - Repository is MarilynMonroe11/jarvis-personal-core, private, with main as the default branch.
  - Current verified main HEAD is 07ca87466f528848e16084d81e0cebe759cc9827.
  - Annotated tag connector-v0.1.12-audited is published and resolves to commit 68a509d12fcc1c29032acdae60cc6aecc650cdd1.
  - Annotated tag phase1-core-v0.1.0 is published and resolves to commit 891e7f3cabcccdbb0f5c4db845e7a489641ddd95.
  - Annotated tag phase1-checkpoint-2026-09-03 is published and resolves to commit 26aee831af112ccba3d087164057df40c62a393e.
  - Windows production-development checkout is C:\\Users\\Yaroslav\\Downloads\\Jarvis-Phase1\\Jarvis_Phase1_Checkpoint.
  - Windows environment verified with PowerShell 7.6.5, Node.js v24.18.0, npm via npm.cmd and Git 2.55.0.windows.3.
  - Jarvis Core uses Node built-in SQLite, WAL, migrations and no new runtime dependency.
  - Jarvis starts in halt mode and v1 exposes no write operation mode.
  - Live network reads require both read_only mode and explicit JARVIS_ALLOW_NETWORK=true.
  - Moodle, email, calendar and other user-account integrations remain read-only unless the user separately approves a write action.
  - The 05:30 morning automation remains unchanged by Core.
  - Production Moodle configuration and existing production automations have not been modified by this checkpoint work.

completed:
  - Preserved and tagged the audited connector baseline.
  - Added the accepted architecture documents and evolvability ADR.
  - Added jarvis-core beside the connector.
  - Implemented fail-closed configuration and structured redacted logging.
  - Implemented SQLite tables for automation runs, observation events, checkpoints and ingestion locks.
  - Implemented atomic complete-scope ingestion and content-addressed deduplication.
  - Implemented a read-only active Moodle courses adapter and CLI.
  - Reconciled the Windows connector and merged platform-safe pathToFileURL entrypoint detection.
  - Preserved the correct ellipsis character and added a regression test.
  - Added root .gitattributes with LF normalization for cross-platform reproducibility.
  - Fixed plugin validation to recognize an exact .env ignore entry with LF or CRLF.
  - Audited Git history without finding real secrets; .env.example detections are safe replace-with-* templates and real .env files are ignored.
  - Verified the complete Windows workspace with npm.cmd run verify: 57 passed, 0 failed.
  - Verification split: VU Moodle Connector 46 passed; Jarvis Core 11 passed.
  - Verified the Windows Git working tree clean and main synchronized with origin/main before the documentation update.
  - Published and remotely verified all three Phase 1 annotated tags.
  - Executed the first local Core smoke test with JARVIS_OPERATION_MODE=halt and JARVIS_ALLOW_NETWORK=false.
  - Halt smoke result: blocked with safe_mode_halt, inserted 0, duplicates 0.
  - Halt smoke database: integrity ok, schema version 1, runs 1, events 0, checkpoints 0, active locks 0.
  - Halt smoke left the Git working tree clean and did not create any Moodle observation event or checkpoint.

in_progress:
  item: Prepare the first controlled live read-only Moodle ingestion through Jarvis Core.
  last_verified_result: Fail-closed halt smoke passed on Windows with zero Moodle events and zero checkpoints.

pending:
  - Synchronize this documentation commit into the Windows checkout.
  - Perform one explicit read-only active-course ingestion into a dedicated local smoke database.
  - Inspect Core status and the local SQLite journal without printing unnecessary Moodle payloads.
  - Repeat the same unchanged read to verify idempotency against the live source.
  - Return Core to halt after the read-only smoke test.
  - Add projection/current-state tables only after the live read-only slice is verified.
  - Run the academic Core in shadow mode before replacing any established report.

blocked: []

next_exact_action: Synchronize the Windows checkout, then run one isolated read-only active-course ingestion with explicit network opt-in and inspect only Core status/counters.

do_not_repeat:
  - Do not modify or move the preserved annotated tags.
  - Do not enable any Moodle, email, calendar or other external write action without separate user approval.
  - Do not force-push or rewrite repository history as part of ordinary development.
  - Do not replace existing production automations before shadow comparison.
  - Do not begin World Awareness or Jarvis Lab before the Core state foundation and first live read-only slice are proven.
```
