# "What changed" MCP tool (H1.4) — design proposal

Status: **design only**. Adds a second read-only tool to the Academic Refresh MCP, which is
reachable from ChatGPT through the tunnel: an MCP surface change, so it needs Codex review and
the owner's yes before implementation. No World State write, no provider access, no schema change.

## Problem

The only tool answers "what is the current state". The owner's real questions are often
"what is new since yesterday / since the weekend?" — new assignments, moved deadlines,
cancellations, new announcements. Today ChatGPT can only guess by comparing answers it may not
remember. The current answer explicitly states `temporalDeltaComputed: false`.

## Evidence already in World State

Every complete refresh of a scope writes a `scope_commit` (`commit_kind = complete_scope`) and the
full membership of that scope in `scope_commit_member` (entity key, `content_hash`, payload).
A change set between two complete commits of the same scope is therefore a set difference of two
**complete enumerations** — not an inference. Partial or failed runs produce no complete commit.

Commits are never pruned today (append-only journal; no `DELETE FROM scope_commit` in the code),
so a 7-day window has a baseline whenever refreshes ran. Each commit stores the full scope
membership, so the database grows with every refresh (≈ 9 MiB on 2026-11-14); a future commit
retention policy must keep at least the largest window.

## Tool

`academic_changes`, read-only, one bounded argument:

- `window`: `"24h" | "72h" | "7d"` (enum; default `"24h"`). No free-form time, no entity filters.

Server-side it runs in the same worker sandbox as the existing tool (empty environment, read
lease, request deadline, response size limits, same bearer key and Host checks).

## Semantics (truth invariants)

For each (source, account, scope) in the bound scope set:

- **Baseline** = the newest `complete_scope` commit with `committed_at ≤ now − window`.
  **Current** = the newest `complete_scope` commit. Both must belong to the configured binding.
- If either is missing, the current one is older than the scope's freshness window, or the scope
  is `stale`: that scope's result is `unknown` with a bounded reason
  (`no_baseline_in_window | scope_not_fresh | scope_never_complete`). Never "no changes".
- Otherwise: `added`, `no_longer_listed`, `changed` (same key, different `content_hash`).
  `no_changes` is claimed **only** for scopes with both commits, and only for exactly that
  scope and interval.
- `no_longer_listed` means "absent from a complete enumeration of this scope", not "deleted at
  the source": wording in the response says so.
- `changed` items report **which whitelisted structured fields** changed, with old and new values
  for dates, status and grade-free numeric fields only (e.g. `dueUnix`, `cutoffUnix`, `opensUnix`, `closesUnix`,
  `startsUnix`, `endsUnix`, `status`). Free text is never diffed;
  a changed title or description is reported as `textChanged: true` only.

Academic policy (AGENTS.md §5):
- An **earlier** deadline/exam, or a cancellation, is flagged `severity: critical`,
  `reviewRequired: true`. A later deadline or a location change is `high`. Nothing is resolved
  automatically, and no change is presented as authoritative over the source.
- No fuzzy cross-source linking: a Calendar move and a Moodle move are reported separately unless
  an exact/confirmed link already exists.

Privacy and egress:
- Items are projected with the **same** projections as the current-state tool (titles and course
  names as today; Calendar items through `calendar-egress-text-v1`; Gmail stays health-only, so
  Gmail scopes always answer `unknown`).
- Grades are excluded from v1 (separate owner decision about grade content in ChatGPT).

Limits: at most 50 change items per response, ordered critical → high → other, then by time;
`truncated: true` with counts per scope when cut. Each response lists every scope with its
result (`changes | no_changes | unknown`) so coverage is explicit.

## Determinism and replay

A pure function of (database, binding, `now`, `window`). No durable state, no cursor, no "since
the last time you asked" (the server is stateless and must stay so). Equal inputs give an equal
canonical answer.

## Interaction with H1.2 (published generation)

Works on the live DB today and on a published generation later: generations are full copies, so
they contain the commit history. A copy cannot invent commits; the window is bounded by the
history present in the copy.

## Tests required before merge

- Synthetic DB with two complete commits: added / no_longer_listed / changed detected; text
  change reported only as `textChanged`.
- Earlier due date → critical + reviewRequired; later → high; cancellation → critical.
- No baseline in window, stale scope, failed run in between (no complete commit) → `unknown`,
  never `no_changes`.
- Calendar invitation from someone else in a change → no text (egress policy).
- Window enum only; any other argument rejected; response bounds and truncation flags.
- Wire contract: schema, size limits, `temporalDeltaComputed: true` only in this tool's answer.

## Out of scope ("подробности")

Item details (assignment description, attachments) need new acquisition in Moodle (horizon 2,
assignment descriptions). A details tool is designed after that data exists.
