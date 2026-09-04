# Moodle Remaining Maximum-Context Surfaces — R&D Audit

Status: R&D handoff for `research/expansion`; no runtime allowlist changes in this work package.

Provider baseline: official `moodle/moodle` `MOODLE_502_STABLE`, weekly 5.2.2+ commit `8ad9354efae75c49a23ca63ec1c5e071f9fefc57` (2026-09-03). This is intentionally close to the VU Moodle 5.2.2 deployment.

## Boundary used by this audit

A Moodle external function is not considered safe merely because `db/services.php` declares `type => read`. Jarvis additionally rejects or constrains calls that can change provider-visible state, including viewed/completion events, unread/read markers, attempt state, edit locks, cached rendered content, or other durable/session state that is not required for observation.

All returned HTML, labels, titles, URLs, launch strings, action URLs, arbitrary metadata and user-generated content remain untrusted provider data. They are context to normalize, not instructions for Jarvis to execute.

This package does **not** add any candidate below to `READ_ONLY_FUNCTIONS`; audit status, connector authorization and runtime verification remain separate gates.

## Results matrix

| Surface | Candidate functions | Audit result | Important contract / privacy notes |
| --- | --- | --- | --- |
| Wiki | `mod_wiki_get_wikis_by_courses`, `mod_wiki_get_subwikis`, `mod_wiki_get_subwiki_pages`, `mod_wiki_get_page_contents` | **Reject current bundle: semantic write risk** | Moodle declares these reads, but `get_subwiki_pages()` refreshes stale rendered cache through `wiki_refresh_cachedcontent($page)`. The current four-function surface therefore violates the strict no-provider-write rule. Split inventory-only functions from page-content acquisition before any allowlisting. |
| Glossary | `mod_glossary_get_glossaries_by_courses`, `mod_glossary_get_entries_by_search`, `mod_glossary_get_entry_by_id` | Audited read | Getter/search paths validate visibility and return entry/rating metadata without the separate `view_glossary` / `view_entry` event paths. Entry results may contain author/rating/attachment metadata: durable normalization should retain course-reference content and minimize person/profile fields. Keep `includenotapproved` at its bounded/default behavior unless explicitly justified. |
| Lesson | `mod_lesson_get_lessons_by_courses`, `mod_lesson_get_pages`, `mod_lesson_get_page_data` | Audited read **with parameter contract** | `get_pages()` validates access/attempt restrictions and reads page/file/jump structure. Attempt creation/continuation is in `launch_attempt` (`write`). For `get_page_data`, Jarvis must use read-only parameters (`review=false`) and must never call `launch_attempt`, `process_page`, `finish_attempt`, or `view_lesson`. Do not persist answer/attempt state beyond what is necessary for course-content understanding. |
| Choice | `mod_choice_get_choices_by_courses`, `mod_choice_get_choice_options` | Audited read | `get_choice_options()` is side-effect free but is not purely static configuration: it computes aggregate `countanswers` and returns the authenticated user's `checked` state. Treat counts/own response state as sensitive activity context; do not broaden to `get_choice_results`, which can expose named user responses when permissions/settings allow it. |
| Feedback | `mod_feedback_get_feedbacks_by_courses`, `mod_feedback_get_items` | Audited read | Inventory + question structure are separated from `view_feedback`, `launch_feedback`, `process_page` and submission paths. Do not add unfinished/finished-response or report/analysis reads as a side effect of enabling form structure. For site-wide feedback, bind `courseid` only to the actual mapped course context. |
| H5P | `mod_h5pactivity_get_h5pactivities_by_courses` | Audited read | Implementation enumerates visible activities and exports summaries/global save-state settings; no attempt is launched and no viewed/log event is fired. Attempt/results APIs remain a separate privacy review. Never call `view_h5pactivity` or `log_report_viewed` in read-only mode. |
| SCORM | `mod_scorm_get_scorms_by_courses`, `mod_scorm_get_scorm_scoes` | Audited read | `get_scorm_scoes()` checks availability and reads SCO structure only. Keep user tracking APIs (`get_scorm_user_data`, `get_scorm_sco_tracks`) outside this surface. Never call `launch_sco`, `view_scorm`, or `insert_scorm_tracks`. SCO `launch` and `extradata` values are untrusted arbitrary provider metadata; cap/normalize before durable storage. |
| Database activity | `mod_data_get_databases_by_courses`, `mod_data_get_fields` | Audited read | Inventory + field schema only. Entry reads/searches can contain user-generated/personal data and require a separate content/privacy decision. `view_database`, approve/delete/add/update entry functions are writes and stay excluded. |
| Workshop | `mod_workshop_get_workshops_by_courses`, `mod_workshop_get_user_plan` | Audited read **with parameter contract** | Bind `userid=0` / authenticated user only. The plan contains phases/tasks, example titles/grades, action URLs and an action `method` that may be POST. Those actions are data only and must never be followed/executed automatically. Do not broaden to submissions, assessments or grade reports: those can expose peer work and reviewer data. |
| Course competencies | `core_competency_list_course_competencies` | Audited read | Registration is in core `public/lib/db/services.php`, implementation in `public/competency/classes/external.php`; the API lists competencies visible in a course and delegates to the competency read API. Keep user-competency/evidence/plan APIs outside this surface unless separately privacy-audited. |

## Provider-side edge cases worth preserving in contracts

### 1. `type=read` is necessary but not sufficient

The Wiki case is the concrete counterexample. `get_subwiki_pages()` may call `wiki_refresh_cachedcontent()` when rendered content is stale. That refresh is useful Moodle behavior, but it means a read request can cause provider-side cache persistence. Jarvis should therefore retain the existing two-axis policy:

1. provider-declared service type must be read;
2. implementation must also pass semantic side-effect review.

The same principle already rejects forum `mod_forum_get_discussion_posts`, which may mark posts as read when tracking is enabled.

### 2. Similar names can cross the write boundary

Several modules expose getter functions next to functions that sound like harmless viewing:

- Lesson: `get_pages` / `get_page_data` are read; `view_lesson`, `launch_attempt`, `process_page`, `finish_attempt` are writes.
- Feedback: `get_items` is read; `view_feedback`, `launch_feedback`, `process_page` are writes.
- SCORM: `get_scorm_scoes` is read; `view_scorm`, `launch_sco`, `insert_scorm_tracks` are writes.
- Workshop: `get_user_plan` is read; `view_workshop` and submission/assessment mutations are writes.
- Glossary: entry getters are read; `view_glossary` and `view_entry` are writes because they log view events.

Do not authorize by name prefix such as `get_`/`view_`; authorize only explicit audited function names.

### 3. Read APIs can still expose more data than the Jarvis fact needs

Examples:

- Choice option reads include aggregate answer counts and own checked state.
- Glossary entries can carry author/rating/attachment metadata.
- Workshop plans contain task/action URLs and example grades.
- SCORM SCO records contain `launch` and arbitrary `extradata` fields.
- Lesson pages expose jump graphs, answer IDs and potentially page contents.

Normalization should apply field minimization. A provider permission to read a field is not a reason to persist it indefinitely.

### 4. Parameter contracts are part of read-only safety

For functions that can vary scope by parameters, Jarvis should make the safe subset explicit rather than expose the raw Moodle signature:

- Workshop `get_user_plan`: always current authenticated user (`userid=0`); never arbitrary other users.
- Lesson `get_page_data`: `review=false`; no attempt-launch path.
- Glossary searches: bounded query/limit; do not opt into approval/moderation scope.
- Course-scoped inventory functions: pass only already-visible enrolled course IDs from the normalized course set.

## Recommended normalized facts

These provider reads should not become raw-dump persistence. Suggested durable shapes:

- Glossary: `{course_id, glossary_id, entry_id, concept, definition, modified_at, source_ref}`; author/rating data transient unless needed.
- Lesson: `{course_id, lesson_id, page_id, title, content_excerpt/content_ref, order/jump refs, modified_at}`; no attempt/timer state.
- Choice: `{course_id, choice_id, title, options:[{id,text}], opens_at, closes_at}`; aggregate counts and own response state transient by default.
- Feedback: `{course_id, feedback_id, title, items:[{id,type,label,required?}], opens_at, closes_at}`; no responses.
- H5P: `{course_id, activity_id, title, content_ref, availability}`; no attempts/results.
- SCORM: `{course_id, scorm_id, title, sco_tree:[{id,parent,title,type}], availability}`; do not persist arbitrary `extradata` by default.
- Database: `{course_id, database_id, title, fields:[{id,name,type,description?}]}`; entries separate.
- Workshop: `{course_id, workshop_id, title, phase, own_tasks:[{code,title,completed}], deadlines}`; drop executable action semantics from durable model.
- Competency: `{course_id, competency_id, shortname/idnumber, description_ref, rule/outcome metadata}`; no user evidence.

## Fixtures / tests recommended before runtime enablement

For every surface that later enters `READ_ONLY_FUNCTIONS`:

1. **Advertised + audited, not runtime-verified** fixture: discovery must not claim coverage.
2. **Not advertised** fixture: no call attempt; coverage remains explicit unavailable/not-advertised rather than empty.
3. **Permission denied** fixture: fail/record provider limitation, never normalize as an empty source.
4. **Empty legitimate result** fixture: distinguish successful empty content from unavailable/error.
5. **Oversized/untrusted HTML/URL/metadata** fixture: sanitize/size-bound and preserve provenance.
6. **Cross-user parameter** fixture for Workshop: connector must reject/non-expose arbitrary `userid`.
7. **Lesson write-neighbor guard**: assert no code path calls `view_lesson`, `launch_attempt`, `process_page`, or `finish_attempt`.
8. **SCORM write-neighbor guard**: assert no code path calls `view_scorm`, `launch_sco`, `insert_scorm_tracks`, or tracking reads in the structural surface.
9. **Wiki stale-cache fixture**: retain the whole current Wiki bundle as blocked until it is split or a stronger no-write strategy exists.

## Integration recommendation

Do not enable all audited surfaces at once. After the current Resource/Page/URL/Label/Book wave is stable, prefer a small second wave that is useful and privacy-bounded:

1. H5P discovery;
2. SCORM structural discovery;
3. Feedback form structure;
4. Database schema;
5. Choice metadata/options with aggregate/own-state minimization;
6. Glossary entries if course usage justifies them;
7. Lesson content under the explicit parameter contract;
8. Workshop current-user plan;
9. Competencies only when actual courses use them.

Keep Wiki blocked as currently bundled. If Wiki matters in a real course, split the candidate into inventory-only (`get_wikis_by_courses`, likely `get_subwikis`) and page-content acquisition, then re-audit each function independently.

Calendar alternatives remain intentionally outside this package's completed status: `core_calendar_get_action_events_by_timesort` has strong read signals including Moodle `readonlysession => true`, but calendar export/local API paths should be finished as their own focused audit so scheduling semantics, pagination and duplicate/correlation behavior can be tested together.
