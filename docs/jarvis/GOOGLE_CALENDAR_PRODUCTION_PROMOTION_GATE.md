# Google Calendar — Production Promotion Gate v1

Updated: **2026-09-05**

## Purpose

This gate promotes the already verified disposable Google Calendar World State stage into the canonical production World State without performing another provider read and without synthesizing new Calendar freshness timestamps.

The verified stage is a complete SQLite snapshot of the trusted production World State plus the bounded Calendar registry/occurrence scopes proven on 2026-09-05.

Production promotion is a separate local mutation and remains explicitly operator-authorized.

## Why whole-file promotion

The promotion gate does **not** re-ingest Calendar entities from the stage into production.

Re-ingestion would create new local verification timestamps and could incorrectly make old provider evidence look newly verified. Instead, the gate preserves the exact stage World State by promoting a verified SQLite candidate derived from that stage.

## Offline-only authority

Promotion preparation, apply, and verification all require:

- `JARVIS_OPERATION_MODE=halt`;
- `JARVIS_ALLOW_NETWORK=false`;
- no Calendar provider credentials in the process environment;
- no external-write authority.

No Google API client is instantiated and no provider read occurs.

The apply CLI additionally requires the explicit `--apply` flag. Implementation and CI do not authorize a production mutation.

## Preflight

The preflight takes explicit absolute paths for:

- trusted production source;
- verified Calendar stage;
- fresh production backup;
- promotion candidate;
- optional manifests.

It verifies:

1. stage manifest binds the exact source and stage paths;
2. staged World State evidence still passes its offline verifier;
3. source replay matches;
4. stage replay matches;
5. every durable **non-Calendar** row is identical between source and stage;
6. a fresh verified SQLite backup of production is created;
7. a fresh verified promotion candidate is created from the verified stage;
8. backup replay exactly matches source replay;
9. candidate replay exactly matches stage replay;
10. source/candidate have no non-empty SQLite WAL sidecar; a zero-byte `-wal` plus `-shm` created by a closed read-only WAL connection is treated as inert rather than as pending database state;
11. an exclusive promotion manifest binds all paths and replay digests.

A non-empty `-wal` remains fail-closed because it may contain committed pages that are not safely represented by a single-file rename.

### Non-Calendar invariant

The non-Calendar digest covers durable rows from:

- schema migrations;
- replay control;
- non-Calendar automation runs;
- non-Calendar observation events;
- non-Calendar checkpoints;
- non-Calendar current entities;
- non-Calendar projections;
- non-Calendar scope commits;
- non-Calendar scope commit members.

Therefore a stage that changed Moodle, Gmail, manual commitments, or another non-Calendar source cannot be promoted.

## Apply

Before changing any canonical file, the apply step re-verifies source, stage, backup, candidate, and non-Calendar digests against the promotion manifest.

Immediately before the file transition it re-checks the WAL condition and removes only inert zero-byte `-wal` / associated `-shm` files. Failure to inspect or remove them aborts before the canonical SQLite file is renamed.

The file transition is recoverable:

1. canonical production source is renamed to a unique pre-promotion archive;
2. verified promotion candidate is renamed into the canonical production path;
3. the new canonical production file is replay-verified and structurally inspected;
4. if verification fails, inert sidecars from the failed candidate are removed, the failed candidate is moved aside, and the original production file is restored;
5. rollback replay must match the original source digest.

A successful promotion retains:

- the original verified stage;
- the verified production backup;
- the pre-promotion original archive;
- the promotion manifest.

## Post-promotion verifier

Success requires:

- production replay matched;
- production replay digest exactly equals verified stage replay digest;
- non-Calendar durable digest unchanged;
- SQLite integrity `ok`;
- schema version 3;
- active locks 0;
- `calendar_registry` projection verified;
- `calendar_occurrences` projection verified;
- both checkpoints present;
- both latest scope commits aligned;
- registry and occurrence entity counts equal the verified stage counts.

The verifier remains offline and credential-free.

## Authority after success

Even successful production Calendar state keeps:

- `absenceClaimAllowed=false`;
- `scheduleAbsenceClaimAllowed=false`.

Calendar data can then be integrated into Morning Shadow according to source-role and conflict policy, but a bounded Calendar refresh still cannot establish global schedule absence.

## Hosted verification

PR `#4` merged the gate into `main`.

- integration head: `26a1d8d4db1e553db3d2b3c81ea44641edfd05c6`
- pre-merge verification run: `33969285020`
  - Ubuntu / Node 22.16.0: pass
  - Windows / Node 22.16.0: pass
- merge commit: `222322728bb4b24b9d9e7ec92a7a4a7ac137ce45`
- post-merge `main` verification run: `33969366762`
  - Ubuntu / Node 22.16.0: pass
  - Windows / Node 22.16.0: pass

The hosted tests include the successful whole-file promotion path, non-Calendar drift rejection, forced post-swap verification failure with automatic rollback, offline authority boundaries, and inert SQLite sidecar cleanup on both operating systems.

## Current execution status

The gate is **merged and hosted-verified on `main`**.

Production Calendar promotion has **not** been executed and `--apply` has **not** been authorized. The next local step is the offline production-promotion preflight only. Preflight must finish with production unchanged; any later `--apply` remains a separate explicit operator decision.
