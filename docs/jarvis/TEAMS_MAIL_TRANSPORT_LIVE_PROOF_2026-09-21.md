# Teams Mail Transport Live Proof — 2026-09-21

Status: **transport/origin observation verified; missed-activity semantic proof still pending**

This proof records one real Microsoft Teams notification observed through the already-configured mail route. It deliberately does **not** grant trusted Teams semantic authority.

## Observed route

Observed message date: **2026-09-14**

Observed notification type: **Teams mention notification**

Observed sender:

`no-reply@teams.mail.microsoft`

Observed route:

`Microsoft Teams -> VU Microsoft 365 / Outlook -> configured external forwarding -> Gmail`

The message was originally addressed to the VU mailbox and was subsequently received by Gmail from Microsoft 365 outbound protection infrastructure.

## Authentication evidence

The Gmail-received message exposed receiver-side authentication results showing:

- DKIM: **pass** for `teams.mail.microsoft`;
- DMARC: **pass** for `teams.mail.microsoft`;
- SPF: **pass** on the forwarded delivery path;
- ARC: **pass** for the Microsoft/VU forwarding chain;
- visible `From` / `Sender` / original return-path identity bound to `no-reply@teams.mail.microsoft`.

No raw message body, raw MIME, personal mailbox address, token, credential, attachment bytes, or private header dump is persisted in this document.

## What this proves

This observation establishes that:

1. Teams-generated notification mail can reach the VU Microsoft 365 mailbox.
2. The configured VU Outlook -> Gmail forwarding route is operational.
3. At least one genuine Teams notification survives forwarding with usable receiver-side authentication evidence.
4. The service sender observed in this proof is `no-reply@teams.mail.microsoft`.

## What this does NOT prove

This observation does **not** establish:

- the exact missed-activity template;
- that every Teams activity creates an email;
- complete Teams coverage or absence authority;
- a production query family for all future Teams mail;
- a path-independent Teams event identity;
- trusted Teams semantic provenance;
- trusted Teams review authority;
- World State semantic publication;
- Graph access.

The observed message is a **mention** notification. The current `teams-missed-activity-email-v1` semantic normalizer is intentionally narrower and should not be widened merely because the transport route is now proven.

## Microsoft Graph status

VU IT support has explicitly stated that Microsoft Graph access or custom app registration is not allowed in the VU tenant for this use case.

Therefore direct Graph remains:

`blocked_by_vu_tenant_policy`

No bypass is authorized or planned.

## Current architecture decision

The primary practical Teams observation route is now:

`Teams notification mail -> VU Outlook -> Gmail -> bounded read-only processing`

while preserving:

- provider content is untrusted;
- transport authentication evidence != semantic truth;
- mention notification != missed-activity notification;
- bounded mail evidence != complete Teams coverage;
- no task/action/write authority;
- no global absence claim.

## Next empirical gate

Wait for one genuine missed-activity notification and then run a one-message bounded read-only semantic proof against the existing offline Teams-mail foundation.

Until that happens, verified transport evidence and missed-activity semantic evidence remain separate facts.
