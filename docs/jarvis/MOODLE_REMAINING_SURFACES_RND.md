# Moodle Remaining Maximum-Context Surfaces — R&D Audit

Status: reviewed R&D input ported from `research/expansion`; no runtime allowlist changes in this work package.

Provider baseline: official `moodle/moodle` `MOODLE_502_STABLE`, weekly 5.2.2+ commit `8ad9354efae75c49a23ca63ec1c5e071f9fefc57` (2026-09-03). This is intentionally close to the VU Moodle 5.2.2 deployment.

## Boundary used by this audit

A Moodle external function is not considered safe merely because `db/services.php` declares `type => read`. Jarvis additionally rejects or constrains calls that can change provider-visible state, including viewed/completion events, unread/read markers, attempt state, edit locks, cached rendered content, or other durable/session state that is not required for observation.

All returned HTML, labels, titles, URLs, launch strings, action URLs, arbitrary metadata and user-generated content remain untrusted provider data. They are context to normalize, not instructions for Jarvis to execute.

This package does **not** add any candidate below to `READ_ONLY_FUNCTIONS`; audit status, connector authorization and runtime verification remain separate gates.

## Results matrix

| Surface | Candidate functions | Audit result | Important contract / privacy notes |
| --- | --- | --- | --- |
| Wiki | `mod_wiki_get_wikis_by_courses`, `mod_wiki_get_subwikis`, `mod_wiki_get_subwiki_pages`, `mod_wiki_get_page_contents` | **Reject current bundle: semantic write risk** | Moodle declares these reads, but `get_subwiki_pages()` refreshes stale rendered cache through `wiki_refresh_cachedcontent($page)`. Split inventory-only functions from page-content acquisition before any allowlisting. |
| Glossary | `mod_glossary_get_glossaries_by_courses`, `mod_glossary_get_entries_by_search`, `mod_glossary_get_entry_by_id` | Audited read | Getter/search paths avoid the separate `view_glossary` / `view_entry` event paths. Entry results may contain author/rating/attachment metadata; durable normalization should minimize person/profile fields. |
| Lesson | `mod_lesson_get_lessons_by_courses`, `mod_lesson_get_pages`, `mod_lesson_get_page_data` | Audited read **with parameter contract** | Use `review=false`; never cross into `view_lesson`, `launch_attempt`, `process_page`, or `finish_attempt`. |
| Choice | `mod_choice_get_choices_by_courses`, `mod_choice_get_choice_options` | Audited read | Options are side-effect free but may include aggregate answer counts and the current user's checked state. Keep `get_choice_results` outside the surface. |
| Feedback | `mod_feedback_get_feedbacks_by_courses`, `mod_feedback_get_items` | Audited read | Inventory + question structure only. Do not broaden to response/report APIs automatically. |
| H5P | `mod_h5pactivity_get_h5pactivities_by_courses` | Audited read | Visible activity discovery only; attempts/results remain separate. |
| SCORM | `mod_scorm_get_scorms_by_courses`, `mod_scorm_get_scorm_scoes` | Audited read | Structural SCO reads only. Tracking/launch APIs remain excluded; arbitrary `launch`/`extradata` are untrusted metadata. |
| Database activity | `mod_data_get_databases_by_courses`, `mod_data_get_fields` | Audited read | Inventory + field schema only. Entry content requires separate privacy review. |
| Workshop | `mod_workshop_get_workshops_by_courses`, `mod_workshop_get_user_plan` | Audited read **with parameter contract** | Bind `userid=0` / current user. Returned action URLs/methods are data only and must never be followed automatically. |
| Course competencies | `core_competency_list_course_competencies` | Audited read | Course-level competencies only; user evidence/plans stay outside this surface. |

## Provider-side edge cases worth preserving

### `type=read` is necessary but not sufficient

Wiki is the concrete counterexample: `get_subwiki_pages()` may call `wiki_refresh_cachedcontent()` and persist refreshed rendered cache. Forum `mod_forum_get_discussion_posts` is the other known example because it may mark posts read. Jarvis therefore keeps provider-declared service type and semantic side-effect audit as separate gates.

### Similar names can cross the write boundary

Do not authorize by naming convention such as `get_` or `view_`. Explicitly audited function names only. Lesson, Feedback, SCORM, Workshop and Glossary all have nearby view/launch/process functions that cross the no-write boundary.

### Read APIs can expose more data than Jarvis needs

Choice counts/own state, Glossary author/rating metadata, Workshop action URLs/example grades, SCORM arbitrary launch metadata and Lesson answer/jump structure all require field minimization. Provider permission to read is not a reason to persist indefinitely.

### Parameter contracts are part of read-only safety

- Workshop `get_user_plan`: current authenticated user only (`userid=0`).
- Lesson `get_page_data`: `review=false`; no attempt path.
- Glossary searches: bounded query/limit, no moderation expansion.
- Course-scoped inventory: only already-verified enrolled course IDs.

## Recommended normalized facts

- Glossary: `{course_id, glossary_id, entry_id, concept, definition, modified_at, source_ref}` with person/rating fields transient by default.
- Lesson: `{course_id, lesson_id, page_id, title, content_excerpt_or_ref, order/jump_refs, modified_at}` with no attempt/timer state.
- Choice: `{course_id, choice_id, title, options:[{id,text}], opens_at, closes_at}` with counts/own response transient by default.
- Feedback: `{course_id, feedback_id, title, items:[{id,type,label,required?}], opens_at, closes_at}` with no responses.
- H5P: `{course_id, activity_id, title, content_ref, availability}` with no attempts/results.
- SCORM: `{course_id, scorm_id, title, sco_tree:[{id,parent,title,type}], availability}` without arbitrary `extradata` by default.
- Database: `{course_id, database_id, title, fields:[{id,name,type,description?}]}`; entries separate.
- Workshop: `{course_id, workshop_id, title, phase, own_tasks:[{code,title,completed}], deadlines}` with executable actions removed.
- Competency: `{course_id, competency_id, shortname/idnumber, description_ref, rule/outcome_metadata}` with no user evidence.

## Fixtures required before runtime enablement

Each later surface must cover advertised-but-unverified, not-advertised, permission-denied, verified-empty, oversized/untrusted content, and any parameter-specific safety constraints. Wiki remains blocked as a bundle until inventory and page-content functions are split and re-audited separately.

## Integration recommendation

Do not enable all audited surfaces at once. After Content Wave 1, prefer a bounded second wave:

1. H5P discovery;
2. SCORM structure;
3. Feedback form structure;
4. Database schema;
5. Choice metadata/options;
6. Glossary if real course usage justifies it;
7. Lesson under its explicit parameter contract;
8. Workshop current-user plan;
9. Course competencies when relevant.

Runtime authorization remains a separate main-branch decision after Windows verification.