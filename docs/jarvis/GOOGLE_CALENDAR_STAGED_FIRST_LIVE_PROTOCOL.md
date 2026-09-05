# Google Calendar — Staged First Live World State Protocol v1

Updated: 2026-09-05

## Purpose

This protocol is the first boundary that may persist real Google Calendar provider content into Jarvis World State. It is deliberately stage-only.

A successful run is evidence that Calendar registry and occurrence ingestion can safely materialize into a disposable verified copy of World State. It does not authorize mutation or replacement of the historical production World State.

## Preconditions already proven

- OAuth scope is exactly `https://www.googleapis.com/auth/calendar.readonly`.
- Local OAuth bootstrap is verified.
- Live Calendar registry read is verified.
- Live bounded occurrence dry-run is verified.
- The bounded occurrence proof read 4 eligible calendars and 17 occurrences in the exact 1-day lookback / 14-day horizon window with no provider content printed or persisted.
- Parent PowerShell was restored to `halt + network=false` after the live proof.

## Stage preparation boundary

Preparation must run with:

- `JARVIS_OPERATION_MODE=halt`;
- `JARVIS_ALLOW_NETWORK=false`;
- no Calendar provider credential values present in the process environment;
- no external-write authority.

The preflight:

1. verifies replay on the historical source World State;
2. refuses source/stage path collision;
3. creates a fresh SQLite snapshot using the repository-owned verified SQLite backup path;
4. refuses overwrite of an existing stage;
5. verifies stage replay;
6. requires source/stage replay digests to match;
7. creates an exclusive local stage manifest binding the exact source and stage paths and pre-live replay state.

The stage and manifest live under local gitignored data storage and are evidence artifacts only.

## Live staged ingestion boundary

Live execution must run with:

- `JARVIS_OPERATION_MODE=read_only`;
- `JARVIS_ALLOW_NETWORK=true`;
- the existing local `google-calendar.env` credential file;
- no Calendar write authority;
- no external-write authority.

The live executor ignores the normal production `JARVIS_DB_PATH`. It accepts an explicit absolute `--stage` path and requires the matching stage manifest.

Before provider access it re-verifies:

- stage path / manifest binding;
- stage replay still matches the preflight state;
- source replay still matches the preflight state.

Then it performs exactly two World State scope refreshes against the stage:

1. `google_calendar / <connection> / calendar_registry`;
2. `google_calendar / <connection> / calendar_occurrences`.

Provider bounds for the first staged run:

- hidden calendars excluded;
- maximum registry calendars: 10;
- event-readable roles only for occurrence reads: `reader`, `writer`, `owner`;
- lookback: 1 day;
- horizon: 14 days;
- page size: 100 events per calendar;
- provider client max pages: 1;
- occurrence adapter hard total: 500.

A provider `nextPageToken` beyond the one-page bound fails closed through the Calendar client pagination limit. It is not silently interpreted as complete.

## Local data privacy

Unlike the earlier dry-run, the staged run intentionally persists normalized provider content into the disposable local stage.

The current normalized occurrence contract may retain schedule-relevant local fields such as:

- calendar identity/name/time zone;
- event identity;
- summary;
- location;
- start/end timing;
- status/transparency/visibility;
- self RSVP state;
- sanitized event link;
- description hash.

It does not persist the full attendee list or plaintext description through the occurrence normalizer.

Provider content remains `untrusted` with `instructionAuthority=none` and cannot authorize external actions.

## Post-live verifier

After network access is disabled again, the offline verifier requires:

- source World State replay unchanged from the preflight manifest;
- stage replay matched;
- SQLite integrity `ok`;
- schema version 3;
- active ingestion locks 0;
- `calendar_registry` projection verified;
- `calendar_occurrences` projection verified;
- checkpoints present for both scopes;
- latest scope commits aligned with checkpoints/projections;
- only `calendar_source` entities inside registry scope;
- only `calendar_occurrence` entities inside occurrence scope;
- registry count between 1 and 10;
- occurrence count no greater than 500.

A successful verifier returns `verified_stage_evidence`.

## Authority after success

Even successful staged evidence keeps all of these false:

- `absenceClaimAllowed`;
- `scheduleAbsenceClaimAllowed`;
- `externalWriteAuthorized`;
- `calendarWriteAuthorized`;
- `productionWorldStateWriteAuthorized`;
- `stagePromotionAuthorized`.

No automatic promotion from stage to production exists in this protocol.

## Required operator sequence

1. pull a clean current `main`;
2. confirm shell is `halt + network=false`;
3. create a new disposable Calendar stage from the trusted historical World State;
4. inspect privacy-minimal preflight output;
5. explicitly switch the live process to `read_only + network=true`;
6. execute one staged Calendar ingestion;
7. restore `halt + network=false` in a `finally` block;
8. run the offline Calendar stage verifier;
9. record the stage proof in continuity;
10. do not promote the stage without a separate architecture/review/approval step.
