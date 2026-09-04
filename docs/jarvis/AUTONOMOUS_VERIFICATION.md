# Autonomous Verification v1

Jarvis verification is moving from pasted shell blocks to reproducible repository-owned gates.

## Level 1 — hosted CI

`.github/workflows/verify.yml` runs repository verification on Ubuntu and Windows for trusted development branches, pull requests, `main`, and manual dispatch.

Safety boundary:

- `JARVIS_OPERATION_MODE=halt`;
- `JARVIS_ALLOW_NETWORK=false`;
- provider credentials forbidden;
- external-write authorization forbidden;
- checkout credentials not persisted;
- workflow token restricted to read-only repository contents.

The gate runs `npm run verify`, rejects tracked-tree mutation and emits bounded machine-readable evidence.

Current verified baseline: **80 connector + 415 core = 495 tests**, green on hosted Ubuntu and Windows.

## Level 2 — self-hosted Windows World State verifier

`.github/workflows/local-windows-world-state.yml` remains manual-dispatch-only and restricted to `main` on the runner labels `self-hosted`, `windows`, `x64`, `jarvis-local`.

The local gate requires an absolute `JARVIS_LOCAL_DB_PATH` outside the disposable Actions checkout. It opens SQLite read-only, requires schema v3 and `PRAGMA integrity_check = ok`, refuses active ingestion locks, strips provider credentials from the replay child, requires replay to remain in `halt` with network disabled, and compares semantic World State before/after.

### Live proof

Workflow run `33898354899` completed successfully on the real Windows runner `jarvis-windows-local`.

Verified evidence:

- database: `smoke-fallback.sqlite`;
- schema v3;
- integrity `ok`;
- 30 runs, 343 events, 15 checkpoints, 298 current entities, 15 projection scopes, 22 scope commits;
- zero stale scopes and zero active locks;
- replay matched digest `b4bd6c914c882afe8042afb5875879221dcdffb6933b8531dd408515aef91d7b`;
- `networkUsed=false`;
- no provider credentials exposed;
- no external-write authorization;
- `semanticMutation=false`.

This proves the current local World State without performing Moodle, Gmail, Calendar, Teams, Graph, OAuth or other provider reads.

## Self-hosted threat boundary

A self-hosted Actions runner can execute workflow code under the host account. Level 2 therefore stays intentionally narrow and manual. Do not treat the runner as a general remote shell or automatically execute arbitrary branch code on it.

The preferred next hardening step is Level 3: place local state and future provider credentials behind a small allowlisted local verifier agent. GitHub or another controller should request named operations and receive bounded JSON evidence instead of obtaining general command execution authority.

## Level 3 target

Initial named operations should be limited to read-only verification primitives such as:

- `verify_repository`;
- `verify_replay`;
- `verify_world_state`;
- later, separately authorized provider read gates.

Each operation should have a fixed implementation, explicit input schema, output schema, timeout, environment allowlist, no shell interpolation, no external-write permission and auditable evidence.

Autonomy should increase by narrowing authority, not by broadening it.
