# Jarvis local manual commitments

Status: **implemented in Core, awaiting Windows verification and first real local import**

## Purpose

Some confirmed obligations do not exist in Moodle or Google Calendar. A resit date confirmed by the user is still real even if every provider calendar omits it.

`manual_academic/manual_commitments` is a separate local authoritative source for those facts. It never overrides Moodle or Google Calendar and provider absence never deletes it.

## Source of truth

Default file beside the Jarvis database:

`data/manual/commitments.json`

The entire `data/` tree is ignored by Git. The source document uses a versioned format:

```json
{
  "version": 1,
  "commitments": []
}
```

A tracked example lives at `docs/jarvis/examples/manual-commitments.example.json`.

## Epistemic semantics

- missing/unreadable source file => refresh failure, never authoritative empty;
- valid `commitments: []` => authoritative verified empty;
- duplicate IDs => fail closed;
- malformed time/date/obligation => fail closed;
- complete successful import may authoritatively remove a commitment omitted from the local source file;
- removals and restorations use the same observation journal / scope-commit / replay semantics as provider sources.

There is deliberately **no TTL** for manual commitments. A confirmed resit does not become false six hours later. The source projection may be `verified`, `stale` or `uninitialized`; the individual commitment becomes inactive through explicit `completed`/`cancelled` state or because its time has passed.

## Timing

Timed fields require RFC3339 with an explicit offset. Date-only commitments preserve exclusive end-date semantics and are interpreted at query time in their declared `timeZone`, or `Europe/Vilnius` when none is given.

Point-in-time commitments are represented with `startsAt` and no `endsAt`; no synthetic duration is invented.

## Obligation state

Each commitment explicitly carries one of:

- `required`
- `optional`
- `unknown`

Calendar presence alone never changes this value.

In Morning Shadow these are rendered separately as confirmed, optional and unclassified commitments. They do **not** alter Moodle `actionRequired` counts.

## Local write boundary

Import is intentionally explicit:

`ingest:manual:commitments -- --apply-local`

The command requires:

- `JARVIS_OPERATION_MODE=read_only`
- `JARVIS_ALLOW_NETWORK=false`
- explicit `--apply-local`

The only mutation is Jarvis's local SQLite World State. It performs no Moodle, Google, Gmail or other external write.

The local view `current:manual:commitments` requires halt/network=false and is read-only.

## Provenance / privacy

Persisted evidence identifies the local manual source, document version, commitment ID and confirmation timestamp. It does not persist the local filesystem path as source evidence.

Free-form full chat history is not stored merely to remember an obligation. A short `sourceLabel` can explain provenance such as `user confirmed` while the actual commitment remains structured.

## Replacement / reconciliation rule

Manual facts coexist with provider facts. Future reconciliation may detect that a manual commitment matches a Google or Moodle event, but matching must not silently delete or overwrite either source. Any cross-source merge remains derived and source-linked.
