# Jarvis — Phase 3 Status

Status: **Moodle shadow execution verified; first Maximum-Context slice Windows-verified**  
Started: **2026-09-04**

## Goal

Build the academic vertical slice in **shadow mode** and expand it into a maximum-context World Model: Jarvis should produce a useful, source-linked academic brief alongside the established workflow without replacing it, without external writes and without fabricating certainty where source coverage is missing.

The integration strategy is source-wide rather than feature-narrow: inventory as much useful read-only surface area as each service permits, ingest privacy-minimal provider facts, preserve freshness/provenance/coverage, and derive cross-source relationships/conflicts separately.

## Latest verified Phase 3 baseline

The latest Windows checkpoint at commit `dc611f9bd216638f2d5e94a9088dcf6422d28f20` verifies:

- **53/53 VU Moodle connector tests**;
- **338/338 Core tests**;
- **391/391 total tests**;
- schema v3 replay matched before and after the offline Maximum-Context inventory;
- replay digest remained `4d959cf8f6550630a3f15d0e595597953643ef8e73cfc34ee24d49e3c926fd61`;
- database counters remained unchanged: 21 runs, 275 events, 8 checkpoints, 231 current entities, 8 projection scopes, 14 scope commits, zero stale scopes and zero locks;
- Core finished in `halt` with network disabled and Git clean;
- all 18 new Moodle candidate read surfaces remained `not_allowlisted / untried`;
- the old capability snapshot is explicitly treated as predating Maximum-Context discovery rather than as evidence that new candidate surfaces are absent;
- Teams signal normalization, Teams multipath coverage, course correlation v1 and critical academic conflict v1 are fixture-verified on Windows.

The earlier `e701f7f...` checkpoint remains the verified basis for Google Calendar offline contracts, cross-source Morning Shadow v3, manual commitments and email-notice contracts.

The first live Moodle shadow run id remains `7a12319b-8471-4ee5-b64f-b7ea11a5ace6`. It moved replayable World State from 227 to 231 current entities and changed replay digest from `43fa99...` to `4d959c...` because provider facts actually changed. Later offline inspection proved exactly six material observations: two changed assignment entities and four newly observed course-update entities.

## Verified implementation

### Moodle / Core

- shared effective Moodle capability view;
- `academic-v1` per-source freshness;
- dependency-aware Moodle shadow refresh planner and orchestrator;
- race-guarded snapshot/replay gates;
- deterministic Morning Shadow;
- local-first assignments and submissions;
- exact source-run stats and change summaries;
- append-only shadow audit support and offline source-run inspector;
- first explicit live read-only Moodle shadow execution with six verified refreshes, two skips, one replan, no failures/blocks and no external write authorization;
- Maximum-Context candidate catalog with 18 read-only surfaces that are discoverable but **not executable** by default;
- candidate lifecycle is explicitly `candidate -> advertised -> audited/allowlisted -> runtime_verified`;
- stale capability snapshots cannot make negative claims about candidate surfaces added after the snapshot.

### Maximum-Context Moodle candidates

Current candidate catalog includes high-value surfaces such as:

- forum replies (`mod_forum_get_discussion_posts`);
- alternative Moodle calendar action/upcoming views;
- Resource files;
- Page;
- URL;
- Label;
- Book;
- Wiki;
- Glossary;
- Lesson;
- Choice;
- Feedback;
- H5P;
- SCORM;
- Database activity;
- Workshop;
- course competencies.

The catalog is discovery-only. None of these functions was added to the connector allowlist merely by being listed.

The next Moodle provider step is intentionally narrow: refresh the existing `source_capabilities` scope through the already audited `core_webservice_get_site_info` call and inspect which candidates the VU token advertises. No candidate function may be called in that discovery step.

### Google Calendar — offline verified, live local connection not yet established

- privacy-preserving local connection alias;
- `calendar_registry` and `calendar_occurrences` authoritative scopes;
- `calendar-v1` freshness independent from Moodle workload freshness;
- GET-only Calendar transport with bounded pagination/response size and transient-only retry;
- exact `calendar.readonly` OAuth Desktop bootstrap using loopback + state + PKCE;
- refresh token persisted only to ignored credential storage, access token kept in memory;
- single-flight token refresh;
- local-first occurrence ingestion using verified registry;
- stable move/cancel/recurrence identity;
- valid zero-duration point-in-time events that never block time;
- `calendar-role-v1` schedule/reference role separation;
- race-guarded Calendar shadow planner/executor/runner;
- cross-source Morning Shadow v3 schedule/reference rendering.

No Jarvis-local Google Calendar OAuth/bootstrap or World State ingestion has yet been performed.

### Manual commitments

- authoritative local JSON source with explicit `--apply-local` gate;
- missing file is failure/unknown, valid empty file is authoritative empty;
- required/optional/unknown obligation classes;
- timed, point-in-time and date-only commitments with timezone-safe semantics;
- no artificial TTL; structural verified/stale/uninitialized state only;
- replayable complete-scope lifecycle with removals/restores;
- separate Morning Shadow sections without changing Moodle workload count.

The real primary DB manual source is still uninitialized.

### Email contracts

- academic email commitment normalizer with source-grounded evidence and no body retention;
- `email-notice-v1` for administrative deadlines, account-security notices, optional events and informational notices;
- source content is explicitly untrusted and has no instruction authority;
- source URLs must exist in the original message and are sanitized before persistence.

No live Jarvis Gmail ingestion has yet been performed.

### Teams Maximum-Context contracts

Direct Teams/Outlook API access may be blocked by the VU tenant, so Teams is designed as **multipath maximum-context coverage**:

- Teams Activity/channel UI shadow reader;
- Windows Teams notification bridge;
- Teams missed-activity mail through the existing VU Outlook -> Gmail forwarding chain;
- SharePoint/OneDrive synchronized course files and local file change tracking;
- direct Graph/RSC only where tenant policy permits;
- explicit health/freshness for every bridge.

`teams-signal-v1` is verified as a common durable signal contract for UI/notification/mail/file/future Graph bridges. Provider content is untrusted and has no instruction authority. Durable Teams links require HTTPS.

`teams-coverage-v1` is also verified. Two healthy fallback bridges can improve coverage but still cannot prove that no new channel messages exist. Only an authoritative complete path for the relevant scope may make such a negative claim.

## First correlation layer

Course correlation v1 now supports explainable links only:

- `manual_confirmed`;
- `exact_normalized_name`.

No fuzzy course-name matching occurs automatically. Similar-but-not-exact names remain unlinked/review-required.

Critical academic conflict v1 is verified for:

- exam/resit moved earlier -> critical;
- deadline moved earlier -> critical;
- later extension/move -> high;
- cancellation -> critical;
- location change -> high;
- exact same value -> no conflict;
- non-exact target match -> unresolved rather than fuzzy attachment;
- `autoResolveAuthorized=false` throughout.

For example, manual `ATDS 11 Sep 12:00` plus Teams `exam moved to 9 Sep` must become a critical unresolved conflict rather than silently replacing the known date.

## Explicit blocked / incomplete coverage

### Moodle calendar

The specific audited endpoint `core_calendar_get_calendar_upcoming` is not advertised by the current token. This is **not** treated as proof that all Moodle calendar read surfaces are unavailable. Alternative calendar candidates must first be discovered on a fresh site-info capability snapshot and then audited separately.

### Moodle gradebook

Status: advertised but effective `runtime_denied` after real `nopermissions` response. Automatic retries remain blocked until capability evidence changes.

### VU Teams/Outlook direct Graph

Tenant/admin policy may block direct OAuth/API access. The architecture must remain useful through independent user-visible read paths and must expose degraded coverage when those paths are incomplete.

## Next development sequence

1. **Refresh Moodle source capabilities through the already audited site-info function only** and inspect which of the 18 Maximum-Context candidates are advertised.
2. Audit the highest-value advertised functions before any allowlist expansion; prioritize forum replies, alternative calendar reads and course-resource/content surfaces.
3. Build the first concrete Teams read path only after its Windows boundary is fixture-hardened; retain multipath coverage semantics.
4. Continue course-centric correlation contracts and connect them to real provider facts only when ingestion exists.
5. Separate explicit Google Calendar local OAuth/read-only ingestion gate.
6. Explicit local import of confirmed manual ATDS/ISDB commitments.
7. Later Moodle shadow run after TTL expiry.

## Replacement gate

Phase 3 still does **not** authorize replacement of the established report or automations.

Replacement requires stable shadow runs, no important unexplained academic misses in evaluation, explicit source limitations, controlled duplicate delivery, real morning/evening observation and an explicit user decision.

Until then, rollback remains trivial: stop/ignore the shadow path and leave the established workflow unchanged.
