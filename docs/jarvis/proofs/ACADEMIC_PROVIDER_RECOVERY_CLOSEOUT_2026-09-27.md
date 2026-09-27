# Academic Provider Recovery Closeout Proof — 2026-09-27

Date: **2026-09-27**  
Scope: bounded read-only provider verification, coordinated Moodle + Calendar production refresh, local Academic Refresh MCP restoration, and post-refresh ChatGPT read-side verification.

## Preconditions and authority

This proof records an explicitly operator-authorized recovery session. It does not grant standing authority for future provider acquisition, OAuth changes, provider writes, semantic Gmail expansion, scheduler expansion, LLM/model action, or global absence claims.

Repository source of truth at the start of the recovery closeout:

- repository: `MarilynMonroe11/jarvis-personal-core`
- canonical `main`: `0acefd42402d76e523279bdfa033469bba7e62a7`
- latest substantive runtime/process baseline remains PR #100 merge `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`

## Provider verification

### Google Calendar

A minimum bounded credential/registry probe succeeded:

- state: `verified_registry_read`
- connection: `default`
- secret values printed: false

This superseded the earlier expired/revoked-refresh-token blocker as the current credential-health state for this recovery session.

### VU Moodle

A minimum provider site-info probe succeeded:

- state: `verified_site_info`
- Moodle release: `5.2.2 (Build: 20260810)`
- advertised function count observed by the probe: `435`
- secret values printed: false

## Ephemeral recovery-script defect

The first one-cycle recovery script did **not** reach provider acquisition. It imported:

`createSupervisedAcquisitionAuthority`

but called:

`createSupervisedAcademicAcquisitionAuthority`

which produced a local JavaScript `ReferenceError`.

A read-only module-export probe then proved the canonical runtime exported all three required functions as functions:

- `buildSupervisedAcademicAcquisitionPlan`
- `createSupervisedAcquisitionAuthority`
- `runSupervisedAcademicAcquisitionCycle`

The failed script was preserved as evidence and a timestamped patched copy was created. No repository runtime patch was required because the defect existed only in the operator-generated ephemeral script.

## Coordinated production refresh result

The patched one-cycle coordinated acquisition intentionally refreshed Moodle + Calendar and explicitly skipped Gmail.

Observed coordinator result:

- `status=completed`
- `stopReason=null`
- `recoveryRequired=false`
- `ownershipAcquired=true`
- `coordinatorRetryCount=0`

Per-source outcomes:

- Moodle:
  - planned decision: `refresh`
  - status: `verified`
  - phase: `generation_advance`
  - error code: null
  - retry count: 0
- Calendar:
  - planned decision: `refresh`
  - status: `verified`
  - phase: `publication_complete`
  - error code: null
  - retry count: 0
- Gmail:
  - planned decision: `skip`
  - status: `skipped`
  - phase: `plan`
  - error code: null
  - retry count: 0

Post-cycle safety evidence:

- replay matched: true
- ownership cleared: true
- lease count: 0
- external write authorized: false
- provider write authorized: false
- process exit code: 0

This is evidence of a successful bounded Moodle + Calendar recovery cycle. It is **not** an authoritative ACQ-1 two-cycle proof.

## Local Academic Refresh MCP restoration

The first restore attempt used the wrong Scheduled Task name (`Jarvis Academic Refresh`) and therefore did not restart the service. A subsequent bounded restore used the canonical task name:

`Jarvis Academic Refresh MCP`

Observed final runtime state:

- Scheduled Task exists
- task state: `Running`
- listener: TCP `127.0.0.1:8765`
- owning process: `node.exe`
- command line target: `jarvis-core/src/mcp/academic-refresh-server.js`
- `GET /healthz`: `ok=true`
- service: `jarvis-academic-refresh`
- version: `academic-refresh-mcp-adapter-v1`

Operator note: one intermediate failed health request was followed by printing a stale PowerShell `$Health` value from an earlier successful request. The final verification explicitly reset `$Health=$null` before the request, so the final health proof is not based on stale shell state.

## Post-refresh ChatGPT / MCP read-side proof

After the local service was restored, a real ChatGPT invocation of `jarvis_academic_refresh` succeeded.

Observed wire/read semantics:

- `kind=academic_refresh`
- `academicRefresh.outcome=success`
- `readMode=read_current_admitted_state`
- `providerAcquisitionPerformed=false`
- `externalWriteAuthorized=false`
- `modelActionAuthority=none`

Freshness state observed by the read-side:

- coverage: `partial`
- fresh verified sources: `moodle`, `calendar`, `gmail`
- Moodle: `fresh_verified / fresh`
- Calendar: `fresh_verified / fresh`
- Gmail: `fresh_verified / fresh`

Important limitations remain:

- Moodle limitations include `capability_unavailable` and `runtime_capability_denied`
- Gmail remains `health_only`
- Gmail semantic content remains unavailable/unauthorized
- global absence claims remain unauthorized
- the MCP call itself did not contact providers or perform a refresh

The read-side returned real admitted state including current Moodle actions and Calendar schedule/reference events, proving that refreshed production state was visible through the ChatGPT -> Secure MCP Tunnel -> local Academic Refresh MCP -> production World State route.

## Data-quality observation retained for follow-up

The post-refresh read-side represented Moodle assignment `3rd Self-reflection until 21st of December` as:

- `timing=overdue_open`
- `sourceConflictPresent=true`

The contradiction is retained as a source/data-quality signal rather than silently corrected. It is not treated as evidence that the actual December deadline is overdue.

## Closeout

The 2026-09-27 provider-freshness recovery episode is closed with the following state:

- Gmail production health path: fresh verified
- Moodle provider path: live and fresh verified
- Calendar OAuth/read path: restored and fresh verified
- coordinated Moodle + Calendar refresh: completed
- production replay: matched
- World State ownership/publication: cleared
- active leases after cycle: zero
- Academic Refresh MCP local service: online and healthy
- ChatGPT Academic Refresh read-side: success over refreshed admitted state

Still separate / not proven by this closeout:

- authoritative ACQ-1 two-cycle live proof
- complete Moodle semantic/permission coverage
- semantic Gmail/Teams materialization
- global absence authority
- persistent Secure MCP Tunnel daemon autostart, unless separately proven elsewhere

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**
