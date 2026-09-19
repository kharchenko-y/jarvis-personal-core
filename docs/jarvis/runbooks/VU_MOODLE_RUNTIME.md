# VU Moodle Runtime Runbook

Updated: **2026-09-08**

Purpose: recover the existing private read-only VU Moodle connector and OpenAI tunnel without recreating credentials or asking the user to paste secrets into chat.

This runbook records the successful recovery path from the 2026-09-08 incident.

## Safety rules

- Do **not** paste `VU_MOODLE_TOKEN`, `CONNECTOR_API_KEY`, OpenAI runtime keys, admin keys, bearer tokens, or credential-file contents into chat.
- Reuse existing local credential files.
- Do not create a new tunnel if the existing profile/runtime metadata still exists.
- Do not use provider-write functions; the VU Moodle connector is read-only.
- Prefer PowerShell commands below; do not mix them with `cmd.exe` syntax.

## Known local paths

Repository checkout:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

VU Moodle connector:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\vu-moodle-connector`

Existing external Moodle env file:

`C:\Users\Yaroslav\Downloads\VU-Moodle-Connector-v0.1.0\.env`

Tunnel client binary:

`C:\Users\Yaroslav\AppData\Local\Jarvis\tunnel-client\tunnel-client.exe`

Tunnel profile:

`jarvis-vu-moodle`

Tunnel profile path:

`C:\Users\Yaroslav\AppData\Roaming\tunnel-client\jarvis-vu-moodle.yaml`

Existing remote tunnel id:

`tunnel_6a9957aceb008191acd584135ece3f79`

MCP target:

`http://127.0.0.1:3000/mcp`

Local connector health endpoint:

`http://127.0.0.1:3000/healthz`

## Normal foreground startup

### PowerShell window 1 — Moodle connector

```powershell
cd C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\vu-moodle-connector

$moodleEnv = "$env:USERPROFILE\Downloads\VU-Moodle-Connector-v0.1.0\.env"

node --env-file="$moodleEnv" src/server.js
```

Keep this window open.

Verify from another PowerShell window:

```powershell
Invoke-WebRequest http://127.0.0.1:3000/healthz -UseBasicParsing
```

Expected: HTTP `200` and JSON containing `service: vu-moodle`, version `0.1.12` unless a newer connector version has been intentionally deployed.

### PowerShell window 2 — tunnel with connector authorization

The local `/mcp` endpoint requires `Authorization: Bearer <CONNECTOR_API_KEY>`. Load that key from the existing Moodle env file without printing it:

```powershell
$tunnel = "$env:LOCALAPPDATA\Jarvis\tunnel-client\tunnel-client.exe"
$moodleEnv = "$env:USERPROFILE\Downloads\VU-Moodle-Connector-v0.1.0\.env"

$connectorLine = Get-Content $moodleEnv |
    Where-Object { $_ -match '^CONNECTOR_API_KEY=' } |
    Select-Object -First 1

if (-not $connectorLine) {
    throw "CONNECTOR_API_KEY not found in Moodle .env"
}

$connectorKey = $connectorLine.Substring($connectorLine.IndexOf('=') + 1).Trim().Trim('"').Trim("'")
$env:JARVIS_MOODLE_AUTH = "Bearer $connectorKey"

Write-Host "Connector auth loaded:" ($connectorKey.Length -ge 24)

& $tunnel run `
  --profile jarvis-vu-moodle `
  --mcp.extra-headers "Authorization: env:JARVIS_MOODLE_AUTH"
```

Expected safe console confirmation before run:

`Connector auth loaded: True`

Do **not** print `$connectorKey` or `$env:JARVIS_MOODLE_AUTH`.

Keep the tunnel window open.

## Diagnostics

### 1. Local connector not listening

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
Invoke-WebRequest http://127.0.0.1:3000/healthz -UseBasicParsing
```

If there is no listener / connection is refused, start the Moodle connector first.

### 2. Check tunnel inventory

```powershell
$tunnel = "$env:LOCALAPPDATA\Jarvis\tunnel-client\tunnel-client.exe"

& $tunnel profiles list
& $tunnel runtimes list
& $tunnel admin-profiles list
```

Expected existing objects include:

- profile: `jarvis-vu-moodle`
- runtime alias: `jarvis-vu-moodle`
- tunnel id: `tunnel_6a9957aceb008191acd584135ece3f79`

### 3. Check runtime state

```powershell
& $tunnel runtimes status jarvis-vu-moodle --json
```

A stopped state may report issues such as:

- recorded process pid is not running
- health URL file has not been populated
- runtime log exists but no active runtime is running

For routine recovery, prefer the documented foreground `run --profile ...` path above.

### 4. Doctor existing profile

```powershell
& $tunnel doctor --profile jarvis-vu-moodle --explain
```

Successful 2026-09-08 recovery showed:

- config source PASS
- profile load PASS
- tunnel id PASS
- control plane API key PASS
- MCP target PASS
- MCP server reachable
- result `ok`

Important: `doctor` may treat HTTP `401` from `/mcp` as evidence that the server is reachable. That proves reachability only, **not** successful application-level authorization.

## Error interpretation matrix

### ChatGPT/plugin gets `404`

Likely transport/runtime path failure.

Check in order:

1. local connector process is running;
2. `127.0.0.1:3000/healthz` returns 200;
3. tunnel client process is running;
4. existing profile/runtime/tunnel metadata still exists.

Do not assume Moodle itself is down merely from tunnel 404.

### ChatGPT/plugin gets `401 Unauthorized` with `Bearer realm="vu-moodle"`

This means the tunnel reached the target `/mcp`, but the connector bearer authorization is absent or wrong.

Resolution used successfully on 2026-09-08:

- load `CONNECTOR_API_KEY` from the external Moodle `.env`;
- construct `Bearer <key>` in a process-local environment variable;
- pass it to tunnel-client using `--mcp.extra-headers "Authorization: env:JARVIS_MOODLE_AUTH"`.

### `runtimes connect` says `environment variable OPENAI_ADMIN_KEY is not set`

Do not create/recover an admin key merely to restore routine read-only operation.

The 2026-09-08 recovery used the existing runtime/profile with:

```powershell
& $tunnel run --profile jarvis-vu-moodle
```

plus the required connector Authorization header described above.

`OPENAI_ADMIN_KEY` is not required for the normal foreground path used here.

## Verified end state on 2026-09-08

After recovery:

- Moodle profile: OK
- account: Yaroslav Kharchenko
- site: `emokymai.vu.lt`
- Moodle version: 5.2.2 (Build: 20260810)
- readiness: PARTIAL
- all core read-only academic surfaces available except `upcoming` and aggregated `study_brief`
- missing function: `core_calendar_get_calendar_upcoming`

Current deadline collection must therefore use assignments, quizzes and course contents directly rather than relying on Moodle calendar `upcoming`.

## Continuity rule

If this incident repeats, read this runbook before asking the user to rediscover commands, file locations, tunnel ids, profile names, or the 401 fix.
