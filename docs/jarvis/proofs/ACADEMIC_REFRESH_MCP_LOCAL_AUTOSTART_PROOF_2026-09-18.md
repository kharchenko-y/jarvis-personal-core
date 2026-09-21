# Academic Refresh MCP — Local Windows Autostart Proof

Date: **2026-09-18**

## Scope

This proof records the local Windows deployment of the already-integrated Academic Refresh MCP Adapter v1. It is a deployment/continuity proof only. It does not grant provider-read, provider-write, World State mutation, OAuth expansion, scheduler-driven provider acquisition, semantic Gmail, absence, or external-write authority.

## Repository/runtime baseline

- repository: `MarilynMonroe11/jarvis-personal-core`
- canonical merged runtime baseline: `5b85acfef7d8618f2bb0313efdd60d9e0e7d92b6`
- merge: **Academic Refresh MCP Adapter v1 / PR #85**
- local checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`
- Node.js: `v22.23.2`
- npm: `10.9.8`
- production engine contract: `>=22.23.2 <23`

The local checkout was clean and exactly aligned with the merged baseline before deployment.

## Local verification

A clean dependency install and full repository verification completed successfully on Windows:

- Moodle connector tests: **88 passed**
- Jarvis Core tests: **1000 passed**
- failures: **0**
- skipped: **0**
- todo: **0**
- working tree remained clean

## Canonical local World State

Canonical local database:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Verified local state:

- schema version: **3**
- SQLite integrity: **ok**
- replay matched: **true**
- replay digest: `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`
- active locks: **0**
- semantic mutation during verifier: **false**

Represented source bindings read from World State:

- Moodle: `emokymai.vu.lt`
- Calendar: `default`
- Gmail: `gmail.8bd6868c905077d10772a7d9`

## Real local MCP smoke

The MCP server was launched locally on loopback and successfully exercised through the real HTTP/MCP path.

Observed successful operations:

1. `GET /healthz`
2. MCP `initialize` with protocol `2025-06-18`
3. MCP `tools/list`
4. MCP `tools/call` for `jarvis_academic_refresh`
5. a second independent `jarvis_academic_refresh` read

Observed tool result:

- `isError=false`
- `outcome=success`
- `readMode=read_current_admitted_state`
- `providerAcquisitionPerformed=false`
- `temporalDeltaComputed=false`
- configured store role: `production`
- store-role attestation: `not_proven`
- database-origin attestation: `not_proven`

The World State file hash was unchanged before/after the real MCP call.

## Source-health truth at deployment time

At the 2026-09-18 local smoke:

- Moodle: `stale_verified`, freshness `expired`
- Calendar: `stale_verified`, freshness `expired`
- Gmail: `stale_verified`, freshness `expired`

Coverage therefore remained **partial**, with no fresh-verified sources.

Important retained limitations:

- Moodle included `capability_unavailable`, `runtime_capability_denied`, `freshness_expired`, `verified_state_stale`
- Calendar included `calendar_freshness_expired`, `verified_state_stale`
- Gmail included `gmail_freshness_expired`, `verified_state_stale`
- Gmail semantic mode remained `health_only`
- Gmail semantic content remained unavailable and unauthorized
- global absence claims remained forbidden

All source-health compatibility projections reported compatible without widening older-consumer domains.

## Windows autostart deployment

A persistent read-side launcher was installed outside the repository:

- launcher: `%LOCALAPPDATA%\Jarvis\start-academic-refresh.ps1`
- bearer key: `%LOCALAPPDATA%\Jarvis\academic-refresh.key`
- logs: `%LOCALAPPDATA%\Jarvis\logs\`
- scheduled task: `Jarvis Academic Refresh MCP`
- trigger: interactive user logon
- run level: limited
- restart policy: up to 5 restarts, 1-minute interval
- endpoint: `127.0.0.1:8765`

The persistent bearer value was generated locally and was not printed or committed.

After registration:

- `/healthz` returned `ok=true`
- service: `jarvis-academic-refresh`
- version: `academic-refresh-mcp-adapter-v1`
- Scheduled Task state: `Running`
- `LastTaskResult=267009` (`0x41301`), the Windows Task Scheduler status for a task that is currently running

## Clean logon autostart proof

A later clean **Sign out -> Sign in** test closed the remaining Windows-logon uncertainty.

Observed after the fresh interactive logon:

- Windows Task Scheduler Operational event **119** recorded the task launch from the logon trigger;
- event **129** recorded the PowerShell launcher process;
- the launcher started the Node Academic Refresh MCP server in the new session;
- loopback port `8765` was listening;
- `/healthz` returned `ok=true`;
- Scheduled Task state was `Running`;
- `LastTaskResult=267009` (`0x41301`), meaning the task was currently running.

The earlier task-end event observed during sign-out is expected for the `InteractiveToken` logon model and is not an autostart failure.

This proves the read-side launcher survives the intended Windows user-session lifecycle and starts automatically on a real subsequent logon.
## Credential boundary

Existing credential files were confirmed present without printing contents:

- `data/credentials/gmail-readonly.env`
- `data/credentials/google-calendar.env`
- `C:\Users\Yaroslav\Downloads\VU-Moodle-Connector-v0.1.0\.env`

No provider credential variables were loaded into the parent shell after cleanup.

The MCP launcher explicitly removes provider credentials and external-write flags before starting the server.

## Current authority boundary

The installed autostart task starts **only the provider-free Academic Refresh MCP read-side**.

It does **not** automatically:

- contact Moodle, Google Calendar or Gmail;
- refresh provider data;
- load provider credentials into MCP;
- mutate World State;
- broaden OAuth scopes;
- perform Gmail semantic extraction;
- send notifications;
- perform provider or external writes.

Provider acquisition/freshness orchestration remains a separate future authorization/design step.

## Operator note

During interactive PowerShell paste, standalone `else` statements produced harmless parser/command errors because the preceding `if` block had already executed as a completed statement. These did not alter the successful server stop, key creation, launcher registration, health check, World State verification, or Scheduled Task state.

## Critical invariant

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**
