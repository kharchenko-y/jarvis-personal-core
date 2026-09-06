# Jarvis — Phase 3 Status

Updated: **2026-09-06**

Status: **Maximum-Context academic shadow architecture is active; Moodle Wave 1/Wave 2 bounded reads are established, Google Calendar production read/correlation is complete, Gmail production health-only consumption is complete, and the email semantic authority chain is security-hardened through canonical candidate provenance. Parallel isolated labs are active under Main-HQ integration control.**

## Verified baselines

- latest runtime/security baseline: `0288a9647761b6b53419ec2627538789c15966a6` — PR #28
- runtime/security post-merge gate: `34025144482` / #515 — Ubuntu + Windows pass
- canonical continuity reconciliation: PR #34, merge `4133b48d08087f98af29321f79cb2e70b278864d`
- reconciliation post-merge gate: `34026496234` / #518 — Ubuntu + Windows pass
- exact current `main` HEAD: always obtain by live GitHub sync before substantial work

Docs-only merges may advance `main` without changing runtime behavior, so runtime/security baseline and current repository HEAD are intentionally separate concepts.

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

The production read path is complete: exact readonly OAuth, registry connectivity, bounded occurrence proof, staged World State persistence, offline production promotion, production Morning Shadow verification, and conservative Calendar ↔ academic correlation.

Recorded live proof saw 4 calendars and 17 bounded occurrences. Calendar writes and schedule-global absence claims remain unauthorized.

### Gmail / forwarded VU Outlook

The production **health-only** path is complete: exact `gmail.readonly` connectivity, bounded acquisition proof, privacy-minimal staged World State receipts, production promotion, production verifier, and Morning Shadow health-only verification.

Recorded durable evidence contains 4 receipts + 1 health entity. Raw message semantics are not durable in the health path. `semanticContentAvailable=false`, `semanticRecognitionAuthorized=false`, `contentTrust=untrusted`, and `instructionAuthority=none` remain hard boundaries.

A healthy bounded Gmail result never proves global email absence, complete forwarded-VU coverage, or Teams absence.

### Teams / Microsoft 365

Teams remains multipath because direct VU Graph access may be tenant/admin constrained. Signal/coverage and missed-activity mail contracts exist, but complete authoritative Teams live ingestion is not established.

## Email semantic authority security

The authority-bearing pipeline is:

`provider content -> canonical normalizer -> durable candidate provenance -> review decision -> trusted operator authority -> academic correlation`

Milestones:

- PR #16: exact-snapshot review gate;
- PR #25: durable review decisions;
- PR #26: trusted operator authority journal + durable ordering/revocation; closes #17/#20;
- PR #28: canonical candidate provenance required before authority/correlation; closes #24.

The correlation sink independently revalidates all three durable trust layers. Stale, rejected, superseded, mismatched, fabricated, or provenance-less states fail closed.

This architecture still grants no provider write, task creation, Gmail write, absence claim, or instruction authority.

No live semantic-email materialization was performed by these security PRs. Existing Gmail health receipts are not semantic candidates. A future provider-backed semantic-email operation requires a separate bounded live gate.

## Correlation policy

Automatic course linking is limited to manual confirmed mappings and exact normalized unique matches. Fuzzy matching requires review. Critical academic conflicts are surfaced and never auto-resolved.

## Autonomous verification

- Level 1 hosted CI: verified;
- prior Level 2 local World State verification: established;
- Level 3 named-operation model: bounded one-shot verifier only;
- arbitrary shell, arbitrary executable/env/args, provider credential bridge, and persistent remote daemon remain outside authority.

Autonomy increases through narrow named operations and evidence, not generic execution power.

## Parallel workstream model

- `primary-development` / Main HQ — final integration order and returned-package review;
- `feature-lab-1` — ContextPack pre-canonicalization resource hardening only;
- `dev-lab-2` / Reliability Lab — Source Health Diagnostics v1 only;
- `research` / `security-review` / `docs-watchtower` — continuity, adversarial review and collision detection.

`CHAT = disposable workspace` and `GITHUB = persistent project memory`.

Auxiliary labs must live-sync before new tasks, work on isolated branches, avoid shared foundational contracts unless delegated, and return standardized Integration Handoffs. Main HQ owns acceptance and merge order.

## Current development sequence

1. Review hardened ContextPack when Feature Lab returns its package.
2. Review Source Health Diagnostics v1 when Reliability Lab returns its package.
3. Require exact-base collision review plus Ubuntu + Windows PR verification before integration.
4. Keep future live semantic-email provider/materialization work behind a separate gate.
5. Preserve independent pending work: manual commitment apply, Teams/M365 coverage, branch protection (#23).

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
