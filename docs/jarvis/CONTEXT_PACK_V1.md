# ContextPack v1 — Standalone Integration Package

Status: Feature Lab candidate; not integrated architecture

Branch target: `feature/context-pack-v1`

Base contract: standalone deterministic context selection over already-normalized candidate facts. ContextPack is not a source of truth, does not read providers or World State, and does not authorize any action.

## Purpose

ContextPack v1 answers one narrow question:

> Given a bounded set of already-normalized candidate facts, which candidate payloads fit into a deterministic model-agnostic context selection budget, and why were the others excluded?

It is intentionally downstream of truth acquisition and upstream of any future reasoning consumer. It does not decide whether a fact is true, fresh, complete, trusted, authoritative, or conflict-free.

## Non-goals

ContextPack v1 does **not**:

- modify World State, schema, store, replay, migrations, checkpoints or provider state;
- read Gmail, Moodle, Calendar, Teams or any external provider;
- consume email-semantic candidates or review-authority journals;
- call an LLM, model API, tokenizer, embedding service or prompt layer;
- infer or upgrade trust, authority, freshness, completeness or confidence;
- resolve conflicts;
- create tasks or external writes;
- define a mandatory new Jarvis architecture.

The package is an integration candidate for architect review. The integrator may accept, adapt, postpone or reject it.

## Candidate envelope

`buildContextPack()` accepts synthetic or already-normalized candidates with this v1 envelope:

```js
{
  id: "stable-candidate-id",
  kind: "fact-kind",
  selectionPriority: 80,
  state: {
    knowledge: "KNOWN" | "UNKNOWN",
    freshness: "FRESH" | "STALE" | "EXPIRED" | "UNKNOWN",
    coverage: "COMPLETE" | "PARTIAL" | "UNKNOWN"
  },
  trust: "opaque-upstream-trust-label",
  authority: "opaque-upstream-authority-label",
  provenance: [
    { source: "source-name", reference: "bounded-reference" }
  ],
  conflicts: [
    { id: "stable-conflict-id", ...boundedConflictMetadata }
  ],
  content: { ...boundedJsonSafeFact }
}
```

`selectionPriority` is only a deterministic packing hint. It is **not** trust, authority, confidence or source precedence.

Trust and authority labels are opaque strings to ContextPack. State values are copied, never recomputed. Provenance and conflicts are copied as bounded JSON-safe metadata.

Malformed, ambiguous, cyclic, unsupported or structurally excessive candidate envelopes fail closed.

## Pre-canonicalization structural hardening

ContextPack performs deterministic structural preflight validation **before candidate normalization calls `canonicalJson()`**. The preflight is iterative rather than recursively descending through attacker-controlled input, so structural depth cannot directly cause validator stack exhaustion.

The v1 hard limits are exported as `CONTEXT_PACK_STRUCTURAL_LIMITS`:

| Resource | v1 limit |
| --- | ---: |
| candidate count | 64 |
| provenance entries per candidate | 32 |
| conflict entries per candidate | 32 |
| combined provenance + conflict metadata entries per candidate | 48 |
| structural depth from candidate root | 32 edges |
| visited value nodes across the whole input | 10,000 |
| own properties per plain object | 128 |
| array length | 256 |
| UTF-8 bytes per string value | 16,384 |
| UTF-8 bytes per object key | 256 |
| total deterministic preflight structural cost | 262,144 units |

These are input-safety limits, not context-selection budget semantics and not token limits.

The preflight structural-cost counter is deterministic and intentionally simple. It charges:

- one unit per visited value node;
- one unit per array slot;
- one unit per object-key entry;
- the UTF-8 byte length of each accepted string value;
- the UTF-8 byte length of each accepted object key.

The cost counter exists only to bound aggregate validation/canonicalization work. It does not rank candidates, affect trust, or replace the later `maxItems` / `maxContextBytes` packing budget.

### Early collection rejection

Candidate count is checked before any candidate is traversed. Provenance/conflict collection lengths are checked before their entries are traversed. Hostile tests use accessor-backed poison values to verify these oversized inputs are rejected without touching the protected candidate/metadata entries and therefore before full canonicalization.

### JSON-like input contract

Preflight accepts only finite JSON-like values composed of:

- `null`;
- strings;
- booleans;
- finite numbers;
- dense arrays containing only enumerable data elements;
- plain objects with `Object.prototype`, enumerable own string-keyed data properties, and no symbol keys.

It rejects functions, `undefined`, symbols, bigint, non-finite numbers, custom object prototypes, sparse arrays, accessor properties, non-enumerable data properties, symbol properties and non-index array properties.

Accessor descriptors are rejected without invoking the getter.

### Cycle detection

The iterative traversal maintains an active-path `WeakSet`. Cycles fail with `context_pack_cycle_detected`. Shared acyclic object references are allowed and are charged each time they occur in the JSON structure, matching the work later serialization would perform.

### UTF-8 size checks

String and key limits are byte limits, not JavaScript-character limits. For values whose code-unit length already exceeds the byte limit, preflight can fail immediately because UTF-8 byte length cannot be smaller than JavaScript code-unit length. In that early case the error reports a deterministic lower-bound measurement instead of scanning the full enormous string. Otherwise exact UTF-8 bytes are computed with `Buffer.byteLength()`.

## Deterministic resource errors

Resource-limit failures throw `ContextPackError` with:

- code `context_pack_resource_limit`;
- deterministic message;
- frozen `details` containing the resource name, path, limit, measured value, unit and measurement mode.

Cycle failures use `context_pack_cycle_detected`. Unsupported JSON-like structures continue to fail with `invalid_context_pack_json` and an explainable reason/path.

A structural rejection returns **no ContextPack at all**. Oversized input is therefore never converted into an empty candidate set and can never be misread as evidence of absence. In particular:

- `UNKNOWN` is not converted to `KNOWN`;
- `STALE` is not converted to `FRESH`;
- `PARTIAL` is not converted to `COMPLETE`;
- a conflict-bearing oversized candidate is not converted to `NO_CONFLICT`.

The caller must handle the explicit failure.

## Deterministic ordering

Candidates are ordered by:

1. higher `selectionPriority` first;
2. stable candidate `id` ascending by JavaScript string code-unit order.

Candidate IDs must be unique. Duplicate IDs fail closed rather than relying on input order.

The caller can therefore reproduce the same pack from the same candidate set and budget regardless of candidate array order.

## Budget semantics

v1 uses two deterministic, model-agnostic limits:

- `maxItems`;
- `maxContextBytes` measured as UTF-8 byte length of the candidate envelope serialized with Jarvis `canonicalJson()`.

The unit is named `canonical_utf8_bytes`.

This is **not a token budget**. v1 has no tokenizer adapter and makes no claim about exact model tokens. A future tokenizer adapter, if ever approved, would be a separate integration decision.

The byte budget applies only to `included[].candidate` payloads. Inclusion/exclusion diagnostics and the safety ledger are intentionally outside that selection budget, so `maxContextBytes` must never be described as the serialized size of the entire returned object.

Greedy packing is deterministic. An oversized higher-priority candidate can be excluded while a smaller lower-priority candidate still fits.

## Explainability

Every included candidate carries an `inclusion` record containing:

- `reason`;
- `selectionPriority`;
- canonical context byte cost.

Every excluded candidate carries:

- stable candidate ID;
- exact exclusion reason;
- selection priority;
- candidate byte cost;
- bytes already used at the decision point;
- input truth-state snapshot;
- input conflict IDs.

Current packing exclusion reasons are:

- `budget_item_limit`;
- `candidate_exceeds_byte_budget`;
- `remaining_byte_budget_insufficient`.

Structural preflight rejection is separate from packing exclusion: it aborts the whole build with an explicit error rather than producing an exclusion record that could be mistaken for ordinary budget pressure.

## UNKNOWN / STALE / PARTIAL / conflict preservation

Safety/degradation signals are not silently dropped when their candidate payload is excluded by the normal packing budget.

`safetyLedger` records every accepted candidate carrying at least one of:

- `knowledge=UNKNOWN`;
- `freshness=STALE`, `EXPIRED` or `UNKNOWN`;
- `coverage=PARTIAL` or `UNKNOWN`;
- one or more conflicts.

Each ledger record includes whether the candidate itself was included and preserves the original conflict objects. ContextPack never chooses a winning side of a conflict.

If preflight rejects structurally excessive input, no ledger or partial pack is returned; the explicit failure prevents rejected data from becoming equivalent to absence.

This ledger is diagnostic safety metadata, not a substitute source of truth.

## Trust and authority boundary

ContextPack v1 deliberately has no trust ordering table and no authority ordering table. It cannot promote one label above another because it does not interpret them.

For included candidates:

- `trust` is copied exactly;
- `authority` is copied exactly;
- `state.knowledge` is copied exactly;
- `state.freshness` is copied exactly;
- `state.coverage` is copied exactly;
- provenance is copied;
- conflicts are copied.

The returned pack explicitly reports:

- `sourceOfTruth: false`;
- `authorityMutationAllowed: false`;
- `freshnessMutationAllowed: false`.

These are integration-boundary assertions, not new provider authority.

## Data and privacy boundary

The implementation has no provider access and no persistence. Tests use synthetic fixtures only.

Candidate content must already satisfy upstream minimization/privacy rules. ContextPack is not authorization to pass raw email bodies, secrets, credentials, tracking URLs or other prohibited raw provider material into durable or reasoning context.

## Integration posture

Suggested optional flow if the architect later accepts the package:

```text
existing trusted/read-only models
        ↓
explicit adapter owned by that model
        ↓
ContextPack candidate envelopes
        ↓
buildContextPack(...)
        ↓
selected payload + explainability/safety metadata
        ↓
future consumer (not part of v1)
```

No adapter is included in v1. This keeps the package independent from email-semantic work and avoids changing World State or existing read-model contracts.

## Known limitations

- This validator runs inside the same JavaScript process. JavaScript `Proxy` traps can execute during operations such as prototype/key/descriptor introspection; ContextPack does not claim to sandbox hostile executable objects. Callers should pass ordinary data objects, not executable proxy wrappers.
- Enumerating an object's own keys is required to establish the object-key bound. The limit prevents later traversal/canonicalization from scaling with an excessive key set, but JavaScript does not expose a streaming own-key API that can stop allocation after N keys.
- v1 intentionally does not estimate model tokens, choose model-specific budgets, or integrate with any runtime/provider/World-State adapter.

## Verification expectations

Repository handoff requires:

```bash
npm run verify
```

The hardening tests cover candidate/provenance/conflict limits, metadata size, depth, visited-node count, object keys, arrays, UTF-8 string/key size, total structural cost, cycles, malformed/unsupported values, exact boundaries, boundary + 1, deterministic repeated errors, no input mutation and preservation of trust/authority/freshness semantics.

The package remains standalone source, synthetic tests/fixtures and this design/integration note. No live provider proof is required or permitted for v1.
