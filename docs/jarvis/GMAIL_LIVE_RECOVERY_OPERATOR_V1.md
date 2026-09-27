# Gmail Live Recovery Operator v1

Status: **RATIFIED FOR IMPLEMENTATION**

Date: **2026-09-27**

Stacked base:

`integration/gmail-recovery-stack-v1@621467ff4c4cd20f03964ba17b088edffac5790d`

Authorized branch:

`feature/gmail-live-recovery-operator-v1`

## 1. Purpose

The Gmail recovery architecture is complete, but several new-source APIs are library
entry points only. This package adds the minimum operator-facing CLI layer needed
to execute the already-ratified recovery without ad-hoc `node -e` scripts or
persisting World State owner proof material.

No source-identity semantics are changed.

## 2. Existing commands reused unchanged

Reuse the existing:

- `bootstrap-gmail-readonly-oauth.js`
- `resolve-gmail-readonly-source-account.js`
- `execute-gmail-readonly-stage-gate.js`

Do not duplicate their OAuth, credential binding, staged-live acquisition, or
offline verification logic.

## 3. Operator flow

The supported flow is:

1. existing OAuth bootstrap writes a **new** Gmail credential env file;
2. existing source-account resolver derives the new physical sourceAccount;
3. operator initialization prepares the candidate base, creates a new logicalSourceId,
   and creates/persists a dedicated 32-byte provider-anchor HMAC key;
4. provider-anchor CLI performs the one bounded Google identity proof and writes a
   privacy-minimal anchor artifact;
5. existing Gmail stage operator performs staged acquisition + independent verification;
   its single JSON stdout object is saved as stage-evidence JSON;
6. finalize CLI builds the enrollment candidate and prepares publication artifacts;
7. publish CLI performs ownership + barrier + exact publication + generation completion
   + ownership release without persisting ownerProof;
8. operator updates Academic Refresh to the exact tuple and restarts it;
9. stale tuple must fail; exact tuple must succeed.

## 4. New CLI: initialize recovery

Create:

`jarvis-core/src/cli/initialize-gmail-new-source-recovery.js`

Inputs:

- `--source <absolute production DB>`
- `--stage <absolute disposable stage DB>`
- `--stage-manifest <absolute path>`
- `--preparation-out <absolute JSON path>`
- `--anchor-key <absolute key path>`
- `--new-source-account gmail.<24hex>`
- `--instance-id <bounded instance id>`

Requirements:

- parent boundary: `JARVIS_OPERATION_MODE=halt`, `JARVIS_ALLOW_NETWORK=false`;
- provider credential env variables absent;
- external-write authority flags absent;
- all outputs fail if already present;
- generate logicalSourceId with existing Foundation generator;
- create anchor key only if absent, exactly 32 cryptographically random bytes,
  exclusive-create, never print bytes;
- if key already exists, require regular file and exactly 32 bytes; do not rotate it;
- call `prepareGmailNewSourceEnrollmentCandidateBase()`;
- write an exact-key preparation artifact containing the returned preparation plus
  logicalSourceId, instanceId, newSourceAccount and only the anchor-key path hash
  (never the key or raw credential material);
- stdout returns bounded tuple/evidence only.

The preparation artifact is local control evidence and may contain the stage/source
path hashes already returned by the Candidate API; it must not contain raw provider
subject, tokens, secrets or email addresses.

## 5. New CLI: provider identity anchor

Create:

`jarvis-core/src/cli/prove-gmail-provider-identity-anchor.js`

Inputs:

- `--env <new Gmail credential env>`
- `--preparation <preparation JSON>`
- `--anchor-key <key file>`
- `--anchor-out <exclusive JSON output>`

Boundary:

- `JARVIS_OPERATION_MODE=read_only`;
- `JARVIS_ALLOW_NETWORK=true`;
- external write flags absent;
- credential material must come only from the explicit env file, not parent env;
- no Gmail content API call is allowed; only OAuth access-token acquisition +
  tokeninfo introspection already used by Provider Identity Anchor v1.

Load the credential env with existing loader and derive connectionId/clientId/refreshToken.
Require derived sourceAccount equals preparation newSourceAccount.
Require key path hash equals preparation artifact.
Call `proveGmailProviderIdentityAnchor()` with exact instanceId/logicalSourceId.
Write only the returned privacy-minimal proof/anchor artifact using exclusive create.
Never print credentials, provider subject or key material.

## 6. Existing stage gate evidence

The operator must save the exact one-line JSON stdout from:

`execute-gmail-readonly-stage-gate.js`

to a local evidence file.

No change to the existing stage gate is required.

The finalize CLI must parse that JSON as an exact bounded object and pass it as
`gmailStageEvidence`.

## 7. New CLI: finalize candidate and prepare publication

Create:

`jarvis-core/src/cli/finalize-gmail-new-source-recovery.js`

Inputs:

- `--source`
- `--stage`
- `--stage-manifest`
- `--preparation <JSON>`
- `--stage-evidence <JSON>`
- `--provider-anchor <JSON>`
- `--candidate-manifest <path>`
- `--backup <path>`
- `--install-candidate <path>`
- `--publication-manifest <path>`
- optional `--legacy-source-account gmail.<24hex>`

Boundary:

- halt;
- network false;
- provider credentials absent;
- external-write authority absent.

Requirements:

- exact tuple agreement across preparation, stage evidence, provider anchor;
- use existing `buildGmailNewSourceEnrollmentCandidate()`;
- then immediately use existing
  `prepareGmailNewSourceEnrollmentPublication()`;
- no production mutation;
- no ownership acquisition;
- no publication authority;
- all artifact outputs exclusive/no-overwrite;
- stdout exposes only bounded status, exact active tuple, candidate/publication
  evidence and no raw secrets.

Use one `activatedAtUnix`/current bounded time consistently where required.

## 8. New CLI: controlled production publication

Create:

`jarvis-core/src/cli/publish-gmail-new-source-recovery.js`

Input:

- `--publication-manifest <absolute path>`

Boundary:

- halt;
- network false;
- provider credentials absent;
- external write flags absent.

The CLI must keep ownerProof in memory only.

Sequence:

1. read/validate publication manifest through the publication module or a safe
   exported reader/verification path; do not invent a second manifest schema;
2. verify source is still the manifest base;
3. `acquireWorldStateOwnership()` using the exact current source replay digest;
4. `establishWorldStatePublicationBarrier()`;
5. `executeGmailNewSourceEnrollmentPublication()`;
6. `completeWorldStatePublication()` with the exact successor replay digest;
7. `releaseWorldStateOwnership()` using the exact successor replay digest;
8. verify production again read-only after ownership release;
9. emit bounded success evidence.

The raw ownerProof secret must never be written to disk, stdout, stderr or logs.

### Pre-success failure cleanup

If failure occurs before production generation has changed and the publication
module has restored the original source:

- call `abortWorldStatePublication()` when an active barrier exists and exact
  original generation can be proven;
- then release ownership with the original replay digest;
- cleanup itself must be exact and fail closed.

### Successor/ambiguous failure

If the DB has been swapped, publication completion is ambiguous, rollback cannot be
verified, generation completion fails, or ownership release fails after successor
generation is established:

- do **not** guess;
- do not abort against the old digest;
- leave recovery residue intentionally;
- return a bounded `recovery_required`/existing ownership code.

No automatic second publication attempt.

## 9. Academic Refresh switch remains operator-controlled

This package does not edit launcher/environment files automatically.

After successful publication, the runbook instructs the operator to set exactly:

- `ACADEMIC_REFRESH_GMAIL_MODE=bound`
- `ACADEMIC_REFRESH_GMAIL_LOGICAL_SOURCE_ID=<published logicalSourceId>`
- `ACADEMIC_REFRESH_GMAIL_BINDING_REVISION=1`
- `ACADEMIC_REFRESH_GMAIL_ACCOUNT=<published sourceAccount>`

Then restart Academic Refresh and perform two proofs:

- old tuple -> bounded `source_binding_mismatch`;
- exact new tuple -> success.

Do not delete the legacy credential file during this run.

## 10. Runbook

Create:

`docs/jarvis/GMAIL_LIVE_RECOVERY_RUNBOOK_V1.md`

It must contain exact PowerShell commands with placeholders, ordered phases,
expected bounded outputs, STOP conditions and rollback/recovery notes.

The runbook must explicitly state:

- execute only from a merged, locally clean canonical `main`;
- do not run before required hosted CI is green and merge is complete;
- never overwrite the legacy Gmail credential env;
- never paste secrets into chat;
- never store the anchor key in the repository;
- never delete backup/original-archive artifacts until a later explicit cleanup;
- no absence/Teams/history claim is gained by the recovery.

## 11. Tests

Create focused tests for the new operator CLIs/modules. At minimum prove:

- initialization creates exactly one logicalSourceId and a 32-byte persistent key;
- existing key is reused only when exactly 32 bytes;
- preparation artifacts never contain key/credential material;
- parent credentials/network/write-authority violations fail before imports/actions;
- anchor CLI uses explicit credential file and exact preparation tuple;
- anchor output contains no provider subject/token/key;
- sourceAccount mismatch fails before tokeninfo;
- finalize rejects tuple/evidence disagreement;
- finalize produces Candidate + Publication artifacts without production mutation;
- publish success performs owner -> barrier -> apply -> complete -> release in order;
- ownerProof secret is never persisted/printed;
- pre-swap failure cleans barrier/ownership only after exact original proof;
- ambiguous successor failure leaves fail-closed recovery residue;
- publish does not retry;
- publication backup/archive retained;
- no provider/network dependency in finalize/publish;
- privacy canaries absent from all public output/errors.

Use temporary fixture DBs only.

## 12. Scope

Authorized new files:

- `jarvis-core/src/cli/initialize-gmail-new-source-recovery.js`
- `jarvis-core/src/cli/prove-gmail-provider-identity-anchor.js`
- `jarvis-core/src/cli/finalize-gmail-new-source-recovery.js`
- `jarvis-core/src/cli/publish-gmail-new-source-recovery.js`
- `jarvis-core/test/gmail-live-recovery-operator.test.js`
- `docs/jarvis/GMAIL_LIVE_RECOVERY_RUNBOOK_V1.md`

Modify only if strictly necessary:

- `jarvis-core/src/academic/gmail-new-source-enrollment-publication.js`

Only a narrow exported read/verification helper may be added if the publish CLI
cannot safely consume the manifest without duplicating its schema. No semantic
change to publication is authorized.

If any other existing runtime file is required, stop with `BLOCKED_BEFORE_WRITE`.

## 13. Verification

Focused:

`node --test jarvis-core/test/gmail-live-recovery-operator.test.js jarvis-core/test/gmail-new-source-enrollment-publication.test.js`

Then full:

`npm.cmd run verify`

Development execution remains offline except mocked provider calls. No real OAuth,
Google or production World State mutation.

## 14. Completion

After static review + focused pass + full local verify, Gmail recovery development
is complete.

The only remaining steps are:

- protected integration PR/hosted CI/merge;
- operator execution of the ratified runbook against canonical main.


## 15. Ratified stage-evidence compatibility repair

Main-HQ confirmed an existing contract mismatch that blocks Candidate v1 from consuming
the existing Gmail stage-operator output.

The live and verifier child evidence are already independently required to contain:

`gmailVerifierStatus = "verified_promotable"`

but `executePreparedGmailReadonlyStageGate()` omits that field from its returned
verified stage-evidence object. Candidate v1 correctly requires the explicit field.

This is a narrow evidence-propagation defect, not a new source-identity semantic.

The authorized implementation scope is expanded by exactly:

- `jarvis-core/src/academic/gmail-readonly-stage-operator.js`
- `jarvis-core/test/gmail-readonly-stage-operator.test.js`

Required repair:

- return `gmailVerifierStatus: verified.gmailVerifierStatus` from the operator result;
- preserve every existing validation and authority boundary;
- add regression coverage proving the operator output exposes exactly
  `verified_promotable` after both child evidence validators admit it;
- do not add compatibility defaults or synthesize the status when either child omitted
  or disagreed with the required contract.

The existing CLI already serializes `...result`, so no CLI semantic change is required.

No other existing file is authorized by this scope expansion.


## 16. Live provider-subject repair: exact OpenID identity scope

The first real Provider Identity Anchor attempt on 2026-09-27 authenticated
successfully but failed closed with `gmail_provider_subject_unavailable`.

Google's access-token introspection only provides the immutable Google `sub`
identity claim when the token is identity-bound. The previous bootstrap requested
only `gmail.readonly`, while the Provider Anchor contract required `sub`. That
made the live contract unsatisfiable.

Main-HQ therefore ratifies the minimal scope repair:

- Gmail content authority remains exactly
  `https://www.googleapis.com/auth/gmail.readonly`;
- add exactly the OIDC identity scope `openid`;
- do not request `email`, `profile`, Gmail write/modify/send, or any other scope;
- tokeninfo must admit exactly the two-scope set
  `{ gmail.readonly, openid }`, independent of provider ordering;
- Provider Anchor scopeSetId becomes `gmail-readonly-openid-v1`;
- the raw provider `sub` remains transient and is persisted only as the existing
  keyed HMAC subjectDigest;
- no email address or profile field is retained or needed.

This is an identity-proof compatibility repair. It does not widen Gmail data
authority and it does not change Candidate, publication, registry lineage, or
Academic Refresh semantics.

A credential minted under the old gmail.readonly-only scope set cannot satisfy the
Provider Anchor and must not be reused for this recovery. Start a fresh recovery
attempt with a new credential file and new sourceAccount.


## 17. Live tokeninfo numeric-representation repair

The second live Provider Identity Anchor attempt reached tokeninfo with the exact
identity-bound scope set and failed closed with
`gmail_provider_token_validity_incoherent`.

Google's documented access-token tokeninfo response represents both `exp` and
`expires_in` as decimal JSON strings. The original introspection adapter admitted
only JavaScript numeric integers, making the live provider representation
incompatible with the otherwise-valid proof.

Main-HQ ratifies the narrow normalization repair:

- admit either a non-negative safe integer or a bounded ASCII decimal string for
  `exp` and `expires_in`;
- normalize admitted decimal strings to integers before every existing expiry,
  maximum-lifetime and coherence check;
- reject signs, decimals, suffixes, whitespace, exponent notation, unsafe integers,
  negatives and all other representations;
- do not weaken the 7,200-second maximum or 120-second coherence tolerance;
- do not persist or expose the raw tokeninfo payload.

The existing V2 credential, preparation, anchor key and sourceAccount remain valid
for retry because publication and staged Gmail acquisition have not occurred and
the failed proof did not create an anchor artifact.


## 18. Live new-source stage verifier account binding repair

The first successful one-day new-source staged acquisition reached the offline
verifier with both legacy and new Gmail durable scopes present in the copied
stage. The verifier CLI already supports an explicit `--account` selector, but
the stage operator omitted it and therefore fell back to global account discovery.
That fallback correctly failed with `gmail_stage_account_ambiguous`.

Main-HQ ratifies the narrow repair:

- after the live child is strictly validated, pass its exact `sourceAccount` to
  the offline verifier executor;
- the CLI must invoke the existing verifier with
  `--account <live.sourceAccount>`;
- do not change global account discovery semantics;
- do not remove or rewrite legacy Gmail durable state;
- preserve the independent offline verification and live/verifier cross-evidence
  equality check.

This is an operator plumbing repair only. It adds no source identity fallback and
does not alter Candidate or publication semantics.
