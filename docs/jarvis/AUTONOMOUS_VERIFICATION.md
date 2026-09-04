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

## Level 2: self-hosted Windows runner

A later checkpoint may attach a tightly scoped self-hosted GitHub Actions runner to Yaroslav's Windows machine. That runner can verify the real local Jarvis database, replay digest, filesystem/path behavior, and approved read-only provider gates without requiring pasted PowerShell.

The self-hosted design must preserve these boundaries:

- no arbitrary remote shell interface exposed to Jarvis
- repository-controlled allowlisted gate entry points only
- external provider writes remain disabled by default
- OAuth scope expansion, destructive migration, and provider writes require explicit human approval
- secrets stay local and are never uploaded as workflow artifacts or logs
- live read-only provider gates must remain narrow, bounded, auditable, and separately authorized

## Level 3: local verifier agent

The long-term direction is a local verifier service exposing named operations such as `verify_repository`, `verify_replay`, `verify_world_state`, and narrowly authorized read-only provider gates. It should return bounded JSON evidence rather than arbitrary terminal transcripts.

Autonomy increases by automating verification and evidence collection, not by granting unrestricted administrative shell access.
