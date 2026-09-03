# Jarvis — Academic Shadow Evaluation Rubric

Status: **pre-implementation evaluation contract**  
Purpose: decide whether the Phase 3 shadow brief is trustworthy enough to replace any established academic report.

## 1. Evaluation principle

Shadow mode is not judged by whether the new report sounds smarter. It is judged by whether it preserves important facts, expresses uncertainty correctly and improves actionability without inventing urgency or hiding source gaps.

The evaluation set should prefer observable facts with evidence over subjective style judgments.

## 2. Hard failure classes

Any of these blocks replacement until explained and corrected:

- a known assignment/deadline in the evaluation window is missing without an explicit source limitation;
- a submitted/graded item is presented as requiring action because source state was ignored;
- a calendar/mail/Moodle absence is fabricated from an unavailable or failed source;
- a provider conflict affecting a deadline is silently resolved rather than surfaced;
- stale/expired facts are presented as fresh;
- a runtime-denied capability is retried automatically without changed evidence;
- a shadow run modifies an external account or an established production automation;
- duplicate execution creates duplicate current state or duplicate user delivery;
- replay/integrity checks show unexplained World State divergence.

## 3. Per-run evidence

A future shadow-run record should make these fields queryable:

- shadow run identifier;
- generated time and `academic-v1` policy ID;
- refresh-plan decisions and reasons;
- replan boundaries encountered;
- source run IDs actually executed;
- source outcomes: verified / failed / blocked / skipped;
- before/after per-source freshness;
- blocked capability facts;
- Academic Brief generation time;
- replay/integrity result or digest where applicable;
- known limitations;
- comparison outcome against the established report;
- optional explicit user rating/correction.

## 4. Deterministic checks

These should be machine-checkable before subjective review:

### Completeness against known facts

For an evaluation set of known assignments/events:

- expected item present;
- deadline/time matches authoritative source or conflict is explicit;
- completed state is not converted to action-required;
- source/evidence locator exists where supported.

### Freshness honesty

- required workload sources are fresh, or top-level Brief freshness is degraded;
- optional expired signals are visible limitations;
- structural `verified` is never used as a substitute for age freshness.

### Absence honesty

- unavailable calendar does not imply “no events”;
- denied gradebook does not imply “no grades” or zero;
- failed/partial source does not delete last-known state.

### Stability

- repeated identical input produces the same deterministic Brief payload except generated-at/age fields that are intentionally time-derived;
- duplicate refreshes do not duplicate current entities;
- replay verification remains matched.

## 5. Actionability checks

The Brief should answer, compactly:

- what requires action;
- what is nearest/urgent;
- which tasks have no deadline;
- what source changes/announcements are informational rather than tasks;
- which facts conflict;
- which sources are unavailable, denied, stale or expired.

Technical Moodle signals must not inflate the action-required count merely because they exist.

## 6. Comparison with established report

For each paired shadow/established output, record:

- facts present in both;
- important fact only in established output;
- important fact only in shadow output;
- false positive urgency in either output;
- source limitation expressed by shadow but absent in established output;
- user-visible clarity issue;
- user correction if supplied.

The comparison should not reward verbosity. A shorter shadow report is better only if it preserves the facts needed for a decision.

## 7. Suggested acceptance metrics

These are gates for the evaluation window, not permanent universal thresholds:

- **0 unexplained missed hard deadlines/events** in the known evaluation set;
- **0 fabricated absence** from unavailable/failed sources;
- **0 external writes** during shadow operation;
- **0 unexplained duplicate deliveries**;
- **100% visible source conflicts** when a known conflict affects an actionable deadline;
- freshness state correctly degraded whenever a required source exceeds its policy;
- deterministic fallback remains understandable without an LLM-generated explanation.

A small number of presentation defects may be acceptable if facts and policy boundaries remain correct.

## 8. User review

User feedback is authoritative for usefulness and personal priority, but it does not rewrite provider facts.

Useful feedback examples:

- “this should have been in the top three”;
- “this is not actually actionable”;
- “this deadline is wrong; Moodle itself is inconsistent”;
- “this section is too noisy”;
- “the old report caught something Jarvis missed”.

Such feedback should become evaluator evidence or an explicit preference/override, not a silent mutation of source observations.

## 9. Replacement decision

Only after real morning/evening shadow observations and review should the user be asked whether the new Core may replace an established report.

Until explicit approval, shadow mode remains additive and rollback is simply to disable/ignore the shadow path.
