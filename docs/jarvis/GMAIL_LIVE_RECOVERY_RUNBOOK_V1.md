# Gmail Live Recovery Runbook v1

Status: OPERATOR RUNBOOK — execute only after the applicable entry gate passes.

This runbook executes the already-ratified Gmail new-source recovery. It does not
change source-identity, Provider Anchor, Candidate, publication, ownership,
Academic Refresh, or rebind semantics.

Recovery creates a new independent Gmail logical source at binding revision 1.
It does not prove mailbox continuity, restore historical coverage, authorize
absence claims, or create Teams-absence authority.

## 1. Non-negotiable rules

- Never overwrite or delete the legacy Gmail credential env file.
- Never paste OAuth secrets, refresh/access tokens, client secrets, provider
  subjects, anchor-key bytes, ownerProof material, or credential files into chat.
- Keep the provider-anchor key outside the repository.
- Keep the verified production backup and original production archive until a
  later explicit cleanup decision.
- Do not manually edit World State.
- Do not copy/re-key legacy Gmail receipts, checkpoints, or health rows.
- Rebind remains disabled.
- Do not claim mailbox continuity, historical Gmail coverage, absence, or Teams
  absence from this recovery.
- On ambiguous publication/ownership state, stop and do not retry automatically.

STOP immediately if any required path/SHA is uncertain, an exclusive output
already exists, tuple evidence disagrees, source generation changes, local
verification fails, publication reports recovery_required/ownership ambiguity,
or the exact new Academic Refresh tuple cannot be proven.

## 2. Activation lanes

### Lane A — canonical merged-main activation

Normal release path. All must be true:

1. the full Gmail recovery stack is merged through the protected integration path;
2. required hosted CI is green;
3. local main is clean and equals origin/main;
4. execution uses canonical merged main.

Hosted CI is mandatory before merge to main.

### Lane B — LOCAL PRE-MERGE ACTIVATION

This is a temporary local deployment, not a canonical repository release.

All must be true:

1. the exact Gmail Live Recovery Operator HEAD passed Main-HQ static review;
2. focused local tests passed at that exact SHA;
3. full local npm.cmd run verify passed at that exact SHA;
4. the development working tree is clean;
5. execution uses a separate clean local worktree pinned to that exact SHA;
6. canonical local main remains untouched;
7. all backup, ownership, publication and rollback contracts remain mandatory;
8. no branch-protection or GitHub merge rule is bypassed;
9. the activation is recorded as a temporary local exact-SHA deployment;
10. when hosted CI is available, the same stack still goes through protected PR
    integration before main is updated.

Hosted CI is not a prerequisite for this strictly local exact-SHA activation.

The Academic Refresh launcher may be pointed at the pinned verified worktree only
after successful recovery publication and exact tuple verification. On any
failure before that point, do not change the existing launcher.

## 3. Fill operator placeholders

Open a fresh PowerShell 7 terminal.

~~~powershell
$Repo = "<ABSOLUTE_PATH_TO_JARVIS_REPO>"
$VerifiedOperatorSha = "<EXACT_VERIFIED_GMAIL_LIVE_RECOVERY_OPERATOR_SHA>"

$ProductionDb = "<ABSOLUTE_PATH_TO_PRODUCTION_WORLD_STATE_SQLITE>"
$StageDb = "<ABSOLUTE_PATH_TO_DISPOSABLE_GMAIL_STAGE_SQLITE>"
$StageManifest = "<ABSOLUTE_PATH_TO_STAGE_MANIFEST_JSON>"

$PreparationJson = "<ABSOLUTE_PATH_TO_RECOVERY_PREPARATION_JSON>"
$AnchorKey = "<ABSOLUTE_PATH_OUTSIDE_REPO_TO_32_BYTE_ANCHOR_KEY>"
$ProviderAnchorJson = "<ABSOLUTE_PATH_TO_PROVIDER_ANCHOR_JSON>"
$StageEvidenceJson = "<ABSOLUTE_PATH_TO_SAVED_STAGE_STDOUT_JSON>"

$CandidateManifest = "<ABSOLUTE_PATH_TO_CANDIDATE_MANIFEST_JSON>"
$BackupDb = "<ABSOLUTE_PATH_TO_VERIFIED_PRODUCTION_BACKUP_SQLITE>"
$InstallCandidateDb = "<ABSOLUTE_PATH_TO_INSTALL_CANDIDATE_SQLITE>"
$PublicationManifest = "<ABSOLUTE_PATH_TO_PUBLICATION_MANIFEST_JSON>"

$NewCredentialEnv = "<ABSOLUTE_PATH_TO_NEW_GMAIL_CREDENTIAL_ENV>"
$LegacyCredentialEnv = "<ABSOLUTE_PATH_TO_EXISTING_LEGACY_GMAIL_CREDENTIAL_ENV>"
$GoogleDesktopClientJson = "<ABSOLUTE_PATH_TO_GOOGLE_DESKTOP_OAUTH_CLIENT_JSON>"

$InstanceId = "<JARVIS_INSTANCE_ID>"
$NewConnectionId = "<NEW_GMAIL_CONNECTION_ID>"
$LegacySourceAccount = "<LEGACY_GMAIL_SOURCE_ACCOUNT_OR_EMPTY>"

$ActivationWorktree = "<ABSOLUTE_PATH_TO_TEMP_PINNED_RECOVERY_WORKTREE>"
~~~

Never allow the new credential output to equal the legacy path:

~~~powershell
if ([IO.Path]::GetFullPath($NewCredentialEnv) -eq [IO.Path]::GetFullPath($LegacyCredentialEnv)) {
    throw "STOP: new credential env would overwrite legacy credential env"
}
~~~

Check exclusive outputs:

~~~powershell
$ExclusiveOutputs = @(
    $StageDb,
    $StageManifest,
    $PreparationJson,
    $ProviderAnchorJson,
    $StageEvidenceJson,
    $CandidateManifest,
    $BackupDb,
    $InstallCandidateDb,
    $PublicationManifest
)

foreach ($p in $ExclusiveOutputs) {
    if (Test-Path -LiteralPath $p) {
        throw "STOP: exclusive recovery output already exists: $p"
    }
}
~~~

The anchor key may already exist only when deliberately resuming the exact same
unfinished recovery and only if it is a regular file of exactly 32 bytes.

## 4. Verify the execution lane

### 4A. Lane A: canonical merged main

~~~powershell
Set-Location $Repo
git fetch origin --prune
git switch main
git pull --ff-only origin main

$LocalMain = (git rev-parse HEAD).Trim()
$RemoteMain = (git rev-parse origin/main).Trim()

if ($LocalMain -ne $RemoteMain) {
    throw "STOP: local main is not canonical origin/main"
}

if ((git status --porcelain).Length -ne 0) {
    throw "STOP: canonical main working tree is not clean"
}

$ExecutionRoot = $Repo
Write-Host "Canonical main:" $LocalMain
~~~

Before continuing, independently confirm the protected integration PR was
merged and required hosted CI is green.

### 4B. Lane B: LOCAL PRE-MERGE ACTIVATION

Do not switch or modify local main.

~~~powershell
Set-Location $Repo
git fetch origin --prune

$CurrentMainBefore = (git rev-parse main).Trim()

git cat-file -e "$VerifiedOperatorSha^{commit}"
if ($LASTEXITCODE -ne 0) {
    throw "STOP: verified operator SHA is unavailable locally"
}

if ((git status --porcelain).Length -ne 0) {
    throw "STOP: development working tree is not clean"
}
~~~

The exact SHA must already have passed Main-HQ static review.

Create a disposable verification worktree and run the required local gates:

~~~powershell
$VerificationWorktree = "$ActivationWorktree-verify"

if (Test-Path -LiteralPath $VerificationWorktree) {
    throw "STOP: verification worktree path already exists"
}

git worktree add --detach $VerificationWorktree $VerifiedOperatorSha
Set-Location $VerificationWorktree

if ((git rev-parse HEAD).Trim() -ne $VerifiedOperatorSha) {
    throw "STOP: verification worktree is not pinned to verified SHA"
}

if ((git status --porcelain).Length -ne 0) {
    throw "STOP: verification worktree is not clean"
}

node --test jarvis-core/test/gmail-live-recovery-operator.test.js jarvis-core/test/gmail-new-source-enrollment-publication.test.js
if ($LASTEXITCODE -ne 0) {
    throw "STOP: focused Gmail recovery tests failed"
}

npm.cmd run verify
if ($LASTEXITCODE -ne 0) {
    throw "STOP: full local verify failed"
}
~~~

Create a separate clean activation worktree at exactly the same SHA:

~~~powershell
Set-Location $Repo

if (Test-Path -LiteralPath $ActivationWorktree) {
    throw "STOP: activation worktree path already exists"
}

git worktree add --detach $ActivationWorktree $VerifiedOperatorSha
Set-Location $ActivationWorktree

if ((git rev-parse HEAD).Trim() -ne $VerifiedOperatorSha) {
    throw "STOP: activation worktree is not pinned to verified SHA"
}

if ((git status --porcelain).Length -ne 0) {
    throw "STOP: activation worktree is not clean"
}

$CurrentMainAfter = (git -C $Repo rev-parse main).Trim()
if ($CurrentMainAfter -ne $CurrentMainBefore) {
    throw "STOP: local main changed while preparing local activation lane"
}

$ExecutionRoot = $ActivationWorktree
Write-Host "TEMPORARY LOCAL DEPLOYMENT SHA:" $VerifiedOperatorSha
Write-Host "Canonical local main remains:" $CurrentMainAfter
~~~

Do not merge, reset, fast-forward, or move main as part of Lane B.

## 5. Create a NEW OAuth credential file

Never use the legacy credential output path.

~~~powershell
Set-Location $ExecutionRoot

if (Test-Path -LiteralPath $NewCredentialEnv) {
    throw "STOP: new credential env already exists"
}

node jarvis-core/src/cli/bootstrap-gmail-readonly-oauth.js --client-json $GoogleDesktopClientJson --out-env $NewCredentialEnv --connection-id $NewConnectionId

if ($LASTEXITCODE -ne 0) {
    throw "STOP: Gmail OAuth bootstrap failed"
}
~~~

Expected: exact scope set `gmail.readonly + openid`; `openid` is used only to bind the immutable Google provider subject. Do not request email/profile or any Gmail write scope. Refresh token is stored in the new file; access token is not persisted; no secret is printed.

Do not inspect or paste the credential file contents into chat.

## 6. Resolve the new physical sourceAccount

Resolver is offline; credential material comes only from the explicit env file.

~~~powershell
$env:JARVIS_OPERATION_MODE = "halt"
$env:JARVIS_ALLOW_NETWORK = "false"

Remove-Item Env:GMAIL_READONLY_ACCESS_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_ACCESS_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_OAUTH_CLIENT_ID -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_OAUTH_CLIENT_SECRET -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_READONLY_REFRESH_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_REFRESH_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GOOGLE_GMAIL_ACCESS_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GOOGLE_GMAIL_REFRESH_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:JARVIS_EXTERNAL_WRITE_AUTHORIZED -ErrorAction SilentlyContinue
Remove-Item Env:JARVIS_ALLOW_WRITES -ErrorAction SilentlyContinue
Remove-Item Env:JARVIS_ALLOW_EXTERNAL_WRITES -ErrorAction SilentlyContinue

$ResolvedSourceJson = node jarvis-core/src/cli/resolve-gmail-readonly-source-account.js --env $NewCredentialEnv
if ($LASTEXITCODE -ne 0) {
    throw "STOP: sourceAccount resolution failed"
}

$ResolvedSource = $ResolvedSourceJson | ConvertFrom-Json
if ($ResolvedSource.status -ne "resolved") {
    throw "STOP: sourceAccount resolver did not return resolved status"
}

$NewSourceAccount = $ResolvedSource.sourceAccount
Write-Host "New physical Gmail sourceAccount:" $NewSourceAccount
~~~

Record only the bounded gmail.<24hex> sourceAccount.

## 7. Initialize recovery

Boundary: halt, network disabled, no provider credentials in parent env, no
external-write flags.

~~~powershell
$env:JARVIS_OPERATION_MODE = "halt"
$env:JARVIS_ALLOW_NETWORK = "false"

node jarvis-core/src/cli/initialize-gmail-new-source-recovery.js --source $ProductionDb --stage $StageDb --stage-manifest $StageManifest --preparation-out $PreparationJson --anchor-key $AnchorKey --new-source-account $NewSourceAccount --instance-id $InstanceId

if ($LASTEXITCODE -ne 0) {
    throw "STOP: recovery initialization failed"
}
~~~

Expected:

- exactly one logicalSourceId generated;
- anchor key created only if absent;
- key exactly 32 cryptographically random bytes;
- valid existing 32-byte key reused without rotation;
- key bytes never printed;
- preparation contains only anchor-key path hash, never key bytes.

Load the bounded tuple:

~~~powershell
$Preparation = Get-Content -LiteralPath $PreparationJson -Raw | ConvertFrom-Json
$LogicalSourceId = $Preparation.logicalSourceId

if ($Preparation.newSourceAccount -ne $NewSourceAccount) {
    throw "STOP: preparation sourceAccount mismatch"
}

if ($Preparation.instanceId -ne $InstanceId) {
    throw "STOP: preparation instanceId mismatch"
}

Write-Host "Logical source:" $LogicalSourceId
Write-Host "Binding revision: 1"
~~~

## 8. Prove provider identity anchor

This is the bounded provider identity proof. It may perform OAuth access-token
acquisition and tokeninfo introspection only. The token must carry exactly
`gmail.readonly + openid`; the raw provider subject remains transient and only its
keyed digest enters the anchor. It must not call Gmail content API.

~~~powershell
$env:JARVIS_OPERATION_MODE = "read_only"
$env:JARVIS_ALLOW_NETWORK = "true"

Remove-Item Env:JARVIS_EXTERNAL_WRITE_AUTHORIZED -ErrorAction SilentlyContinue
Remove-Item Env:JARVIS_ALLOW_WRITES -ErrorAction SilentlyContinue
Remove-Item Env:JARVIS_ALLOW_EXTERNAL_WRITES -ErrorAction SilentlyContinue

node jarvis-core/src/cli/prove-gmail-provider-identity-anchor.js --env $NewCredentialEnv --preparation $PreparationJson --anchor-key $AnchorKey --anchor-out $ProviderAnchorJson

if ($LASTEXITCODE -ne 0) {
    throw "STOP: provider identity anchor proof failed"
}
~~~

STOP on sourceAccount mismatch, anchor-key path-hash mismatch, client/scope/subject
proof failure, or any output containing provider subject/token/secret/key material.

## 9. Run the existing staged Gmail gate and save exact stdout

The parent remains halt/offline. The existing gate creates its bounded live child
internally.

~~~powershell
$env:JARVIS_OPERATION_MODE = "halt"
$env:JARVIS_ALLOW_NETWORK = "false"

if (Test-Path -LiteralPath $StageEvidenceJson) {
    throw "STOP: stage evidence output already exists"
}

$StageOutput = node jarvis-core/src/cli/execute-gmail-readonly-stage-gate.js --stage $StageDb --manifest $StageManifest --env $NewCredentialEnv
if ($LASTEXITCODE -ne 0) {
    throw "STOP: staged Gmail acquisition/verification failed"
}

[IO.File]::WriteAllText(
    $StageEvidenceJson,
    ($StageOutput.Trim() + [Environment]::NewLine),
    [Text.UTF8Encoding]::new($false)
)
~~~

Validate the saved object:

~~~powershell
$StageEvidence = Get-Content -LiteralPath $StageEvidenceJson -Raw | ConvertFrom-Json

if ($StageEvidence.status -ne "verified_stage_evidence") {
    throw "STOP: saved stage evidence is not verified_stage_evidence"
}

if ($StageEvidence.sourceAccount -ne $NewSourceAccount) {
    throw "STOP: stage evidence sourceAccount mismatch"
}

if ($StageEvidence.queryContractRebootstrapApplied -ne $false) {
    throw "STOP: recovery requires queryContractRebootstrapApplied=false"
}
~~~

Do not edit saved stage evidence manually.

## 10. Finalize Candidate + Publication artifacts

Boundary: halt/offline, provider credentials absent, external-write authority absent.

~~~powershell
$env:JARVIS_OPERATION_MODE = "halt"
$env:JARVIS_ALLOW_NETWORK = "false"

Remove-Item Env:GMAIL_READONLY_ACCESS_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_ACCESS_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_OAUTH_CLIENT_ID -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_OAUTH_CLIENT_SECRET -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_READONLY_REFRESH_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GMAIL_REFRESH_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GOOGLE_GMAIL_ACCESS_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:GOOGLE_GMAIL_REFRESH_TOKEN -ErrorAction SilentlyContinue
Remove-Item Env:JARVIS_EXTERNAL_WRITE_AUTHORIZED -ErrorAction SilentlyContinue
Remove-Item Env:JARVIS_ALLOW_WRITES -ErrorAction SilentlyContinue
Remove-Item Env:JARVIS_ALLOW_EXTERNAL_WRITES -ErrorAction SilentlyContinue

$LegacyArgs = @()
if ($LegacySourceAccount) {
    $LegacyArgs = @("--legacy-source-account", $LegacySourceAccount)
}

$FinalizeArgs = @(
    "jarvis-core/src/cli/finalize-gmail-new-source-recovery.js",
    "--source", $ProductionDb,
    "--stage", $StageDb,
    "--stage-manifest", $StageManifest,
    "--preparation", $PreparationJson,
    "--stage-evidence", $StageEvidenceJson,
    "--provider-anchor", $ProviderAnchorJson,
    "--candidate-manifest", $CandidateManifest,
    "--backup", $BackupDb,
    "--install-candidate", $InstallCandidateDb,
    "--publication-manifest", $PublicationManifest
) + $LegacyArgs

& node @FinalizeArgs

if ($LASTEXITCODE -ne 0) {
    throw "STOP: candidate/publication preparation failed"
}
~~~

At this point production must still be unchanged. No ownership or publication
authority should exist.

Do not change the Academic Refresh launcher yet.

## 11. Controlled production publication

This is the only recovery step that may replace production World State.

~~~powershell
$env:JARVIS_OPERATION_MODE = "halt"
$env:JARVIS_ALLOW_NETWORK = "false"

node jarvis-core/src/cli/publish-gmail-new-source-recovery.js --publication-manifest $PublicationManifest

if ($LASTEXITCODE -ne 0) {
    throw "STOP: controlled Gmail publication failed; inspect bounded recovery status before any further action"
}
~~~

The publish operator must internally perform exactly:

1. verify publication manifest/base;
2. acquire World State ownership;
3. establish publication barrier;
4. execute exact enrollment publication;
5. complete successor World State publication generation;
6. release ownership using the exact successor replay digest;
7. verify production read-only after ownership release;
8. emit bounded success evidence.

ownerProof is memory-only and must never be persisted or printed.

### Safe pre-success failure

Only when the exact original generation is proven restored:

- abort the active publication barrier;
- release ownership using the original replay digest;
- stop.

### Successor or ambiguous failure

If successor generation may exist, publication completion fails after swap,
rollback cannot be verified, or release fails after successor establishment:

- do not abort against the old digest;
- do not retry;
- leave recovery residue;
- return/record bounded recovery_required or ownership failure;
- STOP for Main-HQ recovery analysis.

Keep both verified backup and original archive.

## 12. Verify the published tuple

~~~powershell
$Preparation = Get-Content -LiteralPath $PreparationJson -Raw | ConvertFrom-Json
$Publication = Get-Content -LiteralPath $PublicationManifest -Raw | ConvertFrom-Json

if ($Publication.logicalSourceId -ne $Preparation.logicalSourceId) {
    throw "STOP: published logicalSourceId mismatch"
}

if ($Publication.bindingRevision -ne 1) {
    throw "STOP: published binding revision is not 1"
}

if ($Publication.newSourceAccount -ne $Preparation.newSourceAccount) {
    throw "STOP: published sourceAccount mismatch"
}

$LogicalSourceId = $Publication.logicalSourceId
$NewSourceAccount = $Publication.newSourceAccount
~~~

## 13. Academic Refresh tuple switch

Only after successful publication and tuple verification may the launcher change.

Set exactly:

~~~powershell
$env:ACADEMIC_REFRESH_GMAIL_MODE = "bound"
$env:ACADEMIC_REFRESH_GMAIL_LOGICAL_SOURCE_ID = $LogicalSourceId
$env:ACADEMIC_REFRESH_GMAIL_BINDING_REVISION = "1"
$env:ACADEMIC_REFRESH_GMAIL_ACCOUNT = $NewSourceAccount
~~~

Apply those same four values to the existing Academic Refresh launcher
configuration. Do not add OAuth/client/refresh-token material.

For Lane B, point the Academic Refresh launcher code/workdir only to the pinned
$ActivationWorktree. Do not point it to the development checkout and do not alter
local main.

Restart with the existing launcher procedure:

~~~powershell
& "<EXISTING_ACADEMIC_REFRESH_STOP_COMMAND_OR_SCRIPT>"

Set-Location $ExecutionRoot

& "<EXISTING_ACADEMIC_REFRESH_START_COMMAND_OR_SCRIPT>"
~~~

STOP if the launcher does not report the expected running SHA or the service
does not become healthy.

## 14. Academic Refresh proof request

Use the existing local Academic Refresh endpoint and bearer key.

~~~powershell
$AcademicRefreshUrl = "http://127.0.0.1:<ACADEMIC_REFRESH_PORT>/mcp"
$AcademicRefreshHost = "<CONFIGURED_ALLOWED_HOST_VALUE>"
$AcademicRefreshKey = "<EXISTING_ACADEMIC_REFRESH_MCP_BEARER_KEY>"

$Headers = @{
    Authorization = "Bearer $AcademicRefreshKey"
    Host = $AcademicRefreshHost
    "Content-Type" = "application/json"
}

$Body = @{
    jsonrpc = "2.0"
    id = 1
    method = "tools/call"
    params = @{
        name = "jarvis_academic_refresh"
        arguments = @{}
    }
} | ConvertTo-Json -Depth 8 -Compress

$AcademicRefreshResult = Invoke-RestMethod -Method Post -Uri $AcademicRefreshUrl -Headers $Headers -Body $Body -ContentType "application/json"
$AcademicRefreshResult | ConvertTo-Json -Depth 20
~~~

Never paste the bearer key into chat or save it with proof output.

## 15. Stale old tuple proof

The old/superseded tuple must fail with bounded source_binding_mismatch.

Perform this in an isolated temporary Academic Refresh validation instance. Do
not change the live launcher back to the old tuple.

Use the same code root as the active deployment and the same normal launcher
environment for all unrelated required settings, while overriding only:

~~~powershell
Set-Location $ExecutionRoot

$env:ACADEMIC_REFRESH_GMAIL_MODE = "bound"
$env:ACADEMIC_REFRESH_GMAIL_LOGICAL_SOURCE_ID = "<OLD_LOGICAL_SOURCE_ID>"
$env:ACADEMIC_REFRESH_GMAIL_BINDING_REVISION = "<OLD_BINDING_REVISION>"
$env:ACADEMIC_REFRESH_GMAIL_ACCOUNT = "<OLD_GMAIL_SOURCE_ACCOUNT>"

$env:ACADEMIC_REFRESH_PORT = "<TEMPORARY_VALIDATION_PORT>"
$env:ACADEMIC_REFRESH_MCP_KEY = "<TEMPORARY_OR_EXISTING_LOCAL_VALIDATION_KEY>"
$env:ACADEMIC_REFRESH_ALLOWED_HOSTS = "<TEMPORARY_VALIDATION_HOST>"

$OldTupleProcess = Start-Process -FilePath node -ArgumentList "jarvis-core/src/mcp/academic-refresh-server.js" -WorkingDirectory $ExecutionRoot -PassThru -NoNewWindow
~~~

Probe that temporary endpoint using the JSON-RPC body from section 14, adjusted
to the temporary port/key/host.

Expected bounded evidence:

~~~text
failure.stage = binding
failure.code  = source_binding_mismatch
~~~

Then stop only the temporary validation process:

~~~powershell
Stop-Process -Id $OldTupleProcess.Id -Force
~~~

If the old tuple succeeds, STOP immediately.

## 16. Exact new tuple proof

Restore the new tuple in the shell if it was changed for the isolated stale proof:

~~~powershell
$env:ACADEMIC_REFRESH_GMAIL_MODE = "bound"
$env:ACADEMIC_REFRESH_GMAIL_LOGICAL_SOURCE_ID = $LogicalSourceId
$env:ACADEMIC_REFRESH_GMAIL_BINDING_REVISION = "1"
$env:ACADEMIC_REFRESH_GMAIL_ACCOUNT = $NewSourceAccount
~~~

Run the section 14 proof against the live Academic Refresh endpoint.

Expected:

- no source_binding_mismatch;
- no source_binding_uninitialized;
- Academic Refresh evaluates against the active registry tuple;
- Gmail remains read-only/health-only;
- Academic Refresh performs no provider acquisition.

If the exact new tuple fails, STOP. Do not automatically switch back to legacy.

## 17. Activation record

Record only bounded operational metadata:

~~~text
activationLane:
  canonical-main
  OR
  local-pre-merge-exact-sha

operatorSha:
  <exact SHA>

logicalSourceId:
  gsrc.<32hex>

bindingRevision:
  1

newSourceAccount:
  gmail.<24hex>

publication:
  success

staleOldTupleProof:
  source_binding_mismatch

exactNewTupleProof:
  success

backupRetained:
  true

originalArchiveRetained:
  true
~~~

For Lane B also record:

~~~text
canonicalRelease:
  false

temporaryLocalDeployment:
  true

protectedIntegrationStillRequired:
  true
~~~

Never record ownerProof, anchor-key bytes, provider subject, access/refresh token,
or OAuth client secret.

## 18. Post-activation obligations

### Lane A

Operate from canonical merged main and retain backup/archive until explicit cleanup.

### Lane B

The exact-SHA activation does not update canonical repository state.

When hosted CI becomes available:

1. send the same stack through protected integration PR;
2. require hosted CI green;
3. merge only through normal branch protection;
4. update canonical main only through that merge;
5. later migrate the Academic Refresh launcher from the pinned worktree to
   canonical merged main only after equivalence is verified.

Do not remove the pinned worktree while it is serving Academic Refresh.

## 19. Final success criteria

Recovery is operationally complete only when all applicable items are true:

- new credential file exists and legacy credential file remains untouched;
- sourceAccount is the intended new physical credential instance;
- one new logicalSourceId exists at binding revision 1;
- Provider Anchor proof succeeded;
- staged gate produced verified saved evidence;
- Candidate v1 and Publication v1 artifacts exist;
- controlled publication succeeded;
- ownership/barrier lifecycle completed exactly;
- post-release read-only verification succeeded;
- verified production backup remains;
- original production archive remains;
- Academic Refresh launcher uses the exact published tuple;
- stale old tuple proves source_binding_mismatch;
- exact new tuple proves successfully;
- no absence/history/Teams authority was created;
- for Lane B, local main remains unchanged and protected integration remains pending.

If any item is false or uncertain: STOP and keep all recovery residue intact.
