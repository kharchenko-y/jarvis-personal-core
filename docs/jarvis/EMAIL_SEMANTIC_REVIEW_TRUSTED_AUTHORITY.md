# Email Semantic Review Trusted Authority v2

Status: security integration candidate

## Purpose

This boundary separates three independent questions that must all be answered before provider-derived email meaning can enter academic correlation:

1. **Was the semantic candidate produced by the bounded canonical normalizer?**
2. **Is the semantic review decision integrity-valid and bound to that exact candidate snapshot?**
3. **Did a trusted local operator authorize that exact review decision, and is it still the latest authority event?**

The authority-bearing pipeline is therefore:

`provider content -> canonical normalizer -> durable candidate provenance -> review decision -> trusted operator authority -> academic correlation`

The core invariant is:

> Extraction != canonical normalization provenance. Canonical provenance != review decision. Review decision integrity != operator authority. Operator authority != provider/task/write authority.

## Three independent durable layers

### 1. Canonical candidate provenance

`local_semantic_normalizer / email_semantic_candidate_provenance`

The canonical `normalizeAcademicEmailCommitment()` path returns a frozen commitment that is runtime-branded inside its module. Only such a branded object may create `email-semantic-candidate-provenance-v1`.

The durable provenance event records only bounded identifiers and hashes:

- normalization contract id;
- candidate family and exact candidate version;
- hashed candidate key;
- exact semantic candidate fingerprint;
- hashed account/message/thread identifiers;
- source-body hash;
- evidence hash.

It deliberately does **not** persist raw provider body text, evidence text, subject text, title text, course hint text, or arbitrary provider payloads.

The durable read model derives `provenanceSequence` from the World State observation event id. A stale or invalid provenance projection retains audit material but has `candidateProvenanceAvailable=false`.

Candidate-provenance v1 is deliberately bounded to `academic_email_commitment`. `email_notice` and Teams-derived semantic families do not inherit this authority automatically. They remain ineligible for provenance-bound operator authority until a separate canonical provenance contract is designed for those families.

### 2. Semantic review decisions

`local_review / email_semantic_reviews`

An integrity-valid `email-semantic-review-decision-v1` proves only that the decision object is internally consistent and bound to an exact semantic candidate fingerprint. It remains `contentTrust=untrusted` and is not operator authority by itself.

Unversioned academic commitment-shaped objects are no longer accepted at semantic-review ingress. An authority-bearing academic commitment must use the exact `academic-email-commitment-v1` semantic version.

A versioned object that merely resembles a canonical commitment may still be representable as a non-authoritative review artifact, but it cannot obtain canonical provenance or trusted operator authority unless it actually passed the bounded normalizer.

### 3. Trusted local operator authority

`local_operator_review / email_semantic_review_authority`

`email-semantic-review-authority-event-v2` binds:

- exact review-decision key;
- canonical review-decision hash;
- candidate family;
- hashed candidate key;
- exact candidate fingerprint;
- exact candidate-provenance event key;
- exact candidate-provenance sequence;
- decision (`approve`, `reject`, `supersede`);
- bounded semantic scope.

Authority ordering remains independent of caller wall-clock review timestamps. `authoritySequence` comes from the durable World State observation-event sequence.

## Provenance creation boundary

Candidate provenance is intentionally not an operator claim and not a provider-content trust claim. It is a statement that the bounded local normalizer produced the exact candidate snapshot.

The provenance adapter is not exposed through the operator authority CLI and, in this offline integration, has no provider/runtime production source path. Tests scan the production `src/` tree to preserve that boundary.

A future live semantic-email acquisition/materialization gate must explicitly wire the canonical normalizer to this provenance journal. That future live gate is not authorized by this offline integration.

## Operator write boundary

The trusted operator authority CLI is:

`append-local-email-semantic-review-authority.js`

It requires all of the following:

- explicit `--apply-local-authority`;
- exact existing `--review-decision-key`;
- `JARVIS_OPERATION_MODE=read_only`;
- `JARVIS_ALLOW_NETWORK=false`;
- a currently verified durable semantic-review decision scope;
- an exact decision already present in that verified durable scope;
- a currently verified canonical candidate-provenance scope;
- an exact provenance event matching the decision candidate family, key and fingerprint.

The operator gate does **not** accept raw provider content, candidate JSON, arbitrary provenance JSON, reviewer metadata, or an arbitrary review-decision object. It cannot create candidate provenance itself.

This prevents the authority gate from turning a hand-crafted candidate-shaped object into a canonical candidate merely because an operator command was invoked.

## Independent correlation-sink enforcement

`createCourseExternalRefs()` independently requires both:

- a verified trusted operator authority read model; and
- a verified canonical candidate-provenance read model.

The authority event cannot self-attest provenance. Trusted review resolution independently finds the exact provenance record in the current verified provenance model and then requires its event key and sequence to match the authority event binding.

A candidate enters academic correlation only when:

- the exact review decision is integrity-valid;
- the exact trusted operator authority event exists;
- the authority event is the unique latest durable authority sequence for that candidate;
- the authority event and decision bindings match exactly;
- the exact canonical provenance event independently exists in the current verified provenance read model;
- provenance family/key/fingerprint and event key/sequence match the authority binding;
- the semantic candidate still matches the reviewed fingerprint;
- the resolved state is `approved_for_correlation`;
- all provider/task/write/absence authorities remain false.

The durable selector enforces the same three-layer contract: verified review decisions + verified candidate provenance + verified operator authority.

## Ordering and revocation semantics

`reviewedUnix` and authority `recordedUnix` are provenance/display metadata, not primary trusted ordering authority.

The authority read model derives `authoritySequence` from durable World State observation event ids. Existing unchanged authority events keep their original sequence while a newly appended event receives a later one.

Therefore:

- a far-future `reviewedUnix` cannot permanently outrank a later legitimate revocation;
- local clock rollback does not reorder durable authority history;
- conflicting records at the same latest authority sequence fail closed;
- a later `reject` or `supersede` revokes an earlier approval regardless of wall-clock review timestamps.

## Stale-state semantics

All authority-bearing durable layers fail closed on staleness.

- stale semantic-review decisions cannot contribute to trusted correlation;
- stale candidate provenance remains audit-visible but cannot prove current canonical provenance;
- stale operator authority remains audit-visible but cannot authorize correlation because a newer revocation could be missing.

`Unknown != empty` and `stale != fresh` remain hard invariants.

## Authority that is never granted

Canonical provenance, semantic review, and trusted review authority all preserve:

- `contentTrust = untrusted` for provider-derived semantic content;
- `instructionAuthority = none`;
- `taskCreationAuthorized = false`;
- `externalWriteAuthorized = false`;
- `gmailWriteAuthorized = false`;
- `absenceClaimAllowed = false`;
- `teamsAbsenceClaimAllowed = false`.

No provenance or review event authorizes Moodle, Gmail, Calendar, Teams, Microsoft 365, or any other external write.

## Security finding coverage

### Issue #17 — who may mint review authority

Hostile coverage verifies that:

- fabricated `reviewedBy="user-explicit"` is not authority;
- changing provenance/reviewer metadata and recomputing a valid decision key cannot reuse old operator authority;
- provider/extraction source paths cannot instantiate the operator authority writer;
- reject, supersede and stale states fail closed;
- operator review authority never widens task/provider/write/absence authority.

### Issue #20 — trusted ordering and revocation

Hostile coverage verifies that:

- far-future review timestamps lose to later durable authority sequences;
- clock rollback does not reorder authority history;
- conflicting latest authority sequence fails closed;
- later reject/supersede revokes earlier approval;
- ordering changes never widen write/task/absence authority.

### Issue #24 — what candidate is eligible for authority

Hostile coverage verifies that:

- unversioned hand-crafted academic commitments are rejected before semantic review creation;
- versioned hand-crafted commitment objects cannot mint canonical provenance;
- malformed deadline candidates fail the canonical normalizer before provenance can exist;
- fabricated candidate key/hash fields cannot reuse another candidate's provenance;
- an operator authority event cannot self-attest candidate provenance at the correlation sink;
- stale provenance becomes non-authoritative;
- valid `normalizeAcademicEmailCommitment()` output can pass the provenance -> review -> operator-authority -> correlation pipeline;
- candidate provenance remains privacy-minimal and grants no provider/task/write/absence authority.

## Non-goals

This integration does not:

- perform a Gmail, Teams, Moodle or other provider read;
- wire a live provider semantic acquisition path to the provenance writer;
- create a real production semantic candidate provenance event;
- create a real user review decision;
- append a real production operator authority event;
- mutate trusted production World State during CI;
- create tasks;
- write to any external provider;
- claim Gmail-global or Teams absence;
- make provider content trusted;
- authorize fuzzy course linking or automatic conflict resolution;
- automatically grant candidate provenance to other semantic families.

A future real provider-backed semantic materialization and any real operator authority append remain separate bounded operations.