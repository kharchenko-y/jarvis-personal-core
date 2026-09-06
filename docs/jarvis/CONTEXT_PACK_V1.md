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

Malformed, ambiguous or non-JSON-safe candidate envelopes fail closed.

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

Current exclusion reasons are:

- `budget_item_limit`;
- `candidate_exceeds_byte_budget`;
- `remaining_byte_budget_insufficient`.

## UNKNOWN / STALE / PARTIAL / conflict preservation

Safety/degradation signals are not silently dropped when their candidate payload is excluded by budget.

`safetyLedger` records every candidate carrying at least one of:

- `knowledge=UNKNOWN`;
- `freshness=STALE`, `EXPIRED` or `UNKNOWN`;
- `coverage=PARTIAL` or `UNKNOWN`;
- one or more conflicts.

Each ledger record includes whether the candidate itself was included and preserves the original conflict objects. ContextPack never chooses a winning side of a conflict.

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

No adapter is included in v1. This keeps the package independent from current email-semantic work and avoids changing World State or existing read-model contracts.

## Verification expectations

Repository handoff requires:

```bash
npm run verify
```

The package adds only standalone source, synthetic fixtures, tests and this design/integration note. No live provider proof is required or permitted for v1.
