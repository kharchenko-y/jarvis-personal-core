# Source Health Diagnostics v1 — Standalone Integration Contract

Status: DEV LAB 2 integration candidate; not integrated architecture

Origin workstream: `dev-lab-2 / reliability-lab`

Target branch: `reliability/source-health-diagnostics-v1`

Authorization baseline: `main@0288a9647761b6b53419ec2627538789c15966a6`

Live branch base after required divergence/collision analysis: `main@4133b48d08087f98af29321f79cb2e70b278864d`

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

All timestamps are Unix seconds supplied by the caller. `evaluatedAtUnix` is also supplied rather than read from wall-clock time so repeated evaluation is deterministic.

The envelope is strict. Unknown top-level fields fail closed. This intentionally prevents callers from silently passing raw provider payloads or arbitrary metadata blobs through the diagnostics layer.

## Independent axes

The following are independent and are never collapsed into a single authority score:

- `health`
- `freshness`
- `coverage`
- `absenceAuthority`

Valid examples include:

```text
fresh + partial
stale + complete
healthy + absenceAuthority=false
degraded + old successful observation
```

The implementation intentionally does not produce a global source score, trust score, or provider precedence ranking.

## Time semantics

`lastSuccessfulObservation` and `lastRefreshAttempt` are separate facts.

A failed refresh:

- does not advance `lastSuccessfulObservation`;
- does not become fresh evidence;
- does not prove that nothing changed;
- may coexist with an older successful observation retained as historical evidence.

Missing timestamps are surfaced under `unknowns`; they are not fabricated.

Timestamps more than 300 seconds in the future relative to `evaluatedAtUnix` are surfaced as warnings plus temporal unknowns. Diagnostics does not rewrite them.

## Absence semantics

Diagnostics never grants absence authority.

It copies the upstream `absenceAuthority` boolean exactly after validation.

When `absenceAuthority=false`, output records `absence_not_authorized` under `notProven`.

When `observationCount=0` and coverage is incomplete/unknown or `absenceAuthority=false`, output records:

```text
zero_observations_do_not_prove_absence
```

`partial` coverage with `absenceAuthority=true` is rejected as contradictory metadata because a partial scope cannot be re-described by this layer as authoritative complete absence.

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

## Contradictory metadata

V1 rejects a small set of cross-field contradictions required by the shared Jarvis invariants, without creating a universal source-health model. Examples:

- failed latest refresh + `health=healthy`;
- failed source/refresh + `freshness=fresh`;
- `absenceAuthority=true` + non-complete coverage;
- successful-observation timestamp later than the latest refresh-attempt timestamp;
- uninitialized health/freshness carrying a successful-observation timestamp;
- `refreshOutcome=not_attempted` carrying a refresh-attempt timestamp.

Other valid mixed-axis combinations are preserved as supplied.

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

## Verification

Standalone verification:

```bash
node --check jarvis-core/src/diagnostics/source-health-diagnostics.js
node --check jarvis-core/test/source-health-diagnostics.test.js
node --test jarvis-core/test/source-health-diagnostics.test.js
```

Repository handoff also requires hosted repository verification (`npm run verify`) through the normal CI gate. Tests are entirely synthetic; no provider/live testing is required or permitted for v1.
