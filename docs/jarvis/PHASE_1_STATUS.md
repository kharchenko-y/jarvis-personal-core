# Phase 1 Status

Status: **completed and accepted for progression to Phase 2**. The first Jarvis Core vertical slice is verified on the Windows production-development checkout and against the live VU Moodle account in read-only mode.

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
- safe Moodle-origin fallback matching the audited connector;
- tests for halt mode, duplicate reads, changed state, partial failure, configuration fallback and redaction;
- one root verification command.

## Verification evidence

- Windows checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`.
- Windows toolchain verified: PowerShell 7.6.5, Node.js v24.18.0 and Git 2.55.0.windows.3.
- Git history audit found no real credentials; `.env.example` values are safe placeholders and real `.env` files are ignored.
- Published tags were remotely resolved and verified:
  - `connector-v0.1.12-audited` -> `68a509d12fcc1c29032acdae60cc6aecc650cdd1`;
  - `phase1-core-v0.1.0` -> `891e7f3cabcccdbb0f5c4db845e7a489641ddd95`;
  - `phase1-checkpoint-2026-09-03` -> `26aee831af112ccba3d087164057df40c62a393e`.
- Fail-closed smoke explicitly used `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`; it produced `safe_mode_halt` with zero events and zero checkpoints and never invoked Moodle.
- First controlled live read-only active-course ingestion inserted 7 courses into an isolated local SQLite database.
- Immediate identical second live read inserted 0 and reported 7 duplicates; total event count remained 7 and checkpoint count remained 1.
- Both live runs reported database integrity `ok` and zero active locks.
- Core was returned to `halt` after the live test and the Git working tree remained clean.
- A configuration compatibility gap was discovered during the live test: the old production `.env` did not contain `VU_MOODLE_BASE_URL` because the audited connector already defaults to `https://emokymai.vu.lt`.
- Core now uses the same safe default and retains explicit override support.
- After the fallback fix, complete Windows verification passed with 58 tests: VU Moodle Connector 46/46 and Jarvis Core 12/12.
- A final live read with `VU_MOODLE_BASE_URL` removed from the process environment succeeded and inserted the expected 7 active courses; integrity remained `ok`, checkpoint count 1 and active locks 0.
- Core was again returned to `halt` and the working tree remained clean.

## External-system safety boundary

Jarvis development code and the private GitHub repository may evolve independently as part of normal development. Moodle, Gmail, Calendar and other services used in the user's name remain read-only by default. Any external write, submission, message, calendar mutation or comparable action requires separate user approval.

Existing production Moodle configuration and production automations remain unchanged by Phase 1.

## Phase 1 verdict

The foundational safety properties are now proven both by automated tests and by a real read-only vertical slice. Jarvis can fail closed, opt into one bounded network read, ingest a complete Moodle scope, deduplicate repeated observations, persist a checkpoint and return to halt without modifying the external system.

## Next gate — Phase 2

Add a versioned current-state projection derived from the append-only journal. A complete source scope may update the projection atomically; failed or incomplete reads must preserve the last-known state. Historical observations remain immutable. Then expose an offline current-state command and prove on Windows that the existing seven-course smoke database can answer current state without another Moodle call.
