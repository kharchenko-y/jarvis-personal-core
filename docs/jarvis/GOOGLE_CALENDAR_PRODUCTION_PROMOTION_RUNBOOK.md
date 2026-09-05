# Google Calendar — Production Promotion Local Runbook v1

Updated: **2026-09-05**

## Purpose

This is the operator runbook for the already merged and hosted-verified Google Calendar production-promotion gate.

The current authorized next step is **preflight only**. This document intentionally does not authorize or instruct an actual production `--apply`.

## Preconditions

Before using this runbook:

- GitHub `main` must contain the merged promotion gate;
- the local checkout must be fast-forwarded to current `origin/main` and clean;
- the verified first-live Calendar stage must already exist;
- the stage binding manifest must already exist;
- parent shell must use `halt` and networking disabled;
- provider credentials must not be present in the promotion process environment;
- external-write authority must not be enabled.

Verified retained stage filename:

`data/stages/google-calendar-first-live-2026-09-05.sqlite`

## 1. Update the local checkout

From the repository root:

```powershell
git pull --ff-only origin main
git status
git rev-parse HEAD
```

Stop if the working tree is not clean or the pull is not a fast-forward.

## 2. Establish the offline promotion boundary

```powershell
$env:JARVIS_OPERATION_MODE = "halt"
$env:JARVIS_ALLOW_NETWORK = "false"

@(
  "GOOGLE_CALENDAR_ACCESS_TOKEN",
  "GOOGLE_OAUTH_CLIENT_ID",
  "GOOGLE_OAUTH_CLIENT_SECRET",
  "GOOGLE_CALENDAR_REFRESH_TOKEN",
  "JARVIS_EXTERNAL_WRITE_AUTHORIZED",
  "JARVIS_ALLOW_WRITES",
  "JARVIS_ALLOW_EXTERNAL_WRITES"
) | ForEach-Object {
  Remove-Item "Env:$_" -ErrorAction SilentlyContinue
}
```

This does not delete the persisted Calendar credential file. It only ensures that the offline promotion process does not inherit provider credentials or write-authority flags.

Do **not** display or read `data/credentials/google-calendar.env` during promotion.

## 3. Resolve the already verified stage and its source binding

```powershell
$stage = (Resolve-Path ".\data\stages\google-calendar-first-live-2026-09-05.sqlite").Path
$stageManifest = (Resolve-Path "$stage.calendar-stage.json").Path
$binding = Get-Content $stageManifest -Raw | ConvertFrom-Json

if ($binding.version -ne "google-calendar-stage-v1") {
  throw "Unexpected Calendar stage manifest version."
}

$boundStage = [System.IO.Path]::GetFullPath([string]$binding.stagePath)
if ($boundStage -ne [System.IO.Path]::GetFullPath($stage)) {
  throw "Calendar stage manifest does not bind the retained stage."
}

$source = [System.IO.Path]::GetFullPath([string]$binding.sourcePath)
if (-not (Test-Path $source -PathType Leaf)) {
  throw "Bound production source does not exist."
}

$source
$stage
```

The source path is deliberately recovered from the stage manifest rather than guessed from defaults or chat memory.

The stage manifest is a non-secret local evidence artifact and may be parsed. Credential env files must not be printed.

## 4. Create fresh same-volume promotion artifact paths

```powershell
$stageDir = Split-Path $stage -Parent
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"

$backup = Join-Path $stageDir "google-calendar-production-backup-$stamp.sqlite"
$candidate = Join-Path $stageDir "google-calendar-production-candidate-$stamp.sqlite"
$promotionManifest = "$candidate.calendar-promotion.json"

foreach ($path in @($backup, $candidate, $promotionManifest)) {
  if (Test-Path $path) {
    throw "Fresh promotion artifact path already exists."
  }
}
```

Keeping source, backup, candidate, and stage on the same local repository volume avoids cross-volume rename semantics during any later separately authorized apply.

## 5. Run offline preflight only

```powershell
node .\jarvis-core\src\cli\prepare-google-calendar-production-promotion.js `
  --source "$source" `
  --stage "$stage" `
  --stage-manifest "$stageManifest" `
  --backup "$backup" `
  --candidate "$candidate" `
  --manifest "$promotionManifest" `
  --account "default"
```

A successful result must be privacy-minimal and report `status: promotion_candidate_verified` with, among other invariants:

- source replay matched;
- stage replay matched;
- backup replay matched;
- candidate replay matched;
- source/backup replay digests aligned;
- stage/candidate replay digests aligned;
- non-Calendar state unchanged;
- production backup created;
- promotion candidate created;
- promotion manifest created;
- database integrity `ok`;
- active locks `0`;
- network used `false`;
- provider client instantiated `false`;
- credentials loaded `false`;
- provider content read `false`;
- external write authorized `false`;
- Calendar write authorized `false`;
- **production World State mutated `false`**;
- **promotion apply authorized `false`**.

If preflight fails, do not improvise around the error and do not run an apply command. Preserve the bounded error output for review.

## 6. Stop after preflight

After a successful preflight, do **not** run the apply CLI in the same authorization step.

Retain these artifacts:

- original verified Calendar stage;
- original stage binding manifest;
- fresh verified production backup;
- fresh promotion candidate;
- promotion manifest.

The next decision is a separate explicit operator decision about production mutation. Before any later apply, the gate itself re-verifies source, stage, backup, candidate, non-Calendar digest, replay digests, WAL state, and manifest binding.

## Failure boundary

The preflight must never:

- contact Google;
- instantiate a provider client;
- read provider credentials;
- mutate the canonical production World State;
- authorize Calendar writes;
- authorize external writes;
- establish global schedule absence.

A non-empty SQLite `-wal` is a fail-closed stop condition. Only an inert zero-byte WAL plus its associated SHM is eligible for bounded cleanup by the apply implementation, not by operator improvisation.
