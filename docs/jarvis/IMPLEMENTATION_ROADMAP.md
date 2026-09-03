# Jarvis v1 — Implementation Roadmap

Status: **Draft for approval**  
Strategy: additive vertical slices, shadow mode first, no big-bang rewrite.

## 1. Delivery principles

- Keep the working VU Moodle Connector narrow and read-only.
- Do not disrupt the configured 05:30 morning or 21:00 evening automation during architecture/early implementation.
- Establish source control, state, evidence and recovery before expanding autonomy.
- Each phase must produce an independently testable capability.
- Production writes remain disabled throughout v1 unless a later explicit policy decision authorizes one exact class.
- Use fixtures and read-only smoke tests; never use live Moodle for destructive testing.
- Update continuity and decision logs at every phase boundary.
- Treat the Windows installation and the Library ZIP as distinct until their hashes/versions are reconciled.

## 2. Phase overview

| Phase | Outcome | Relative size | Main dependency |
|---|---|---:|---|
| 0 | Evidence-backed baseline and Architecture v1 | M | Current pass |
| 1 | Reproducible, secure Jarvis Core foundation | L | Access to production source/Windows |
| 2 | Event journal, World State and connector contracts | L | Phase 1 |
| 3 | Academic vertical slice in shadow mode | L | Phase 2 |
| 4 | Time/energy feedback and forecast calibration | M | Phase 3 data |
| 5 | Obsidian Inbox and note processing | M–L | Vault access decision |
| 6 | Sleep, language, nutrition, calisthenics and reading modules | L, incremental | Shared planner/memory |
| 7 | Integrated World Awareness | M–L | Source registry and notification router |
| 8 | Maintenance, Evaluator and Jarvis Lab | L | Tests, metrics, Git and backups |
| 9 | True 24/7 topology and production hardening | L | Hosting decision |

`S/M/L` are relative engineering sizes, not promises of elapsed time. Calendar estimates should be made only after the real Windows repository and deployment environment are available.

## 3. Phase 0 — Audit and baseline

### Scope

- Inspect master prompt, Library archive, source, tests and exposed integrations.
- Separate claims from observed capabilities.
- Produce architecture, state map, memory model, autonomy policy, threat model, ADRs and roadmap.

### Completed in this pass

- Retrieved ZIP and verified internal version 0.1.12.
- Reproduced 45/45 tests and package validation.
- Measured test coverage.
- Ran point-in-time dependency audit.
- Probed live Moodle, Gmail, Calendar, Outlook and automation registry read-only.
- Recorded current limitations and architecture decisions.

### Remaining before implementation

- Locate or obtain the actual Windows working directory/repository.
- Compare its source hash with the audited ZIP.
- Identify how the live Moodle endpoint remains reachable.
- Observe at least one morning and evening automation execution.

### Acceptance criteria

- All required documents exist and pass the architecture self-review.
- No production data was mutated.
- Every current-state claim has a status and evidence/limitation.

### Rollback

Delete only the new architecture working directory if the user rejects it; no production rollback is necessary.

### User action

Approve/revise Architecture v1 and later provide access to the actual Windows project root when implementation begins.

## 4. Phase 1 — Reliability and security foundation

### Scope

1. Recover/import the current 0.1.12 source into a Git repository on the production development machine.
2. Tag the audited baseline and record archive/source hashes.
3. Add `docs/jarvis` ADRs and policies to the repository.
4. Create a new `jarvis-core` package beside, not inside, the Moodle adapter logic.
5. Add versioned non-secret configuration and OS secret references.
6. Add structured redacted logs, run IDs and safe-mode controls.
7. Add CI/local commands for test, check, audit and package reproducibility.
8. Harden Moodle API redirect handling, request-body/rate-limit behavior and remote-exposure tests before any remote deployment.

### Excluded

- No cross-domain planning yet.
- No external writes.
- No remote deployment.
- No autonomous Lab code changes.

### Tests

- baseline source reproduces 45 passing tests;
- archive/package version consistency;
- no secret fixtures or log leakage;
- unknown config fails closed;
- global safe mode prevents connector execution;
- Windows Node version/startup test;
- package from a clean checkout matches expected manifest and contains no `.env`.

### Acceptance criteria

- Clean reproducible checkout and documented startup on Windows.
- Secrets are absent from Git, test output and generated packages.
- Existing Moodle connector remains read-only and functionally equivalent.
- One command runs all local checks.
- Known-good baseline can be restored.

### Rollback

Run the tagged 0.1.12 baseline and preserve the original ZIP unchanged.

### User action

Provide/confirm the real project location and authorize any Git initialization or secret-store migration before it occurs.

## 5. Phase 2 — Event journal, World State and connector contracts

### Scope

- Implement SQLite schema/migrations for the minimal academic slice.
- Implement run, event, projection, checkpoint, evidence and notification records.
- Define TypeScript connector contracts.
- Wrap Moodle, Gmail and Calendar reads behind adapters.
- Implement capability snapshots that separate advertised from effective access.
- Implement scope-complete checkpoint commits, idempotency and duplicate-trigger locks.
- Implement deterministic freshness/conflict rules.
- Add database backup, integrity check and isolated restore command.

### Excluded

- No final LLM planner.
- No Obsidian writes.
- No World Awareness ranking.

### Tests

- migration up/down or forward-recovery policy;
- event replay creates the same projection;
- duplicate ingestion creates no duplicate state;
- partial source failure does not delete last-known entities;
- cursor advances only after scope completeness;
- advertised-but-denied grade function becomes unavailable;
- concurrent triggers respect run lock;
- encrypted/controlled backup and restore drill;
- DST fixtures for `Europe/Vilnius`.

### Acceptance criteria

- Two identical reads produce one logical state transition.
- A failed Moodle calendar leaves previous data stale, not empty.
- Database can be rebuilt from the event journal or restored from verified backup.
- Every current entity links to source evidence and freshness.

### Rollback

Stop Core and keep existing prompts/connector unchanged; restore pre-migration database snapshot.

## 6. Phase 3 — Academic vertical slice

### Scope

- Ingest active courses, assignments, quizzes, submission states, announcements, course changes and calendars.
- Add Gmail extraction for academic commitments with message IDs/evidence locators and minimal body retention.
- Reconcile Moodle, mail and four calendars.
- Build deterministic deadline/conflict engine.
- Produce a structured morning brief at 05:30 and evening feedback flow.
- Preserve explicit resit facts until their dates pass or the user confirms completion.
- Run in shadow mode alongside existing automations.

### Morning brief contract

- freshness/source health;
- urgent changes;
- today's schedule with locations;
- deadline/conflict list;
- one to three next actions;
- explicit uncertainty;
- no external writes.

### Tests

- recorded Moodle fixtures including current upcoming failure;
- `nopermissions` grade fixture;
- altered deadline and deleted-material scenarios;
- email prompt-injection fixture;
- recurrence/timezone/calendar conflict fixtures;
- delivery deduplication;
- deterministic fallback without LLM;
- output comparison against existing morning prompt for a shadow week.

### Acceptance criteria

- No important known academic event in the evaluation set is missed.
- Partial-source status is visible and no absence is fabricated.
- Output remains within the agreed compact format.
- Existing and new reports can be compared by run ID/evidence.
- At least one real morning and evening execution is observed before replacement.

### Rollback

Disable the new Core schedule and retain the existing automations.

### User action

Rate shadow reports and decide when the new Core may replace the old report prompts.

## 7. Phase 4 — Feedback, capacity and forecast calibration

### Scope

- Add `done`, `postponed`, `wrong`, `actual_minutes`, energy and reason feedback.
- Implement task-type duration ranges and protected-capacity rules.
- Add rolling estimator versions with bounded updates and minimum samples.
- Add plan versioning and carry-over rules.
- Integrate campus transition buffers and the two-minute shutdown checkpoint ideas from the existing backlog.

### Tests

- a single outlier does not rewrite estimates;
- actual time updates only the linked task class;
- hard constraints survive LLM ranking;
- plan remains feasible under fixed calendar load;
- explanation matches selected constraints;
- estimator version can be reverted.

### Acceptance criteria

- Every estimate shows a range/confidence, not false precision.
- Forecast/outcome pairs are queryable.
- Weekly calibration report distinguishes insufficient data.
- User correction overrides inferred state.

### Rollback

Freeze or revert estimator version; planning falls back to conservative defaults.

## 8. Phase 5 — Obsidian Inbox and note processing

### Preconditions

- User identifies the vault location/access method.
- A dedicated writable `Jarvis Inbox` and read-only canonical area are defined.
- Versioning/backup behavior is tested.

### Scope

- Preserve originals and hashes.
- Create course/language lesson records.
- Produce summary, unresolved questions, vocabulary and Anki candidates.
- Provide diff-based semantic merge proposal.
- Add no-spoiler boundary for reading notes.

### Tests

- source note is never overwritten;
- path traversal and symlink escape are blocked;
- malicious note content cannot change policy;
- repeated processing is idempotent;
- merge diff and rollback are exact;
- spoiler-boundary fixture excludes later material.

### Acceptance criteria

- Drafts are visibly marked and source-linked.
- Canonical note changes cannot occur without exact approval.
- Rollback restores the prior byte-identical version.

### Rollback

Disable writable Inbox adapter; retain generated drafts in isolated staging only.

## 9. Phase 6 — Personal-domain modules

Add modules one at a time; each uses shared tasks, forecasts, feedback and notification policy.

### 6.1. Sleep/routine first

- target 06:00 wake time;
- shutdown checkpoint;
- open-loop capture;
- no assumed alarm/sensor access;
- avoid overfilling the day.

### 6.2. Languages

- German practical level distinct from formal B1 course;
- Norwegian course materials and lesson inbox;
- vocabulary/Anki drafts;
- interference watchlist;
- no Lithuanian headline bonus in v1.

### 6.3. Nutrition

- weekly plan and Maxima price observations;
- pantry/manual intake updates;
- calorie-gap fallback;
- mass-gain and budget constraints;
- no ordering or medical claims.

### 6.4. Calisthenics/recovery

- training sessions and outcomes;
- fatigue/pain flags;
- plan adjustment proposals;
- stop conditions and no diagnosis.

### 6.5. Reading

- progress and re-entry cards;
- notes and reflection;
- strict no-spoiler boundary.

### Shared acceptance criteria

- Module cannot create independent notifications or conflicting task state.
- No inferred sensitive fact becomes a hard preference.
- User can disable/delete one domain without breaking the Core.
- Recommendations cite the state and assumptions they used.

## 10. Phase 7 — Integrated World Awareness

### Scope

- Build curated source registry for weather, official warnings, Kaunas, Lithuania, world news and events.
- Ingest normalized external signals with dates, geography, confidence and expiry.
- Deduplicate stories and corroborate material breaking claims where practical.
- Link weather, transport and events to existing calendar/plans.
- Add weekly 7–14 day event radar.
- Add quiet heartbeat logic using supported webhooks or at-most-hourly polling.

### Excluded

- No independent news product or separate memory.
- No automated ticket purchases/registration.
- No language-headline lesson.
- No storage of full articles by default.

### Tests

- stale article with recent retrieval date is rejected as fresh news;
- publication date and event date remain distinct;
- duplicate syndication merges but preserves sources;
- uncorroborated breaking claim is labelled;
- official warning outranks commentary;
- cancelled event invalidates recommendation;
- prompt injection in event description cannot create an action;
- brief stays within item/time budget;
- quiet-hour escalation works only for approved classes.

### Acceptance criteria

- Morning output includes only useful external context tied to the user's day.
- Every item has provenance and freshness.
- Notification noise is measurable and rate-limited.
- World Awareness uses the same event journal, planner and router as Moodle and Calendar.

### Rollback

Disable external-source adapters; Core and academic planning continue.

## 11. Phase 8 — Maintenance, Evaluator and Jarvis Lab

### Preconditions

- Git repository and known-good release tags;
- deterministic full test command;
- sanitized regression fixtures;
- observed baseline metrics;
- verified backup/restore;
- explicit Lab resource limits.

### Scope

- nightly maintenance and source-freshness checks;
- forecast/alert evaluation;
- error clustering;
- one approved backlog item per Lab run;
- isolated feature branch/worktree;
- test/security/diff comparison;
- change report and rollback plan;
- manual promotion gate.

### Tests

- Lab cannot read production secret values;
- policy files and promotion code are read-only to Lab identity;
- failed test prevents promotion;
- capability loss becomes `blocked` rather than fake success;
- resource budget terminates runaway work;
- malicious fixture cannot escape workspace;
- report differentiates proposal, local modification, tested artifact and deployment.

### Acceptance criteria

- Night run produces either a verified maintenance report, a tested proposal, or an honest blocked result.
- No production file changes without promotion.
- One-command rollback to prior release is tested.
- User can disable Lab independently.

### Rollback

Disable Lab scheduler and discard its worktree/branch; production remains on known-good release.

## 12. Phase 9 — True 24/7 and production hardening

### Decision gate

Choose laptop, home server or explicitly approved external/hybrid hosting. Do not migrate secrets before this decision and a separate review.

### Scope

- supervised service manager;
- restart/backoff and missed-run catch-up;
- endpoint/TLS/network hardening;
- monitoring and storage limits;
- credential rotation runbook;
- restore and disaster-recovery drill;
- webhook validation where used;
- end-to-end DST and outage exercises;
- documentation of what survives laptop off, internet loss and provider outage.

### Acceptance criteria

- Availability claims match observed tests.
- 05:30 workflow runs across a controlled sleep/offline scenario or is explicitly marked unavailable.
- Critical source outage produces degraded output, not silence or fabrication.
- Safe mode and credential revocation drill succeed.
- Recovery from known-good backup/release is observed.

### Rollback

Return to local supervised mode; revoke remote credentials/copies through a user-controlled procedure.

## 13. Cross-phase test strategy

| Test layer | Purpose |
|---|---|
| Unit | Normalizers, policies, freshness, scoring, estimates |
| Schema/property | Malformed provider/LLM input and invariants |
| Contract | Adapter behavior and capability discovery |
| Fixture integration | Multi-source reconciliation without live mutations |
| Live read-only smoke | Connection and effective permission checks |
| Security regression | Injection, secrets, path traversal, replay, denial defaults |
| State replay | Journal determinism and migration compatibility |
| Backup/restore | Actual isolated recovery |
| Shadow E2E | Compare old and new briefs on real days |
| Human acceptance | Relevance, clarity, notification noise and plan usefulness |

## 14. Metrics before SLOs

Collect baseline for:

- missed material changes/deadlines;
- false urgent alerts;
- duplicate events/notifications;
- source freshness and failure rate;
- morning workflow completion/delivery latency;
- task duration forecast error;
- accepted/corrected/rejected recommendations;
- brief length and reading time;
- backup/restore success;
- regressions per promoted change.

Set numeric SLOs only after an observed shadow period. The safety target of zero unauthorized writes applies immediately.

## 15. Immediate next implementation action after approval

Do not start with World Awareness or self-improvement code. Start by reconciling the real Windows source with the audited 0.1.12 ZIP, placing it under Git, reproducing the baseline tests, and creating the smallest `automation_run + observation_event + source_checkpoint` SQLite slice around one Moodle read. That slice establishes the foundation every later feature needs.

