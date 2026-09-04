# Autonomous Verification v1

Jarvis verification is moving from pasted interactive shell blocks to reproducible repository-owned gates.

## Level 1: hosted CI

`.github/workflows/verify.yml` runs the same repository verification on both Ubuntu and Windows for pushes to `main`, `integration/**`, `research/**`, `infra/**`, pull requests, and manual dispatch.

The hosted gate is intentionally unable to perform live provider reads:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`
- provider credentials are forbidden by `scripts/gates/ci-verify.mjs`
- external-write authorization flags are forbidden
- checkout credentials are not persisted, so the job cannot push repository changes
- workflow token permissions are `contents: read`

The gate runs `npm run verify`, rejects tracked-tree mutation, and emits a machine-readable `.artifacts/ci-gate-report.json` containing platform, commit, safety state, exit status, and parsed test totals.

Hosted CI proves repository behavior and Windows compatibility on a clean Windows runner. It does **not** prove the state of Yaroslav's local SQLite World State, local credentials, local paths, or provider connectivity.

## Why repository-owned gates

Interactive pasted PowerShell can continue after a thrown statement when subsequent pasted commands are already queued. That can produce misleading later `PASS` output. Repository-owned Node gates run as one process and exit non-zero on the first failed invariant.

## Level 2: self-hosted Windows World State verifier

Level 2 is implemented as an intentionally narrow preparation package:

- `.github/workflows/local-windows-world-state.yml`
- `scripts/gates/local-world-state.mjs`

The workflow is **manual-dispatch only** in v1 and may run only from `main` on a runner carrying the labels `self-hosted`, `windows`, `x64`, and `jarvis-local`. This prevents an unreviewed pull request or integration branch from automatically executing on Yaroslav's machine.

The self-hosted runner must inherit one local-only variable:

`JARVIS_LOCAL_DB_PATH=<absolute path to the real Jarvis SQLite World State>`

The path is never emitted in the machine-readable report; only a one-way path hash and the database filename are retained for local identity diagnostics.

The Level-2 gate:

- requires Windows and a self-hosted runner when executed under GitHub Actions
- requires `main`
- requires Node.js >= 22.16.0
- requires `JARVIS_OPERATION_MODE=halt`
- requires `JARVIS_ALLOW_NETWORK=false`
- refuses to run when provider credentials are present
- refuses external-write authorization flags
- requires the real database to live outside the disposable Actions checkout
- opens SQLite read-only first and requires the expected schema before invoking any Jarvis code, so a schema mismatch fails without an automatic migration
- requires `PRAGMA integrity_check = ok`
- refuses to verify while an ingestion lock is active
- runs replay verification with provider credentials stripped from the child environment
- compares semantic World State before and after and fails if verification changed it
- uploads only bounded counters, replay digest, safety state, commit/platform evidence, and a privacy-minimal local DB identity

It deliberately does **not** perform Moodle, Gmail, Calendar, Teams, Graph, OAuth, or other provider reads.

### Self-hosted threat boundary

A GitHub Actions self-hosted runner executes workflow code on the host account. V1 therefore stays manual-dispatch-only and should run under a dedicated, non-administrator Windows account with the minimum filesystem permissions needed. Do not expose unrelated personal files or reusable provider credentials to that account.

After the local gate proves stable, the preferred next hardening step is Level 3 rather than simply enabling arbitrary automatic shell execution: place the real database and credentials behind a small local allowlisted verifier service and let GitHub request named verification operations instead of receiving general shell authority.

## Level 3: local verifier agent

The long-term direction is a local verifier service exposing named operations such as `verify_repository`, `verify_replay`, `verify_world_state`, and narrowly authorized read-only provider gates. It should return bounded JSON evidence rather than arbitrary terminal transcripts.

Autonomy increases by automating verification and evidence collection, not by granting unrestricted administrative shell access.
