# Gmail staged-first live protocol

Status: **implementation hardening in progress; first provider-backed Gmail World State stage has not yet been executed. Production promotion remains unauthorized.**

This protocol defines the first real Gmail `gmail.readonly` ingestion into Jarvis World State. The first provider-backed run MUST target a fresh disposable stage created from the canonical production World State. A successful stage is evidence only; it is not production promotion authority.

## Safety invariants

The staged-first flow must prove all of the following:

- source World State is replay-valid before staging;
- stage is a verified SQLite backup, not an unsafe copy of a live WAL file;
- an exclusive manifest binds the exact source path, stage path, replay digests and non-Gmail durable digest;
- source and stage are still unchanged from that binding before credentials are loaded;
- the live process opens only the explicit stage path for writes;
- Gmail access uses the existing exact `https://www.googleapis.com/auth/gmail.readonly` credential;
- no Gmail mutation endpoint or external write authority exists;
- durable Gmail state is privacy-minimal receipt/health/checkpoint state only;
- provider content is `untrusted`, with `instructionAuthority=none`;
- after live ingestion, source replay state is unchanged;
- after live ingestion, all non-Gmail durable state inside the stage is unchanged;
- stage replay, SQLite integrity, locks, projection, checkpoint, query contract and verification lineage all validate offline;
- a bounded zero-message result NEVER grants global Gmail absence or Teams absence authority;
- no stage is promoted automatically.

`sourceWorldStateUnchanged` means the source replay state remained equal to the preflight-bound replay digests. It is not a claim of byte-for-byte filesystem identity.

## Credential and identity semantics

Reuse the existing local Gmail readonly credential file:

```text
data/credentials/gmail-readonly.env
```

Do not recreate the Google Cloud project, OAuth consent screen or Desktop client. Do not print or paste tokens, client secrets, refresh tokens, authorization URLs or credential-file contents.

The runtime binds the credential instance to a stable Jarvis source-account identifier derived from connection/client/refresh-token binding material. This proves credential-instance continuity, not provider mailbox profile identity. Therefore live evidence must remain truthful:

```text
credentialInstanceBound = true
providerMailboxIdentityVerified = false
```

## Phase 0 — offline boundary

Requirements:

```text
JARVIS_OPERATION_MODE=halt
JARVIS_ALLOW_NETWORK=false
```

Gmail credential values must not already be present in the process environment. External-write flags must not be enabled. The working tree and Git commit should be pinned before operator execution.

The canonical production source path should be recovered from already retained trusted continuity/stage binding rather than guessed from a filename.

## Phase 1 — fresh source-bound stage preflight

Use a new stage path that does not already exist:

```powershell
node .\jarvis-core\src\cli\prepare-gmail-readonly-stage.js `
  --source "<ABSOLUTE_CANONICAL_WORLD_STATE_PATH>" `
  --stage "<ABSOLUTE_FRESH_GMAIL_STAGE_PATH>"
```

Optional explicit manifest path:

```text
--manifest <ABSOLUTE_MANIFEST_PATH>
```

Default manifest:

```text
<stage>.gmail-stage.json
```

Successful status:

```text
staged_snapshot_verified
```

Required successful evidence includes:

```text
snapshotCreated=true
manifestCreated=true
sourceReplayMatched=true
stageReplayMatched=true
replayDigestMatch=true
nonGmailStateUnchanged=true
networkUsed=false
credentialsLoaded=false
providerContentRead=false
productionWorldStateMutated=false
```

The manifest binds:

- source path;
- stage path;
- source expected/actual replay digest;
- stage expected/actual replay digest;
- non-Gmail durable digest;
- schema version;
- creation time.

The preflight must fail closed for unsafe operation/network/write authority, credential material in process env, invalid/colliding paths, existing stage/manifest, replay mismatch, active locks, snapshot failure or non-Gmail durable-state mismatch.

## Phase 2 — exactly one provider-backed stage run

Before the live run:

```text
JARVIS_OPERATION_MODE=read_only
JARVIS_ALLOW_NETWORK=true
```

Run:

```powershell
node .\jarvis-core\src\cli\ingest-gmail-readonly-stage.js `
  --stage "<ABSOLUTE_FRESH_GMAIL_STAGE_PATH>"
```

Optional arguments:

```text
--manifest <ABSOLUTE_MANIFEST_PATH>
--env <GMAIL_READONLY_ENV_FILE>
--lookback-days <1..14>
```

Defaults:

```text
env = ./data/credentials/gmail-readonly.env
lookback-days = 7
```

Critical ordering: **the CLI verifies source/stage/manifest binding before loading credential material.** If source or stage drifted after preflight, the process fails before provider client construction.

The live runtime:

- calls `openStore(stagePath)` only;
- never routes writes through an implicit production `JARVIS_DB_PATH`;
- performs one bounded Gmail receipt ingestion;
- persists only sanitized Gmail World State to the disposable stage;
- does not download attachments;
- does not render HTML, follow links or fetch trackers;
- never grants Gmail write authority;
- never grants production World State write authority;
- closes the stage before offline verification.

Run the operator command inside a PowerShell `try/finally` that restores:

```text
JARVIS_OPERATION_MODE=halt
JARVIS_ALLOW_NETWORK=false
```

Do not rerun automatically after any failure.

## Phase 3 — immediate offline stage verification

After returning to `halt` / `network=false`, run:

```powershell
node .\jarvis-core\src\cli\verify-gmail-readonly-stage.js `
  --stage "<ABSOLUTE_FRESH_GMAIL_STAGE_PATH>"
```

Optional:

```text
--manifest <ABSOLUTE_MANIFEST_PATH>
--account <SOURCE_ACCOUNT>
```

If `--account` is omitted, the verifier discovers exactly one Gmail `academic_mail_receipts` source account from the stage and fails closed if that identity is ambiguous.

Successful status:

```text
verified_stage_evidence
```

Required evidence:

```text
sourceWorldStateUnchanged=true
nonGmailStateUnchanged=true
stageReplayMatched=true
databaseIntegrity=ok
schemaVersion=3
activeLocks=0
gmailVerifierStatus=verified_promotable
checkpointPresent=true
checkpointValid=true
queryContractBound=true
bootstrapProvenancePresent=true
projectionStatus=verified
projectionValid=true
replayEligible=true
verificationLineageValid=true
failureCodes=[]
networkUsed=false
providerClientInstantiated=false
credentialsLoaded=false
absenceClaimAllowed=false
teamsAbsenceClaimAllowed=false
externalWriteAuthorized=false
gmailWriteAuthorized=false
productionWorldStateWriteAuthorized=false
stagePromotionAuthorized=false
```

## Non-Gmail durable-state invariant

Gmail stage execution is allowed to change Gmail durable state only.

The manifest stores a canonical digest over non-Gmail durable rows from the trusted source. The same digest must match:

1. source before live execution;
2. stage before live execution;
3. source after live execution;
4. stage after Gmail live execution.

The digest covers non-Gmail rows in durable replay/World State structures, including runs, events, checkpoints, current entities, projection scopes, scope commits and scope-commit members, plus schema control state.

Any non-Gmail durable mutation causes:

```text
non_gmail_state_changed
```

and stage evidence becomes invalid. This prevents an apparently valid Gmail stage from silently carrying unrelated Moodle, Calendar or manual-state changes.

## Privacy allowlist

Durable Gmail receipt state must not contain:

- body text;
- HTML;
- plaintext sender or recipient addresses;
- subject text;
- raw headers;
- raw provider message/thread IDs as content fields;
- URLs or tracking URLs;
- attachment names or bytes;
- provider instructions treated as Jarvis instructions.

Operator proof output must not return provider content. Expected flags include:

```text
providerContentPersistedToStage=true
providerContentPersistedToProduction=false
providerContentReturnedToOperator=false
providerContentLogged=false
rawBodyPersisted=false
rawHtmlPersisted=false
rawHeadersPersisted=false
rawAddressesPersisted=false
urlsPersisted=false
attachmentsDownloaded=false
contentTrust=untrusted
instructionAuthority=none
```

The stable opaque delivery identity is World State identity, not semantic recognition authority.

## Truthful freshness and bounded absence

A complete Gmail scope can include historical receipts carried from an earlier verified provider run. Carry-forward does not refresh `lastVerifiedAt` unless the provider actually re-returned and reverified that immutable receipt.

A zero-message bounded poll may prove only that the exact approved bounded Gmail query returned zero messages during that run. It does NOT prove:

- the mailbox globally contains no relevant mail;
- no older relevant mail exists outside the lookback;
- Teams has no unread/new activity;
- another provider path is empty.

Therefore both remain false:

```text
absenceClaimAllowed=false
teamsAbsenceClaimAllowed=false
```

## Failure rule

If any stage invariant fails:

1. restore `halt` and `network=false`;
2. do not rerun provider ingestion immediately;
3. do not edit/copy/repair the canonical production database;
4. preserve only privacy-minimal diagnostics;
5. treat the stage as disposable/quarantined evidence;
6. fix the root cause;
7. begin again from a new fresh stage path.

Do not rebuild replay merely to make a mismatch disappear.

## Promotion rule

A successful Gmail staged run is **evidence only**.

It does not authorize copying the stage into production, applying Gmail rows to production, changing Gmail remotely, or claiming global absence. Production promotion requires its own reviewed and hosted-verified gate plus a separate explicit production decision.

At the time of this protocol revision, the first real provider-backed Gmail World State stage has **not** been executed.