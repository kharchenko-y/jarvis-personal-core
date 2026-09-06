# Email Semantic Review Trusted Authority v1

Status: integration candidate

## Purpose

This boundary closes the gap between **review decision integrity** and **operator review authority**.

An integrity-valid `email-semantic-review-decision-v1` proves that a decision object is internally consistent and bound to an exact semantic candidate snapshot. It does **not** prove that the user/operator actually authorized that decision.

Jarvis therefore uses two separate durable layers:

1. `local_review / email_semantic_reviews`
   - stores integrity-valid semantic review decisions;
   - remains `contentTrust=untrusted`;
   - never authorizes academic correlation by itself.
2. `local_operator_review / email_semantic_review_authority`
   - append-only trusted local operator authority journal;
   - binds one exact review decision hash and candidate snapshot to a durable authority event;
   - assigns ordering authority through the World State observation-event sequence.

The core invariant is:

> Extraction != decision. Decision integrity != operator authority. Operator authority != provider/task/write authority.

## Operator write boundary

The production source tree exposes authority journal creation only through the dedicated local operator CLI:

`append-local-email-semantic-review-authority.js`

The gate requires all of the following:

- explicit `--apply-local-authority`;
- an exact `--review-decision-key`;
- `JARVIS_OPERATION_MODE=read_only`;
- `JARVIS_ALLOW_NETWORK=false`;
- a currently verified durable semantic-review decision scope;
- an exact decision already present in that verified durable scope.

The gate does not accept provider content, raw email text, candidate JSON, arbitrary reviewer metadata, or an arbitrary review decision object. It selects an already durable and integrity-valid decision from local World State before recording operator authority.

The authority adapter is intentionally not instantiated by Gmail, Teams, Moodle, Calendar, extraction, shadow, or correlation source paths. Tests scan the production `src/` tree to preserve this call-path boundary.

## Authority event binding

`email-semantic-review-authority-event-v1` binds:

- exact review-decision key;
- canonical review-decision hash;
- candidate family;
- hashed candidate key;
- exact candidate fingerprint;
- decision (`approve`, `reject`, `supersede`);
- bounded semantic scope.

Changing reviewer provenance and recomputing an otherwise valid review-decision key does not reuse an older authority event because the authority event is bound to the exact canonical decision hash and decision key.

## Ordering semantics

`reviewedUnix` and authority `recordedUnix` remain provenance/display metadata. They are **not** the primary trusted ordering authority.

The authority read model derives `authoritySequence` from the durable World State observation event id (`lastEventId`). Existing unchanged authority events keep their original sequence during later complete-scope refreshes. A newly appended authority event receives a later sequence.

Trusted review resolution chooses the unique highest `authoritySequence` for the candidate stream. Therefore:

- a far-future `reviewedUnix` cannot permanently outrank a later legitimate revocation;
- local clock rollback does not make a later durable authority event older;
- conflicting records at the same latest authority sequence fail closed as ambiguous;
- later `reject` or `supersede` authority revokes an earlier approval regardless of wall-clock review timestamps.

## Stale-state semantics

A verified authority journal may authorize bounded semantic reference/correlation. A stale or invalid authority projection keeps durable records for audit but has **no correlation authority**.

This is deliberate: after a failed authority refresh, Jarvis cannot know whether a newer revocation is missing.

Similarly, a verified authority journal is not sufficient if the semantic-review decision scope itself is stale, invalid, or uninitialized. Both durable evidence layers must be currently verified.

## Correlation sink enforcement

`createCourseExternalRefs()` independently requires trusted operator authority for every email academic commitment.

A candidate enters academic correlation only when:

- the exact review decision is integrity-valid;
- the exact trusted authority event exists;
- the authority event is the unique latest durable authority sequence for that candidate;
- the authority event and decision bindings match exactly;
- the semantic candidate still matches the reviewed fingerprint;
- the resolved state is `approved_for_correlation`;
- all provider/task/write/absence authorities remain false.

Transient semantic selection and durable decision storage cannot bypass this sink check.

## Authority that is never granted

Trusted semantic review authority still leaves all of the following false/none:

- `instructionAuthority = none`
- `taskCreationAuthorized = false`
- `externalWriteAuthorized = false`
- `gmailWriteAuthorized = false`
- `absenceClaimAllowed = false`
- `teamsAbsenceClaimAllowed = false`
- provider content remains `contentTrust = untrusted`

No authority event authorizes Moodle, Gmail, Calendar, Teams, Microsoft 365, or any other external write.

## Security finding coverage

### Issue #17 — trusted operator provenance

Required properties are covered by hostile tests:

- fabricated `reviewedBy="user-explicit"` without trusted authority cannot correlate;
- recomputing a valid decision key after changing provenance cannot reuse old authority;
- production provider/extraction source paths cannot instantiate the authority writer;
- stale, reject and supersede states fail closed;
- trusted review never widens task/provider/write/absence authority.

### Issue #20 — future timestamp poisoning

Required properties are covered by hostile tests:

- far-future review timestamps lose to a later durable revocation sequence;
- clock rollback does not reorder authority history;
- conflicting latest sequence fails closed;
- stale/revoked authority remains non-authoritative;
- ordering changes do not widen any write/task/absence authority.

## Non-goals

This integration does not:

- perform a Gmail or other provider read;
- create a real user review decision;
- append a real production operator authority event;
- mutate the trusted production World State during CI;
- create tasks;
- write to any external provider;
- claim Gmail-global or Teams absence;
- make provider content trusted;
- authorize fuzzy course linking or automatic conflict resolution.

A future real operator authority append remains a separate explicit local action.