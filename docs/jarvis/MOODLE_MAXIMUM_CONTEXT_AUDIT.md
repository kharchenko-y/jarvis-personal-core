# Moodle Maximum-Context Capability Audit

Status: **discovery phase**  
Baseline before audit: **e701f7f / 354 tests Windows-verified**

## Purpose

The Moodle integration must not stop at assignments and a few deadlines. Jarvis should inventory as much useful read-only Moodle context as the authenticated VU student can legitimately access, then add new surfaces through an explicit pipeline:

`candidate -> provider-advertised -> connector-audited/allowlisted -> runtime-verified -> World State ingestion -> correlation`

A function being advertised by Moodle never authorizes Jarvis to call it. Runtime success is also distinct from advertised availability.

## Already audited connector surface

The existing connector allowlist contains 12 Moodle functions:

- `core_webservice_get_site_info`
- `core_enrol_get_users_courses`
- `core_course_get_contents`
- `core_course_get_updates_since`
- `core_completion_get_activities_completion_status`
- `core_calendar_get_calendar_upcoming`
- `mod_assign_get_assignments`
- `mod_assign_get_submission_status`
- `mod_quiz_get_quizzes_by_courses`
- `gradereport_user_get_grade_items`
- `mod_forum_get_forums_by_courses`
- `mod_forum_get_forum_discussions`

Current verified runtime state includes courses, assignments, submission state, quizzes, completion, announcements and course updates. Gradebook is advertised but runtime-denied (`nopermissions`). `core_calendar_get_calendar_upcoming` is not advertised.

`core_course_get_contents` already exposes a surprisingly rich baseline: course sections, modules, module names/descriptions, availability, dates, completion metadata and downloadable file metadata. Maximum-context work should therefore avoid duplicating facts merely because a module-specific function exists; module-specific functions are valuable when they expose richer semantics/content than the generic course-contents response.

## Critical discovery candidates

### Forum replies

Candidate:

- `mod_forum_get_discussion_posts`

Why: the current announcements path sees discussion headers/initial messages but not the complete reply thread. Course communication can contain clarification, changed requirements and answers from lecturers.

Safety: read-only candidate only. Full forum text is untrusted provider content. Persist bounded structured evidence by default rather than entire historical HTML.

### Alternative Moodle calendar feeds

Candidates:

- `core_calendar_get_action_events_by_timesort`
- `core_calendar_get_calendar_upcoming_view`

Why: the currently audited `core_calendar_get_calendar_upcoming` is unavailable to the VU token, but Moodle exposes other student-facing read-only calendar functions. We must discover these independently rather than equating one missing endpoint with complete Calendar absence.

Safety: provider-advertised discovery first. A successful alternative must be reconciled with assignments/quizzes and Google Calendar instead of generating duplicate academic actions.

## High-value course content candidates

### Resource activities

- `mod_resource_get_resources_by_courses`

Use: visible Resource instances and file metadata. This is a read function in Moodle's official mobile-service surface. Compare with `core_course_get_contents`; ingest only additional semantics or stronger identity.

### Page activities

- `mod_page_get_pages_by_courses`

Use: richer Page content/metadata where the generic module representation is insufficient.

### URL activities

- `mod_url_get_urls_by_courses`

Use: external course links with provider activity identity and metadata.

### Label activities

- `mod_label_get_labels_by_courses`

Use: instructional text embedded directly into course sections. Labels can contain important course instructions that should not disappear because they are not assignments.

### Book activities

- `mod_book_get_books_by_courses`

Use: discover Book resources. Chapter/content acquisition is a separate follow-up audit; do not assume this function alone returns every chapter body.

## Medium-priority activity/content candidates

These are useful only when present in the student's real courses. Discovery should be module-aware so Jarvis does not expand connector risk for unused Moodle modules.

### Wiki

- `mod_wiki_get_wikis_by_courses`
- `mod_wiki_get_subwikis`
- `mod_wiki_get_subwiki_pages`
- `mod_wiki_get_page_contents`

### Glossary

- `mod_glossary_get_glossaries_by_courses`
- `mod_glossary_get_entries_by_search`
- `mod_glossary_get_entry_by_id`

### Lesson

- `mod_lesson_get_lessons_by_courses`
- `mod_lesson_get_pages`
- `mod_lesson_get_page_data`

Read lesson structure/content only. Any function that advances an attempt or triggers completion remains outside the read allowlist.

### Choice

- `mod_choice_get_choices_by_courses`
- `mod_choice_get_choice_options`

Read options only. Submitting a choice is an external write and remains forbidden without explicit authorization.

### Feedback

- `mod_feedback_get_feedbacks_by_courses`
- `mod_feedback_get_items`

Read activity/question structure. Other users' responses/analysis require a separate privacy and permission review and are not implied by this candidate.

### H5P

- `mod_h5pactivity_get_h5pactivities_by_courses`

Discover activity metadata first. Attempts/results are a separate user-state/privacy review.

### SCORM

- `mod_scorm_get_scorms_by_courses`
- `mod_scorm_get_scorm_scoes`

Read package/SCO structure. Calls that mutate attempt state or simulate a view are excluded.

### Database activity

- `mod_data_get_databases_by_courses`
- `mod_data_get_fields`

Discover database activities and schemas. Entry ingestion requires a separate content/privacy review.

### Workshop

- `mod_workshop_get_workshops_by_courses`
- `mod_workshop_get_user_plan`

Read the authenticated student's activity/planning state. Peer submissions, assessments and grades require a separate privacy/permission decision.

### Course competencies

- `core_competency_list_course_competencies`

Low priority unless VU courses actually use competencies.

## Explicitly excluded from automatic expansion

Maximum context is not permission maximization. The following categories require separate review even if Moodle advertises functions for them:

- functions whose declared Moodle service type is `write`, including many `view_*` functions that trigger events/completion;
- submit/save/update/delete functions;
- grading functions;
- functions exposing other students' private submissions or assessment data;
- participant-directory/profile expansion beyond what Jarvis needs for the user's own academic context;
- messaging functions that send, mark, mutate or acknowledge content;
- unrestricted logs/analytics about other users;
- draft/private files unrelated to visible course content.

## Discovery contract

`candidate-surfaces.js` is deliberately outside `READ_ONLY_FUNCTIONS`.

For every candidate surface Jarvis records only:

- candidate id/domain/priority;
- required function names;
- whether each function appears in `core_webservice_get_site_info.functions`;
- `connectorAuthorization = not_allowlisted`;
- `runtimeStatus = untried`.

No candidate discovery record can execute a Moodle function.

## Next live capability proof

On the next explicitly approved Moodle read-only refresh:

1. refresh `source_capabilities` using only the already audited `core_webservice_get_site_info`;
2. inspect which candidate functions VU actually advertises;
3. prioritize only advertised candidates relevant to module types in the seven active courses;
4. audit each selected function's Moodle service declaration as read-only and review returned privacy surface;
5. add one bounded connector method at a time or one coherent read bundle;
6. fixture-test malformed/oversized/unexpected responses;
7. runtime-test read-only permission;
8. only then add World State ingestion/freshness/correlation.

## Initial implementation order

1. forum replies;
2. alternative Moodle calendar action/upcoming feed;
3. high-value static course resources: Resource, Page, URL, Label, Book;
4. module-specific surfaces actually present in active courses;
5. richer authenticated-user state only where it materially helps planning.

## Correlation requirements

New content must connect into the course-centric graph rather than becoming isolated lists.

Examples:

- forum post -> course -> assignment/resource it references;
- Page/Label text -> course section/module;
- Resource file -> course update signal -> local downloaded/synced artifact;
- Moodle calendar action -> assignment/quiz identity when exact; otherwise reference event;
- alternative calendar event conflicting with structured assignment due -> explicit source conflict.

Provider facts remain immutable evidence. Correlation never silently rewrites them.
