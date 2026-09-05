# World State truthful per-entity verification time

Status: design contract for the H5 integrity fix. No production migration or provider action is authorized by this document.

## Problem statement

`commitCompleteScope()` currently treats every item returned by an adapter as provider-confirmed during the current run. It therefore updates `current_entity.last_verified_at` and `last_run_id` for every materialized item, including an unchanged item that produced no new observation event.

That is correct for connectors whose complete-scope read actually re-confirms every returned item. It is not correct for cumulative historical receipt stores such as Gmail delivery receipts, where the adapter deliberately carries older locally known receipts forward so that a healthy zero/incremental poll does not delete history.

A carried Gmail receipt may be outside the current provider query window and may not have been returned by Gmail at all. Updating its verification timestamp would falsely claim fresh provider confirmation.

Replay currently reinforces this problem because `scope_commit_member` does not store per-entity `last_verified_at` or `last_run_id`; replay reconstructs every member using the enclosing scope commit's `committed_at` and `run_id`.

## Semantic distinction

Complete-scope materialization needs two explicit item modes:

- `provider_confirmed`: the current provider read actually confirmed this entity in the current run;
- `carried_forward`: the entity is retained from previously verified local state for monotonic/history semantics, but the current provider read did not confirm it.

The default for existing connectors must remain `provider_confirmed` so this change does not silently weaken freshness semantics elsewhere.

`carried_forward` is a narrowly constrained state-preservation instruction, not new authority.

## Store invariants

For a `provider_confirmed` item:

- normal content/evidence identity rules apply;
- `last_verified_at` becomes the current successful run's observation/verification time;
- `last_run_id` becomes the current successful run id;
- unchanged content may remain journal-idempotent as today.

For a `carried_forward` item:

- an existing current entity with the same source/account/scope/type/key must already exist;
- incoming content hash must equal the existing current content hash;
- incoming payload/evidence must be identical to the existing durable payload/evidence;
- no new observation event is required merely for carry-forward;
- `first_observed_at` is preserved;
- `last_verified_at` is preserved exactly;
- `last_run_id` is preserved exactly;
- `last_event_id` is preserved exactly;
- verification status remains consistent with the successfully materialized scope, while the per-entity provider-confirmation time is not falsified.

A carried-forward item that is missing locally or whose durable content/evidence differs must fail closed rather than being silently promoted to provider-confirmed.

## Gmail adapter behavior

At the beginning of an incremental Gmail receipt read, previously durable receipt entities may be loaded into the cumulative materialization set as `carried_forward`.

If Gmail returns the same delivery identity during the current bounded poll (for example because it is within the overlap window), that receipt becomes `provider_confirmed` for the current run after immutable-content validation succeeds.

New Gmail receipts are `provider_confirmed`.

The current `gmail_acquisition_health` entity is always `provider_confirmed` because it represents the current bounded poll itself.

A healthy zero poll therefore:

- preserves older receipts;
- does not delete them;
- does not change their `last_verified_at`/`last_run_id`;
- writes a fresh health entity and checkpoint for the bounded Gmail query scope;
- still keeps global/Teams absence claims false.

## Replay/schema requirement

Replay must reconstruct the exact per-entity verification metadata committed at the time of each complete scope.

The preferred schema evolution is a new World State migration that adds to `scope_commit_member`:

- `last_verified_at TEXT NOT NULL`;
- `last_run_id TEXT NOT NULL` with the same historical run identity semantics as `current_entity.last_run_id`.

For legacy scope commits created before this migration, backfill using the old semantics:

- `last_verified_at = scope_commit.committed_at`;
- `last_run_id = scope_commit.run_id`.

That preserves historical replay equivalence rather than attempting to invent more precise metadata retroactively.

After migration, scope-commit snapshot triggers must copy each current entity's actual `last_verified_at` and `last_run_id` into `scope_commit_member`.

Replay must use those member values rather than replacing them with the enclosing commit timestamp/run id.

## Event/adapter contract

The normalized ingestion event/item contract may add an explicit bounded field such as:

```text
verificationMode = provider_confirmed | carried_forward
```

Names may differ if repository conventions suggest a clearer term, but semantics must remain explicit.

This field is store-control metadata, not provider payload and not semantic content. It must not become an external-write or instruction authority channel.

Unknown verification modes fail closed.

## Required tests

At minimum:

1. Existing adapters with no explicit mode retain today's provider-confirmed behavior.
2. A provider-confirmed unchanged entity receives a fresh `lastVerifiedAt` and current `lastRunId`.
3. A carried-forward unchanged entity preserves prior `lastVerifiedAt`, `lastRunId`, `lastEventId`, payload and evidence.
4. A carried-forward missing entity fails closed.
5. A carried-forward changed payload/content hash fails closed.
6. A carried-forward changed evidence fails closed.
7. Gmail healthy zero after a prior receipt preserves that receipt's previous verification metadata while advancing only the bounded Gmail health/checkpoint state.
8. Gmail overlap re-read of a prior receipt marks that receipt provider-confirmed and legitimately refreshes its verification metadata.
9. A new Gmail receipt is provider-confirmed.
10. Scope commit members persist per-entity verification metadata.
11. Replay of a scope containing both freshly confirmed and carried-forward entities matches byte/semantically with current World State.
12. Replay rebuild reproduces the same per-entity `lastVerifiedAt`/`lastRunId` values.
13. Migration from schema v3 keeps all old scopes replay-equivalent under legacy semantics.
14. No raw Gmail/provider content is added to the journal or commit metadata.

## Interaction with H4

H4 atomic ingestion/finalization and H5 truthful per-entity verification metadata are related but distinct.

Preferred sequencing:

1. close H4 first so complete-scope/run/lock success is atomic;
2. evolve the scope-commit schema/replay contract for H5;
3. add carried-forward semantics to generic ingestion/store;
4. make Gmail receipts opt into carry-forward explicitly;
5. rerun full replay/idempotency suites.

Do not use H5 as a reason to weaken H4 transactionality or replay verification.

## Non-goals

This change must not:

- infer Gmail message deletion from absence in an incremental query;
- delete historical Gmail receipt facts;
- make a healthy Gmail zero a global/Teams absence claim;
- refresh a receipt merely because it was copied from local state;
- hide stale projection state after a failed poll;
- rewrite old event history to fabricate original provider-confirmation times;
- broaden provider read/write authority.

## Acceptance gate

H5 is closed only after:

- schema migration is deterministic and replay-safe;
- carried-forward semantics are explicit and fail closed;
- Gmail cumulative retention uses them correctly;
- existing connectors preserve current behavior;
- full repository verification passes on Ubuntu and Windows;
- synthetic replay/rebuild proves mixed fresh/carried scopes;
- no real provider or real World State DB was required for implementation tests.
