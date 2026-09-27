# Gmail New-Source Enrollment Candidate v1

Status: **RATIFIED FOR OFFLINE IMPLEMENTATION**

Date: **2026-09-27**

Stacked base:

`feature/gmail-provider-anchor-v1@f48cfb50aa45b0d18d42cdb6d610f8a7b4d246f8`

Authorized branch:

`feature/gmail-new-source-enrollment-candidate-v1`

## 1. Purpose

The current Gmail recovery cannot safely reuse the legacy credential-derived
`sourceAccount`.

Jarvis now has:

- Gmail Source Identity Foundation v1;
- Gmail Provider Identity Anchor v1.

The next step is to construct and verify an **offline enrollment candidate**
that contains:

1. a fresh Gmail source under a new credential-instance `sourceAccount`;
2. a new independent `logicalSourceId` at `bindingRevision=1`;
3. a trusted provider anchor for that exact new credential instance;
4. an explicit legacy-source retirement record with
   `mailboxContinuityProven=false`;
5. no inherited checkpoint, health or receipts from the legacy Gmail source;
6. the old legacy Gmail durable rows retained byte/semantically unchanged as
   historical evidence;
7. every unrelated World State fact unchanged.

This package stops **before production publication**.

No real OAuth or provider call is authorized by this package.

## 2. Why a specialized enrollment candidate is required

The existing Gmail staged-live/promotion path assumes ordinary refresh of one
configured Gmail source.

Its `durableNonGmailDigest()` intentionally excludes all Gmail state and
requires every non-Gmail durable row to remain unchanged.

New-source enrollment has different semantics:

- one exact new Gmail source is added;
- one exact local-control registry scope changes;
- the old Gmail source must remain historical and unchanged;
- all other Gmail sources, if any, must also remain unchanged;
- all unrelated non-Gmail state must remain unchanged.

Therefore the enrollment candidate needs a stricter allowlist digest rather
than reusing the broad `source_type <> 'gmail'` promotion comparison as its
only safety proof.

## 3. Candidate transaction model

The candidate is built from a verified production snapshot.

The logical sequence is:

1. production source is replay-verified;
2. a disposable exact snapshot is created;
3. fresh Gmail acquisition for the **new sourceAccount** occurs in the
   disposable stage using the existing Gmail staged-live path;
4. that new Gmail scope is independently verified promotable;
5. the provider anchor for the exact new sourceAccount is supplied as already
   verified bounded evidence;
6. `planNewGmailSourceEnrollment()` produces the next identity registry;
7. that registry is committed to the stage through the normal replayable
   complete-scope World State ingestion contract;
8. a specialized enrollment verifier proves the exact allowed delta;
9. the resulting stage is marked an enrollment candidate.

No production database swap occurs in this package.

## 4. Source identities

The candidate requires exactly:

- `instanceId`;
- `logicalSourceId`;
- `newSourceAccount`;
- optional `legacySourceAccount`;
- `providerAnchor`;
- `activatedAtUnix`.

Rules:

- `logicalSourceId` must be unused in the current registry;
- `newSourceAccount` must be unused in the registry;
- `providerAnchor.sourceAccount === newSourceAccount`;
- `bindingRevision === 1`;
- `activatedAtUnix` must fall inside the provider-anchor activation window;
- if `legacySourceAccount` is supplied, it must differ from newSourceAccount;
- the legacy source is retired only as unproven historical/configuration
  replacement;
- the legacy source does not enter the new logical lineage.

## 5. Fresh bootstrap means zero inheritance

The new Gmail source must begin with no provider-state inheritance.

Before the staged Gmail acquisition, the disposable stage must contain no rows
for:

`source_type = 'gmail' AND source_account = newSourceAccount`

across all authoritative/journal tables.

At minimum this absence check covers:

- `automation_run`;
- `observation_event`;
- `source_checkpoint`;
- `current_entity`;
- `projection_scope`;
- `scope_commit`;
- `scope_commit_member` via its parent commit.

If any durable new-source state already exists before acquisition:

`gmail_enrollment_new_source_not_fresh`

The candidate is rejected.

After acquisition, the new source must have a verified promotable
`academic_mail_receipts` scope with its own fresh bootstrap provenance.

No old checkpoint is copied.

No old health is copied.

No old receipt becomes a receipt of the new source.

## 6. Historical legacy Gmail preservation

If `legacySourceAccount` is supplied, every durable row belonging to that
physical Gmail source must remain exactly unchanged between production base and
candidate.

This includes audit/history rows, not only current projection state.

The candidate may add a separate
`gmail_legacy_source_retirement` registry entity naming that physical source,
but must not rewrite its Gmail provider rows.

If any legacy Gmail durable state changes:

`gmail_enrollment_legacy_state_changed`

The candidate fails closed.

A legacy credential may be unusable; historical row preservation does not
require provider access.

## 7. Unaffected durable-state digest

Introduce a specialized deterministic durable comparison for enrollment.

It compares the complete durable World State while excluding exactly two
authorized mutation regions:

### Region A — new Gmail source

All durable rows whose authoritative identity is the exact:

`source_type = "gmail"`
`source_account = newSourceAccount`

Only the new source may differ here.

### Region B — Gmail source identity registry

Only the exact local-control scope:

`source_type = "jarvis_control"`
`source_account = instanceId`
`scope = "gmail_source_identity_registry"`

may differ here.

Everything else is part of the unaffected digest, including:

- the legacy Gmail source;
- any other Gmail source;
- Moodle;
- Calendar;
- all other jarvis_control scopes;
- manual/local sources;
- schema state;
- replay-control state;
- unrelated automation runs and events;
- unrelated checkpoints/projections/commits/members.

The digest must be based on canonical deterministic serialization.

No table may be silently omitted merely because its source type is Gmail.

## 8. Registry write

The identity registry is committed only to the disposable stage.

Use normal replayable World State ingestion.

Registry identity is exactly:

- `sourceType = "jarvis_control"`
- `sourceAccount = instanceId`
- `scope = "gmail_source_identity_registry"`

The writer input is the already validated
`planNewGmailSourceEnrollment(...).nextRegistry`.

The writer must:

- emit exactly the registry entity set;
- use complete-scope semantics;
- create no extra entity type;
- carry no provider token/subject/key material;
- finish verified;
- leave replay matched.

Do not directly UPDATE/INSERT SQLite authority tables.

## 9. Empty current registry

If production has never initialized the registry, enrollment may start from the
valid empty registry only when Foundation authority-read semantics establish:

- projection uninitialized;
- zero rows;
- no checkpoint.

The stage write then creates the first verified registry scope.

A stale/incoherent current registry blocks candidate construction.

## 10. New Gmail staged acquisition evidence

This package does not perform network access itself.

Candidate assembly consumes already produced **synthetic/test or future
operator-supplied** staged-live evidence for the exact new source.

The admitted evidence must prove at minimum:

- exact `sourceAccount === newSourceAccount`;
- verified stage evidence;
- Gmail verifier status `verified_promotable`;
- checkpoint present and valid;
- query contract bound;
- bootstrap provenance present;
- projection verified;
- replay eligible;
- verification lineage valid;
- no absence authority;
- no Gmail write authority;
- no external write authority.

The candidate builder must independently re-run the repository verifier against
the stage instead of trusting only the supplied evidence object.

## 11. Query-contract semantics

Independent enrollment is not query-contract migration.

For the new source:

- there is no predecessor checkpoint;
- there is no predecessor query-contract fingerprint;
- bootstrap occurs under the current exact query contract;
- `--rebootstrap-query-contract` is not required and must not be used merely
  because the legacy source had a different fingerprint.

The old source query contract remains historical under the old sourceAccount.

The candidate must not claim historical completeness across old and new sources.

## 12. Coverage semantics

Successful enrollment candidate means only:

- identity proof exists for the new source;
- current configured query was freshly bootstrapped for the bounded lookback
  window;
- the new stage is promotable;
- registry transition is coherent.

It does not mean:

- all historical Gmail messages were covered;
- old receipts were migrated;
- Gmail absence is proven;
- Teams absence is proven;
- old/new Gmail mailbox continuity is proven.

Required booleans in candidate evidence:

- `mailboxContinuityClaimed=false`;
- `providerStateInherited=false`;
- `historicalCoverageRestored=false`;
- `absenceClaimAllowed=false`;
- `teamsAbsenceClaimAllowed=false`.

## 13. Provider anchor timing

The candidate uses the already verified anchor.

Require:

`providerAnchor.verifiedAtUnix <= activatedAtUnix <= providerAnchor.validUntilUnix`

No wall-clock reinterpretation after candidate creation.

If activation time falls outside the anchor window:

`gmail_enrollment_anchor_not_valid_for_activation`

## 14. Candidate manifest

Write a bounded JSON manifest beside the stage.

Version:

`gmail-new-source-enrollment-candidate-v1`

It contains only non-secret metadata:

- source production path hash, not raw path where a bounded hash is sufficient;
- stage path hash;
- source replay digest;
- source complete durable fingerprint;
- source unaffected digest;
- candidate replay digest;
- candidate complete durable fingerprint;
- candidate unaffected digest;
- instanceId;
- logicalSourceId;
- bindingRevision = 1;
- newSourceAccount;
- legacySourceAccount nullable;
- provider anchor attestationRef;
- provider anchor subjectDigest;
- provider anchor key id;
- registry commit run id;
- new Gmail scope commit run id;
- createdAtUnix;
- activatedAtUnix;
- candidate status.

Do not include:

- raw provider subject;
- email;
- access/refresh token;
- client secret;
- raw client id;
- HMAC key;
- message id;
- receipt entity keys;
- message contents.

The manifest is evidence, not publication authority.

## 15. Candidate verification

A candidate is valid only if all conditions hold in one verification pass:

1. production source replay still matches its recorded base;
2. production complete durable fingerprint still matches;
3. production unaffected digest still matches;
4. stage replay matches;
5. stage database integrity is ok;
6. stage schema is expected;
7. no active ingestion locks;
8. candidate unaffected digest equals source unaffected digest;
9. exact new Gmail scope is verified promotable;
10. new source had no durable provider state in the recorded pre-acquisition base;
11. legacy Gmail durable state is unchanged;
12. registry authority state is verified/current;
13. registry resolves the exact active tuple
    `(logicalSourceId, 1, newSourceAccount)`;
14. matching generation contains the exact supplied provider anchor;
15. optional legacy retirement is present exactly when requested;
16. legacy retirement says
    `mailboxContinuityProven=false` and
    `lineageClaimAllowed=false`;
17. no provider-state inheritance claim exists;
18. no unexpected source/state delta exists.

Any failure rejects the whole candidate.

## 16. Registry/Gmail ordering inside the disposable stage

The Gmail acquisition must finish verified before the registry transition is
committed.

Reason:

- active registry state must never be durable in the candidate before the new
  Gmail scope has proved promotable;
- a failed Gmail bootstrap must leave no candidate that appears actively bound.

Therefore v1 stage ordering is:

`fresh-stage -> Gmail acquisition+verify -> registry commit -> final candidate verify`

A crash after Gmail acquisition but before registry commit leaves a disposable
non-candidate stage.

A crash after registry commit but before final verify leaves a disposable
unverified stage.

Neither is production authority.

## 17. No production activation

This package does not:

- swap the candidate into production;
- modify production World State;
- update Academic Refresh configuration;
- restart Academic Refresh;
- overwrite or replace credential files;
- retire the old source in production;
- run OAuth;
- call tokeninfo;
- call Gmail;
- enable rebind.

A later publication package must perform a single verified production
publication under World State ownership/quiescence.

## 18. Future production publication prerequisite

Before live enrollment can be approved, a subsequent package must prove:

- candidate exact-base binding immediately before publication;
- writer ownership;
- zero incompatible readers/locks;
- exact unchanged unrelated durable state;
- exact active registry tuple;
- exact promotable new Gmail source;
- crash-safe recovery/rollback;
- post-publication replay/durable verification;
- Academic Refresh rejects the retired/stale selection and admits only the new
  active registry tuple.

This candidate package intentionally stops before that authority boundary.

## 19. Expected implementation files

Create exactly:

- `jarvis-core/src/academic/gmail-new-source-enrollment-digest.js`
- `jarvis-core/src/academic/gmail-source-identity-registry-writer.js`
- `jarvis-core/src/academic/gmail-new-source-enrollment-candidate.js`
- `jarvis-core/test/gmail-new-source-enrollment-digest.test.js`
- `jarvis-core/test/gmail-source-identity-registry-writer.test.js`
- `jarvis-core/test/gmail-new-source-enrollment-candidate.test.js`

No existing runtime file should be modified in the first pass.

If an existing-file modification is required, stop
`BLOCKED_BEFORE_WRITE`.

## 20. Digest implementation requirements

The enrollment digest must cover every durable table used by current complete
fingerprinting/replay authority, with deterministic ordering.

It must specifically prove tests for:

- legacy Gmail automation_run drift;
- legacy Gmail observation_event drift;
- legacy Gmail checkpoint drift;
- legacy Gmail current_entity drift;
- legacy Gmail projection drift;
- legacy Gmail scope_commit/member drift;
- unrelated Gmail account drift;
- unrelated jarvis_control drift;
- Moodle/Calendar drift;
- schema/replay-control drift.

All must change the unaffected digest.

Only:

- exact new Gmail source region;
- exact registry scope region;

may vary without changing it.

## 21. Registry writer tests

Prove:

- empty -> first registry commit;
- existing verified registry -> next complete registry snapshot;
- complete-scope removal semantics work only according to supplied validated
  snapshot;
- invalid registry input rejected before write;
- stale registry base rejected;
- replay remains matched;
- no direct SQL authority mutation;
- privacy canaries absent;
- no network/provider dependency.

## 22. Candidate tests

At minimum:

- valid independent enrollment candidate accepted;
- new source starts with zero durable provider state;
- preexisting new-source checkpoint blocks;
- preexisting new-source audit run blocks;
- new Gmail verified stage required;
- stale/degraded/unpromotable new Gmail rejected;
- missing bootstrap provenance rejected;
- wrong sourceAccount rejected;
- wrong provider anchor rejected;
- activation outside anchor window rejected;
- new logical source revision exactly 1;
- legacy retirement is separate from lineage;
- legacy rows preserved;
- legacy current row mutation rejected;
- legacy audit-only mutation rejected;
- unrelated Gmail mutation rejected;
- unrelated non-Gmail mutation rejected;
- registry mutation outside exact registry scope rejected;
- exact registry scope delta admitted;
- old receipts do not appear under new sourceAccount;
- old checkpoint not copied;
- historicalCoverageRestored remains false;
- absence booleans remain false;
- stage replay mismatch rejected;
- source base drift after staging rejected;
- privacy canaries absent from result/manifest/errors.

## 23. Error codes

Required bounded codes include:

- `gmail_enrollment_new_source_not_fresh`
- `gmail_enrollment_legacy_state_changed`
- `gmail_enrollment_unaffected_state_changed`
- `gmail_enrollment_registry_invalid`
- `gmail_enrollment_registry_not_verified`
- `gmail_enrollment_gmail_not_promotable`
- `gmail_enrollment_anchor_not_valid_for_activation`
- `gmail_enrollment_source_changed`
- `gmail_enrollment_stage_invalid`
- `gmail_enrollment_replay_mismatch`
- `gmail_enrollment_manifest_invalid`

No error may echo provider data, credential material, message identifiers or
raw manifest payload.

## 24. Verification

Development is offline/synthetic only.

Focused:

`node --test jarvis-core/test/gmail-new-source-enrollment-digest.test.js jarvis-core/test/gmail-source-identity-registry-writer.test.js jarvis-core/test/gmail-new-source-enrollment-candidate.test.js`

Then full:

`npm.cmd run verify`

when a real checkout is available.

No hosted Actions merely for development.

## 25. Completion criteria

This package is complete only when:

- static review passes;
- focused tests pass;
- full local verify passes;
- existing Gmail refresh/promotion paths remain unchanged;
- existing credential binding remains unchanged;
- Provider Anchor remains unchanged;
- Foundation rebind remains disabled;
- no real OAuth/provider call occurred;
- no production World State mutation occurred;
- candidate proves old Gmail history unchanged;
- candidate proves unrelated state unchanged;
- candidate proves new Gmail source fresh and promotable;
- candidate proves exact registry transition;
- no PR/merge occurs before Main-HQ review.

The next package is **Gmail New-Source Enrollment Publication + Academic Refresh Active Binding v1**.


## 26. Main-HQ static review addendum — mandatory before local verification

Main-HQ static review of implementation HEAD
`b5846aa6e50384bfccd48681ce7b827703c66b8a`
accepts the overall candidate architecture but identified two exact-delta gaps that
must be closed before local verification.

These requirements supersede any looser interpretation above.

### 26.1 The new Gmail mutation region is account-bounded, not scope-unbounded authority

The unaffected-state digest intentionally excludes the exact new Gmail
`sourceAccount`, but candidate verification must independently prove that every
durable row for that new source belongs only to the admitted Gmail scope:

`academic_mail_receipts`

No second Gmail scope under the same new credential instance is allowed merely
because it shares `source_type="gmail"` and the admitted new `sourceAccount`.

The final candidate must reject any new-source durable row in another scope,
including audit-only `automation_run` rows.

At minimum validate the complete new-source footprint across:

- `automation_run`;
- `observation_event`;
- `source_checkpoint`;
- `current_entity`;
- `projection_scope`;
- `scope_commit`;
- `scope_commit_member` through its parent commit.

For `observation_event`, `current_entity`, and `scope_commit_member`, entity
types must remain inside the existing Gmail durable contract:

- `gmail_delivery_receipt`;
- `gmail_acquisition_health`.

Unexpected scope/type state fails closed with:

`gmail_enrollment_new_source_state_unexpected`

This is required even when the canonical
`academic_mail_receipts` scope itself remains independently promotable.

### 26.2 Supplied staged evidence must explicitly prove no query rebootstrap

For independent enrollment, the supplied staged-live evidence must contain:

`queryContractRebootstrapApplied === false`

Missing/undefined is not sufficient.

The same evidence must explicitly contain:

- `nonGmailStateUnchanged === true`;
- `providerContentPersistedToStage === true`;
- `providerContentPersistedToProduction === false`.

These fields remain supporting evidence only; independent database verification
is still mandatory.

### 26.3 AUTOINCREMENT control state must not become an unobserved third mutation region

The current enrollment unaffected digest intentionally omits raw
`sqlite_sequence` values because legitimate new Gmail and registry commits
advance the global `observation_event` and `scope_commit` AUTOINCREMENT
counters.

However, omission of the entire sequence state would permit unrelated sequence
tampering to escape both allowed-delta regions.

For the two current AUTOINCREMENT authority tables:

- `observation_event`;
- `scope_commit`;

record at preparation time and recheck at final candidate verification the
canonical sequence-gap invariant:

`sqlite_sequence.seq - COALESCE(MAX(id), 0)`

Rules:

- the source/base gap must be a non-negative safe integer;
- the final candidate gap must equal the recorded source/base gap exactly;
- no unknown AUTOINCREMENT authority-table sequence row may silently gain
  candidate authority;
- raw sequence counters may advance only through admitted store operations;
- this check supplements, not replaces, replay, complete durable fingerprint,
  and unaffected-state digest checks.

Any mismatch fails closed with:

`gmail_enrollment_sequence_state_changed`

This preserves legitimate append-only ID advancement while detecting an
unrelated manual sequence bump/rewind.

### 26.4 Additional required regression tests

Add tests proving:

- a failed/audit-only new-source run in any scope other than
  `academic_mail_receipts` rejects the candidate;
- a new-source checkpoint/projection/commit in another scope rejects;
- unexpected new-source observation/current/commit-member entity type rejects;
- exact canonical Gmail footprint remains admitted;
- staged evidence with missing `queryContractRebootstrapApplied` rejects;
- staged evidence with `queryContractRebootstrapApplied=true` rejects;
- staged evidence with explicit false is admitted;
- staged evidence with `nonGmailStateUnchanged !== true` rejects;
- staged evidence without `providerContentPersistedToStage=true` rejects;
- direct `sqlite_sequence` bump for `observation_event` rejects;
- direct `sqlite_sequence` bump for `scope_commit` rejects;
- normal new Gmail + registry commits preserve the recorded sequence-gap
  invariant.

Do not broaden implementation scope beyond the six already authorized files.


## 27. Main-HQ sequence-state refinement — mandatory before local verification

Main-HQ review of repair HEAD
`ff9237f1e565f881006b1ab404c874b5eea4415e`
accepts the new-source footprint and staged-evidence tightening.

One sequence-state invariant must be strengthened before local verification.

### 27.1 Base sequence gaps must be exactly zero

The repository's authoritative AUTOINCREMENT histories for:

- `observation_event`;
- `scope_commit`;

are append-only under normal Store/replay operation. Repository-controlled code does
not delete rows from either table.

Therefore an admissible production base must satisfy:

`sqlite_sequence.seq === COALESCE(MAX(id), 0)`

for both tables.

Equivalently:

`gap === 0`

A non-zero base gap is not an enrollment state to preserve. It represents sequence
history that cannot be justified by the current append-only authority contract and
must fail closed before the disposable enrollment stage is admitted.

Required error:

`gmail_enrollment_sequence_state_changed`

### 27.2 Why preserving an arbitrary non-zero gap is incorrect

SQLite AUTOINCREMENT allocates a new id above the historical `sqlite_sequence.seq`.

If a base has:

`seq > MAX(id)`

then the first legitimate append sets both the new maximum id and the sequence to
the newly allocated id, collapsing the old gap to zero.

Therefore requiring an arbitrary non-zero base gap to remain constant would reject
a legitimate append-only Gmail/registry commit.

The v1 contract instead admits only a canonical zero-gap base and requires the
candidate to remain zero-gap after all admitted appends.

### 27.3 Preparation and final verification

During `prepareGmailNewSourceEnrollmentCandidateBase()`:

- inspect both authority tables;
- require `gap === 0` for each;
- otherwise fail before stage construction with
  `gmail_enrollment_sequence_state_changed`.

Preparation may continue to record the bounded zero-gap evidence.

Before registry commit and during final candidate verification:

- require both gaps remain exactly zero;
- any non-zero or malformed sequence state fails with
  `gmail_enrollment_sequence_state_changed`.

No raw sequence counter equality between source and candidate is required.

### 27.4 Additional required tests

Add tests proving:

- a production base with `observation_event` sequence artificially advanced above
  MAX(id) is rejected during preparation;
- a production base with `scope_commit` sequence artificially advanced above
  MAX(id) is rejected during preparation;
- a canonical source base reports zero gaps for both authority tables;
- normal Gmail acquisition plus registry commit ends with zero gaps for both tables;
- the existing post-preparation direct sequence-bump tests continue to fail closed.

No implementation scope expansion is authorized.
