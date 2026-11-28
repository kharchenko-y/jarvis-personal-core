# "What changed" MCP tool (H1.4) — design proposal, revision 3

Status: **design only**. Adds a second read-only tool to the Academic Refresh MCP, which is
reachable from ChatGPT through the tunnel: an MCP surface change, so it needs Codex review and
the owner's yes before implementation. No World State write, no provider access, no schema change.

Revision 2 (2026-11-14) answers `codex-exchange/CODEX_REVIEW_ACADEMIC_CHANGES_TOOL_01.REVIEW.md`
(reviewed `8e9d580`): scope comparability per entity type (P1-1), interval and unknown rules
(P1-2), deltas computed and shown only from allowed fields (P1-3), MCP/read budget (P2),
academic severity (P2). v1 is deliberately narrower than revision 1.

Revision 3 (2026-11-14) answers `CODEX_REVIEW_ACADEMIC_CHANGES_TOOL_01.REV2.REVIEW.md` (reviewed
`c88a6aa`): presence in the current observation is not first appearance (P1-1); pair proof is
separated from currency (P1-2); members are verified against their events, runs and hashes
(P1-3); severity wording, opening-time events and read-budget refinements. Revision 3.1: runs
blocked with `scope_locked` are skipped when choosing the latest meaningful attempt.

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
| `academic_assignment` | Assignments of the active-course set in the cursor (`active_course_ids`), minus items whose `cutoffUnix` passed; the adapter does not verify every requested course came back | paired date changes only; `present_only_in_current_observation` only for courses present in both cursors; no `no_longer_listed` |
| `academic_quiz` | Same course filter, minus items whose `closesUnix` passed; a missing `quizzes` array iterates as zero | paired date changes only; `present_only_in_current_observation` as above; no `no_longer_listed` |
| `academic_announcement` | At most N (default 10) discussions per announcement forum; first page | `present_only_in_current_observation` only when `per_forum_limit` is equal on both ends, labelled "recent N only"; never `no_longer_listed` |
| course updates, submission states, grades, Calendar | sliding windows, provider warnings, unknown statuses, grade fields, changing windows and calendar sets | **excluded from v1** |

`migration_baseline` commits are never evidence of a provider enumeration and are never chosen
as baseline or current.

### Delta categories in v1

- `date_changed` — the same `(entity_type, entity_key)` is a member of both the baseline and the
  current commit, and a field of its **public comparison schema** (below) differs. This is a
  comparison of two stored observations of one known item; it needs no proof of list coverage.
- `present_only_in_current_observation` — the key is a member of the current commit and not of
  the baseline, and the item's course id is in **both** commits' `active_course_ids`
  (assignments, quizzes) or its forum id is in both cursors' `forum_ids` with an equal
  `per_forum_limit` (announcements). Public wording: "present in the newer observation, not seen
  in the baseline observation", with both observation times and, for announcements, "recent N
  only". It claims **nothing** about when the item first appeared at the provider or in Jarvis
  history: the key may have been recorded earlier, dropped out of the baseline (recent N, a
  course returned empty, a legacy quiz commit without a `quizzes` array) and come back. A course
  id in both cursors means the course was requested, not that both responses enumerated it.
  A true "first appearance in history" would need a separate bounded check of earlier commits
  with an explicit history coverage; it is not in v1.
- **Not in v1:** `no_longer_listed` and any "nothing was added/removed" claim. A scope can only
  say "no date changes among the K items seen in both observations".

### Verification of the selected pair (bounded, P1-3)

`verifyReplay` checks only the newest commit per scope; the baseline is an arbitrary older commit.
For **both** selected commits, inside the read budget and the same read transaction, the
tool reuses the event-reference rules of `replay.js:218-255` and adds payload integrity:

- **Commit and run.** Commit `source_type`/`source_account`/`scope` equal the requested scope and
  binding; `commit_kind = complete_scope`; the commit's `run_id` row exists, has
  `status = verified` and the **same** source/account/scope; `entity_count` equals the member
  count; members unique per `(entity_type, entity_key)`; member types exactly the scope's type.
- **Each member.** `last_event_id ≤` the commit's `max_event_id`; the referenced
  `observation_event` exists and has the same source/account/scope/entity type/entity key and
  `content_hash`; its `operation` is not `removed`. A carry-forward member whose event is older
  than the commit's run is valid. `sha256(member.payload_json) = member.content_hash` (the hash is
  the SHA-256 of the canonical payload JSON, `ingest.js:126`); the full hash is used to skip
  identical members **only after** this check.
- **Payload identity.** Assignment/quiz: `payload.id` equals `entity_key` and `payload.courseId`
  is a positive integer; announcement: `entity_key` equals `courseId:forumId:discussionId` taken
  from the payload. The compared fields obey the value rules of the public comparison schema.
- **Current anchor.** On the same snapshot the current commit equals the checkpoint
  (`run_id = last_complete_run_id`, `committed_at = updated_at`) and the projection's
  `last_complete_run_id`.
- Baseline `max_event_id ≤` current `max_event_id`.

Any failure → that scope is `unknown` (`baseline_invalid | current_invalid`) with no items and no
counts; a corrupted or mismatching row never creates a date change, a "no date changes" claim or a
count. No full-database replay per request.

## Interval and unknown (P1-2)

The answer is the **net difference between two observations**, not a log of everything that
happened. A → B → A is invisible; observation times are when Jarvis read the provider (ingestion
records `observedAt` before the provider call), not when the change happened at the provider.

Per scope, with `windowStart = now − window`, evaluation has **two separate stages**, always in
this order. Stage A decides whether a pair of observations is proven; stage B decides how current
the result is. Freshness never decides stage A, and stage B never creates items.

**Stage A — pair proof** (any failure → `result: unknown`, no items, no counts):

- **Current** = the newest `complete_scope` commit of the scope. It must pass the pair
  verification above (including the checkpoint/projection anchor), have a valid, non-future
  `committed_at`, and be after `windowStart`. Reasons: `current_invalid`, `current_inconsistent`,
  `current_not_after_window_start`, `scope_never_complete` (projection `uninitialized`). A future
  or inconsistent current is never silently replaced by an older one.
- **Baseline** = the newest `complete_scope` commit with `committed_at ≤ windowStart`, not older
  than `windowStart − maxBaselineLag` (`maxBaselineLag` = 24 h for `24h`, 48 h for `72h`/`7d`).
  Reasons: `baseline_missing`, `baseline_too_old`, `baseline_invalid`,
  `baseline_search_limit` (the bounded search ended before finding a candidate; distinct from a
  real absence).
- Baseline and current are two different commits; commit `id` order and `committed_at` order must
  agree, equal times are ordered by `id`; else `commit_order_inconsistent`. Same commit at both
  ends → `single_observation`.
- `pairedItems = 0` (no key in both observations) → `result: unknown`,
  reason `insufficient_pairs`, even if the current is fresh. `no_date_changes` is never used then.
  Items of `present_only_in_current_observation` are still not shown in this case.

**Stage B — currency of a proven pair:**

- **Run order.** One order for all runs of the scope: `automation_run.rowid` (journal order).
  "After the current commit" means `rowid >` the rowid of the current commit's run. Among the
  runs considered, `started_at` must not decrease with `rowid`; a contradiction →
  `result: unknown`, reason `run_order_inconsistent` (the readers today order by `rowid` in replay
  and by `started_at, rowid` in the read session; the tool checks they agree instead of picking one).
- **Latest meaningful attempt** = the newest run after the current commit, **skipping** runs that
  are `blocked` with `scope_locked`. A `scope_locked` run only says another refresh held the scope;
  it carries no outcome of its own, so it is transparent: the status of the attempt before it
  (if any) stays in force. It can neither close nor hide an earlier unfinished, failed or blocked
  attempt. If every run after the current commit is `scope_locked`, there is no meaningful
  attempt and only freshness applies. The meaningful attempt then decides:
  - `failed`, or `blocked` with any code other than `scope_locked` → `currency: latest_refresh_failed`
    or `refresh_blocked`;
  - `attempted` without `finished_at`: within the task execution limit (30 min) of `started_at`
    → `currency: refresh_in_progress`; older → `currency: latest_refresh_unknown`;
  - `verified` without a newer commit cannot happen for a complete scope; if seen →
    `result: unknown`, reason `current_inconsistent`.
- **Freshness of the current commit** under the existing policy (`freshness.js`): `fresh` →
  `currency: current`; `stale` (the projection is set stale by a later failed or incomplete
  refresh, `freshness.js:79-86`) → `currency: latest_refresh_failed` unless a more specific
  value above applies; `expired` (TTL passed, no failure) → `currency: current_expired`.
- A failure **between** baseline and current that was followed by the complete current commit
  does not affect stage B. With a published generation (H1.2), its attempt status and the active
  egress policy are additional stage B inputs and can only lower `currency`.

**Wire combinations (closed):**

| Stage A | `currency` | `result` | Items | `no_date_changes` allowed |
| --- | --- | --- | --- | --- |
| failed | — (omitted) | `unknown` + reason | none | no |
| proven, `pairedItems = 0` | any | `unknown` (`insufficient_pairs`) | none | no |
| proven | `current` | `changes` or `no_date_changes` | if any | yes, only when there are none |
| proven | `current_expired`, `refresh_in_progress`, `latest_refresh_failed`, `refresh_blocked`, `latest_refresh_unknown` | `changes` if items exist, else `unknown` (`latest_refresh_not_confirmed`) | historical items, each with both observation times | no |

Items of a non-`current` pair are presented as **historical observations** ("between
observation X and observation Y"), never as current facts. The downgrade lifts only after a new
complete commit becomes the current one.

The response returns, per scope: `result`, `reason` (for `unknown`), `currency`,
`windowStartUnix`, `baselineObservedUnix`, `currentObservedUnix`, `pairedItems`.
`no_date_changes` means: no difference in the public comparison schema among the `pairedItems`
(> 0) seen in both observations, over exactly that interval, with `currency: current`.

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
| `academic_announcement` | `courseId:forumId:discussionId` | none (only `present_only_in_current_observation`) | `createdUnix` used only for ordering, same rules |

No `textChanged` flag in v1. No hashes, raw payloads, links, warnings or provider status strings
in the response.

**Labels.** Item labels (`name`/`title`, `courseName`) are taken **only** from the current-state
projection that the existing tool would emit now, by exact key. If the item is not in that
projection (for example it dropped out after its cutoff, or the label is withheld by policy), the
item is shown with its type and structured fields only. Historical text is never emitted. No
hidden text can leak through a flag, a count or a severity.

## Academic severity (P2)

- Classification as **earlier/later** requires two known (non-null) dates of the same field of the
  same exactly identified item.
- Deadline fields (`dueUnix`, `cutoffUnix`, quiz `closesUnix`): earlier → `critical`,
  `reviewRequired: true`; later → `high`; `null → value` → `deadline_set` (high);
  `value → null` → `deadline_removed` (high), never a cancellation.
- Opening fields (`allowsSubmissionsFromUnix`, `opensUnix`): earlier/later → `high`, events named
  `opening_moved_earlier | opening_moved_later | opening_set | opening_removed`, so a summary never
  confuses an opening time with a deadline.
- Several changed fields on one item form **one** public item listing each field change; its
  severity is the maximum of the field severities and `reviewRequired` is true if any field
  requires it. Field changes inside the item are ordered by the fixed field order of the schema.
- Nothing is resolved automatically; the change is review material and the stored provider
  evidence of both observations is kept as it is. No cross-source linking; Calendar is excluded from v1. Cancellation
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
- Input bounds before JSON parse, counted across all scopes of one request: ≤ 8 scopes; the
  baseline search examines ≤ 64 candidate commits per scope (a bound on search work: running out
  is `baseline_search_limit`, not `baseline_missing`); ≤ 2 000 members per commit; ≤ 16 KiB per
  member payload; ≤ 8 MiB in total for member payloads, `cursor_json`, run and event metadata and
  the current-projection reads used for labels; exceeding any → that scope
  `unknown (read_budget_exceeded)`. Labels come from the same binding, read view and egress rules
  as the existing tool's answer, within the remaining budget. Output: ≤ 50 items, ordered critical → high → other, then
  observation time, then scope, type, key; `truncated: true`; exact totals are given only for fully
  computed scopes, and no overall total is claimed while any scope is incomplete. An incomplete comparison (`unknown`) is distinct from a truncated answer.
- Tests that pin the tool list (`academic-refresh-mcp-server.test.js:459`,
  `academic-refresh-mcp-conformance.test.js:1632`) are updated to the exact two names and both
  input schemas; both tools are exercised through the real HTTP path (bearer, Host, deadline,
  cancellation). With H1.2, the contract applies at the read adapter's input; the published-reader
  integration is tested once that reader exists.

## Determinism and replay

A pure function of (database or generation, binding, `now`, `window`). No durable state, no
cursor, no "since you last asked" (the server stays stateless). Equal inputs give an equal
canonical answer.

## Tests required before merge (updated evidence table)

| Fixture | Required result |
| --- | --- |
| Announcements over recent N (equal and different `per_forum_limit`); quiz/assignment past cutoff/close; course leaving the active set; malformed quiz response (missing array) | `present_only_in_current_observation` only where the course/forum is in both cursors and N is equal; never `no_longer_listed`; malformed members → scope `unknown`. |
| `migration_baseline` only; foreign-scope or corrupted baseline (member count, types, event ids); one commit; baseline older than the lag; future/equal times; search limit reached | Closed `unknown` reasons (`baseline_missing`, `baseline_too_old`, `baseline_invalid`, `baseline_search_limit`, `current_inconsistent`, `single_observation`, `commit_order_inconsistent`); equal times ordered by commit id deterministically. |
| A → B → A; failure between ends then fresh recovery; latest attempt failed; stale published generation | Net difference of the ends; intermediate failure does not void it; an unclosed latest failure forbids `no_date_changes` and gives a non-`current` `currency`. |
| Only a grade / instructions / attachment / provider status string changed; item now outside the current projection; label withheld by policy | No public item, count, flag or severity from forbidden fields; no historical text; structured-only item when no current label. |
| Earlier/later due, cutoff, close; `null`/`0` values; opening times | Earlier due/cutoff/close critical + `reviewRequired`; later high; `null ↔ value` high `deadline_set/removed`; nothing auto-resolved. |
| Both HTTP tool calls; unknown name; extra argument; non-enum window; omitted window; timeout; large synthetic history; output limit | Closed tool list; omitted = `"24h"`; bounded reads with `read_budget_exceeded` and `baseline_search_limit` distinct from `baseline_missing`; explicit truncation distinct from `unknown`; repeatable result for equal inputs; existing tool's schema unchanged. |
| A key recorded in an earlier commit, absent from the baseline, present in the current (recent N drop-out; empty legacy quiz commit) | `present_only_in_current_observation` with both observation times; no claim of first appearance; recent N shown for announcements. |
| New `failed` run with a real stale projection, then `skipped`/no-op, then a new complete commit (also via an H1.2 generation status) | Historical items with `latest_refresh_failed` and both times; empty delta after the unclosed failure → `unknown` (`latest_refresh_not_confirmed`); the downgrade lifts only with the new complete commit. |
| Zero paired items, fresh current, no positive items | `unknown` (`insufficient_pairs`); `no_date_changes` never used. |
| `attempted` run without `finished_at` (inside and beyond 30 min); `blocked` with `scope_locked` vs another code; equal `started_at` with different rowid order | `refresh_in_progress` / `latest_refresh_unknown`; `scope_locked` alone does not downgrade; contradictory orders → `run_order_inconsistent`. |
| Fresh current commit → `attempted` run without `finished_at` → later run `blocked` with `scope_locked`; empty delta (inside and beyond 30 min of the unfinished start) | The `scope_locked` run is skipped and the unfinished attempt stays the latest meaningful one: `currency: refresh_in_progress` / `latest_refresh_unknown`, `result: unknown` (`latest_refresh_not_confirmed`); `no_date_changes` is never returned. With a non-empty delta: historical items with both observation times, still no `no_date_changes`. |
| Member count and event bounds match, but the commit run belongs to another scope, a member event is foreign, missing or `removed`, or `payload_json` does not hash to `content_hash`; payload id ≠ entity key | Scope `unknown` (`baseline_invalid`/`current_invalid`); no date change, no "no date changes", no count from the bad row; an ordinary carry-forward member stays valid. |
| One item: `dueUnix` earlier and `cutoffUnix` later in the same pair | One item, two field changes in schema order, severity `critical`, `reviewRequired: true`; identical on a repeated request. |

## Out of scope ("подробности")

Item details need more data than v1 compares. Assignments already store a bounded
`instructionsPreview` and attachment names; a details tool for one item by key is a separate
design (egress of instruction text and attachment metadata needs its own review).
