# ACQ-2 Scheduled Academic Acquisition Contract v1

Status: **Main-HQ ratified architecture checkpoint; implementation not yet activated**  
Date: **2026-10-03**  
Canonical review baseline: `main@06e8303bd688512196c234b81f05ab59b05af570`

## 1. Purpose

ACQ-2 defines the smallest safe transition from explicitly invoked one-shot supervised academic acquisition to **locally scheduled recurring read-only acquisition**.

ACQ-1 is already complete and live-proven. ACQ-2 must reuse its verified coordinator, World State ownership/quiescence, replay verification, due/skip planning, provider-read telemetry and failure semantics rather than inventing a second acquisition engine.

The new problem is not how to read providers. The new problem is how to decide, admit, account for, recover and revoke recurring provider-read opportunities without widening authority.

This contract incorporates the independent post-ACQ-1 Astra architecture review verdict `PASS_WITH_REQUIRED_CHANGES`.

## 2. Non-goals

ACQ-2 v1 does **not** authorize or implement:

- provider writes;
- external writes;
- semantic Gmail materialization;
- trusted Teams semantic authority;
- Gmail-global or Teams-global absence claims;
- notification delivery;
- model/LLM execution;
- automatic conflict resolution;
- adaptive polling based on provider-derived urgency;
- dynamic exact-next-due task rearming;
- automatic cleanup of ACQ-1 ownership/publication recovery residue;
- a generic workflow engine;
- arbitrary shell/command execution;
- 24/7 hosting or multi-host active writers.

## 3. Ratified v1 scheduling architecture

ACQ-2 v1 uses a **fixed local reconciliation tick**.

A tick is only an opportunity to reconcile local state. It is **not** an unconditional provider polling interval.

```text
OS trigger / local wake hint
        ↓
ACQ-2 scheduler single-flight admission
        ↓
validate recurring grant + journal + clock + World State safety
        ↓
compute canonical freshness / refresh candidates
        ↓
apply dependencies + backoff + authorization + budgets
        ↓
no admitted work?
    ├─ yes → bounded local no-op receipt; zero provider/OAuth HTTP
    └─ no  → mint fresh single-use invocation capability
                   ↓
              one ACQ cycle
                   ↓
              verify actual successor
                   ↓
              persist bounded scheduler outcome
                   ↓
                  exit
```

The reconciliation cadence is **configurable** and deliberately not hard-coded as an architecture invariant.

A 15-minute cadence is an allowed initial measurement candidate for Windows lifecycle testing. A 30-minute cadence is also compatible. Production cadence is selected later from measured wake cost, provider delay objectives and host behavior.

Changing cadence alone never changes provider-read authority.

## 4. Why v1 does not use exact next-due scheduling

Exact next-due scheduling and next-due-plus-watchdog remain future optimizations.

They are deferred because they introduce additional failure surfaces:

- rearming state;
- publication/rearm crash gaps;
- corrupted due timestamps;
- Task Scheduler update races;
- duplicate trigger paths;
- extra durable scheduling truth that can diverge from World State.

ACQ-2 v1 still computes a derived `nextEligibleAt` for diagnostics and future adapters, but that value:

- is not freshness evidence;
- is not provider authority;
- is not the sole mechanism keeping recurrence alive;
- may always be recomputed from canonical state plus the scheduler journal.

## 5. Freshness and scheduling are separate contracts

The existing freshness policy remains an **evidence-age policy**.

It answers:

> Can this retained source evidence still be labelled fresh?

It does not answer:

> Must Jarvis contact the provider now?

ACQ-2 therefore separates these concepts:

| Field / decision | Meaning |
|---|---|
| `freshnessMaxAge` | Maximum evidence age for a freshness claim |
| `refreshCandidate` | Canonical evidence policy requests a refresh |
| `refreshMode` | Policy controlling when a fresh/expired source becomes a candidate |
| `nextAttemptNotBefore` | Failure/rate-limit/minimum-spacing restraint |
| `attemptEligible` | Grant, capability, dependency, budget and recovery checks permit dispatch |
| `nextEligibleAt` | Derived operational scheduling hint |

For ACQ-2 v1:

- existing source TTLs are unchanged;
- `refreshMode = on_nonfresh`;
- pre-expiry provider acquisition is not authorized;
- expiry means **freshness can no longer be claimed**;
- expiry does **not** override backoff, recovery state, authorization or budgets.

A future `targetRefreshAge < freshnessMaxAge` policy requires a separate reviewed policy version because the current canonical planner intentionally excludes fresh scopes.

## 6. Current freshness values retained by v1

ACQ-2 v1 does not recalibrate the existing policies.

Moodle:

- courses: 24h;
- capabilities: 24h;
- assignments: 6h;
- submissions: 6h;
- quizzes: 6h;
- activity completion: 6h;
- announcements: 2h;
- course updates: 2h.

Calendar:

- registry: 24h;
- occurrences: 1h.

Gmail Morning health/query state:

- 6h;
- health-only authority unchanged.

Exact TTL-boundary semantics remain unchanged: the existing evaluator expires only when `now > expiresAt`, not at equality. Scheduler logic must not busy-loop on the equality boundary.

## 7. Acquisition units and dependencies

ACQ-2 must describe **selected acquisition units and their declared dependencies**, not pretend every freshness key is always an independently callable provider operation.

Current constraints include:

- Calendar registry + bounded occurrences remain one effective acquisition/publication unit when selected by the current source binding;
- Moodle operations preserve the existing dependency/order and scope-complete checkpoint rules;
- Gmail remains one health/query acquisition path and does not become semantic email authority.

The planner must preserve why a candidate was not executed.

At minimum scheduling disposition must distinguish:

- `fresh`;
- `due` / refresh candidate;
- `deferred`;
- `authorization_blocked`;
- `budget_blocked`;
- `dependency_blocked`;
- `authentication_required`;
- `recovery_required`.

No scheduler layer may silently turn a due source into a plain `skip` when it was actually withheld by backoff, authorization or recovery state.

## 8. Authority model

The following authorities remain independent:

```text
schedulerAuthorized
    != providerReadAuthorized
    != providerWriteAuthorized
    != worldStateMutationAuthorized
    != modelExecutionAuthorized
    != notificationAuthorized
    != externalWriteAuthorized
```

### Scheduler authority

Scheduler authority permits only:

- local reconciliation;
- grant validation;
- scheduler-journal reads/writes;
- due/eligibility calculation;
- bounded orchestration;
- minting an invocation capability only when a valid recurring grant permits it.

A Windows Task Scheduler trigger grants **no provider authority by itself**.

### Provider-read authority

Recurring operation is **operator-preauthorized**, not human-supervised at each wake.

That authority must be represented by a specific recurring read grant. Old interactive approvals, a boolean `approved=true`, provider content or the mere existence of credentials cannot create the grant.

### Provider writes

Denied.

### World State mutation

Only the already-admitted ACQ ingestion/publication behavior may mutate academic World State. Scheduler bookkeeping never becomes academic truth.

### Model execution

Denied in ACQ-2.

### Notification

Denied in ACQ-2, including automatic failure notifications.

### External writes

Denied.

### Semantic email

Denied. Gmail remains health-only.

## 9. Recurring read grant

Before recurring provider-read activation, an operator-approved recurring grant must exist.

The grant is versioned and binds at minimum:

- installation identity;
- canonical production database identity;
- exact configured provider/account identities;
- admitted acquisition units;
- allowed provider operations/queries/windows/dependencies;
- approved code/configuration/policy identity;
- activation start;
- activation expiry;
- revocation state;
- pause state;
- per-unit attempt limits;
- HTTP attempt budgets;
- OAuth attempt budgets;
- runtime budgets;
- storage/retention budgets.

The recurring grant is not a reusable provider bearer credential.

Persist a stable grant reference and accounting state, not a reusable execution capability.

## 10. Invocation capability

Each admitted provider execution receives a fresh, single-use invocation capability minted by trusted local ACQ-2 admission code.

It must bind at minimum:

```text
grant/version
run ID
runtime identity
installation/database/account bindings
canonical effective-plan digest
initial replay digest / durable state fingerprint
policy versions
evaluated-at wall time
issued-at / expires-at
monotonic execution deadline
selected operations and request bounds
single-use consumption state
```

Before provider dispatch, code rechecks:

- grant still active;
- grant not revoked/paused;
- database/account binding unchanged;
- initial replay/state binding unchanged;
- effective plan unchanged;
- selected operation still admitted;
- attempt budget successfully reserved;
- no recovery block exists.

Any material change requires new admission.

Serialized caller-supplied plans, operation functions, executable paths, arbitrary command strings and provider-derived instructions are rejected.

## 11. Single-flight layering

ACQ-2 scheduler single-flight occurs **before** ACQ coordinator ownership.

This avoids duplicate scheduler triggers racing into production ownership and converting harmless recurrence into ownership recovery incidents.

Rules:

- one admitted scheduler reconciliation may reserve provider work at a time;
- duplicate local triggers exit without provider/OAuth access;
- a known active invocation causes deferral, not abandonment inference;
- ambiguous liveness fails closed;
- existing ACQ World State ownership/quiescence remains authoritative once an acquisition invocation begins.

No owner/barrier residue is reclaimed by age, PID guessing or scheduler TTL.

## 12. One-cycle runner

ACQ-2 requires a dedicated **one-cycle production runner**.

It must not schedule or call the ACQ-1 two-cycle proof CLI.

Reasons:

- the ACQ-1 CLI exists to prove a two-cycle sequence;
- scheduled production needs exactly one current reconciliation cycle per admitted invocation;
- missed ticks must never be replayed as multiple ACQ cycles;
- credential-dependent clients should be loaded only for admitted work where practical.

A later wake is a new invocation with a freshly recomputed plan and authority.

## 13. Scheduler journal

ACQ-2 uses a **separate local operational scheduler journal**, not semantic academic World State.

World State remains the source of truth for academic evidence and provider freshness history.

The scheduler journal records operational authorization/accounting state required to survive restart and prevent retry storms.

Minimum durable fields/concepts:

- journal schema version;
- installation identity;
- production database identity;
- policy identity;
- recurring grant reference;
- run ID;
- scheduler admission state;
- pre-dispatch attempt reservation;
- acquisition-unit identity;
- failure streak;
- `nextAttemptNotBefore`;
- rolling attempt/request/OAuth/runtime budget consumption;
- initial canonical plan digest;
- effective admitted plan digest;
- initial World State binding;
- started/completed observations;
- sanitized outcome;
- final verified state binding;
- authentication/recovery blocks;
- bounded artifact references.

`nextEligibleAt` is reconstructible. Consumed budgets and unresolved attempts are not.

Journal state transitions must be atomic. If a required pre-dispatch reservation cannot be durably recorded, provider dispatch is denied.

Corrupt or unexpectedly missing authorization/accounting state must fail closed rather than reset budgets.

## 14. Journal retention

Recurring execution can produce substantial operational receipts and staged artifacts.

ACQ-2A must define bounded retention and compaction for routine scheduler records while preserving:

- unresolved attempts;
- active/recovery blocks;
- rolling-budget evidence;
- latest outcome per relevant unit;
- audit evidence required to explain provider dispatch;
- artifact references required for recovery.

Routine all-fresh no-op receipts may be compacted under a deterministic policy after they are no longer needed for accounting.

No raw provider content, credentials or secret-bearing errors belong in scheduler receipts.

## 15. Failure model

ACQ-2 preserves **zero coordinator retries**.

A later scheduled attempt is a new invocation with:

- new planning;
- new admission;
- new authority;
- new budget accounting.

The scheduler must use bounded failure categories rather than provider error text as policy.

Initial categories include at least:

- transient network/provider failure;
- rate-limited / retry-not-before;
- authentication required / credential revoked;
- stable permission/capability denial;
- malformed/incomplete provider result;
- production replay/integrity failure;
- ownership/publication recovery required;
- unknown fail-closed.

Provider content cannot classify itself into a more permissive retry class.

## 16. Backoff

The architecture requires finite durable backoff.

Initial recommended default sequence for transient failures:

```text
15m → 30m → 1h → 2h → capped 6h
+ bounded stable jitter
```

These values are initial policy defaults, not universal provider truths. They must be configuration- and policy-version-bound.

Rules:

- restarting Jarvis does not reset backoff;
- reboot does not reset budgets;
- TTL expiry does not bypass backoff;
- a revoked credential parks the affected acquisition unit for operator action;
- rate-limit lower bounds are respected;
- provider-owned retry behavior counts against request/runtime budgets;
- unknown errors fail conservatively.

Interaction with existing provider-client retry behavior must be explicitly reviewed before recurring live activation. A scheduler-level backoff cannot compensate for an internal provider client that already performs an unsafe or overlong retry.

## 17. Recovery-required semantics

`recovery_required` is terminal for further scheduled provider acquisition until explicit recovery clears the underlying condition through a reviewed recovery path.

The recurring trigger never clears recovery state.

For ACQ-2 v1:

- current Moodle partial-failure recovery semantics are accepted as-is;
- automatic verified-failure-successor redesign is out of scope;
- owner/barrier residue is never auto-deleted;
- ambiguous production generation is never guessed;
- reboot is not proof that an interrupted run is safe to forget.

## 18. Crash and uncertain-attempt accounting

Network execution cannot be made exactly-once merely by minting a single-use capability.

If the process crashes after a provider read, ACQ-2 must not assume the read did not occur.

Rules:

- reserve attempt budget before dispatch;
- never replay an old invocation capability;
- preserve uncertain attempts across restart;
- reconcile actual World State, scheduler journal and process liveness before new admission;
- if production publication state is ambiguous, enter `recovery_required`;
- if verified production is clean but the journal completion is missing, record the prior outcome as uncertain, verify no surviving worker, then replan from current state.

## 19. Process containment

Scheduled execution must prove that parent termination cannot leave an uncontrolled child continuing provider access or publication.

Implementation may use a Windows process-containment primitive such as a Job Object, but the contract is implementation-neutral.

Required property:

> When the scheduler invocation is terminated or exceeds its runtime budget, no descendant may continue provider requests or World State publication outside the admitted execution lifetime.

This must be tested with real child processes during ACQ-2B.

## 20. Time model

Use separate time domains:

- **UTC wall time** for persisted evidence timestamps, grant validity, backoff and receipts;
- **monotonic elapsed time** for in-process deadlines, waits and runtime budgets;
- an explicit runtime/clock epoch when reconciling persisted state after process/system transitions.

Do not persist raw monotonic ticks across reboot as wall-clock evidence.

Material clock uncertainty invalidates authority whose validity cannot be safely established.

A backward clock adjustment must not resurrect expired evidence or consumed authority.

A forward jump permits one current reconciliation, not a catch-up burst.

Timezone/DST changes do not alter UTC evidence age. Future civil-time workflows such as “morning at 05:30” receive their own scheduling contract.

Existing ACQ publication/quiescence waits that rely on wall-clock elapsed timing must be reviewed and corrected where necessary before recurring production activation.

## 21. Missed-run semantics

Missed scheduler entries are never replayed one-by-one.

After sleep, shutdown, logon delay or reboot:

1. record delayed execution;
2. optionally allow one bounded network-settling delay;
3. reconcile current scheduler/World State safety once;
4. compute one current plan;
5. execute at most one admitted ACQ cycle;
6. persist outcome and future eligibility.

Examples:

- three missed hourly opportunities -> at most one current reconciliation;
- eight-hour sleep -> at most one current reconciliation;
- three-day shutdown -> at most one current reconciliation.

Downtime never authorizes wider provider query windows or multiple catch-up polls.

## 22. Fixed source order and later-source starvation

The existing ACQ source order remains authoritative inside one acquisition cycle.

A source failure stops later sources in that cycle.

A future scheduled wake may explicitly defer an ordinary failed source that is currently in backoff and allow independent eligible units later in the canonical order to be considered, **but only through an explicit reviewed effective-plan extension**.

No such deferral may occur while production state is `recovery_required`.

ACQ-2A must make this distinction explicit and testable; it must not implement continue-on-error inside a cycle.

## 23. Windows Task Scheduler adapter contract

ACQ-2B may use Windows Task Scheduler as an execution adapter around a Jarvis-owned fixed entrypoint.

Target properties:

- one scheduled task for the v1 reconciliation trigger;
- `IgnoreNew` instance behavior at the OS adapter level;
- Jarvis cross-process single-flight remains mandatory because manual/alternate triggers can exist;
- missed-run behavior configured and measured, not assumed;
- finite OS execution limit;
- no OS restart-on-failure multiplication; Jarvis owns retry/backoff;
- explicit user/session principal contract;
- no silent switch to SYSTEM, stored-password or S4U execution;
- explicit battery/idle/wake policy;
- default does not wake the machine solely to run ACQ-2;
- local reconciliation must be able to run without a network probe;
- locked-but-awake behavior must be tested;
- logged-out behavior is unsupported unless separately reviewed;
- process-tree containment is proven.

Product language remains:

**scheduled while the local runtime is reachable**.

## 24. Kill switch, pause and revocation

ACQ-2 recurring authority must be easy to stop.

At minimum:

- `global_stop` blocks provider dispatch;
- recurring grant may be paused;
- recurring grant may be revoked;
- recurring grant expires automatically;
- a future tick after revocation must still be able to perform local reconciliation but must make zero provider/OAuth calls;
- revocation state must be checked again at provider request boundaries where practical, including provider-owned retries.

No LLM/provider content may modify pause/revocation state.

## 25. Morning boundary

ACQ-2 ends at verified state.

The intended later architecture is:

```text
Scheduled Acquisition
    → verified World State

Morning Materialization
    → deterministic bounded projection + evidence receipt

Model Reasoning
    → separately reviewed/authorized inference
```

Acquisition does not directly launch an LLM.

MORNING-1 may consume partial/stale state when the stored snapshot is still trustworthy and limitations are explicit. A single failed source does not necessarily make a deterministic brief impossible.

However:

- database integrity ambiguity blocks materialization;
- ownership/publication ambiguity blocks materialization from that state;
- stale/unknown sources cannot become absence;
- critical conflicts remain unresolved;
- current schedule claims require adequately fresh relevant evidence.

## 26. Morning evidence binding requirement

Before Morning output is treated as production-grade, its outer receipt should bind at least:

- canonical database identity;
- exact production replay digest;
- durable fingerprint where needed;
- snapshot/materialization ID;
- acquisition run reference and outcome, or explicit no-associated-refresh;
- freshness evaluation time;
- per-source last-success times;
- projection/schema/policy versions;
- ContextPack/budget identity;
- exact reasoning-input digest;
- model/prompt identity and reasoning timestamp once model execution is separately authorized.

Do not treat a bare owner-generation integer as a durable cross-run state identity.

Do not hold World State read leases through model inference.

## 27. Model execution boundary

Model execution is outside ACQ-2.

A future MORNING-2 package must separately define:

- model execution authority;
- closed bounded input projection;
- input egress/privacy bounds;
- prompt/model version identity;
- inference cost/runtime budgets;
- fallback behavior;
- prompt-injection containment;
- absence/conflict restrictions.

Provider-derived content remains:

- `contentTrust=untrusted`;
- `instructionAuthority=none`.

## 28. Notification boundary

Notification is outside ACQ-2.

Future shape:

```text
verified evidence/delta
    → notification policy
    → separate delivery authority
```

Discovery of an urgent provider fact does not itself grant delivery permission.

## 29. Gmail / Teams compatibility

ACQ-2 must preserve Gmail as health-only.

Scheduler admission never consumes a semantic candidate, provider message, review-integrity receipt or email body as authority.

Future semantic Gmail/Teams work requires a separate Astra/security review covering at minimum:

- transient-content lifetime;
- candidate provenance;
- exact review binding;
- stale approval invalidation;
- spoofing/forwarding ambiguity;
- bounded retention;
- prompt injection;
- strict separation from health-only acquisition.

Query-template or semantic-policy expansion must invalidate affected admission bindings rather than silently inherit an old recurring grant.

## 30. 24/7 topology compatibility

ACQ-2 scheduling logic is Jarvis-owned and execution-adapter-neutral.

Windows Task Scheduler is only the first local adapter.

A later move to an always-on home host or explicitly approved hardened external host may reuse the scheduling contract, but requires a separate topology review for:

- host trust;
- secret custody;
- database ownership;
- deployment authority;
- backup/restore;
- prevention of concurrent active writers.

Running the same code on a second host is never standing authority to copy credentials or create a second production writer.

## 31. Required ACQ-2A offline test matrix

At minimum:

### No-op and selection

- all scopes fresh, with provider credentials unavailable -> zero provider/OAuth access;
- only Calendar due -> exact declared Calendar acquisition unit;
- only Moodle announcement candidate due -> exact admitted dependency-aware selection;
- multiple candidates -> deterministic ordering and bounded unit set;
- before/at/after TTL boundary -> no busy loop.

### Authority

- no recurring grant;
- expired grant;
- paused grant;
- revoked grant;
- reused invocation capability;
- changed account;
- changed DB identity;
- changed plan digest;
- changed initial replay binding;
- changed policy identity.

All must reject provider dispatch.

### Backoff and budgets

- transient failure progression;
- restart preserves backoff;
- reboot simulation preserves budgets;
- TTL expiry cannot bypass retry lower bound;
- rate-limit lower bound;
- rolling HTTP/OAuth/runtime limits;
- corrupt accounting cannot reset authority.

### Concurrency

- duplicate trigger;
- two scheduler processes;
- manual + scheduled invocation;
- already-running provider invocation;
- ambiguous prior liveness.

Exactly one admitted execution may dispatch.

### Crashes

- before admission;
- after attempt reservation;
- after provider dispatch observation;
- during publication;
- after verified release but before scheduler completion.

No authority replay or budget reset.

### World State safety

- replay mismatch;
- active owner;
- active publication barrier;
- stale residue;
- active leases where relevant;
- recovery-required state.

No automatic residue reclamation.

### Time

- clock +1h;
- clock -1h;
- TTL equality;
- timezone/DST change;
- synthetic resume;
- corrupted next-eligible timestamp.

### Downtime

- 8h missed period;
- 3d missed period;
- huge theoretical backlog.

All collapse to one current reconciliation, never missed-run replay.

### Forbidden effects

Supplying or requesting provider-write, model, notification, semantic-email or arbitrary-command hooks must fail deterministically.

## 32. Required ACQ-2B Windows lifecycle proof

Before provider-backed recurring activation, use synthetic workers and the actual Windows adapter to prove:

- scheduled trigger launches the fixed Jarvis entrypoint;
- `IgnoreNew` behavior;
- Jarvis cross-process single-flight;
- locked-but-awake execution behavior;
- missed-run catch-up behavior;
- sleep/resume behavior;
- hibernate/reboot reconciliation where practical;
- finite execution timeout;
- process-tree containment;
- no OS retry multiplication;
- local all-fresh/no-network path does not require a connectivity probe;
- pause/revoke/global-stop blocks synthetic dispatch.

This phase should remain provider-free unless a later explicit gate says otherwise.

## 33. Required ACQ-2C scheduled live proof

Production recurring provider activation requires a **separate explicit operator authorization** with fixed expiry and bounded provider/OAuth/request/runtime budgets.

The proof must use the actual Windows trigger and must not falsify production checkpoints to manufacture due work.

Required evidence:

1. reviewed code/configuration/grant/database identity pinned;
2. provider-free replay/integrity/ownership/journal/storage preflight passes;
3. actual Windows trigger invokes the one-cycle runner;
4. naturally due acquisition is observed for each provider/unit enabled by the activation grant;
5. selected units and provider/OAuth counts match the admitted plan/budgets;
6. successor production state verifies canonically;
7. a later scheduled all-fresh no-op produces zero provider/OAuth attempts;
8. one missed-wake/resume case collapses into one current plan;
9. ownership/publication cleanup and lease/lock state verify;
10. recurring grant is paused/revoked and a subsequent real trigger proves zero provider/OAuth access;
11. no provider writes, semantic Gmail, model execution, notifications or unrelated external writes occur.

Recovery-required conditions abort the proof. The activation does not authorize automatic proof reruns.

This proves the new scheduled-authority boundary; it is not an ACQ-1 rerun.

## 34. Milestone decomposition

### ACQ-2 Contract Checkpoint

This document.

Exit condition:

- Main-HQ ratifies recurring grant, v1 fixed reconciliation architecture, attempt eligibility, journal, backoff, recovery, time model, authority separation, lifecycle boundary and staged proof strategy.

### ACQ-2A — Offline admission/reconciliation

Provider-free implementation of:

- scheduler state machine;
- recurring grant validation;
- plan-bound invocation admission;
- dependency-aware effective plan;
- explicit deferral reasons;
- scheduler journal;
- durable attempt accounting;
- bounded backoff;
- single-flight;
- injected wall/monotonic clocks;
- sanitized receipts;
- synthetic executor and hostile tests;
- dedicated one-cycle runner boundary without provider activation.

### ACQ prerequisite corrections

Separately scoped corrections required for recurring safety, including as applicable:

- monotonic elapsed-time handling for bounded waits;
- provider `Retry-After` interaction with invocation/scheduler budgets;
- process containment support;
- closed failure-category plumbing.

Do not bury cross-cutting ACQ-1 corrections inside an unrelated scheduler module.

### ACQ-2B — Windows lifecycle

Actual Windows adapter and synthetic lifecycle proof.

### ACQ-2C — Finite recurring-read activation

Separate explicitly authorized live scheduled provider proof.

### MORNING-1

Deterministic snapshot/materialization receipt and partial-state orchestration.

### MORNING-2

Separately reviewed model execution.

### NOTIFY-1

Separately reviewed notification/delivery authority.

## 35. ACQ-2A implementation boundary

ACQ-2A is authorized for **offline implementation only** after its issue is opened against the exact integrated contract baseline.

It may:

- add local deterministic scheduling/admission modules;
- add local scheduler-journal storage in an isolated Jarvis-owned operational location;
- add synthetic executors/fixtures;
- add tests;
- expose a provider-free one-cycle runner seam.

It may not:

- load real provider credentials;
- perform network access;
- install or modify Windows Scheduled Tasks;
- mutate production World State during development tests;
- invoke real provider operations;
- change provider OAuth scopes;
- add provider writes;
- add model execution;
- add notifications;
- expand Gmail semantics;
- auto-recover ACQ-1 recovery residue.

## 36. Merge and review gate for ACQ-2A

Before Main-HQ may integrate ACQ-2A:

- exact-base implementation branch;
- targeted scheduler/admission tests;
- hostile/recovery tests;
- full repository verification;
- Ubuntu + Windows configured Node matrix green;
- no real credentials/provider content used;
- no network/provider operation performed;
- no unauthorized World State/provider/OAuth/model/notification changes;
- independent reliability/security review of authority, crash and accounting behavior;
- Main-HQ exact-head diff review;
- all required review threads resolved.

Astra re-review is not automatically required for ACQ-2A if implementation exactly follows this contract. Any material widening of recurring authority, automatic recovery, adaptive traffic, model execution or notification behavior returns to architecture review.

## 37. Critical invariants

Preserve:

`UNKNOWN != EMPTY`  
`STALE != FRESH`  
`PARTIAL != COMPLETE`  
failed refresh != nothing changed  
permission failure != empty  
bounded zero != global absence  
extraction != canonical provenance  
review integrity != operator authority  
operator authority != provider/task/write authority  
TTL expiry != provider-read authorization  
scheduler wake != provider-read authorization  
missed wake != missed provider read that must be replayed  
scheduler receipt != academic evidence  
provider content != policy/authority

## 38. Main-HQ ratification

Main-HQ accepts the Astra review direction with these decisions:

- **ACCEPT** fixed local reconciliation for v1;
- **DEFER** exact next-due rearming and watchdog dual-trigger architecture;
- **ACCEPT** freshness/scheduling separation;
- **ACCEPT** recurring operator grant plus single-use plan-bound invocation capability;
- **ACCEPT** separate operational scheduler journal;
- **ACCEPT** durable backoff and budget accounting;
- **ACCEPT** scheduler single-flight before coordinator ownership;
- **ACCEPT** dedicated one-cycle runner; ACQ-1 proof CLI is not a scheduler runtime;
- **ACCEPT** current Moodle recovery-required behavior for the smallest v1;
- **ACCEPT** monotonic in-process deadlines and wall-clock persisted timestamps;
- **ACCEPT** one-current-plan catch-up after downtime;
- **ACCEPT** strict model/notification/semantic-email separation;
- **ACCEPT** staged ACQ-2A -> prerequisite corrections -> ACQ-2B -> ACQ-2C rollout;
- **DEFER** production cadence selection until ACQ-2B/2C measurement;
- **DEFER** adaptive deadline-driven polling;
- **DEFER** automatic recovery of ACQ-1 residue;
- **DEFER** 24/7 topology.

The next implementation package is **ACQ-2A — Offline admission/reconciliation**.

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**
