# Email Semantic Review Durable State — Offline Proof Plan

Date: 2026-09-06

This file records the intended hosted/offline verification target for the durable semantic-review layer. It is not a live-provider proof.

## Scope

Branch implementation target:

- `local_review / email_semantic_reviews` complete-scope durability
- integrity-valid `email-semantic-review-decision-v1` entities
- strict read-model revalidation
- stale review source disables correlation authority
- transient and durable selectors preserve the original review decision required by the hardened correlation boundary
- local status reads use the read-only World State facade
- provider/network/external-write authority remains false

## Evidence required before merge

The branch must pass the repository `Jarvis Verification Gate` on:

- Ubuntu, Node 22.16.0
- Windows, Node 22.16.0

Regression coverage must prove:

1. a verified durable review scope can authorize only the exact reviewed candidate snapshot;
2. selector output can pass the independent hardened `createCourseExternalRefs()` review boundary;
3. an unreviewed candidate remains blocked;
4. a failed later local review-source read marks the review source stale and disables correlation authority;
5. content-hash/evidence tampering fails closed;
6. duplicate/tampered review decisions are rejected before durable ingestion;
7. an uninitialized review source is not treated as correlation authority;
8. new CLIs pass syntax checks and no provider access is needed.

## Authority statement

This layer is local-only. It does not perform Gmail, Calendar, Moodle, Teams, or Microsoft 365 reads or writes. It does not create tasks, grant absence authority, or convert email instructions into trusted commands.

A review fingerprint is an integrity binding, not a cryptographic signature of a human identity.

## Finalization

After hosted CI succeeds, this proof should be amended or superseded by the canonical handoff/state documents with exact PR, head, merge, and CI identifiers.
