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

Required checks for `main`: `verify / ubuntu-latest / node-22.16.0` and `verify / windows-latest / node-22.16.0`.

### Non-blocking hosted Windows lifecycle lane (CI-R1, 2026-11-08)

Two hosted-only proofs in `jarvis-core/test/scheduled-acquisition-windows-lifecycle.test.js`
register a real synthetic Task Scheduler task on the hosted runner. They are timing-sensitive
(launch latency against the task's own 5-minute UTC grid) and failed intermittently, which
blocked unrelated PRs. They are now opt-in via `JARVIS_CI_WINDOWS_LIFECYCLE=1` and run only in
`.github/workflows/windows-lifecycle.yml` (manual dispatch + nightly). A red run there is a
defect to investigate, not a merge gate. All other Windows tests, including the rest of that
file, still run in the required gate.

Current verified functional code baseline: commit `b3ef9e5023d43a231d906754a1207529132562b8`, hosted workflow run `33908862740`, **88 connector + 443 core = 531 tests**, green on Ubuntu and Windows.

## Level 2 — self-hosted Windows World State verifier

`.github/workflows/local-windows-world-state.yml` remains manual-dispatch-only and restricted to `main` on the runner labels `self-hosted`, `windows`, `x64`, `jarvis-local`.

The self-hosted workflow gate requires an absolute `JARVIS_LOCAL_DB_PATH` outside the disposable Actions checkout. It opens SQLite read-only, requires schema v3 and `PRAGMA integrity_check = ok`, refuses active ingestion locks, strips provider credentials from the replay child, requires replay to remain in `halt` with network disabled, and compares semantic World State before/after.

A trusted manual invocation from the normal local repository checkout is also supported. The disposable-workspace restriction applies when the gate is actually executing under GitHub Actions; a normal trusted checkout must not be misclassified merely because the database lives beneath the repository directory.

### Live self-hosted proof

Workflow run `33898354899` completed successfully on the real Windows runner `jarvis-windows-local` and established the Level-2 boundary on the real SQLite state. That proof remains valid historical evidence; later provider reads legitimately advanced World State counters and replay digest.

### Latest trusted local proof

After the final Moodle Wave-2 Choice read, the manual verifier ran on commit `b3ef9e5023d43a231d906754a1207529132562b8` against `smoke-fallback.sqlite` and returned `status=verified`, exit code 0.

Verified evidence:

- platform `win32` / `x64`, Node `v24.18.0`;
- schema v3 and integrity `ok`;
- 34 runs, 343 events, 18 checkpoints, 298 current entities, 18 projection scopes, 26 scope commits;
- zero stale scopes and zero active locks;
- replay matched digest `bec76285f51975768c61e6e41bb062cb3e7b2dcbbf6c252ff483f96f3ba644a3`;
- `networkUsed=false`;
- operation mode `halt`, network authorization `false`;
- no provider credentials present;
- no external-write authorization;
- `semanticMutation=false`.

This proves the current local World State without performing a provider read inside the verifier itself. Provider acquisition remains a separate explicitly scoped operation.

## Level 3 — bounded local verifier one-shot boundary

The initial Level-3 contract is integrated and hosted-verified.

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
