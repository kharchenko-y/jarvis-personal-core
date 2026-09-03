# Jarvis Personal Core

This repository preserves the audited read-only VU Moodle connector and adds the
first local-first Jarvis Core vertical slice beside it.

## Safety defaults

- `JARVIS_OPERATION_MODE` defaults to `halt`; no connector runs.
- v1 accepts only `halt` and `read_only`; there is no write mode.
- live network reads additionally require `JARVIS_ALLOW_NETWORK=true`.
- `.env`, SQLite databases, WAL files and logs are excluded from Git.
- connector payloads are stored locally and every event carries source evidence.

## Local verification

```powershell
npm ci
npm run verify
```

## One read-only Moodle course ingestion

Copy `.env.example` to `.env`, fill the token locally, then run:

```powershell
node --env-file=.env jarvis-core/src/cli/ingest-moodle-courses.js
```

Running the same unchanged read twice creates two verified run records but only
one observation event per unchanged course. The source checkpoint advances only
after the complete scope has been stored successfully.

Inspect health and counters without printing stored Moodle payloads:

```powershell
node --env-file=.env jarvis-core/src/cli/status.js
```

The original connector can still be started independently:

```powershell
node --env-file=vu-moodle-connector/.env vu-moodle-connector/src/server.js
```
