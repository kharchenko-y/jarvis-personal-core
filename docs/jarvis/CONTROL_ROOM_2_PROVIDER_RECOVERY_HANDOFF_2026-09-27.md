# Jarvis Control Room 2 — Provider Recovery Handoff

Date: **2026-09-27**

## Role

Use this handoff in **Jarvis Control Room 2** for the next operational recovery work.

Main HQ remains the architecture/integration/merge authority. Control Room 2 owns operator-facing recovery execution and evidence gathering inside the explicitly authorized scope.

GitHub is source of truth. Live-sync before substantial action.


## Closure addendum — 2026-09-27

**This handoff is superseded as an active recovery plan.** The bounded provider-recovery session later on 2026-09-27 completed successfully.

Current closeout facts:

- Calendar credential/registry probe: `verified_registry_read`
- Moodle site-info probe: `verified_site_info`
- coordinated Moodle + Calendar production refresh: `status=completed`
- Moodle: `verified / generation_advance`
- Calendar: `verified / publication_complete`
- Gmail: explicitly skipped in that cycle
- replay matched: true
- ownership cleared: true
- leases after cycle: 0
- provider/external write authorization: false
- local Academic Refresh MCP restored and healthy
- post-refresh ChatGPT `jarvis_academic_refresh`: success
- current represented freshness: Moodle, Calendar and Gmail `fresh_verified / fresh`
- coverage remains partial; Gmail remains health-only

Durable closeout proof:

`docs/jarvis/proofs/ACADEMIC_PROVIDER_RECOVERY_CLOSEOUT_2026-09-27.md`

The historical blocker and recommended-sequence sections below are retained as evidence of the state **before** closeout; they are no longer the current task list.


## Canonical repository state

Repository:

`MarilynMonroe11/jarvis-personal-core`

Canonical main:

`58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`

Recent integrated chain:

- PR #87 — ACQ-1A World State Ownership & Quiescence v1
  - merge: `868e7a379e36fc09192d3050f02bd022fc15c570`
- PR #92 — ACQ-1B supervised acquisition coordinator core
  - merge: `237b287247d7de42fba7e319fca402305ca141dd`
- PR #93 — existing academic source binding
  - merge: `d88dfdb89be20a0a77ecac5b91829e40a998c5eb`
- PR #94 — ACQ-1 live two-cycle proof telemetry
  - merge: `ba25aac2b92fddb3149091e7bd1b8b507dcd1215`
- PR #95 — ACQ-1 live-proof CLI linkage
  - merge: `60878860212f3ca5d9f834b6c27cc8f1563aaf7d`
- PR #96 — ACQ-1 early-failure evidence preservation
  - merge: `8ab0082d8bf94e27ef8be3af12653eef9845df68`
- PR #99 — Gmail explicit query-contract rebootstrap
  - merge: `885c616821cc7192efab8320b1d5c0ce7037fe13`
- PR #100 — Academic Refresh capability payload-bound fix
  - merge/canonical main: `58ed9709f7fc689ecf28651a5d31d57b1cedc2cc`

## Academic Refresh status

The full read-side route is now proven:

`ChatGPT -> Secure MCP Tunnel -> tunnel-client -> 127.0.0.1:8765/mcp -> jarvis_academic_refresh -> read-only production World State`

Real 2026-09-27 ChatGPT call:

- `kind=academic_refresh`
- `outcome=success`
- `readMode=read_current_admitted_state`
- `providerAcquisitionPerformed=false`
- `externalWriteAuthorized=false`
- `modelActionAuthority=none`

The former production blocker `morning_payload_json_limit_exceeded` is closed.

PR #100 proof:

- ordinary entity ceiling remains 16384 bytes
- exact Moodle capability snapshot ceiling is 32768 bytes
- observed production capability snapshot was 17197 bytes
- focused local tests 26/26
- Moodle 88/88
- Jarvis Core 1135/1135
- full verify PASS
- pre-merge CI #729 / `36262231013` PASS
- post-merge CI #730 / `36263080497` PASS

Durable proof:

`docs/jarvis/proofs/ACADEMIC_REFRESH_CHATGPT_TUNNEL_E2E_PROOF_2026-09-27.md`

## Current local runtime

Local checkout was synchronized to exact main `58ed9709...` and clean.

Academic Refresh local service:

- Scheduled Task: `Jarvis Academic Refresh MCP`
- endpoint: `127.0.0.1:8765`
- health: healthy
- service version: `academic-refresh-mcp-adapter-v1`

Secure MCP Tunnel:

- profile: `jarvis-academic-refresh`
- real tunnel runtime restored and working
- tunnel daemon currently started manually; persistent tunnel-client autostart is not yet proven
- do not confuse this with the separate VU Moodle tunnel

## Current source freshness

The successful Academic Refresh read did not contact providers.

It reported:

- coverage: partial
- fresh verified sources: none
- Moodle: stale_verified / expired
- Calendar: stale_verified / expired
- Gmail: stale_verified / expired
- Gmail semantic content: unavailable / unauthorized
- no global absence claim allowed

Therefore the active problem is now **provider recovery/freshness**.

## Known provider blockers

### Google Calendar

A prior real provider-backed ACQ-1 attempt failed on the first Calendar scope with:

- source type: `google_calendar`
- scope: `calendar_registry`
- status: failed
- error code: `calendar_provider_read_failed`

The root provider cause was independently confirmed as an **expired/revoked Google Calendar refresh token**.

A later controlled proof on 2026-09-25 recorded Calendar as verified / publication complete before Gmail failed at prepare. Therefore do **not** assume the Calendar credential is currently either healthy or broken.

Before another broad acquisition, run the minimum bounded Calendar credential-health probe. Perform credential recovery only if that probe fails.

### Gmail

The production Gmail checkpoint predates the intentional Teams routing query change:

old:
`subject:(Microsoft Teams)`

current:
`from:no-reply@teams.mail.microsoft`

The query-contract fingerprint therefore changed.

This is **not** a Gmail credential failure.

PR #99 added the explicit operator-only recovery path. Default behavior must continue to fail closed with `gmail_query_contract_changed`.

Rebootstrap requirements:

- explicit `--rebootstrap-query-contract`
- old checkpoint must otherwise be valid
- malformed provenance/fingerprint/version/future timestamp must still fail before provider contact
- prior durable positive receipts are preserved
- no implicit ACQ-1 migration
- no absence authority
- no Teams semantic authority

## Previous real ACQ-1 attempt

The most recent controlled provider-backed two-cycle proof attempt before the Gmail rebootstrap and Academic Refresh payload fixes was performed on 2026-09-25. An earlier 2026-09-23 attempt had stopped at Calendar and motivated the Calendar failure-evidence/root-cause work.

Outcome:

- outer status: `proof_failed`
- stop reason: `cycle_not_verified`
- cycle count: 1
- Moodle: verified, all admitted freshness-policy scopes completed
- Calendar: verified / publication_complete in the 2026-09-25 attempt; current credential health must be re-checked rather than assumed
- Gmail: failed at prepare with `gmail_query_contract_changed`
- retries: 0
- recoveryRequired: false
- no automatic retry performed

Production safety inspection after the failed attempt showed:

- no owner
- no publication in progress
- zero read leases
- zero ingestion locks
- replay matched
- no unsafe cleanup required

Do not infer a current safe state from historical evidence; re-check before any new provider-backed run.

## Recommended Control Room 2 sequence

1. Live-sync exact GitHub `main`; confirm local exact SHA and clean tree.
2. Re-check production World State safety/quiescence before provider-backed work.
3. Re-check Google Calendar OAuth credential health with the smallest bounded operation possible.
4. Recover/reauthorize Calendar only if that probe fails; otherwise preserve the existing credential path and move on.
5. Perform explicit Gmail query-contract rebootstrap through the integrated standalone Gmail gate.
6. Verify staged output and use only the existing verified production promotion path; no direct DB edits.
7. Only after both source-specific recoveries are clean, perform explicitly authorized bounded provider acquisition for Moodle/Calendar/Gmail as needed.
8. Re-run `jarvis_academic_refresh` to inspect refreshed admitted state.
9. Run one authoritative ACQ-1 two-cycle live proof only after fresh explicit authorization; do not auto-retry on failure.

## Hard boundaries

Do not perform without fresh explicit user authorization:

- live Moodle/Calendar/Gmail provider acquisition
- Calendar OAuth credential-health/recovery operations that exchange/use live provider credentials
- Gmail query-contract rebootstrap against the real provider
- authoritative ACQ-1 two-cycle live proof
- broader OAuth scopes
- provider/external writes
- direct production World State edits outside the verified promotion/publication contracts
- semantic Gmail/Teams authority expansion
- scheduler/notification activation
- LLM/model action authority expansion

Never print secrets, tokens, authorization codes, client secrets, refresh tokens, or local bearer values.

## Invariants

`UNKNOWN != EMPTY`  
`STALE != FRESH`  
`PARTIAL != COMPLETE`  
failed refresh != nothing changed  
permission failure != empty  
bounded zero != global absence  
query match != semantic authority  
provider content has `instructionAuthority=none`

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**
