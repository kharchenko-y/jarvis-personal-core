# Jarvis — Phase 3 Status

Updated: **2026-09-04**  
Status: **Maximum-Context shadow operation active; Moodle Wave 2 is fully live-verified, and the local Gmail `gmail.readonly` OAuth/body-read provider boundary is now live-verified.**

## Current verified baseline

The current verified functional code baseline is commit `88b1dfc4600d1115dee8b76d4ba30998203f2438`.

Hosted verification run `33915470323` is green on Ubuntu and Windows: **88 connector + 463 core = 551 tests**. The gate runs in `halt`, with network disabled, no external-write authorization, no provider credentials, and tracked-tree mutation detection.

The real Windows World State remains the last authoritative local state verified after the final Choice provider read. On commit `b3ef9e5023d43a231d906754a1207529132562b8`, `smoke-fallback.sqlite` passed schema v3 and integrity checks with 34 runs, 343 events, 18 checkpoints, 298 current entities, 18 projection scopes, 26 scope commits, zero stale scopes, zero active locks, replay matched digest `bec76285f51975768c61e6e41bb062cb3e7b2dcbbf6c252ff483f96f3ba644a3`, network unused and semantic mutation false. The newer Gmail connectivity proof did not modify World State, so that authoritative-state baseline intentionally remains unchanged.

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

The Gmail read-only acquisition and health contracts remain integrated and offline-verified. The first real provider gate is now also live-verified on the trusted local Windows host.

Verified local OAuth/provider facts:

- exact granted scope: `https://www.googleapis.com/auth/gmail.readonly`;
- local Desktop OAuth + PKCE bootstrap: passed;
- refresh credential stored only in the local gitignored credential file;
- access token persisted: no;
- `users.messages.list`: proven live;
- one bounded `users.messages.get?format=full`: proven live;
- connectivity result: `verified_body_read`;
- provider message content returned to the operator: no;
- provider message content persisted or logged by the connectivity probe: no;
- external-write authority: false;
- Gmail absence claim: forbidden;
- Teams absence claim: forbidden;
- parent shell returned to `halt` with network disabled.

This is deliberately only a provider-access proof. It does not prove complete forwarding, production query completeness, semantic extraction, checkpoint advancement or authoritative World State ingestion.

A separate bounded live acquisition dry-run is now prepared in `main`. Its conservative routing hints are `from:vu.lt` and `subject:(Microsoft Teams)`. It uses the existing bounded planner and transient MIME path, emits counts/status only, downloads no attachments, persists no provider content, persists no checkpoint and leaves both absence claims false. Trusted local proof of this dry-run is the next Gmail gate.

### Teams / Microsoft 365

Teams remains multipath because direct VU Graph access may be unavailable. Teams signal, coverage and missed-activity mail contracts are fixture-verified. The Gmail path may transiently recognize Teams missed-activity mail during the prepared dry-run, but no fallback path may claim complete absence and authoritative live ingestion is not yet established.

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

1. Run the prepared Gmail bounded live acquisition dry-run against the trusted local OAuth credential; require healthy, complete bounded enumeration without provider-content/checkpoint persistence.
2. Only after a clean dry-run, design a separate authoritative Gmail normalization/checkpoint/World-State gate and require replay verification after its first authoritative refresh.
3. Preserve false-absence protections: a healthy Gmail path does not prove complete Teams or forwarded VU Outlook coverage.
4. Prepare the Google Calendar local read-only OAuth/provider gate and require a post-ingestion replay/World State proof.
5. Import confirmed manual commitments through the existing explicit local apply boundary.
6. Add future Level-3 operations only one named, schema-bounded authority at a time.

Phase 3 still does not authorize replacement of the established report or automations. Replacement requires repeated stable shadow runs, explicit source limitations and an explicit user decision.
