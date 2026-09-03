# Jarvis — Continuity State

```yaml
project: Jarvis
architecture_version: v1-accepted
updated_at: 2026-09-03T21:15:00+03:00
phase: Phase 1 foundation
status: isolated_vertical_slice_verified

confirmed_facts:
  - Architecture v1 and its modular, local-first direction were accepted by the user.
  - The original VU Moodle Connector archive is internally version 0.1.12.
  - Archive SHA-256 is d2a8c1ad0cccb7325d378107bebaa087aad70f371c9f97dfe3c21a549d5c4f46.
  - The audited connector source is preserved under vu-moodle-connector without logic changes.
  - Git baseline commit is 68a509d and annotated tag is connector-v0.1.12-audited.
  - Jarvis Core uses Node built-in SQLite, WAL, migrations and no new runtime dependency.
  - Jarvis starts in halt mode and v1 exposes no write operation mode.
  - Live network reads require a second explicit JARVIS_ALLOW_NETWORK=true setting.
  - The 05:30 morning automation remains enabled and has not been replaced by Core.
  - The 21:00 Jarvis shutdown automation is temporarily disabled, not deleted.
  - Lithuanian headline/language bonus remains excluded from v1.

completed:
  - Created isolated repository at /workspace/scratch/7b7d88df8e01/jarvis_project.
  - Preserved and tagged the audited connector baseline.
  - Added the accepted architecture documents and evolvability ADR.
  - Added jarvis-core beside the connector.
  - Implemented fail-closed configuration and structured redacted logging.
  - Implemented SQLite tables for automation runs, observation events, checkpoints and ingestion locks.
  - Implemented atomic complete-scope ingestion and content-addressed deduplication.
  - Implemented a read-only active Moodle courses adapter and CLI.
  - Verified the reconciled connector: 46 passed, 0 failed.
  - Verified Jarvis Core: 11 passed, 0 failed.
  - Measured Core coverage: 95.08% lines, 76.92% branches, 84.09% functions.
  - Verified default CLI behavior: blocked in halt mode without invoking Moodle.
  - Reconciled the Windows connector: 17 files matched; server.js contained the known Windows entrypoint fix plus one corrupted display character.
  - Merged platform-safe pathToFileURL entrypoint detection, preserved the correct ellipsis and added a regression test.
  - Added root .gitattributes with LF normalization for cross-platform reproducibility.
  - Fixed the plugin validator to recognize an exact .env entry with either LF or CRLF on Windows.

in_progress:
  item: Prepare a portable checkpoint for transfer to the Windows production-development machine.
  last_verified_result: npm run verify passed with 57 total tests and git diff --check passed.

pending:
  - Compare the Windows folder C:\\Users\\Yaroslav\\Downloads\\VU-Moodle-Connector-v0.1.0 with the tagged connector baseline.
  - Confirm Windows Node.js is at least 22.13; Node 24 LTS is preferred for this repository.
  - Run npm ci and npm run verify on Windows with normal npm registry access.
  - Perform one explicit read-only active-course ingestion and inspect the local SQLite journal.
  - Add projection/current-state tables only after this first slice is verified on Windows.
  - Run the academic Core in shadow mode before replacing the 05:30 report.

blocked:
  - issue: The actual Windows folder and process environment are not mounted here.
    consequence: Source parity and production startup are not yet verified.
  - issue: This execution environment blocked npm registry access during clean-install testing.
    consequence: npm ci must be repeated on Windows; existing dependencies and all tests are otherwise verified.

next_exact_action: Persist the repository checkpoint, transfer it to Windows, verify hashes and execute the documented read-only smoke test.

do_not_repeat:
  - Do not modify the preserved connector baseline tag.
  - Do not enable external writes or remote deployment in v1.
  - Do not replace the existing morning automation before shadow comparison.
  - Do not re-enable the 21:00 shutdown until the user asks.
  - Do not begin World Awareness or Jarvis Lab before the Core state foundation is proven.
```
