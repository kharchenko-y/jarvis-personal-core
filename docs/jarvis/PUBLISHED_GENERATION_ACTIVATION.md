# Published generation (H1.2): activation runbook

Status 2026-11-19: the code is merged (`74e7718`, PR #190, contract revision 9) and **off**; the
activation package (owner CLI, Gmail lift rule, SDR-1 wiring) is PR #192. The MCP reads the live
World State (`ACADEMIC_REFRESH_READ_SOURCE` unset) and SDR-1 runs without a publisher
(`--generation-publication-root` absent). This document lists what must be true before the owner
switches it on, the steps, and the rollback. Every step that changes a scheduled task, the MCP
start script or a running process is announced first and needs the owner's explicit yes for that
step.

## 1. Activation condition: the lock boundary (contract, lock section)

The contract requires both parts: (1) the pipe namespace is not served to the network, and (2)
every regular participant runs locally under the approved account, and only that account (or
SYSTEM/Administrators) may create instances of an existing publication pipe.

Read-only check: `scripts/publication/inspect-activation-boundary.ps1 -NodeExe <node.exe>`
(`-IncludeRaw` adds the SDDL and account names for the owner only). It changes no host setting;
it creates a temporary directory under `%TEMP%`, holds a temporary pipe for a synthetic root for
~15 s and reports whether its own cleanup was verified. Every mandatory observation is queried
with errors enabled: a failed query yields `unknown`, never `closed`. The firewall rule listing is
not used for the verdict (it cannot describe ranges, `Any` and the effective policy).

Result on the target laptop, 2026-11-19 (after the owner's change below and a reboot):

| Observation | Result | Meaning |
| --- | --- | --- |
| SMB server (`LanmanServer`) | stopped, start type disabled | the SMB server service is off |
| SMB server drivers `srv2`, `srvnet` | stopped | no component serves SMB (on 445 or 139) |
| TCP 445 listeners | 0 | direct-hosted SMB is not offered |
| TCP 139 listeners | 3 (NetBT running) | the NetBIOS session transport still listens; without the SMB server component it serves no SMB, so no `IPC$`/pipe namespace is reachable through it |
| Anonymous pipe access | `RestrictNullSessAccess = 1`, no `NullSessionPipes` | also closed for anonymous sessions should SMB ever run |
| Publication pipe DACL (existing pipe) | closed expected form: SYSTEM, Administrators, the creating account: full control (includes `FILE_CREATE_PIPE_INSTANCE`); Everyone and Anonymous: read only `0x120089` (no write, no instance creation); no deny ACEs | for an **existing** pipe, only processes of the owner's account (or SYSTEM/Administrators) can add a server instance |
| Pipe owner | the checking account | the owner controls the DACL; a positive pipe verdict requires it |
| SMB verdict | `closed_no_smb_server` | part (1) holds |
| Temporary holder / cleanup | holder exited (or killed and its exit confirmed); own files and own directory removed | the check left nothing behind |

**What the DACL does not prove.** It governs instances of a pipe that already exists. It does not
reserve a free name system-wide: any local process could create the name first. On this
single-user laptop the participants are the owner's own processes; the residual risk is
unavailability (a squatted name makes every publication participant fail closed with
`publication_lock_unavailable`/contended), never a corrupted or wrongly admitted generation.

**Owner decision (2026-11-18/19): close the SMB server.** The owner stopped and disabled
`LanmanServer` from an elevated shell and rebooted; the check above confirms the result. **The
lock boundary condition is met.** If folder sharing is ever re-enabled (or the SMB drivers start
again), publication mode must be switched off until this check passes again. Accepting a
reachable SMB server is not an option of this runbook; it would need a contract change first.

## 2. Package before activation

PR #192 (Codex review): owner CLI `jarvis-core/src/cli/publication-owner.js`
(`enable`/`status`/`revoke`/`reset`/`clear-staging`; receipts come from the applied change),
the lift rule for bound sources outside the SDR-1 attempt (Gmail is bound in the MCP but not
granted to SDR-1; accepted by Codex), and the SDR-1 wiring (`run-sdr1-refresh.cmd` sixth argument,
`register-sdr1-refresh-task.ps1 -PublicationRoot`). The MCP side needs two environment lines in
the owner's `start-academic-refresh.ps1` (outside the repository):
`ACADEMIC_REFRESH_READ_SOURCE=published_generation` and
`ACADEMIC_REFRESH_PUBLICATION_ROOT=%LOCALAPPDATA%\Jarvis\published`.

## 3. Steps (after #192 is merged)

1. Build and activate a release with the package (existing `new-release.ps1` / smoke /
   `activate-release.ps1`). Nothing is switched yet. Build it with the **offline publication
   check** on the smoke test's verified copy (the production database is opened only by the
   ordinary smoke snapshot):

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\release\new-release.ps1 -Build `
     -SmokeDbPath <production World State> -PublicationSmoke `
     -PublicationCalendarMode <MCP mode> [-PublicationCalendarAccount <a>] `
     -PublicationGmailMode <MCP mode> [-PublicationGmailAccount <a>] -PublicationGranted moodle,calendar
   ```

   The modes and accounts are the MCP start script's own (no defaults); `-PublicationGranted` is
   the SDR-1 grant. `scripts/release/smoke-publication.mjs` runs the release's own owner CLI, SDR-1
   publisher and published MCP reader in temporary roots inside the smoke work directory, with no
   source contact, twice: (a) enabled at the evaluation time: every bound source must keep its
   reset restriction, including evidence from the same second. The published answer must report
   those restrictions and may differ from the live answer of the same copy **only** by the overlay's
   downgrades (`publication_*` limitations and warnings,
   fresh→stale, narrower coverage, Gmail assessment lowered to unknown/null); (b) enabled before
   the copy's evidence (simulated "SDR-1 refreshed after the enable"): sources whose canonical
   scopes all have evidence are lifted. At least one source in the SDR-1 grant must lift its
   restriction. The answer must reflect any remaining restrictions. A fully lifted answer must
   equal the live one. Then
   `revoke` must refuse the next published read with `publication_revoked`, and no pin, staging
   entry or reader may remain. `release.json` keeps the bounded result (`publicationSmoke`: codes,
   source ids, counts, booleans; the `bindingSetId` equality with the MCP's own binding). A failed
   check aborts the build; nothing is activated.
2. Re-run the boundary check **as the account that will run the MCP and SDR-1, with the same
   `node.exe`**. Activation is admitted only with `admitted: true`, i.e. all three: SMB verdict
   `closed_no_smb_server`; pipe verdict `instances_only_system_admins_current_user` (expected
   DACL **and** the checking account as owner); `cleanup: verified` (holder exit confirmed, own
   files removed). Any `unknown`, `held_holder_not_confirmed` or `failed` keeps activation on hold.
   During the separately agreed activation also confirm that both participants (MCP task and
   SDR-1 task) run locally under that same account with that same Node runtime.
3. Create `%LOCALAPPDATA%\Jarvis\published` (printable-ASCII path, no junction) and run the owner
   CLI `enable` with the MCP's own accounts and modes. The receipt's `bindingSetId` must equal the
   MCP's. `status`: epoch 1, no generation, `publication_reset` on every bound source.
4. **Scheduler change (owner yes):** re-register the SDR-1 task with `-PublicationRoot`. Run it
   once by hand. Expected receipt: `publication.status = "published"`; `status` shows a generation
   and the restrictions the copy's evidence could not lift yet.
5. **MCP change (owner action, protected task):** add the two environment lines, restart the MCP
   task. Smoke: one `jarvis_academic_refresh` call; the answer must match the live answer except
   for downgrade-only limitations (`publication_*`).
6. Observe two or three days: SDR-1 receipts (`publication.status`, warnings
   `publication_deferred/failed/refused`), the MCP answers, and `status`.

`clear-staging` reports `complete: false` when its bounded pass did not see the whole staging
directory or a removal failed; repeated `false` means the directory holds entries the cleanup does
not own (look at it; do not delete by hand while a publisher may run).

Known operating effects: a publication-coupled SDR-1 run that cannot record its attempt (busy
lock, revoked, epoch mismatch, writer-recovery flag) stops without contacting any source; after an
SDR-1 recovery the owner also runs the publication `reset` (the writer-recovery flag is cleared
only there).

## 4. Rollback

Ordinary rollback (no urgency), in this order:
1. Confirm the live path is usable: the World State is not locked or in recovery (if it is, the
   MCP will answer "unavailable" on the live path too; say so before switching).
2. Remove the two environment lines from `start-academic-refresh.ps1` and restart the MCP task:
   the MCP reads the live World State again (unchanged default code path). Smoke one call.
3. Re-register the SDR-1 task **without** `-PublicationRoot`; check the new task action before the
   next step. (Revoking first would make every publication-coupled SDR-1 run stop at start.)
4. Optionally `revoke`.
5. Separately, only after confirming that no reader or writer uses the root any more (MCP on the
   live path, SDR-1 without the root, no pinned read in progress): delete
   `%LOCALAPPDATA%\Jarvis\published`. The World State itself is never written by the publication.

Urgent revocation of access: `revoke` first is allowed; the stated consequence is that SDR-1
refreshes stop until step 3 is done, and the MCP answers "unavailable" until step 2 is done.
