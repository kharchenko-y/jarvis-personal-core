# Google Calendar — Live Read-Only Gate v1

Updated: **2026-09-05**

## Purpose

This gate advances Google Calendar from offline contract verification toward live provider evidence without authorizing Calendar writes or mutating Jarvis World State.

The first live proof is intentionally narrower than Calendar ingestion: it proves that the locally bootstrapped `calendar.readonly` credential can perform a bounded calendar-registry read. It does **not** prove that all schedule occurrences have been acquired, that every relevant calendar is selected, or that an empty result means the user has no events.

## Authority boundary

The only OAuth scope accepted by the Calendar bootstrap is:

`https://www.googleapis.com/auth/calendar.readonly`

The OAuth exchange fails closed if the provider does not return this scope or returns broader unexpected scopes. The Calendar HTTP client exposes only bounded `GET` reads under `https://www.googleapis.com/calendar/v3` and has no create/update/delete event methods.

Live execution requires:

- `JARVIS_OPERATION_MODE=read_only`
- `JARVIS_ALLOW_NETWORK=true`
- a local credential file produced by the Calendar OAuth bootstrap, defaulting to `./data/credentials/google-calendar.env`

The connectivity probe does not open the Jarvis World State database and does not call an ingestion adapter.

## Credential-file boundary

The local credential-file loader accepts exactly these keys:

- `GOOGLE_CALENDAR_CONNECTION_ID`
- `GOOGLE_OAUTH_CLIENT_ID`
- `GOOGLE_OAUTH_CLIENT_SECRET`
- `GOOGLE_CALENDAR_REFRESH_TOKEN`

Unknown keys, duplicate keys, missing required keys, unsafe connection identifiers and malformed credential values fail before provider execution.

The bootstrap writes the credential file with exclusive-create semantics. Refresh credentials remain local and must stay outside the tracked repository. Access tokens are obtained transiently and are not persisted by the bootstrap.

## Connectivity proof

The v1 connectivity probe performs exactly one logical operation:

1. call the bounded Calendar client `listCalendars()` read;
2. validate the provider response shape;
3. discard provider calendar content;
4. return only privacy-minimal evidence.

Successful state:

`verified_registry_read`

The machine result may contain:

- probe version;
- provider identifier;
- checked timestamp;
- exact OAuth scope;
- registry-read boolean;
- total calendar count;
- local connection alias;
- credential-source class;
- error category when unsuccessful;
- explicit privacy and authority booleans.

It must not return or persist calendar ids, calendar names, descriptions, event titles, locations, attendees or other provider content.

## Negative-claim boundary

Even a successful registry read has:

- `absenceClaimAllowed=false`
- `scheduleAbsenceClaimAllowed=false`

A zero calendar count is therefore not interpreted as “no schedule” or “nothing on the calendar.” Provider permission failures, malformed responses, pagination limits, network errors or rate limits remain unavailable/degraded evidence rather than verified emptiness.

## What this gate does not authorize

This gate does not authorize:

- Calendar event creation, updates, deletion or RSVP actions;
- World State mutation;
- occurrence ingestion;
- production schedule replacement;
- converting Google Calendar into a complete source of academic deadlines;
- treating Moodle-derived deadline calendars as busy time by default;
- any global absence claim.

## Verification sequence

Offline integration is accepted only after the repository verification gate is green on Ubuntu and Windows with network disabled and operation mode `halt`.

The first actual provider-backed registry probe remains a separate explicit local action. After that proof, a second bounded design/review step should cover occurrence acquisition before any Calendar World State ingestion is executed live.

Recommended live sequence:

1. verify the repository checkout is clean and current;
2. bootstrap local OAuth using the exact read-only scope, if not already configured;
3. switch only the probe process to `read_only + network=true`;
4. run the registry connectivity probe;
5. confirm that no provider content or secrets were printed or persisted;
6. restore `halt + network=false` immediately;
7. record the proof as registry connectivity evidence only.

## Current status

Integrated into `main` through PR #1 on **2026-09-05**.

Hosted verification for the integrated implementation passed on both repository runners before merge:

- Ubuntu / Node 22.16.0: **pass**;
- Windows / Node 22.16.0: **pass**.

Current evidence state:

- OAuth/read-only client: offline verified;
- bounded credential env loader: integrated and hosted verified;
- privacy-minimal registry connectivity probe: integrated and hosted verified;
- negative-claim boundary tests: integrated and hosted verified;
- live OAuth/provider registry proof: **not executed**;
- occurrence acquisition live proof: **not started**;
- Calendar World State live ingestion: **not started**.

The next Calendar capability transition is therefore **not more implementation authority**. It is an explicitly approved local provider-backed registry probe under the existing read-only gate. A successful registry probe would prove connectivity only and would not authorize occurrence ingestion or World State mutation.
