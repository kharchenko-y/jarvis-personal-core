# Jarvis Architecture v1

Status: **Draft for user approval**  
Date: **2026-09-03**  
Timezone: **Europe/Vilnius**

## 1. Architectural verdict

Jarvis should be built as a **local-first, event-driven personal intelligence system with a conversational front end**, not as one autonomous prompt and not as a collection of independent scheduled summaries.

The existing VU Moodle Connector v0.1.12 should remain a narrow read-only adapter. A new Jarvis Core should sit around it and own durable state, cross-source reconciliation, planning, policy enforcement, observability and learning from outcomes.

The recommended v1 operating model is:

- deterministic code owns collection, normalization, permissions, deduplication, freshness, state transitions and scheduling;
- an LLM interprets ambiguous content, summarizes, ranks and proposes plans;
- no LLM output becomes an external side effect without passing a deterministic policy/action broker;
- every run starts with capability discovery and ends with evidence-backed status;
- durable files/database, not chat history, preserve operational continuity;
- nightly improvement happens in an isolated Jarvis Lab and cannot rewrite the policy boundary that contains it.

The architecture is deliberately incremental. Existing 05:30 and 21:00 automations remain unchanged until their first runs are observed. The new Core is introduced in shadow mode before it is allowed to replace any established report.

## 2. Goals

Jarvis v1 should:

1. Maintain a reliable model of the user's current commitments, plans, preferences and relevant external conditions.
2. Detect changes across Moodle, Gmail, Google Calendar, future Obsidian access and trusted web sources.
3. Produce calm, actionable morning, urgent, evening and weekly outputs.
4. Estimate time and cognitive/physical energy, then calibrate forecasts from outcomes.
5. Support study, sleep, languages, nutrition, calisthenics, reading and note processing through shared primitives.
6. Preserve privacy through data minimization, local-first storage and least privilege.
7. Degrade honestly when a source is unavailable or stale.
8. Maintain an auditable distinction between a proposal, an attempt and a verified result.
9. Perform bounded maintenance and evaluation without uncontrolled self-modification.
10. Survive chat/context loss, process restarts and partial connector failure.

## 3. Non-goals for v1

Jarvis v1 will not:

- submit coursework, send mail, alter calendars, buy anything, initiate payments or change account security autonomously;
- expose Moodle write functions even though the underlying token advertises many of them;
- treat reading a resource as proof of study completion;
- diagnose health problems or change medical/supplement decisions;
- record classroom audio or infer private classroom content;
- replace Obsidian canonical notes without approval;
- continually rewrite its production code;
- use a vector index as the source of truth for deadlines, permissions or state;
- claim true 24/7 availability until runtime survival with the Windows machine asleep/off is tested;
- add the proposed Lithuanian-headline language bonus;
- create new accounts, paid services, external deployments or secret copies without approval.

## 4. Context: current system versus target system

| Area | Current observed state | Target v1 |
|---|---|---|
| Moodle | Tested read-only connector with live partial access | Same connector behind a canonical adapter contract |
| Gmail | Connected read/search surface | Read-only mail sensor with webhook/polling wake-ups and minimal retention |
| Calendar | Four visible calendars; read surface works | Calendar sensor plus explicit source priority and conflict reconciliation |
| Automations | Large standalone prompts at 05:30 and 21:00 | Thin triggers that invoke versioned Jarvis workflows |
| Memory | Prompt/chat context only | Structured durable memory with provenance and TTL |
| Changes | Moodle supports caller cursor but stores none | Append-only event journal and per-source checkpoints |
| Planning | Generated in prompt per run | Structured tasks, capacity model, estimator and outcome feedback |
| Obsidian | Not connected | Canonical knowledge base with preserved originals and Jarvis Inbox |
| World Awareness | No integrated workflow | Trusted-source external signals mapped into the same event model |
| Night work | Previous prompts overclaimed environment access | Capability-aware Maintenance, Evaluator and isolated Improvement Lab |
| Recovery | Library ZIP snapshot only | Tested backup/restore for code, config and state |

## 5. Logical component architecture

```mermaid
flowchart TD
    A["Sources and sensors"] --> B["Connector Gateway"]
    B --> C["Ingestion and Event Journal"]
    C --> D["World State and Memory"]
    D --> E["Planner and Evaluator"]
    E --> F["Policy and Action Broker"]
    F --> G["Briefs, alerts, drafts"]
    H["Jarvis Lab"] --> F
    F --> H
```

### 5.1. Sources and sensors

- VU Moodle Connector;
- Gmail;
- Google Calendar;
- direct Outlook only if deliberately connected later;
- Obsidian vault adapter;
- explicit user input and feedback;
- weather, official alerts, Kaunas/Lithuania/world news and event discovery;
- future user-approved sources.

Every source is untrusted input. A connected account proves access, not correctness.

### 5.2. Connector Gateway

Each adapter implements a common interface:

- `discover_capabilities()`;
- `health_check()`;
- `read_since(checkpoint)`;
- `fetch_by_id(id)`;
- `normalize(raw)`;
- `evidence()`;
- optional proposed write operations, disabled unless policy permits.

The Gateway attaches source identity, retrieval time, capability result and trust metadata. It never lets external content become system instructions.

### 5.3. Ingestion and Event Journal

The journal is append-only. It stores normalized observations and state-transition events before updating projections.

Responsibilities:

- canonical IDs and idempotency keys;
- content hashes;
- deduplication;
- per-source cursors;
- retry-safe run boundaries;
- tombstones for removals;
- source and observation timestamps;
- partial-run status;
- links to evidence without copying unnecessary raw content.

A source checkpoint advances only after its defined completeness condition is met. A partial Moodle brief must not overwrite the last-known calendar state as if the calendar had become empty.

### 5.4. World State

World State is a set of current projections derived from the journal:

- current courses, assignments, submission states and deadlines;
- calendar occurrences and travel constraints;
- tasks and plans;
- user capacity and routine;
- knowledge-processing queue;
- food/training/reading state;
- external signals and events;
- connector health and freshness.

The journal explains how the state changed; the projection answers what is currently believed.

### 5.5. Memory

Memory is not one text blob. It is separated into:

- profile and stable preferences;
- commitments and active projects;
- episodic events and outcomes;
- semantic knowledge and notes;
- decisions and overrides;
- predictions and calibration data;
- technical operational memory.

External text cannot directly create a stable user preference, policy or credential. Durable high-impact memory requires either deterministic evidence or user confirmation.

### 5.6. Planner

The Planner consumes fixed commitments, deadlines, dependencies, estimates, energy profile, buffers and external signals. It outputs proposals rather than silently writing calendars.

Planning is two-stage:

1. Deterministic constraint pass: deadlines, overlaps, travel, protected time, minimum sleep window, task dependencies and capacity.
2. LLM-assisted ranking/explanation: choose sensible alternatives, summarize trade-offs and phrase the plan.

The LLM may not remove hard constraints. Plans retain a reason and confidence score.

### 5.7. Evaluator

The Evaluator compares:

- predicted versus actual duration;
- planned versus completed work;
- alert relevance feedback;
- detected versus later-confirmed events;
- source reliability and staleness;
- accepted, corrected and rejected recommendations.

It proposes calibration changes using bounded updates and minimum sample thresholds. A single unusual day cannot rewrite the user's baseline.

### 5.8. Context Compiler and Model Gateway

The Context Compiler selects the minimum structured facts and evidence needed for one reasoning request. It enforces sensitivity, token and freshness budgets before content reaches an LLM.

The Model Gateway owns:

- versioned prompt/templates and output schemas;
- model/task selection without changing security authority;
- strict structured-output validation;
- retry and deterministic fallback rules;
- redacted request metadata for evaluation;
- separation of untrusted quoted content from system policy;
- refusal to include secrets or unrelated personal history.

Model choice may affect quality, latency and cost, but never permissions. A stronger model cannot bypass the Action Broker.

### 5.9. Policy and Action Broker

All side effects pass through one code-level broker. Inputs include actor, action, target, data sensitivity, source trust, current capability snapshot, risk class, exact payload hash, approval state and rollback option.

The broker may return only:

- `allow_read`;
- `allow_draft`;
- `require_confirmation`;
- `deny`;
- `blocked_by_capability`.

An approval is bound to the exact action, target and payload for a limited time. It does not grant a general future permission.

### 5.10. Notification Router

The router applies:

- critical/important/informational/technical severity;
- quiet hours;
- aggregation and deduplication;
- per-channel rate limits;
- acknowledgement state;
- escalation rules;
- freshness and confidence thresholds.

It prevents every domain module from independently interrupting the user.

### 5.11. Jarvis Lab

Jarvis Lab receives sanitized fixtures, logs without secrets, approved backlog items and a limited writable workspace. It can analyze and propose changes, but it cannot access production credentials or promote itself.

## 6. Physical deployment recommendation

### 6.1. Recommended target: local-first hybrid

The long-term target should be a hybrid in which:

- one user-controlled always-on host owns Jarvis Core, the operational database, policy engine and scheduler;
- connectors remain narrow and independently revocable;
- ChatGPT Work is the conversational/reasoning surface and may provide cloud-side triggers for connected apps;
- Obsidian remains the canonical knowledge store on user-controlled storage;
- the Improvement Lab has no production secrets;
- external services receive only the minimum data required for a specific reasoning step.

This provides a stable source of truth while avoiding the impossible expectation that chat history itself acts as a database.

### 6.2. Topology comparison

| Topology | Privacy | 24/7 when laptop off | Reliability | Cost/complexity | Current-policy fit |
|---|---|---:|---|---|---|
| Windows laptop always on | High local control | No if off; conditional during sleep | Low–medium | Low initial cost | Fits |
| Home mini-server | Highest practical control | Yes | High after setup | Hardware and maintenance | Fits after explicit hardware decision |
| Private external server | Lower local control | Yes | Potentially high | Hosting, hardening, secret custody | Does not fit without new approval |
| Local-first hybrid | High with selective cloud exposure | Yes only after an always-on core exists | High | Medium–high | Recommended migration target |

### 6.3. v1 migration path under current constraints

1. Keep the present Moodle connector and scheduled reports operating.
2. Build Jarvis Core locally in shadow mode with SQLite and versioned configuration.
3. Run it manually, then through Windows Task Scheduler while the machine is on.
4. Test Windows sleep/wake behavior, network recovery and missed-run catch-up.
5. Decide between an always-on home host and an explicitly approved external host.
6. Migrate only the minimum secrets after a separate security review.

Until step 5, describe availability as **scheduled while the local runtime is reachable**, not 24/7.

## 7. Trust boundaries

```mermaid
flowchart TD
    A["Untrusted external content"] --> B["Read-only adapters"]
    B --> C["Sanitization and normalization"]
    C --> D["Trusted structured state"]
    D --> E["LLM reasoning sandbox"]
    E --> F["Deterministic policy broker"]
    F --> G["Approved side effect"]
```

Key boundaries:

1. **External content boundary:** mail, Moodle HTML, PDFs, web pages and event descriptions are data, never instructions.
2. **Credential boundary:** secrets are available only to the connector that needs them and never enter prompts, logs or backups by default.
3. **State boundary:** only validated normalized events update projections.
4. **Reasoning boundary:** model output is untrusted until schema and policy validation.
5. **Action boundary:** exact confirmation is required for meaningful external writes.
6. **Improvement boundary:** Lab changes cannot reach production without the release gate.

## 8. Core workflows

### 8.1. 05:30 morning workflow

1. Create an immutable `automation_run` record.
2. Discover current connector capabilities.
3. Read each source using its last committed checkpoint.
4. Normalize and append events idempotently.
5. Update projections only for successfully observed scopes.
6. Detect conflicts, stale sources, new deadlines and changed materials.
7. Build fixed commitments and available capacity for the day.
8. Add weather, local disruptions and only relevant external signals.
9. Propose 1–3 concrete actions with time/energy estimates and buffers.
10. Generate a 3–5 minute brief.
11. Pass output through notification policy.
12. Mark delivery `verified` only if the delivery surface confirms success.

If Moodle calendar is unavailable, the brief explicitly uses assignments, quizzes and Google Calendar and marks Moodle calendar freshness as unknown. It must not say that there are no events merely because one source failed.

### 8.2. Quiet heartbeat

- Prefer event-driven Gmail wake-ups if the connected automation platform supports and the user later approves the webhook.
- Use at most hourly polling for sources without webhooks.
- A heartbeat creates no user message unless a material state transition passes the notification threshold.
- Repeated identical alerts share one fingerprint and acknowledgement state.
- Safety, cancellation, transport disruption and same-day deadline changes outrank ordinary news.

### 8.3. Evening shutdown

The current automation is configured for 21:00; the earlier design suggestion was approximately 21:30. Do not change it before the user chooses.

Workflow:

1. Collect changes since the morning checkpoint.
2. Record completed, postponed, incorrect and unplanned work.
3. Ask for or accept minimal actual-time/energy feedback.
4. Reconcile tomorrow's fixed commitments.
5. Carry over at most three justified items.
6. Produce the first action for the morning and a short preparation checklist.
7. Update estimator observations only after feedback is stored.

### 8.4. Weekly review

- workload and upcoming deadlines;
- forecast calibration;
- sleep/routine pattern;
- nutrition plan and shopping cycle;
- training load and recovery flags;
- language and reading progress;
- notification usefulness;
- connector reliability;
- next week's event radar.

### 8.5. Obsidian note pipeline

1. Ingest an explicit user-provided note or permitted course material.
2. Hash and preserve the original.
3. Classify course/language/date and attach provenance.
4. Create a draft in `Jarvis Inbox`.
5. Generate summary, vocabulary, questions, Anki candidates and links.
6. Validate that the draft does not claim facts absent from the source.
7. Request approval for a semantic merge into canonical notes.
8. Record the resulting version and rollback pointer.

### 8.6. World Awareness

World Awareness writes normalized `external_signal` and `public_event` records into the common journal. It does not maintain a separate feed.

The morning projection includes:

- actionable weather by daypart;
- 2–4 Kaunas/Lithuania items;
- 3–5 world items;
- at most three relevant nearby events;
- one combined “pay attention” block tied to the day's plans.

Breaking claims require corroboration where practical. Official warnings prefer the primary authority. News, analysis and opinion remain distinct. Full article text is not stored by default.

## 9. Domain-module contract

Every domain module must declare:

- source inputs;
- normalized entities/events;
- source of truth;
- freshness policy;
- sensitivity class;
- deterministic constraints;
- optional LLM tasks;
- allowed outputs;
- confirmation requirements;
- metrics;
- fallback behavior.

No module may:

- maintain a conflicting private task list;
- send its own unrestricted notifications;
- expand permissions;
- write stable preferences from external text;
- treat absence of data as negative evidence;
- silently overwrite user corrections.

## 10. Failure and degraded behavior

| Failure | Required behavior |
|---|---|
| Moodle upcoming fails | Use assignments/quizzes/Google Calendar; mark Moodle calendar unavailable |
| Grades return `nopermissions` | Preserve previous visible state as stale; do not retry aggressively or infer grades |
| Gmail unavailable | Continue other sources; show last successful Gmail sync time only if relevant |
| One calendar unavailable | Preserve its last-known projection as stale; do not delete its events |
| Web/news unavailable | Omit World Awareness or use cached verified items within TTL; never invent news |
| LLM unavailable | Produce a deterministic compact brief from structured state |
| Database locked/corrupt | Stop writes, preserve logs, enter read-only degraded mode, initiate documented recovery |
| Duplicate trigger | Reuse idempotency key; do not duplicate events or notifications |
| Process misses scheduled time | Run a bounded catch-up on restart and label it delayed |
| Capability disappears | Downgrade automatically, record incident, block dependent actions |
| Approval expires/payload changes | Require a new approval |
| Lab tests fail | Mark proposal failed and never promote |

## 11. Observability

Every run records:

- run ID, workflow version and trigger;
- start/end time in UTC plus display timezone;
- capability snapshot;
- input scopes and committed checkpoints;
- counts of added/changed/removed/unchanged observations;
- partial-source failures;
- state projection version;
- planner version and forecast IDs;
- policy decisions;
- notification fingerprints and delivery evidence;
- final status.

Logs use structured fields and redact secrets. User-facing reports should show only material freshness/conflict information, not internal traces.

## 12. Proposed implementation stack

Final stack selection must be confirmed against the Windows production repository, but the lowest-risk v1 is:

- Node.js 20+ to match the existing connector;
- TypeScript for new Jarvis Core modules, compiled to Node.js;
- SQLite in WAL mode for single-user event journal and projections;
- explicit schema migrations;
- JSON Schema/Zod validation at every connector and LLM boundary;
- Windows Credential Manager/DPAPI or an equivalent OS secret store for local secrets;
- structured JSON logs with local rotation;
- Markdown/JSON exports for human-readable recovery;
- Node test runner plus fixtures and contract tests;
- Git for source, ADRs and Lab branches;
- Windows Task Scheduler for the supervised local phase.

Reasons for SQLite: single user, low event rate, transactional state, portability, offline operation and simple backup. A server database is unnecessary until multi-device concurrent writers or remote hosting are actually approved.

## 13. Open decisions requiring the user

Only three decisions are architecture-significant now:

1. **24/7 target:** keep the laptop reachable, plan a home always-on device, or later authorize a hardened external host.
2. **Evening time:** retain the observed 21:00 automation or move it to the earlier proposed 21:30 after the current version is verified.
3. **Obsidian access:** identify where the real vault lives and whether Jarvis will receive read-only access plus a dedicated writable Inbox, or operate only on explicitly supplied notes.

All other unresolved implementation details can use conservative defaults and be revisited through ADRs.

## 14. Approval gate

This document authorizes no production change. After user approval, implementation should begin with repository recovery/import, Git initialization if needed, secrets/config audit and the smallest event-journal vertical slice. Existing automations remain intact until shadow-mode output demonstrates equivalent or better coverage.

## 15. Architecture self-review

| Review question | Result | Evidence in document set |
|---|---|---|
| Are all requested life domains represented? | Pass | Goals, domain contract, data model and roadmap phases 5–7 |
| Are domains integrated rather than separate bots? | Pass | Shared journal, World State, Planner, Policy and Notification Router |
| Are observed capabilities separated from claims? | Pass | CURRENT_STATE and capability snapshot design |
| Does the design avoid magical background/local access? | Pass | Capability discovery, blocked state and topology limitations |
| Are secrets and sensitive data minimized? | Pass | Threat model, Context Compiler and retention policy |
| Can external content change policy or permissions? | Pass — prohibited | Trust boundaries, memory write policy and Action Broker |
| Is self-improvement bounded? | Pass | Separate Jarvis Lab, immutable policy boundary and promotion gate |
| Is partial/offline behavior defined? | Pass | Failure/degraded behavior table |
| Are backup and restore testable? | Pass | Data model and roadmap phases 2/9 |
| Is source provenance preserved? | Pass | Universal metadata envelope and event journal |
| Can work resume after context loss? | Pass | CONTINUITY_STATE protocol and decision log |
| Is the Lithuanian headline bonus excluded? | Pass | Non-goals, ADR-005 and roadmap exclusion |
| Can implementation begin without another architecture study? | Pass with three explicit decisions | Section 13 and implementation roadmap |
