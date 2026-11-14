# Gmail per-message degradation (H2.1) — design proposal

Status: **design only**. Changes Gmail World State promotion semantics (dangerous class): needs
Codex review before implementation, then the owner's yes to put `gmail` back into the SDR-1 grant.

## Problem

Gmail was removed from the SDR-1 grant on 2026-11-08: every run stopped with
`response_too_large`. One message over a content limit makes the whole poll fail:

- `normalizeGmailMessageEnvelope` throws `response_too_large` for MIME depth, MIME part count,
  inline body bytes, attachment metadata, header length or combined text length
  (`gmail-readonly-acquisition.js:323-699`);
- `executeGmailReadonlyPoll` catches it for the whole poll → `pollSucceeded: false`, no checkpoint
  advance, so the same message is fetched again next run and the source never recovers.

A second, latent blocker: even without an exception, any message with limited body coverage
(`externalized_text_omitted`, `no_supported_inline_text`) sets `bodyCoverageLimited: true`,
health becomes `degraded`, and `gmailHealthPromotable` requires `bodyCoverageLimited === false`
(`gmail-readonly-durable-state-contract.js:95-104`). One large newsletter blocks Gmail forever.

## Key observation

Gmail durable state holds **delivery receipts** and one **health** entity. A receipt is
`deliveryKey = sha256(provider, account, providerMessageId)` + `receivedUnix` + fixed authority
flags; no subject, address, body, URL or semantic content is persisted
(`gmail-readonly-receipts.js`, `RECEIPT_KEYS_V2`). Content limits therefore say nothing about
whether the **receipt enumeration** is complete. Two coverages are being conflated:

- **enumeration coverage**: every message matched by the query plan in the window is listed and
  its identity is known (needed for receipts and the checkpoint);
- **content coverage**: each message's body/headers were within limits (needed only by future
  semantic consumers; none persists content today).

## Proposal

1. **Strict identity, bounded content.** In `normalizeGmailMessageEnvelope`, parse identity
   first and strictly: `id`, `threadId`, `internalDate`, list/get identity match. Any failure
   there still fails the poll (`malformed_provider_response`), unchanged.
2. **Per-message content degradation.** If, after identity is established, content parsing throws
   `response_too_large`, the poll keeps a **content-limited envelope**: identity, `receivedUnix`,
   matched query families, `subject: null`, `from: null`, no body, no attachment hints,
   `bodyCoverage: "content_limit_exceeded"` with a bounded reason
   (`mime_depth | mime_parts | inline_bytes | attachment_metadata | header_length | text_length`).
   `malformed_provider_response` inside content still fails the poll (fail closed on malformed,
   degrade only on size).
3. **Health v2 separates the coverages.** New fields:
   `enumerationComplete` (= today's `scopeComplete && !paginationTruncated && !responseTruncated`),
   `contentLimitedMessages` (count), `contentCoverage: "complete" | "limited"`.
   `state`: `healthy` only when both are complete; `healthy_content_limited` when enumeration is
   complete and only content is limited; `degraded` otherwise.
4. **Promotion uses enumeration coverage.** `gmailHealthPromotable` accepts `healthy` and
   `healthy_content_limited`. The checkpoint advances when enumeration is complete. Receipts for
   content-limited messages are written exactly like other receipts (they never had content).
5. **Consumers treat limited content as unknown.** Semantic consumers must already require
   `bodyCoverage === "complete"` (`teams-mail-semantic-intake.js:216` does); a content-limited
   message yields "content unknown", never "no relevant content". The MCP answer reports
   `contentLimitedMessages` in Gmail health so the owner can see "N messages too large to read".
6. **Unchanged:** Gmail absence claims stay disallowed; Teams absence is never claimed from Gmail;
   no raw content becomes durable; query plan, scopes, OAuth scope and limits unchanged.

## Why advancing the checkpoint is acceptable here

AGENTS §4 forbids advancing authoritative checkpoints on incomplete enumeration or truncation.
The Gmail checkpoint is authoritative for **enumeration** (which receipts exist), and enumeration
is complete. What is truncated is content that this pipeline never persists; it is recorded
explicitly per message and in health. Not advancing would re-read the same window forever and
grow it until `pagination_limit_reached`, which turns one large message into a permanent outage.
Reviewer: please confirm or reject this reading of the invariant.

## Tests required before merge

- One oversized message among normal ones → poll succeeds, receipts for all messages,
  `contentLimitedMessages = 1`, `state = healthy_content_limited`, checkpoint advances.
- Oversized **identity** (id/threadId too long) or malformed internalDate → poll fails as today.
- Malformed MIME (invalid base64, bad parts) → poll fails as today (no degradation on malformed).
- Externalized text body → `contentCoverage: limited`, still promotable.
- Pagination truncation → still `degraded`, not promotable, no checkpoint advance.
- Health v1 rows already in World State still validate (replay); v2 rows validate; replay digest
  stable for a database written before the change.
- Semantic intake with a content-limited message → content unknown, no fact derived.
- MCP Gmail health shows the content-limited count; no subject/from of that message anywhere.

## Rollout

1. Codex review of this design → implementation PR with the tests → Codex review of the code.
2. Owner yes: add `gmail` back to the SDR-1 grant (one line in the grant renewal).
3. First live run watched; status shows `healthy_content_limited` if the old message is still in
   the window.
