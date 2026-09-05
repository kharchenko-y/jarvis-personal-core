# Morning Brief World State source-health contract v1

Status: **Phase A implemented on the research branch; integration pending hosted CI and review**

## Purpose

Jarvis morning brief must not depend on whether a particular ChatGPT execution context happens to expose a live provider plugin. The authoritative input to the brief should be Jarvis World State plus explicit source-refresh evidence.

The goal is deterministic, epistemically honest behavior when a provider refresh is unavailable, stale, incomplete, or uninitialized.

## Core rule

A failed or unavailable current refresh never means "nothing changed".

Jarvis must distinguish:

1. **current provider refresh evidence** — whether the source was successfully refreshed for this brief cycle;
2. **last verified World State** — the latest durable state that was previously verified for the same bounded source/scope;
3. **freshness** — how old that verified state is relative to source-specific policy;
4. **coverage** — exactly which bounded scope the state proves;
5. **negative-claim authority** — whether the available evidence permits an absence claim for that bounded scope.

`verified empty` is knowledge about an exact bounded scope. `unavailable`, `failed`, `stale`, `incomplete`, and `uninitialized` are limitations/unknowns.

## Target architecture

```text
provider refreshers
  Moodle / Gmail / Calendar / Manual
             |
             v
       Jarvis World State
             |
     deterministic read models
             |
       source-health layer
             |
      Morning Brief model
             |
        delivery surface
```

The delivery surface may be ChatGPT Automation, a future Jarvis runtime, or another UI. Provider access is not required at rendering time if World State already contains recent verified evidence.

## Source-health record

Each source surfaced in the morning brief should expose a compact record with no provider payload:

```text
sourceId
status
refreshAttempted
refreshSucceeded
lastVerifiedAtUnix
ageSeconds
freshnessState
coverageClaim
absenceClaimAllowed
limitations[]
```

Allowed `status` values for v1:

- `fresh_verified` — current/previous verified World State is within freshness policy and no known completeness blocker applies;
- `stale_verified` — verified state exists but is outside freshness policy;
- `refresh_unavailable` — current refresh could not run, but last verified state may still be shown with age/freshness;
- `refresh_failed` — current refresh ran and failed; last verified state may still be shown but must not be presented as newly verified;
- `incomplete` — current or last relevant projection is known incomplete/limited;
- `uninitialized` — no verified World State exists for the source/scope;
- `not_connected` — source is intentionally not connected/configured.

A source-health record must never contain raw provider bodies, HTML, addresses, URLs, attachment metadata, OAuth material, or provider instructions.

The v1 source-health record is an aggregate presentation contract, not an exact source/scope proof. Therefore `absenceClaimAllowed=false` and `teamsAbsenceClaimAllowed=false` are mandatory at this layer for every source. Any legitimate `verified_empty` statement must remain attached to the lower-level bounded source/scope contract that proved it.

## Moodle behavior

Morning brief should read Moodle facts from the existing World State read model, including assignments, submission states, quizzes, announcements, course updates, completion and available course/material context.

If the 05:30 execution context cannot invoke the Moodle provider connector:

- set current refresh status to `refresh_unavailable`;
- retain the most recent verified Moodle World State;
- report its age/freshness;
- continue to use known deadlines/actions only with explicit stale/fresh provenance;
- do not claim "no new Moodle items" after the last verified timestamp;
- do not convert missing provider access into `verified_empty`.

Example rendering intent:

```text
VU Moodle — refresh unavailable
Last verified: 05:24
State age: 6 min
Known assignments/submissions remain available from World State.
Changes after 05:24: unknown.
```

The exact text belongs to the presentation layer; the read model should return structured facts.

## Gmail behavior

Gmail morning-brief integration must use only the approved privacy-minimal World State receipts/health/checkpoint contract.

Requirements:

- source account uses the bounded opaque Gmail source identity;
- current health must remain bound to the approved query-contract fingerprint;
- carried receipts are not treated as freshly provider-verified;
- Gmail completeness never implies Teams completeness or complete VU Outlook forwarding coverage;
- source-health `absenceClaimAllowed` and `teamsAbsenceClaimAllowed` remain false; any future negative claim requires a separately audited exact-scope contract.

The morning brief should not need raw email bodies from World State.

## Calendar behavior

Calendar schedule and reference/deadline calendars remain distinct.

Source health must preserve:

- calendar freshness state;
- role policy;
- schedule vs reference-only semantics;
- limitations or incomplete enumeration.

A stale or unavailable Calendar refresh must not silently remove previously verified events from the brief, but stale events must be labeled as such and conflicts must remain reviewable.

## Manual commitments

Manual commitments are durable user-confirmed facts and are not provider-refresh dependent.

The health layer should distinguish:

- verified/current manual source;
- uninitialized manual source;
- stale/invalid manual source if the existing manual read model reports it.

Confirmed exam/resit commitments remain higher-confidence anchors until explicitly replaced by newer confirmed evidence.

## Brief-level health

The overall brief must not collapse all sources into a single boolean.

Suggested aggregate states:

- `healthy` — all required sources are fresh/verified or intentionally not connected;
- `degraded` — one or more required sources are stale, unavailable, failed or incomplete, but enough verified World State exists to produce a useful brief;
- `insufficient` — required source state is uninitialized or unusable enough that key academic claims cannot be made safely.

The aggregate state is informational only. Per-source health remains mandatory.

## Freshness and negative claims

For every source/scope:

- `fresh` does not automatically mean complete unless the source-specific health contract also proves completeness;
- `stale` means previously verified data may be displayed with age/provenance, not silently dropped;
- `refresh_unavailable` means changes since `lastVerifiedAtUnix` are unknown;
- `refresh_failed` means the failed attempt must not advance verification timestamps/checkpoints;
- `verified_empty` may only be emitted by the source-specific bounded contract that actually proved emptiness;
- aggregate source-health never grants negative-claim authority.

## Implementation plan

### Phase A — source-health read model

Implemented on the research branch as:

`jarvis-core/src/academic/morning-source-health.js`

It is a pure offline deterministic module. It accepts bounded health/freshness inputs rather than provider clients and emits only an allowlisted privacy-minimal source-health shape.

Covered tests include:

- fresh verified source state;
- current refresh unavailable while preserving last-verified age/provenance;
- failed refresh;
- stale state;
- incomplete state;
- uninitialized vs not-connected;
- Gmail false-absence boundary;
- provider-payload/privacy-field stripping;
- aggregate healthy/degraded/insufficient states;
- contradictory refresh-state fail-closed behavior.

### Phase B — integrate into morning-shadow read model

Evolve `morning-shadow-read-model-v2` and `morning-shadow-v3` without silently changing existing consumers.

Prefer an additive version bump and keep old fields only if they remain semantically valid.

Expose:

```text
sourceHealth.moodle
sourceHealth.gmail
sourceHealth.calendar
sourceHealth.manual
overallHealth
```

### Phase C — deterministic text rendering

Update morning-shadow text rendering to show source health compactly and consistently.

Do not expose internal IDs, DB paths, checkpoints, opaque account identifiers or provider payloads to the user-facing brief.

### Phase D — delivery migration

Only after the World State brief path is proven should the 05:30 ChatGPT Automation be simplified to consume/relay the Jarvis-produced brief instead of directly attempting every provider connector itself.

Do not modify production automations during Phases A-C.

## Acceptance criteria

This contract is considered implemented only when:

1. all source-health logic is offline and deterministic;
2. unavailable provider access preserves last verified World State with explicit age/freshness;
3. no unavailable/failed/stale source becomes a negative claim;
4. provider payload/privacy boundaries remain unchanged or narrower;
5. existing Moodle/Calendar/manual semantics remain replay-safe;
6. Gmail false-absence protections remain intact;
7. hosted Ubuntu and Windows CI are green;
8. production morning automation remains unchanged until an explicit migration decision.

## Non-goals

This contract does not:

- add new OAuth scopes;
- authorize provider writes;
- make Gmail or Teams coverage authoritative beyond existing contracts;
- replace source-specific refreshers;
- permit arbitrary remote execution;
- change production automation scheduling by itself.
