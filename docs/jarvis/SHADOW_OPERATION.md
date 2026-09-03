# Jarvis — Academic Shadow Operation Contract

Status: **design active; offline planner implemented, automatic runner not yet enabled**  
Phase: **3 — academic vertical slice**

## 1. Purpose

Shadow mode lets the new Jarvis Core observe, refresh and render academic state **alongside** the existing workflow without replacing or modifying production automations.

The purpose is evaluation, not autonomy. Shadow outputs must be comparable, attributable and disposable. A bad shadow run must not affect Moodle, calendars, email, the existing morning/evening reports or the user's academic records.

## 2. Non-negotiable boundaries

During shadow operation:

- no external writes;
- no Moodle submissions, edits, messages or enrolment changes;
- no Calendar event creation/update/deletion;
- no Gmail send/archive/label mutation;
- no modification of the established production automations;
- no automatic replacement of the current morning/evening report;
- no hidden network access while Core is in `halt`;
- no retry of a runtime-denied source merely because it is advertised by the provider.

Any future write-capable vertical slice requires its own policy and explicit user authorization.

## 3. Shadow pipeline

The target pipeline is intentionally staged:

1. **Read local World State**.
2. **Evaluate `academic-v1` freshness** from successful checkpoints.
3. **Build an offline refresh plan**.
4. If a later runner is explicitly invoked in `read_only` with network enabled, refresh only sources whose plan says `refresh` and whose capability/policy gates allow execution.
5. Re-evaluate freshness after refresh.
6. Run `replay:verify` or equivalent integrity guard where appropriate.
7. Produce the deterministic Academic Brief.
8. Persist only normal ingestion/run evidence already covered by Core semantics.
9. Compare the shadow result with the established report manually or through a later evaluator.

The currently implemented `current:moodle:shadow-plan` performs only steps 1–3 and uses **no network**.

## 4. Refresh order and dependencies

The dry-run planner uses this deterministic order:

1. source capabilities;
2. active courses;
3. assignments;
4. submission states;
5. quizzes;
6. activity completion;
7. announcements;
8. rolling course updates.

Dependencies:

- assignments depend on courses;
- submission state depends on assignments;
- quizzes depend on courses;
- activity completion depends on courses;
- announcements depend on courses;
- course updates depend on courses.

A future runner must stop or defer downstream work if a required prerequisite refresh fails. It must not continue and treat an old/failed prerequisite as a fresh authoritative scan.

## 5. Planner decisions

For each source, the planner returns one of:

### `skip`

The source is within its freshness TTL. No network work is recommended.

### `refresh`

The source is expired, stale, uninitialized or has unknown freshness and should be revalidated when a read-only runner is deliberately executed.

Reasons remain explicit, for example:

- `freshness_ttl_exceeded`;
- `recover_failed_or_incomplete_refresh`;
- `initialize_missing_projection`;
- `revalidate_unknown_freshness`.

### `blocked`

The source should not be called because capability evidence prevents safe execution:

- `source_capability_runtime_denied`;
- `source_capability_unavailable`;
- `source_capability_unknown`.

Blocked is not equivalent to empty.

## 6. Current blocked capability facts

### Grades

The gradebook function is advertised by Moodle but the real provider call returned `nopermissions`.

Effective state: `runtime_denied`.

Shadow policy: **do not retry** unless provider/policy evidence changes.

### Moodle upcoming calendar

`core_calendar_get_calendar_upcoming` is not advertised to the current token.

Effective state: `unavailable`.

Shadow policy: absence of calendar-only events from the Moodle brief must remain a visible limitation.

## 7. Freshness and scheduling are separate

The planner may say a source is due for refresh. That does **not** authorize or schedule network work.

Scheduling/execution must remain a separate mechanism that checks:

- Core operation mode;
- explicit network permission;
- source capability;
- source dependencies;
- active ingestion locks;
- rate limits and bounded concurrency;
- read/write policy.

This prevents a query-time TTL from silently turning into autonomous account access.

## 8. Shadow evidence contract

A future shadow execution should retain enough evidence to compare outcomes without storing unnecessary source bodies:

- refresh-plan generation time and policy ID;
- each source decision/reason;
- ingestion run IDs for executed reads;
- before/after source freshness;
- source failures and capability blocks;
- Academic Brief generation time;
- World State/replay digest or integrity result where practical;
- comparison/evaluation result against the existing report;
- user rating/correction when explicitly provided.

The evaluation layer must not rewrite source facts merely because a report was judged useful or unhelpful.

## 9. Shadow success criteria before replacement

No replacement of an established report should be considered until:

- the shadow pipeline runs repeatedly without external writes;
- required workload sources are fresh or limitations are explicit;
- important known academic deadlines in the evaluation window are not missed;
- source conflicts and unavailable coverage remain visible;
- duplicate delivery/output is controlled;
- the deterministic fallback remains useful without LLM reasoning;
- at least one real morning and evening shadow execution has been reviewed;
- the user explicitly decides that replacement is acceptable.

## 10. Current next implementation steps

1. Windows-verify the offline `current:moodle:shadow-plan` when the next convenient checkpoint is requested; do not interrupt the user's rest for this.
2. Add a **read-only shadow runner** only after the planner contract is verified. The runner should execute the existing ingestion CLIs/modules in dependency order and stop on prerequisite failure.
3. Add a shadow-run summary that records which sources executed/skipped/blocked and which Brief was produced.
4. Introduce Gmail and Google Calendar reads as later Phase 3 vertical-slice dependencies with minimal retention and DST/recurrence tests.
5. Compare shadow output against the existing academic report before any production replacement.
