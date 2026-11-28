# Gmail per-message degradation (H2.1) — design proposal, revision 3

Status: **accepted (revision 3) and implemented** in PR #193 (merged as `8efbe3f`, 2026-11-19;
Codex reviews 01–04). It also added the public MCP wire v3 field `gmailContentAssessment`, which
this design describes only as a health-only count. Putting `gmail` back into the SDR-1 grant
remains the owner's decision.

Revision 2 (2026-11-19) answers `CODEX_REVIEW_GMAIL_DEGRADATION_01.REVIEW.md`: the review accepted
separating enumeration from content and asked for two refinements, the exact enumeration contract
with the two different size limits kept apart, and the Teams intake checking content coverage
before recognition. Both are below ("Enumeration contract and the two limits", "Teams intake
order"), with the P2 notes on health v2 and the MCP answer.

Revision 3 (2026-11-19) answers `CODEX_REVIEW_GMAIL_DEGRADATION_02.REVIEW.md` (direction and both
fixes accepted): the same message matched by several query families stays normal (one get, one
receipt), only a conflicting identity fails; a stopped walk separates a malformed structure that
was actually read from the unverified rest; and `contentCoverage` gets an exact `unknown` form for
failed or incomplete polls ("Acceptance table").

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
   `contentLimitedMessages` (count, or `null`), `contentCoverage: "complete" | "limited" | "unknown"`
   (exact rules in "Acceptance table").
   `state`: `healthy` only when both are complete; `healthy_content_limited` when enumeration is
   complete and only content is limited; `degraded` otherwise.
4. **Promotion uses enumeration coverage.** `gmailHealthPromotable` accepts `healthy` and
   `healthy_content_limited`. The checkpoint advances when enumeration is complete. Receipts for
   content-limited messages are written exactly like other receipts (they never had content).
5. **Consumers treat limited content as unknown.** Semantic consumers must check
   `bodyCoverage === "complete"` **before** recognition (revision 2: the Teams intake checks it too
   late today, see "Teams intake order"); a content-limited message yields "content unknown", never
   "no relevant content". The MCP answer reports `contentLimitedMessages` in Gmail health as
   "N messages with limited content".
6. **Unchanged:** Gmail absence claims stay disallowed; Teams absence is never claimed from Gmail;
   no raw content becomes durable; query plan, scopes, OAuth scope and limits unchanged.

## Enumeration contract and the two limits (revision 2, review P1-1)

**The checkpoint advances only for a complete enumeration of the current window** with the same
query plan and account: every page of every query family read; exactly one verified receipt per
unique message id; `id`/`threadId` of every `get` equal to the `list` entry; `internalDate` valid;
`matchedMessages === acquiredMessages`; no transport error, no pagination or response truncation.
A healthy zero describes only that window and those queries. Corrupt identity, a `list`/`get`
mismatch, an unrecognised transport error or any incomplete enumeration blocks promotion and the
checkpoint, as today. A successful enumeration never lifts the semantic-completeness limits.

**Two different `response_too_large` sources are kept apart:**

| Layer | Where | Limit | Behaviour |
| --- | --- | --- | --- |
| Transport | `gmail-readonly-client.js` (response body read before JSON parsing) | 4 MiB per HTTP response | **Fail closed, unchanged.** The message's identity was never established from that response, so it cannot be enumerated. Any future extra read to recover identity after a transport refusal is a separate change needing its own allowlist and request-bound review. |
| Content | `gmail-readonly-acquisition.js` content parser (inline MIME bytes, default 256 KiB; MIME depth/parts; attachment metadata; header and combined text length) | per message, on already-parsed JSON | **Degrade** to a content-limited envelope, only after identity is established and matched. |

The two get distinct codes in telemetry and tests (`transport_response_too_large` vs
`content_limit_exceeded:<reason>`), so a past run's single `response_too_large` code is not taken
as proof of which layer stopped it.

**Order inside one message:** (1) parse identity strictly (`id`, `threadId`, `internalDate`);
(2) match it against the `list` entry and check identity conflicts **before** the content parser
runs (the same id with the same `threadId` in several query families is normal: families are merged
and exactly one `get` is made per id; the same id with a different `threadId` is a conflict);
(3) only then call the content parser. The parser may degrade only for a closed set of reasons it
raises itself (`mime_depth | mime_parts | inline_bytes | attachment_metadata | header_length |
text_length`); malformed JSON, malformed MIME, invalid base64 or any other error still fails the
poll. If the walk over pages stops at a limit, everything not yet verified is `unknown` (the poll
is not successful, nothing advances).

**Content-limited envelope**, in the format current consumers already accept
(`teams-mail-semantic-intake.js` `normalizeTransientEnvelope`): `providerMessageId`/`id`,
`threadId`, `receivedUnix`, `matchedQueryFamilyIds` as for any message; `subject: null`,
`from: null`, `internetMessageId: null` (normalised to `""`/`""`/`null`); `bodyText: ""`,
`bodyHtml: null`, `attachmentHints: []`; `bodyCoverage: "content_limit_exceeded"`,
`contentLimitReason: <one of the closed set>`; the existing read-only authority flags unchanged.

## Acceptance table (revision 3)

| # | Synthetic case | Expected |
| --- | --- | --- |
| A1 | One oversized message among normal ones (content parser limit) | poll succeeds; one receipt per message; `contentLimitedMessages = 1`; `contentCoverage = "limited"`; `state = healthy_content_limited`; checkpoint advances |
| A2 | Same id **and** same `threadId` matched by two query families | **GREEN**: families merged, exactly one `get`, one receipt, the existing duplicate-match counter kept; nothing fails |
| A3 | Same id with a **different** `threadId` in two families (or `get` thread differs from `list`) | **RED**: identity conflict, poll fails, no promotion, no checkpoint |
| A4 | Foreign id or thread in `get` **together with** an oversized body | poll fails (identity is checked before the content parser) |
| A5 | Malformed JSON, or a malformed MIME structure the parser actually read (invalid base64, bad part headers) on an oversized message | poll fails (no degradation on malformed) |
| A6 | Size limit reached before the parser reaches a later part that would be malformed | the message degrades for the limit; the unread part is not inspected (no reading beyond the bound) and is reported only as content-limited, never as "valid" |
| A7 | Transport refusal over 4 MiB | poll fails, `transport_response_too_large`, no checkpoint |
| A8 | `list` error on a later page after earlier refs were collected (no `get` started yet) | poll fails; nothing advances; health `contentCoverage = "unknown"`, `contentLimitedMessages = null` |
| A9 | `get` error after an earlier message was already received as content-limited | poll fails; **no receipt of this poll** is published (neither normal nor limited); `contentCoverage = "unknown"`, counter `null` |
| A10 | Pagination truncation | `enumerationComplete = false`, `degraded`, not promotable, no checkpoint, `contentCoverage = "unknown"` |
| A11 | Externalized text body only | `contentCoverage = "limited"`, still promotable |
| A12 | v2 negative checks | `contentCoverage = "complete"` or counter `0` is **rejected** when the poll failed or the enumeration is incomplete; `healthy_content_limited` requires `0 < counter <= acquiredMessages`; complete content requires counter `0` |
| A13 | v1 health row (no `contentCoverage`) | read as `unknown` content assessment; strict v1 exact-key and fingerprint validation unchanged; replay digest of an old database stable |
| A14 | Source state | existing `unknown` / `unavailable` source states from the current freshness policy are kept; a v2 field never upgrades them |

**`contentCoverage` exact form:** `complete` (enumeration complete, counter `0`), `limited`
(enumeration complete, `0 < counter <= acquiredMessages`), `unknown` (poll failed or enumeration
incomplete; counter `null`). The MCP projection maps `unknown` and the absent v1 field to
"content assessment unknown" and stays `health_only`.

## Teams intake order (revision 2, review P1-2)

Today `teams-mail-semantic-intake.js` recognises a Teams notice before it looks at
`bodyCoverage`; a content-limited envelope (empty subject, from and body) is therefore discarded
as `message_not_teams_notice` and counted in `discardedUnrelatedCount` (reproduced by the reviewer
with the real function). Change: after `normalizeTransientEnvelope` and the exact-id/duplicate
checks, an envelope whose `bodyCoverage !== "complete"` is **not** passed to recognition:
- the selected message → `message_body_incomplete` (unknown), before recognition;
- any other limited envelope → counted in a separate `contentLimitedCount`, never in
  `discardedUnrelatedCount`.
No fact, no authoritative absence and no new durable content is derived from it.

Regression with the real intake function: a known synthetic Teams candidate whose headers and body
were cleared by the content limit → `message_body_incomplete`; an exact duplicate of the selected
id → still `duplicate_selected_provider_message`; a complete negative sample → still
`message_not_teams_notice`; counters as above.

## Health v2, replay and the answer (revision 2, review P2)

- v1 rows keep their strict exact-key and fingerprint validation. v2 is validated separately
  (payload, evidence version, bounds, field relations): `healthy_content_limited` requires a
  complete enumeration and `0 < contentLimitedMessages ≤ acquiredMessages`; complete content with a
  successful enumeration requires `contentLimitedMessages = 0`; a failed or incomplete poll cannot
  claim any content assessment. Switching the writer to v2 does not recompute old fingerprints or
  rewrite old rows. Tests: v1 → v2, replay, repeated promotion.
- `contentLimitedMessages` belongs to one completed window. For v1 rows (no counter) and without a
  valid assessment the answer is `unknown`. A later complete poll with zero does not confirm the
  content of an earlier limited window. The MCP keeps Gmail `health_only`; durable semantic
  coverage of accumulated mail would need its own contract for durable gaps.
- Promotion, verifier, read model and the exact MCP projector change together
  (`evaluateGmailMorningFreshness` accepts only `healthy` today). Fresh receipts may coexist with
  limited content. The answer says "N messages with limited content" (the counter includes every
  reason, not only size). No change to retention, data access, OAuth scope or MCP capabilities.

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
  stable for a database written before the change (see A12–A13).
- Semantic intake with a content-limited message → content unknown, no fact derived.
- MCP Gmail health shows the content-limited count; no subject/from of that message anywhere.

## Rollout

1. Codex review of this design → implementation PR with the tests → Codex review of the code.
2. Owner yes: add `gmail` back to the SDR-1 grant (one line in the grant renewal).
3. First live run watched; status shows `healthy_content_limited` if the old message is still in
   the window.
