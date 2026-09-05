# Jarvis — Phase 3 Status

Updated: **2026-09-05**  
Status: **Maximum-Context shadow operation active; Moodle Wave 2 is fully live-verified, Gmail `gmail.readonly` connectivity and bounded acquisition dry-run are live-verified, all five reviewed Gmail/World-State High findings are closed, and the first provider-backed Gmail World State exercise is ready only as an explicitly approved disposable staged run.**

## Current verified baseline

The current verified functional code baseline is commit `a1a3077e6aaca3ac1a9ee078b8fc94ae5b26c8ac`.

Hosted verification run `33953871863` is green on Ubuntu and Windows. The gate runs in `halt`, with network disabled, no external-write authorization, no provider credentials and tracked-tree mutation detection.

The real Windows World State remains the last authoritative local state verified after the final Choice provider read. On commit `b3ef9e5023d43a231d906754a1207529132562b8`, `smoke-fallback.sqlite` passed schema v3 and integrity checks with 34 runs, 343 events, 18 checkpoints, 298 current entities, 18 projection scopes, 26 scope commits, zero stale scopes, zero active locks, replay matched digest `bec76285f51975768c61e6e41bb062cb3e7b2dcbbf6c252ff483f96f3ba644a3`, network unused and semantic mutation false. Later Gmail connectivity/acquisition proofs and hosted code verification did not authorize or perform a production Gmail World State refresh, so that historical local-state proof intentionally remains separately identified.

Level 3 keeps its integrated, hosted-verified one-shot verifier boundary. Its current named operation is `verify_world_state`; requests cannot supply arbitrary executables, paths, environment variables or argument vectors, provider credentials/write authority are rejected and child execution does not use shell interpolation. This remains deliberately **not** a persistent daemon, network transport, provider-credential bridge or general remote shell.

## Source state

### Moodle

Wave 1 remains runtime-verified.

Wave 2 has completed its full separate-gate lifecycle for all five intentionally bounded structural surfaces:

| Surface | Live result | Run id |
| --- | --- | --- |
| H5P activity discovery | `verified_empty` | `1c7beef6-69f8-4722-b0e6-1f287861fa5a` |
| SCORM package/SCO structure | `verified_empty` | `f0ba01c8-4a9e-4e28-9c1f-1d685892a9e2` |
| Feedback form/question structure | `verified_empty` | `238e4c15-9627-4105-a3bd-acd346c44404` |
| Database activity/field schema | `verified_empty` | `964f577a-3714-43ed-b724-94a1f1891e88` |
| Choice/options structure | `verified_empty` | `e7f769f8-4ec9-44ec-b2e9-9a982efe1ffd` |

The current Wave-2 plan reports five contract-ready surfaces, five provider-probe-authorized surfaces and zero surfaces blocked on authorization.

Each live result is scope-specific provider-backed emptiness. It does **not** mean Moodle has no other activities, attempts, submissions, responses or user-generated state. The privacy boundary remains strict: H5P attempts/results, SCORM launch/extradata/user tracking, Feedback responses/analysis/respondents, Database entries/user-generated contents and Choice aggregate results/authenticated-user response state remain excluded.

All three final local provider reads (Feedback, Database and Choice) completed with zero inserted/changed/restored/removed facts. Their local wrapper restored `JARVIS_OPERATION_MODE=halt`, `JARVIS_ALLOW_NETWORK=false` and removed the process token after each read. The final post-Choice replay proof also showed `semanticMutation=false`.

Gradebook remains advertised but runtime-denied (`nopermissions`). Forum reply and current Wiki reads remain rejected for semantic side-effect risk. Completing Wave 2 does not authorize widening these boundaries.

### Gmail / forwarded VU Outlook

The Gmail boundary now has four distinct levels of evidence, which must not be conflated:

1. **OAuth/provider connectivity — live verified.** Exact granted scope is `https://www.googleapis.com/auth/gmail.readonly`; local Desktop OAuth + PKCE bootstrap passed; refresh credential remains in a local gitignored credential file; access tokens are not persistently stored by the gate; `users.messages.list` and one bounded `users.messages.get?format=full` were proven live. The connectivity result was `verified_body_read`, with no provider message content returned to the operator, persisted or logged by the probe.
2. **Bounded live acquisition dry-run — live verified.** The 7-day proof was healthy and complete for its exact bounded query contract: 4 matched messages, 4 acquired messages, zero duplicate provider ids, no pagination truncation and no body-coverage limitation. The checkpoint candidate was eligible but deliberately not persisted. Provider content remained transient and untrusted, with no provider-content persistence/logging and both absence claims false.
3. **Privacy-minimal Gmail receipt World State implementation + offline verifier — integrated and hosted verified.** Durable receipts exclude raw message/body/HTML/header/address/URL/attachment data and carry no instruction, recognition or write authority. The Gmail-specific verifier is read-only/offline and checks exact source/scope, durable privacy contract, health/checkpoint consistency, replay eligibility and provider-verification lineage.
4. **Provider-backed World State ingestion — not yet executed.** The first such run is deliberately limited to a fresh disposable verified SQLite stage and still requires explicit user approval. Production World State ingestion remains unauthorized and unstarted.

The reviewed High findings are now all closed in the verified baseline:

| Finding | State | Acceptance invariant |
| --- | --- | --- |
| H1 privacy-minimal durable receipts | closed | no raw semantic/provider content or write/recognition authority becomes durable |
| H2 Gmail source/account binding | closed | provider account identity is bounded and checked before World State promotion |
| H3 query-contract checkpoint binding | closed | checkpoints cannot be reused silently across changed acquisition contracts |
| H4 atomic ingestion finalization | closed | complete-scope materialization, checkpoint/scope commit, run verification and lock release finalize atomically or roll back |
| H5 truthful carried-receipt freshness | closed | locally carried historical receipts preserve prior `lastVerifiedAt`/`lastRunId`; only an actual provider return may advance provider-verification freshness |

For H5, a first carry transition records only privacy-minimal internal verification-preservation lineage; repeated zero polls do not fabricate fresh provider confirmation or create unbounded carry-event churn. A later actual provider re-read records a distinct verification event. Replay reconstructs the carried/reverified lineage, and the Gmail verifier requires `verificationLineageValid=true`.

The repository-owned staged-first-live preflight uses verified SQLite backup semantics rather than copying one WAL-mode file, verifies source and stage replay, requires matching replay digests, refuses active locks/unsafe execution boundaries and never overwrites an existing stage target. Passing this preflight is evidence only; it is not production authorization.

### Teams / Microsoft 365

Teams remains multipath because direct VU Graph access may be unavailable. Teams signal, coverage and missed-activity mail contracts are fixture-verified. Gmail can provide bounded forwarded/missed-activity evidence, but no Gmail or fallback path may claim complete Teams absence. Authoritative Teams live ingestion is not established.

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

1. With explicit user approval, create a new disposable stage from the trusted local production World State using the repository-owned halt/network-off preflight.
2. Run exactly one bounded Gmail receipt ingestion with `read_only + network=true` against that disposable stage only. Never supply the production World State path to this first provider-backed ingestion.
3. Restore `halt + network=false` immediately and require: ingestion verified, active locks zero, SQLite integrity `ok`, Gmail verifier `verified_promotable` with `verificationLineageValid=true`, exact query-contract/checkpoint binding, privacy allowlist pass, expected Gmail-only scope delta and replay `matched=true`.
4. Treat a successful staged run as evidence only. Any production promotion requires a separate explicit decision; no automatic copy/merge from stage to production is allowed.
5. Preserve false-absence protections: healthy Gmail does not prove complete Teams or forwarded VU Outlook coverage.
6. Continue with the Google Calendar local read-only OAuth/provider gate and the confirmed manual commitment source as separate bounded workstreams.
7. Add future Level-3 operations only one named, schema-bounded authority at a time.

Phase 3 still does not authorize replacement of the established report or automations. Replacement requires repeated stable shadow runs, explicit source limitations and an explicit user decision.