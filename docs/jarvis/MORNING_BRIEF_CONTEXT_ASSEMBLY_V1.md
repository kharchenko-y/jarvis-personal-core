# Morning Brief Context Assembly v1

Status: RDS #2 integration contract.

## Purpose

`morning-brief-context-assembly-v1` is a deterministic, bounded, offline, read-only composition layer over an already-materialized `morning-shadow-read-model-v5` snapshot.

It composes two independently reviewed adapters with the existing canonical ContextPack and Source Health Diagnostics implementations:

```text
morning-shadow-read-model-v5
          |
          +-------------------------------+
          |                               |
          v                               v
morning-brief-context-candidates-v1   morning-brief-source-health-adapter-v1
          |                               |
          v                               v
     context-pack-v1                source-health-diagnostics-v1
          |                               |
          +---------------+---------------+
                          |
                          v
             morning-brief-context-assembly-v1
```

The architectural invariant is:

```text
ContextPack selects.
Source Health Diagnostics explains.
Existing upstream contracts remain authoritative.
Assembly composes; it does not adjudicate truth.
```

## Input

```js
buildMorningBriefContextAssembly({
  morningShadowReadModel,
  budget,
})
```

`morningShadowReadModel` must be an already-built `morning-shadow-read-model-v5` object. The assembly does not accept a store, provider connection, OAuth token, LLM client, notification client, scheduler, or write handle.

`budget` is passed unchanged to canonical `buildContextPack()` and therefore uses the existing ContextPack v1 budget contract.

## Snapshot integrity

Assembly fails closed before composition when the materialized snapshot is internally inconsistent.

It requires:

- read-model version `morning-shadow-read-model-v5`;
- brief version `morning-shadow-v5`;
- source-health version `morning-source-health-v1`;
- one exact `generatedAtUnix` across read model, brief, and source health;
- `morning.sourceHealthVersion` to match the top-level source-health version;
- `morning.sourceHealth` to be structurally identical to `sourceHealth.sources`.

This check does not decide which source is true. It prevents assembly from composing two contradictory representations of what is supposed to be one already-materialized snapshot.

## Context path

The accepted Feature Lab adapter produces exactly the bounded section-level candidate families defined by RDS #2.

Assembly passes only that adapter's `candidates` array to canonical `buildContextPack()`.

Assembly does not alter:

- candidate IDs;
- candidate priorities;
- knowledge state;
- freshness state;
- coverage state;
- trust descriptors;
- authority descriptors;
- provenance;
- conflicts;
- ContextPack budget decisions.

ContextPack remains the only selector in this cycle.

## Source-health path

The accepted Reliability Lab adapter consumes only the already-built `morning-source-health-v1` object and invokes canonical Source Health Diagnostics.

Assembly does not aggregate or reinterpret the resulting diagnostics.

In particular:

- failed refresh does not imply failed generic health;
- fresh evidence does not imply healthy generic health;
- source-specific `incomplete` does not imply generic partial coverage;
- `coverageClaim` remains a scope identifier only;
- absence authority is never elevated;
- historical successful observation remains historical evidence;
- failed/unknown refresh outcomes do not prove that nothing changed.

The existing `morning-source-health-v1.overallHealth` remains a source-specific Morning Shadow construct and is not replaced by this assembly.

## Output

The assembly returns:

```js
{
  version: "morning-brief-context-assembly-v1",
  generatedAtUnix,
  sourceReadModelVersion: "morning-shadow-read-model-v5",
  sourceBriefVersion: "morning-shadow-v5",
  contextCandidatesVersion: "morning-brief-context-candidates-v1",
  contextPack: <context-pack-v1>,
  sourceHealthAdapterVersion: "morning-brief-source-health-adapter-v1",
  sourceHealthDiagnostics: {
    moodle: <source-health-diagnostics-v1>,
    gmail: <source-health-diagnostics-v1>,
    calendar: <source-health-diagnostics-v1>,
    manual: <source-health-diagnostics-v1>
  },
  authorityBoundary: {
    sourceOfTruth: false,
    providerCallsAllowed: false,
    worldStateMutationAllowed: false,
    authorityMutationAllowed: false,
    conflictResolutionAllowed: false,
    llmCallsAllowed: false,
    livePromptCreationAllowed: false,
    notificationAllowed: false,
    schedulingAllowed: false,
    externalWritesAllowed: false
  }
}
```

The output is structured data only.

## Explicit non-authorizations

RDS #2 v1 does not authorize the assembly to:

- call Moodle, Gmail, Calendar, Teams, or any other provider;
- refresh provider state;
- broaden OAuth scopes;
- mutate production or local World State;
- mutate checkpoints, projections, schema, or replay state;
- call an LLM;
- create a prompt for live inference;
- create a natural-language recommendation as an inference product;
- send notifications;
- schedule actions;
- perform external writes;
- resolve conflicts;
- invent trust;
- invent health;
- invent freshness;
- invent coverage;
- invent absence authority.

## Epistemic behavior

The assembly preserves the existing project invariants:

```text
UNKNOWN != EMPTY
STALE != FRESH
PARTIAL != COMPLETE
failed refresh != nothing changed
bounded zero != global absence
historical evidence != current provider state
```

An explicitly empty bounded section may be known empty for that section while its coverage remains unknown. That does not create provider-global absence authority.

Conflicts remain visible through ContextPack candidate conflict metadata and its safety ledger. Assembly has `conflictResolutionAllowed=false` and performs no winner selection.

## Determinism and boundedness

For the same materialized read-model snapshot and the same ContextPack budget, assembly is deterministic.

Boundedness is inherited and enforced by the accepted adapters and canonical ContextPack:

- the Feature Lab adapter emits a fixed bounded candidate family set;
- ContextPack applies its existing candidate/structural/context-byte limits;
- the Reliability Lab adapter bounds source reasons and emits no raw provider evidence;
- the assembly adds no unbounded collection of its own.

A zero or tiny ContextPack budget may exclude all candidate payloads. ContextPack safety metadata remains explicit for safety-bearing candidates, including conflicts and unknown/stale/coverage states.

## Synthetic E2E proof

`jarvis-core/test/morning-brief-context-assembly.test.js` proves, using synthetic data only:

- deterministic repeated output;
- no input mutation;
- exact composition envelope and authority boundary;
- failed refresh does not rewrite generic health or ContextPack selection;
- stale and incomplete axes remain independent;
- explicit empty remains distinct from unknown;
- bounded zero does not create global absence authority;
- coverage claims do not grant completeness;
- cross-source conflicts survive without auto-resolution;
- zero ContextPack budget preserves safety metadata;
- inconsistent materialized snapshots fail closed;
- no provider/store/LLM/notification/scheduler/write handle is required.

No production database, provider call, OAuth change, live refresh, or external write is needed by this proof.

## Package provenance

RDS #2 integration composes the accepted lab files from their exact reviewed blobs without substantive Main-HQ modification.

Feature Lab accepted HEAD:

```text
bd6e8a60aa56a80ad22adee4b75294a74662e6cf
```

Reliability Lab accepted HEAD:

```text
3e183b3a77d912e6d89918f812bdf167594f863e
```

The two lab PRs remain review-only packages and are not independently merged as part of this integration path.
