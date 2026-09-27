# Academic Refresh MCP — ChatGPT Secure Tunnel End-to-End Proof

Date: **2026-09-27**

## Scope

This proof records a successful read-only end-to-end call of `jarvis_academic_refresh` from ChatGPT through the Secure MCP Tunnel into the local Windows Academic Refresh service.

It proves transport and bounded production read-side materialization only. It does not prove provider freshness and grants no provider acquisition, World State write, external-write, semantic Gmail, absence, scheduler, notification, or model action authority.

## Canonical repository state

- repository: `MarilynMonroe11/jarvis-personal-core`
- canonical runtime commit: `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`
- PR #99 Gmail query-contract rebootstrap merge: `885c616821cc7192efab8320b1d5c0ce7037fe13`
- PR #100 Academic Refresh capability payload-bound merge: `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`
- PR #100 patch HEAD: `47aa3d65f0abecd99bdc6bdec25bbeb21c3ea285`

PR #100 preserved the ordinary per-entity payload ceiling at **16384 bytes** and added a **32768-byte** ceiling only for the exact admitted tuple `vu_moodle / source_capabilities / source_capability_snapshot`. The observed production capability snapshot was **17197 bytes**.

## Verification

Local Windows verification at the patch HEAD:

- focused tests: **26/26 PASS**
- VU Moodle connector: **88/88 PASS**
- Jarvis Core: **1135/1135 PASS**
- full `npm run verify`: PASS
- working tree: clean

Hosted verification:

- pre-merge gate #729, run `36262231013`: all four Ubuntu/Windows × Node 22.16/22.23 jobs PASS
- post-merge gate #730, run `36263080497`: all four jobs PASS

## Local deployment

The local checkout was fast-forwarded to exact main `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`, then only the Scheduled Task `Jarvis Academic Refresh MCP` was restarted.

After restart:

- local endpoint: `127.0.0.1:8765`
- `/healthz`: healthy
- service: `jarvis-academic-refresh`
- version: `academic-refresh-mcp-adapter-v1`
- provider acquisition performed: false
- production World State modified: false
- separate Moodle tunnel modified: false

## Secure tunnel

Profile `jarvis-academic-refresh` passed tunnel-client doctor and started successfully. The MCP session initialized against `http://127.0.0.1:8765/mcp`, tunnel metadata was fetched, and the tunnel runtime reported started.

## Real ChatGPT tool-call proof

ChatGPT invoked `jarvis_academic_refresh` through the installed plugin.

The real call returned:

- wire version: `academic-refresh-mcp-wire-v1`
- kind: `academic_refresh`
- outcome: **success**
- read mode: `read_current_admitted_state`
- provider acquisition performed: false
- external write authorized: false
- model action authority: none
- Gmail remains health-only
- global absence claim allowed: false

The previous `morning_payload_json_limit_exceeded` failure did not recur.

The full route is therefore proven:

`ChatGPT -> Secure MCP Tunnel -> tunnel-client -> 127.0.0.1:8765/mcp -> jarvis_academic_refresh -> read-only production World State materialization`

## Current freshness

The successful read did not contact providers and reported:

- coverage: partial
- fresh verified sources: none
- Moodle: stale_verified / expired
- Calendar: stale_verified / expired
- Gmail: stale_verified / expired
- Gmail semantic content: unavailable / unauthorized

This is a successful read of admitted stored state, not proof of current provider freshness.

## Remaining operational work

Provider recovery/freshness is now the active problem:

1. Calendar credential health must be re-checked separately: the 2026-09-23 provider-backed attempt identified an expired/revoked refresh token, while the later 2026-09-25 proof recorded Calendar verification. Recover only if the current bounded health probe fails.
2. Gmail requires the integrated explicit query-contract rebootstrap before the changed Teams sender-routing query can become the current checkpoint contract.
3. Moodle/Calendar/Gmail provider acquisition and verified promotion remain explicit live operations.
4. The authoritative ACQ-1 two-cycle proof remains a separate explicit authorization boundary.

## Conclusion

**PASS — Academic Refresh MCP is proven end-to-end from ChatGPT to the local read-only production state at main `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`.**

The payload-bound defect is closed. Provider freshness remains stale/partial and is the next operational concern.
