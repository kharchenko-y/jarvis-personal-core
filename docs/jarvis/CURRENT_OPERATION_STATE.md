# Jarvis — Current Operation State

Updated: **2026-09-06**

This is the highest-precedence compact operational handoff. If status or next-step text conflicts with older continuity/status docs, this file wins. Immutable proof documents remain authoritative for recorded live evidence.

## Verified repository state

- canonical branch: `main`; always live-sync its exact HEAD before substantial work
- latest runtime/security baseline: `0288a9647761b6b53419ec2627538789c15966a6` — PR #28 canonical email semantic candidate provenance
- runtime/security post-merge gate: `34025144482` / #515 — success Ubuntu + Windows
- canonical continuity reconciliation: PR #34, merge `4133b48d08087f98af29321f79cb2e70b278864d`
- reconciliation post-merge gate: `34026496234` / #518 — success Ubuntu + Windows

The runtime/security baseline and repository HEAD are intentionally separate concepts: docs-only/process merges may advance `main` without changing runtime behavior. Do not create recursive doc churn merely to pin every later docs-only HEAD.

## Production source state

### Google Calendar

Production read path is complete: readonly OAuth, registry/occurrence reads, staged persistence, production promotion, Morning Shadow verification, and conservative Calendar ↔ academic correlation are proven. The recorded live occurrence proof saw 4 calendars and 17 bounded occurrences.

Do not repeat Calendar first-live, staging, promotion, or proof merely because a chat was migrated. Fuzzy/title-similarity and time-proximity matching never auto-authorize academic correlation.

### Gmail

Production **health-only** path is complete: readonly OAuth/connectivity, bounded acquisition, privacy-minimal staged receipts, production promotion, production verifier, and Morning Shadow health consumption are proven.

Recorded production evidence contains 4 privacy-minimal receipts + 1 health entity. Semantic content remains unavailable and unauthorized; provider-derived content remains untrusted with `instructionAuthority=none`. No Gmail-global or Teams-global absence authority exists.

Do not rerun Gmail provider acquisition or production promotion merely to refresh evidence.

### Moodle

Established state remains: audited read-only connector, 26 allowlisted functions, 7 active courses and 35 assignments at the last authoritative refresh, Maximum-Context Wave 1 runtime-verified and Wave 2 structural surfaces live-verified within their exact scopes. Gradebook remains runtime-denied (`nopermissions`). Permission failure is never emptiness.

### Teams / Microsoft 365

Signal/coverage and missed-activity mail contracts exist, but authoritative complete Teams live ingestion is not established. Direct VU Graph access may remain tenant/admin constrained. Mail/forwarding evidence cannot prove complete Teams absence.

## Email semantic correlation security

The authority-bearing academic-email chain is:

`provider content -> canonical normalizer -> durable candidate provenance -> review decision -> trusted operator authority -> academic correlation`

Integrated milestones:

- PR #16 — exact-snapshot semantic review gate;
- PR #25 — durable local review decisions;
- PR #26 — trusted operator authority + monotonic revoke ordering; closes #17/#20;
- PR #28 — canonical candidate provenance required before authority/correlation; closes #24.

Current hard boundaries:

- hand-crafted/unversioned academic commitment objects cannot obtain correlation authority;
- operator authority cannot self-attest provenance;
- correlation independently requires verified review integrity, candidate provenance, and operator authority;
- stale/rejected/superseded/mismatched state fails closed;
- task/provider/external/Gmail write and absence authorities remain false.

No real production semantic provenance, review decision, or operator-authority event was appended by these offline security gates. Existing Gmail production receipts remain health-only. A future live semantic-email materialization/read requires a separate bounded gate and is not authorized by the health-only proof.

## Manual commitments

The real local manual source remains uninitialized unless a later proof says otherwise. Confirmed commitments remain:

- ATDS/CST resit — 2026-09-11 12:00 Europe/Vilnius;
- ISDB resit — 2026-09-15 12:40 Europe/Vilnius.

## Parallel workstreams

GitHub is persistent project memory; chats are disposable workspaces.

- `primary-development` / Main HQ — final integration/order decisions and review of returned lab packages;
- `feature-lab-1` — ContextPack v1 pre-canonicalization resource hardening;
- `dev-lab-2` / Reliability Lab — Source Health Diagnostics v1 as a standalone deterministic diagnostic layer;
- `research` / `security-review` / `docs-watchtower` — coordination, adversarial review, continuity and collision detection.

Auxiliary workstreams do not independently merge substantial runtime work into `main`.

## Exact next sequence

1. Review the **hardened** ContextPack package when Feature Lab returns its handoff; do not merge old PR #27 unchanged.
2. Review Source Health Diagnostics v1 when Reliability Lab returns its standalone package; it must interpret existing state, not become a second freshness/health authority layer.
3. Integrate packages only after exact-base collision review and Ubuntu + Windows PR verification.
4. Keep live semantic-email materialization deferred to a separate explicit gate.
5. Preserve independent pending work: manual commitment apply, Teams/M365 coverage, and branch-protection hardening (#23).

If neither lab package is ready, Main HQ should perform review/process hardening that does not collide with their reserved surfaces rather than duplicate their implementation.

## Authority state

Repository development through isolated branches and verified gates is authorized. Repeat provider reads merely to refresh evidence, semantic-email live reads, broader OAuth scopes, provider writes, arbitrary remote shell authority, and global absence claims are not implicitly authorized.

## Critical invariants

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**

`UNKNOWN != EMPTY`  
`STALE != FRESH`  
`PARTIAL != COMPLETE`  
permission failure != empty  
bounded zero != global absence  
extraction != canonical provenance  
canonical provenance != review  
review integrity != operator authority  
operator authority != provider/task/write authority
