# Jarvis — Phase 3 Status

Updated: **2026-09-05**  
Status: **Maximum-Context shadow operation active; Moodle Wave 2 is fully live-verified, Google Calendar has completed verified production promotion and production Morning Shadow consumption, Gmail `gmail.readonly` connectivity/bounded acquisition and the full staged/promotion/Morning-Shadow verification architecture are hosted-verified, while the first real provider-backed Gmail World State stage remains the next explicitly approved local live gate.**

## Current verified baseline

The current verified functional code baseline is commit `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`.

Hosted verification run `33988388037` is green on Ubuntu and Windows. The gate runs in `halt`, with network disabled, no external-write authorization, no provider credentials and tracked-tree mutation detection.

The historical pre-Calendar trusted Windows World State proof remains the post-Choice state on commit `b3ef9e5023d43a231d906754a1207529132562b8`: schema v3, integrity `ok`, 34 runs, 343 events, 18 checkpoints, 298 current entities, 18 projection scopes, 26 scope commits, zero stale scopes, zero active locks, replay matched digest `bec76285f51975768c61e6e41bb062cb3e7b2dcbbf6c252ff483f96f3ba644a3`, network unused and semantic mutation false. It is retained as historical evidence and must not be mistaken for the latest production state after the later Calendar promotion.

Google Calendar later completed a separately gated offline production promotion into the canonical local World State and independent production Morning Shadow verification. Gmail has not yet performed a real provider-backed World State stage or production promotion, so Gmail evidence remains connectivity/acquisition plus hosted-verified architecture only.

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

### Google Calendar

Google Calendar is no longer an offline-only or staged-only source.

Verified provider/stage evidence:

- exact OAuth scope: `https://www.googleapis.com/auth/calendar.readonly`;
- local OAuth/bootstrap: verified;
- registry read: 4 calendars;
- bounded occurrence proof: 17 occurrences across 4 calendars, 1-day lookback, 14-day horizon;
- first provider-backed World State persistence: disposable stage only, `verified_stage_evidence`;
- stage replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`;
- no Calendar or external write authority;
- no schedule/global absence authority.

Calendar then completed a separately gated offline production promotion into canonical local `data/smoke-fallback.sqlite`:

- status: `verified_production_calendar_state`;
- production replay matched the verified stage;
- non-Calendar durable state unchanged;
- SQLite integrity `ok`, schema v3, active locks 0;
- registry projection/checkpoint/commit aligned;
- occurrence projection/checkpoint/commit aligned;
- 4 calendars and 17 occurrences present;
- verified backup, rollback archive and staged evidence retained;
- promotion used no provider/network read and granted no Calendar/external write authority.

Immutable production proof: `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`.

Canonical production Calendar World State was then independently consumed by Morning Shadow:

- status: `verified_calendar_morning_shadow_integration`;
- counts: 4 calendars / 17 occurrences;
- 2 schedule-role calendars / 2 reference-role calendars;
- 9 schedule-role occurrences / 8 reference-role occurrences;
- 9 time-blocking occurrences;
- Calendar freshness at proof time was expired, producing `stale_verified` rather than fabricated freshness;
- no provider read, credentials, production mutation or Calendar/external write authority occurred during verification.

Immutable Morning Shadow proof: `docs/jarvis/proofs/MORNING_SHADOW_CALENDAR_PRODUCTION_LIVE_PROOF_2026-09-05.md`.

Calendar ↔ Moodle ↔ manual academic correlation is integrated and hosted-verified. Automatic identity remains limited to explicit-confirmed or exact-normalized unique links; fuzzy guessing and silent resolution of high-stakes conflicts remain forbidden.

### Gmail / forwarded VU Outlook

The Gmail boundary now has several distinct evidence levels which must not be conflated:

1. **OAuth/provider connectivity — live verified.** Exact granted scope is `https://www.googleapis.com/auth/gmail.readonly`; local Desktop OAuth + PKCE bootstrap passed; refresh credential remains in a local gitignored credential file; `users.messages.list` and a bounded `users.messages.get?format=full` were proven live. Provider message content was not returned to the operator, persisted or logged by the connectivity probe.
2. **Bounded live acquisition dry-run — live verified.** The 7-day proof was healthy and complete for its exact query contract: 4 matched/acquired messages, zero duplicate provider ids, no pagination truncation and no body-coverage limitation. Checkpoint candidate eligible, deliberately not persisted. Provider content remained transient/untrusted; absence claims remained false.
3. **Privacy-minimal Gmail receipt World State + offline verifier — integrated/hosted verified.** H1 privacy, H2 account binding, H3 query/checkpoint binding, H4 atomic finalization and H5 truthful carried freshness are closed.
4. **Disposable staged-first execution path — integrated/hosted verified, real local provider-backed stage not yet executed.** Source-bound stage manifest, replay-safe SQLite backup, non-Gmail durable digest, stage-only persistence, offline verifier, fail-before-provider authority checks and drift detection are implemented.
5. **Offline production promotion gate — integrated/hosted verified, not executed locally.** Exact source/stage binding, verified backup/candidate, explicit apply, post-swap verification and replay-verified rollback are implemented.
6. **Gmail health-only Morning Shadow consumption — integrated/hosted verified.** No message body/subject/sender/address/URL or semantic content enters Morning Shadow; Gmail may contribute bounded health/delivery-presence evidence only.
7. **Independent production Gmail → Morning Shadow verifier — integrated/hosted verified, not executable on real Gmail production state yet because no real Gmail stage/promotion exists.** It requires full Gmail `verified_promotable` evidence, read-only SQLite access, snapshot consistency via `PRAGMA data_version`, fail-closed concurrent-commit detection, and semantic-surface invariance with/without Gmail.

Current Gmail safety semantics remain:

- semantic content unavailable;
- semantic recognition unauthorized;
- provider content untrusted/instruction authority none;
- Gmail/global/Teams absence authority false;
- Gmail/external write authority false;
- locally carried receipts do not gain fabricated provider-verification freshness;
- zero-message bounded polls never become global absence claims.

The first real provider-backed Gmail World State stage remains **not executed** and requires explicit user approval. Production Gmail promotion remains a later, separately reviewed decision.

### Teams / Microsoft 365

Teams remains multipath because direct VU Graph access may be unavailable. Teams signal, coverage and missed-activity mail contracts are fixture-verified. Gmail can provide bounded forwarded/missed-activity evidence, but no Gmail or fallback path may claim complete Teams absence. Authoritative Teams live ingestion is not established.

### Manual commitments

The local manual source is implemented with an explicit apply gate; the real source is still uninitialized. Confirmed resits remain ATDS/CST on 2026-09-11 12:00 and ISDB on 2026-09-15 12:40 (Europe/Vilnius).

## Correlation policy

Only manually confirmed or exact-normalized unique course links are automatic. Fuzzy links require review. Critical academic conflicts are surfaced and never auto-resolved. Calendar deadline/reference material is not blanket busy time; source role, freshness and limitations remain visible.

## Autonomous verification

Level 1 hosted CI: **verified**.  
Level 2 self-hosted read-only World State verification: **verified live** and remains manual-dispatch-only.  
Trusted historical manual World State verifier: **verified post-Choice on the real Windows SQLite state**.  
Level 3 bounded local verifier contract and one-shot boundary: **integrated and hosted-verified**.

Autonomy continues to increase through narrow named operations and bounded evidence, not arbitrary self-hosted command authority.

## Next sequence

1. Pull current `main` locally and confirm a clean tree before any real Gmail World State operation.
2. With explicit user approval, create a **new** disposable Gmail stage from canonical root `data/smoke-fallback.sqlite`; do not overwrite an existing stage/manifest.
3. Run exactly one bounded Gmail receipt ingestion in `read_only + network=true` against that disposable stage only; restore the parent shell to `halt + network=false` in `finally`.
4. Immediately require the independent offline Gmail stage verifier: `verificationLineageValid=true`, SQLite integrity `ok`, active locks 0, exact Gmail scope delta, query/checkpoint binding, privacy allowlist, preserved non-Gmail durable digest and replay matched.
5. Treat a successful stage as evidence only. Do **not** perform production promotion in the same step.
6. Only after separate review/approval may the existing offline Gmail production promotion gate be used. Only after a verified real promotion may the Gmail → Morning Shadow production verifier be run against real Gmail production state.
7. Preserve false-absence protections throughout: healthy/zero Gmail does not prove complete Gmail-global, Teams or forwarded VU Outlook absence.
8. Import confirmed manual ATDS/ISDB commitments through the explicit local apply gate as a separate bounded workstream.
9. Add future Level-3 operations only one named, schema-bounded authority at a time.

Phase 3 still does not authorize replacement of the established report or automations. Replacement requires repeated stable shadow runs, explicit source limitations and an explicit user decision.
