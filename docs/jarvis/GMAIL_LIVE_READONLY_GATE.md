# Gmail Live Read-Only Gate v1

Status: **implementation prepared offline; no live Gmail OAuth/provider proof recorded yet.**

This gate exists to cross the first Gmail provider boundary without silently turning the existing offline acquisition contract into production ingestion.

## Authority

The only OAuth scope requested is:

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

## Bootstrap command

Run only on the trusted local machine, never in hosted/self-hosted GitHub Actions:

```powershell
node jarvis-core/src/cli/bootstrap-gmail-readonly-oauth.js --client-json "C:\path\to\google-desktop-client.json"
```

The process opens the Google consent page when possible and also prints the safe authorization URL for manual opening. The consent screen must show Gmail read-only access only.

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

Possible states:

- `verified_body_read`: bounded list and one full get both succeeded;
- `verified_list_only`: list succeeded but the bounded lookback contained no message, so body-get authority remains unproven;
- `unavailable`: authentication/permission failed;
- `degraded`: provider/network/malformed-response failure.

Even `verified_body_read` does **not** authorize ingestion or an absence claim. `absenceClaimAllowed=false` and `teamsAbsenceClaimAllowed=false` remain hard-coded.

## Promotion rule

A successful connectivity proof is only a provider-access gate. Before Gmail data enters authoritative World State, a later integration must separately prove:

1. bounded academic query-family selection;
2. transient untrusted MIME handling;
3. durable normalization that excludes raw body/HTML/tracking/link secrets;
4. checkpoint advancement only after complete bounded enumeration;
5. replay match and no semantic corruption;
6. no external-write authority;
7. no claim that Gmail forwarding provides complete Teams or VU Outlook coverage.
