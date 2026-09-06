# Durable Email Review Operator Boundary

The local durable review ingestion command is intentionally **not** a semantic approval UI.

A review decision must already exist as an integrity-valid `email-semantic-review-decision-v1` object before ingestion. Running the ingestion CLI only persists the complete local review-decision document into World State.

Therefore:

- `--apply-local` authorizes a bounded local World State mutation;
- it does not mean "approve every candidate";
- it does not manufacture `reviewedBy`, `reviewedUnix`, scope, or candidate fingerprints;
- it does not read Gmail or any other provider;
- it cannot create tasks or external writes;
- stale review source state disables correlation authority.

This distinction must be preserved by future UI or automation layers.
