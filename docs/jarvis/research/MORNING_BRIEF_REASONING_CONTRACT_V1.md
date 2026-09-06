# Morning Brief Reasoning Contract v1 — research proposal

Status: **RDS #3 preparation / research only**.

This document is not a runtime contract, not a prompt, not an LLM policy, and not an action policy. It proposes a bounded deterministic reasoning-input envelope that could sit downstream of `morning-brief-context-assembly-v1` in a future Main-HQ RDS #3 architecture decision.

## Purpose

The future reasoning layer needs enough structure to reason over Morning Brief evidence without collapsing independent epistemic meanings into one score, one confidence value, or one selected payload set.

The contract must preserve, independently:

- known fact vs unknown;
- explicit empty vs absence;
- freshness;
- coverage;
- source conflict and unresolved disagreement;
- provenance/source identity;
- source limitations;
- absence not proven;
- historical evidence retained after a failed refresh;
- ContextPack inclusion/exclusion and budget reason;
- trust/authority descriptors without elevation.

The central design rule is:

```text
selection metadata describes packing;
epistemic metadata describes evidence state;
source metadata describes source state;
authority metadata describes what may be inferred or changed.
```

None of those axes may silently substitute for another.

## Hard semantic invariants

A future implementation must preserve all of the following:

```text
priority != truth
freshness != trust
coverage != absence authority
explicit empty != unknown
selected by ContextPack != more authoritative
excluded by budget != false
excluded by budget != irrelevant
historical success != current provider state
failed refresh != nothing changed
conflict present != winner selected
```

Additional required implications:

- `KNOWN + EXPLICIT_EMPTY` means the bounded represented scope is explicitly empty; it does not by itself establish provider-global absence.
- `UNKNOWN` means the contract lacks sufficient evidence to state the represented value; it must not be normalized to an empty array, zero, `false`, or omitted-and-assumed-negative.
- `COMPLETE` coverage describes enumeration of an explicitly defined scope only. It does not create `absenceAuthority=true`.
- `FRESH` says something about recency of the represented evidence only. It does not create health, trust, truth, or authority.
- `STALE` or `EXPIRED` does not erase the retained evidence; it changes the temporal interpretation of that evidence.
- a failed latest refresh does not erase the last successful observation and does not establish that the provider did not change.
- conflicts are evidence objects. They remain visible until an explicitly authorized future conflict-resolution contract exists.

## Proposed envelope

Research version identifier:

```text
morning-brief-reasoning-contract-v1
```

Proposed top-level shape:

```js
{
  version: "morning-brief-reasoning-contract-v1",
  generatedAtUnix,
  sourceAssemblyVersion: "morning-brief-context-assembly-v1",

  sources: [ /* bounded source epistemic records */ ],
  evidence: [ /* bounded evidence records */ ],
  budgetLedger: [ /* bounded ContextPack inclusion/exclusion records */ ],

  authorityBoundary: {
    sourceOfTruth: false,
    trustMutationAllowed: false,
    authorityMutationAllowed: false,
    freshnessMutationAllowed: false,
    coverageMutationAllowed: false,
    absenceAuthorityMutationAllowed: false,
    conflictResolutionAllowed: false
  }
}
```

The envelope deliberately has no global `confidence`, `truthScore`, `trustScore`, `bestSource`, `winner`, or `negativeEvidence` field.

## `sources[]`

Each source record represents source identity and source-level epistemic diagnostics independently from candidate selection:

```js
{
  sourceId,
  sourceType,
  scope,

  health,
  freshness,
  coverage,
  absenceAuthority,

  trust,
  authority,

  latestRefresh: {
    outcome,
    attemptedAtUnix
  },

  historicalEvidence: [
    { observedAtUnix, outcome, evidenceRef }
  ],

  limitations: [
    { code, ...boundedMetadata }
  ],

  notProven: [ /* bounded stable codes */ ]
}
```

### Why source state is separate from evidence state

A source may be stale while an individual synthetic/manual fact has a different explicit freshness axis. A multi-source evidence record may have `freshness=UNKNOWN` even when one upstream source is fresh. Keeping the source table separate prevents a future consumer from inventing a composite freshness/trust relationship.

## `evidence[]`

Each evidence record represents one bounded reasoning unit:

```js
{
  evidenceId,
  kind,
  sourceRefs: [sourceId, ...],

  epistemic: {
    knowledge: "KNOWN" | "UNKNOWN",
    emptiness: "NON_EMPTY" | "EXPLICIT_EMPTY" | "NOT_APPLICABLE",
    freshness: "FRESH" | "STALE" | "EXPIRED" | "UNKNOWN",
    coverage: "COMPLETE" | "PARTIAL" | "UNKNOWN",
    absence: "PROVEN" | "NOT_PROVEN"
  },

  provenance: [
    { source, section, ...boundedMetadata }
  ],

  conflicts: [
    {
      id,
      kind,
      left,
      right,
      resolution: "UNRESOLVED"
    }
  ],

  selection: {
    state: "included" | "excluded",
    reason,
    selectionPriority,
    candidateContextBytes
  },

  payload: <bounded-json> | null,

  authorityBoundary: {
    sourceOfTruth: false,
    trustMutationAllowed: false,
    authorityMutationAllowed: false,
    freshnessMutationAllowed: false,
    coverageMutationAllowed: false,
    absenceAuthorityMutationAllowed: false,
    conflictResolutionAllowed: false
  }
}
```

### Knowledge and emptiness are deliberately separate

The pair is necessary to represent all required cases:

| knowledge | emptiness | Meaning |
|---|---|---|
| `KNOWN` | `NON_EMPTY` | represented scope contains one or more known values |
| `KNOWN` | `EXPLICIT_EMPTY` | represented scope is explicitly empty |
| `UNKNOWN` | `NOT_APPLICABLE` | the value is not established; empty/false must not be inferred |

`UNKNOWN + EXPLICIT_EMPTY` is invalid in the proposed v1 research model because it collapses two contradictory claims.

### Absence is not derived from emptiness

`epistemic.absence` is explicit. An implementation may set `PROVEN` only when a future upstream contract explicitly supplies sufficient absence authority for the exact represented scope. This research package does not define that positive derivation rule.

Therefore this is valid and important:

```text
knowledge = KNOWN
emptiness = EXPLICIT_EMPTY
coverage = COMPLETE
absenceAuthority = false
absence = NOT_PROVEN
```

## `selection`

Selection is a non-epistemic transport/budget axis.

Allowed `reason` values should initially mirror canonical ContextPack reasons rather than invent new semantics:

```text
selected_by_priority_within_budget
budget_item_limit
candidate_exceeds_byte_budget
remaining_byte_budget_insufficient
```

A future reasoning consumer must never rank truth or authority from these values.

The `selectionPriority` field remains useful because it explains why bounded selection happened, but it must remain explicitly documented as a relevance/packing hint only.

## `budgetLedger[]`

The proposed envelope retains a bounded ledger for excluded candidates so that a reasoning consumer can tell the difference between:

```text
not represented because false
not represented because unknown
not represented because ContextPack budget excluded it
```

Proposed record:

```js
{
  evidenceId,
  state: "excluded",
  reason,
  selectionPriority,
  candidateContextBytes
}
```

The ledger is explanatory metadata. It is not negative evidence.

## Conflicts

A conflict must preserve both values and source identity:

```js
{
  id: "...",
  kind: "field_disagreement",
  field: "startsUnix",
  left:  { sourceId: "moodle",   value: 2000100000 },
  right: { sourceId: "calendar", value: 2000200000 },
  resolution: "UNRESOLVED"
}
```

The proposed v1 research contract intentionally has no `winner`, `preferredValue`, or `resolvedValue` field.

If RDS #3 later authorizes resolution, that must be a separate provenance-bearing authority contract rather than an inference from source order, priority, freshness, health, or trust labels.

## Source limitations and `notProven`

Limitations should remain machine-readable bounded codes instead of prose-only warnings.

Examples:

```text
latest_refresh_failed
coverage_partial
provider_unavailable
runtime_capability_denied
```

Likewise, claims that cannot be established should remain explicit:

```text
absence_not_authorized
nothing_changed_not_proven
current_provider_state_not_proven
complete_coverage_not_proven
```

This makes downstream reasoning less likely to convert a warning into a negative fact.

## Historical evidence

Historical successful evidence and latest refresh outcome are separate facts.

Required representation example:

```js
{
  latestRefresh: {
    outcome: "failed",
    attemptedAtUnix: 1999990000
  },
  historicalEvidence: [
    {
      observedAtUnix: 1999900000,
      outcome: "successful_observation",
      evidenceRef: "synthetic:history:1"
    }
  ],
  notProven: [
    "nothing_changed_not_proven",
    "current_provider_state_not_proven"
  ]
}
```

A future reasoning layer may say that historical evidence exists and the latest refresh failed. It may not conclude that the historical value is current merely because it is the latest successful value.

## Proposed research bounds

These are conservative prototype bounds, not a runtime decision:

| Resource | Proposed v1 bound |
|---|---:|
| sources | 8 |
| evidence records | 32 |
| provenance records per evidence | 8 |
| conflicts per evidence | 8 |
| limitations per source | 8 |
| historical evidence records per source | 8 |
| budget ledger records | 64 |
| text field | 1024 UTF-8 bytes |

Rationale:

- the current Morning Brief candidate family count is small and fixed;
- the future reasoning envelope should be smaller than the generic ContextPack structural ceiling;
- safety-bearing metadata should fail closed or remain in a dedicated bounded ledger rather than silently disappear;
- no raw provider body or arbitrary Morning Shadow subtree belongs in this envelope.

This research package does not define final total-byte/depth/node limits. RDS #3 should choose those after deciding whether the envelope is materialized before or after ContextPack selection.

## Required hostile fixtures

The companion synthetic fixture module contains the following mandatory scenarios:

1. **fresh + incomplete coverage** — fresh does not imply complete or authoritative absence;
2. **stale + trusted upstream source** — trust does not rewrite freshness;
3. **conflict + both values preserved** — no implicit winner;
4. **explicit empty + absence not authorized** — empty scope is not global absence;
5. **unknown + no evidence** — unknown is not empty/false;
6. **candidate excluded only because of item/byte budget** — exclusion is not negative evidence;
7. **historical success + failed latest refresh** — historical evidence remains, current state remains not proven;
8. **high selection priority + no authority elevation** — priority remains selection metadata only.

The fixture file also contains a negative-inference matrix covering the major forbidden axis substitutions.

## Adversarial downstream examples

A future reasoning implementation must reject or avoid transformations like:

```text
priority=100                 -> "this is the truest fact"
freshness=FRESH              -> "this source is trusted"
coverage=COMPLETE            -> absenceAuthority=true
items=[]                      -> "nothing exists"
knowledge=UNKNOWN            -> items=[]
ContextPack included         -> "more authoritative"
ContextPack excluded         -> false
failed refresh               -> "nothing changed"
historical successful value  -> "current provider value"
conflict present              -> choose first/most recent/highest-priority value
```

## Relationship to current RDS #2 assembly

Current `morning-brief-context-assembly-v1` already keeps two major paths separate:

```text
ContextPack selects.
Source Health Diagnostics explains.
Assembly does not adjudicate truth.
```

That is a strong base for RDS #3, but one architecture gap remains important:

### Budget-excluded provenance gap

Canonical ContextPack exclusion metadata currently retains:

- candidate ID;
- exclusion reason;
- selection priority;
- candidate byte size;
- state;
- conflict IDs.

The safety ledger retains safety states and conflicts.

However, an excluded candidate is not returned with its full candidate provenance/trust/authority envelope. The current Morning Brief Assembly also does not expose the pre-pack adapted candidate list.

Therefore a future reasoning layer consuming only the current Assembly output cannot reconstruct full provenance/source identity for every budget-excluded candidate without inventing information.

This package does **not** modify ContextPack or Assembly to fix that. It records the gap for RDS #3.

## Unresolved architecture questions

1. **Where is the reasoning envelope materialized?**
   - directly from the current Assembly output; or
   - inside a future Main-HQ composition layer that can see pre-pack candidates plus ContextPack decisions?

2. **How should excluded-candidate provenance be retained?**
   - extend future Assembly output with a bounded pre-pack epistemic ledger;
   - add a separate RDS #3 reasoning projection; or
   - change ContextPack diagnostics in a later, explicitly authorized ContextPack version?

3. **What is the positive rule for `absence=PROVEN`?**
   Current contracts correctly preserve absence authority, but this research package intentionally does not define a cross-source positive absence derivation rule.

4. **Should source health fields be copied verbatim or referenced?**
   Copying simplifies a self-contained reasoning envelope; references reduce duplication but couple the reasoning layer to Source Health Diagnostics shape/version.

5. **How should multi-source evidence freshness be represented?**
   A single evidence-level freshness may remain `UNKNOWN` while source records expose independent source-level freshness. RDS #3 should explicitly forbid automatic worst/best-source aggregation unless a policy is separately authorized.

6. **What conflict-resolution authority contract is required?**
   The positive authorized-resolution path does not exist today and should not be inferred from trust, source identity, freshness, priority, or selection.

7. **What total resource budget should the final envelope use?**
   The prototype gives per-collection bounds but does not yet choose final UTF-8 byte, depth, visited-node, or structural-cost limits.

8. **Should payload and epistemic metadata have separate budgets?**
   This may be desirable so that safety-bearing epistemic metadata cannot disappear merely because natural-language/content payload budget is exhausted.

9. **How should duplicate evidence identity be handled?**
   The likely safe default is deterministic fail-closed unless an upstream canonical deduplication authority exists.

10. **Should limitations be source-level, evidence-level, or both?**
    Source failures and evidence-specific representational limitations are not necessarily the same axis.

## RDS #3 recommendation

Adopt an explicit **Morning Brief Reasoning Projection** as a new Main-HQ-owned composition boundary rather than letting an LLM consume `contextPack.included` directly.

Recommended architecture:

```text
morning-brief-context-assembly-v1
            |
            v
future reasoning projection v1
  - bounded source registry
  - bounded evidence ledger
  - explicit knowledge/emptiness/freshness/coverage/absence axes
  - explicit provenance/conflicts/limitations/history
  - explicit ContextPack selection/budget metadata
  - no-new trust/authority boundary
            |
            v
future reasoning consumer
```

The reasoning projection should be deterministic and model-agnostic. It should preserve selected payloads plus epistemic metadata for excluded candidates, while keeping ContextPack as the payload selector.

Before any LLM prompt policy is designed, RDS #3 should first:

1. choose the exact reasoning-envelope schema and hard resource bounds;
2. decide how excluded-candidate provenance is retained without changing its meaning;
3. run the Reliability Lab epistemic conformance harness against the projection;
4. add positive authority tests only where an explicit upstream authority contract exists;
5. keep conflict resolution, action policy, notifications, scheduling, and writes outside this contract.

Only after those steps should a separate cycle discuss model prompt policy.

## Non-goals

This research package does not:

- call an LLM;
- create or execute prompts;
- define a final prompt format;
- define action/recommendation authority;
- resolve conflicts;
- access providers;
- access or mutate World State;
- change ContextPack;
- change Morning Brief Context Assembly;
- change Source Health Diagnostics;
- change current adapters;
- change OAuth/configuration;
- change CI/package metadata;
- change canonical reconciliation documentation.

The proposed contract preserves epistemic distinctions for future reasoning; it does not decide what is true.
