# Jarvis Architecture — Decision Log

Date basis: `Europe/Vilnius`.

## ADR-000 — Temporary canonical working root

- **Status:** Accepted for architecture pass
- **Date:** 2026-09-03
- **Context:** No Git repository is mounted in the current scratch workspace. Architecture work must survive context compression.
- **Options:** wait for the Windows repository; work only in chat; create a local documentation root and persist deliverables.
- **Decision:** Use `jarvis_architecture/docs/jarvis/` as the local architecture working root, then persist the finished document set as user-facing artifacts.
- **Reason:** Enables immediate, inspectable progress without claiming access to the Windows production installation.
- **Consequences:** This is not yet the production code repository and must later be imported or linked deliberately.
- **Reversibility:** Fully reversible.

## ADR-001 — One Jarvis Core, modular domains

- **Status:** Accepted by user
- **Date:** 2026-09-03
- **Context:** Study, routine, nutrition, calisthenics, languages, reading, Obsidian and external-world awareness must cooperate.
- **Options:** independent bots/automations; one monolithic prompt; modular domains using shared state and policy.
- **Decision:** Build modular domain adapters and services around one shared Jarvis Core, event model, memory, planner and policy layer.
- **Reason:** Prevents duplicated state and contradictory recommendations while avoiding a single unmaintainable prompt.
- **Consequences:** Every domain integration must map into canonical entities rather than create a private parallel task model.
- **Reversibility:** Architectural; expensive but possible to reverse.

## ADR-002 — Read-only by default and explicit side-effect approval

- **Status:** Accepted by user
- **Date:** 2026-09-03
- **Context:** Connected Gmail and Calendar surfaces contain write actions, while Moodle was intentionally exposed read-only.
- **Options:** broad autonomous writes; per-tool prompts only; central capability/action policy.
- **Decision:** All sensors are read-only by default. Meaningful external writes require a central policy decision and explicit user confirmation.
- **Reason:** Tool descriptions alone are not a reliable security boundary across applications.
- **Consequences:** Drafting and planning may be automatic; send, submit, delete, purchase, deploy, account/security changes and canonical content rewrites are gated.
- **Reversibility:** Policy can be tightened freely; loosening requires a new explicit decision.

## ADR-003 — Verifiable execution states

- **Status:** Accepted by user
- **Date:** 2026-09-03
- **Context:** Earlier background reports implied local code changes that the execution environment could not perform.
- **Options:** narrative success/failure; binary status; evidence-backed lifecycle states.
- **Decision:** Use `proposed`, `attempted`, `verified`, `failed`, and `blocked`, with `verified` requiring observable evidence.
- **Reason:** Prevents plans and attempted actions from being mistaken for completed work.
- **Consequences:** Workflows and reports must retain evidence references and capability snapshots.
- **Reversibility:** Additive and fully reversible.

## ADR-004 — World Awareness is a sensor layer, not a separate product

- **Status:** Accepted by user
- **Date:** 2026-09-03
- **Context:** Weather, Kaunas/Lithuania/world news and events must influence the same daily plan.
- **Options:** separate news automation; embed long news feed in morning prompt; map external signals into Jarvis events and relevance policies.
- **Decision:** World Awareness uses the same ingestion, provenance, confidence, deduplication, scheduling and notification system as every other Jarvis source.
- **Reason:** Its value comes from connecting external conditions to the user's calendar, energy and plans.
- **Consequences:** No independent memory or notification stream is permitted.
- **Reversibility:** Architectural; moderately expensive to reverse.

## ADR-005 — No Lithuanian headline/language bonus in v1

- **Status:** Accepted by user
- **Date:** 2026-09-03
- **Context:** A Lithuanian headline translation was proposed as an optional morning feature.
- **Decision:** Exclude it from v1 and focus on the core system.
- **Reason:** Protects scope and keeps the morning brief operational rather than instructional.
- **Consequences:** May be reconsidered only as a later optional feature.
- **Reversibility:** Fully reversible.

## ADR-006 — Production and Improvement Lab separation

- **Status:** Accepted in principle by user
- **Date:** 2026-09-03
- **Context:** Jarvis should perform nightly maintenance and propose or build improvements without destabilizing itself.
- **Options:** modify production directly; analysis-only maintenance; isolated lab with promotion gate.
- **Decision:** Night work occurs in Jarvis Lab/staging. Production promotion requires tests, evidence, rollback and approval except for an explicitly allowlisted class of low-risk configuration changes.
- **Reason:** A self-improving system needs a stronger boundary than an ordinary feature branch.
- **Consequences:** Requires fixtures, a release manifest and a promotion workflow before code-writing night jobs are enabled.
- **Reversibility:** Can be tightened; direct autonomous production mutation remains prohibited.

## ADR-007 — Durable checkpointing is part of the system

- **Status:** Accepted by user
- **Date:** 2026-09-03
- **Context:** Chat context and token budgets may end or be compressed several times.
- **Options:** rely on chat memory; occasional summaries; durable state and decision logs.
- **Decision:** Maintain `CONTINUITY_STATE.md` during architecture work and design production workflows around durable event/state checkpoints.
- **Reason:** Resumption must be deterministic and must not restart from reconstructed guesses.
- **Consequences:** Every material phase updates the checkpoint before moving forward.
- **Reversibility:** Fully reversible, but removing it is not recommended.

## ADR-008 — Preserve the Moodle connector and build around it

- **Status:** Accepted by user and implemented in Phase 1
- **Date:** 2026-09-03
- **Context:** The archived connector is compact, read-only, passes 45 tests and has no known production dependency vulnerabilities in the point-in-time audit.
- **Options:** rewrite connector; expand it into all of Jarvis; keep it as one sensor adapter behind Jarvis Core.
- **Decision:** Keep the connector narrowly responsible for Moodle and place persistent state, cross-source reasoning, policies and scheduling in a separate Jarvis Core.
- **Reason:** Preserves a working security boundary and reduces regression risk.
- **Consequences:** Requires a canonical adapter contract shared by Moodle, Gmail, Calendar, Obsidian and World Awareness.
- **Reversibility:** Moderate.

## Implementation decisions and remaining environment details

## ADR-009 — Local-first hybrid migration target

- **Status:** Accepted as the migration direction; final always-on host deferred
- **Date:** 2026-09-03
- **Context:** True 24/7 conflicts with localhost and the current ban on external deployment/secret migration.
- **Options:** always-on laptop; home mini-server; external host; local-first hybrid.
- **Decision:** Build a supervised local Core first and use a local-first hybrid as the migration target; do not externalize secrets without a separate approval.
- **Reason:** Preserves privacy and allows the data/policy core to exist now without pretending the laptop-off problem is solved.
- **Consequences:** Availability remains conditional until an always-on host is selected and tested.
- **Reversibility:** Moderate.

## ADR-010 — SQLite for Jarvis Core v1

- **Status:** Accepted and implemented for the first vertical slice
- **Date:** 2026-09-03
- **Context:** Single user, low write volume, offline/local-first requirement and need for transactional event/state storage.
- **Options:** JSON files; SQLite; client/server database.
- **Decision:** Use SQLite in WAL mode with migrations, an append-only journal and rebuildable projections.
- **Reason:** More reliable than ad-hoc JSON and much simpler/private than operating a server database.
- **Consequences:** A future multi-writer remote topology may require migration, which must be hidden behind repository interfaces.
- **Reversibility:** Moderate if storage interfaces are respected.

## ADR-011 — Obsidian access mechanism

- **Status:** Access model accepted; filesystem location pending
- **Decision:** Canonical vault content is read-only to Jarvis; a dedicated `Jarvis Inbox` may be writable after backup and path-boundary tests.

## ADR-012 — Evening shutdown time

- **Status:** Temporarily paused by user
- **Decision:** Keep the 21:00 shutdown configuration but leave the automation disabled until the user asks to resume it.

## ADR-013 — Automatic Lab promotion

- **Status:** Deferred; default deny
- **Decision for v1 start:** No automatic production promotion. Define any future allowlist only after Lab, tests and rollback are proven.

## ADR-014 — Evolvability by design

- **Status:** Accepted by user and implemented as a foundation constraint
- **Date:** 2026-09-03
- **Context:** Jarvis must remain easy to improve, extend and change together in future phases.
- **Decision:** Keep a small stable Core; add domains through versioned adapter/event contracts, schema migrations, feature flags, shadow mode, regression tests, ADRs, releases and rollback points.
- **Reason:** Future modules must reuse shared state and policy without forcing a rewrite or coupling themselves to one model/provider.
- **Consequences:** New functionality has an explicit integration contract and cannot bypass policy or self-promote arbitrary Internet code.
- **Reversibility:** Architectural; intentionally expensive to weaken.

## ADR-015 — Complete-scope commit journal for deterministic replay

- **Status:** Accepted and verified
- **Date:** 2026-09-04
- **Context:** Observation events alone cannot reproduce duplicate-only refresh metadata such as fresh evidence/checkpoints because unchanged content intentionally creates no new observation event.
- **Decision:** Schema v3 adds append-only `scope_commit` plus `scope_commit_member` snapshots for every successful complete-scope commit. Existing v2 state migrates as explicit `migration_baseline` commits.
- **Reason:** Rebuild must reproduce the exact projection/checkpoint state rather than only approximately reconstruct entity membership.
- **Consequences:** Projection state is now deterministically replayable while observation history remains immutable; migration baselines are explicitly distinguished from historical provider observations.
- **Verification:** Windows snapshot rebuild reproduced 8 scopes / 227 entities with identical before/expected/after digest and byte-identical Academic Brief.
- **Reversibility:** Schema migration is forward-oriented; rollback uses verified pre-migration backup rather than destructive down-migration.

## ADR-016 — Query-time freshness does not mutate provider history

- **Status:** Accepted and verified
- **Date:** 2026-09-04
- **Context:** A structurally verified projection can become too old for current planning without any provider failure.
- **Decision:** Keep provider projection status separate from `academic-v1` query-time freshness. TTL expiration is derived from the last successful checkpoint and never rewrites projections, journals or replay commits.
- **Reason:** `stale because refresh failed` and `expired because time passed` are different facts and must remain distinguishable.
- **Consequences:** `coverage.assignments=verified` may coexist with `sourceFreshness.assignments=expired`; optional fast signals may expire without degrading core workload freshness.
- **Verification:** Windows freshness checkpoint passed 168/168 and preserved the replay digest and all database counters.
- **Reversibility:** Policy TTLs can be versioned/recalibrated without migrating source facts.

## ADR-017 — Shadow planning precedes shadow execution

- **Status:** Accepted as Phase 3 implementation rule
- **Date:** 2026-09-04
- **Context:** Freshness can identify sources that need revalidation, but a due refresh is not itself authorization to use the network. Capability/course/assignment refreshes can also change downstream source eligibility and IDs.
- **Decision:** Implement an offline dry-run refresh planner before any automatic shadow runner. The planner must expose `executionAuthorized=false`, capability blocks, dependencies and mandatory replan boundaries after capabilities, courses and assignments refresh.
- **Reason:** Prevents TTL logic from silently becoming autonomous account access and prevents a runner from executing a stale plan after authoritative prerequisites change.
- **Consequences:** The first Phase 3 orchestration artifact is `current:moodle:shadow-plan`; automatic network execution remains disabled until the planner contract is verified.
- **Reversibility:** Fully reversible; it only adds a conservative boundary.


## ADR-018 — Closed per-entity resource exception for Moodle capability snapshots

- **Status:** Accepted, integrated and production-read proven
- **Date:** 2026-09-27
- **Context:** The real Academic Refresh read-side failed closed because the single admitted `vu_moodle / source_capabilities / source_capability_snapshot` aggregate was 17197 UTF-8 bytes, above the ordinary 16384-byte current-entity payload ceiling. All other inspected Morning entities remained well below the ordinary ceiling.
- **Options:** raise the global payload ceiling; truncate/clip the aggregate; bypass the preflight; add one finite semantic exception.
- **Decision:** Keep the ordinary per-entity `payload_json` ceiling at 16384 bytes and permit 32768 bytes only for the exact admitted tuple `vu_moodle / source_capabilities / source_capability_snapshot`. Use the same closed effective-limit policy in bounded preflight and exact full-row verification.
- **Reason:** The capability snapshot is a legitimate bounded aggregate whose representation can exceed the ordinary item size, while a global increase would weaken the resource domain for every entity.
- **Consequences:** Unknown/unplanned types still fail closed before special-limit selection; evidence, cumulative read and JSON structural ceilings remain unchanged; no truncation, clipping, repair or empty fallback is introduced.
- **Verification:** PR #100; local focused 26/26, Moodle 88/88, Jarvis Core 1135/1135, full verify PASS; hosted gates #729 and #730 all matrix jobs PASS; real ChatGPT `jarvis_academic_refresh` returned `outcome=success` after integration/restart and the prior payload-limit failure did not recur.
- **Authority:** No provider acquisition, OAuth expansion, World State mutation, external write, semantic Gmail, absence, LLM/model or scheduler authority is granted by this exception.
- **Proof:** `docs/jarvis/proofs/ACADEMIC_REFRESH_CHATGPT_TUNNEL_E2E_PROOF_2026-09-27.md`
- **Reversibility:** The exception is a single closed finite policy entry and can be tightened or versioned later if the capability representation is redesigned.


## ADR-019 — Gmail logical identity is distinct from credential-instance identity

- **Status:** Accepted for offline foundation implementation
- **Date:** 2026-09-27
- **Context:** Gmail `sourceAccount` is intentionally derived from `connectionId + clientId + exact refreshToken`. OAuth credential replacement therefore produces a different physical source identity. Existing durable state cannot safely be inherited by operator intent or matching local configuration alone.
- **Decision:** Preserve the existing credential-bound `sourceAccount` contract and introduce a separate non-secret `logicalSourceId` plus monotonic `bindingRevision` for explicitly enrolled Gmail logical sources. A credential generation may join a logical lineage only when trusted provider identity proof exists. Legacy replacement without continuity proof is retirement/configuration history, not lineage.
- **Enrollment rule:** No trusted provider identity anchor -> no active production enrollment in v1.
- **Storage rule:** Represent the bounded Gmail source identity registry as a normal replayable `jarvis_control / <instance> / gmail_source_identity_registry` complete-scope World State projection rather than a mutable sidecar or silent schema authority.
- **Authority-read rule:** Registry consumers must reject stale/unverified registry projections; last-known `current_entity` rows are not current identity authority after a failed/stale registry update.
- **Retirement rule:** A physical sourceAccount represented as an unproven legacy retirement cannot simultaneously appear in any credential generation, active or superseded.
- **Anchor timing/privacy rule:** A provider anchor must have been verified no later than activation and remain valid through activation; durable provider-subject pseudonyms use an explicitly keyed `hmac-sha256:<hex>` form.
- **Historical-state rule:** New independent enrollment inherits no checkpoint, health, query bootstrap provenance or receipts from an unproven legacy source. Historical provider facts remain under their original `sourceAccount`.
- **Consumer rule:** Future Academic Refresh admission must bind the exact active tuple `(logicalSourceId, bindingRevision, sourceAccount)` and fail closed on retired/superseded or stale configuration.
- **Authority:** This ADR grants no OAuth, provider network, Gmail write, semantic Teams, absence, external-write, model, scheduler or notification authority.
- **Specification:** `docs/jarvis/GMAIL_SOURCE_IDENTITY_FOUNDATION_V1.md`
- **Reversibility:** The logical registry is versioned and bounded. Weakening credential-instance binding or merging unrelated lineages requires a new explicit ADR and migration proof.


## ADR-020 — Gmail provider identity anchors use exact token introspection and keyed subject pseudonyms

- **Status:** Accepted for offline implementation
- **Date:** 2026-09-27
- **Context:** Gmail Source Identity Foundation v1 requires every active credential generation to carry a trusted provider identity anchor, while the existing `gmail.<24hex>` sourceAccount proves only exact credential-instance identity. A new OAuth credential must not become active merely because local aliases, client metadata or operator intent match.
- **Decision:** Prove the exact credential generation with one short-lived Google user access token obtained from that same refresh-token credential tuple, then introspect it through the fixed Google token-info endpoint using POST + Bearer authorization. Require immutable provider subject `sub`, exact `gmail.readonly` scope, exact expected `azp` and `aud`, and coherent finite expiry evidence.
- **Privacy:** Never persist raw `sub`, email, access token, refresh token, client secret or token-info response. Derive the durable provider-subject pseudonym as `hmac-sha256:<hex>` using a dedicated 32-byte local secret outside World State and domain-separate it by Jarvis instance, logicalSourceId and provider identity.
- **Client binding:** Persist only a domain-separated SHA-256 client binding identifier; exact raw client comparison occurs before anchor construction.
- **Attestation:** Persist a privacy-minimal SHA-256 attestation reference over bounded normalized proof metadata. It is an audit correlation digest, not an independent signature.
- **Authority:** This package supplies a proof primitive only. It grants no OAuth authorization-code bootstrap, credential-file replacement, World State mutation, source enrollment, legacy retirement, receipt migration, rebind, Academic Refresh activation or external write authority.
- **Fail closed:** Missing subject, broader/missing scope, client mismatch, expired/incoherent token evidence, oversized/malformed provider response or invalid HMAC key all reject the proof.
- **Specification:** `docs/jarvis/GMAIL_PROVIDER_IDENTITY_ANCHOR_V1.md`
- **Reversibility:** Provider proof method and pseudonym format are versioned. Weakening exact client/scope/subject requirements requires a new explicit ADR.


## ADR-021 — Gmail new-source enrollment uses an independent candidate with exact allowed-delta verification

- **Status:** Accepted for offline implementation
- **Date:** 2026-09-27
- **Context:** Independent Gmail recovery cannot reuse the legacy credential-bound sourceAccount or inherit its provider checkpoint/health/receipts. Existing Gmail refresh promotion intentionally permits Gmail-source changes while requiring all non-Gmail state unchanged, which is too broad for enrollment because the identity registry must also change and old Gmail history must remain untouched.
- **Decision:** Build a disposable new-source enrollment candidate from an exact verified production snapshot. Allow durable changes only in two regions: the exact new Gmail sourceAccount and the exact `jarvis_control / <instanceId> / gmail_source_identity_registry` scope. Every other durable row, including legacy and unrelated Gmail history, participates in an unaffected-state digest and must remain unchanged.
- **Exact-delta refinement:** The broad digest exclusion for the new Gmail account is not scope authority. Final candidate verification must prove that every durable row for that account belongs only to `academic_mail_receipts` and only existing Gmail receipt/health entity types. Unexpected same-account scopes/types fail closed.
- **Sequence-state refinement:** Because legitimate admitted commits advance global AUTOINCREMENT counters, raw `sqlite_sequence` is not part of the unaffected digest. The production base and final candidate must each have canonical zero sequence gaps (`sqlite_sequence.seq == MAX(id)`) for `observation_event` and `scope_commit`. A non-zero base gap fails closed rather than being preserved, because the repository's authority history is append-only and a legitimate next AUTOINCREMENT insert would collapse any pre-existing positive gap.
- **Ordering:** Fresh stage -> new Gmail acquisition and promotability verification -> registry transition commit -> final enrollment-candidate verification. Registry activation must not precede a verified promotable new Gmail scope even inside the disposable stage.
- **Lineage:** The new source receives a new logicalSourceId at revision 1. Legacy retirement is configuration/history only with `mailboxContinuityProven=false`; old Gmail provider rows remain historical under their original sourceAccount.
- **Coverage:** Enrollment proves only the new bounded bootstrap window. It does not restore historical coverage, migrate receipts, or establish old/new mailbox continuity or absence authority.
- **Publication:** Candidate construction grants no production mutation. Production swap, crash recovery and Academic Refresh active-registry binding are a subsequent explicit package.
- **Authority:** No real OAuth/provider access, credential overwrite, production World State mutation, Gmail write, rebind, semantic Gmail, absence, external write, model or scheduler authority is granted.
- **Specification:** `docs/jarvis/GMAIL_NEW_SOURCE_ENROLLMENT_CANDIDATE_V1.md`


## ADR-022 — Gmail new-source publication and Academic Refresh binding use the exact active registry tuple

- **Status:** Accepted for offline implementation
- **Date:** 2026-09-27
- **Context:** Gmail New-Source Enrollment Candidate v1 proves a new independent Gmail source and a verified identity-registry transition, but stops before production publication. Academic Refresh currently binds Gmail only by physical `sourceAccount`, so after enrollment an old or stale physical account configuration could remain selected without proving that it is the active registry generation.
- **Decision:** Publish an enrollment candidate only under the existing World State ownership + publication-barrier contract, with exact source/candidate replay and complete-durable binding, backup, installable candidate snapshot, in-process rollback, and post-swap verification. Academic Refresh bound Gmail configuration becomes the exact tuple `(logicalSourceId, bindingRevision, sourceAccount)`.
- **Same-snapshot proof:** Academic Refresh must read the Gmail identity registry and assert the configured tuple is active using the same read-only SQLite transaction used for materialization. Only the proven active physical sourceAccount may be materialized.
- **Fail closed:** Uninitialized registry maps to existing `source_binding_uninitialized`; stale/malformed registry, superseded revision, unknown logical source, or tuple mismatch map to existing `source_binding_mismatch`. No fallback to sourceAccount-only selection, newest-generation selection, alias matching or wildcard binding.
- **Authority:** The publication module does not mint coordinator authority; apply requires an existing owner proof and ready publication barrier, while the caller completes World State publication generation. This package grants no provider network, OAuth, credential-file, Gmail write, absence, rebind, scheduler or model authority.
- **Compatibility:** Existing ordinary same-source Gmail refresh/promotion and ACQ-1 semantics remain unchanged. Live operator configuration updates are deferred to the separately gated recovery runbook.
- **Specification:** `docs/jarvis/GMAIL_NEW_SOURCE_ENROLLMENT_PUBLICATION_BINDING_V1.md`
