# World State atomic ingestion and abandoned-run recovery

Status: design contract for the H4 integrity fix. No production recovery action is authorized by this document.

## Problem statement

The current ingestion success path has a crash window:

```text
start run
acquire scope lock
read provider
commitCompleteScope()  <-- commits entities/projection/checkpoint/scope_commit
finishRun(verified)    <-- separate statement after the scope transaction
releaseLock()          <-- separate statement in finally
```

A process/power failure after `commitCompleteScope()` commits but before run finalization can leave a durable scope commit and advanced checkpoint referencing an `automation_run` that is still `attempted`, while the ingestion lock remains present. Replay correctly rejects both active locks and a scope commit whose run is not verified.

A process failure before the scope transaction can leave an `attempted` run and its lock even though no new complete scope was committed.

## Required invariants

### Successful complete-scope ingestion

For one `runId`, these effects must become durable atomically:

- observation events for the complete scope;
- current-entity materialization;
- projection status/last-complete run;
- source checkpoint;
- scope commit and commit members;
- `automation_run.status = verified` with completion timestamp and stats;
- deletion of that run's exact ingestion lock.

After the transaction commits it must be impossible to observe:

- a new complete-scope commit whose run is `attempted`;
- an advanced checkpoint whose complete run is not verified;
- a successful committed run retaining its ingestion lock.

If that transaction rolls back, none of those success effects may survive.

### Failed/incomplete provider read

A connector failure before complete-scope commit must continue to:

- leave the last verified checkpoint unchanged;
- preserve last-known entities;
- mark an existing projection stale when applicable;
- finish the current run as failed when the process remains alive;
- release the lock when the process remains alive.

Process death is different: it may leave an attempted run + lock. That state requires explicit recovery, not silent automatic success/failure guessing.

## Atomic-finalization design

The preferred minimal change is to extend the store's complete-scope transaction so the success transaction itself performs run finalization and lock release before `COMMIT`.

Conceptually:

```text
BEGIN IMMEDIATE
  apply complete-scope journal/materialization
  write projection + checkpoint
  triggers snapshot the scope commit
  UPDATE automation_run
     SET status='verified', finished_at=?, error_code=NULL, stats_json=?
   WHERE id=? AND status='attempted'
  DELETE FROM ingestion_lock
   WHERE lock_key=? AND run_id=?
  assert exactly one attempted run was finalized
  assert exactly one exact lock was released
COMMIT
```

The transaction must fail/rollback if the run or lock does not match the expected identity. Do not silently finalize an already-finished run or delete another run's lock.

`runIngestion()` must then treat this store operation as the one authoritative success finalization. It must not require a second success `finishRun()` or `releaseLock()` after commit.

Outer failure handling remains responsible for ordinary live-process failures that occur before successful atomic finalization.

## Process-death / stale-lock recovery

Recovery must be an explicit offline operation, never an opportunistic provider-side retry.

### Safety boundary

Recovery requires:

```text
JARVIS_OPERATION_MODE=halt
JARVIS_ALLOW_NETWORK=false
```

It must not load provider credentials, instantiate provider clients, or use external-write authority.

### Recoverable state

A lock may be recovered only when all are true:

- the lock exists;
- it references an existing `automation_run`;
- the run status is exactly `attempted`;
- the run source/account/scope exactly corresponds to the lock identity;
- the lock/run is older than an explicit conservative age threshold supplied by policy/CLI;
- there is no complete scope commit for that same `runId`.

The final condition is critical. If a supposedly abandoned attempted run already owns a scope commit, recovery must fail closed as an integrity anomaly rather than mark it failed and continue.

### Recovery transaction

For a valid pre-commit abandoned run, one SQLite transaction should:

- mark the existing projection stale if it exists;
- mark the attempted run `failed` with bounded error code such as `abandoned_run_recovered`;
- set a recovery completion timestamp;
- delete the exact lock;
- commit all three effects together.

No checkpoint, observation event, current entity, or scope commit may be created/changed by abandoned-run recovery.

## Required fault-injection tests

At minimum, add synthetic tests for:

1. **Atomic success** — complete scope, verified run, checkpoint, scope commit and lock release agree after one ingestion.
2. **Rollback before atomic commit** — injected error after scope materialization work but before commit leaves prior World State/checkpoint untouched and no verified new run.
3. **Crash-state impossibility after committed success** — a committed complete scope cannot reference an attempted run and cannot retain its lock.
4. **Pre-commit abandoned recovery** — old attempted run + lock + no scope commit is recovered offline; checkpoint/entities remain unchanged; projection becomes stale; replay remains deterministic.
5. **Too-new lock** — recovery refuses.
6. **Verified/failed/blocked run lock** — recovery refuses rather than rewriting historical run outcome.
7. **Attempted run with scope commit** — recovery fails closed with an integrity-anomaly code.
8. **Lock identity mismatch** — recovery refuses.
9. **Idempotency** — a second recovery call cannot claim another recovery or mutate state.
10. **Replay after recovery** — replay remains matched for previously committed scopes; stale projection state is reconstructed consistently from latest failed run.
11. **No provider/network access** — recovery CLI is halt/no-network and fail-closed before SQLite/provider imports when the boundary is unsafe.
12. **Privacy-minimal output** — no DB path, entity content, provider data, credentials, or raw identifiers are printed.

## Replay interaction

Replay must continue to require scope commits to point only at verified runs. The H4 fix must satisfy that rule; it must not weaken replay to accept attempted runs.

An abandoned pre-commit run has no scope commit. Marking it failed can legitimately make the previous verified projection stale through the existing latest-outcome replay rule.

## Non-goals

This change must not:

- add automatic provider retries;
- infer that a crashed provider read was complete;
- advance a checkpoint during recovery;
- rebuild replay automatically;
- delete/repair a suspicious scope commit;
- broaden operation mode, network, OAuth, API, or provider-write authority;
- introduce arbitrary host command execution;
- solve H5 by falsifying entity verification timestamps.

## Acceptance gate

H4 is closed only when:

- implementation matches this contract or a reviewed stricter equivalent;
- fault-injection/recovery tests are green;
- full repository verification passes on Ubuntu and Windows;
- replay invariants remain unchanged or stricter;
- no real provider access or real World State DB was used during development;
- the staged-first Gmail protocol can no longer produce the post-commit `attempted + lock` crash state described above.
