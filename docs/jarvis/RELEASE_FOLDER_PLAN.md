# Release folder plan (H1.3) — one tested code copy for writer and reader

Status: scripts ready (2026-11-13): `scripts/release/new-release.ps1`, `activate-release.ps1`,
`smoke-release.mjs`; SDR-1 wrapper takes optional state-dir and Moodle-env arguments.
`register-sdr1-refresh-task.ps1 -StateDir -MoodleEnv` passes them; `status.ps1` and
`set-moodle-token.ps1` use `%LOCALAPPDATA%\Jarvis\sdr1-refresh` / `credentials` when present.
Activated 2026-11-13/14: release `20261113-7394bce4`; SDR-1 task and the MCP start script both
run it. Each activation step below is owner-visible and announced first.

Lesson (2026-11-13): the MCP server only starts when `import.meta.url` equals `argv[1]`. Node
reports the junction's real target in `import.meta.url`, so a start through `...\current\...`
exited silently with code 0. Rule: anything that starts the MCP server passes the **resolved
junction target** (`(Get-Item ...\current).Target`), never the junction path. The server itself
is not changed: the parent server must not import `node:fs` (conformance G10/G12), so it cannot
resolve real paths. A release smoke test that imports modules does not exercise the start path;
check `/healthz` and the listening process path after every MCP restart.

## Problem (Fable F5)

Four code copies run or could run Jarvis:

| Copy | Used by | Revision |
| --- | --- | --- |
| `C:\Users\Yaroslav\jarvis-dev` (dev clone) | SDR-1 writer task | `main` (moved by hand) |
| `Downloads\Jarvis-Phase1\Jarvis_Activation_339499e` | Academic Refresh MCP (reader) | `d9c493a`, ~250 commits behind |
| `Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint` | holds the production database and Google credentials | `06e8303`, code unused |
| `jarvis-worktrees\*` | development only | various |

Writer fixes never reach the reader; a `git checkout` in the dev clone silently changes what
the scheduled writer runs; SDR-1 state and the Moodle credential live inside the dev clone.

## Target

```
%LOCALAPPDATA%\Jarvis\
  releases\<yyyymmdd>-<sha8>\   immutable code copy from a main commit (git archive + npm ci)
  current  -> releases\...      junction; the only path tasks and the MCP start script use
  sdr1-refresh\                 SDR-1 state (grant, receipts, latch, artifacts)
  credentials\moodle.env        moved from the dev clone (file move, never read or printed)
  backups\                      verified backups (exists)
```

The database stays where it is until a separate owner decision (`Downloads` → `%LOCALAPPDATA%\Jarvis\data`).

## Steps

1. `scripts/release/new-release.ps1 -Commit <sha>` (preview by default):
   - refuses a commit that is not on `origin/main`;
   - `git archive` into `releases\<date>-<sha8>`; `npm ci --offline --ignore-scripts`;
   - `npm run check` and a smoke test on a **copy** of the production database: reader worker
     returns `academic_refresh`; SDR-1 `--help`-level dry checks; no provider access;
   - writes `release.json` (commit, created at, smoke result).
2. `scripts/release/activate-release.ps1 -Release <name>` (preview by default): repoint the
   `current` junction; keep the previous target in `previous.txt`. Rollback = activate previous.
3. One-time switches (each announced, each one line, each reversible):
   - SDR-1 task: `RepoRoot = %LOCALAPPDATA%\Jarvis\current`, explicit `--state-dir` and
     `--moodle-env` (wrapper gains two optional arguments);
   - move `data\sdr1-refresh` and `data\credentials\moodle.env` out of the dev clone;
   - MCP start script: `$repo` = the resolved target of `%LOCALAPPDATA%\Jarvis\current`
     (needs a restart of the protected MCP task — owner-visible);
   - `runningSha` in the MCP answer = release commit, read from the release's `release.json`
     (a release folder has no `.git`).
4. After that the dev clone is development-only: `git checkout` there can no longer change what
   runs.

## Interaction with H1.2

The published-generation reader (PR #181) needs new reader code; it ships through this release
folder. Order: release folder with the current reader → then the pointer-mode reader.

## Risks

- Reader code jumps ~250 commits: smoke test on a database copy before activation; rollback is
  repointing the junction and restarting the MCP.
- `npm ci --offline` depends on the local npm cache; a cache miss fails the release build, never
  the running system.
- The junction must not be followed by deletion tools; releases are pruned by name, keeping the
  current and previous.
