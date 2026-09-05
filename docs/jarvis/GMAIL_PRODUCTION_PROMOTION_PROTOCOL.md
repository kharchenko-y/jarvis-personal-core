# Gmail Production World State Promotion Protocol

Status: implementation gate for `gmail-readonly-production-promotion-v1`.

## Purpose

Promote an already verified, disposable Gmail World State stage into the local canonical production World State without contacting Gmail and without granting any Gmail/API write authority.

This protocol is **not** a provider write operation. It only replaces a local SQLite World State file after independent offline verification.

## Required authority boundary

Every prepare/apply/verify CLI must fail before SQLite/provider-heavy imports unless all are true:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`
- no Gmail OAuth/access/refresh credential values are present in process environment
- no external-write authority flag is enabled

Promotion never authorizes Gmail writes or other external writes.

## Evidence chain

A promotion candidate is eligible only when all of the following hold:

1. The Gmail stage manifest is bound to the exact production source and exact stage paths.
2. The production source replay still matches the source digest recorded when the stage was created.
3. `verifyGmailReadonlyStageAfterExecution` returns `verified_stage_evidence` for the stage.
4. The current stage replay matches the replay digest returned by that verification.
5. `verifyGmailReadonlyWorldState` returns `verified_promotable` for the stage.
6. The durable non-Gmail digest is identical across source and stage.
7. SQLite integrity is `ok`, schema version is expected, and active ingestion locks are zero.
8. Source and stage have no pending SQLite WAL frames.

The stage manifest is an identity/source binding. Its pre-provider stage digest is **not** treated as final post-live stage authority.

## Candidate preparation

Preparation is offline and does not mutate production.

It must:

- create a verified source backup with no overwrite;
- create a verified candidate snapshot from the verified stage with no overwrite;
- prove source == backup by replay digest;
- prove stage == candidate by replay digest;
- prove the non-Gmail durable digest is unchanged in backup and candidate;
- verify the candidate Gmail World State is still `verified_promotable`;
- bind a privacy-minimal Gmail verifier evidence fingerprint into an exclusive promotion manifest;
- leave `promotionApplyAuthorized=false` and `productionWorldStateMutated=false`.

## Apply gate

The CLI requires an explicit `--apply` flag.

Before swapping files it must re-check:

- source, stage, backup, and candidate replay digests against the promotion manifest;
- non-Gmail durable digest equality;
- stage verified evidence;
- stage/candidate Gmail evidence fingerprint equality;
- SQLite integrity/schema/lock invariants;
- absence of pending WAL frames;
- absence of conflicting recovery artifacts.

The swap is local-only:

1. production source is renamed to a recovery archive;
2. candidate is renamed into the production path;
3. promoted production is independently re-verified;
4. only after successful verification is the result reported as `verified_production_gmail_state`.

## Rollback

Any post-swap verification failure must trigger automatic rollback.

Rollback must:

- move the failed candidate away from the production path;
- restore the archived original source;
- verify the restored source replay against the original pre-promotion digest;
- verify the original non-Gmail durable digest.

If rollback cannot itself be verified, the operation must fail loudly with `promotion_rollback_failed`.

## Privacy and authority

Promotion evidence contains only bounded verification facts, counts, digests, status flags, and safe error codes.

It does not authorize or report raw Gmail body/header/address/URL/attachment content.

The following remain false before and after promotion:

- `gmailWriteAuthorized`
- `externalWriteAuthorized`
- `absenceClaimAllowed`
- `teamsAbsenceClaimAllowed`

A healthy zero-message Gmail acquisition proves only emptiness of the exact bounded query contract. It never proves global Gmail absence or Teams absence.

## Operator sequence

After code/CI integration and a separately verified real Gmail stage:

1. run promotion preflight in `halt` / network-disabled state;
2. inspect privacy-minimal candidate evidence;
3. only with an intentional local-production promotion decision, run apply with explicit `--apply`;
4. immediately run the independent offline production verifier;
5. retain the verified source backup, original recovery archive, stage, stage manifest, and promotion manifest until the proof is recorded.

Do not recreate OAuth credentials and do not rerun the provider stage merely because promotion preparation fails. Diagnose the exact fail-closed error first.
