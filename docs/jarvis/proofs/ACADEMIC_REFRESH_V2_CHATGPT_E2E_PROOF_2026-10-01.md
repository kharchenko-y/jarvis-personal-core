# Academic Refresh v2 — Local Deployment and ChatGPT E2E Proof

Date: **2026-10-01**

## Scope

This proof records deployment of the already-reviewed and merged Academic Refresh v2 implementation to the existing local Windows read-side runtime, followed by a real ChatGPT -> Secure MCP Tunnel -> local MCP read.

This is a read-side deployment/transport proof only. It grants no provider-read, provider-write, OAuth, World State mutation, absence, LLM-action, notification, or external-write authority.

## Canonical repository baseline

- repository: `MarilynMonroe11/jarvis-personal-core`
- reviewed implementation head: `2dce35976847aea44407c1bdceab4a1a864ee541`
- PR: **#108 — Academic deadline review v1 and Academic Refresh v2**
- merge commit / canonical main: `b9abe146b404de14d66257ec08865ba6d2fa2629`
- Astra implementation review: **PASS**
- protected pre-merge hosted verification: all four Ubuntu/Windows Node matrix jobs passed
- protected post-merge Verification Gate #770: all four Ubuntu/Windows Node matrix jobs passed

## Local deployment binding

The production Academic Refresh MCP listener on `127.0.0.1:8765` was traced to the existing detached local activation checkout.

Before deployment:

- deployment checkout HEAD: `339499ecbb84d708a7288e5e7dd68027994d153d`
- checkout state: detached HEAD
- tracked state: clean
- Scheduled Task: `Jarvis Academic Refresh MCP`

The deployment checkout was fetched and pinned directly to:

`b9abe146b404de14d66257ec08865ba6d2fa2629`

The deployment remained detached intentionally so the runtime is pinned to the exact reviewed/merged commit rather than a moving branch name.

## Local verification before restart

Full repository verification completed successfully after pinning and before runtime restart:

- VU Moodle connector: **88 passed / 0 failed**
- Jarvis Core: **1218 passed / 0 failed**
- full `npm run verify`: **PASS**
- tracked mutation after verification: **NONE**

Verification ran with the ordinary safe parent boundary:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`
- provider credentials and external-write flags removed from the verification process

## Clean read-side restart

The existing Scheduled Task was stopped and the local read-side listener was allowed to terminate before the task was restarted.

After restart:

- `GET /healthz` returned `ok=true`
- service: `jarvis-academic-refresh`
- adapter version: `academic-refresh-mcp-adapter-v2`
- Scheduled Task state: `Running`
- `LastTaskResult=267009` (`0x41301`, task currently running)

No provider acquisition or World State mutation was performed by this restart.

## Real ChatGPT E2E read

A real ChatGPT Academic Refresh connector call was then executed through the existing Secure MCP Tunnel to the local read-side.

Observed public result:

- wire version: `academic-refresh-mcp-wire-v2`
- kind: `academic_refresh`
- core version: `academic-refresh-v2`
- outcome: `success`
- read mode: `read_current_admitted_state`
- `providerAcquisitionPerformed=false`
- `checkpointComparisonPerformed=false`
- `temporalDeltaComputed=false`
- `noChangesClaimAllowed=false`

All configured source bindings were represented.

## Deadline-review public proof

The v2 public Moodle state included the additive:

`deadlineConflictReviews`

Observed review inventory:

- version: `academic-deadline-review-v1`
- policy: `academic-deadline-review-policy-v1`
- timezone: `Europe/Vilnius`
- total: **1**
- retained: **1**
- omitted: **0**
- truncated: **false**
- absence claim allowed: **false**

The retained review was assignment **3056** in Arqus Plurilingualism:

- title: `3rd Self-reflection until 21st of December`
- action state: `action_required`
- raw timing: `overdue_open`
- source conflict: `title_structured_deadline_conflict`
- detection confidence: `high`
- planning applicability: `applicable_current_effective_deadline`
- review required: **true**
- winner selected: **false**
- urgency adjustment authorized: **false**

The same assignment remained visible in urgent/next action material with `sourceQueue=conflict_review`; the review did not suppress or rewrite the raw urgency.

## Current source freshness truth

This proof did not refresh providers.

The admitted state remained conservative:

- coverage: `partial`
- fresh verified sources: none
- Moodle: `stale_verified / expired`
- Calendar: `stale_verified / expired`
- Gmail: `stale_verified / expired`
- Gmail semantic mode: health-only
- global absence claim: forbidden

Therefore this proof establishes deployment and read-path correctness only. It does not establish current provider freshness.

## Disposition

**Academic Refresh v2 is merged, locally deployed, and real ChatGPT E2E proven.**

The active next boundary is still provider freshness / supervised acquisition, not MCP transport.

## Critical invariant

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**
