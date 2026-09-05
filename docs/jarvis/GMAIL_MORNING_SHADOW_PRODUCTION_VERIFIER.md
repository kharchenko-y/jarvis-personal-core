# Gmail → Morning Shadow Production Verifier

Updated: 2026-09-05

This document defines the offline verification step for consuming an already-promoted Gmail World State scope through Morning Shadow.

It does **not** authorize Gmail staging, production promotion, provider access, Gmail writes, external writes, semantic recognition, or absence claims.

## Purpose

After a future Gmail production promotion has been independently completed and reviewed, Jarvis may verify that the promoted Gmail scope is consumed only as privacy-minimal source health.

The verifier must prove all of the following before returning success:

1. the full Gmail World State verifier returns `verified_promotable`;
2. Gmail checkpoint, projection, replay eligibility and verification lineage remain valid;
3. Morning Shadow reads the same production database through a read-only facade;
4. the Morning Shadow semantic academic surface is identical with Gmail enabled and disabled;
5. Gmail may affect only source-health / overall-health surfaces;
6. Gmail semantic content remains unavailable and semantic recognition remains unauthorized;
7. Gmail-global and Teams absence authority remain false, including after a bounded zero-message poll;
8. no provider read, credentials, network access or write authority is used;
9. no concurrent SQLite commit occurs during the independent verifier + Morning Shadow read window.

## Offline boundary

The operator boundary is fail-closed and must be established before SQLite-backed verifier imports:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`
- Gmail/provider credential environment values absent
- external-write authorization flags absent

The verifier does not load Gmail OAuth credentials and does not instantiate a Gmail provider client.

## Operator command

The CLI is:

```text
node .\jarvis-core\src\cli\verify-morning-shadow-gmail-production.js --gmail-account <opaque-source-account>
```

The database path is the normal configured Jarvis production World State path. The Gmail account argument is the bounded opaque `sourceAccount` returned by the verified Gmail promotion / World State evidence; it must not be guessed from an email address.

Do not run this verifier as a substitute for staging or promotion. It requires an already-materialized promotable Gmail production scope.

## Snapshot consistency contract

The verifier uses a separate read-only SQLite snapshot guard around the full Gmail verifier and Morning Shadow reads.

The guard:

1. opens SQLite with `readOnly: true`;
2. enables `PRAGMA query_only = ON`;
3. starts and materializes a read transaction;
4. records `PRAGMA data_version` on that same connection;
5. keeps the snapshot open while the independent read paths execute;
6. commits the read transaction;
7. checks `PRAGMA data_version` again before the guard closes.

If another SQLite connection committed during the verification window, the version changes and verification fails closed with:

`world_state_changed_during_verification`

Successful evidence reports:

- `snapshotConsistencyVerified=true`
- `concurrentCommitDetected=false`

### Why raw WAL fingerprints are not used

A pre-merge hardening attempt fingerprinted the database plus WAL / rollback-journal sidecars before and after verification. Hosted CI correctly exposed that this was too strong in the wrong way: opening a WAL-mode SQLite database with a read-only Node `DatabaseSync` connection can legitimately create an empty `-wal` file and the `-shm` coordination file even though the main database bytes and durable World State have not changed.

Therefore:

- empty WAL/SHM housekeeping is **not** treated as a World State mutation;
- WAL contents are **not** simply ignored as a race defense;
- concurrent durable SQLite commits are detected through the same-connection snapshot / `data_version` contract instead.

This verifier does not claim arbitrary filesystem byte immutability. It claims a stable SQLite verification snapshot with no detected concurrent SQLite commit during the bounded verification window.

## Read-only guarantees

The Morning Shadow side uses `read-only-store.js`, which exposes only the read methods needed by local read models. It does not expose migrations, directory creation, journal-mode configuration or write-capable store operations.

Regression tests also compare the main SQLite file SHA256 before and after the successful synthetic verifier flow. This is a test-level no-mutation assertion; hashes are not exposed in operator output.

## Privacy and authority

Successful operator evidence remains privacy-minimal. It may contain bounded counts, health/freshness state and limitation codes, but must not expose provider message IDs, thread IDs, subjects, senders, addresses, URLs, body/HTML content, attachment metadata, OAuth credentials or the production database path.

The verifier always keeps these authority values false:

- `semanticContentAvailable`
- `semanticRecognitionAuthorized`
- `externalWriteAuthorized`
- `gmailWriteAuthorized`
- `absenceClaimAllowed`
- `teamsAbsenceClaimAllowed`

Provider content remains `untrusted` with `instructionAuthority=none`.

## Hosted verification

PR #10: `feat: verify Gmail health-only Morning Shadow production consumption`

- final pre-merge head: `04631626f372f86ef68fa6e8ac215f34dbc71cf5`
- final pre-merge workflow: `33988285825`
  - Ubuntu / Node 22.16.0: pass
  - Windows / Node 22.16.0: pass
- merge commit: `f1f95804cc5c8f2a16bd0a5f92273bb226d8b705`
- post-merge `main` workflow: `33988388037`
  - Ubuntu / Node 22.16.0: pass
  - Windows / Node 22.16.0: pass

The synthetic race regression performs a real commit through a second SQLite connection and requires the snapshot guard to reject it.

## Local execution state

As of 2026-09-05, no real provider-backed Gmail World State stage and no real Gmail production promotion have been executed against the user's canonical local World State.

Therefore this production-consumption verifier has not been run against real promoted Gmail production state either.

The next real Gmail gate remains disposable stage preflight → one bounded provider-backed stage ingestion → independent offline stage verification. Promotion and this verifier come only after that evidence is reviewed.
