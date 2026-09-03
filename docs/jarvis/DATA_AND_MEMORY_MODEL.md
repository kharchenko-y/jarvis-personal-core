# Jarvis v1 — Data and Memory Model

Status: **Draft for approval**  
Principle: critical facts are structured, versioned and source-linked; semantic retrieval is optional and never authoritative.

## 1. Storage model

Jarvis v1 uses three distinct stores:

1. **Event journal** — append-only normalized observations and decisions.
2. **Current projections** — transactional tables representing the current believed state.
3. **Artifact store** — original and generated documents, referenced by hash and path.

An optional semantic index may be added later for notes and summaries. It is a rebuildable index, not a source of truth.

Recommended first implementation: one local SQLite database in WAL mode plus a versioned artifact directory. Secrets are not stored in either.

## 2. Universal metadata envelope

Every normalized record should carry the relevant subset of:

| Field | Purpose |
|---|---|
| `id` | Stable Jarvis identifier |
| `entity_type` | Canonical record type |
| `source_id` | Connector/source that observed it |
| `source_object_id` | Provider's opaque identifier |
| `source_url` | Human-verifiable source link when safe |
| `source_event_at` | When the source says the event occurred |
| `observed_at` | When Jarvis retrieved it |
| `last_verified_at` | Last successful confirmation |
| `valid_from`, `valid_until` | Temporal validity |
| `stale_after` | When the projection must be labelled stale |
| `confidence` | Bounded confidence with a reason code |
| `sensitivity` | `public`, `personal`, `sensitive`, or `secret` |
| `content_hash` | Change and duplicate detection |
| `ingestion_run_id` | Exact run that produced the observation |
| `schema_version` | Migration and replay compatibility |
| `supersedes_id` | Previous version when applicable |
| `verification_status` | `claimed`, `observed`, `verified`, `conflicted`, `stale` |

Confidence must not be a decorative model-generated number. It is derived from reason codes such as `primary_source`, `two_independent_sources`, `user_confirmed`, `single_secondary_source`, `inferred`, or `stale`.

## 3. Core operational entities

### 3.1. Source and capability

**`source`**

- type and owner;
- connector version;
- trust class;
- configured scopes;
- enabled/disabled state;
- default freshness policy;
- secret reference, never secret value.

**`capability_snapshot`**

- source;
- observed capabilities;
- advertised capabilities;
- effective-call results;
- read/write classification;
- checked time;
- expiry.

Advertised and effective capabilities are separate because Moodle currently advertises a grade function that returns `nopermissions` when called.

**`source_checkpoint`**

- source and scope;
- committed cursor/watermark;
- last complete run;
- last partial run;
- checkpoint version;
- completeness rule.

### 3.2. Runs and evidence

**`automation_run`**

- workflow/version;
- trigger type;
- requested time and actual start;
- capability snapshot;
- source statuses;
- projection version;
- final lifecycle status;
- error category;
- evidence references.

**`observation_event`**

- immutable normalized payload;
- operation: `observed`, `changed`, `removed`, `restored`, `conflicted`, `corrected`;
- idempotency key;
- evidence link;
- processing status.

**`action_record`**

- lifecycle: `proposed`, `attempted`, `verified`, `failed`, `blocked`;
- actor;
- exact target and payload hash;
- policy decision;
- approval reference;
- attempt time;
- verification evidence;
- rollback status.

## 4. Academic entities

**`course`** — provider ID, name, term, start/end, enrolment visibility, teacher metadata when sourced, current status.

**`course_activity`** — module, section, type, visibility, availability and completion-tracking mode.

**`assignment`** — course, instructions hash, opens/due/cutoff, modification time, attachment references.

**`submission_state`** — assignment, provider-recorded status, submitted/modified time, grading state, last verified. Never inferred from a resource view.

**`quiz`** — open/close window, attempt limit, duration and availability.

**`grade_observation`** — visible formatted grade and provider status. Absence or `nopermissions` is not a zero grade.

**`course_material`** — filename, MIME type, bytes, source URL, source modified time, hash, downloaded state, extraction status and trust classification.

**`announcement`** — course/forum, author, created/modified time, content hash and action candidates.

**`academic_requirement`** — normalized requirement extracted from a syllabus or assignment with source span/evidence and review state.

## 5. Planning entities

**`task`**

- title and domain;
- source/parent requirement;
- deadline and earliest start;
- priority factors;
- estimated duration range;
- cognitive and physical energy class;
- location/context;
- dependencies;
- minimum useful version;
- buffer;
- state and carry-over reason.

**`calendar_occurrence`** — calendar source, recurrence identity, start/end, location, travel buffer, attendance status and conflict group.

**`plan`** — horizon, capacity assumptions, selected tasks, unscheduled tasks, constraint violations, rationale and version.

**`forecast`** — subject, predicted value/range, model/rule version, features used, confidence and prediction time.

**`outcome`** — linked forecast/task, actual value, evidence or user report, reason for deviation and recorded time.

**`estimator_profile`** — rolling calibration parameters by task type, course, time of day and energy class. Updates require minimum sample size and bounded change.

## 6. Personal-domain entities

All modules reuse `task`, `forecast`, `outcome`, `artifact` and `preference` rather than create private planning systems.

### Sleep/routine

- `routine_target`;
- `sleep_checkin` using user-entered or explicitly connected data;
- `shutdown_checkpoint`;
- `open_loop`.

### Languages

- `language_profile` including formal course level and practical working level;
- `lesson_record`;
- `vocabulary_candidate`;
- `confusion_pair`;
- `review_session`.

### Nutrition

- `nutrition_target`;
- `meal_plan`;
- `meal_observation`;
- `pantry_item`;
- `shopping_item`;
- `price_observation` with store/date/source;
- `weight_observation`.

Exact prices and pantry quantities must never be assumed live without a real source or user update.

### Calisthenics

- `training_plan`;
- `training_session`;
- `exercise_set`;
- `recovery_checkin`;
- `safety_flag`.

### Reading

- `book`;
- `reading_position`;
- `reading_note`;
- `known_story_boundary`;
- `reflection_prompt`.

The known-story boundary prevents summaries from using material beyond the confirmed reading position.

## 7. Knowledge and Obsidian entities

**`artifact`**

- original path/reference;
- immutable content hash;
- MIME type and size;
- source;
- sensitivity;
- extraction status;
- derived artifacts.

**`note`**

- vault-relative path;
- type: `original`, `jarvis_draft`, `canonical`;
- source artifacts;
- semantic version;
- approval state;
- previous version/rollback pointer.

**`knowledge_claim`**

- concise claim;
- source span/reference;
- confidence reason;
- contradictions;
- review status.

**`anki_candidate`**

- front/back draft;
- source note;
- language;
- approval/export status.

Jarvis may create drafts in a designated Inbox after permission is granted. Moving or merging into canonical notes is a separate action.

## 8. World Awareness entities

**`source_registry_entry`**

- publisher/authority;
- geography;
- category;
- primary/secondary/aggregator class;
- trust history;
- freshness policy;
- supported retrieval method;
- terms/retention notes.

**`external_signal`**

- type: weather, warning, transport, local news, national news, world news;
- geography;
- published/event/effective times;
- normalized claim set;
- corroborating sources;
- confidence reason;
- expiry;
- practical impact candidates.

**`public_event`**

- organizer and official source;
- start/end;
- venue and geography;
- price/currency;
- language;
- registration requirement/deadline;
- estimated travel and duration;
- relevance factors;
- calendar conflicts;
- cancellation state.

News text is not retained wholesale by default. Store normalized facts, short model-generated summaries, URLs, timestamps and hashes sufficient for deduplication and later verification.

## 9. Preferences, decisions and overrides

**`preference`**

- scope;
- value;
- strength;
- source: explicit user statement, repeated behavior, or tentative inference;
- confirmed time;
- review/expiry rule.

Only explicit statements may create hard constraints such as “no spoilers” or “no Lithuanian headline bonus in v1.” Behavioral inferences remain soft and visible.

**`manual_override`**

- target fact/priority;
- replacement value;
- reason;
- creator;
- created/expiry time;
- supersession history.

**`decision`**

- context, options, chosen result, rationale, consequences, reversibility and status.

## 10. Identity, deduplication and conflict rules

### Identity

Prefer provider ID plus source scope. Where unavailable, use a deterministic composite fingerprint from normalized title, organizer/course, time window and canonical URL.

### Deduplication

- exact provider ID first;
- content hash second;
- conservative fuzzy matching last;
- never merge records across different users/accounts;
- preserve all source links after a merge.

### Conflict resolution

1. Preserve every observation.
2. Mark a conflict rather than delete the losing observation.
3. Prefer user-confirmed overrides for personal intent.
4. Prefer the authoritative provider for its owned field: Moodle for submission status, Calendar for scheduled occurrence, official authority for warnings.
5. Do not let a general source override a more specific one silently.
6. Surface conflicts affecting action, deadline or safety.

## 11. Freshness and absence semantics

Every source type defines an explicit TTL/freshness rule. Absence is meaningful only after a complete authoritative scan of the same scope.

Examples:

- a failed Moodle calendar call means `unknown/stale`, not “no events”;
- a missing grade due to `nopermissions` means unavailable, not zero;
- an assignment omitted from a partial response is not deleted;
- an event is cancelled only with an authoritative tombstone or confirmed comparison;
- a weather forecast expires rapidly and should not be reused past its horizon.

## 12. Memory write policy and poisoning resistance

Memory writes are classified:

| Class | Example | Write rule |
|---|---|---|
| Operational observation | Moodle assignment changed | Automatic after schema validation |
| Derived temporary context | “Likely needs 90 minutes” | Automatic with provenance and TTL |
| Stable preference | “No spoilers” | User statement or explicit confirmation |
| Identity/security fact | Account owner, permission | Verified connector/user confirmation only |
| Policy | Send requires confirmation | Immutable to external content and Lab |
| Secret | Token/password/key | Never enters memory database |

External content may propose a task, but it cannot create a stable preference, grant itself trust or modify policy.

## 13. Retention and deletion defaults

These are conservative proposed defaults, configurable after approval:

- secrets: never in application data/logs;
- full email bodies: process transiently; retain provider ID, extracted commitments, summary and evidence locator only;
- web articles: retain metadata, claims and summary, not full copyrighted text;
- raw normalized event journal: retain while needed for audit and calibration, with periodic compaction only after verified backup;
- critical decisions and user overrides: long-lived until superseded or deleted;
- short-lived weather/transport projections: expire automatically but retain minimal audit metadata;
- artifacts: preserve originals only when deliberately downloaded or provided; otherwise retain references;
- health-related user observations: sensitive, local-only by default and independently deletable;
- debug logs: rotate and expire; never include content bodies by default.

Deletion is a first-class workflow: preview scope, confirm exact targets, create a deletion record without preserving deleted content, then verify removal from active data and backups according to the documented retention window.

## 14. Backup, export and recovery

Backup units:

- SQLite consistent snapshot;
- migration version;
- non-secret configuration;
- decision/policy files;
- artifact manifest and selected artifacts;
- code release identifier.

Requirements:

- encrypt backups at rest;
- exclude live secrets or export only protected OS-secret references;
- verify hash and openability;
- perform periodic restore drills to an isolated directory;
- document recovery point and recovery time from observed tests;
- support human-readable Markdown/JSON export;
- never upload sensitive backups to Library or another external service without explicit approval.

## 15. Minimal v1 database slices

The first academic vertical slice needs only:

- `sources`;
- `capability_snapshots`;
- `source_checkpoints`;
- `automation_runs`;
- `observation_events`;
- `courses`;
- `assignments`;
- `submission_states`;
- `quizzes`;
- `calendar_occurrences`;
- `tasks`;
- `plans`;
- `forecasts`;
- `outcomes`;
- `notifications`;
- `action_records`.

Other domain tables should be added only when their vertical slice is implemented.

