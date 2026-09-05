# Gmail Staged-Live Operator Gate

Updated: 2026-09-05

## Purpose

This gate reduces operator error during the first real provider-backed Gmail World State stage.

It does **not** replace the existing disposable stage preflight. The operator still prepares and reviews a fresh stage first.

The new gate begins only after that stage already exists and has a valid `.gmail-stage.json` binding manifest.

## Parent-process boundary

The operator shell must remain:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

Gmail credential environment values must be absent.

External-write flags must be absent, including values such as `JARVIS_ALLOW_WRITES=false`; the operator gate intentionally treats their presence as ambiguous and fails closed.

The gate never changes the parent shell environment.

## Child-process model

The gate creates exactly two bounded Node child processes:

1. **live staged child**
   - `JARVIS_OPERATION_MODE=read_only`
   - `JARVIS_ALLOW_NETWORK=true`
   - fixed repository CLI: `ingest-gmail-readonly-stage.js`
   - Gmail credentials loaded only from the explicit local env file after stage/source pre-execution verification

2. **offline verifier child**
   - `JARVIS_OPERATION_MODE=halt`
   - `JARVIS_ALLOW_NETWORK=false`
   - fixed repository CLI: `verify-gmail-readonly-stage.js`
   - no provider credentials loaded

The operator cannot substitute arbitrary executables, commands or child paths.

## Child environment minimization

Children do not inherit the full operator environment.

Only a small allowlist of OS/runtime/network variables is forwarded, such as PATH, temporary-directory variables, user-home variables, proxy configuration, locale/timezone, certificate paths, and `JARVIS_LOG_LEVEL`.

Unrelated secrets such as Calendar, Moodle, GitHub or other token/credential variables are not forwarded.

The live child obtains Gmail OAuth material only from the configured `gmail-readonly.env` file through the existing Gmail runtime.

## Pre-live revalidation

Before the live child is started, the parent gate re-runs the repository-owned Gmail stage pre-execution verifier.

This proves, before any credential file is loaded:

- stage path still matches its manifest;
- source path still matches its manifest;
- source replay still matches preflight evidence;
- stage replay still matches preflight evidence;
- source and stage non-Gmail durable state still match the preflight digest.

If drift is detected, the live child is never started.

## Post-live verification

A successful live child is not sufficient by itself.

The gate immediately runs the independent offline stage verifier and requires the two evidence sets to agree on:

- source account;
- stage replay digest;
- entity / receipt / health counts;
- health state;
- zero-message state;
- bounded scope completeness;
- projection status.

The gate additionally requires:

- `verified_stage_evidence`;
- source World State unchanged;
- non-Gmail state unchanged;
- SQLite integrity `ok`;
- schema version 3;
- active locks 0;
- Gmail verifier `verified_promotable`;
- checkpoint present and valid;
- query contract bound;
- bootstrap provenance present;
- projection valid;
- replay eligible;
- verification lineage valid;
- failure codes empty.

## Privacy and authority

Successful operator output remains privacy-minimal.

It may contain bounded counts, source-account hash, replay digest and health/status fields. It must not emit message IDs, thread IDs, subjects, senders, addresses, body/HTML content, URLs, attachment metadata, credential values, credential-file contents, stage paths or credential-file paths.

The gate requires all of these to remain false:

- provider content persisted to production;
- provider content returned to operator;
- provider content logged;
- raw body/HTML/header/address persistence;
- URL persistence;
- attachment download;
- external write authority;
- Gmail write authority;
- production World State write authority;
- stage promotion authority;
- Gmail-global absence authority;
- Teams absence authority.

Provider content remains `untrusted` with `instructionAuthority=none`.

## Failure behavior

There is no automatic retry.

If the live child fails, the gate returns the bounded child error code and stops. It does not start a second provider read.

If the offline verifier fails or disagrees with live evidence, the gate returns a bounded failure and preserves the disposable stage for diagnosis.

A zero-message successful bounded poll is still not a global absence claim.

## CLI

After a fresh stage preflight has been reviewed:

```text
node .\jarvis-core\src\cli\execute-gmail-readonly-stage-gate.js --stage <absolute-stage-path>
```

Optional arguments:

- `--manifest <absolute-manifest-path>`
- `--env <gmail-readonly.env path>`
- `--lookback-days <1..14>`

Default env path: `./data/credentials/gmail-readonly.env`.

## Production boundary

This gate writes provider-derived Gmail receipt/health state only to the disposable stage.

It does **not** authorize or execute Gmail production promotion.

Promotion remains a separate offline decision through the already-integrated Gmail production-promotion gate after staged evidence has been reviewed.
