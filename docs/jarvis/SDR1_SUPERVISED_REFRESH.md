# SDR-1 — Supervised read-only academic refresh (interim)

Status (2026-11-07): owner-approved local interim. Moodle-only grant active; first
supervised live run completed against the production World State; owner-registered task
`Jarvis SDR-1 Academic Refresh` runs daily at 06:00 and 15:00 (local time). Calendar and
Gmail are implemented but not yet granted. Main HQ review is still required before merge.

Update 2026-11-13: merged to `main` (PR #175). Grant: Moodle and Calendar. Schedule: 06:00,
15:00 and 20:00 daily plus one run 5 minutes after the owner logs on (a laptop that was off
at 06:00 otherwise missed the morning refresh; the evening run keeps the 6-hour workload
scopes fresh into the evening). The minimum interval and due/skip planning keep extra
triggers cheap: nothing due means a no-op without provider access.

Owner request: refresh automatically twice a day (morning, afternoon) so ChatGPT sees
current Moodle / Calendar / Gmail state without a manual PowerShell refresh.

SDR-1 is an interim bridge until the governed ACQ-2C scheduled path lands. It adds no
new provider surface, scope or write capability: it invokes the existing canonical
`runSupervisedAcademicAcquisitionCycle` over the existing canonical due/skip planner
`buildCurrentAcademicAcquisitionPlan`, i.e. exactly what the 2026-10-02 manual
one-cycle refresh did through a temporary script. The only additional provider call is a
read-only `core_webservice_get_site_info` preflight.

It is **not** `run-acq1-live-two-cycle-proof.js` and never invokes it.

## Pieces

| File | Role |
| --- | --- |
| `jarvis-core/src/academic/sdr1-supervised-refresh.js` | grant, guards, World State checks, Moodle preflight, receipts |
| `jarvis-core/src/cli/run-sdr1-supervised-refresh.js` | live wiring (same bindings as ACQ-1) |
| `scripts/sdr1/run-sdr1-refresh.cmd` | task wrapper; sets read_only/network for its own process only; optional 3rd argument: Calendar/Gmail credentials directory (read in place) |
| `scripts/sdr1/register-sdr1-refresh-task.ps1` | preview by default; `-Register` creates the task; `-StateDir`/`-MoodleEnv` (absolute, together, with `-CredentialsDir`) select the release-folder layout |
| `scripts/sdr1/set-moodle-token.ps1` | owner-run; hidden input, verifies the token works before saving |
| `scripts/sdr1/status.ps1` | read-only owner status: last receipt, guards, grant, task, residue |

## Credentials

Read by the CLI only for granted sources, after all guards pass. Defaults (relative to the
checkout, gitignored): `data/credentials/moodle.env` (only `VU_MOODLE_TOKEN` is read; other
keys are ignored), `data/credentials/google-calendar.env`, `data/credentials/gmail-readonly.env`.
The owner writes them; agents never open them.

## Owner grant

`data/sdr1-refresh/grant.json` (owner-written, gitignored):

```json
{
  "version": "sdr1-supervised-refresh-grant-v1",
  "scope": "academic_readonly_refresh",
  "allowedSources": ["moodle"],
  "issuedAt": "2026-11-08T06:00:00Z",
  "expiresAt": "2026-11-22T06:00:00Z"
}
```

Exact keys only; `allowedSources` ⊆ `moodle`, `calendar`, `gmail`; lifetime ≤ 31 days;
expired, not-yet-valid or malformed → `refused_grant`, no credentials read. A source that is
not granted is always `skip` and never contacted. Start with one source; widen by editing
the grant. Receipts warn `grant_expires_soon` during the last 3 days.

## Guards (all fail closed)

In this order:

1. `STOP` in the state dir → `halted_kill_switch` (no World State access at all).
2. `RECOVERY_REQUIRED` in the state dir → `blocked_recovery_required`. Written whenever a
   run ends in recovery; the owner recovers, then deletes it.
3. Grant valid.
4. Single-flight `run.lock`. A live holder → `skipped_busy`. A lock is cleared when its
   writer process is gone, or when it is older than 2 h whatever its PID says (PID reuse
   after a crash/reboot must not block runs forever). A young unreadable lock blocks
   (`run_lock_unreadable`, exit 2).
5. Minimum 30 minutes between started runs → `skipped_min_interval`.
6. World State pre-check, before any credential is read:
   - database file missing → `world_state_missing` (SDR-1 never creates a World State);
   - ownership evidence younger than 45 min without a barrier → `world_state_owned_elsewhere`
     (another cycle is running; skip, exit 2);
   - any other ownership/barrier evidence, or malformed evidence →
     `world_state_ownership_residue`, recovery latch set. Residue is never removed
     automatically.
7. Per-source credentials and preflight **before** World State ownership is taken. A source
   whose local credential cannot be loaded, or whose preflight fails, is **excluded alone**
   (`excludedSources` in the receipt, warning `source_excluded`, exit code 2); the remaining
   granted sources still refresh. If excluding leaves nothing to refresh although something
   was due, the run is `stopped` with the exclusion reason (never reported as an all-fresh
   no-op). Excluded sources keep their last-known state, which the freshness policy reports
   as stale/expired on its own. Rationale: the coordinator stops the whole cycle at the
   first failing source, so without exclusion a broken Calendar credential would also stop
   Gmail.

   Moodle preflight (one read-only site-info call, no retries):
   - credential accepted (`moodle_credential_invalid` otherwise);
   - credential belongs to the configured site host (`moodle_site_mismatch`);
   - every wsfunction the due Moodle sources need is enabled (`moodle_function_unavailable`);
   - same Moodle user as on the first successful preflight (`moodle_identity_changed`).
     The pin `moodle-identity.json` stores only a hash of host + user id; delete it only
     when intentionally switching accounts.
   Calendar preflight: one OAuth access-token exchange, no Calendar data read
   (`calendar_credential_invalid` / `calendar_preflight_<code>`).

   Gmail has no parent-process preflight: its credentials stay inside the sanitized Gmail
   child processes (existing ACQ-1 boundary), and Gmail is the last source, so a Gmail
   failure in `prepare` is an ordinary clean stop (staged on a copy, production untouched).
8. One cycle, coordinator retry count 0, no SDR-1 retries.
9. Post-run verification after `completed`, `no_op` **and** ordinary `stopped`: ownership
   fully released and replay matched, otherwise recovery latch
   (`post_run_ownership_not_released` / `post_run_replay_mismatch`). After a completed run the
   canonical planner is re-run read-only and `freshnessAfter` is recorded; a refreshed scope
   that is still not fresh yields warning `refreshed_scope_not_fresh`.

Why the preflight exists (observed 2026-11-07, first live run): with an invalid token the
canonical coordinator's Moodle step failed, the in-place ingestion durably recorded the
failure (correctly marking scopes stale), the replay generation therefore no longer
matched the owned generation, and ownership release ended in `recovery_required` with
owner + publication-barrier residue beside the database. That residue blocked every World
State reader (including the Academic Refresh MCP) until manual recovery (~15 min).

## Freshness behaviour with two runs a day

The canonical planner decides; SDR-1 does not override TTLs (`FRESHNESS_POLICY.md`).
Morning: typically everything is due. Afternoon: 24 h scopes (courses, capabilities,
calendar registry) are skipped as fresh; 2–6 h scopes (announcements, course updates,
assignments, submissions, quizzes, completion, calendar occurrences, Gmail) refresh.
`unknown` / `uninitialized` / `expired` are always due.

## Receipts

Every invocation writes `data/sdr1-refresh/receipts/<UTC>-<runId>.json` and
`latest-receipt.json` (last 120 kept): status, stop reason, warnings, per-source plan
decision and outcome status/phase/error code, freshness before and after, post-run check,
HTTP attempt counters, grant expiry. A CLI refusal before a run (wrong mode, stray
`JARVIS_*` variable, CI) is also recorded as `refused_preflight` when the state dir exists.
No accounts, replay digests, paths, credential values or provider content.

Exit codes: `0` completed / no_op / halted / min-interval skip / a sibling SDR-1 run in
progress; `2` stopped, grant refused, World State busy elsewhere or unreadable lock;
`3` recovery required or latched; `1` CLI refusal (wrong mode, CI, bad args).

Staging artifacts (`data/sdr1-refresh/artifacts`) contain World State copies; after a
clean run only the newest 8 SDR-1 artifact directories are kept. After a recovery stop
nothing is pruned.

Every Calendar/Gmail publication also moves the previous whole database aside next to the
World State (`<db>.pre-calendar-promotion-<unix>`, `<db>.pre-gmail-promotion-<unix>`), each
with full personal data. After a verified-clean run (completed or ordinary stop) only the
newest 3 per kind, ordered by the unix suffix, are kept. Failed candidates, other archive
kinds, other databases and directories are never touched; after a recovery stop nothing is
pruned. These copies are rollback points, not backups: they sit on the same disk.

## Manual recovery (owner + agent)

1. `status.ps1 -DbPath <db>` shows the latch and whether residue exists beside the database.
2. Confirm the residue belongs to the latched run (owner/barrier timestamps) and that no
   SDR-1 or other cycle process is running.
3. Remove only `<db>.acq-access/owner.json` and `publication.json`, then verify the World
   State is unowned and replay matches.
4. Fix the cause (e.g. re-run `set-moodle-token.ps1`), then delete `RECOVERY_REQUIRED`.

## Google re-authorization (Calendar, Gmail)

First three-source live run (2026-11-07): Calendar excluded at preflight
(`calendar_credential_invalid`), Gmail stopped cleanly at prepare
(`authentication_required`); no residue, post-run check passed. The grant was returned to
Moodle-only until the owner re-authorizes.

Recurring expiry history (2026-09-23, before 2026-10-01, 2026-11-07) is consistent with a
Google OAuth consent screen in **Testing** publishing status, where Google expires refresh
tokens after 7 days. Unattended refresh needs the app switched to **In production**
(Google Cloud Console → OAuth consent screen → Publish app); an unverified personal app
then shows a warning at consent but its refresh tokens no longer expire weekly. This is an
owner decision and is not verified by SDR-1.

Owner-run re-authorization (interactive browser consent; writes the credential env files
in place; agents never open them):

```powershell
cd $env:USERPROFILE\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint
node jarvis-core\src\cli\bootstrap-google-calendar-oauth.js --client-json <desktop-client.json> --out-env data\credentials\google-calendar.env
node jarvis-core\src\cli\bootstrap-gmail-readonly-oauth.js --client-json <desktop-client.json> --out-env data\credentials\gmail-readonly.env
```

Then add `calendar` and `gmail` to the grant's `allowedSources`.

Done 2026-11-07: consent screen published (In production), both credentials re-issued, grant
widened to all three sources. Supervised run: Calendar `verified / publication_complete`;
Gmail stopped cleanly at prepare with `response_too_large` (one Gmail API response above the
client's 4 MB bound). Because the Gmail source account is credential-instance-bound, the new
credential started an uninitialized account with the 7-day bootstrap window, and one message
in that window is oversized. SDR-1 does not change the Gmail acquisition contract; as the
last source, Gmail failing does not block Moodle or Calendar. Open item for Main HQ: how an
oversized message should be represented (explicit partial coverage vs. fail-closed).

## Known limitations

- **Open architectural issue (Main HQ):** a Moodle failure *inside* the cycle (after the
  preflight passed: network drop, provider error mid-run) still ends in ownership residue
  and blocks World State readers until manual recovery. Fixing this belongs in the
  canonical coordinator's ordinary-failure path, not in SDR-1. SDR-1 latches
  `RECOVERY_REQUIRED` and stops running in that case.
- No alerting beyond receipts, `status.ps1` and the task's last result.
- The task is killed after 30 minutes; a kill mid-cycle leaves residue (latched on the
  next run).
- The task runs only while the owner is logged on and never wakes the machine. A run
  missed during sleep starts after wake.
- The task runs the code from the development clone it was registered from.
- Owner-local interim; the ACQ-2C governed path supersedes it.
