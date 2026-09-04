# Moodle Maximum-Context — Live Provider Proofs

This document is the durable proof ledger for narrow Moodle Maximum-Context provider reads. Discovery, semantic/privacy audit, connector allowlisting, runtime verification and World State replay are separate stages. A proof for one surface never authorizes another surface.

The epistemic rule throughout is: **verified empty is knowledge; uninitialized or denied is uncertainty**.

## Wave 1 — material surfaces

Date: 2026-09-04  
Connector: `vu-moodle-connector 0.1.12`  
External writes authorized: **false**

### Proof 1 — Resource modules

Surface: `resource_files`  
Function: `mod_resource_get_resources_by_courses`  
Run id: `73e63679-3df0-45e2-86b2-43049a180572`

Provider result: `verified`, 47 inserted, 0 duplicates, 0 changed, 0 restored, 0 removed.

Authoritative `course_resources` facts:

- course 811, Arqus Plurilingualism Module: 22;
- course 1204, Creation of Information Systems on the Basis of Team Work: 25.

The other five active courses were verified empty for this specific Resource surface at that read. That does not imply absence of other material/activity types.

### Proof 2 — Page modules

Surface: `pages`  
Function: `mod_page_get_pages_by_courses`  
Run id: `e577e1ac-0fa2-4a73-9b39-094f17dd8274`

Provider result: `verified_empty`, all mutation counters 0.

The authoritative `course_pages` scope was verified empty across all seven active courses.

### Proof 3 — URL modules

Surface: `urls`  
Function: `mod_url_get_urls_by_courses`  
Run id: `83436166-0d5d-4f40-8715-fe0a6e2c8d51`

Provider result: `verified`, 20 inserted, all other mutation counters 0.

Authoritative `course_urls` facts:

- course 1204: 2;
- course 1543, Mobile Applications Development Techniques: 18.

### Proof 4 — Label modules

Surface: `labels`  
Function: `mod_label_get_labels_by_courses`  
Run id: `aa0942c5-435d-4c05-bd1d-5f57a34848f3`

Provider result: `verified_empty`, all mutation counters 0.

### Proof 5 — Book modules

Surface: `books`  
Function: `mod_book_get_books_by_courses`  
Run id: `2e7e2acd-0445-4aa7-9660-f9a084b0bd7c`

Provider result: `verified_empty`, all mutation counters 0.

Post-Wave-1 World State: 27 runs, 343 events, 13 checkpoints, 298 current entities, 13 projection scopes, 20 scope commits, zero stale scopes, zero active locks, replay matched digest `502d0d1581611ffc8a31fad13b2ae43603483e36a29db9c6c20573a49c1a8415`, parent mode `halt`, parent network authorization `false`.

Wave-1 total durable material facts: **67**. All five surfaces completed:

`candidate -> advertised -> audited_safe_read -> allowlisted -> runtime_verified`

### Course Context v1 — final Wave-1 Windows proof

Commit: `f18fb49a36c4fd6ac8d143657aaeec7fd9899e2b`  
Tests: 74/74 connector + 364/364 core = 438/438.

Offline Course Context result:

- state `fresh`;
- network used `false`;
- active courses 7;
- courses with Wave-1 material facts 3;
- courses verified empty across all five Wave-1 surfaces 4;
- total material facts 67;
- verified material surfaces 5.

Material-bearing distribution: course 811 = 22 Resources; course 1204 = 25 Resources + 2 URLs; course 1543 = 18 URLs.

## Wave 2 — bounded activity-structure surfaces

Wave 2 intentionally excludes user attempts, responses, tracking, record contents and other user-generated/result state. Each surface was separately audited, allowlisted, tested and live-probed in order: H5P -> SCORM -> Feedback -> Database -> Choice.

### Proof 6 — H5P activity discovery

Windows code checkpoint: `bbbb9cb956f72b16867cf372237b7893e1946311`  
Surface: `h5p_activities`  
Scope: `course_h5p_activities`  
Function: `mod_h5pactivity_get_h5pactivities_by_courses`  
Privacy boundary: activity inventory only; attempts and results excluded  
Live run id: `1c7beef6-69f8-4722-b0e6-1f287861fa5a`

Provider result: `verified_empty`, all mutation counters 0.

Interpretation: H5P activity discovery was provider-backed verified empty across all seven active courses for that read. World State advanced from 28 to 29 runs, 13 to 14 checkpoints, 13 to 14 projection scopes and 20 to 21 scope commits without inventing events/entities. Replay matched digest `409a129be90cc3983269ed3d25e4de7c22802efab63bfc1a06cba684c52ff9fa`; stale scopes and active locks remained zero; parent mode/network returned to `halt`/`false`.

### Proof 7 — SCORM package and SCO structure discovery

Windows code checkpoint: `87aafbbaae4f74830ddccb4d5df1501a1a06d2f0`  
Surface: `scorm_packages`  
Scope: `course_scorm_packages`  
Functions: `mod_scorm_get_scorms_by_courses`, `mod_scorm_get_scorm_scoes`  
Privacy boundary: package/SCO structure only; launch, extradata, attempts and user tracking excluded  
Live run id: `f0ba01c8-4a9e-4e28-9c1f-1d685892a9e2`

Provider result: `verified_empty`, all mutation counters 0, process exit code 0. Inventory was empty, so nested SCO reads were not required.

World State advanced from 29 to 30 runs, 14 to 15 checkpoints, 14 to 15 projection scopes and 21 to 22 scope commits. Replay matched digest `b4bd6c914c882afe8042afb5875879221dcdffb6933b8531dd408515aef91d7b`; stale scopes and active locks remained zero; forbidden durable tracking keys remained zero; parent mode/network returned to `halt`/`false`.

### Proof 8 — Feedback form/question structure

Surface: `feedback_forms`  
Scope: `course_feedback_forms`  
Functions: `mod_feedback_get_feedbacks_by_courses`, `mod_feedback_get_items`  
Privacy boundary: form/question structure only; responses, analysis, respondent/non-respondent lists and submission/view side-effect paths excluded  
Live run id: `238e4c15-9627-4105-a3bd-acd346c44404`

Provider result:

- status: `verified` / scope `verified_empty`;
- inserted: 0;
- duplicates: 0;
- changed: 0;
- restored: 0;
- removed: 0;
- process exit code: 0.

The local wrapper restored `JARVIS_OPERATION_MODE=halt`, `JARVIS_ALLOW_NETWORK=false`, and removed `VU_MOODLE_TOKEN` from the process environment after the read.

An earlier Feedback live proof run (`08d4f5bc-8dbd-45b0-a90d-ca39b3b95c80`) is retained as historical evidence in continuity state; the run above is the latest canonical Feedback proof for Wave-2 closeout.

### Proof 9 — Database activity and field schema

Surface: `databases`  
Scope: `course_databases`  
Functions: `mod_data_get_databases_by_courses`, `mod_data_get_fields`  
Privacy boundary: database activity inventory and field schema only; entries, search/result record contents and mutation paths excluded  
Live run id: `964f577a-3714-43ed-b724-94a1f1891e88`

Provider result:

- status: `verified` / scope `verified_empty`;
- inserted: 0;
- duplicates: 0;
- changed: 0;
- restored: 0;
- removed: 0;
- process exit code: 0.

The local wrapper restored `halt`, disabled network authorization and removed the process token after the read.

### Proof 10 — Choice/options structure

Functional code checkpoint: `b3ef9e5023d43a231d906754a1207529132562b8`  
Surface: `choices`  
Scope: `course_choices`  
Functions: `mod_choice_get_choices_by_courses`, `mod_choice_get_choice_options`  
Privacy boundary: choice/options structure only; results/counts, authenticated-user selected state, view/completion paths and response mutations excluded  
Live run id: `e7f769f8-4ec9-44ec-b2e9-9a982efe1ffd`

Provider result:

- status: `verified` / scope `verified_empty`;
- inserted: 0;
- duplicates: 0;
- changed: 0;
- restored: 0;
- removed: 0;
- process exit code: 0.

After the read, `JARVIS_OPERATION_MODE=halt`, `JARVIS_ALLOW_NETWORK=false`, and the process token was removed.

## Wave 2 — final closeout proof

Hosted code verification for the final functional baseline `b3ef9e5023d43a231d906754a1207529132562b8`:

- workflow run: `33908862740`;
- Ubuntu: success;
- Windows: success;
- connector tests: **88/88**;
- core tests: **443/443**;
- total: **531/531**;
- operation mode: `halt`;
- network: disabled;
- provider credentials: absent;
- external-write authorization: absent;
- tracked-tree mutation: none.

The Wave-2 plan on this baseline reports:

- contract-ready surfaces: **5**;
- provider-probe-authorized surfaces: **5**;
- blocked on authorization: **0**.

Immediately after the final Choice provider read, the trusted local World State verifier ran against the real `smoke-fallback.sqlite` and returned:

- status: `verified`;
- verifier exit code: 0;
- platform: `win32` / `x64`;
- Node: `v24.18.0`;
- schema version: 3;
- integrity: `ok`;
- runs: **34**;
- events: **343**;
- checkpoints: **18**;
- current entities: **298**;
- projection scopes: **18**;
- scope commits: **26**;
- stale scopes: **0**;
- active locks: **0**;
- replay matched: `true`;
- replay digest: `bec76285f51975768c61e6e41bb062cb3e7b2dcbbf6c252ff483f96f3ba644a3`;
- replay network used: `false`;
- semantic mutation: `false`;
- external-write authorized: `false`;
- provider secrets present: none;
- verifier operation mode: `halt`;
- verifier network authorization: `false`.

Therefore all five intentionally bounded Wave-2 structural surfaces completed the full lifecycle:

`candidate -> advertised -> audited_safe_read -> allowlisted -> runtime_verified`

Final live state:

| Surface | Result | Durable facts |
| --- | --- | ---: |
| H5P activity discovery | verified empty | 0 |
| SCORM package/SCO structure | verified empty | 0 |
| Feedback form/question structure | verified empty | 0 |
| Database activity/field schema | verified empty | 0 |
| Choice/options structure | verified empty | 0 |

This is **not** a blanket claim that Moodle contains no attempts, responses, database entries, choice results or other content. Those data classes are outside the authorized Wave-2 privacy contract and remain unknown unless separately audited and authorized in the future.

## Policy after Wave 2

Wave 2 is closed. Success does not create implied authorization for later Moodle surfaces. Any future surface must still receive its own semantic side-effect/privacy audit, connector authorization, hosted verification and separate trusted live provider proof. Provider permission failure remains distinct from verified-empty. Nested detail failures must not erase independently verified inventory. Replay must match after authoritative refreshes, no active ingestion locks may remain, and the parent process must return to halt/network-disabled state after live reads.
