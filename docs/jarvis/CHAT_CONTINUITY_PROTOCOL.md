# Jarvis — Chat Continuity Protocol

Updated: **2026-09-05**

## Purpose

Jarvis development is expected to move between ChatGPT conversations because conversation limits, Work-mode limits, context windows, or parallel R&D may require a new chat. Chat memory is therefore never the authoritative project state.

The repository is the continuity boundary.

## Source-of-truth order

When a new primary Jarvis development chat starts, reconstruct state in this order:

1. current GitHub `main` HEAD;
2. `docs/jarvis/CURRENT_OPERATION_STATE.md` for the latest exact operational handoff;
3. `docs/jarvis/CONTINUITY_STATE.md` for deeper accumulated project history;
4. `docs/jarvis/PHASE_3_STATUS.md`;
5. the gate/protocol document for the active integration;
6. current implementation/tests on `main`;
7. immutable proof documents for any cited live evidence;
8. prior-chat handoff text only as historical context.

`CURRENT_OPERATION_STATE.md` is intentionally compact and may advance more frequently than the larger continuity document. When its current status or next-step statement conflicts with an older status/next section in `CONTINUITY_STATE.md`, the current-operation file wins. Immutable proof documents remain authoritative for the evidence they record.

If chat memory conflicts with GitHub, GitHub wins unless the operator explicitly states that a local uncommitted action occurred after the recorded repository state.

## Required handoff state

Before intentionally moving primary development to another chat, the current primary chat should record or explicitly hand off:

- current `main` HEAD;
- active branch/PR, if any;
- latest hosted CI run and Windows/Ubuntu result when relevant;
- latest trusted local World State proof;
- current operation mode and network state after live reads;
- provider live-read status by integration;
- explicit approvals already granted and what they did or did not authorize;
- local credential **filenames only**, never secret values;
- already configured external infrastructure that must not be recreated without evidence;
- unresolved conflicts/limitations;
- exact next action and whether it requires fresh explicit approval;
- provenance of material changes when multiple chat/workstreams are active.

For fast-moving integration work, update `CURRENT_OPERATION_STATE.md` at the same boundary where a material live proof, merge, hosted verification, authority change, or exact next action changes. Do not leave the newest operational truth only in chat.

## External setup reuse rule

Do not instruct the operator to recreate an external project, OAuth client, app registration, connector, tunnel, forwarding rule, calendar subscription, or other infrastructure until current continuity documents and local filename evidence have been checked.

Existing infrastructure should be reused when its authority and security boundary are compatible with the new integration.

A separate credential/token may still be required even when the same external project/client is reused.

## Google Cloud state

As of 2026-09-05:

- one Google Cloud OAuth setup already exists from Gmail read-only integration;
- local Desktop OAuth client JSON filename: `data/credentials/gmail-desktop-client.json`;
- Gmail credential filename: `data/credentials/gmail-readonly.env`;
- Gmail live OAuth bootstrap and bounded provider reads are already verified;
- Google Calendar reuses the existing Google Cloud project and Desktop OAuth client;
- Google Calendar has its own exact `calendar.readonly` grant/refresh token stored separately in `data/credentials/google-calendar.env`;
- do not reuse the Gmail refresh token as a Calendar credential;
- do not recreate the Google Cloud project/Desktop client merely because a new chat lacks conversational memory.

No client secret, refresh token, access token, authorization code, PKCE verifier, raw credential file content, or authorization URL belongs in continuity documentation or chat handoffs.

## Primary vs auxiliary chats

The user-designated primary Jarvis chat owns architecture, integration decisions, `main`, and authoritative handoffs.

Auxiliary chats may perform bounded R&D or isolated implementation on separate branches. They must not independently broaden provider authority or merge substantial runtime code into `main`. Their result should be returned as an integration handoff containing base commit, branch, HEAD, tests/CI, safety boundary, unresolved findings, and recommended integration action.

## Workstream provenance

When more than one chat or engineering stream is active, record **role/workstream provenance**, not conversational labels such as "chat 2". Chat names are temporary; engineering roles should remain understandable after future migrations.

Current recommended workstream identifiers:

- `primary-development` — user-designated primary Jarvis development stream; owns architecture decisions, integration sequencing and authoritative handoffs;
- `docs-watchtower` — auxiliary documentation/consistency stream; may reconcile live documentation, detect stale or contradictory status, and prepare docs-only PRs without modifying `main` directly;
- `research` — bounded exploratory work that does not itself authorize integration or live execution;
- `security-review` — adversarial review/findings without automatic authority expansion;
- `release` — bounded release/promotion coordination when explicitly established later.

For a material auxiliary contribution, preserve enough provenance for the next chat to answer **who/which workstream produced this change and under what authority**. Prefer the following surfaces:

1. branch naming, e.g. `docs/...`, `research/...`, `integration/...`;
2. PR body with `origin_workstream`, base commit, scope and explicit non-authorities;
3. continuity/handoff entry for material merged auxiliary work, for example:

```yaml
origin_workstream: docs-watchtower
contribution: phase_3_status_reconciliation
branch: docs/continuity-calendar-reconciliation-2026-09-05
runtime_code_changed: false
authority_expanded: false
```

For primary-stream work, `origin_workstream: primary-development` may be recorded at major handoff/proof/merge boundaries when provenance would otherwise be ambiguous.

`origin_workstream` is descriptive provenance only. It does **not** grant merge authority, provider authority, production-write authority, external-write authority, or permission to override proof evidence.

Do not rewrite historical commits merely to add provenance. Apply this convention prospectively and add a compact retrospective note only when a past contribution would otherwise be materially ambiguous.

## Live-operation continuity

A live provider read is not inferred from code presence or hosted CI. Record it only after an actual local/provider-backed proof.

After every live read, the handoff must state the restored parent-shell state. Default expected state is:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

Provider-specific absence authority remains false unless separately and explicitly proven.

A staged World State proof is evidence only unless a separate promotion gate and explicit operator decision authorize canonical production mutation. Development permission, staged ingestion permission, and production promotion permission are distinct authorities.

## Startup rule for a new primary chat

Before proposing new setup or a live operation, the new primary chat should answer internally:

1. What is current `main` HEAD?
2. What does `CURRENT_OPERATION_STATE.md` say is the exact current gate and next action?
3. What does deeper continuity say is already configured and verified?
4. What local artifacts are expected to exist by filename?
5. What was the last live provider proof?
6. What authority remains ungranted?
7. What is the smallest safe next step?
8. Which workstream produced the most recent material changes, and are any auxiliary PRs pending integration?

If any of these are uncertain and materially affect the next action, verify against GitHub or ask only for a privacy-safe local existence check rather than recreating infrastructure.
