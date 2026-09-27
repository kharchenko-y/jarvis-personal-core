# Gmail New-Source Enrollment Publication + Academic Refresh Active Binding v1

Status: **RATIFIED FOR OFFLINE IMPLEMENTATION**

Date: **2026-09-27**

Stacked base:

`feature/gmail-new-source-enrollment-candidate-v1@9b8adf24d9e7a1ca4e8f89c251ebfa06cf1299a5`

Authorized branch:

`feature/gmail-new-source-publication-binding-v1`

## 1. Purpose

The previous packages now provide:

- Gmail Source Identity Foundation v1;
- Gmail Provider Identity Anchor v1;
- Gmail New-Source Enrollment Candidate v1.

The candidate package stops before production authority. This package supplies the
last offline production-boundary work needed before a real Gmail recovery:

1. bind a verified enrollment candidate to the exact production base;
2. prepare a verified backup and installable candidate snapshot;
3. publish that snapshot only under existing World State ownership and publication
   quiescence;
4. verify the installed production state and roll back on an in-process failure;
5. require Academic Refresh to bind Gmail by the exact active registry tuple:
   `(logicalSourceId, bindingRevision, sourceAccount)`, not by sourceAccount alone.

This package does **not** perform OAuth, call Google, write credential files, run a
live Gmail acquisition, or authorize credential rebind.

## 2. Architectural boundary

Independent new-source enrollment is a one-time source-identity transition. It is
not an ordinary refresh of the currently configured Gmail source.

Do not route this operation through the existing ordinary Gmail refresh promotion
as if it were same-source refresh.

The existing ordinary Gmail stage/promotion path remains unchanged and continues
to serve already-bound Gmail credential instances.

The new publication package consumes only a previously verified:

`gmail-new-source-enrollment-candidate-v1`

and performs an exact-base publication.

## 3. Publication APIs

Create a dedicated module with API direction:

`prepareGmailNewSourceEnrollmentPublication({...})`

`executeGmailNewSourceEnrollmentPublication({...})`

`verifyGmailNewSourceEnrollmentPublication({...})`

Preparation is offline and does not mutate production.

Execution requires existing World State ownership proof and a ready publication
barrier.

Verification is read-only.

The publication module must not acquire provider credentials or network authority.

## 4. Candidate inputs

Preparation requires explicit bounded inputs:

- `sourcePath`: current production World State;
- `enrollmentCandidatePath`: disposable verified candidate DB;
- `enrollmentCandidateManifestPath`;
- `backupPath`;
- `installCandidatePath`;
- `publicationManifestPath`;
- `instanceId`;
- `logicalSourceId`;
- `bindingRevision`, exactly `1` for this package;
- `newSourceAccount`;
- optional `legacySourceAccount`;
- `nowUnix`;
- optional owner proof for an already-owned source during preparation.

All paths are local bounded absolute paths and must be distinct where required.

No supplied tuple may disagree with the candidate manifest.

## 5. Candidate-manifest binding

The enrollment candidate manifest is evidence, not publication authority.

Preparation must parse it with an exact-key/version contract and require:

- version `gmail-new-source-enrollment-candidate-v1`;
- status `verified_enrollment_candidate`;
- source/stage path hashes match the caller-supplied paths;
- instanceId exact;
- logicalSourceId exact;
- bindingRevision exactly 1;
- newSourceAccount exact;
- legacySourceAccount exact;
- candidate replay/durable/unaffected digests present and canonical;
- provider anchor attestationRef/subjectDigest/key id bounded and canonical;
- `mailboxContinuityClaimed=false`;
- `providerStateInherited=false`;
- `historicalCoverageRestored=false`;
- `absenceClaimAllowed=false`;
- `teamsAbsenceClaimAllowed=false`;
- `publicationAuthorized=false`.

Unknown or malformed fields fail closed.

Hash the exact candidate manifest bytes and bind that digest into the publication
manifest.

## 6. Exact source-base proof

Preparation must independently prove the production source still equals the base
recorded by the enrollment candidate:

- replay matched;
- replay digest equals candidate manifest sourceReplayDigest;
- complete durable fingerprint equals sourceDurableFingerprint;
- specialized enrollment unaffected digest equals sourceUnaffectedDigest;
- sequence state is canonical zero-gap for `observation_event` and
  `scope_commit`;
- newSourceAccount still has zero durable provider state in production;
- database integrity ok;
- schema version 3;
- no active ingestion locks.

Any change fails closed. Do not rebase automatically.

## 7. Exact candidate proof

Preparation must independently prove the enrollment candidate DB:

- replay matched;
- replay digest equals candidate manifest candidateReplayDigest;
- complete durable fingerprint equals candidateDurableFingerprint;
- specialized unaffected digest equals candidateUnaffectedDigest and equals the
  source unaffected digest;
- sequence gaps are exactly zero;
- database integrity ok;
- schema version 3;
- no active ingestion locks;
- exact new Gmail source footprint is admitted;
- exact new Gmail scope is `verified_promotable`;
- Gmail checkpoint/query/bootstrap/projection/replay/lineage evidence remains valid;
- identity registry is authority-bearing and verified;
- registry resolves exact active tuple
  `(logicalSourceId, 1, newSourceAccount)`;
- active generation's provider anchor references equal the candidate manifest
  attestationRef/subjectDigest/key id;
- optional legacy retirement exists exactly as candidate evidence requires;
- legacy retirement asserts no lineage continuity.

Do not trust the candidate manifest alone.

## 8. Legacy history preservation

If legacySourceAccount is non-null:

- compute exact legacy Gmail durable digest on source;
- compute exact legacy Gmail durable digest on enrollment candidate;
- require equality during preparation;
- bind the digest into the publication manifest;
- require equality again on installCandidatePath;
- require equality again after production publication.

The legacy Gmail source remains historical evidence and is not deleted, re-keyed or
moved into the new lineage.

## 9. Preparation artifacts

Preparation creates:

1. verified immutable-ish backup snapshot of current production;
2. verified installable snapshot of the enrollment candidate;
3. publication manifest.

Use existing `createVerifiedSnapshot()`.

Never overwrite an existing target.

Before and after snapshot creation, reject pending WAL frames where applicable.

The backup must exactly match the current production replay and complete durable
fingerprint.

The installable candidate must exactly match the enrollment candidate replay and
complete durable fingerprint.

## 10. Publication manifest

Version:

`gmail-new-source-enrollment-publication-v1`

The internal manifest may contain required local artifact paths, like existing
production-promotion manifests, but must contain no provider credential material.

Bind at minimum:

- createdAtUnix;
- instanceId;
- logicalSourceId;
- bindingRevision=1;
- newSourceAccount;
- legacySourceAccount nullable;
- enrollment candidate manifest digest;
- source replay digest;
- source durable fingerprint;
- source unaffected digest;
- candidate replay digest;
- candidate durable fingerprint;
- candidate unaffected digest;
- backup replay digest;
- backup durable fingerprint;
- install candidate replay digest;
- install candidate durable fingerprint;
- exact provider anchor attestationRef;
- exact provider anchor subjectDigest;
- exact provider anchor key id;
- legacy durable digest nullable;
- schema version;
- required artifact paths.

No raw provider subject, email, OAuth credential, client secret, access/refresh
token, HMAC key, message id, receipt key or message content.

## 11. Ownership and publication barrier

Execution must require:

- exact current World State owner proof;
- exact ready publication barrier id;
- source path owned by that proof;
- no bypass.

Use existing:

- `assertWorldStateOwnerProofOrUnowned`/owned inspection as appropriate;
- `assertWorldStatePublicationInspection`;
- `assertWorldStatePublicationReady`.

For the actual apply API in this package, an owned source is mandatory.

Unowned direct production publication is not admitted.

The caller remains responsible for:

- acquiring ownership;
- establishing the publication barrier;
- calling `completeWorldStatePublication()` after successful apply.

This mirrors the current supervised publication architecture and prevents this
module from minting coordinator authority.

## 12. Apply preflight

Immediately before file replacement, execution must re-verify:

Production:

- exact source replay digest;
- exact complete durable fingerprint;
- exact unaffected digest;
- canonical zero sequence gaps;
- zero new-source state;
- no pending WAL frames.

Artifacts:

- candidate manifest digest unchanged;
- backup unchanged;
- install candidate unchanged;
- install candidate exact active tuple unchanged;
- install candidate Gmail state still promotable;
- legacy digest unchanged;
- all bound paths/manifests unchanged.

Any mismatch fails before rename.

## 13. File replacement and rollback

Use the same conservative filesystem model as current production promotion:

1. remove only inert SQLite sidecars after proving they contain no pending frames;
2. rename current source to a unique original-archive path;
3. rename installCandidatePath into the production source path;
4. verify installed production completely;
5. on any in-process failure, restore the archived original and verify restoration.

Never silently delete the verified backup.

Never overwrite an existing recovery artifact.

An abrupt process death between rename steps remains World State recovery residue:
the ownership/publication-barrier machinery must cause later operations to fail
closed with recovery required. Do not invent automatic authority after restart.

## 14. Installed production verification

Successful publication requires all of:

- replay matched;
- replay digest equals candidate replay digest;
- complete durable fingerprint equals candidate durable fingerprint;
- enrollment unaffected digest equals source unaffected digest;
- zero sequence gaps;
- database integrity ok;
- schema v3;
- activeLocks=0;
- new Gmail footprint exact;
- new Gmail World State `verified_promotable`;
- identity registry verified/current;
- exact active tuple `(logicalSourceId,1,newSourceAccount)`;
- exact provider anchor refs;
- optional legacy retirement exact;
- optional legacy provider rows unchanged;
- no historical/absence/continuity authority widening.

Return only bounded evidence.

## 15. Publication result

Successful apply returns a frozen bounded object such as:

- version;
- status `verified_production_enrollment_state`;
- logicalSourceId;
- bindingRevision;
- newSourceAccount;
- replayDigest;
- durableFingerprint;
- registryActive=true;
- gmailPromotable=true;
- legacyPreserved=true/null;
- databaseIntegrity;
- schemaVersion;
- activeLocks=0;
- rollbackArchiveRetained=true;
- verifiedBackupRetained=true;
- providerStateInherited=false;
- mailboxContinuityClaimed=false;
- historicalCoverageRestored=false;
- absenceClaimAllowed=false;
- teamsAbsenceClaimAllowed=false;
- externalWriteAuthorized=false;
- gmailWriteAuthorized=false.

It must not include raw paths or secrets.

## 16. Academic Refresh configuration v2 binding

Current Academic Refresh binds Gmail only by physical sourceAccount.

For `gmailMode="bound"`, v1 of this package requires exact configuration tuple:

- `ACADEMIC_REFRESH_GMAIL_LOGICAL_SOURCE_ID=gsrc.<32hex>`;
- `ACADEMIC_REFRESH_GMAIL_BINDING_REVISION=<1..65535>`;
- `ACADEMIC_REFRESH_GMAIL_ACCOUNT=gmail.<24hex>`.

All three are mandatory.

For `gmailMode="disabled"`, all three must be absent/empty.

No wildcard, latest-generation shortcut, auto-selection, alias fallback or
sourceAccount-only compatibility mode is admitted.

Update `bindingSetId` so the Gmail binding contribution includes the full tuple.

Update `workerRuntimeConfig()` to carry the full tuple.

## 17. Academic Refresh same-snapshot active-registry proof

The Academic Refresh worker already opens one read-only SQLite transaction.

For bound Gmail, before materializing Gmail state from that same store snapshot:

1. read the exact Gmail identity registry using
   `readGmailSourceIdentityRegistry({store, instanceId})`;
2. require verified/current authority state;
3. call `assertActiveGmailBinding()` with the exact configured:
   `logicalSourceId`, `bindingRevision`, `sourceAccount`;
4. only then materialize Gmail using the proven active sourceAccount.

This must use the same read-only store/transaction as materialization.

Do not open a second DB snapshot for registry proof.

Do not call providers.

Do not repair stale config.

## 18. Academic Refresh fail-closed behavior

For bound Gmail:

- uninitialized registry => existing bounded
  `source_binding_uninitialized`;
- stale/malformed/unverified registry => bounded
  `source_binding_mismatch`;
- unknown logicalSourceId => `source_binding_mismatch`;
- superseded revision => `source_binding_mismatch`;
- active revision with different sourceAccount => `source_binding_mismatch`;
- sourceAccount current state absent/unrepresented after valid registry proof =>
  existing `source_binding_uninitialized`;
- model identity disagreement => existing `source_binding_mismatch`.

Do not widen the public MCP failure-code domain in this package.

A stale old Academic Refresh configuration must fail closed after publication.

## 19. Runtime boundary semantics

Do not claim live provider credential correspondence from World State registry
evidence.

The existing public conservative claims may remain:

- identityAttestation = configured_not_proven;
- currentCredentialCorrespondence = not_proven;
- providerMailboxIdentity = not_proven.

The registry check proves only that Academic Refresh selected the exact active
World State lineage tuple.

No provider call occurs in MCP runtime.

## 20. Existing ordinary Gmail refresh behavior

Do not modify the semantics of:

- Gmail OAuth bootstrap;
- Gmail credential source derivation;
- Gmail staged live acquisition;
- existing same-source Gmail production promotion;
- ACQ-1 existing-source Gmail refresh;
- Gmail receipts/query contract;
- Provider Identity Anchor;
- Foundation rebind-disabled rule.

After live enrollment and operator configuration update, ordinary refresh will use
the newly active physical source account through the existing path.

A later package may teach acquisition planning itself to resolve the logical
registry tuple if needed; this package must not silently widen ACQ-1.

## 21. Required implementation scope

Expected new files:

- `jarvis-core/src/academic/gmail-new-source-enrollment-publication.js`
- `jarvis-core/test/gmail-new-source-enrollment-publication.test.js`

Expected existing-file modifications:

- `jarvis-core/src/mcp/academic-refresh-config.js`
- `jarvis-core/src/mcp/academic-refresh-runtime.js`
- `jarvis-core/test/academic-refresh-mcp-contract.test.js`
- `jarvis-core/test/academic-refresh-mcp-runtime.test.js`
- `jarvis-core/test/academic-refresh-mcp-conformance.test.js`

Do not modify other runtime files in the first implementation pass.

If another existing file is required, stop with `BLOCKED_BEFORE_WRITE` and explain
the exact reason.

## 22. Publication test matrix

At minimum prove:

- valid enrollment candidate prepares publication artifacts;
- source drift after enrollment candidate blocks preparation;
- candidate drift blocks preparation;
- candidate manifest mutation/substitution blocks;
- wrong tuple blocks;
- stale/unverified registry blocks;
- non-promotable Gmail blocks;
- nonzero sequence gap blocks;
- unexpected new-source scope/type blocks;
- legacy Gmail drift blocks;
- unrelated Gmail/non-Gmail drift blocks;
- backup equals source;
- install candidate equals enrollment candidate;
- existing artifacts are never overwritten;
- apply requires exact owner proof;
- apply requires exact ready barrier;
- reader prevents publication through existing barrier contract;
- pre-apply source drift blocks before rename;
- pre-apply candidate artifact drift blocks;
- successful apply installs exact candidate;
- installed production has exact active tuple;
- installed production Gmail remains promotable;
- successful apply preserves legacy history;
- post-swap verification failure restores exact original production;
- rollback failure is terminal/fail-closed;
- privacy canaries absent from results/errors;
- no network/provider dependency exists.

## 23. Academic Refresh config tests

Prove:

- bound Gmail accepts exact triple;
- missing logicalSourceId rejects;
- malformed logicalSourceId rejects;
- missing revision rejects;
- revision 0/65536/non-integer rejects;
- missing physical sourceAccount rejects;
- disabled Gmail rejects any tuple component;
- worker config preserves tuple;
- bindingSetId changes if logicalSourceId changes;
- bindingSetId changes if revision changes;
- bindingSetId changes if sourceAccount changes;
- no provider secrets become config output.

## 24. Academic Refresh runtime tests

Prove using the real read-only store where practical:

- bound tuple matching active registry + represented Gmail succeeds;
- registry is read from the same opened store snapshot;
- uninitialized registry fails `source_binding_uninitialized`;
- stale registry fails `source_binding_mismatch`;
- unknown logical source fails;
- superseded revision fails;
- wrong sourceAccount fails;
- stale old tuple after new enrollment fails;
- exact new tuple after publication succeeds;
- registry proof does not call provider/network code;
- materialization receives only the proven active sourceAccount;
- registry/model disagreement fails;
- disabled Gmail never reads the Gmail registry;
- current public runtimeBoundary remains conservative;
- config tuple never leaks provider anchor raw data.

## 25. Offline verification

Development verification is offline only.

No real credential files.

No Google calls.

No OAuth.

No production World State mutation.

Focused tests should include:

`node --test jarvis-core/test/gmail-new-source-enrollment-publication.test.js jarvis-core/test/academic-refresh-mcp-contract.test.js jarvis-core/test/academic-refresh-mcp-runtime.test.js jarvis-core/test/academic-refresh-mcp-conformance.test.js`

Then:

`npm.cmd run verify`

on a real checkout.

## 26. Live recovery remains separately gated

After this package passes static review and local verification, Main-HQ may plan the
real recovery sequence.

That future sequence is expected to be:

1. create/persist dedicated provider-anchor HMAC key through an explicitly approved
   local key-custody mechanism;
2. run new Gmail OAuth bootstrap to a **new credential file**, never overwrite the
   legacy file;
3. derive exact new sourceAccount;
4. perform one bounded Provider Identity Anchor proof;
5. run new-source staged Gmail acquisition;
6. construct verified enrollment candidate;
7. acquire World State ownership and publication barrier;
8. publish candidate;
9. complete World State publication generation;
10. update Academic Refresh Gmail tuple atomically at the local launcher/config
    boundary;
11. restart Academic Refresh;
12. verify stale old tuple fails and exact new tuple succeeds;
13. only then resume ordinary acquisition/proof flows.

No step in this offline package authorizes those live actions.

## 27. Completion criteria

This package is complete only when:

- publication static review passes;
- publication focused tests pass;
- Academic Refresh tuple tests pass;
- full local verify passes;
- candidate/source exact-base binding is proven;
- production publication requires ownership + ready barrier;
- in-process rollback is verified;
- installed production exact active tuple is proven;
- stale Academic Refresh tuple fails closed;
- exact active tuple succeeds from same read snapshot;
- existing provider/OAuth/ordinary-refresh semantics remain unchanged;
- no live provider/OAuth call occurred;
- no production World State was modified during development;
- no hosted Actions are needed merely for development;
- no PR/merge occurs before Main-HQ integration review.

After this package, the remaining work is an explicitly gated **live Gmail recovery
runbook/operator execution**, not another source-identity architecture layer.
