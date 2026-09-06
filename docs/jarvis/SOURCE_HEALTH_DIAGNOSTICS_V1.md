# Source Health Diagnostics v1 — Standalone Integration Contract

Status: DEV LAB 2 integration candidate; pending Main-HQ re-review

Origin workstream: `dev-lab-2 / reliability-lab`

Target branch: `reliability/source-health-diagnostics-v1`

Original authorization baseline: `main@0288a9647761b6b53419ec2627538789c15966a6`

Original package base: `main@4133b48d08087f98af29321f79cb2e70b278864d`

Correction-cycle canonical base: `main@63bce3a149b2053882b4a7b5053ec7ba06d59fce`

## Purpose

Source Health Diagnostics v1 is a deterministic, read-only interpretation layer over already-authoritative source/read-model metadata.

It answers only:

- what states were supplied;
- which bounded metadata fields/reason codes explain the interpretation;
- which facts remain unknown;
- which conclusions are not proven;
- which bounded evidence references support the explanation.

It does **not** determine the real provider state, refresh a source, repair data, raise trust, raise authority, or redefine provider semantics.

## Authority boundary

The output explicitly carries an `authorityBoundary` object declaring that the component is not:

- a source of truth;
- a freshness authority;
- a health authority;
- a coverage authority;
- an absence-authority mutation layer;
- a trust mutation layer;
- a repair layer;
- a provider caller;
- a World State mutator;
- a checkpoint mutator.

Existing Gmail, Moodle, Calendar, Teams, World State, freshness, coverage, and source-health contracts remain upstream and authoritative.

No provider precedence or universal source trust model exists in this package.

## Input envelope

The v1 function is:

```js
interpretSourceHealthDiagnostics(input)
```

Input version:

```text
source-health-diagnostic-input-v1
```

Accepted envelope:

```js
{
  version: "source-health-diagnostic-input-v1",
  source: "bounded.source.id",
  scope: "optional_bounded_scope_id" | null,
  evaluatedAtUnix: 10000,

  health: "healthy" | "degraded" | "failed" | "unavailable" | "unknown" | "uninitialized",
  freshness: "fresh" | "stale" | "expired" | "unknown" | "uninitialized",
  coverage: "complete" | "partial" | "unknown" | "uninitialized",
  absenceAuthority: false,

  lastSuccessfulObservation: 9900 | null,
  lastRefreshAttempt: 9950 | null,
  refreshOutcome: "success" | "failed" | "partial" | "unknown" | "not_attempted",
  failureCode: "bounded_code" | null,

  observationCount: 0 | null,
  sourceReasons: ["bounded_upstream_reason_code"],
  evidenceRefs: ["bounded:reference"]
}
```

All timestamps are Unix seconds supplied by the caller. `evaluatedAtUnix` is caller-supplied rather than read from wall-clock time so repeated evaluation is deterministic.

The envelope is strict. Unknown top-level fields fail closed. This intentionally prevents callers from silently passing raw provider payloads or arbitrary metadata blobs through the diagnostics layer.

## Independent axes

These facts remain independent:

- `health`;
- `freshness`;
- `coverage`;
- `absenceAuthority`;
- latest refresh-attempt facts;
- last successful-observation facts.

Diagnostics copies/interprets supplied classifications. It does not infer one axis from another.

Valid mixed states include, among others:

```text
fresh + partial
stale + complete
healthy + absenceAuthority=false
degraded + old successful observation
failed refresh + health=healthy
failed refresh + freshness=fresh
health=failed + freshness=fresh
health/freshness=uninitialized + historical successful observation
```

Those combinations may have source-specific meanings upstream. The generic diagnostics layer has no authority to reject them merely because the axes differ.

The implementation intentionally does not produce a global source score, trust score, provider precedence ranking, or alternate health/freshness registry.

## Failed-refresh semantics

`lastSuccessfulObservation` and `lastRefreshAttempt` are separate facts.

A failed latest refresh proves only that the latest attempt did not produce new successful evidence.

A failed refresh:

- does not advance `lastSuccessfulObservation`;
- does not itself become successful evidence;
- does not prove that nothing changed;
- does not by itself change or invalidate upstream `health`;
- does not by itself change or invalidate upstream `freshness`;
- does not erase an earlier successful observation;
- may coexist with previously observed data that upstream still classifies as fresh.

When `refreshOutcome=failed`, diagnostics emits:

```text
last_refresh_failed
nothing_changed_not_proven
```

If a historical success exists, diagnostics also emits:

```text
historical_success_retained
```

These explanations do not reclassify health or freshness.

Missing timestamps are surfaced under `unknowns`; they are not fabricated.

Timestamps more than 300 seconds in the future relative to `evaluatedAtUnix` are surfaced as warnings plus temporal unknowns. Diagnostics does not rewrite them.

## Absence semantics

Diagnostics never grants absence authority.

It copies the upstream `absenceAuthority` boolean exactly after envelope validation.

When `absenceAuthority=false`, output records `absence_not_authorized` under `notProven`.

When `observationCount=0` and coverage is incomplete/unknown or `absenceAuthority=false`, output records:

```text
zero_observations_do_not_prove_absence
```

`absenceAuthority=true` with any non-`complete` coverage is universally inconsistent inside this envelope and fails closed.

## Universal fail-closed rules

Cross-field rejection is deliberately limited to contradictions that follow from the generic envelope itself rather than provider-specific assumptions.

V1 rejects:

- `absenceAuthority=true` when `coverage != complete`;
- `lastSuccessfulObservation > lastRefreshAttempt` when both timestamps are present;
- `refreshOutcome=not_attempted` when a `lastRefreshAttempt` timestamp is present;
- a non-null `failureCode` with a refresh outcome that is not `failed`, `partial`, or `unknown`;
- malformed or unsupported fields/enums;
- values outside the documented bounds/privacy-safe identifier shapes.

V1 specifically does **not** reject solely because of:

- `refreshOutcome=failed + health=healthy`;
- `refreshOutcome=failed + freshness=fresh`;
- `health=failed + freshness=fresh`;
- `health=uninitialized` and/or `freshness=uninitialized` with a historical successful observation.

Those are interpretation inputs, not generic contradictions.

## Output

Output version:

```text
source-health-diagnostics-v1
```

The returned object contains:

- the supplied independent axes;
- the two separate timestamps;
- refresh outcome and observation count;
- deterministic `reasons[]`;
- deterministic `warnings[]`;
- deterministic `unknowns[]`;
- deterministic `notProven[]`;
- sorted/deduplicated bounded `evidenceRefs[]`;
- explicit non-authority assertions.

Each explanation item is a frozen object:

```js
{
  code: "stable_machine_code",
  axis: "field_or_boundary",
  message: "bounded diagnostics-owned explanation"
}
```

No raw provider text is copied into diagnostic messages.

## Determinism

Determinism is enforced by:

- caller-supplied evaluation time;
- strict finite enums;
- sorted/deduplicated upstream reason codes;
- sorted/deduplicated evidence references;
- stable explanation ordering by code/axis;
- no random values;
- no provider calls;
- no environment-derived state;
- no input mutation.

Repeated evaluation of the same input returns structurally identical output.

## Bounds and privacy

V1 bounds:

- source ID: 80 characters;
- scope ID: 120 characters;
- upstream reason codes: maximum 12;
- evidence references: maximum 16;
- reason/failure code length: 120 characters;
- evidence reference length: 160 characters;
- observation count: maximum 1,000,000,000;
- materially-future timestamp tolerance: 300 seconds.

Oversized arrays/counts fail closed. Unknown enums and unsupported fields fail closed.

Identifiers permit only restricted character sets. URL-like evidence references containing `/` are rejected. Raw email bodies, subjects, addresses, calendar contents, Moodle page content, URLs, tokens, credentials, and provider payloads are neither required nor accepted by the v1 envelope.

## Out of scope

V1 does not integrate into or modify:

- World State schema;
- store;
- replay;
- migrations;
- checkpoint logic;
- providers/connectors;
- Gmail;
- Moodle;
- Calendar;
- Teams;
- Morning Shadow;
- ContextPack;
- LLM/prompt layers;
- UI;
- notifications;
- production databases.

It also does not modify source-specific freshness, health, coverage, authority, or provenance contracts.

## Correction-cycle regression contract

The Main-HQ independence correction explicitly requires positive regression coverage for:

- failed refresh + healthy + retained historical success;
- failed refresh + fresh previous observation;
- current health failed + still-fresh previous observation;
- uninitialized health/freshness + historical successful observation;
- failed refresh still emitting `nothing_changed_not_proven`;
- universal contradictions still failing closed;
- deterministic repeated output;
- no input mutation.

All fixtures remain synthetic.

## Verification

Standalone verification:

```bash
node --check jarvis-core/src/diagnostics/source-health-diagnostics.js
node --check jarvis-core/test/source-health-diagnostics.test.js
node --test jarvis-core/test/source-health-diagnostics.test.js
```

Repository handoff also requires a fresh pull-request-triggered Jarvis Verification Gate on Ubuntu and Windows using Node 22.16.0 under `halt` / `network=false`.

No provider/live testing is required or permitted for v1.

## Architectural statement

**Source Health Diagnostics remains interpretation-only and does not own or elevate health, freshness, coverage, trust, or absence authority.**
