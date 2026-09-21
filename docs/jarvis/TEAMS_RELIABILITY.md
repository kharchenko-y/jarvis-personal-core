# Jarvis Teams Reliability Plan

Status: partial live transport proof complete; missed-activity semantic proof and local redundancy paths remain pending.

## Goal

Do not rely on a single Teams integration path for high-stakes academic changes. A changed exam, resit, room, deadline, or cancellation must either be detected or the Morning Shadow must explicitly state that Teams coverage is degraded. Silence is never proof of no change.

## Constraints

- Direct Microsoft Graph channel-message reads and custom app registration are blocked by VU tenant policy for this use case.
- Direct Outlook access is also tenant/admin gated.
- Existing VU Outlook -> Gmail forwarding is available and should be reused rather than adding another Microsoft dependency.
- External writes remain unauthorized.

## Independent read paths

### 1. Teams missed-activity email -> VU Outlook -> Gmail

- Configure Teams missed-activity emails at the shortest available interval.
- Existing VU Outlook forwarding is live-proven to deliver genuine Teams notification mail into Gmail.
- Jarvis Gmail ingestion polls the personal/bridge Gmail account and extracts structured Teams notices.
- This path is durable while the laptop is off, but it is not exhaustive because Teams only emails activity that Microsoft classifies as missed.

### 2. Windows Teams notification listener

- Read local Windows notifications only after explicit local user permission.
- Capture Teams toast metadata and preview text as an untrusted observation source.
- Keep a local heartbeat so the system can distinguish "listener alive and no notifications" from "listener unavailable".
- This path is near-real-time but is not exhaustive when a channel is muted, notifications are suppressed, or the laptop is offline.

### 3. Local Teams UI shadow reader (tertiary watchdog)

- Use only the user's already-authenticated Teams web/desktop session.
- Read Activity/channel surfaces without bypassing authentication or tenant policy.
- Treat this as a brittle redundancy path, never the sole source, because UI structure, login state, MFA, and app updates can break automation.
- Detect login/session/UI failures and downgrade coverage instead of silently returning empty results.

## Channel notification policy

For academic course teams that matter, prefer notifications for all new channel posts/messages plus replies where available, shown in Activity + banner. The goal is to maximize both Windows-notification and missed-activity-email coverage.

## Coverage and health

Each path has a health record independent of whether it produced any messages:

- lastSuccessfulCheck
- lastEvidenceAt
- state: fresh / degraded / unavailable / unknown
- failureReason
- expectedMaxSilence / polling interval where applicable

Aggregate Teams coverage is not a simple OR. For critical academic monitoring, Jarvis should report:

- `healthy`: durable mail path fresh and at least one local path fresh;
- `limited`: only one usable path remains;
- `degraded`: no durable path or repeated listener/UI failures;
- `unknown`: never verified.

No-new-message is reportable only when the relevant path check itself succeeded.

## Critical-change semantics

High-stakes classes include:

- exam/resit date or time change
- cancellation
- deadline moved earlier
- room/location change close to the event
- mandatory attendance or submission rule change

Any single-source explicit critical-change candidate is surfaced immediately as `needs_review`; it is never suppressed merely because another source has not corroborated it yet.

Existing confirmed commitments are not overwritten in place. A conflicting new fact creates a source conflict, e.g.:

`ATDS resit: manual confirmed 11 Sep 12:00-13:30` vs `Teams notice: moved to 9 Sep 10:00`

Both remain visible until reconciled.

## Assurance levels

- `confirmed`: manually confirmed or corroborated by at least two independent sources.
- `single_source_explicit`: explicit change from one trusted academic channel; alert immediately, keep conflict visible.
- `preview_only`: notification/email preview suggests a change but evidence is incomplete; alert as review-needed.
- `inferred`: weak signal only; never silently changes canonical commitment.

## Fail-loud rule

If a critical commitment is approaching and Teams coverage is degraded, Morning Shadow must say so explicitly and request a manual Teams check. This is a reliability feature, not a failure of the system.

Example:

`Teams coverage degraded since 08:12. ATDS resit is in 3 days; Teams changes are not fully confirmed. Manual Teams check recommended.`

## Delivery policy

Delivery is a separate layer. A critical-change candidate may become eligible for alerting, but no email/message/notification is sent until a delivery channel is explicitly authorized.

## Planned implementation order

1. Windows/offline verify current 98-commit package.
2. Configure Teams channel notifications + hourly missed-activity emails.
3. **Transport proof complete:** genuine Teams notification mail was observed across Microsoft Teams -> VU Outlook -> Gmail with DKIM/DMARC/ARC/SPF authentication evidence preserved. The observed template was a mention notification, not a missed-activity template.
4. **Offline foundation complete:** TEAMS-1M-A semantic intake/provenance foundation is integrated, with verified origin and trusted Teams authority deliberately unavailable until a later live proof.
5. Prove one genuine missed-activity template through the bounded Gmail read-only path without widening authority.
6. Add/activate any production semantic Teams-mail path only under a new explicit gate.
7. Add Windows notification listener with explicit local permission and heartbeat.
8. Add optional Teams UI shadow reader only as tertiary redundancy.
9. Add cross-source critical-change conflict detection and Teams coverage health to Morning Shadow.
10. Run a real shadow observation before enabling any delivery automation.
