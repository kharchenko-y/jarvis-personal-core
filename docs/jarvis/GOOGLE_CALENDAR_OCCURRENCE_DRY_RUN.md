# Google Calendar — Occurrence Acquisition Dry-Run v1

Updated: **2026-09-05**

## Purpose

This gate is the next step after the verified Google Calendar registry connectivity proof. It proves a small, explicit provider-backed `events.list` acquisition window without mutating Jarvis World State and without granting any Calendar write authority.

It is an acquisition proof, not production ingestion.

## Provider authority

The OAuth scope remains exactly:

`https://www.googleapis.com/auth/calendar.readonly`

No new Google Cloud project, OAuth client, scope or provider permission is introduced.

The dry-run uses only the existing bounded Calendar `GET` client:

- `GET /calendar/v3/users/me/calendarList`;
- `GET /calendar/v3/calendars/{calendarId}/events`.

No create/update/delete/RSVP method exists or is authorized.

## Explicit acquisition bounds

Default dry-run bounds are:

- lookback: **1 day**;
- forward horizon: **14 days**;
- maximum eligible calendars: **10**;
- event page size per calendar: **100**;
- maximum pages per provider read: **1**;
- event expansion: `singleEvents=true`;
- deleted-event visibility: retained by the underlying read client;
- ordering: provider `startTime` order.

The client now accepts an explicit `maxResults` for occurrence reads and rejects values outside Google's bounded range before network access.

The dry-run CLI constructs its Calendar client with `maxPages=1`. Therefore a `nextPageToken` is not silently ignored: the client fails with `pagination_limit_exceeded`, the dry-run becomes degraded, and `scopeCompleteWithinBound=false`.

## Calendar eligibility

The provider registry is read first. The dry-run considers only non-deleted, non-hidden calendars whose provider access role is one of:

- `reader`;
- `writer`;
- `owner`.

`freeBusyReader` calendars are not used to prove full event occurrence reads.

If no eligible calendars exist, the dry-run fails closed with `no_eligible_calendars`. If the eligible set exceeds the explicit maximum, it fails before any event reads with `calendar_scope_limit_exceeded`.

## Privacy-minimal result

Provider calendar and event content is transient. The machine result may expose only bounded structural evidence such as:

- state;
- checked timestamp;
- acquisition window;
- configured bounds;
- eligible calendar count;
- calendars successfully read count;
- aggregate occurrence count;
- completeness within the bound;
- error category;
- privacy and authority booleans.

It must not return or persist:

- calendar ids or names;
- event ids or titles;
- descriptions;
- locations;
- attendees;
- meeting links;
- organizer data;
- provider payloads;
- OAuth secrets.

All provider content remains `untrusted` with `instructionAuthority=none`.

## Negative-claim boundary

Even a successful result keeps:

- `absenceClaimAllowed=false`;
- `scheduleAbsenceClaimAllowed=false`.

Therefore zero occurrences in this bounded window are not promoted into a global statement that the user has no events, no classes or no academic commitments.

## World State boundary

The dry-run has:

- `worldStateMutationAuthorized=false`;
- `calendarWriteAuthorized=false`;
- `externalWriteAuthorized=false`.

It does not open an authoritative Calendar ingestion transaction and does not advance Calendar checkpoints.

A separate staged World State design/review is required before the first provider-backed Calendar World State mutation.

## Hosted verification

Integrated through PR #2 on **2026-09-05**.

PR verification run `33960560721` passed on:

- Ubuntu / Node 22.16.0: **pass**;
- Windows / Node 22.16.0: **pass**.

The merged `main` commit is:

`ed6f809ca3697e39fb510c250f1f62780d2b0217`

Post-merge `main` verification run `33960643782` also passed fully on both Ubuntu and Windows, including the autonomous verification gate and machine-readable artifact upload.

This proves the implementation boundary only. No provider-backed occurrence read has yet been executed.

## Live execution gate

Live execution is not implied by implementation or CI. It remains a separate explicit local provider-read step after hosted tests pass.

Required local boundary:

1. clean/current checkout;
2. `JARVIS_OPERATION_MODE=read_only`;
3. `JARVIS_ALLOW_NETWORK=true`;
4. run the bounded occurrence dry-run once;
5. inspect privacy-minimal result only;
6. restore `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false` in a `finally` block;
7. record the provider proof in continuity only if the bounded result is valid.

No production World State ingestion is authorized by a successful dry-run.

## Current status

- implementation: **integrated in main**;
- hosted Ubuntu verification: **pass**;
- hosted Windows verification: **pass**;
- live provider occurrence proof: **not executed**;
- Calendar World State ingestion: **not started**;
- production World State mutation: **not authorized**;
- Calendar write authority: **false**.
