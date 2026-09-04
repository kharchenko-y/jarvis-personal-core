# Jarvis — Phase 3 Status

Updated: **2026-09-04**  
Status: **Maximum-Context shadow operation active; hosted CI and real Windows World State verification established.**

## Current verified baseline

Current verified code baseline is commit `a4fdda91470e9ff856d74382e6ddd154697158b9`.

Hosted verification is green on Ubuntu and Windows: **80 connector + 415 core = 495 tests**. The gate runs in `halt`, with network disabled, no external-write authorization, no provider credentials, and tracked-tree mutation detection.

The Level-2 self-hosted Windows gate is also proven on the real local SQLite World State (workflow run `33898354899`): schema v3, integrity `ok`, 30 runs, 343 events, 15 checkpoints, 298 current entities, 15 projection scopes, 22 scope commits, zero stale scopes, zero active locks, replay matched digest `b4bd6c914c882afe8042afb5875879221dcdffb6933b8531dd408515aef91d7b`, network unused and semantic mutation false.

## Source state

### Moodle

Wave 1 is runtime-verified. Wave 2 currently authorizes only H5P discovery and SCORM package/SCO structure; both were live verified empty. Feedback, Database and Choice remain blocked pending separate gates. Gradebook remains advertised but runtime-denied (`nopermissions`). Forum reply and current Wiki reads remain rejected for semantic side-effect risk.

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
Level 2 self-hosted read-only World State verification: **verified live**.  
Level 2 remains manual-dispatch-only.

The next hardening target is a bounded Level-3 local verifier agent exposing named allowlisted operations and bounded evidence rather than broad host authority.

## Next sequence

1. Design and fixture-harden the Level-3 local verifier-agent contract.
2. Open the next narrow Moodle Wave-2 gate, preferring Feedback unless fresh audit evidence changes priority.
3. Prepare a separate Gmail live read-only provider gate.
4. Prepare the Google Calendar local read-only gate.
5. Import confirmed manual commitments through the existing explicit local apply boundary.
6. Continue Teams multipath coverage without false absence claims.

Phase 3 still does not authorize replacement of the established report or automations. Replacement requires repeated stable shadow runs, explicit source limitations and an explicit user decision.
