# Academic Refresh Secure Tunnel Logon Autostart Proof — 2026-09-28

Date: **2026-09-28**  
Scope: local Windows Secure MCP Tunnel persistence for the existing Academic Refresh read-side, including protected credential persistence, Scheduled Task launch, and a clean sign-out/sign-in end-to-end ChatGPT call.

## Boundary

This proof is transport/deployment evidence only.

It does **not** authorize or perform:

- provider acquisition;
- Moodle, Calendar or Gmail writes;
- World State mutation;
- OAuth scope expansion;
- semantic Gmail/Teams expansion;
- model action;
- notifications;
- scheduler-driven provider refresh;
- global absence claims.

The local Academic Refresh MCP remains the already-established provider-free read-side on:

`http://127.0.0.1:8765/mcp`

## Starting observation

After the 2026-09-27 recovery session ended, a later ChatGPT call returned:

`McpServerError: Session terminated`

The local Academic Refresh server itself was subsequently verified healthy, so the unresolved concern was persistent Secure MCP Tunnel availability across the Windows user-session lifecycle.

Issue #105 tracked this uncertainty.

## Existing local read-side

Scheduled Task:

`Jarvis Academic Refresh MCP`

Observed before tunnel persistence work:

- task state: `Running`
- `GET http://127.0.0.1:8765/healthz`: `ok=true`
- service: `jarvis-academic-refresh`
- version: `academic-refresh-mcp-adapter-v1`

The existing local bearer file remained:

`%LOCALAPPDATA%\Jarvis\academic-refresh.key`

Its value was not printed.

## Tunnel credential persistence

Secure MCP Tunnel profile:

`jarvis-academic-refresh`

Profile file:

`%APPDATA%\tunnel-client\jarvis-academic-refresh.yaml`

The profile referenced:

`env:CONTROL_PLANE_API_KEY`

Initial doctor failure correctly showed that no process/user/machine `CONTROL_PLANE_API_KEY` was present after the prior interactive session ended.

The existing OpenAI tunnel runtime key was then entered once through hidden PowerShell input and persisted using Windows DPAPI:

`%LOCALAPPDATA%\Jarvis\tunnel-control-plane-key.dpapi`

Properties:

- plaintext key not written to the launcher;
- plaintext key not written to GitHub;
- plaintext key not printed;
- stored value is DPAPI-protected for the current Windows user;
- file ACL was restricted to the current user and SYSTEM.

A verification round-trip successfully decrypted the value under the current user and supplied it only as a process environment variable.

## Profile verification

With the recovered DPAPI credential and existing local MCP bearer supplied only to the process, `tunnel-client doctor --profile jarvis-academic-refresh --explain` returned:

- config source: PASS
- profile load: PASS
- tunnel id: PASS
- control-plane API key: PASS
- MCP target: PASS
- MCP server reachable: PASS
- health listener: PASS
- result: `ok`

The MCP target was:

`http://127.0.0.1:8765/mcp`

## Persistent tunnel launcher

Installed launcher:

`%LOCALAPPDATA%\Jarvis\start-academic-refresh-tunnel.ps1`

Installed Scheduled Task:

`Jarvis Academic Refresh Tunnel`

Trigger:

- interactive user logon

Principal:

- current Windows user
- interactive token
- limited run level

Task policy:

- start when available;
- restart up to 5 times;
- 1-minute restart interval;
- no execution time limit;
- ignore duplicate concurrent task instances.

The launcher:

1. waits boundedly for the local Academic Refresh MCP health endpoint;
2. decrypts the DPAPI-protected control-plane key under the current user;
3. loads the existing local MCP bearer;
4. sets both only in the child process environment;
5. runs `tunnel-client doctor`;
6. if doctor succeeds, runs `tunnel-client run --profile jarvis-academic-refresh` as the long-lived task process.

## Launcher correction

An earlier launcher attempt terminated before a persistent tunnel process remained.

The corrected launcher changed native-process logging from separate stdout/stderr append handles pointed at the same file to a single combined PowerShell redirection:

`*>> $TunnelLog`

It also set:

`$PSNativeCommandUseErrorActionPreference = $false`

so native exit status is handled explicitly through `$LASTEXITCODE`.

After this correction, observed launcher evidence was:

- launcher started;
- local MCP healthy;
- DPAPI credential recovered;
- local bearer loaded;
- runtime environment prepared;
- tunnel doctor exit code 0;
- tunnel doctor passed;
- `tunnel-client run` started and remained live.

## Current-session tunnel proof

Observed Scheduled Task state:

- task: `Jarvis Academic Refresh Tunnel`
- state: `Running`
- `LastTaskResult=267009` / `0x41301` — currently running
- exactly one `tunnel-client.exe` process matched profile `jarvis-academic-refresh`

A fresh ChatGPT invocation then succeeded:

- `kind=academic_refresh`
- `academicRefresh.outcome=success`
- `readMode=read_current_admitted_state`
- `providerAcquisitionPerformed=false`
- `externalWriteAuthorized=false`

This proved the current-session route:

`ChatGPT -> Secure MCP Tunnel -> tunnel-client -> 127.0.0.1:8765/mcp -> Academic Refresh read-side`

## Clean logon autostart proof

The user then performed a clean Windows sign-out/sign-in and did **not** manually start the Academic Refresh tunnel.

After the new Windows user session was established, a fresh ChatGPT invocation of `jarvis_academic_refresh` again succeeded with:

- `kind=academic_refresh`
- `academicRefresh.outcome=success`
- `readMode=read_current_admitted_state`
- `providerAcquisitionPerformed=false`
- `externalWriteAuthorized=false`

This is the acceptance evidence that the logon-triggered tunnel path restores remote reachability without a manual PowerShell tunnel command.

Issue #105 was therefore closed as completed for the clean logon lifecycle.

## Freshness observation after logon

The successful post-logon call showed transport health but source data age had naturally crossed the configured freshness boundary:

- coverage: partial
- fresh verified sources: none
- Moodle: `stale_verified / expired`
- Calendar: `stale_verified / expired`
- Gmail: `stale_verified / expired`

This is expected aging of previously verified provider state and is **not** a tunnel/autostart failure.

No provider refresh was performed by the autostart proof.

## Proven and unproven lifecycle scope

Proven:

- current-session tunnel start;
- DPAPI credential recovery;
- local MCP dependency wait;
- clean sign-out -> sign-in autostart;
- fresh ChatGPT call after new logon.

Not independently proven by this proof:

- reboot -> sign-in;
- sleep -> wake;
- indefinite 24/7 availability while the machine is asleep/offline;
- automatic provider freshness refresh.

Those are future hardening concerns, not blockers for the accepted clean-logon tunnel autostart path.

## Conclusion

**PASS — Academic Refresh Secure MCP Tunnel clean-logon autostart is proven end-to-end.**

Persistent route:

`Windows logon -> Jarvis Academic Refresh MCP + Jarvis Academic Refresh Tunnel -> DPAPI-protected runtime credential recovery -> Secure MCP Tunnel -> ChatGPT`

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**
