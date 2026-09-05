# Gmail First Provider-Backed Staged World State — Live Proof

Date: **2026-09-06**

Status: **verified_stage_evidence**

This document records the first real provider-backed Gmail persistence into a disposable Jarvis World State stage. The canonical production World State was not mutated.

## Repository / operator gate

- canonical repository: `MarilynMonroe11/jarvis-personal-core`
- local checkout was fast-forwarded to `main@5e515c6608846d3f3c6c115ca5d9fc7c791bf0eb`
- PR #12 operator-gate runtime merge present in ancestry: `1900063aaf9b9ea3e1166efa2593c51579d849fe`
- operator gate: `gmail-readonly-stage-operator-gate-v1`
- operator CLI: `gmail-readonly-stage-operator-cli-v1`
- parent shell before/after live operation: `JARVIS_OPERATION_MODE=halt`, `JARVIS_ALLOW_NETWORK=false`

## Disposable stage preflight

Preflight status: `staged_snapshot_verified`

Verified preflight evidence:

- snapshot created: true
- manifest created: true
- source replay matched: true
- stage replay matched: true
- source/stage replay digest match: true
- non-Gmail durable state unchanged: true
- schema version: 3
- active locks: 0
- network used: false
- credentials loaded: false
- provider content read: false
- provider content persisted: false
- external write authorized: false
- production World State mutated: false

Structural counts at preflight:

- runs: 36
- events: 364
- checkpoints: 20
- current entities: 319
- projection scopes: 20
- scope commits: 28
- scope commit members: 539
- stale projection scopes: 0
- active locks: 0

The disposable stage path was generated fresh under `data/stages`; the exact local stage path was intentionally not emitted in privacy-minimal operator evidence.

## First real bounded Gmail staged read

Bounded provider read window: **7 days**

Privacy-safe source account binding:

`gmail.8bd6868c905077d10772a7d9`

Live + offline verifier evidence:

- status: `verified_stage_evidence`
- inserted: 5
- duplicates: 0
- changed: 0
- restored: 0
- removed: 0
- entity count: 5
- receipt count: 4
- health count: 1
- health state: `healthy`
- zero matching messages: false
- scope complete: true
- projection status: `verified`
- stage replay digest: `93550b411d1429e8ca75e3b3fa0db11babd45792550225ae2aee2e8176c061cd`

## World State integrity / lineage

Verified:

- canonical source World State unchanged: true
- non-Gmail durable state unchanged: true
- staged replay matched: true
- SQLite integrity: `ok`
- schema version: 3
- active locks: 0
- checkpoint present: true
- checkpoint valid: true
- query contract bound: true
- bootstrap provenance present: true
- projection valid: true
- replay eligible: true
- verification lineage valid: true
- failure codes: empty

## Provider / process authority

Live child only:

- operation mode: `read_only`
- network enabled: true
- credential source: local Gmail readonly env file

Independent verifier child:

- operation mode: `halt`
- network enabled: false

Parent shell after execution:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

## Privacy / trust boundary

Verified false:

- provider content persisted to production
- provider content returned to operator
- provider content logged
- raw body persisted
- raw HTML persisted
- raw headers persisted
- raw addresses persisted
- URLs persisted
- attachments downloaded
- external writes authorized
- Gmail writes authorized
- production World State writes authorized
- stage promotion authorized
- Gmail-global absence authority
- Teams absence authority
- parent environment mutation attempted
- secret values printed

Content trust remained `untrusted` and provider instruction authority remained `none`.

## Interpretation

This closes the first real Gmail staged-first persistence gate. A verified disposable stage now exists with four privacy-minimal Gmail receipts plus one health entity, while the canonical production World State and all non-Gmail durable state remained unchanged.

This proof **does not** prove or authorize Gmail production promotion. The next permitted engineering step is offline promotion preflight/review. Production promotion remains a separate bounded local decision and must not be conflated with this staged proof.
