# Morning Shadow ↔ Google Calendar Production Gate

Status: **offline implementation gate**

Date: **2026-09-05**

## Purpose

Google Calendar is now a verified canonical local production World State source. This gate proves that the production Morning Shadow path consumes that retained Calendar World State correctly **without contacting Google and without exposing Calendar content in the operator proof**.

This is not a provider acquisition gate and not a Calendar write gate.

## Source boundary

The verifier consumes only canonical local World State:

- `google_calendar/<account>/calendar_registry`
- `google_calendar/<account>/calendar_occurrences`

It must not:

- instantiate a Google provider client;
- load Calendar provider credentials;
- access the network;
- refresh Calendar;
- mutate World State;
- create external writes;
- establish schedule absence.

Required process state:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`
- Calendar provider credentials absent from process environment
- generic external-write flags absent from process environment

## Existing production path

The gate verifies the existing architecture rather than introducing a second scheduling implementation:

1. `buildLocalMorningShadowReadModel()` reads the canonical World State;
2. `buildLocalCalendarReadModel()` reads registry and occurrence scopes;
3. `calendar-v1` evaluates retained provider freshness;
4. `calendar-role-v1` classifies calendar planning roles;
5. only `schedule` occurrences enter the planning schedule;
6. reference calendars enter `referenceSchedule` instead;
7. Morning Shadow source health consumes the same Calendar freshness and limitations.

## Role and busy-time policy

`calendar-role-v1` remains conservative:

- primary calendar → schedule by default;
- strongly named timetable/schedule calendar → schedule by default;
- deadline/due calendar → reference-only;
- holiday calendar → reference-only;
- unknown secondary calendar → reference-only plus `calendar_role_unclassified` limitation;
- occurrence whose calendar is absent from verified registry → reference-only plus registry-mismatch limitation;
- explicit role overrides remain possible through the existing read-model contract, but are not invented by this verifier.

The production verifier additionally requires every occurrence to satisfy:

`calendarBlocksTime === (calendarRole === "schedule")`

Therefore a deadline or unknown-secondary calendar cannot silently become busy time merely because it contains timed events.

## Truthful freshness

Calendar production promotion does not refresh provider data and must not make it appear newer.

Current policy:

- registry max age: 24 hours;
- occurrence max age: 1 hour.

A successfully retained Calendar state may therefore be `expired` when Morning Shadow reads it later. This is a valid integration result, not a reason to rewrite timestamps.

When expired:

- Calendar source health becomes `stale_verified`;
- retained events may still be shown as retained evidence;
- source health is degraded;
- absence remains unauthorized;
- a future provider refresh is a separate operation.

## Privacy-minimal proof

The verifier output is deliberately aggregate-only. It may expose:

- projection/checkpoint presence;
- freshness policy/state and age;
- source-health status;
- role-policy id;
- aggregate registry/occurrence counts;
- aggregate schedule/reference role counts;
- aggregate timed/all-day/conflict counts;
- bounded limitation codes;
- safety/authority flags.

It must not return or log:

- calendar ids;
- calendar names;
- event ids;
- provider keys;
- summaries/titles;
- descriptions;
- locations;
- attendees;
- organizer data;
- meeting links.

Regression tests serialize the verifier result and assert that hostile marker values from all of those content classes are absent.

## Success contract

A successful proof reports:

- `status: verified_calendar_morning_shadow_integration`
- `calendarWorldStateConsumed: true`
- registry projection initialized
- occurrence projection initialized
- both checkpoints present where production state provides them
- Morning Shadow role policy aligned with Calendar read model
- Morning Shadow freshness aligned with Calendar read model
- `busyTimeSemanticsBounded: true`
- `providerReadPerformed: false`
- `networkUsed: false`
- `providerClientInstantiated: false`
- `credentialsLoaded: false`
- `providerContentReturnedToOperator: false`
- `providerContentLogged: false`
- `productionWorldStateMutated: false`
- `externalWriteAuthorized: false`
- `calendarWriteAuthorized: false`
- `absenceClaimAllowed: false`
- `scheduleAbsenceClaimAllowed: false`

Freshness may be `fresh`, `expired`, `stale`, or `incomplete` according to retained evidence. Integration success must never manufacture freshness.

## Failure boundary

Fail closed if:

- process is not halt/offline;
- provider credentials are present;
- external-write flags are present;
- Calendar production scopes are unavailable/uninitialized;
- Morning Shadow and Calendar role/freshness contracts diverge;
- busy-time role semantics diverge.

Do not work around such failures by performing a provider read inside this verifier.

## Local production proof sequence after hosted verification

Only after the branch is merged and post-merge CI is green:

1. fast-forward local `main`;
2. keep halt/network=false;
3. remove Calendar credential variables and external-write flags from the process environment;
4. recover canonical production DB path from the retained Calendar stage binding manifest rather than guessing it;
5. set `JARVIS_DB_PATH` to that bound source path;
6. run `jarvis-core/src/cli/verify-morning-shadow-calendar-production.js`;
7. capture only its privacy-minimal JSON;
8. verify parent shell remains halt/network=false;
9. record immutable local proof.

No fresh Google Calendar read is required for this gate.

## Out of scope / next R&D

This gate proves source consumption and role/freshness semantics. It does not yet prove cross-source semantic conflict synthesis between Calendar events and Moodle/manual academic facts.

That later work must reuse the existing exact/manual-confirmed correlation and critical-conflict contracts; fuzzy matching and silent auto-resolution remain forbidden.
