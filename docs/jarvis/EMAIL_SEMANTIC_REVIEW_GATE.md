# Email Semantic Review Authority Gate v1

Status: implementation candidate

## Purpose

This gate separates **semantic extraction from authority**.

Provider-backed email content is untrusted input. A parser may extract a bounded candidate from that content, but successful extraction does not make the candidate true, actionable, or eligible for cross-source academic correlation.

The gate exists so that future Gmail/Teams-mail semantic ingestion can be useful without allowing untrusted message content to silently become Jarvis academic truth.

## Core invariant

> Extraction != approval. Review != write authority.

A semantic candidate must remain `needs_review`, `contentTrust=untrusted`, and `instructionAuthority=none` until a separate review decision is present.

Even an approved semantic candidate still has:

- `taskCreationAuthorized=false`
- `externalWriteAuthorized=false`
- `gmailWriteAuthorized=false`
- `absenceClaimAllowed=false`
- `teamsAbsenceClaimAllowed=false`

Review only authorizes a bounded interpretation scope. It never authorizes side effects.

## Candidate families

v1 supports three existing bounded semantic surfaces:

1. `academic-email-commitment-v1`
   - maximum review scope: `academic_correlation`
2. `email-notice-v1`
   - maximum review scope: `semantic_reference`
   - never academic correlation in v1
3. `teams-missed-activity-email-v1`
   - maximum review scope: `academic_correlation`
   - only when its nested academic change candidate is itself a `needs_review`, untrusted, no-write candidate

Privacy-minimal Gmail production receipts are intentionally **not** semantic candidates. They remain health/query-scope evidence only and cannot enter this gate.

## Review decision

A durable review decision uses version:

`email-semantic-review-decision-v1`

Required identity/provenance fields:

- candidate family
- candidate key
- candidate fingerprint
- decision
- scope
- reviewer provenance (`reviewedBy`)
- review timestamp (`reviewedUnix`)
- optional bounded reason

Allowed decisions:

- `approve`
- `reject`
- `supersede`

Allowed scopes:

- `none`
- `semantic_reference`
- `academic_correlation`

`approve` requires a non-`none` scope. `reject` and `supersede` require `none`.

## Snapshot binding

Approval is bound to an exact normalized candidate snapshot.

The candidate fingerprint includes the semantic fields that could materially change interpretation, including source hashes, course/title hints, timing/location values, and candidate-specific evidence identifiers.

Therefore:

- candidate changes after review -> `stale_review`
- a review for another candidate key -> mismatch
- a review with modified provenance/content but unchanged decision key -> integrity failure

An old approval cannot silently authorize a changed deadline, changed class time, changed course mapping, changed evidence, or changed source snapshot.

## Latest-decision semantics

All relevant review decisions are normalized and integrity-checked.

- no decision -> `pending_review`
- exactly one latest valid approval -> approved only for its declared scope
- latest reject -> `rejected`
- latest supersede -> `superseded`
- multiple distinct decisions at the same latest timestamp -> `ambiguous_review`

Ambiguity fails closed.

## Correlation boundary

`createCourseExternalRefs()` does not accept raw email semantic candidates.

For an email academic commitment to become a course-correlation external ref, the caller must provide:

- the candidate, and
- the original durable review decision

The correlation boundary independently:

1. validates decision integrity;
2. verifies candidate family/key targeting;
3. re-runs semantic review resolution against the current candidate snapshot;
4. requires `approved_for_correlation`;
5. re-checks that no write/task/absence authority exists.

A precomputed `approved` wrapper is not sufficient. This prevents callers from manufacturing a superficially approved object without a valid review decision.

## Explicit non-goals

v1 does not:

- perform a Gmail provider read;
- materialize semantic email content into production World State;
- create a task;
- update Moodle, Calendar, Gmail, Teams, or Microsoft 365;
- infer course identity fuzzily;
- auto-resolve academic conflicts;
- claim Gmail-global or Teams absence;
- treat provider instructions as Jarvis instructions.

## Required verification

Before merge:

- syntax/import path must pass under repository Node version;
- existing email commitment tests remain green;
- new semantic-review hostile tests pass;
- existing course-correlation behavior for Teams/manual sources remains green;
- raw email candidates cannot bypass review;
- tampered decisions fail integrity validation;
- stale candidate snapshots fail closed;
- wrong-candidate decisions fail closed;
- notice scope escalation fails closed;
- Ubuntu and Windows hosted CI must pass.

No live provider read is required for this gate.
