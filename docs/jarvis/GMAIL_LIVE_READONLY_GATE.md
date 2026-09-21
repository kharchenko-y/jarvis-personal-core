# Gmail Live Read-Only Gate v1

Status: **live OAuth/provider connectivity and bounded acquisition dry-run are verified; privacy/checkpoint/crash/freshness integrity gates are closed; the first provider-backed World State ingestion is ready only as an explicitly approved disposable staged run. Production Gmail World State ingestion is not authorized.**

This gate crosses Gmail provider boundaries incrementally without silently turning read-only provider access into production ingestion authority.

## Authority

The only OAuth scope requested and granted is:

`https://www.googleapis.com/auth/gmail.readonly`

The bootstrap rejects a returned scope set that contains anything broader. It does not request `gmail.modify`, `gmail.send`, mailbox settings scopes, or any write authority.

The provider client remains limited to:

- `GET users.messages.list`;
- `GET users.messages.get?format=full`.

No send, modify, archive, trash, delete, label mutation, attachment download, history/watch subscription, browser rendering, remote-image fetch, link fetch, or external write is authorized.

Provider content is always treated as `untrusted` with `instructionAuthority=none`, `recognitionAuthority=none` unless a separate bounded recognizer establishes only its own semantic fact, and `externalWriteAuthorized=false`.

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

## Connectivity proof

The connectivity gate runs only inside an explicit temporary boundary:

```text
read_only + network=true
        ↓
GET list + at most one bounded format=full get
        ↓
provider content discarded
        ↓
halt + network=false
```

Trusted local proof recorded 2026-09-04:

- result state: `verified_body_read`;
- lookback: 7 days / 604800 seconds;
- `users.messages.list`: proven;
- one bounded `users.messages.get?format=full`: proven;
- zero-message case: false;
- provider returned a next-page token: yes, expected because this connectivity probe intentionally requests only one reference and makes no completeness claim;
- provider content returned to the operator: no;
- provider content persisted: no;
- provider content logged: no;
- external write authority: false;
- Gmail absence claim allowed: false;
- Teams absence claim allowed: false;
- secret values printed: false;
- process exit code: 0;
- parent shell restored to `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`.

This proves real body-capable read authority for the exact credential/scope/path combination. It does **not** prove forwarding completeness, semantic completeness, Teams completeness or production World State ingestion.

## Verified bounded acquisition dry-run

A separate 7-day live acquisition dry-run has now been executed successfully on the trusted local host.

Conservative routing hints remain:

- `vu_academic` -> `from:vu.lt`;
- `teams_missed_activity` -> `from:no-reply@teams.mail.microsoft`.

These are acquisition hints only, never semantic classifications. The Teams sender route was tightened after a live forwarded Teams notification was observed from `no-reply@teams.mail.microsoft`; downstream missed-activity recognition remains independent, so mention/meeting/other Teams notifications do not become missed-activity facts merely because the sender query matched.

Verified result:

- state: healthy;
- matched messages: 4;
- acquired messages: 4;
- duplicate provider ids: 0;
- pagination truncated: false;
- body coverage limited: false;
- exact bounded scope complete: true;
- checkpoint candidate eligible: true;
- checkpoint persisted: false;
- provider content returned to operator: false;
- provider content persisted or logged: false;
- raw headers/addresses/URLs persisted: false;
- attachments downloaded: false;
- `absenceClaimAllowed=false`;
- `teamsAbsenceClaimAllowed=false`;
- parent process restored to `halt + network=false`.

The dry-run proves only the exact approved bounded Gmail query contract at that run. It does not prove global mailbox absence, complete VU Outlook forwarding or complete Teams coverage.

## Durable Gmail World State contract

The privacy-minimal durable implementation is integrated and hosted-verified. The exact World State scope is `gmail / <bounded account> / academic_mail_receipts`.

Allowed current entity types in that scope are:

- `gmail_delivery_receipt`;
- exactly one `gmail_acquisition_health` once materialized.

Durable Gmail delivery receipts do **not** retain raw or semantic provider content such as:

- plaintext sender or sender domain;
- subject or subject fingerprint;
- raw provider message id or redundant provider-id hash;
- thread id or thread fingerprint;
- Internet Message-ID or fingerprint;
- body text or HTML;
- raw headers or full addresses;
- URLs/tracking URLs;
- attachment names or bytes.

The stable delivery identity is opaque World State identity only. It does not grant Teams recognition, instruction authority, external-write authority or absence authority.

## Closed integrity findings

All five reviewed High findings are closed in verified baseline `a1a3077e6aaca3ac1a9ee078b8fc94ae5b26c8ac` with hosted Ubuntu + Windows verification:

1. **H1 — privacy-minimal receipts:** durable receipt/health state excludes raw provider semantic content and authority-bearing fields.
2. **H2 — source/account binding:** Gmail World State verification is bounded to the intended source/account/scope contract.
3. **H3 — query-contract checkpoint binding:** durable checkpoints carry and validate the approved query-contract fingerprint and bounded bootstrap provenance; changed contracts cannot silently reuse a checkpoint.
4. **H4 — atomic finalization:** complete-scope materialization, projection, checkpoint/scope commit, run verification and ingestion-lock release finalize atomically in one SQLite transaction or roll back together.
5. **H5 — truthful carried-receipt freshness:** receipts carried forward only from local historical state preserve the provider verification timestamp/run that actually established them. Repeated zero polls do not fabricate fresh provider confirmation. A receipt actually returned by Gmail may record a distinct verification event and advance provider-verification freshness.

Replay understands the carry/reverification lineage. The Gmail-specific offline verifier requires `verificationLineageValid=true` and fails closed on malformed or impossible lineage.

## Disposable staged-first-live boundary

The first provider-backed Gmail receipt ingestion must **not** target the historical production World State.

The repository-owned stage preflight runs with `halt + network=false`, no Gmail credentials and no external-write authority. It:

- verifies the source World State replay before staging;
- refuses active ingestion locks;
- creates a new disposable SQLite stage using verified SQLite backup semantics instead of copying one WAL-mode file;
- refuses to overwrite an existing stage;
- verifies the staged replay;
- requires source/stage replay digests to match;
- emits only privacy-minimal structural status, not local paths, payloads, provider identifiers or credentials.

Only after that preflight and explicit user approval may one bounded provider-backed ingestion run against the **stage path only**:

```text
halt + network=false
        ↓
verified disposable stage
        ↓
read_only + network=true
        ↓
ONE bounded Gmail receipt ingestion into stage only
        ↓
finally: halt + network=false
        ↓
offline Gmail verifier + SQLite integrity + replay + scope-delta checks
```

A successful staged run is evidence only. It does not authorize copying staged state to production or performing a production Gmail refresh.

## Post-stage acceptance requirements

Immediately after the provider-backed staged run, with network disabled, require all of the following:

- ingestion exit code 0 and run status `verified`;
- active ingestion locks = 0;
- SQLite `integrity_check = ok`;
- projection verified for the exact Gmail receipt scope;
- exactly one current Gmail acquisition-health entity and only allowed Gmail entity types;
- health state healthy with `pollSucceeded=true` and `scopeComplete=true`;
- no pagination, response or body-coverage limitation;
- checkpoint valid, query-contract-bound and account-bound;
- `absenceClaimAllowed=false` and `teamsAbsenceClaimAllowed=false`;
- Gmail offline verifier status `verified_promotable`;
- Gmail verifier `verificationLineageValid=true`;
- replay `matched=true` with no unreplayable scope;
- privacy allowlist pass against the actual durable state, not just booleans;
- only the intended staged Gmail scope changed relative to the pre-stage snapshot.

Any discrepancy means the disposable stage is rejected/quarantined and production remains untouched.

## Current promotion state

- exact OAuth/read-only authority: **passed**;
- live connectivity/body-read proof: **passed**;
- bounded live acquisition dry-run: **passed**;
- privacy-minimal durable Gmail receipts/health contract: **passed offline + hosted CI**;
- query-contract checkpoint binding: **passed**;
- atomic World State finalization: **passed**;
- truthful carried-receipt freshness + replay lineage: **passed**;
- staged-first-live preparation: **passed offline + hosted CI**;
- one provider-backed disposable staged ingestion: **ready, not yet executed; explicit user approval required**;
- production World State Gmail ingestion: **not authorized / not started**;
- production automation changes: **blocked unless separately approved**.