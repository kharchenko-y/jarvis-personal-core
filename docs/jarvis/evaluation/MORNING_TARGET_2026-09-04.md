# Morning Shadow evaluation target — 2026-09-04

Status: **real user-observed target, not yet a replacement acceptance proof**

This target was derived from the morning report observed on 2026-09-04. It records behavioral requirements rather than copying full email bodies or credentials.

## Target behavior already representable by current Core

1. **Unknown is not empty.**
   - If Moodle refresh fails, the report must not say there are no new assignments/submissions/changes.
   - Last-known facts may remain visible, but the source must be marked stale/expired/unknown with an explicit limitation.

2. **Schedule is separate from workload.**
   - Timetable/calendar occurrences do not increment Moodle `actionRequired`.
   - Academic deadlines are not automatically converted into busy-time blocks.

3. **Reference calendars are not busy calendars by default.**
   - Events from a deadline-like calendar remain visible as reference facts.
   - A zero-duration deadline/reference occurrence is a point-in-time signal, never a busy interval.
   - An event such as `Participation` from a deadline/reference calendar must not create a schedule conflict until its planning role is established.

4. **Calendar conflicts require real blocking overlap.**
   - Only schedule-role, blocking, non-declined, non-cancelled, positive-duration timed occurrences may create busy conflicts.

5. **Source conflicts remain explicit.**
   - A provider-title vs structured-deadline disagreement must remain surfaced rather than silently reconciled.

6. **Freshness remains source-specific.**
   - Academic workload freshness and Calendar freshness are reported independently.
   - Calendar degradation must not rewrite otherwise verified Moodle workload facts.

## Target behavior intentionally not claimed yet

These are real requirements exposed by the observed morning report, but they do not yet have a verified local Core source/model and therefore must remain explicit Phase 3 debt.

### Manual commitments

The report preserved known obligations that were absent from visible calendars, including resit/exam commitments. Jarvis Core still needs a local, provenance-bearing manual commitment source before it can reproduce this reliably.

Required future behavior:
- a manually confirmed obligation survives absence from Moodle/Google Calendar;
- it has source/provenance and verification timestamp;
- provider absence never silently deletes it;
- it may appear in `Next actions` or schedule/reference output according to its type.

### Gmail notices

The report included account/security notices and an administrative password-expiry notice. Current Gmail work only has a fixture academic-commitment normalizer; no live Gmail ingestion exists.

Required future behavior:
- security/account notices are a separate category from academic urgency;
- multiple emails from one setup session can be reconciled into one account-change cluster without deleting source evidence;
- content from email can never override Jarvis policy or authorize writes;
- full email bodies are not retained merely to render a notice.

### Voluntary-event classification

A university event was correctly presented as optional rather than mandatory.

Required future behavior:
- event obligation state is explicit (`required`, `optional`, `unknown`), not inferred from calendar presence alone;
- optional events never increment academic action-required work;
- uncertainty remains visible if obligation status cannot be established.

### Explainable daily priorities

The report selected three actions for the day. Current deterministic Morning Shadow only selects the already ordered academic action queue; it does not yet explain personal study priority.

Required future behavior:
- priority is derived from explicit factors (deadline proximity, manually confirmed exam date, workload size, user study policy, source freshness);
- the report can state why an item ranked above another;
- no LLM-only free-form priority can silently override deterministic obligations.

## Replacement evaluation gates derived from this target

A future candidate Morning Shadow should be checked for:

- no known required action silently missing;
- no reference/deadline-calendar event presented as busy solely because it has a duration;
- no fabricated `no events` / `no assignments` after failed or unavailable reads;
- manual commitments preserved independently of provider calendars;
- optional events not promoted to obligations;
- source conflicts and coverage limitations visible;
- security/admin notices separated from academic action counts;
- top actions explainable from deterministic evidence;
- external writes and automation replacement remain unauthorized during shadow evaluation.
