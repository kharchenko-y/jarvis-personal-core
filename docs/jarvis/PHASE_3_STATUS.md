# Jarvis — Phase 3 Status

Updated: **2026-09-05**  
Status: **Academic shadow operation active. Moodle Maximum-Context Wave 2 is live-verified; Google Calendar has completed bounded live read, staged World State persistence, offline promotion into the canonical production World State, Morning Shadow consumption and conservative academic correlation; Gmail read-only provider proof and safety hardening are established, while the first real provider-backed Gmail World State stage remains the next local gate.**

## Current verified code baseline

The current verified functional code baseline is commit `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`.

Hosted verification run `33988388037` is green on Ubuntu and Windows. The later continuity-only `main` update at `01d7d48b00a022b2e6267fcb16fb743e819eb6a0` also passed hosted verification in run `33988596360`.

Normal safety state remains:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`
- no external-write authority
- no Gmail write authority
- no Calendar write authority
- provider content is untrusted and has no instruction authority

## Production World State

The older post-Choice proof on commit `b3ef9e5023d43a231d906754a1207529132562b8` remains useful as the historical pre-Calendar baseline: schema v3, integrity `ok`, replay matched, zero active locks and no semantic mutation.

It is **not** the latest production state anymore. Google Calendar was later promoted through the repository-owned offline production gate. The Calendar production proof records:

- status: `verified_production_calendar_state`
- production replay matched: `true`
- replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- SQLite integrity: `ok`
- schema version: `3`
- active locks: `0`
- Calendar registry projection: verified
- Calendar occurrence projection: verified
- Calendar registry entities: `4`
- bounded Calendar occurrences: `17`
- non-Calendar durable state unchanged: `true`
- promotion network used: `false`
- provider client instantiated: `false`
- external/Calendar write authority: `false`

Immutable proof: `docs/jarvis/proofs/GOOGLE_CALENDAR_PRODUCTION_PROMOTION_LIVE_PROOF_2026-09-05.md`.

## Source state

### Moodle

Wave 1 remains runtime-verified.

Wave 2 completed separate bounded live gates for all five selected structural surfaces:

| Surface | Live result | Run id |
| --- | --- | --- |
| H5P activity discovery | `verified_empty` | `1c7beef6-69f8-4722-b0e6-1f287861fa5a` |
| SCORM package/SCO structure | `verified_empty` | `f0ba01c8-4a9e-4e28-9c1f-1d685892a9e2` |
| Feedback form/question structure | `verified_empty` | `238e4c15-9627-4105-a3bd-acd346c44404` |
| Database activity/field schema | `verified_empty` | `964f577a-3714-43ed-b724-94a1f1891e88` |
| Choice/options structure | `verified_empty` | `e7f769f8-4ec9-44ec-b2e9-9a982efe1ffd` |

These are scope-specific provider-backed empty results, not blanket claims about Moodle activity or user state. Gradebook remains runtime-denied (`nopermissions`), not empty. Forum reply and current Wiki paths remain rejected because of semantic side-effect risk.

### Google Calendar

Calendar has moved beyond contract-only status.

Verified stages now include:

1. exact read-only OAuth scope `https://www.googleapis.com/auth/calendar.readonly`;
2. live registry connectivity: `4` calendars;
3. bounded occurrence read: `17` occurrences across `4` eligible calendars with a 1-day lookback and 14-day horizon;
4. first real provider persistence into a disposable World State stage;
5. independent offline stage verification;
6. explicit offline production promotion with retained backup/recovery evidence;
7. independent production Morning Shadow consumption proof;
8. conservative Calendar ↔ Moodle ↔ manual academic correlation integrated in `main`.

The production Morning Shadow proof deliberately preserved provider freshness semantics. At that verification point the retained Calendar observation had already exceeded the one-hour occurrence freshness policy, so Calendar appeared as `stale_verified` / `expired` and overall source health was `degraded`. Promotion did not fabricate a fresh provider read.

Role semantics in that proof were bounded:

- `4` calendars total
- `2` schedule-role calendars
- `2` reference-role calendars
- `17` bounded occurrences total
- `9` schedule-role occurrences allowed to block time
- `8` reference-role occurrences not automatically treated as busy-time authority

Immutable proof: `docs/jarvis/proofs/MORNING_SHADOW_CALENDAR_PRODUCTION_LIVE_PROOF_2026-09-05.md`.

Calendar write authority and global schedule-absence authority remain false.

### Gmail / forwarded VU Outlook

The Gmail path has several distinct evidence layers which must not be conflated:

1. **OAuth/provider connectivity — live verified.** Exact scope is `https://www.googleapis.com/auth/gmail.readonly`; bounded list + full-message GET were proven without returning/persisting/logging provider content through the connectivity probe.
2. **Bounded live acquisition dry-run — live verified.** A 7-day run matched/acquired `4` messages, with zero duplicate provider IDs, no pagination truncation and no body-coverage limitation. The checkpoint candidate was eligible but deliberately not persisted.
3. **Privacy-minimal Gmail receipt World State + offline verifier — integrated and hosted verified.** Reviewed High findings H1–H5 are closed: privacy-minimal receipts, source/account binding, query-contract checkpoint binding, atomic finalization and truthful carried-receipt freshness.
4. **Disposable staged-first World State gate — integrated and hosted verified, but not yet executed against the user's canonical local World State.** The first real Gmail provider persistence must still go to a fresh disposable stage only.
5. **Offline production promotion gate — integrated and hosted verified, but not locally executed.** It requires verified staged evidence, an explicit local apply decision, backup/candidate verification and rollback capability.
6. **Gmail → Morning Shadow health-only consumption — integrated and hosted verified.** Gmail may contribute privacy-minimal source-health / bounded delivery-presence evidence only. Semantic content and semantic recognition remain unavailable/unauthorized.
7. **Independent Gmail production → Morning Shadow verifier — integrated and hosted verified, but cannot be run on real Gmail production state until a real Gmail stage and separate production promotion exist.** It requires the full Gmail verifier to be `verified_promotable`, uses a read-only SQLite snapshot guard, rejects concurrent commits and requires the Morning Shadow semantic surface to remain unchanged by adding Gmail health evidence.

Gmail receipts still cannot create academic tasks, deadlines, announcements or schedule changes. A bounded zero-message result never proves global Gmail absence, Teams absence or complete forwarded VU Outlook absence.

### Teams / Microsoft 365

Teams remains multipath because direct VU Graph access may be unavailable. Teams signal/coverage contracts and the missed-activity mail bridge are integrated/offline verified. Authoritative Teams live ingestion is not established, and no fallback path may claim complete Teams absence.

### Manual commitments

The local manual source is implemented behind an explicit apply gate; the real source is still uninitialized. Confirmed resits remain:

- ATDS/CST — 2026-09-11 12:00 Europe/Vilnius
- ISDB — 2026-09-15 12:40 Europe/Vilnius

## Correlation policy

Calendar ↔ Moodle ↔ manual correlation is integrated and hosted-verified.

Only manually confirmed or exact/explainable links are automatic. Fuzzy title matching remains forbidden without review. Agreement is distinct from conflict. Earlier deadlines/exams, cancellations and other high-stakes disagreements are surfaced for review and never silently overwrite existing facts.

## Autonomous verification

- Level 1 hosted CI: **verified**.
- Level 2 self-hosted read-only World State verification: **verified live**, manual-dispatch-only.
- Level 3 bounded local verifier contract: **integrated and hosted-verified**.
- Arbitrary executable/path/env/argument authority remains forbidden.
- Provider credential bridges and general remote shell authority are not implemented.

Autonomy continues to increase through named bounded operations with explicit evidence, not unrestricted host control.

## Exact next sequence

1. Update the local checkout to current `main` and require a clean tree before any real Gmail World State operation.
2. With explicit user approval, create a **new** disposable Gmail stage from the trusted root `data/smoke-fallback.sqlite` using the repository-owned offline preflight. Do not overwrite an existing stage or manifest.
3. Execute exactly one bounded Gmail receipt ingestion against the disposable stage in `read_only + network=true`; restore the parent shell to `halt + network=false` in `finally`.
4. Immediately require the independent offline stage verifier: `verificationLineageValid=true`, SQLite integrity `ok`, active locks `0`, exact Gmail scope delta, checkpoint/query-contract binding, privacy allowlist, preserved non-Gmail durable digest and replay matched.
5. Treat successful staged Gmail ingestion as evidence only. Do **not** promote in the same step.
6. Only after separate review of the staged evidence, use the already-hosted-verified offline Gmail production promotion gate as a separate explicit local mutation decision.
7. Only after a real verified Gmail promotion, run the Gmail → Morning Shadow production verifier and require `snapshotConsistencyVerified=true`, `concurrentCommitDetected=false` and an unchanged semantic Morning Shadow surface.
8. Import confirmed manual ATDS/ISDB commitments through the explicit local apply gate as a separate bounded operation.
9. Preserve false-absence protections throughout.

Calendar production promotion, production Morning Shadow consumption and academic correlation are already completed evidence; do not recreate those gates merely because older documentation once described them as pending.

Phase 3 still does not authorize external provider writes or replacement of established production automations without a separate explicit decision.
