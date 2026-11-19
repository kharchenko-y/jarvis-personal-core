# Published generation (H1.2): activation runbook

Status 2026-11-17: the code is merged (`74e7718`, PR #190, contract revision 9) and **off**. The MCP
reads the live World State (`ACADEMIC_REFRESH_READ_SOURCE` unset) and SDR-1 runs without a
publisher (`--generation-publication-root` absent). This document lists what must be true before
the owner switches it on, the remaining blockers, the steps, and the rollback. Every step that
changes a scheduled task, the MCP start script or a running process is announced first and needs
the owner's explicit yes for that step.

## 1. Activation condition: the lock boundary (contract, lock section)

Read-only check: `scripts/publication/inspect-activation-boundary.ps1 -NodeExe <node.exe>`. It
changes nothing; it holds a temporary pipe for a synthetic root under `%TEMP%` for ~15 s.

Result on the target laptop, 2026-11-17 (Windows 11, normal user):

| Question | Observed | Meaning |
| --- | --- | --- |
| Who may create instances of a publication pipe | SYSTEM, Administrators, the owner's account (full control). Everyone / Anonymous: read only (`0x120089`, no `FILE_CREATE_PIPE_INSTANCE`, no write) | Only processes of the owner's account (or admins) can take or squat the lock name. Other accounts cannot. |
| Anonymous SMB access to pipes | `RestrictNullSessAccess = 1`, `NullSessionPipes` empty | An anonymous SMB session cannot open the pipe. |
| SMB server | `LanmanServer` running, automatic, listening on TCP 445 on all addresses | The pipe namespace is reachable over SMB **if** the firewall lets 445 in. |
| Network profiles | both active interfaces `Public`; firewall enabled on all profiles, default inbound = block | |
| Inbound allow rules naming TCP 445 | none enabled | |
| Broad inbound allow rules for `System` | one built-in rule, "WFD Driver-only (TCP-In)": program `System`, any local port, any remote address, all profiles | **Open question.** If it is not restricted further by the platform, an authenticated remote user could reach SMB. Even then such a user can only connect and read (the pipe sends nothing and drops every connection); creating an instance or writing is denied by the pipe's DACL. |

**Owner confirmation needed (one of):**
- A. The owner confirms from another device that TCP 445 of this laptop is not reachable (e.g. a
  connection test from a phone/another PC on the same network) — then the boundary holds as is; or
- B. The owner decides to close SMB inbound explicitly (owner action, not Claude's): either stop
  and disable the `LanmanServer` service if no folder sharing is used, or add an inbound block
  rule for TCP 445 on all profiles; or
- C. The owner accepts the residual risk in writing: only an authenticated remote user, and only
  "connect and read nothing"; no lock takeover is possible.

Without A, B or C, publication mode stays off.

**Decision and result (2026-11-18/19): option B, done by the owner.** The owner stopped and
disabled the `LanmanServer` service from an elevated shell. After a reboot: `LanmanServer`
stopped/disabled, the SMB drivers `srv2`/`srvnet` stopped (manual start, no longer started), no
listener on TCP 445. The pipe DACL is unchanged (instances: SYSTEM, Administrators, the owner's
account only). The MCP and the tunnel came back after the reboot (`/healthz` 200). **The lock
boundary condition is met.** If folder sharing is ever re-enabled, this condition must be
re-checked before publication mode stays on.

## 2. Blockers before activation (one small package, Codex review)

1. **Owner CLI.** `enable` / `status` / `revoke` / `reset` / `clear-staging` over the existing
   functions. `enable` takes the binding from the same values the MCP start script uses
   (account/mode for Moodle, Calendar, Gmail) and prints the resulting `bindingSetId`, which must
   equal the MCP's. `status` prints only bounded fields (epoch, generation name/age, restrictions,
   attempt outcome, writer-recovery flag).
2. **Gmail is bound in the MCP but not granted to SDR-1.** The current SDR-1 grant is
   `moodle + calendar`; the MCP binding is `moodle + calendar + gmail`. The publication binding must
   equal the MCP's (same `bindingSetId`), so Gmail is bound but never part of an SDR-1 attempt, and
   in revision 9 a restriction is lifted only for sources of the attempt: Gmail would stay
   `publication_reset` for ever. Options:
   - (a) contract change: lift with final-copy evidence also for bound sources outside the
     attempt that did not fail in it (the evidence rule is writer-independent); Gmail is then
     shown as fresh exactly when the copy proves a Gmail commit after the watermark;
   - (b) grant Gmail to SDR-1 (depends on #189, Gmail per-message degradation);
   - (c) accept a permanent `publication_reset` limitation on Gmail (it is health-only in the
     MCP answer).
   Recommendation: (a), reviewed by Codex.
3. **Release wiring.** `scripts/sdr1/run-sdr1-refresh.cmd` gets an optional publication-root
   argument passed to `--generation-publication-root`; `register-sdr1-refresh-task.ps1` gets a
   matching optional parameter. The MCP side needs only two environment lines in the owner's
   `start-academic-refresh.ps1` (outside the repository):
   `ACADEMIC_REFRESH_READ_SOURCE=published_generation` and
   `ACADEMIC_REFRESH_PUBLICATION_ROOT=%LOCALAPPDATA%\Jarvis\published`.

## 3. Steps (after section 1 is confirmed and section 2 is merged)

1. Build and activate a release with the package (existing `new-release.ps1` / smoke /
   `activate-release.ps1`). MCP restart picks it up later; nothing is switched yet.
2. Create `%LOCALAPPDATA%\Jarvis\published` (printable-ASCII path, no junction) and run the owner
   CLI `enable` with the MCP binding. Check `status`: epoch 1, no generation, `publication_reset`.
3. **Scheduler change (owner yes):** re-register the SDR-1 task with the publication root. Run it
   once by hand. Expected receipt: `publication.status = "published"`; `status` shows a generation
   and the restrictions that the copy's evidence could not lift yet.
4. **MCP change (owner action, protected task):** add the two environment lines, restart the MCP
   task. Smoke: one `jarvis_academic_refresh` call; the answer must match the live answer except
   for downgrade-only limitations (`publication_*`).
5. Observe two or three days: SDR-1 receipts (`publication.status`, warnings
   `publication_deferred/failed/refused`), the MCP answers, and `status`.

Known operating effects: a publication-coupled SDR-1 run that cannot record its attempt (busy
lock, revoked, epoch mismatch, writer-recovery flag) stops without contacting any source; after an
SDR-1 recovery the owner also runs the publication `reset` (the writer-recovery flag is cleared
only there).

## 4. Rollback (any time)

1. Remove the two environment lines from `start-academic-refresh.ps1` and restart the MCP task:
   the MCP reads the live World State again (the default path is unchanged code).
2. Re-register SDR-1 without the publication root (or run `revoke`: then SDR-1 stops at start
   until the root argument is removed — remove the argument first).
3. Optionally `revoke` and delete `%LOCALAPPDATA%\Jarvis\published`. The World State itself is
   never written by the publication; nothing else needs restoring.
