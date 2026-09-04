# Moodle Calendar Maximum-Context — R&D Audit

Status: reviewed R&D input ported from `research/expansion`; no runtime allowlist or candidate-catalog changes in this package.

Provider baseline: official `moodle/moodle` `MOODLE_502_STABLE` at `8ad9354efae75c49a23ca63ec1c5e071f9fefc57` (weekly 5.2.2+, 2026-09-03), intentionally close to VU Moodle 5.2.2.

## Executive decisions

### `core_calendar_get_action_events_by_timesort`

Audit result: **`audited_safe_read_with_parameter_contract`**.

Moodle declares `read` + `readonlysession=true`. No durable provider mutation was found in Moodle core 5.2.2+ across externallib, local Calendar API, event vault, event container and exporters.

Jarvis contract:

- authenticated/current user only (`userid=null`);
- explicit bounded `[timesortfrom, timesortto]`;
- `limitnum=1..50`, normally 50;
- `limittononsuspendedevents=true` for current academic coverage;
- no search filter for completeness scans;
- `aftereventid` only from the immediately preceding provider page `lastid`;
- defensively deduplicate by provider event id;
- strip executable/UI URLs and any `sesskey` before logs or persistence.

Semantic boundary: this endpoint covers **visible actionable workload**, not the whole Moodle Calendar. Completed/non-actionable items can disappear and standard Calendar-only events may be absent.

### `core_calendar_get_calendar_upcoming_view`

Audit result: **`audited_safe_read_limited_coverage`**.

The core path also appears side-effect free, but the API is a UI summary silently bounded by Moodle/user preferences. Default lookahead is 21 days and default max events is 10; user `calendar_maxevents` is bounded to 1–20. The WS signature cannot override these caps.

Therefore a successful empty or short result must **never** be treated as complete Calendar coverage.

## Critical security edge case

Calendar event exporters can return mutation/navigation affordances such as `editurl`, `deleteurl`, `viewurl` and nested action URLs. For module events, `editurl` can include the current Moodle **`sesskey`**.

Before any logs, World State, debug snapshots or durable evidence, Jarvis must drop:

- `editurl`;
- `deleteurl`;
- nested `action.url`;
- other executable UI/action URLs unless separately sanitized and justified;
- any query parameter containing `sesskey` or equivalent session capability.

Raw Calendar API responses must not be persisted.

## Action-event coverage contract

A future successful bounded scan should preserve coverage metadata such as:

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

Even when `pagination_complete=true`, the meaning is only “action-event coverage complete for this explicit window”, not “Moodle Calendar complete”.

For `calendar_upcoming_view`, coverage must always remain limited/non-authoritative with truncation possible.

## Component callback caveat

Moodle materializes Calendar events through component callbacks such as `core_calendar_provide_event_action` and `core_calendar_is_event_visible`. No durable mutation was found in reviewed Moodle core, but VU may install third-party plugins with their own callback implementations.

After first authorized live Calendar read, Jarvis should inventory encountered `component/modulename` values. Unknown/non-core components remain an explicit provider-runtime caveat until reviewed.

## Timing authority

Calendar `timesort` is corroboration/effective-workload timing, not automatic assignment-domain authority. Assignment structured due dates remain canonical within the assignment domain. Overrides and time limits can make Calendar action timing differ legitimately.

If Calendar and assignment facts disagree materially, preserve both and surface a conflict; never silently overwrite assignment due data.

## Strong future candidate: monthly view

`core_calendar_get_calendar_monthly_view` looks promising as a separate future candidate. It is registered `read + readonlysession=true`, accepts explicit month slices, and unlike `upcoming_view` does not use the same small upcoming event cap for the bounded month path.

Potential advantages:

- explicit deterministic month windows;
- standard Calendar events, not only action events;
- no `calendar_maxevents` UI cap in the reviewed month path;
- good complement to paginated action events.

It is **not** added to the candidate catalog by this package. First confirm VU advertisement and then perform a dedicated side-effect/fixture package.

## Legacy endpoint mismatch

Current Jarvis historically contains `core_calendar_get_calendar_upcoming`. Official Moodle 5.2 registry instead exposes `core_calendar_get_calendar_upcoming_view`.

Therefore the old endpoint being “not advertised” should not be interpreted as proof that VU lacks Moodle Calendar API coverage. This is consistent with a legacy/upstream-name mismatch.

## Fixtures required before authorization

Action events must test same-timesort pagination by event id, multi-page continuation, invalid cursor behavior, current-user-only scope, non-suspended enrollment policy, successful empty vs unavailable/denied, standard non-action events, completed/itemcount-zero disappearance, `sesskey` redaction, untrusted HTML/URLs, assignment override/timelimit conflicts, and unknown plugin component caveats.

Upcoming view must test event-cap truncation, lookahead truncation, empty-but-limited semantics and the same URL/session redaction boundary.

A future monthly-view package should prove month completeness assumptions, adjacent-month boundaries, standard/action event mixtures, hidden-event behavior and the same exporter redaction rules.

Runtime authorization remains a separate main-branch decision after Windows verification.