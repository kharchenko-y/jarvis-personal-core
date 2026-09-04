# Gmail Live Read-Only Gate v1

Status: **live OAuth/provider proof verified on the trusted local Windows host; authoritative Gmail ingestion is still not authorized.**

This gate crosses the first Gmail provider boundary without silently turning the existing offline acquisition contract into production ingestion.

## Authority

The only OAuth scope requested and granted is:

`https://www.googleapis.com/auth/gmail.readonly`

The bootstrap rejects a returned scope set that contains anything broader. It does not request `gmail.modify`, `gmail.send`, mailbox settings scopes, or any write authority.

The provider client remains limited to:

- `GET users.messages.list`;
- `GET users.messages.get?format=full`.

No send, modify, archive, trash, delete, label mutation, attachment download, history/watch subscription, browser rendering, remote-image fetch, link fetch, or external write is authorized.

## Credential boundary

OAuth uses a Google **Desktop app** client JSON and a random PKCE verifier/challenge. The callback listener binds only to `127.0.0.1` on an ephemeral port and requires an exact state match.

On success, credentials are written by default to:

`./data/credentials/gmail-readonly.env`

`data/` is gitignored. The writer uses create-new semantics (`wx`) and will not overwrite an existing credential file. The file contains only:

- `GMAIL_READONLY_CONNECTION_ID`;
- `GMAIL_OAUTH_CLIENT_ID`;
- `GMAIL_OAUTH_CLIENT_SECRET`;
- `GMAIL_READONLY_REFRESH_TOKEN`.

The bootstrap never stores the short-lived access token and never prints client secret, refresh token, access token, authorization code, or PKCE verifier.

## Verified local OAuth bootstrap

Trusted local proof recorded 2026-09-04:

- platform: Windows / local interactive PowerShell;
- connection id: `default`;
- granted scope: exact `gmail.readonly`;
- callback: loopback `127.0.0.1` on an ephemeral port;
- refresh token stored locally: yes;
- access token persisted: no;
- credential file: `data/credentials/gmail-readonly.env`;
- secret values printed by bootstrap: no.

The Google consent screen showed read-only Gmail access only. No broader write-capable scope was accepted.

## Connectivity proof command

After OAuth bootstrap, use a separate explicit read-only network gate:

```powershell
$env:JARVIS_OPERATION_MODE = "read_only"
$env:JARVIS_ALLOW_NETWORK = "true"
try {
    node jarvis-core/src/cli/probe-gmail-readonly.js --env ".\data\credentials\gmail-readonly.env" --lookback-days 7
}
finally {
    $env:JARVIS_OPERATION_MODE = "halt"
    $env:JARVIS_ALLOW_NETWORK = "false"
}
```

The probe requests at most one recent non-spam/non-trash message reference. If one exists, it performs exactly one `format=full` get to prove body-capable read authority, then discards provider content. The result reports only bounded booleans/status; it does not return or persist provider message IDs, thread IDs, sender, subject, body, headers, attachment names, URLs, or tokens.

## Verified local provider proof

Trusted local proof recorded 2026-09-04:

- result state: `verified_body_read`;
- lookback: 7 days / 604800 seconds;
- `users.messages.list`: proven;
- one bounded `users.messages.get?format=full`: proven;
- zero-message case: false;
- provider returned a next-page token: yes, which is expected because this connectivity probe intentionally requests only one reference and does not claim bounded-query completeness;
- provider content returned to the operator: no;
- provider content persisted: no;
- provider content logged: no;
- external write authority: false;
- Gmail absence claim allowed: false;
- Teams absence claim allowed: false;
- secret values printed: false;
- process exit code: 0;
- parent shell restored to `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`.

This proves real body-capable read authority for the exact credential/scope/path combination. It does **not** prove production query completeness, forwarding completeness, semantic extraction, or authoritative World State ingestion.

## Bounded acquisition dry-run stage

The next gate is intentionally still non-authoritative. It uses only conservative routing hints:

- `vu_academic` -> `from:vu.lt`;
- `teams_missed_activity` -> `subject:(Microsoft Teams)`.

These are acquisition hints only, never semantic classifications.

The dry-run:

- uses the existing bounded 1-14 day planner;
- excludes Spam/Trash;
- caps pages, page size and unique messages;
- fetches `format=full` only through the read-only client;
- parses MIME only in memory;
- does not download attachments;
- may perform downstream Teams missed-activity recognition in memory;
- emits counts/status only;
- does not print or persist provider message ids, thread ids, sender addresses, subjects, bodies, HTML, URLs, attachment names or OAuth material;
- never persists a checkpoint;
- keeps `absenceClaimAllowed=false` and `teamsAbsenceClaimAllowed=false`.

## Promotion rule

The live connectivity proof is only a provider-access gate. Before Gmail data enters authoritative World State, the integration must still separately prove:

1. bounded academic query-family selection;
2. transient untrusted MIME handling on real bounded queries;
3. durable normalization that excludes raw body/HTML/tracking/link secrets;
4. checkpoint persistence only after complete bounded enumeration;
5. replay match and no semantic corruption after the first authoritative refresh;
6. no external-write authority;
7. no claim that Gmail forwarding provides complete Teams or VU Outlook coverage.

Current promotion state:

- provider OAuth/body-read authority: **passed**;
- bounded live acquisition dry-run: **prepared, awaiting trusted local proof**;
- authoritative World State Gmail ingestion: **blocked**;
- production automation changes: **blocked**.
