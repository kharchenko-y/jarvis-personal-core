# Gmail Source Identity Foundation v1

Status: **RATIFIED FOR OFFLINE IMPLEMENTATION**

Date: **2026-09-27**

Canonical base:

`main@0acefd42402d76e523279bdfa033469bba7e62a7`

Authorized implementation branch:

`feature/gmail-source-identity-foundation-v1`

## 1. Purpose

Jarvis currently derives the Gmail World State `sourceAccount` from:

- local `connectionId`;
- OAuth `clientId`;
- exact `refreshToken`.

The resulting value has the form:

`gmail.<24hex>`

This is deliberately a **credential-instance identity**, not proof of a stable Gmail mailbox identity.

Replacing the refresh token therefore changes `sourceAccount`. That safety property must be preserved.

The current production Gmail credential cannot be silently replaced because the existing checkpoint, receipts, health state and Academic Refresh binding belong to the old credential-derived `sourceAccount`.

This package introduces the offline identity and lineage foundation needed for safe future enrollment and credential rotation.

It does **not** perform OAuth, provider access, live enrollment, rebind, receipt migration or production activation.

## 2. Ratified identity model

Jarvis must distinguish three concepts.

### 2.1 `logicalSourceId`

A stable Jarvis-local identifier for one explicitly enrolled logical Gmail source.

Shape:

`gsrc.<32 lowercase hex characters>`

Properties:

- random 128-bit identifier;
- non-secret;
- independent of email address, OAuth client and token;
- does not itself prove provider identity;
- possession of the identifier grants no provider, write or migration authority.

### 2.2 `sourceAccount`

The existing credential-instance identity.

Shape remains:

`gmail.<24 lowercase hex characters>`

The current derivation from `connectionId + clientId + exact refreshToken` remains unchanged.

Replacing or recreating credentials must continue to produce a new `sourceAccount`.

### 2.3 `bindingRevision`

A positive monotonically increasing integer within one logical source lineage.

Revision 1 is the initial anchored enrollment.

A future proven credential rotation may create revision N+1.

A revision is never reused.

## 3. Retirement is not lineage

This distinction is mandatory.

If continuity between an old Gmail `sourceAccount` and a newly authorized credential cannot be proven:

- the old physical source becomes `retired/historical`;
- the new enrollment receives a **new `logicalSourceId`**;
- the old source is **not revision 0 or predecessor generation** of the new logical source;
- old receipts/checkpoints/health do not become state of the new logical source;
- an operator replacement record may state that one configured source replaced another for Jarvis configuration purposes;
- such replacement history must explicitly state `mailboxContinuityProven=false` and must never be consumed as lineage proof.

No fuzzy, intent-based or configuration-based inference may convert retirement into lineage.

## 4. Provider identity anchor precedes activation

An enrolled logical source must not become active without a trusted provider identity anchor.

The production v1 policy is strict:

**NO TRUSTED ANCHOR -> NO ACTIVE ENROLLMENT**

An `unanchored` active production Gmail source is not permitted in v1.

The anchor mechanism itself is implemented in the subsequent Provider Identity Anchor package, but this foundation must define and validate the durable anchor contract so later enrollment cannot bypass it.

A valid anchor record must include only bounded privacy-preserving metadata:

- anchor contract version;
- proof method version;
- pseudonymous provider-subject digest;
- anchor key version/reference identifier, never key material;
- exact credential-instance `sourceAccount`;
- expected OAuth client binding reference;
- exact admitted scope set identifier;
- verification timestamp;
- proof expiry / validity boundary;
- bounded trusted-attestation reference.

Forbidden durable values:

- raw Google `sub`;
- email address;
- access token;
- refresh token;
- authorization code;
- client secret;
- raw token fingerprint;
- raw token-introspection response.

The future live proof must be bound to the same credential instance used for acquisition.

## 5. Missing provider subject behavior

The eventual provider identity proof has two semantic outcomes.

### 5.1 Future rebind

If an immutable provider subject cannot be established for both predecessor and replacement credential generations:

`continuity_unproven`

The rebind is forbidden.

No fallback to email address, profile counts, `historyId`, message similarity, operator intent or matching connection alias.

### 5.2 Independent new-source enrollment

For v1 Jarvis chooses the strict contract:

If a trusted provider identity anchor cannot be produced, enrollment cannot be activated.

This prevents creating another production source that would be impossible to rotate safely later.

## 6. Durable representation

Do **not** add a new SQLite authority sidecar and do **not** add schema-v4 tables in this package.

Use the existing replayable World State complete-scope journal.

Registry identity:

- `sourceType = "jarvis_control"`
- `sourceAccount = <Jarvis instance id>`
- `scope = "gmail_source_identity_registry"`

The registry is one complete replayable local-control scope.

This choice ensures:

- every accepted registry state is represented by normal `scope_commit` replay evidence;
- current state remains rebuildable by the existing replay mechanism;
- complete durable fingerprints automatically cover registry data;
- history remains append-only through `observation_event` and `scope_commit`;
- no mutable sidecar authority is introduced.

The registry must remain excluded from ordinary provider-source freshness semantics and Morning academic entity materialization unless explicitly read by the Gmail identity consumer.

## 7. Registry entity contracts

The registry may contain exactly these entity types in v1.

### 7.1 `gmail_logical_source_binding`

Entity key:

`logicalSourceId`

Payload fields exactly:

- `version = "gmail-logical-source-binding-v1"`
- `logicalSourceId`
- `state = "active" | "retired"`
- `activeBindingRevision` positive integer when active, null when retired
- `activeSourceAccount` exact `gmail.<24hex>` when active, null when retired
- `createdAtUnix`
- `updatedAtUnix`

For an active binding, an exact matching active generation must exist.

A retired logical source cannot have an active generation.

### 7.2 `gmail_credential_generation`

Entity key:

`<logicalSourceId>:<bindingRevision>`

Payload fields exactly:

- `version = "gmail-credential-generation-v1"`
- `logicalSourceId`
- `bindingRevision`
- `sourceAccount`
- `state = "active" | "superseded"`
- `providerAnchor`
- `activatedAtUnix`
- `supersededAtUnix` null while active, integer when superseded

`providerAnchor` must satisfy the bounded anchor contract from section 4.

A source account may appear in at most one logical lineage and one revision.

Exactly one generation may be active for an active logical source.

### 7.3 `gmail_legacy_source_retirement`

Entity key:

the retired physical `sourceAccount`.

Payload fields exactly:

- `version = "gmail-legacy-source-retirement-v1"`
- `sourceAccount`
- `retiredAtUnix`
- `reasonCode`
- `configurationSuccessorLogicalSourceId` nullable
- `mailboxContinuityProven = false`
- `lineageClaimAllowed = false`

Allowed v1 reason codes are closed and finite:

- `credential_replaced_continuity_unproven`
- `operator_retired_source`

`configurationSuccessorLogicalSourceId` records operator configuration history only.

It must never be interpreted as a predecessor-generation reference.

## 8. Bounds

The foundation must use explicit finite bounds.

Initial v1 ceilings:

- maximum logical sources in one registry snapshot: 8
- maximum credential generations per logical source: 16
- maximum legacy retirement records: 16
- maximum total registry entities: 152
- logical source id UTF-8 bytes: fixed by canonical format
- source account format: existing `gmail.<24hex>`
- reason codes: closed enum
- no free-form operator notes in authoritative registry payloads
- timestamps: non-negative safe Unix integers
- binding revision: integer 1..65535

Any excess or malformed registry fails closed as a whole.

No prefix/truncation success.

## 9. Registry snapshot invariants

A validated registry snapshot must satisfy all of the following.

1. Entity types are exactly from the v1 allowlist.
2. Entity keys match their payload identity.
3. Every logicalSourceId is canonical and unique.
4. Every `sourceAccount` is canonical and globally unique across generations.
5. Every active logical source has exactly one active generation.
6. Its `activeBindingRevision` and `activeSourceAccount` exactly match that active generation.
7. Every retired logical source has no active generation and null active fields.
8. Revisions within one lineage are positive, unique and bounded.
9. At most one generation in a lineage is active.
10. A superseded generation has a non-null superseded timestamp.
11. An active generation has null superseded timestamp.
12. Generation activation cannot precede logical-source creation.
13. Supersession cannot precede activation.
14. Every active/superseded generation contains a structurally valid provider anchor.
15. The anchor names the exact same credential-instance `sourceAccount`.
16. A legacy retirement row may reference a configuration successor but cannot create lineage.
17. A retired legacy source account cannot also be an active generation sourceAccount.
18. Registry state contains no credential secret or raw provider subject.
19. Unknown fields fail closed.
20. Duplicate, conflicting or ambiguous rows fail the entire registry.

## 10. Transition invariants

The foundation exposes pure/offline transition planning only.

It must not write production by itself.

### 10.1 New anchored enrollment

An enrollment transition may be planned only when:

- new logicalSourceId is unused;
- new sourceAccount is unused;
- revision is exactly 1;
- trusted provider anchor object is structurally valid;
- selected legacy source retirement, if supplied, is represented only as retirement/configuration history;
- no continuity with the legacy source is asserted.

Resulting snapshot:

- new logical source active at revision 1;
- generation 1 active;
- optional legacy source marked retired/historical;
- no old checkpoint/receipts/health appear in the new lineage.

### 10.2 Future proven rebind

The foundation may validate the structural shape of a future rebind transition, but must not authorize provider continuity itself.

A future rebind transition must require:

- exact current predecessor logicalSourceId;
- exact current predecessor bindingRevision;
- exact active predecessor sourceAccount;
- replacement sourceAccount unused;
- next revision exactly predecessor + 1;
- separately trusted proof that old/new provider anchors refer to the same immutable provider subject;
- explicit operator transition authority.

Until the provider-proof package exists, any attempt to execute rebind must remain disabled.

### 10.3 Retirement

Retirement is explicit.

Reactivating a retired or superseded credential is not implicit and is not implemented in v1.

## 11. Historical Gmail state

This foundation does not migrate Gmail provider facts.

Existing old-source artifacts remain under their original sourceAccount:

- query checkpoint;
- query-contract fingerprint;
- bootstrap provenance;
- positive delivery receipts;
- acquisition health;
- observation events;
- scope commits.

They remain historical evidence.

The foundation must not rekey or copy them.

A new source starts with no inherited checkpoint and no inherited health.

Receipt equivalence is explicitly deferred to future proven-rebind work.

## 12. Academic Refresh contract direction

This package must provide a registry-aware resolver/validator API but does not need to activate it against the production Academic Refresh environment yet.

The eventual active Gmail consumer tuple is:

- `logicalSourceId`
- `bindingRevision`
- `sourceAccount`

Academic Refresh must eventually verify that this tuple matches the exact active registry generation in the same bounded read snapshot.

A stale config naming a retired/superseded generation must fail closed even if old Gmail rows still exist.

No wildcard or "discover latest gmail.*" behavior is allowed.

Production activation belongs to the enrollment integration package after provider identity proof exists.

## 13. Replay and durable-state requirements

Because the registry uses normal World State complete-scope commits:

- `verifyReplay` must continue to cover it without special hidden state;
- replay rebuild must reproduce it exactly;
- complete durable fingerprint must include it automatically;
- registry mutation must use ordinary ownership/write-lease rules;
- no direct SQLite updates are permitted;
- no special mutable JSON registry file may carry authority.

The implementation must include explicit replay tests proving a registry scope survives rebuild byte/semantic equivalence.

## 14. Privacy requirements

Tests must use canary credentials/subjects and prove they never appear in:

- registry payload;
- registry evidence;
- event payload;
- event evidence;
- checkpoint;
- run stats;
- error messages;
- logs;
- transition results.

The registry may contain:

- opaque logicalSourceId;
- credential-bound `sourceAccount`;
- bounded pseudonymous provider anchor digest;
- bounded non-secret revision/transition metadata.

## 15. No authority expansion

This foundation grants none of the following:

- provider network authority;
- OAuth authorization;
- Gmail read execution;
- Gmail write authority;
- Teams semantic authority;
- Gmail or Teams absence authority;
- external-write authority;
- direct production DB mutation;
- LLM/model action authority;
- scheduler/notification authority.

Parent/runtime network defaults remain unchanged.

## 16. Failure model

All failures are fail-closed.

Required bounded failure codes include at minimum:

- `gmail_identity_registry_invalid`
- `gmail_identity_registry_limit_exceeded`
- `gmail_logical_source_conflict`
- `gmail_source_account_conflict`
- `gmail_binding_revision_conflict`
- `gmail_anchor_required`
- `gmail_legacy_lineage_forbidden`
- `gmail_binding_not_active`
- `gmail_binding_superseded`
- `gmail_rebind_not_enabled`

No error may echo raw provider identity or credential data.

## 17. Implementation package v1

The first implementation package should remain narrow.

Expected new modules:

- `jarvis-core/src/academic/gmail-source-identity-registry.js`
- `jarvis-core/src/academic/gmail-source-identity-transition.js`

Expected focused tests:

- `jarvis-core/test/gmail-source-identity-registry.test.js`
- `jarvis-core/test/gmail-source-identity-transition.test.js`

Minimal existing-file changes may be required only to expose bounded store/replay access needed by the registry.

Do not modify Gmail OAuth, live Gmail transport, production promotion, ACQ-1 execution or Academic Refresh activation in this package unless Main HQ explicitly expands scope.

## 18. Required test matrix

At minimum prove:

### Registry validation

- empty registry valid;
- one active anchored source valid;
- two independent logical sources valid;
- malformed logicalSourceId rejected;
- malformed sourceAccount rejected;
- unknown fields rejected;
- unknown entity type rejected;
- duplicate logical source rejected;
- duplicate sourceAccount across lineages rejected;
- two active generations rejected;
- active binding tuple mismatch rejected;
- retired source with active generation rejected;
- missing provider anchor rejected;
- malformed provider anchor rejected;
- limits 8/9, 16/17 and total-entity boundary tested.

### Retirement vs lineage

- retiring old physical source does not insert it into new logical lineage;
- configuration successor record cannot authorize provider continuity;
- same connection alias has no lineage authority;
- same client id has no lineage authority;
- operator replacement intent has no lineage authority.

### Enrollment planning

- revision 1 only;
- unused sourceAccount required;
- trusted anchor required;
- zero inherited Gmail provider state;
- optional legacy retirement generated separately.

### Future rebind disabled

- structurally plausible old/new anchors do not authorize rebind in foundation-only package;
- explicit `gmail_rebind_not_enabled`.

### Replay

- registry written through normal complete-scope journal;
- verifyReplay matched;
- rebuildReplay reproduces exact registry state;
- no unrelated World State changes.

### Privacy

- raw subject/token/client-secret canaries absent from all durable registry artifacts and bounded outputs.

## 19. Package completion criteria

The package is complete only when:

- all focused tests pass;
- full local `npm run verify` passes;
- working tree remains clean after tests;
- exact changed-file scope is reported;
- no provider call occurred;
- no OAuth flow occurred;
- no production World State was edited;
- no hosted Actions are required merely to develop the package.

Hosted integration gates remain mandatory before merge when GitHub capacity permits.

## 20. Subsequent packages

After this foundation is independently reviewed:

1. **Gmail Provider Identity Anchor v1**
   - fixed/bounded identity proof;
   - exact `gmail.readonly` admission;
   - expected client validation;
   - immutable-subject pseudonymization;
   - trusted local attestation;
   - missing subject -> fail closed.

2. **Gmail New-Source Enrollment v1**
   - real OAuth replacement credential;
   - required provider anchor before activation;
   - new `logicalSourceId`;
   - no inherited old provider state;
   - current-query fresh bootstrap;
   - explicit legacy-source retirement;
   - one verified production publication;
   - Academic Refresh registry-aware activation.

3. **Gmail Credential Rotation / Source Rebind v1**
   - predecessor and replacement both anchored;
   - same immutable provider subject proven;
   - exact revision transition;
   - receipt-equivalence contract if needed;
   - one verified publication.

## 21. Current production implication

This specification does **not** authorize the current Gmail recovery yet.

The old Gmail source remains unchanged.

Do not overwrite `gmail-readonly.env`.

Do not reauthorize OAuth yet.

Do not rerun Gmail live acquisition yet.

Do not reuse the old sourceAccount with new credentials.

Do not migrate old checkpoint/receipts.

The next permitted work is offline implementation and testing of this foundation.


## 22. Main-HQ static review addendum — mandatory before local verification

Main-HQ review of implementation HEAD `e4a847614c3f8309420509ee7d9aee3a98ded97d` identified four foundation invariants that must be tightened before the package is eligible for local verification.

These requirements supersede any looser wording above.

### 22.1 Registry authority must reject stale/unverified scope state

`readGmailSourceIdentityRegistry({ store, instanceId })` is an authority-bearing read, not a best-effort last-known-state reader.

It must require the real Store read surface:

- `getCurrentEntities`
- `getProjectionScope`
- `getCheckpoint`

Rules:

- `projection.status === "verified"` requires a present checkpoint whose `lastCompleteRunId` exactly equals the projection `lastCompleteRunId`;
- registry rows returned from the real Store must not contain non-`verified` `verificationStatus`;
- `projection.status === "stale"` fails closed with `gmail_identity_registry_not_verified`;
- `projection.status === "uninitialized"` is accepted only when the registry current-entity scope is empty and no checkpoint exists, yielding the valid empty registry;
- any uninitialized/non-empty, verified/missing-checkpoint, run-id mismatch, malformed projection, or malformed checkpoint state fails closed;
- no stale registry may be resolved as current authority merely because last-known `current_entity` rows remain present.

### 22.2 Retirement and lineage are mutually exclusive for every generation state

A `gmail_legacy_source_retirement.sourceAccount` must not appear in `gmail_credential_generation` at all.

This prohibition applies to both:

- `active`
- `superseded`

A physical credential instance cannot simultaneously be represented as an unproven legacy retirement and as a proven member of a logical lineage.

The earlier minimum wording that prohibited only coexistence with an active generation is tightened accordingly.

### 22.3 Provider anchor must precede and cover activation

For every credential generation:

`providerAnchor.verifiedAtUnix <= activatedAtUnix <= providerAnchor.validUntilUnix`

A proof created after activation or already expired before activation cannot justify that activation.

This is structural transition validity only; it does not imply that an old historical anchor ceases to prove what was established at its original activation after wall-clock time later advances.

### 22.4 Provider subject pseudonym must be explicitly keyed

The canonical durable provider-subject pseudonym format is:

`hmac-sha256:<64 lowercase hex>`

Do not use the ambiguous `sha256:<hex>` form for `subjectDigest`.

The subsequent Provider Identity Anchor package must derive it from a dedicated local secret key outside World State using a domain-separated canonical input that binds at minimum:

- Jarvis instance identity;
- logicalSourceId;
- provider/issuer identity;
- immutable provider subject.

The foundation validates only the keyed-digest shape; it does not produce or trust live proof.

`clientBindingId` and `attestationRef` may remain bounded `sha256:<64 lowercase hex>` references unless the later proof specification tightens them.

### 22.5 Instance-id grammar must match the existing Jarvis runtime

The registry source-account instance identifier must use the same grammar as current Jarvis runtime configuration:

`^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`

Do not introduce a wider registry-only instance-id namespace.

### 22.6 Additional required failure code

Add:

`gmail_identity_registry_not_verified`

for stale/unverified/incoherent authoritative registry read state.

### 22.7 Additional required tests

Before local verification, add focused tests proving:

- stale registry projection fails closed even while valid last-known rows remain;
- verified projection with missing checkpoint fails;
- verified projection/checkpoint run-id mismatch fails;
- uninitialized + empty + no checkpoint yields the valid empty registry;
- uninitialized + non-empty rows fails;
- a legacy retirement cannot coexist with a superseded generation using the same sourceAccount;
- provider anchor verified after activation fails;
- provider anchor expired before activation fails;
- exact activation boundary at `verifiedAtUnix` and `validUntilUnix` is admitted;
- `subjectDigest=sha256:...` is rejected;
- `subjectDigest=hmac-sha256:...` is admitted;
- instance IDs accepted/rejected exactly according to the existing runtime grammar.

Do not broaden the implementation scope beyond the four authorized implementation files unless Main-HQ separately approves it.
