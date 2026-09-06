# Jarvis — Phase 3 Status

Updated: **2026-09-06**

Status: **Maximum-Context academic shadow architecture is active; Moodle Wave 1/Wave 2 bounded reads are established, Google Calendar production read/correlation is complete, Gmail production health-only consumption is complete, and the email semantic authority chain is now security-hardened through canonical candidate provenance. Parallel isolated labs are active under Main-HQ integration control.**

## Current verified code baseline

- `main`: `0288a9647761b6b53419ec2627538789c15966a6`
- milestone: PR #28 — canonical candidate provenance before trusted semantic review authority
- post-merge Verification Gate: `34025144482` / #515
- Ubuntu: pass
- Windows: pass

Hosted CI proves repository code/test state only. It never implies a provider read, production mutation, OAuth expansion, or external-write authority.

## Source state

### Moodle

- audited VU Moodle read-only connector;
- 26 allowlisted read-only functions;
- 7 active courses and 35 assignments at last authoritative refresh;
- Maximum-Context Wave 1 runtime-verified;
- Wave 2 bounded structural surfaces live-verified within their exact scopes;
- gradebook runtime-denied (`nopermissions`);
- permission failure remains distinct from verified empty;
- assignment 3056 title-vs-structured-due conflict remains explicitly unresolved.

No new Moodle provider read is required by the current development sequence.

### Google Calendar

The production read path is complete:

1. exact readonly OAuth;
2. registry connectivity proof;
3. bounded occurrence proof;
4. staged World State persistence;
5. offline production promotion;
6. production Morning Shadow verification;
7. conservative Calendar ↔ Moodle/manual correlation.

Recorded live proof saw 4 calendars and 17 bounded occurrences. Calendar writes and schedule-global absence claims remain unauthorized.

### Gmail / forwarded VU Outlook

The production **health-only** path is complete:

1. exact `gmail.readonly` connectivity;
2. bounded acquisition proof;
3. privacy-minimal staged World State receipts;
4. production promotion;
5. production Gmail verifier;
6. Morning Shadow health-only production verification.

Recorded durable evidence contains 4 receipts + 1 health entity. Raw message semantics are not durable in the health path. `semanticContentAvailable=false`, `semanticRecognitionAuthorized=false`, `contentTrust=untrusted`, and `instructionAuthority=none` remain hard boundaries.

A healthy bounded Gmail result never proves global email absence, complete forwarded-VU coverage, or Teams absence.

### Teams / Microsoft 365

Teams remains multipath because direct VU Graph access may be tenant/admin constrained. Signal/coverage and missed-activity mail contracts exist, but complete authoritative Teams live ingestion is not established.

## Email semantic authority security

The current authority-bearing pipeline is:

`provider content -> canonical normalizer -> durable candidate provenance -> review decision -> trusted operator authority -> academic correlation`

Milestones:

- PR #16: exact-snapshot review gate;
- PR #25: durable review decisions;
- PR #26: trusted operator authority journal, durable ordering/revocation; closes #17/#20;
- PR #28: canonical candidate provenance required before authority/correlation; closes #24.

The correlation sink independently revalidates all three durable trust layers. Stale, rejected, superseded, mismatched, fabricated, or provenance-less states fail closed.

This architecture still grants no provider write, task creation, Gmail write, absence claim, or instruction authority.

No live semantic-email materialization was performed by these security PRs. Existing Gmail health receipts are not semantic candidates. A future provider-backed semantic-email operation requires a separate bounded live gate.

## Correlation policy

Automatic course linking is limited to:

- manual confirmed mappings;
- exact normalized unique matches.

Fuzzy matching requires review. Critical academic conflicts are surfaced and never auto-resolved.

## Autonomous verification

- Level 1 hosted CI: verified;
- prior Level 2 local World State verification: established;
- Level 3 named-operation model: bounded one-shot verifier only;
- arbitrary shell, arbitrary executable/env/args, provider credential bridge, and persistent remote daemon remain outside authority.

Autonomy increases through narrow named operations and evidence, not generic execution power.

## Parallel workstream model

Current work is divided to reduce merge collision:

- `primary-development` / Main HQ — canonical continuity/docs reconciliation and final integration order;
- `feature-lab-1` — ContextPack pre-canonicalization resource hardening only;
- `dev-lab-2` / Reliability Lab — Source Health Diagnostics v1 only;
- `research` / `security-review` / `docs-watchtower` — continuity, adversarial review and collision detection.

`CHAT = disposable workspace` and `GITHUB = persistent project memory`.

Auxiliary labs must live-sync before new tasks, work on isolated branches, avoid shared foundational contracts unless delegated, and return standardized Integration Handoffs. Main HQ owns acceptance and merge order.

## Current development sequence

1. Canonical docs/continuity reconciliation from verified `main@0288a964...`.
2. Main-HQ review of hardened ContextPack package after resource bounds are added.
3. Main-HQ review of Source Health Diagnostics v1 after its standalone contract is complete.
4. Separate future design for any live semantic-email provider/materialization gate.
5. Independent pending hardening: manual commitment apply, Teams/M365 coverage, branch protection (#23).

## Non-negotiable invariants

- `UNKNOWN != EMPTY`
- `STALE != FRESH`
- `PARTIAL != COMPLETE`
- failed refresh != nothing changed
- permission failure != verified empty
- bounded zero != global absence
- extraction != canonical provenance
- provenance != review
- review integrity != operator authority
- operator authority != provider/task/write authority

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**
