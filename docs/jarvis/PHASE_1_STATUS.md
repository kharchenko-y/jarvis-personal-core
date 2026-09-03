# Phase 1 Status

Status: first Jarvis Core vertical slice is implemented and verified on the Windows production-development checkout.

## Included

- preserved audited VU Moodle Connector baseline and published annotated tags;
- workspace boundary between `vu-moodle-connector` and `jarvis-core`;
- fail-closed configuration (`halt` by default, read-only only in v1);
- second explicit network opt-in for live connector calls;
- SQLite WAL schema for runs, observation events, checkpoints and ingestion locks;
- atomic complete-scope commit and checkpoint update;
- content-addressed idempotency and evidence records;
- structured redacted logs and run IDs;
- Moodle active-course adapter and CLI;
- privacy-preserving Core status command;
- tests for halt mode, duplicate reads, changed state, partial failure and redaction;
- one root verification command.

## Verification evidence

- Windows checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`.
- Current verified pre-documentation checkpoint HEAD: `07ca87466f528848e16084d81e0cebe759cc9827`.
- VU Moodle Connector: 46 passed, 0 failed.
- Jarvis Core: 11 passed, 0 failed.
- Complete workspace verification: 57 passed, 0 failed.
- Windows toolchain verified: PowerShell 7.6.5, Node.js v24.18.0 and Git 2.55.0.windows.3.
- Git history audit found no real credentials; `.env.example` values are safe placeholders and real `.env` files are ignored.
- Published tags were remotely resolved and verified:
  - `connector-v0.1.12-audited` -> `68a509d12fcc1c29032acdae60cc6aecc650cdd1`;
  - `phase1-core-v0.1.0` -> `891e7f3cabcccdbb0f5c4db845e7a489641ddd95`;
  - `phase1-checkpoint-2026-09-03` -> `26aee831af112ccba3d087164057df40c62a393e`.
- First local Core smoke test explicitly used `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`.
- Halt smoke produced a `blocked` run with `safe_mode_halt`, `inserted=0` and `duplicates=0`.
- Smoke database reported integrity `ok`, schema version 1, one blocked run, zero events, zero checkpoints and zero active locks.
- The halt smoke left the Git working tree clean and did not invoke a live Moodle read.

## External-system safety boundary

Jarvis development code and private GitHub repository may evolve independently as part of normal development. Moodle, Gmail, Calendar and other services used in the user's name remain read-only by default. Any external write, submission, message, calendar mutation or comparable action requires separate user approval.

Existing production Moodle configuration and production automations remain unchanged at this gate.

## Next gate

Synchronize the latest documentation commit into the Windows checkout, then perform one isolated live **read-only** Moodle active-course ingestion with explicit network opt-in. Inspect Core status and journal counters, repeat the unchanged read to prove live idempotency, and return Core to `halt` before progressing to projections or shadow-mode workflows.
