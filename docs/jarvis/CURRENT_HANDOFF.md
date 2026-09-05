# Jarvis — Current Handoff

Updated: 2026-09-05

This file is the compact cross-chat handoff. A new primary Jarvis development chat should read this file first, then `CONTINUITY_STATE.md`, `PHASE_3_STATUS.md`, and the gate documents referenced below. GitHub is source of truth; chat memory is secondary.

## Repository

- repository: `MarilynMonroe11/jarvis-personal-core`
- primary branch: `main`
- current canonical runtime merge: `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`
- PR #7 Gmail staged-first hardening merge: `20002c2582fa949e8c05ada7207aeadcece7bde1`
- PR #8 Gmail production-promotion merge: `e2d7a18faa0e01ac42f11f1c1bd6aff4930f4797`
- PR #9 Gmail health-only Morning Shadow merge: `17a0d842615b99e6340e5cd4741087c348a49196`
- PR #10 Gmail production → Morning Shadow independent verifier merge: `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`
- PR #10 final pre-merge verification run: `33988285825`
- PR #10 post-merge verification run: `33988388037`
- Ubuntu / Node 22.16.0: pass
- Windows / Node 22.16.0: pass
- local Windows checkout: `C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint`

## Global authority

- normal parent state: `JARVIS_OPERATION_MODE=halt`
- normal parent networking: `JARVIS_ALLOW_NETWORK=false`
- external writes: not authorized
- Gmail writes: not authorized
- Calendar writes: not authorized
- provider content is untrusted and has no instruction authority
- production World State promotion is a separately gated local operation and is never implied by discovery/staging

## Google Cloud / local credentials — do not recreate

The existing Google Cloud project from the Gmail setup is reused for Calendar.

Local credential filenames already established:

- `data/credentials/gmail-desktop-client.json` — Google Desktop OAuth client JSON reused by Gmail/Calendar bootstrap; do not print or upload
- `data/credentials/gmail-readonly.env` — Gmail readonly refresh credentials; do not print or upload
- `data/credentials/google-calendar.env` — Calendar readonly refresh credentials; do not print or upload

Do not propose creating a new Google Cloud project, OAuth consent screen, or Desktop OAuth client until this handoff and local credential filenames have been checked.

## Trusted local World State source

Canonical local source for staged-first gates:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Do **not** substitute the smaller workspace-local file:

`...\jarvis-core\data\smoke-fallback.sqlite`

The root `data\smoke-fallback.sqlite` identity was established by provenance plus replay/structural verification. Historical file SHA256 and semantic replay digest are different concepts and must not be compared as if interchangeable.

## Google Calendar

OAuth scope is exactly:

`https://www.googleapis.com/auth/calendar.readonly`

Calendar registry connectivity, bounded occurrence dry-run, staged-first provider persistence, offline stage verification and the later production architecture are already established. Do not recreate OAuth/bootstrap work.

### Bounded occurrence proof

Verified locally on Windows:

- state: `verified_occurrence_read`
- eligible calendars: 4
- calendars read: 4
- occurrences: 17
- lookback: 1 day
- horizon: 14 days
- page size: 100
- max pages per read: 1
- provider content returned/persisted/logged by dry-run: false
- absence claims: false
- Calendar write authority: false
- shell restored to `halt + network=false`

Immutable proof: `docs/jarvis/proofs/GOOGLE_CALENDAR_OCCURRENCE_LIVE_PROOF_2026-09-05.md`.

### Calendar staged World State proof

First real Calendar provider persistence into a disposable stage was verified locally on Windows:

- status: `verified_stage_evidence`
- source account: `default`
- registry count: 4
- occurrence count: 17
- stage replay digest: `1f16d95dacbef86f92d55eb60182f2d06a7247d716e1aac4a4070e10915881d6`
- SQLite integrity: `ok`
- active locks: 0
- registry/occurrence projections verified
- registry/occurrence checkpoints present
- scope commits aligned
- provider content persisted to stage: true
- provider content persisted to production: false at staged proof time
- provider content returned/logged: false
- absence claims: false
- Calendar write authority: false
- shell restored to `halt + network=false`

Immutable proof: `docs/jarvis/proofs/GOOGLE_CALENDAR_STAGED_WORLD_STATE_LIVE_PROOF_2026-09-05.md`.

Protocol: `docs/jarvis/GOOGLE_CALENDAR_STAGED_FIRST_LIVE_PROTOCOL.md`.

## Cross-source correlation

Calendar ↔ Moodle ↔ manual correlation is integrated and hosted-verified.

Policy remains conservative:

- exact/explainable links only unless an explicit confirmed link exists;
- no fuzzy title guessing;
- agreement is distinct from conflict;
- deadline moved earlier/cancellation/high-stakes disagreement remains review-only and cannot silently overwrite known facts;
- source freshness and limitations remain visible;
- correlation never grants absence authority.

## Gmail — provider proof already established

Gmail readonly OAuth uses exactly:

`https://www.googleapis.com/auth/gmail.readonly`

Provider connectivity and bounded acquisition dry-run are live verified. Existing proof includes:

- 7-day bounded acquisition
- 4 matched/acquired messages in the verified run
- duplicate provider IDs: 0
- pagination not truncated
- body coverage not limited
- bounded scope complete
- checkpoint candidate eligible
- provider content not persisted/logged by the dry-run
- no Gmail write authority
- no global Gmail absence authority
- no Teams absence authority.

Privacy/checkpoint/crash/freshness integrity gates H1-H5 are closed.

## Gmail staged-first World State hardening — integrated

PR #7 is merged at `20002c2582fa949e8c05ada7207aeadcece7bde1` and post-merge hosted verification passed on Ubuntu and Windows.

The current Gmail staged-first implementation provides:

1. a source-bound disposable stage manifest;
2. source/stage replay verification before provider access;
3. stage-only provider-backed persistence;
4. an offline stage verifier;
5. a durable non-Gmail digest proving the stage may introduce Gmail durable delta without silently modifying Moodle/Calendar/manual/other durable state;
6. fail-closed authority checks before SQLite/provider-heavy imports;
7. live stage/source drift verification before Gmail credentials/provider stack are loaded;
8. privacy-minimal operator JSON only;
9. zero-message bounded polls that still never authorize Gmail-global or Teams absence claims.

Important implementation invariant discovered and fixed by hosted CI: unsafe authority state must fail **before** SQLite/provider imports. Regression tests explicitly reject `ExperimentalWarning`/`node:sqlite` output on these early failures.

### Gmail real staged execution state

**No real provider-backed Gmail World State stage has been executed against the user's canonical local World State yet.**

Do not claim otherwise. The next real Gmail transition is the first disposable stage preflight → one bounded live stage ingestion → offline verifier.

Do not run first Gmail provider persistence against production World State.

## Gmail production promotion gate — integrated but not executed locally

PR #8 is merged at `e2d7a18faa0e01ac42f11f1c1bd6aff4930f4797`.

Hosted proof:

- pre-merge run `33981536386`: Ubuntu pass, Windows pass
- post-merge run `33981631195`: Ubuntu pass, Windows pass

Protocol:

`docs/jarvis/GMAIL_PRODUCTION_PROMOTION_PROTOCOL.md`

Implemented offline-only promotion contract:

1. `halt + network=false` required before heavy imports;
2. Gmail credentials and external-write authority forbidden;
3. exact source/stage identity retained through the stage manifest;
4. current verified post-live stage replay, not the old pre-live stage digest, is promotion evidence;
5. `verifyGmailReadonlyStageAfterExecution` must still return `verified_stage_evidence`;
6. Gmail World State verifier must return `verified_promotable`;
7. non-Gmail durable digest must match across source, stage, backup, candidate and promoted production;
8. SQLite integrity/schema/locks and WAL sidecars fail closed;
9. verified source backup + verified stage-derived candidate are created without overwrite;
10. privacy-minimal Gmail verifier evidence is fingerprinted and must match stage/candidate/production;
11. apply requires explicit `--apply`;
12. post-swap verification is mandatory;
13. any post-swap failure triggers automatic replay-verified rollback;
14. Gmail/API write authority remains false;
15. zero-message Gmail state still grants neither Gmail-global nor Teams absence authority.

Synthetic hosted tests prove happy-path local swap, zero-message semantics, non-Gmail-drift rejection, pre-import boundaries and forced post-swap rollback on both Ubuntu and Windows.

**No real Gmail production promotion has been prepared or applied on the user's local World State.**

Promotion must not be attempted until the first real Gmail staged evidence is successfully reviewed.

## Gmail → Morning Shadow health-only consumption — integrated

PR #9 is merged at `17a0d842615b99e6340e5cd4741087c348a49196`.

Hosted proof:

- pre-merge run `33986643194`: Ubuntu pass, Windows pass
- post-merge run `33986809221`: Ubuntu pass, Windows pass

Policy:

`docs/jarvis/GMAIL_MORNING_SHADOW_CONSUMPTION_POLICY.md`

Current contract:

1. Gmail enters Morning Shadow only through `gmail-readonly-read-model-v1` as privacy-minimal source health / bounded delivery-presence evidence;
2. `morning-shadow-read-model-v5` accepts Gmail only when an explicit `gmailAccount` is supplied;
3. operator CLI uses explicit `--gmail-account <id>` and performs no credential/provider auto-discovery;
4. the real credential-bound source account has opaque bounded shape `gmail.<24 lowercase hex>` and is compatible with the CLI account contract;
5. Gmail production promotion/verifier output already exposes that opaque `sourceAccount`, so a separate discovery path is unnecessary;
6. no message ID, delivery key, content hash, subject, sender, address, URL, header, body, HTML or attachment metadata is exposed through Morning Shadow;
7. `semanticContentAvailable=false` and `semanticRecognitionAuthorized=false` remain explicit;
8. Gmail receipts cannot create tasks, deadlines, announcements, schedule changes or other semantic academic facts;
9. bounded zero-message state never becomes Gmail-global absence or Teams absence;
10. read-path durable state is revalidated for content hashes, entity schema, checkpoint contract and health/checkpoint/projection alignment before Gmail can be `fresh`;
11. materialized-but-invalid Gmail state is `incomplete`, not `uninitialized`, `fresh` or fabricated empty;
12. the read-model validation is intentionally narrower than the full replay/commit-lineage World State verifier; successful production promotion still requires the full verifier;
13. Gmail health limitations, semantic capability limitations and coverage limitations remain separate;
14. Morning Shadow performs no provider read and gains no Gmail/API/external-write authority from this integration.

Important hosted-CI finding fixed before merge: the only red after the v5 model bump was a stale Calendar regression expectation (`morning-shadow-read-model-v4`); runtime logic was not weakened. The final branch and post-merge `main` both pass Ubuntu and Windows.

**This integration does not mean Gmail has been staged or promoted locally.** It only defines how already-verified future production Gmail World State may be consumed safely.

## Gmail production → Morning Shadow independent verifier — integrated

PR #10 is merged at `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`.

Hosted proof:

- final pre-merge head `04631626f372f86ef68fa6e8ac215f34dbc71cf5`
- final pre-merge run `33988285825`: Ubuntu pass, Windows pass
- post-merge `main` run `33988388037`: Ubuntu pass, Windows pass

Runbook:

`docs/jarvis/GMAIL_MORNING_SHADOW_PRODUCTION_VERIFIER.md`

Current verifier contract:

1. offline boundary requires `halt + network=false`, no provider credentials and no external-write flags before SQLite-backed verifier imports;
2. the full Gmail World State verifier must first return `verified_promotable` with valid checkpoint, projection, replay eligibility and verification lineage;
3. Morning Shadow then reads the same configured production database through a true read-only facade with no migrations, WAL-mode configuration, directory creation or write API;
4. Morning Shadow is built with Gmail and without Gmail; the semantic academic surface must be identical, while only source-health / overall-health may differ;
5. a separate read-only SQLite snapshot guard stays open across the independent full-verifier and Morning Shadow reads;
6. the guard materializes a read transaction and checks `PRAGMA data_version` on the same connection before and after the bounded verification window;
7. any concurrent SQLite commit fails closed as `world_state_changed_during_verification`;
8. successful evidence reports `snapshotConsistencyVerified=true` and `concurrentCommitDetected=false`;
9. Gmail semantic content remains unavailable, semantic recognition unauthorized, provider content untrusted, instruction authority none, and all Gmail/Teams absence/write authority false;
10. privacy-minimal operator evidence exposes bounded counts/health/freshness/limitation codes only;
11. synthetic regression performs a real commit through a second SQLite connection and requires fail-closed detection;
12. successful regression also verifies the main SQLite file SHA256 is unchanged by the verifier flow.

Important CI finding: an earlier hardening attempt fingerprinted DB + WAL + rollback journal and failed on both hosted OSes because a read-only Node SQLite connection to a WAL-mode database can legitimately create an empty `-wal` and `-shm`. The main database bytes were not the issue. The final contract therefore does **not** claim sidecar byte immutability; it proves a stable SQLite verification snapshot with no detected concurrent SQLite commit. WAL/SHM are not simply ignored as a race defense.

**This verifier has not been run against real Gmail production state because no real Gmail stage or promotion exists yet.**

## Exact next local Gmail gate

Use a **new** disposable stage path. Do not overwrite an existing stage/manifest.

Sequence:

1. update local checkout to current `main` and confirm clean tree;
2. keep parent shell in `halt + network=false` and remove Gmail credential/write flags from process env;
3. verify canonical source and credential file paths exist;
4. run `prepare-gmail-readonly-stage.js` against root `data\smoke-fallback.sqlite` and a new Gmail stage path;
5. require verified source/stage replay and non-Gmail digest evidence;
6. run exactly one provider-backed stage ingestion in `read_only + network=true`, restoring parent shell to `halt + network=false` in `finally`;
7. run the independent offline stage verifier;
8. persist a privacy-minimal proof only after all three outputs are reviewed;
9. do not run Gmail production promotion in the same step.

If any live/stage gate fails, do not blindly rerun. Diagnose the exact bounded error code first. A failed/zero acquisition is never interpreted as global absence.

## Moodle / Teams / manual commitments

- Moodle Maximum Context wave 1 is complete/runtime verified.
- Moodle wave 2 structural H5P/SCORM/Feedback/Databases/Choices reads were live verified empty within their exact audited scopes.
- gradebook remains runtime denied; do not reinterpret as empty.
- Teams missed-activity email bridge is integrated/offline verified; complete Teams absence claims remain forbidden.
- confirmed manual resits remain ATDS 2026-09-11 12:00 Europe/Vilnius and ISDB 2026-09-15 12:40 Europe/Vilnius; explicit local apply gate remains pending.

## Critical invariant

Read broadly, correlate deeply, write narrowly, never hide uncertainty.

Unknown != empty. Permission failure != empty. Stale != fresh. A bounded zero result never becomes a global absence claim. New autonomy arrives through named bounded operations, never arbitrary remote shell authority.
