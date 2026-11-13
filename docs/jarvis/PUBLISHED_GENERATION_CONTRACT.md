# Published generation contract (H1.2) — proposal, pending Codex review

Status: **design only**. No code, no production change. Dangerous class (World State,
reader access): needs a second review before implementation.

## Problem

The writer (SDR-1) and the reader (Academic Refresh MCP) share one database and one
ownership protocol. Any writer failure that leaves ownership residue makes the reader answer
`database_unavailable` until manual recovery (incidents 2026-11-07 and 2026-11-12). The owner
then gets nothing, exactly when the data is in question.

## Goal and non-goals

Goal: the reader answers from the **last verified published copy** of the World State.
A writer failure changes only the age of the answer and an explicit "last refresh failed"
signal, never its availability.

Non-goals:
- not a recovery of the writer: a latched writer stays latched;
- no change to the ownership protocol, barriers, replay or the cycle coordinator;
- `7fb5d78` / ENTRY_01 stay a separate decision;
- not a backup: generations live on the same disk;
- no data move out of `Downloads` (separate owner decision).

## Writer: publication

After a run whose post-run check is ok (`ownershipReleased && replayMatched`), whether
`completed`, `no_op` or an ordinary `stopped`, SDR-1 publishes:

1. `createVerifiedSnapshot(source=<db>, target=<db>.published/gen-<unix>-<runId8>.sqlite)`
   (SQLite backup API, integrity/health/lock checks, counters equivalent).
2. On the copy, independently of the helper (Codex review point 3): `PRAGMA user_version`
   equals the supported schema; `verifyReplay(copy).matched === true`; the copy's replay digest
   equals the source digest sampled after the post-run check. Any mismatch: delete the copy,
   keep the old pointer, receipt warning `publication_failed`; the run status is unchanged.
3. `sha256` of the copy file.
4. Atomic pointer write `<db>.published/current.json` (write temp + rename):

   ```json
   {
     "version": "jarvis-published-generation-v1",
     "generation": "gen-1794550000-1a2b3c4d.sqlite",
     "fileSha256": "<64 hex>",
     "replayDigest": "<64 hex>",
     "schemaVersion": 3,
     "bindingSetId": "<24 hex, same derivation as the MCP config>",
     "publishedAtUnix": 1794550000,
     "runId": "sdr1-…"
   }
   ```

5. Retention: keep the newest 4 generations; never delete the one the pointer names or the
   previous one (a reader may still hold it open). Best-effort, never fails the run.

No publication after `recovery_required`, a latch, a refusal or a failed post-run check.

## Writer: refresh status (Codex review point 2)

On **every** run that reaches World State checks, SDR-1 atomically writes
`<db>.published/refresh-status.json`, independent of the pointer:

```json
{
  "version": "jarvis-refresh-status-v1",
  "lastAttemptAtUnix": 1794560000,
  "lastAttemptStatus": "completed | no_op | stopped | recovery_required | blocked_recovery_required",
  "latched": false,
  "sources": { "moodle": "verified | failed | blocked | skipped | excluded", "calendar": "…", "gmail": "…" },
  "grantExpiresAtUnix": 1794700000
}
```

Bounded enum values only; no accounts, paths, digests or provider content.

## Reader

- New config `JARVIS_DB_POINTER` (absolute path to `current.json`), mutually exclusive with
  `JARVIS_DB_PATH`. Pointer mode is opt-in per deployment.
- On each request: read the pointer (size-bounded, exact keys); the generation name must
  match `^gen-[0-9]{10}-[a-z0-9]{8}\.sqlite$` and resolve inside the pointer's directory (no
  traversal, no symlink); the file `sha256` must equal `fileSha256`; `schemaVersion` must be
  supported; `bindingSetId` must equal the reader's own. Any failure: closed failure
  `database_unavailable` with a bounded domain code. **Never fall back to the live database or
  to another generation.**
- Open the generation with the existing `openReadOnlyStore` (read lease on the copy; copies
  never have an owner).
- Freshness is computed from the copy's own timestamps by the existing policy, so the age grows
  honestly while the writer is stopped.
- Refresh status: if present and valid, the answer carries it as operational state. It may only
  **lower** what the reader says: a source whose last attempt failed is reported with
  `lastRefreshFailedAtUnix` and can never be shown as more current than the copy says. If the
  status is missing or invalid, the answer says the refresh state is unknown.

## Revocation (Codex review point 2)

- Access revocation = delete `current.json` (owner script `revoke-published.ps1`). The reader
  then fails closed for every generation; old copies are not readable through the MCP.
- A changed source binding (different account) produces a different `bindingSetId`; every older
  generation fails closed until a new one is published under the new binding.
- Deleting personal data must also delete generations (retention already bounds them).

## Failure matrix

| Situation | Writer | Reader |
| --- | --- | --- |
| Normal run | publishes new generation | newest data |
| Ordinary stop (post-run ok) | publishes (stale marks included) | data with honest stale flags |
| Ownership residue / latch | no publication; status `recovery_required` | previous generation, ages, "last refresh failed at …" |
| Copy fails replay/schema/hash | deletes copy, keeps old pointer, warning | previous generation |
| Pointer missing/corrupt | — | closed failure |
| Binding changed | next clean run republishes | closed failure until then |
| Disk full during publish | best-effort delete partial copy; warning | previous generation |

## Tests required before merge

- Synthetic: residue in the live DB → MCP worker in pointer mode returns a normal answer with
  the old `lastVerifiedAtUnix` and a growing age (Fable F1 scenario).
- Copy with replay mismatch / wrong schema / wrong hash / wrong binding / traversal name /
  symlink → closed failure, never the live DB.
- Status file says `failed` for Moodle while the copy is verified → answer reports the failure;
  property test: status never raises freshness.
- Retention keeps current and previous while a reader holds a generation open (Windows).
- Replay of the copy equals the source digest at publication.

## Rollout

1. Writer publication + status file (reader unchanged): also gives automatic same-disk rollback
   copies. Low risk.
2. Release folder (H1.3) with a reader that supports pointer mode.
3. Switch the MCP to `JARVIS_DB_POINTER` (owner-visible step, one config line, rollback = back
   to `JARVIS_DB_PATH`).

## Open questions for review

1. Is the post-run digest sample enough to bind the copy to the verified state, or must the
   snapshot be taken under a read lease held from the post-run check onward?
2. Should `refresh-status.json` be signed/bound (e.g. digest of the pointer) to stop a stale
   status from a previous generation being read with a newer one?
3. Generation count 4 vs. disk and deletion obligations.
