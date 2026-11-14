# "What changed" MCP tool (H1.4) — design proposal, revision 2

Status: **design only**. Adds a second read-only tool to the Academic Refresh MCP, which is
reachable from ChatGPT through the tunnel: an MCP surface change, so it needs Codex review and
the owner's yes before implementation. No World State write, no provider access, no schema change.

Revision 2 (2026-11-14) answers `codex-exchange/CODEX_REVIEW_ACADEMIC_CHANGES_TOOL_01.REVIEW.md`
(reviewed `8e9d580`): scope comparability per entity type (P1-1), interval and unknown rules
(P1-2), deltas computed and shown only from allowed fields (P1-3), MCP/read budget (P2),
academic severity (P2). v1 is deliberately narrower than revision 1.

## Problem

The only tool answers "what is the current state". The owner's real questions are often
"what is new since yesterday / since the weekend?" — moved deadlines, new assignments, new
announcements. The current answer states `temporalDeltaComputed: false` and keeps doing so.

## What a scope commit does and does not prove (P1-1)

Each complete refresh writes a `scope_commit` (`commit_kind = complete_scope`) with the full
membership in `scope_commit_member`. `complete_scope` means **the adapter finished writing the
scope under its own rules**. It does not prove an unchanged coverage, the absence of provider
warnings or provider completeness:

| Scope | What a commit means | Consequence for v1 |
| --- | --- | --- |
| `academic_assignment` | Assignments of the active-course set in the cursor (`active_course_ids`), minus items whose `cutoffUnix` passed; the adapter does not verify every requested course came back | paired date changes only; `first_seen_in_records` only for courses present in both cursors; no `no_longer_listed` |
| `academic_quiz` | Same course filter, minus items whose `closesUnix` passed; a missing `quizzes` array iterates as zero | paired date changes only; `first_seen_in_records` as above; no `no_longer_listed` |
| `academic_announcement` | At most N (default 10) discussions per announcement forum; first page | `first_seen_in_records` labelled "recent N only"; never `no_longer_listed` |
| course updates, submission states, grades, Calendar | sliding windows, provider warnings, unknown statuses, grade fields, changing windows and calendar sets | **excluded from v1** |

`migration_baseline` commits are never evidence of a provider enumeration and are never chosen
as baseline or current.

### Delta categories in v1

- `date_changed` — the same `(entity_type, entity_key)` is a member of both the baseline and the
  current commit, and a field of its **public comparison schema** (below) differs. This is a
  comparison of two stored observations of one known item; it needs no proof of list coverage.
- `first_seen_in_records` — the key is a member of the current commit and not of the baseline,
  and the item's course id is in **both** commits' `active_course_ids` (assignments, quizzes) or
  the forum id is in both cursors (announcements, plus the "recent N" label). Wording: "first
  appeared in Jarvis records between the two observations", never "new in Moodle".
- **Not in v1:** `no_longer_listed` and any "nothing was added/removed" claim. A scope can only
  say "no date changes among the K items seen in both observations".

### Historical commit verification (bounded)

For baseline and current, before use: exact source/account/scope and binding match; the commit's
`run_id` refers to an `automation_run` with `status = verified`; `entity_count` equals the
member count; member entity types are exactly the scope's allowed type; every member's
`last_event_id ≤ max_event_id` of its commit; baseline `max_event_id ≤` current `max_event_id`;
member keys unique per `(entity_type, entity_key)`. This is not `verifyReplay` (which checks only
the newest commit per scope, `replay.js:195-255`); it is a bounded structural check within the
request budget (P2). Any failure → that scope is `unknown` (`baseline_invalid | current_invalid`).

## Interval and unknown (P1-2)

The answer is the **net difference between two observations**, not a log of everything that
happened. A → B → A is invisible; observation times are when Jarvis read the provider (ingestion
records `observedAt` before the provider call), not when the change happened at the provider.

Per scope, with `windowStart = now − window`:

- **Current** = the newest eligible commit of the scope. It must match the scope's checkpoint
  (`run_id = last_complete_run_id`, `committed_at = checkpoint.updated_at`) and the projection;
  otherwise `current_inconsistent`. A future or inconsistent current is never silently replaced
  by an older one. It must satisfy the scope's existing freshness policy, else `current_not_fresh`.
  It must be after `windowStart`, else `current_not_after_window_start`.
- **Baseline** = the newest eligible commit with `committed_at ≤ windowStart`, and not older than
  `windowStart − maxBaselineLag` (`maxBaselineLag` = 24 h for `24h`, 48 h for `72h` and `7d`).
  None → `baseline_missing`; older than the lag → `baseline_too_old`.
- Baseline and current must be two different commits ordered the same way by `id` and by
  `committed_at`; equal times are ordered by commit `id`; disagreement → `commit_order_inconsistent`.
  The same commit at both ends → `single_observation`.
- **Latest attempt.** If the scope's newest run after the current commit is `failed`, `blocked` or
  incomplete (no commit), the scope keeps its `date_changed` / `first_seen_in_records` items but is
  marked `latest_refresh_failed`, makes no "no date changes" statement and is presented as stale.
  A failure **between** baseline and current that was followed by a complete fresh commit does not
  invalidate the comparison of the two ends. With a published generation (H1.2), the generation's
  attempt status applies the same downgrade.
- The response returns, per scope: `result` (`changes | no_date_changes | unknown`), the reason
  for `unknown`, `windowStartUnix`, `baselineObservedUnix`, `currentObservedUnix`, `pairedItems`.
- `no_date_changes` means: no difference in the public comparison schema among the `pairedItems`
  seen in both observations, over exactly that interval.

Retention: any future commit retention must keep, per scope, the newest eligible predecessor of
`now − 7d − maxBaselineLag` plus whatever replay needs. Commits are never pruned today
(append-only; no `DELETE FROM scope_commit`); the database is ≈ 9 MiB on 2026-11-14.

## Only allowed fields create, count and order deltas (P1-3)

The full `content_hash` is used **only** to skip identical members. Whether a delta exists, its
flags, its severity, the counts and the ordering are computed **only** from the public comparison
schema. A change in any other field (instructions, attachments, URLs, grades, provider status
strings) creates no public item and no count.

Public comparison schema (closed, per type):

| Type | Key | Compared fields | Value rules |
| --- | --- | --- | --- |
| `academic_assignment` | `entity_key` = positive integer id | `allowsSubmissionsFromUnix`, `dueUnix`, `cutoffUnix` | integer unix seconds in `[1, 2^31)`; `0`, `null`, missing → `null`; anything else → item excluded, scope `unknown (malformed_member)` |
| `academic_quiz` | positive integer id | `opensUnix`, `closesUnix` | same |
| `academic_announcement` | `courseId:forumId:discussionId` | none (only `first_seen_in_records`) | `createdUnix` used only for ordering, same rules |

No `textChanged` flag in v1. No hashes, raw payloads, links, warnings or provider status strings
in the response.

**Labels.** Item labels (`name`/`title`, `courseName`) are taken **only** from the current-state
projection that the existing tool would emit now, by exact key. If the item is not in that
projection (for example it dropped out after its cutoff, or the label is withheld by policy), the
item is shown with its type and structured fields only. Historical text is never emitted. No
hidden text can leak through a flag, a count or a severity.

## Academic severity (P2)

- Severity needs **two known non-null values** of the same field of the same exactly identified
  item. `null → value` is `deadline_set` (high); `value → null` is `deadline_removed` (high), never
  a cancellation.
- `dueUnix` or `cutoffUnix` earlier, or quiz `closesUnix` earlier → `critical`, `reviewRequired`.
- Later `dueUnix`/`cutoffUnix`/`closesUnix` → `high`. Earlier or later opening times
  (`allowsSubmissionsFromUnix`, `opensUnix`) → `high`.
- Nothing is resolved automatically; the provider fact stays authoritative evidence, the change
  is review material. No cross-source linking; Calendar is excluded from v1. Cancellation
  semantics come with Calendar in a later version (explicit `cancelled` transition with confirmed
  identity only; disappearance, decline, recurrence-key change or leaving a window never prove one).

## MCP surface and read budget (P2)

- Closed tool list: exactly `jarvis_academic_refresh` (unchanged schema, `arguments` must be empty,
  `temporalDeltaComputed: false`) and `jarvis_academic_changes`. `validToolCall`
  (`academic-refresh-server.js:1083`) becomes a per-name argument validator; unknown names,
  extra fields or a non-enum `window` are rejected. Omitted `window` = `"24h"`, identical to an
  explicit `"24h"`.
- The validated operation is passed to the worker; the worker runs under the existing bearer,
  Host, deadline, cancellation, empty environment and response limits; the response is validated
  against its own closed schema at the same transport boundary.
- All reads (commits, members, checkpoints, projections, runs, binding) happen in **one read-only
  transaction** (or one pinned published generation).
- Input bounds before JSON parse: ≤ 8 scopes, ≤ 64 candidate commits per scope, ≤ 2 000 members
  per commit, ≤ 16 KiB per member payload, ≤ 8 MiB total payload read; exceeding any → that scope
  `unknown (read_budget_exceeded)`. Output: ≤ 50 items, ordered critical → high → other, then
  observation time, then scope, type, key; `truncated: true` with exact totals only for fully
  computed scopes. An incomplete comparison (`unknown`) is distinct from a truncated answer.
- Tests that pin the tool list (`academic-refresh-mcp-server.test.js:459`,
  `academic-refresh-mcp-conformance.test.js:1632`) are updated to the exact two names and both
  input schemas.

## Determinism and replay

A pure function of (database or generation, binding, `now`, `window`). No durable state, no
cursor, no "since you last asked" (the server stays stateless). Equal inputs give an equal
canonical answer.

## Tests required before merge (updated evidence table)

| Fixture | Required result |
| --- | --- |
| Announcements over recent N; quiz/assignment past cutoff/close; course leaving the active set; malformed quiz response (missing array) | `first_seen_in_records` only where the course/forum is in both cursors; never `no_longer_listed`; malformed members → scope `unknown`. |
| `migration_baseline` only; foreign-scope or corrupted baseline (member count, types, event ids); one commit; baseline older than the lag; future/equal times | Closed `unknown` reasons (`baseline_missing`, `baseline_too_old`, `baseline_invalid`, `current_inconsistent`, `single_observation`, `commit_order_inconsistent`); equal times ordered by commit id deterministically. |
| A → B → A; failure between ends then fresh recovery; latest attempt failed; stale published generation | Net difference of the ends; intermediate failure does not void it; an unclosed latest failure forbids `no_date_changes` and marks the scope stale. |
| Only a grade / instructions / attachment / provider status string changed; item now outside the current projection; label withheld by policy | No public item, count, flag or severity from forbidden fields; no historical text; structured-only item when no current label. |
| Earlier/later due, cutoff, close; `null`/`0` values; opening times | Earlier due/cutoff/close critical + `reviewRequired`; later high; `null ↔ value` high `deadline_set/removed`; nothing auto-resolved. |
| Both HTTP tool calls; unknown name; extra argument; non-enum window; omitted window; timeout; large synthetic history; output limit | Closed tool list; omitted = `"24h"`; bounded reads with `read_budget_exceeded`; explicit truncation distinct from `unknown`; repeatable result for equal inputs; existing tool's schema unchanged. |

## Out of scope ("подробности")

Item details need more data than v1 compares. Assignments already store a bounded
`instructionsPreview` and attachment names; a details tool for one item by key is a separate
design (egress of instruction text and attachment metadata needs its own review).
