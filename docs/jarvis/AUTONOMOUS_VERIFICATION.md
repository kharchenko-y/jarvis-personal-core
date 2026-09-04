# Autonomous Verification v1

Jarvis verification is moving from pasted shell blocks toward reproducible repository-owned gates and bounded local operations.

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

Current verified code baseline: commit `7b1bdbf3fa6af39958715d56452e094880600450`, **83 connector + 437 core = 520 tests**, green on hosted Ubuntu and Windows.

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

## Level 3 — bounded local verifier one-shot boundary

The initial Level-3 contract is now integrated and hosted-verified.

Current implementation lives under `scripts/agent/` and exposes a one-shot request boundary rather than a general command surface. The currently authorized named operation is `verify_world_state`.

The boundary is intentionally constrained:

- request shape is fixed and rejects unknown/executable/path/environment/arbitrary-argument authority;
- inherited `JARVIS_*` variables are filtered to the operation's explicit environment contract;
- provider credentials and external-write authority are rejected;
- operation implementation is fixed locally rather than supplied by the controller;
- child execution does not use shell interpolation;
- response evidence is bounded and privacy-minimal;
- the one-shot process does not establish a persistent daemon or network listener.

Level 3 therefore increases automation without turning GitHub Actions or another controller into an arbitrary remote shell on the user's machine.

### What Level 3 does not authorize

Level 3 does **not** currently authorize:

- arbitrary executables, scripts or command lines;
- arbitrary file paths or environment injection;
- persistent remote control/daemon transport;
- Moodle, Gmail, Calendar, Teams or other provider credentials;
- provider network calls;
- any external write.

Provider read gates remain separate, explicitly scoped operations. Credentials should stay local and must not be moved into hosted or self-hosted Actions merely to make a provider check autonomous.

## Self-hosted threat boundary

A self-hosted Actions runner can execute workflow code under the host account. Level 2 therefore stays intentionally narrow and manual. Level 3 is the preferred direction for additional autonomy: controllers request named operations and receive bounded JSON evidence instead of gaining general host authority.

Future Level-3 expansion should add one operation at a time only after its input schema, output schema, timeout, environment allowlist, provider/privacy semantics and side-effect model are independently tested.

Autonomy should increase by narrowing authority, not by broadening it.
