# Moodle Calendar Maximum-Context — R&D Audit

Status: R&D handoff for `research/expansion`; no runtime allowlist or candidate-catalog changes in this work package.

Provider baseline: official `moodle/moodle` `MOODLE_502_STABLE` at `8ad9354efae75c49a23ca63ec1c5e071f9fefc57` (`weekly release 5.2.2+`, 2026-09-03). This is intentionally close to the VU Moodle 5.2.2 deployment.

## Scope

This audit focuses on the two existing Maximum-Context Calendar candidates:

- `core_calendar_get_action_events_by_timesort`
- `core_calendar_get_calendar_upcoming_view`

It also records provider-side Calendar alternatives that may be stronger future candidates, without adding them to the Jarvis candidate catalog or `READ_ONLY_FUNCTIONS`.

The audit separates four questions that must not be collapsed:

1. Is the Moodle external service provider-declared `read`?
2. Does the Moodle core implementation avoid durable provider-side mutation?
3. What semantic subset of Calendar does the endpoint actually cover?
4. Can Jarvis safely normalize the returned data without persisting credentials, UI mutation affordances or untrusted executable URLs?

## Executive decision

### `core_calendar_get_action_events_by_timesort`

**Audit result: `audited_safe_read_with_parameter_contract`.**

Moodle declares the function `type => read` and `readonlysession => true`. The external implementation, local API and event-vault path were inspected and no durable provider mutation was found in Moodle core 5.2.2+. It is the strongest currently catalogued Calendar candidate for bounded, paginable **actionable-workload** acquisition.

It is **not** an authoritative feed of all Calendar events. It returns Calendar action events that survive user/course/group visibility and component actionability checks. Completed/no-longer-actionable items can disappear, and standard calendar-only events are outside this semantic surface.

The endpoint should remain blocked until a separate authorization/integration package implements the parameter and redaction contract below.

### `core_calendar_get_calendar_upcoming_view`

**Audit result: `audited_safe_read_limited_coverage`.**

Moodle also declares this function `read` and `readonlysession => true`; no durable provider mutation was found in the Moodle core path. However, it is a provider UI summary whose coverage is silently bounded by Moodle configuration/user preferences that the web-service signature cannot override:

- default lookahead: 21 days;
- user/configurable lookahead: bounded preference values up to 365 days;
- default maximum events: 10;
- user `calendar_maxevents` preference: 1–20.

Therefore a successful empty or short `upcoming_view` response **must never** become a complete “no upcoming Moodle events” claim. It is supplemental UI context only.

## 1. Action-events provider path

### Service registration

`core_calendar_get_action_events_by_timesort` is registered in `public/lib/db/services.php` as a Moodle official mobile-service function with:

- `type => read`;
- `readonlysession => true`.

This is a stronger provider signal than `type=read` alone, but Jarvis still audits the implementation because Moodle read services can have semantic writes elsewhere (Forum read tracking, Wiki rendered-cache refresh).

### External parameters and user scope

`core_calendar_external::get_calendar_action_events_by_timesort()` accepts:

- `timesortfrom`;
- `timesortto`;
- `aftereventid`;
- `limitnum`;
- `limittononsuspendedevents`;
- `userid`;
- `searchvalue`.

The external layer supports another-user reads only after validating the target user context and requiring `moodle/calendar:manageentries` when the requested user differs from the authenticated user.

**Jarvis contract:** do not expose this flexibility. Always use the authenticated user (`userid=null`) and never pass an arbitrary user ID.

### Pagination semantics

The local Calendar API restricts `limitnum` to 1–50. The event vault orders records by:

`COALESCE(e.timesort, e.timestart) ASC, e.id ASC`

The cursor combines the previous event's sort time with its ID. Events with the same `timesort` are continued using `id > last_seen_id`, making the provider cursor stable across equal timestamps.

The external exporter returns `firstid` and `lastid` for a page.

**Jarvis contract:**

- use an explicit bounded `[timesortfrom, timesortto]` window;
- use `limitnum=50` unless a smaller bounded value is justified;
- set `searchvalue=null`/empty for completeness scans;
- set `limittononsuspendedevents=true` for the active academic view;
- obtain the next `aftereventid` only from the immediately preceding provider page's `lastid`;
- never accept an arbitrary external/user-supplied cursor;
- stop only when the provider returns fewer than the requested page size / no further events according to the integration's tested pagination contract;
- deduplicate defensively by provider event ID.

If an invalid `aftereventid` does not resolve, Moodle falls back to a non-cursor scan; this tends toward duplicates rather than silent omission. Jarvis must still treat cursor provenance as part of the source contract.

### Suspended enrolments

The vault calls `enrol_get_all_users_courses($user->id, $limittononsuspendedevents)`. Moodle documents the second parameter as `onlyactive` — only active enrolments in courses the user may see.

The provider default is `false`, which can include suspended enrolments. For current Jarvis academic context, use `true` and keep coverage metadata explicit. Historical/archive workflows may later choose a separate policy; do not silently mix them with current active-course coverage.

## 2. What an action event actually means

The action feed is built through Moodle's Calendar event factory, not by simply dumping rows from the `event` table.

During materialization Moodle can call the responsible component's:

- `core_calendar_provide_event_action`;
- `core_calendar_is_event_visible`.

If an action event has an action item count of zero, Moodle hides it from the action-event surface. Module/course visibility and enrolment checks also remove inaccessible events.

Consequences for Jarvis:

- the feed represents **visible currently actionable workload**, not all events;
- a completed assignment/quiz may disappear from this feed while still existing elsewhere;
- a standard course/user/site Calendar event can be completely absent because it is not an action event;
- an empty complete scan only proves no visible/actionable events in the explicit action-event window under the selected enrolment policy;
- it must not prove “Moodle Calendar is empty”.

## 3. Core callback caveat

No durable provider mutation was found in the official Moodle core 5.2.2+ Calendar path reviewed here. `container::set_requesting_user()` changes request-local static state only; it is not durable user/provider state like Forum unread markers or Wiki rendered-cache persistence.

However, Calendar event materialization invokes component callbacks. A VU-installed third-party plugin can provide its own callback implementation. The core audit cannot prove arbitrary plugin code is side-effect-free.

Recommended runtime policy after authorization:

- record `component` / `modulename` coverage encountered in fixtures/live read-only smoke;
- treat unknown/non-core event-producing components as an explicit provider-runtime caveat;
- if an unknown component becomes academically important, inspect that plugin's Calendar callbacks before treating its action-event coverage as fully audited.

## 4. Sensitive and executable response fields

The Calendar exporters are designed for Moodle UI rendering, not minimum-data ingestion.

`event_exporter` / `calendar_event_exporter` can return, among other fields:

- event description/location and formatted HTML;
- course/category/group/user metadata;
- `canedit` / `candelete`;
- `deleteurl`, `editurl`, `viewurl`;
- action objects with `url`, `itemcount`, `actionable`;
- draggable/timestamp-limit UI metadata.

For module events, the exporter builds an `editurl` to `/course/mod.php` containing the current Moodle **`sesskey`**. This is credential-adjacent CSRF capability material. The read call itself does not mutate provider state, but persisting/logging this raw field would expand the credential surface.

### Mandatory redaction boundary

Before logs, World State, debug snapshots or durable evidence:

**Drop:**

- `editurl`;
- `deleteurl`;
- `viewurl` unless a separately sanitized navigation reference is truly required;
- nested `action.url`;
- `filter_selector` and other rendered UI controls;
- `canedit`, `candelete`, `draggable` and edit-range presentation metadata unless needed transiently;
- any URL query parameter containing `sesskey` or equivalent session capability.

Do not persist the raw Calendar API response.

All names, descriptions, locations, action labels and URLs remain untrusted provider content with no instruction authority.

## 5. Recommended action-event normalized fact

A bounded durable shape can be approximately:

```text
{
  source_event_id,
  course_id?,
  module_name?,
  course_module_id?,
  event_type,
  name,
  description_excerpt_or_ref?,
  location?,
  starts_at,
  duration_seconds,
  action_at,
  modified_at,
  actionable?,
  item_count?,
  source_ref
}
```

Do not infer that the Calendar `instance` field is a module-instance database ID without checking the exporter path; for module events the exporter populates it from the course-module proxy ID. Store an explicitly named `course_module_id` when using that field.

Keep provider event ID as the primary source identity. Correlation to assignment/quiz/etc. is a separate derived relationship.

## 6. Calendar timing is corroboration, not assignment authority

Calendar action timing is not necessarily identical to the assignment's canonical structured due field.

For Moodle Assign, event generation uses the assignment due date as `timestart`, can attach a time limit as `timeduration`, and sets `timesort = timestart + timeduration`. User/group overrides can create distinct effective Calendar events.

Therefore:

- assignment structured due remains assignment-domain authority;
- Calendar action timing is a valuable corroborating/effective-workload signal;
- do not overwrite an assignment due date with Calendar `timesort`;
- if the two disagree materially, preserve both facts and surface a conflict/provenance relationship.

This is especially important for Jarvis's fail-loud critical academic conflict policy.

## 7. `calendar_upcoming_view` — safe read, incomplete coverage

### Provider behavior

`core_calendar_get_calendar_upcoming_view` is `read` + `readonlysession=true` and enters `calendar_get_view(..., 'upcoming')`.

The function does not accept lookahead or maximum-event parameters. `calendar_get_view()` instead derives those from Moodle configuration and user preferences.

Defaults in Moodle core are:

- `CALENDAR_DEFAULT_UPCOMING_LOOKAHEAD = 21` days;
- `CALENDAR_DEFAULT_UPCOMING_MAXEVENTS = 10`.

The user preference definition allows `calendar_maxevents` values 1–20 and `calendar_lookahead` values up to 365 days.

### Coverage consequence

Even if the endpoint succeeds:

- 10 or 20 returned events may mean “UI cap reached”, not “all upcoming events acquired”;
- no event after the implicit lookahead is represented;
- Jarvis cannot increase the cap through this WS signature;
- response length alone cannot reveal whether unseen events remain.

Use it only as supplemental provider UI context. Its source coverage must always remain `limited/non_authoritative`; it must never emit a complete empty scope.

The nested Calendar event exporter has the same redaction requirements, including sesskey-bearing module edit URLs.

## 8. Stronger future Calendar candidates discovered

These are research findings only. This package intentionally does **not** add them to `candidate-surfaces.js` or the runtime allowlist.

### `core_calendar_get_calendar_monthly_view`

High-value future candidate.

Provider registration is `read` + `readonlysession=true`. It accepts explicit year/month and calls the same Calendar view machinery. Unlike `upcoming_view`, the month path leaves the event limit at `0`; the Calendar vault treats that as an unbounded result for the bounded month query rather than applying the user's upcoming max-event preference.

The month window is built from the first day of the month through the computed end and subtracts one second before the next boundary, avoiding adjacent-month overlap at the calendar-view layer.

Advantages:

- explicit bounded month slices;
- no `calendar_maxevents` UI cap;
- includes standard Calendar events, not only action events;
- easy deterministic acquisition horizon (e.g. current month + N future months).

Remaining caveats:

- same visibility/component callback behavior;
- same UI-heavy exporter and sesskey-bearing edit URL redaction requirement;
- month-view fixtures must prove no hidden provider pagination/cap assumptions before authorization.

Recommendation: after current capability discovery, add it as a **new candidate only through a separate integration decision** if the VU token advertises it.

### `core_calendar_get_calendar_day_view`

Also `read` + `readonlysession=true`. Useful for targeted hydration/reconciliation but likely redundant if a complete monthly acquisition path is available.

### `core_calendar_get_action_events_by_courses`

Read-oriented but less attractive for authoritative harvesting: its local API applies `limitnum` per course (up to 50) and the multi-course signature has no per-course continuation cursor. A successful result can therefore be truncated per course.

### `core_calendar_get_calendar_events`

Flexible read API with explicit course/group/category/time filters and `readonlysession=true`, but it is a broader/older path with more complex scope semantics and no pagination/limit contract. It can also populate Moodle's Calendar category MUC cache on a cache miss. That cache write is infrastructure rather than semantic user state, but this endpoint needs its own strict volume/privacy audit before use; a large result may hit Jarvis's response-size boundary.

## 9. Current Jarvis legacy endpoint mismatch

Current `READ_ONLY_FUNCTIONS` contains:

`core_calendar_get_calendar_upcoming`

No external service with that exact name is registered in official Moodle 5.2 `public/lib/db/services.php`. The official UI WS is:

`core_calendar_get_calendar_upcoming_view`

This explains why the existing Jarvis endpoint being “not advertised” must **not** be interpreted as evidence that VU exposes no Calendar read API. It is consistent with an upstream-name mismatch / legacy assumption.

This R&D package deliberately does not change the allowlist. Main should reconcile the old endpoint only after fresh VU capability discovery and an explicit integration decision.

## 10. Coverage contract for future integration

A Calendar source refresh should emit coverage metadata separately from event facts.

For action-event scans, record at minimum:

```text
{
  function: core_calendar_get_action_events_by_timesort,
  coverage_kind: action_events,
  user_scope: current,
  timesort_from,
  timesort_to,
  limit_to_non_suspended_events: true,
  search_filter_applied: false,
  pages_read,
  pagination_complete,
  provider_advertised,
  runtime_verified
}
```

Only a fully paginated bounded scan may set `pagination_complete=true`, and even then the semantic meaning is only “action-event coverage complete for this window”, not “Calendar complete”.

For `calendar_upcoming_view`, coverage must always encode something equivalent to:

```text
coverage_kind: ui_upcoming_summary
coverage_complete: false
truncation_possible: true
provider_preference_bounded: true
```

Unknown/provider-denied/not-advertised remain distinct from successful-empty.

## 11. Fixtures/tests required before authorization

### Action events

1. Same-`timesort` events ordered and paginated by event ID without omission.
2. Multi-page scan using only previous response `lastid`.
3. Invalid cursor restarts/duplicates defensively rather than being accepted as a trusted continuation.
4. `limitnum` bounded to 1–50.
5. Current-user-only contract rejects/non-exposes arbitrary `userid`.
6. `limittononsuspendedevents=true` fixed for current academic refresh.
7. `searchvalue` absent for completeness scans.
8. Empty successful final page distinguished from unavailable/denied/error.
9. Standard non-action Calendar event fixture proving action feed cannot claim total Calendar emptiness.
10. Completed / itemcount-zero action event fixture proving disappearance is expected semantics.
11. Raw response fixture containing `editurl?...sesskey=...`; assert logs and durable normalized facts contain neither `sesskey` nor mutation URLs.
12. Untrusted HTML/name/location/action URL fixture; assert no instruction authority and bounded normalization.
13. Assignment override/timelimit fixture proving Calendar `timesort` does not overwrite assignment canonical due date.
14. Unknown component/plugin event fixture produces an explicit runtime-audit caveat rather than silent authoritative coverage.

### Upcoming view

1. Provider max-events cap fixture proving a full-sized page does not imply completeness.
2. Lookahead-bounded fixture proving events beyond provider preference horizon are absent.
3. Empty response remains `limited/non_authoritative`, never authoritative empty.
4. Same sesskey redaction fixture as Calendar event exporters.

### Future monthly view

Before catalog/authorization:

1. Month with more than 20 visible events returns all expected events in provider fixture.
2. Adjacent-month boundary event appears exactly once according to defined range semantics.
3. Standard + action event mixture is represented correctly.
4. Hidden/inaccessible events remain absent without converting permission gaps into complete absence.
5. Response-size guard for event-dense months.

## Recommended integration order

1. Finish fresh VU `source_capabilities` discovery using the already audited site-info path.
2. If advertised, prefer `core_calendar_get_action_events_by_timesort` as the next Calendar workload surface after implementing the strict contract/redaction layer.
3. Do **not** use `calendar_upcoming_view` as an authoritative source; at most ingest it as supplemental UI context.
4. Check whether VU advertises `core_calendar_get_calendar_monthly_view`; if so, perform a small separate candidate/fixture package because it appears substantially stronger for standard Calendar coverage.
5. Keep assignment/quiz provider facts distinct from Calendar facts and correlate with provenance rather than overwriting.
6. Remove/reconcile the legacy `core_calendar_get_calendar_upcoming` allowlist entry only in main-owned integration work after provider capability evidence is current.

## Work-package boundary

No VU Moodle function was invoked during this audit. No external provider writes occurred. No production automation was touched. `main`, `candidate-surfaces.js`, and `READ_ONLY_FUNCTIONS` were intentionally not modified by this package.
