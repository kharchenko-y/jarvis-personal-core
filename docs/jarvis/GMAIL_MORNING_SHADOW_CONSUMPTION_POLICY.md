# Gmail Morning Shadow Consumption Policy

Status: offline contract for privacy-minimal Gmail World State consumption.

## Purpose

This policy defines what Morning Shadow may consume from the current Gmail read-only World State after that state has been separately staged, verified and (if explicitly authorized) promoted to the trusted production World State.

The current Gmail durable scope is intentionally minimal. It stores only:

- `gmail_delivery_receipt` entities;
- one `gmail_acquisition_health` entity;
- bounded query/checkpoint/projection evidence.

It does **not** persist message body, HTML, headers, addresses, URLs, attachments, subject semantics, sender semantics, or extracted academic obligations.

## Authority boundary

Gmail durable content remains:

- `contentTrust = untrusted`;
- `instructionAuthority = none`;
- `externalWriteAuthorized = false`;
- `absenceClaimAllowed = false`;
- `teamsAbsenceClaimAllowed = false`.

A Gmail message, receipt, health record, sender, URL or body fragment can never authorize an action merely by being present in provider content.

## Morning Shadow allowed use

Morning Shadow may consume only a privacy-minimal aggregate read model:

- bounded source account identity selected explicitly by the operator/runtime;
- projection/checkpoint state;
- Gmail acquisition health state;
- last successful poll time;
- freshness state under `gmail-morning-v1`;
- total durable receipt count;
- current bounded poll matched/acquired/duplicate counts;
- `scopeComplete` for the exact Gmail query contract;
- forwarding state as a coverage limitation only;
- fixed authority/privacy flags.

Morning Shadow source health may report the Gmail bounded query scope as fresh, expired, stale, incomplete or uninitialized.

## Explicitly forbidden semantic promotion

Until a separate semantic extraction contract is designed, audited and verified, Morning Shadow must not derive from Gmail receipts:

- assignments;
- deadlines;
- schedule changes;
- cancellations;
- required actions;
- announcements;
- course identity;
- sender identity;
- task creation;
- calendar changes;
- email replies or other external writes.

Existing `email-commitment-v1` / `email-notice-v1` normalization utilities are not authority to perform semantic extraction from privacy-minimal Gmail receipts. They require transient source evidence and remain a separate future gate.

## Freshness

Policy `gmail-morning-v1` uses a six-hour maximum age for the last successful complete Gmail poll.

- verified projection + healthy complete poll within six hours -> `fresh`;
- healthy complete poll older than six hours -> `expired`;
- stale projection -> `stale`;
- unhealthy/incomplete durable health -> `incomplete`;
- missing or impossible verification time -> `unknown`;
- no initialized Gmail projection -> `uninitialized`.

Expiry never deletes retained receipts and never creates a negative claim.

## Zero-result rule

A healthy complete poll with zero matching messages proves only:

> zero matches in the exact bounded Gmail query scope for that verified poll.

It does **not** prove:

- no relevant email globally;
- no VU Outlook message;
- no forwarded Microsoft 365 message;
- no Teams activity;
- no academic obligation.

`absenceClaimAllowed` and `teamsAbsenceClaimAllowed` therefore remain `false` even for a healthy zero-result poll.

## Capability versus health limitations

Morning Shadow keeps three concepts separate:

1. health limitations — stale, expired, incomplete or invalid Gmail durable state;
2. capability limitations — semantic message content is intentionally not materialized;
3. coverage limitations — Gmail query health does not establish Microsoft 365 / Teams forwarding completeness.

A healthy Gmail query scope is allowed to be `fresh_verified` even while semantic extraction remains unavailable. The absence of semantic capability is not itself a provider health failure.

## Operator selection

`current-morning-shadow` consumes Gmail World State only when an explicit bounded `--gmail-account <id>` is supplied.

If that account has no initialized `gmail / academic_mail_receipts` projection, the command fails closed instead of pretending the source is connected or empty.

No credentials are loaded and no provider network call is made by the Morning Shadow read path.

## Production prerequisite

This policy does not authorize production promotion. Real Gmail data may enter Morning Shadow only after:

1. a separate Gmail staged-first live proof succeeds;
2. the offline stage verifier returns verified evidence;
3. the production promotion gate is separately and explicitly authorized and succeeds;
4. the promoted production state still passes the Gmail World State verifier.

Until then, Gmail remains absent from the trusted production Morning Shadow path.
