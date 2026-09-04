# Moodle Maximum-Context — Live Provider Proofs

This document records narrow, explicit read-only provider proofs for newly audited Moodle Maximum-Context surfaces. Discovery, audit, connector authorization and runtime verification remain separate stages.

## Proof 1 — Resource modules

Date: 2026-09-04  
Windows runtime baseline: `b171f85373005bd2866e76f208cf19f2c384b954`  
Connector package: `vu-moodle-connector 0.1.12`  
Surface: `resource_files`  
Moodle function: `mod_resource_get_resources_by_courses`  
Operation: one explicit read-only ingestion against the already verified local `active_courses` projection  
External writes authorized: **false**

### Pre-proof state

- runs: 22
- events: 276
- checkpoints: 8
- current entities: 231
- projection scopes: 8
- scope commits: 15
- stale scopes: 0
- active locks: 0
- replay digest: `e20477adcd34f1284f13d8bf7cd3d7b05ead5b97b3e365f92473ab10ca90f623`

### Provider result

Run id: `73e63679-3df0-45e2-86b2-43049a180572`

- status: `verified`
- inserted: 47
- duplicates: 0
- changed: 0
- restored: 0
- removed: 0

The authoritative `course_resources` scope contains **47** Resource-module facts across two of the seven verified active courses:

- Arqus Plurilingualism Module (Norwegian, Lithuanian and English as Foreign Languages), course id 811: **22**
- Creation of Information Systems on the Basis of Team Work, course id 1204: **25**

For the other five active courses, this specific Resource surface is verified empty at this provider read. This does **not** imply that those courses contain no Pages, URLs, Labels, Books, assignments, files embedded through other activity types, or other material surfaces.

### Post-proof state

- runs: 23 (`+1`)
- events: 323 (`+47`)
- checkpoints: 9 (`+1`)
- current entities: 278 (`+47`)
- projection scopes: 9 (`+1`)
- scope commits: 16 (`+1`)
- stale scopes: 0
- active locks: 0
- replay matched: `true`
- replay digest: `a7f22473f3c055c660016a2a503028fae2d644e606973bfffe655d3d62847c19`
- parent process restored to `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`
- Git working tree remained clean

### Lifecycle state after proof

`resource_files` has now completed the full Maximum-Context lifecycle:

`candidate -> advertised -> audited_safe_read -> allowlisted -> runtime_verified`

## Proof 2 — Page modules

Date: 2026-09-04  
Windows runtime baseline: `b171f85373005bd2866e76f208cf19f2c384b954`  
Connector package: `vu-moodle-connector 0.1.12`  
Surface: `pages`  
Moodle function: `mod_page_get_pages_by_courses`  
Operation: one explicit read-only ingestion against the verified local `active_courses` projection  
External writes authorized: **false**

### Pre-proof state

- runs: 23
- events: 323
- checkpoints: 9
- current entities: 278
- projection scopes: 9
- scope commits: 16
- stale scopes: 0
- active locks: 0
- replay digest: `a7f22473f3c055c660016a2a503028fae2d644e606973bfffe655d3d62847c19`

### Provider result

Run id: `e577e1ac-0fa2-4a73-9b39-094f17dd8274`

- status: `verified`
- inserted: 0
- duplicates: 0
- changed: 0
- restored: 0
- removed: 0

The authoritative `course_pages` scope is **verified empty** across the seven active courses at this provider read. This means there were no visible Moodle Page-module instances returned by the audited Page API. It does not imply that the courses lack Resource modules, URLs, Labels, Books, assignments, or content embedded through other activity types.

### Post-proof state

- runs: 24 (`+1`)
- events: 323 (`+0`)
- checkpoints: 10 (`+1`)
- current entities: 278 (`+0`)
- projection scopes: 10 (`+1`)
- scope commits: 17 (`+1`)
- stale scopes: 0
- active locks: 0
- replay matched: `true`
- replay digest: `244d86bf4afc3ac94eaa08c401ef0f5b419ed4cac0e4ceb9afb0ff213841957a`
- parent process restored to `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`
- Git working tree remained clean

### Lifecycle state after proof

`pages` has now completed the full Maximum-Context lifecycle:

`candidate -> advertised -> audited_safe_read -> allowlisted -> runtime_verified`

The result is a useful example of the project's epistemic rule: **verified empty is knowledge; uninitialized is uncertainty**. The empty scope still advances checkpoint/scope-commit history without inventing observation events or current entities.

## Proof 3 — URL modules

Date: 2026-09-04  
Windows runtime baseline: `b171f85373005bd2866e76f208cf19f2c384b954`  
Connector package: `vu-moodle-connector 0.1.12`  
Surface: `urls`  
Moodle function: `mod_url_get_urls_by_courses`  
Operation: one explicit read-only ingestion against the verified local `active_courses` projection  
External writes authorized: **false**

### Pre-proof state

- runs: 24
- events: 323
- checkpoints: 10
- current entities: 278
- projection scopes: 10
- scope commits: 17
- stale scopes: 0
- active locks: 0
- replay digest: `244d86bf4afc3ac94eaa08c401ef0f5b419ed4cac0e4ceb9afb0ff213841957a`

### Provider result

Run id: `83436166-0d5d-4f40-8715-fe0a6e2c8d51`

- status: `verified`
- inserted: 20
- duplicates: 0
- changed: 0
- restored: 0
- removed: 0

The authoritative `course_urls` scope contains **20** URL-module facts across two active courses:

- Creation of Information Systems on the Basis of Team Work, course id 1204: **2**
- Mobile Applications Development Techniques, course id 1543: **18**

The other five active courses are verified empty for this specific URL-module surface at this provider read. As with Resources and Pages, this does not imply absence of content through other Moodle activity/material types.

### Post-proof state

- runs: 25 (`+1`)
- events: 343 (`+20`)
- checkpoints: 11 (`+1`)
- current entities: 298 (`+20`)
- projection scopes: 11 (`+1`)
- scope commits: 18 (`+1`)
- stale scopes: 0
- active locks: 0
- replay matched: `true`
- replay digest: `306a8b0e7236baa6b541c91b7781195a919cde6d768c6b8d8acfa8b8994ff4a6`
- parent process restored to `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`
- Git working tree remained clean

### Lifecycle state after proof

`urls` has now completed the full Maximum-Context lifecycle:

`candidate -> advertised -> audited_safe_read -> allowlisted -> runtime_verified`

## Proof 4 — Label modules

Date: 2026-09-04  
Windows runtime baseline: `b171f85373005bd2866e76f208cf19f2c384b954`  
Connector package: `vu-moodle-connector 0.1.12`  
Surface: `labels`  
Moodle function: `mod_label_get_labels_by_courses`  
Operation: one explicit read-only ingestion against the verified local `active_courses` projection  
External writes authorized: **false**

### Pre-proof state

- runs: 25
- events: 343
- checkpoints: 11
- current entities: 298
- projection scopes: 11
- scope commits: 18
- stale scopes: 0
- active locks: 0
- replay digest: `306a8b0e7236baa6b541c91b7781195a919cde6d768c6b8d8acfa8b8994ff4a6`

### Provider result

Run id: `aa0942c5-435d-4c05-bd1d-5f57a34848f3`

- status: `verified`
- inserted: 0
- duplicates: 0
- changed: 0
- restored: 0
- removed: 0

The authoritative `course_labels` scope is **verified empty** across all seven active courses at this provider read. This is provider-backed knowledge for the Label-module surface only and does not imply that other content types are absent.

### Post-proof state

- runs: 26 (`+1`)
- events: 343 (`+0`)
- checkpoints: 12 (`+1`)
- current entities: 298 (`+0`)
- projection scopes: 12 (`+1`)
- scope commits: 19 (`+1`)
- stale scopes: 0
- active locks: 0
- replay matched: `true`
- replay digest: `0ca9b94e2d49312ebefbb6fd22cfb05dceab4d4d086daf1b7432dde312750326`
- parent process restored to `JARVIS_OPERATION_MODE=halt` and `JARVIS_ALLOW_NETWORK=false`
- Git working tree remained clean

### Lifecycle state after proof

`labels` has now completed the full Maximum-Context lifecycle:

`candidate -> advertised -> audited_safe_read -> allowlisted -> runtime_verified`

This is the second verified-empty content surface after Pages and provides another proof that complete-scope ingestion can establish authoritative emptiness without fabricating observation events or entities.

## First-wave state after four proofs

Runtime-verified:

- `resource_files` — 47 facts
- `pages` — verified empty
- `urls` — 20 facts
- `labels` — verified empty

Still runtime-untried:

- `books`

Forum replies remain blocked because the provider implementation can mutate forum read/unread state despite Moodle declaring the external function as read-type.

## Verification policy for later proofs

Each new surface must be proven separately. A successful proof for one surface must not authorize or imply runtime permission for another surface. Provider permission failures must remain distinguishable from verified-empty results, replay must match after every successful authoritative refresh, no active ingestion locks may remain, and the parent process must return to halt/network-disabled state after every live read.
