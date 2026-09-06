# Email Semantic Review Durable State v1

Status: implementation contract for `integration/email-semantic-review-durable-v1`.

## Purpose

Persist explicit email semantic review decisions in Jarvis World State without turning email content, provider delivery, or a hash into semantic authority.

This layer answers one narrow question:

> Which review decisions has the local operator chosen to retain as the current complete review-decision scope?

It does **not** decide that an email is true, does not create an academic fact, does not create a task, and does not authorize provider writes.

## Durable identity

- source type: `local_review`
- scope: `email_semantic_reviews`
- entity type: `email_semantic_review_decision`
- document version: `1`
- authority mode: `local_review_decision_document`

The source document contains only review decisions. It does not need to retain source email bodies or provider message content.

## Important trust distinction

`reviewDecisionKey` and `candidateFingerprint` are integrity bindings, not cryptographic signatures or proof of a person's identity.

A valid fingerprint proves that the persisted review-decision fields are internally self-consistent and target a specific candidate snapshot. It does **not** independently prove who clicked approve or whether the underlying email claim is correct.

`reviewedBy` is provenance supplied by the review workflow. It must not be upgraded into authentication or provider trust.

## Local source document

```json
{
  "version": 1,
  "authorityMode": "local_review_decision_document",
  "decisions": [
    { "...": "email-semantic-review-decision-v1" }
  ]
}
```

The adapter validates every decision with `normalizeEmailSemanticReviewDecision()` before any complete-scope commit.

Duplicate `reviewDecisionKey` values, malformed JSON, oversized files, integrity mismatch, or forbidden authority escalation fail closed.

## Ingestion boundary

CLI:

```text
node src/cli/ingest-local-email-semantic-reviews.js --apply-local [--file <path>]
```

Required runtime state:

- `JARVIS_OPERATION_MODE=read_only`
- `JARVIS_ALLOW_NETWORK=false`
- explicit `--apply-local`

This is a **local World State durability mutation only**.

It performs no Gmail/Calendar/Moodle/Teams provider read and grants no external-write authority.

The ingestion command does not create semantic review decisions. It only persists decisions already present in the explicit local review source document.

## Read-path contract

`buildEmailSemanticReviewReadModel()` independently checks:

- projection status and complete-run identity;
- checkpoint/document-version/authority-mode/count contract;
- entity type and entity key;
- current-entity verification status;
- canonical payload content hash;
- review-decision integrity;
- evidence binding to candidate key hash, reviewer hash, timestamp, family and decision key;
- current entity `lastRunId` alignment with the last complete review scope.

Unexpected or inconsistent durable state becomes `incomplete` and cannot authorize correlation.

## Verified vs stale

A local review scope with projection `verified` and a valid durable contract may expose:

```text
correlationAuthorityAvailable = true
```

A retained scope with projection `stale` may still have internally valid old decisions, but:

```text
correlationAuthorityAvailable = false
```

Reason: the failed latest source read could be hiding a newer `reject` or `supersede` decision. Jarvis must not continue using an old approval as if the review source were current.

For a stale scope, the checkpoint remains bound to the last complete run and may be older than the projection's stale marker. That is expected and is not itself corruption.

## Correlation path

The approved path is:

```text
semantic candidate
  -> exact fingerprint review decision
  -> complete durable review scope
  -> durable review read model
  -> selectDurablyReviewedEmailCandidatesForAcademicCorrelation()
  -> { candidate, reviewDecision, review }
  -> createCourseExternalRefs()
  -> context correlation
```

The hardened course-correlation boundary independently normalizes and resolves the original `reviewDecision` again. A precomputed `approved` wrapper is not sufficient authority.

Transient selection now preserves the original integrity-valid `reviewDecision` for the same reason.

## Authority that remains forbidden

Durable review never grants:

- task creation;
- Gmail writes;
- Calendar writes;
- Moodle writes;
- Teams/Microsoft 365 writes;
- arbitrary external writes;
- Gmail-global absence;
- Teams absence;
- instruction authority from email content;
- automatic conflict resolution.

Email semantic content remains `untrusted` even after review. Review authorizes a bounded semantic reference/correlation use; it does not convert provider content into trusted instructions.

## Privacy

The durable decision contains review provenance and the candidate fingerprint/key needed for deterministic resolution. Adapter evidence hashes candidate keys and reviewer labels instead of duplicating them.

No raw Gmail body/HTML/provider message content is required by this layer.

## Operator status surface

CLI:

```text
node src/cli/current-email-semantic-review-status.js [--account <account>]
```

The status CLI uses the read-only World State facade and returns only status/count/limitations/authority metadata. It does not print the durable decision set.

## Non-goals

This contract does not yet provide:

- a UI for a user to review live email candidates;
- automatic semantic extraction from current privacy-minimal Gmail receipts;
- provider-backed semantic candidate persistence;
- automatic task creation;
- automatic source-conflict resolution.

Those require separate bounded gates.
