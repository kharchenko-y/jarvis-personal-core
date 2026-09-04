# Jarvis — Phase 3 Status

Updated: **2026-09-04**  
Status: **Maximum-Context shadow operation active; hosted CI, real Windows World State verification, bounded Level-3 one-shot verification and the offline Feedback gate are established.**

## Current verified baseline

The current verified code baseline is commit `7b1bdbf3fa6af39958715d56452e094880600450`.

Hosted verification is green on Ubuntu and Windows: **83 connector + 437 core = 520 tests**. The gate runs in `halt`, with network disabled, no external-write authorization, no provider credentials, and tracked-tree mutation detection.

The Level-2 self-hosted Windows gate is proven on the real local SQLite World State (workflow run `33898354899`): schema v3, integrity `ok`, 30 runs, 343 events, 15 checkpoints, 298 current entities, 15 projection scopes, 22 scope commits, zero stale scopes, zero active locks, replay matched digest `b4bd6c914c882afe8042afb5875879221dcdffb6933b8531dd408515aef91d7b`, network unused and semantic mutation false.

Level 3 now has an integrated, hosted-verified one-shot verifier boundary. Its current named operation is `verify_world_state`; requests cannot supply arbitrary executables, paths, environment variables or argument vectors, inherited `JARVIS_*` state is constrained, provider credentials/write authority are rejected and execution does not use shell interpolation. This is deliberately **not** a persistent daemon, network transport, provider-credential bridge or general remote shell.

## Source state

### Moodle

Wave 1 is runtime-verified.

Wave 2 is sequential:

- H5P discovery: live `verified_empty`.
- SCORM package/SCO structure: live `verified_empty`.
- Feedback form/question structure: **offline authorized and hosted-verified; live provider proof not yet performed**.
- Database schema: blocked pending its own gate and prior Feedback live proof.
- Choice/options: blocked pending its own gate and prior Wave-2 sequence.

The Feedback authorization is intentionally narrow: only `mod_feedback_get_feedbacks_by_courses` and `mod_feedback_get_items` are allowlisted. View/completion side effects, launch/process writes, temporary/finished response reads, reports, analysis and non-respondent lists remain excluded.

Gradebook remains advertised but runtime-denied (`nopermissions`). Forum reply and current Wiki reads remain rejected for semantic side-effect risk.

### Gmail / forwarded VU Outlook

Gmail read-only acquisition and health contracts are integrated in `main` and covered by verification. They provide bounded query/checkpoint logic, deduplication, MIME/body limits, transient raw-envelope handling, untrusted-content semantics and explicit health classification. No live Gmail OAuth or ingestion has occurred yet.

### Teams / Microsoft 365

Teams remains multipath because direct VU Graph access may be unavailable. Teams signal, coverage and missed-activity mail contracts are fixture-verified. No fallback path may claim complete absence. Live ingestion is not established.

### Google Calendar

Offline read-only Calendar contracts remain verified. Jarvis-local OAuth and World State ingestion are not started.

### Manual commitments

The local manual source is implemented with an explicit apply gate; the real source is still uninitialized. Confirmed resits remain ATDS/CST on 2026-09-11 12:00 and ISDB on 2026-09-15 12:40 (Europe/Vilnius).

## Correlation policy

Only manually confirmed or exact-normalized course links are automatic. Fuzzy links require review. Critical academic conflicts are surfaced and never auto-resolved.

## Autonomous verification

Level 1 hosted CI: **verified**.  
Level 2 self-hosted read-only World State verification: **verified live** and remains manual-dispatch-only.  
Level 3 bounded local verifier contract and one-shot boundary: **integrated and hosted-verified**.

Autonomy continues to increase through narrow named operations and bounded evidence, not arbitrary self-hosted command authority.

## Next sequence

1. Run the trusted local Feedback provider gate using the existing local Moodle credentials without moving those credentials into GitHub Actions.
2. Verify replay/World State after Feedback ingestion and classify the outcome as verified, verified-empty, limited/unavailable or denied without converting uncertainty to absence.
3. Only after Feedback proof, open the separate Database authorization package; Choice remains after Database.
4. Prepare a separate Gmail live read-only provider gate.
5. Prepare the Google Calendar local read-only gate.
6. Import confirmed manual commitments through the existing explicit local apply boundary.
7. Continue Teams multipath coverage without false absence claims.

Phase 3 still does not authorize replacement of the established report or automations. Replacement requires repeated stable shadow runs, explicit source limitations and an explicit user decision.
