# Jarvis — Chat Continuity Protocol

Updated: **2026-09-05**

## Purpose

Jarvis development is expected to move between ChatGPT conversations because conversation limits, Work-mode limits, context windows, or parallel R&D may require a new chat. Chat memory is therefore never the authoritative project state.

The repository is the continuity boundary.

## Source-of-truth order

When a new primary Jarvis development chat starts, reconstruct state in this order:

1. current GitHub `main` HEAD;
2. `docs/jarvis/CONTINUITY_STATE.md`;
3. `docs/jarvis/PHASE_3_STATUS.md`;
4. the gate/protocol document for the active integration;
5. current implementation/tests on `main`;
6. prior-chat handoff text only as historical context.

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
- exact next action and whether it requires fresh explicit approval.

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
- Google Calendar should reuse the existing Google Cloud project and Desktop OAuth client when compatible;
- Google Calendar must obtain its own exact `calendar.readonly` grant/refresh token and store it separately in `data/credentials/google-calendar.env`;
- do not reuse the Gmail refresh token as a Calendar credential;
- do not recreate the Google Cloud project/Desktop client merely because a new chat lacks conversational memory.

No client secret, refresh token, access token, authorization code, PKCE verifier, raw credential file content, or authorization URL belongs in continuity documentation or chat handoffs.

## Primary vs auxiliary chats

The user-designated primary Jarvis chat owns architecture, integration decisions, `main`, and authoritative handoffs.

Auxiliary chats may perform bounded R&D or isolated implementation on separate branches. They must not independently broaden provider authority or merge substantial runtime code into `main`. Their result should be returned as an integration handoff containing base commit, branch, HEAD, tests/CI, safety boundary, unresolved findings, and recommended integration action.

## Live-operation continuity

A live provider read is not inferred from code presence or hosted CI. Record it only after an actual local/provider-backed proof.

After every live read, the handoff must state the restored parent-shell state. Default expected state is:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

Provider-specific absence authority remains false unless separately and explicitly proven.

## Startup rule for a new primary chat

Before proposing new setup or a live operation, the new primary chat should answer internally:

1. What is current `main` HEAD?
2. What does continuity say is already configured and verified?
3. What local artifacts are expected to exist by filename?
4. What was the last live provider proof?
5. What authority remains ungranted?
6. What is the smallest safe next step?

If any of these are uncertain and materially affect the next action, verify against GitHub or ask only for a privacy-safe local existence check rather than recreating infrastructure.
