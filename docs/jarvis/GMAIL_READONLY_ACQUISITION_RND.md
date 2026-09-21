# Gmail Read-Only Acquisition + Health Contract v1

Status: offline R&D package; no Gmail OAuth or live mailbox access has been performed.

Base branch: `research/gmail-readonly-acquisition-v1` from main `e091c4257eb3928cb9e0347aa49900e93f45b0b1`.

## Provider surface

The minimum body-capable provider path is intentionally only:

1. `GET /gmail/v1/users/me/messages` (`users.messages.list`) for bounded discovery;
2. `GET /gmail/v1/users/me/messages/{id}?format=full` (`users.messages.get`) for the parsed MIME payload.

`messages.list` returns only message/thread identities and requires `messages.get` for details. The `q` parameter supports Gmail search syntax and pagination uses `pageToken`; `maxResults` is capped by Gmail at 500.

The acquisition contract uses `format=full`, not `raw`: Gmail documents `full` as parsed body content in `payload`. `gmail.metadata` is insufficient because it cannot return body content, and Gmail also forbids `q` on `messages.list` when that scope is used.

Exact OAuth scope recommendation for a later live gate:

`https://www.googleapis.com/auth/gmail.readonly`

This is the narrowest general Gmail scope documented to expose message body content for this use case. `gmail.metadata` has no body; `gmail.modify` and `https://mail.google.com/` are broader and write-capable. Google currently classifies `gmail.readonly` as a restricted scope, so any future OAuth/provider gate must separately handle Google's verification/security requirements. This R&D package does not implement OAuth.

Official references reviewed 2026-09-04:

- https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/list
- https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/get
- https://developers.google.com/workspace/gmail/api/reference/rest/v1/Format
- https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages
- https://developers.google.com/workspace/gmail/api/auth/scopes
- https://developers.google.com/workspace/gmail/api/guides/filtering
- https://developers.google.com/workspace/gmail/api/guides/handle-errors
- https://developers.google.com/workspace/gmail/api/reference/quota

## Read-side-effect audit

The selected API operations are documented HTTP GET methods with empty request bodies. Gmail exposes message label mutation through separate write methods such as `messages.modify`; send/trash/delete/import/insert are also separate methods. The v1 client exports only `listMessages` and `getMessage` and has no modify/send/trash/delete/attachment-download API.

No documented list/get behavior marks a message read. Therefore the v1 provider contract treats these two calls as strict reads. A later live gate still has to prove the real credential/scope/path combination without expanding this allowlist.

## Query and checkpoint contract

A poll receives `pollStartedUnix` from the caller. The planner creates one deterministic time window shared by all configured query families:

- no previous successful checkpoint -> bounded bootstrap lookback, default 7 days, hard maximum 14 days;
- checkpoint exists -> start at `checkpoint - overlap`, default overlap 5 minutes;
- Gmail search receives epoch-second `after:`/`before:` terms rather than date strings because Gmail documents date strings as PST-midnight based;
- caller-supplied query families cannot inject their own `after:` or `before:` window;
- default max pages/family: 3;
- default page size: 50;
- default unique messages/poll: 100;
- no unbounded mailbox backfill.

Example query-family roles, not semantic classifications:

- `vu_academic`: known VU sender/domain/address hints;
- `teams_missed_activity`: sender-routed Teams notification candidates using the live-observed `no-reply@teams.mail.microsoft` sender; missed-activity semantics remain downstream;
- `academic_admin`: conservative university/admin sender and high-value subject hints.

A query match is only an acquisition routing hint. Semantic recognition happens after acquisition. Matching a `teams_missed_activity` query does not make the message a Teams fact.

Provider message IDs are deduplicated across overlapping query families before `messages.get`. The Gmail message ID is the delivery identity; equal subjects are never identity.

Checkpoint rule:

- complete bounded list enumeration -> advance checkpoint deterministically to `pollStartedUnix`;
- pagination/global-limit truncation -> do not advance;
- provider/MIME failure -> do not advance;
- overlap on the next successful poll plus provider-ID dedupe closes the boundary race without infinite backfill.

`scopeComplete=true` means only: every result in this explicitly bounded Gmail query plan was enumerated without pagination/global truncation. It does **not** mean the mailbox is fully covered, all academic mail was recognized, message bodies were exhaustive, forwarding was healthy, or Teams was fully covered.

## Transient envelope

`transient-email-envelope-v1` is connector-neutral enough for existing email normalizers while retaining Gmail provider provenance.

Transient fields may include:

- Gmail message id (`providerMessageId`, compatibility alias `id`);
- thread id;
- optional Internet `Message-ID` header;
- `internalDate` converted to received epoch time;
- Subject;
- From;
- bounded `bodyText`;
- bounded `bodyHtml`;
- bounded attachment metadata hints;
- matched acquisition query-family ids.

Every envelope is explicitly:

- `durability="transient_only"`;
- `contentTrust="untrusted"`;
- `instructionAuthority="none"`;
- `externalWriteAuthorized=false`;
- `recognitionAuthority="none"`.

The provider's `internalDate` is used for acquisition ordering because Gmail documents it as the inbox-ordering epoch-ms timestamp and, for ordinary SMTP-received messages, the Google acceptance time.

Only top-level Subject, From and Message-ID are selected. Arbitrary raw headers are dropped. Full To/Cc/participant lists are not retained by acquisition health.

## MIME/privacy boundary

The parser walks a bounded MIME tree and accepts only inline `text/plain` and `text/html` as transient body material.

Default bounds:

- inline decoded body bytes/message: 256 KiB;
- body characters per representation: 64 KiB;
- MIME parts: 64;
- MIME depth: 8;
- attachment metadata hints: 32.

Oversize data fails explicitly as `response_too_large`; it is never silently processed without a bound.

HTML is never rendered or executed. The optional plain-text fallback strips script/style/template/svg/image/tag material; it does not fetch links, remote images, scripts or trackers.

Attachments are not downloaded in v1. `attachmentId` itself is not exposed in the transient envelope. Only bounded metadata such as MIME type, filename, size and role can be retained transiently. A `message/rfc822` attachment is marked as a forwarded-message attachment but is not opened. If a text body is externalized behind an attachment ID, v1 records `externalized_text_omitted` and degrades body coverage instead of downloading it.

The raw envelope is not a World State entity. Downstream email normalizers select and hash bounded evidence; durable acquisition health never stores body text/HTML, arbitrary headers, raw addresses/participant lists, URLs, attachment bodies or OAuth material.

## Forwarded mail semantics

Gmail does not provide an authoritative semantic flag saying that an ordinary received message is a forwarded Teams notification. Forwarding may appear as ordinary body content or, in attachment-style forwarding, as a `message/rfc822` MIME attachment.

Therefore:

- source/delivery identity remains Gmail mail identity;
- forwarding status is a separate health fact;
- Teams missed-activity recognition belongs downstream;
- no Teams absence claim can be derived from Gmail silence.

## Health contract

`gmail-readonly-health-v1` exposes only safe durable acquisition metadata.

States:

- `healthy`: credentials are usable and the bounded Gmail query enumeration succeeded completely, with no body-coverage limitation;
- `degraded`: read failed transiently, pagination was truncated, or body coverage was limited;
- `unavailable`: credentials are absent, authentication is required, or permission is denied;
- `unknown`: never checked / credentials or poll state not established.

Health separately records:

- credentials state;
- forwarding state (`verified`, `unknown`, `stale`, `unavailable`);
- poll success;
- zero matching messages;
- Gmail query scope completeness;
- pagination/body limitation;
- safe counts/fingerprints/checkpoints;
- safe failure code.

Even a healthy zero-result poll always has:

- `coverageClaim="gmail_query_scope_only"`;
- `absenceClaimAllowed=false`;
- `teamsAbsenceClaimAllowed=false`.

This is deliberate: a complete bounded Gmail query can prove only that those Gmail searches returned no messages in that bounded interval. It cannot prove there was no Teams activity.

## Error and retry policy

Normalized failures:

- `authentication_required`;
- `permission_denied`;
- `rate_limited`;
- `transient_provider_error`;
- `network_error`;
- `response_too_large`;
- `malformed_provider_response`;
- `pagination_limit_reached`.

Google documents 401 as invalid/missing authentication; 403 can mean permission/domain policy or quota reasons, so the provider reason is inspected; 429 is rate limiting; 5xx is transient/backend failure.

Only read-only transient categories are retryable:

- rate limited;
- transient provider failure;
- network failure.

Default retry budget is two retries with bounded exponential delay capped at 5 seconds. Authentication, permission, malformed response, oversize and pagination-limit failures are not retried as successful knowledge. Provider error bodies are not reused as durable error messages, preventing tokens/URLs/provider text from entering health/log state.

## Explicitly not implemented

- OAuth bootstrap/consent/token persistence;
- live Gmail connection;
- real mailbox queries;
- `history.list` incremental sync;
- Gmail push/watch;
- label/read-state mutation;
- send/draft/archive/trash/delete/import/insert;
- attachment download;
- automatic parsing of attached `.eml` files;
- production query sender/domain rules before real mailbox/forwarding fixtures exist;
- Teams semantic recognition or Teams coverage aggregation;
- World State persistence of raw messages;
- production automation changes.

All current provider responses are fixtures or mocks only.
