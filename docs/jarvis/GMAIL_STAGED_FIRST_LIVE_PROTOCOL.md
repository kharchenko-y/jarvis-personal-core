# Gmail staged-first-live protocol

Status: **prepared, execution blocked until the remaining World State integrity blockers are closed**.

This protocol defines the first provider-backed Gmail receipt ingestion as a disposable staging exercise. It does not authorize a write into the historical production World State database.

## Safety objective

The first live Gmail receipt ingestion must prove all of the following without risking the real World State:

- the source World State is internally healthy and replayable before staging;
- the stage is created with SQLite backup semantics rather than by copying one WAL-mode file;
- the source and stage have matching replay digests before provider access;
- Gmail access remains exact `gmail.readonly` and GET-only;
- provider content remains transient and untrusted;
- only privacy-minimal Gmail receipt/health/checkpoint state is durable;
- Gmail completeness never implies Teams completeness or global absence;
- the staged database remains integral and replayable after ingestion;
- any discrepancy results in disposal/quarantine of the stage, not repair of the production database.

## Current execution blockers

Do not execute the provider-backed stage until both are closed and verified by hosted Windows + Ubuntu CI:

1. **Atomic ingestion finalization / abandoned-lock recovery**: complete-scope materialization, verified run finalization and lock state must not be able to diverge across a process crash.
2. **Truthful carried-receipt freshness**: a historical Gmail receipt carried forward locally must not gain a new `lastVerifiedAt` or equivalent provider-confirmation metadata unless the provider returned it in the current poll.

The stage-preparation command itself is safe to use before those blockers are closed because it performs no provider access and does not mutate the source database.

## Phase 0 — pin and halt

Before staging:

- pin the exact reviewed Git commit;
- use a clean working tree;
- set `JARVIS_OPERATION_MODE=halt`;
- set `JARVIS_ALLOW_NETWORK=false`;
- do not load Gmail credentials into the process environment;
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

**Blocked until the two integrity blockers above are closed.**

When separately approved, the live boundary is:

```text
halt + network=false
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
- the production World State path is never supplied to the ingestion process for this first run.

Do not expect the live count to equal an earlier dry-run count. The inbox can legitimately change. Validate the authoritative run's own bounded counts instead.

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
- replay verification returns `matched=true` with no unreplayable Gmail scope;
- only the intended Gmail scope changed relative to the pre-stage baseline.

Run the Gmail-specific offline verifier against the stage using the exact source-account identifier produced by the approved ingestion boundary.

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

- the crash-consistency blocker is closed;
- the carried-receipt freshness blocker is closed;
- hosted Windows and Ubuntu CI are green for those fixes;
- stage preparation succeeds;
- one provider-backed staged ingestion succeeds;
- offline Gmail verifier succeeds;
- SQLite integrity succeeds;
- replay matches;
- privacy allowlist inspection succeeds;
- the exact scope delta is expected;
- no provider-write or Teams-completeness authority was introduced.
