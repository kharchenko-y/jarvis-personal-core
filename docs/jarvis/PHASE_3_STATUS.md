# Jarvis — Phase 3 Status

Updated: **2026-09-04**  
Status: **Maximum-Context shadow operation active; Moodle Wave 2 is fully live-verified within its bounded structural privacy contract.**

## Current verified baseline

The current verified functional code baseline is commit `b3ef9e5023d43a231d906754a1207529132562b8`.

Hosted verification run `33908862740` is green on Ubuntu and Windows: **88 connector + 443 core = 531 tests**. The gate runs in `halt`, with network disabled, no external-write authorization, no provider credentials, and tracked-tree mutation detection.

The real Windows World State was then verified locally after the final Choice provider read. On commit `b3ef9e5023d43a231d906754a1207529132562b8`, `smoke-fallback.sqlite` passed schema v3 and integrity checks with 34 runs, 343 events, 18 checkpoints, 298 current entities, 18 projection scopes, 26 scope commits, zero stale scopes, zero active locks, replay matched digest `bec76285f51975768c61e6e41bb062cb3e7b2dcbbf6c252ff483f96f3ba644a3`, network unused and semantic mutation false. The verifier exited 0 in `halt` with network disabled and no provider secret present.

Level 3 keeps its integrated, hosted-verified one-shot verifier boundary. Its current named operation is `verify_world_state`; requests cannot supply arbitrary executables, paths, environment variables or argument vectors, provider credentials/write authority are rejected and child execution does not use shell interpolation. This remains deliberately **not** a persistent daemon, network transport, provider-credential bridge or general remote shell.

## Source state

### Moodle

Wave 1 remains runtime-verified.

Wave 2 has now completed its full separate-gate lifecycle for all five intentionally bounded structural surfaces:

| Surface | Live result | Run id |
| --- | --- | --- |
| H5P activity discovery | `verified_empty` | `1c7beef6-69f8-4722-b0e6-1f287861fa5a` |
| SCORM package/SCO structure | `verified_empty` | `f0ba01c8-4a9e-4e28-9c1f-1d685892a9e2` |
| Feedback form/question structure | `verified_empty` | `238e4c15-9627-4105-a3bd-acd346c44404` |
| Database activity/field schema | `verified_empty` | `964f577a-3714-43ed-b724-94a1f1891e88` |
| Choice/options structure | `verified_empty` | `e7f769f8-4ec9-44ec-b2e9-9a982efe1ffd` |

The current Wave-2 plan therefore reports five contract-ready surfaces, five provider-probe-authorized surfaces and zero surfaces blocked on authorization.

Each live result is scope-specific provider-backed emptiness. It does **not** mean Moodle has no other activities, attempts, submissions, responses or user-generated state. The privacy boundary remains strict: H5P attempts/results, SCORM launch/extradata/user tracking, Feedback responses/analysis/respondents, Database entries/user-generated contents and Choice aggregate results/authenticated-user response state remain excluded.

All three final local provider reads (Feedback, Database and Choice) completed with zero inserted/changed/restored/removed facts. Their local wrapper restored `JARVIS_OPERATION_MODE=halt`, `JARVIS_ALLOW_NETWORK=false` and removed the process token after each read. The final post-Choice replay proof also showed `semanticMutation=false`.

Gradebook remains advertised but runtime-denied (`nopermissions`). Forum reply and current Wiki reads remain rejected for semantic side-effect risk. Completing Wave 2 does not authorize widening these boundaries.

### Gmail / forwarded VU Outlook

Gmail read-only acquisition and health contracts are integrated in `main` and covered by offline verification. They provide bounded query/checkpoint logic, deduplication, MIME/body limits, transient raw-envelope handling, untrusted-content semantics and explicit health classification. No live Gmail OAuth or ingestion has occurred yet.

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
Trusted local manual World State verifier: **verified post-Choice on the real Windows SQLite state**.  
Level 3 bounded local verifier contract and one-shot boundary: **integrated and hosted-verified**.

Autonomy continues to increase through narrow named operations and bounded evidence, not arbitrary self-hosted command authority.

## Next sequence

1. Treat Moodle Wave 2 as closed and preserve its scope/privacy boundary; do not expand to additional Moodle APIs merely because these five reads succeeded.
2. Prepare the separate Gmail live `gmail.readonly` provider gate while keeping OAuth credentials local and out of GitHub Actions.
3. Prepare the Google Calendar local read-only OAuth/provider gate and require a post-ingestion replay/World State proof.
4. Import confirmed manual commitments through the existing explicit local apply boundary.
5. Continue Teams multipath coverage and cross-source correlation without false absence claims.
6. Add future Level-3 operations only one named, schema-bounded authority at a time.

Phase 3 still does not authorize replacement of the established report or automations. Replacement requires repeated stable shadow runs, explicit source limitations and an explicit user decision.
