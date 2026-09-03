# Phase 1 Status

Status: first vertical slice implemented in an isolated repository.

## Included

- preserved connector baseline and annotated Git tag;
- workspace boundary between `vu-moodle-connector` and `jarvis-core`;
- fail-closed configuration (`halt` by default, read-only only in v1);
- second network opt-in for live connector calls;
- SQLite WAL schema for runs, observation events, checkpoints and ingestion locks;
- atomic complete-scope commit and checkpoint update;
- content-addressed idempotency and evidence records;
- structured redacted logs and run IDs;
- Moodle active-course adapter and CLI;
- tests for halt mode, duplicate reads, changed state, partial failure and redaction;
- one root verification command.

## Verification evidence

- VU Moodle Connector: 46 passed, 0 failed.
- Jarvis Core: 11 passed, 0 failed.
- Core coverage: 95.08% lines, 76.92% branches, 84.09% functions.
- Default CLI: produces a `blocked` run in halt mode and never calls Moodle.
- Clean `npm ci`: deferred because this execution environment denied registry access;
  it must be repeated on Windows with the committed lockfile.
- Windows source reconciliation found one intentional production-only change:
  platform-safe entrypoint detection with `pathToFileURL`. It has now been merged
  into the checkpoint while preserving the correctly encoded ellipsis character.
- Root `.gitattributes` fixes repository text files to LF for reproducible hashes
  across Linux and Windows checkouts.
- Plugin validation accepts both LF and CRLF line endings while still requiring
  an exact `.env` ignore entry.

## Not yet connected to production

The code is built from the audited archive, not yet reconciled against the current
Windows folder at `C:\Users\Yaroslav\Downloads\VU-Moodle-Connector-v0.1.0`.
No live Moodle call, existing automation replacement, external write or remote
deployment was performed.

## Next gate

Copy or clone this repository to Windows, compare source hashes, run `npm ci` and
`npm run verify`, then perform one explicit read-only course ingestion. Keep the
existing 05:30 automation unchanged while Core runs in shadow mode.
