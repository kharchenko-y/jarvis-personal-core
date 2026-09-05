# Calendar Academic Correlation v1

## Purpose

`calendar-academic-correlation-v1` is a derived, local-only correlation layer between canonical Google Calendar World State and known academic facts already represented by Moodle and manual commitments.

It exists to answer a narrow question:

> When Calendar appears to describe the same academic obligation as a known Moodle/manual fact, does it agree with that fact or does it present a material change that requires review?

The layer does not make Calendar authoritative for Moodle workload or user-confirmed commitments.

## Core rule

> Exact/evidence-backed linking may create a review candidate. It never creates authority to overwrite a source fact.

Provider facts remain immutable. Correlation output is a separate derived view.

## Inputs

The first bounded implementation consumes:

- Moodle dated assignment facts visible in the academic brief horizon;
- active manual commitments;
- normalized Calendar occurrences from the canonical local Calendar read model;
- optional explicit operator-confirmed occurrence→fact links.

It does not contact any provider.

## Match policy

Policy ID:

`explicit_or_exact_normalized_unique_title_only`

Allowed link strengths:

1. `explicit_confirmed`
   - a bounded explicit mapping identifies the Calendar occurrence and known fact;
   - the target must exist in the current known-fact set;
   - confirmation only establishes identity, not which source is correct.

2. `exact_normalized_unique_title`
   - Calendar summary and known-fact title normalize to exactly the same value;
   - exactly one known fact has that normalized title.

Not allowed:

- substring matching;
- edit-distance matching;
- semantic/embedding similarity;
- course-name-only matching;
- inferred acronym expansion;
- time proximity as identity evidence;
- location proximity as identity evidence;
- choosing one candidate from an ambiguous exact-title set.

Zero exact matches remain unlinked. Multiple exact matches remain unresolved.

## Known academic facts

### Moodle

The v1 bridge treats dated assignment items in the current academic brief as known assignment facts:

- source: `moodle`
- kind: `assignment`
- identity: Moodle assignment ID
- course name
- assignment title
- effective deadline

The existing Moodle deadline-conflict rules remain upstream. Correlation does not repair or silently resolve Moodle-internal conflicting dates.

### Manual commitments

Active manual commitments become known facts with their existing provenance. Supported semantic kinds remain bounded to:

- exam
- resit
- assignment
- class
- event

Unknown/manual kinds degrade to generic `event` for comparison rather than gaining invented semantics.

## Calendar-derived change candidates

Once a Calendar occurrence is linked to exactly one known fact, only comparable fields produce candidates.

### Cancellation

A linked Calendar occurrence with provider status `cancelled` produces a cancellation candidate.

Existing conflict policy classifies cancellation as critical and review-required.

### Assignment deadline

If the known fact is an assignment with a deadline and the Calendar occurrence has an exact timestamp, occurrence start is compared with the known deadline.

- same timestamp: agreement
- earlier Calendar deadline: critical conflict
- later Calendar deadline/extension: high conflict

### Timed exam/resit/class/event

If the known fact has a start time, Calendar start is compared with it.

Existing critical conflict policy remains authoritative for severity:

- exam/resit moved earlier: critical
- exam/resit moved later: high
- other time disagreement: high

### Location

Location is compared only when both sources provide non-empty locations.

A normalized disagreement becomes a high review-only location conflict.

Missing location does not become evidence of agreement or disagreement.

## Observation time

Calendar `sourceUpdatedUnix` is used when it is a valid provider-derived timestamp not later than evaluation time.

Otherwise the correlation evaluation time is used only as the observation time for the derived candidate.

`firstSeen` is not used as provider change time.

## Conflict handling

The implementation reuses `critical-academic-conflicts-v1`.

Every conflict keeps:

- known source type;
- candidate source type;
- academic kind;
- course/title context;
- changed field;
- known value;
- candidate value;
- direction;
- severity;
- `reviewRequired=true`;
- `autoResolveAuthorized=false`;
- `externalWriteAuthorized=false`.

No conflict is automatically applied to Moodle facts, manual commitments, Calendar, or any external system.

## Freshness

Correlation may consume retained verified Calendar state after its freshness TTL expires, but the derived view must carry:

`calendar_correlation_uses_retained_state`

This means a retained conflict can still be useful evidence while explicitly refusing to describe it as a current provider observation.

Expired/stale data never grants absence authority.

## Morning Shadow integration

Morning Shadow read model v4 builds this derived view whenever canonical Calendar World State is connected.

Morning Shadow brief v5 exposes only a compact form:

- match policy;
- aggregate counts;
- bounded review conflicts;
- unresolved reason counts;
- limitation codes;
- safety flags.

The compact view deliberately removes correlation/provider identifiers such as:

- Calendar provider keys;
- event IDs;
- Calendar IDs;
- internal candidate keys;
- internal fact keys.

Human text renders a `Cross-source academic conflicts:` section only when review conflicts exist.

It does **not** print a "no conflicts" claim when none are shown, because absence depends on exact bounded correlation coverage.

## Authority

Hard-coded false in v1:

- `absenceClaimAllowed`
- `autoResolveAuthorized`
- `externalWriteAuthorized`

Calendar schedule visibility does not change this.

## Non-goals / deferred work

Not included in v1:

- fuzzy/semantic identity resolution;
- Calendar↔quiz correlation;
- Calendar↔Teams/email correlation;
- automatic source precedence;
- automatic commitment mutation;
- automatic Calendar mutation;
- global conflict absence claims;
- course graph inference from timing alone.

Future expansion must preserve the same separation between source facts, derived links, conflict evidence, and execution authority.