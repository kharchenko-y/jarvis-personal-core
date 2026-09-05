# Gmail staged-first-live protocol

Status: **integrity prerequisites closed and hosted-verified; ready for one explicitly approved provider-backed disposable staged run. Production World State ingestion remains unauthorized.**

This protocol defines the first provider-backed Gmail receipt ingestion as a disposable staging exercise. It does not authorize a write into the historical production World State database.

## Safety objective

The first live Gmail receipt ingestion must prove all of the following without risking the real World State:

- the source World State is internally healthy and replayable before staging;
- the stage is created with SQLite backup semantics rather than by copying one WAL-mode file;
- the source and stage have matching replay digests before provider access;
- Gmail access remains exact `gmail.readonly` and GET-only;
- provider content remains transient and untrusted;
- only privacy-minimal Gmail receipt/health/checkpoint state is durable;
- locally carried receipts do not gain fabricated provider-verification freshness;
- Gmail completeness never implies Teams completeness or global absence;
- the staged database remains integral and replayable after ingestion;
- any discrepancy results in disposal/quarantine of the stage, not repair of the production database.

## Closed execution prerequisites

The two remaining World State integrity prerequisites are now closed in verified baseline `a1a3077e6aaca3ac1a9ee078b8fc94ae5b26c8ac`, with hosted Windows + Ubuntu CI green:

1. **Atomic ingestion finalization / abandoned-lock consistency — closed.** Complete-scope materialization, projection/checkpoint/scope commit, verified run finalization and ingestion-lock release finalize inside one SQLite transaction. A fault during finalization rolls the scope transition back instead of leaving a committed checkpoint with an attempted run or abandoned lock.
2. **Truthful carried-receipt freshness — closed.** A historical Gmail receipt carried forward because the current bounded poll did not return it preserves the provider verification timestamp/run that actually established it. Repeated zero polls do not fabricate fresh confirmation. If Gmail returns the same immutable receipt in a later poll, a distinct verification event may advance provider-verification freshness. Replay and the Gmail verifier validate this lineage.

Closing these prerequisites makes the **disposable staged exercise** ready for explicit execution. It does not authorize production ingestion.

## Phase 0 — pin and halt

Before staging:

- pin the exact reviewed Git commit;
- use a clean working tree;
- set `JARVIS_OPERATION_MODE=halt`;
- set `JARVIS_ALLOW_NETWORK=false`;
- do not load Gmail credentials into the stage-preparation process environment;
- ensure external write authority is false;
- ensure no Jarvis process is actively ingesting the source database.

## Phase 1 — create the disposable stage

Use the repository-owned preflight:

```powershell
$env:JARVIS_OPERATION_MODE = "halt"
$env:JARVIS_ALLOW_NETWORK = "false"

npm.cmd run prepare:gmail:readonly:stage -- `
  --source "<ABSOLUTE_SOURCE_WORLD_STATE_PATH>" `
  --target "<ABSOLUTE_NEW_STAGE_PATH>"
```

The command must fail closed when:

- operation mode is not `halt`;
- networking is not disabled;
- Gmail credential material is present in the process environment;
- external-write authority is enabled;
- source/target paths are missing, relative, identical or otherwise invalid;
- the source has an active ingestion lock;
- source replay does not match;
- the verified SQLite snapshot cannot be created;
- stage replay does not match;
- source and stage replay digests differ;
- the target already exists.

It must never overwrite an existing target.

Expected successful status:

```text
staged_snapshot_verified
```

The CLI output is intentionally privacy-minimal and must not print local database paths, entity payloads, provider identifiers, message content or credentials.

## Phase 2 — provider-backed ingestion against stage only

This phase crosses a real provider/network boundary and writes sanitized semantic state to a disposable local SQLite database. It therefore requires explicit user approval even though production remains untouched.

The live boundary is:

```text
halt + network=false
        ↓
verified disposable stage
        ↓
read_only + network=true
        ↓
ONE bounded Gmail receipt ingestion, stage DB only
        ↓
finally
        ↓
halt + network=false
```

Requirements:

- exact `gmail.readonly` OAuth scope only;
- no Gmail mutation endpoints;
- no attachment downloads;
- no rendered HTML, link following or tracker fetches;
- provider content remains `untrusted` with `instructionAuthority=none` and `externalWriteAuthorized=false`;
- the production World State path is never supplied to the ingestion process for this first run;
- `JARVIS_DB_PATH` must point to the newly verified disposable stage for the provider-backed process;
- the provider-backed command executes exactly once before offline validation.

Do not expect the live count to equal the earlier dry-run count. The inbox can legitimately change. Validate the staged run's own bounded counts and completeness instead.

## Phase 3 — immediate offline validation

After the one provider-backed stage run, restore `halt` and `network=false` before any validation.

Require all of the following:

- ingestion exit code 0;
- run status `verified`;
- active ingestion locks = 0;
- SQLite `integrity_check = ok`;
- projection status verified for the exact Gmail receipt scope;
- exactly one current Gmail acquisition-health entity;
- every other current entity in that scope is an allowed Gmail delivery receipt;
- health state healthy;
- `pollSucceeded=true`;
- `scopeComplete=true`;
- `paginationTruncated=false`;
- `responseTruncated=false`;
- `bodyCoverageLimited=false`;
- checkpoint exists and is valid;
- checkpoint query-contract fingerprint matches the current approved query contract;
- checkpoint/account binding matches the current credential source identity contract;
- Gmail-specific offline verifier returns `verified_promotable`;
- Gmail-specific offline verifier reports `verificationLineageValid=true`;
- replay verification returns `matched=true` with no unreplayable Gmail scope;
- only the intended Gmail scope changed relative to the pre-stage baseline;
- `absenceClaimAllowed=false` and `teamsAbsenceClaimAllowed=false` remain unchanged.

Run the Gmail-specific offline verifier against the stage using the exact source-account identifier produced by the approved ingestion boundary.

## Truthful freshness acceptance

A complete scope may contain historical receipts that were not returned by the current bounded Gmail poll. Their presence in the complete materialized scope is **local carry-forward**, not fresh provider evidence.

For a carried receipt:

- durable payload and evidence must exactly match the already stored immutable receipt;
- `lastVerifiedAt` must remain the time of the provider-backed run that actually established/reverified that receipt;
- `lastRunId` must remain that provider-backed verification run;
- the first transition into carried state may record only a privacy-minimal internal `verification-preservation-v1` journal marker;
- repeated zero polls may reuse that carry lineage and must not create fabricated provider freshness or unbounded carry-event churn.

When the provider actually returns the same immutable receipt in a later complete poll:

- it may record a distinct `verified` journal event;
- `lastVerifiedAt` and `lastRunId` may advance to that provider-backed run;
- any immutable receipt mismatch fails closed before checkpoint advancement.

Replay and the Gmail-specific verifier must be able to reconstruct and validate either lineage. A malformed carry marker, a carried timestamp from the future, a non-verified preservation run, or a current row whose freshness cannot be explained by the latest scope commit or valid carry lineage is not acceptable.

## Privacy allowlist

Do not accept privacy merely because boolean flags say raw content was not persisted. Inspect the actual durable schema.

For receipt v2, durable receipt payload/evidence must not contain:

- plaintext sender or sender domain;
- subject or subject fingerprint;
- raw provider message ID;
- provider message ID hash as a redundant durable field;
- thread ID or thread fingerprint;
- Internet Message-ID or fingerprint;
- body text;
- HTML;
- raw headers;
- full addresses;
- URLs or tracking URLs;
- attachment names or bytes;
- routing-family IDs presented as semantic recognition.

The stable `deliveryKey` is an opaque World State identity, not semantic content and not Teams recognition.

The internal verification-preservation marker is limited to its journal version plus prior World State verification timestamp/run identity. It must not contain provider message content, addresses, subjects, URLs or provider identifiers.

These properties must remain non-authoritative:

```text
contentTrust = untrusted
instructionAuthority = none
externalWriteAuthorized = false
recognitionAuthority = none
absenceClaimAllowed = false
teamsAbsenceClaimAllowed = false
semanticRecognitionPerformed = false
```

## Failure / rollback rule

If any staged invariant fails:

1. restore `JARVIS_OPERATION_MODE=halt`;
2. restore `JARVIS_ALLOW_NETWORK=false`;
3. do not retry provider ingestion immediately;
4. preserve only privacy-minimal diagnostics needed for root-cause analysis;
5. quarantine or delete the disposable stage;
6. leave the production World State untouched;
7. fix the root cause and repeat from a newly created stage.

Do not run replay rebuild merely to make a mismatch disappear.

## Promotion criterion

A successful staged run is evidence only. It does **not** automatically authorize a production World State write.

Production promotion requires a separate explicit decision after:

- stage preparation succeeds from the trusted source World State;
- one provider-backed staged ingestion succeeds;
- offline Gmail verifier returns `verified_promotable` and `verificationLineageValid=true`;
- SQLite integrity succeeds;
- replay matches;
- privacy allowlist inspection succeeds;
- the exact scope delta is expected;
- no provider-write, global-absence or Teams-completeness authority was introduced.

No staged database, checkpoint or current projection is copied into production automatically. Production ingestion, if ever approved, is a separate operation against a freshly verified production boundary.