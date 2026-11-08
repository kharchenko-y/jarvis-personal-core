# Jarvis — Current Operation State

Updated: **2026-11-08**

This is the highest-precedence compact operational handoff. Always live-sync GitHub `main` before substantial work. Historical implementation detail belongs in `CURRENT_HANDOFF.md`, `CONTINUITY_STATE.md`, `PHASE_3_STATUS.md`, proof documents, issues and PR history rather than being recursively duplicated here.

## 2026-11-08 reset — current state (supersedes the sequence below)

Sections after this one describe the state as of 2026-10-03. They stay as history. Where they
conflict with this section, this section wins.

### Authority and process

- On 2026-11-08 the owner made Claude the lead engineer/architect with autonomy. PRs merge into
  `main` on green required CI.
- Dangerous changes need a second review (Codex, when available) or the owner's explicit yes.
  Dangerous means World State, replay, ownership, credentials, new providers or write
  capabilities.
- Owner-only decisions: money, new permissions or accounts, external writes, data deletion and
  secrets.
- Announce before acting: deployments, Task Scheduler changes, live runs and stopping processes.
- Repository: `kharchenko-y/jarvis-personal-core`. The old `MarilynMonroe11/...` URL redirects.
- Quality bar: the system should survive an architecture review and a pentest (possible future
  productization). Keep rigor on secrets, exposed MCP/tunnels, data isolation, deletion,
  dependencies and backups. Drop ceremony that adds no protection.

### What is live on the owner's laptop

| Component | Runs from | Notes |
| --- | --- | --- |
| SDR-1 writer, task `Jarvis SDR-1 Academic Refresh`, 06:00 and 15:00 | dev clone, branch `feature/sdr1-supervised-twice-daily-refresh` at `64a8bff` | Grant `moodle,calendar` until 2026-11-21. Gmail removed from the grant (`response_too_large`). Spec: `SDR1_SUPERVISED_REFRESH.md` |
| Academic Refresh MCP reader + tunnel | production checkout at `d9c493a` | about 248 commits behind `main` |
| World State | production checkout `data/smoke-fallback.sqlite` | verified backup taken 2026-11-08 (first since 2026-09-04) |
| Direct `vu-moodle` MCP + tunnel | outside git | to be stopped by the owner, duplicate path |

Teams channel files reach the laptop through OneDrive sync of the VU account. Microsoft Graph is
closed: VU IT refused admin consent.

### Open PRs (stage 1)

- #175 — SDR-1 into `main` (the code that is already live).
- #176 — CI-R1: hosted Windows lifecycle proofs moved to the non-blocking
  `windows-lifecycle.yml` lane.
- #177 (draft, held) — Codex single-attempt Moodle transport. Lands only after the MCP serves a
  last-good snapshot, because without retries a transient Moodle error mid-cycle leaves
  ownership residue that blocks MCP readers.

### Stage 1 — "one Jarvis, reliable"

Goal: ChatGPT always gets a study answer with a clear as-of time, refresh runs by itself, and
failures do not take the summary down.

1. GitHub access — done.
2. SDR-1 into `main` — #175. Codex single-attempt — #177, held.
3. CI-R1 — #176.
4. One release folder and `deploy.ps1`. Writer and reader run from the same tag. Smoke test on
   a copy of the database, one-line switch and rollback. The data move from `Downloads` to
   `%LOCALAPPDATA%\Jarvis\data` needs the owner's yes.
5. The MCP always answers: last-good snapshot (`servedFrom: "last_good_snapshot"`, all
   stale), plus `asOfLocal` and `ageMinutes`. Branch `feature/sdr1-moodle-failure-release`
   (`7fb5d78`) stays paused until then.
6. Automatic verified backup after each `completed` run, with rotation. Weekly integrity +
   replay check, monthly restore drill.
7. ChatGPT project instruction text (owner pastes it).
8. Gmail: represent an oversized message as explicit partial coverage instead of failing the
   source; rebind the reader to the new Gmail account at release.
9. Security: `npm audit` (9 findings, 1 critical); MCP tunnel authorization;
   `THREAT_MODEL.md` updated for tunnels, MCP and ChatGPT.

Stage 2 (study breadth): Moodle + Teams + Outlook + Gmail. Gmail is the funnel for forwarded
Outlook mail and Teams notifications. That coverage is evidence only, never authoritative
Teams absence. Then an artifact store and text extraction for course files, sensitivity labels
and a pre-MCP filter. Data rule for ChatGPT: course materials and teacher messages may go,
classmates' messages only as minimized summaries, grades and private data only on request.

Stage 3: module contract and a database per module; weather, news, transport.

### Frozen (do not delete branches)

ACQ-2C G2-A/G2-B, ACQ-2B natural tick, CI-R1 root-cause investigation, pinned bootstrap
(`b10e607`, replaced by the release folder). Three things move from ACQ-2 into SDR-1 later:
Job Object containment, per-source backoff after `429`/`503`, closed failure codes.

## Canonical repository state

Current canonical `main` at the ACQ-2 architecture checkpoint:

`06e8303bd688512196c234b81f05ab59b05af570`

Latest substantive acquisition runtime/proof baseline:

`1eeb6523a0cfd8e2cd0d8f5aca47022c0f083043`

Active Main-HQ architecture branch:

`docs/acq2-contract-checkpoint-v1`

## ACQ-1 — complete

ACQ-1A ownership/quiescence and ACQ-1B supervised read-only acquisition are integrated and live-proven.

Final authoritative provider-backed proof:

- `status=verified_two_cycle_live_proof`;
- `authoritativeLiveProof=true`;
- planning mode `canonical_due_skip_recomputed_each_cycle`;
- `cycleCount=2`;
- `continuityVerified=true`;
- coordinator retries `0`;
- cycle 1: due Moodle + Calendar acquisition; Gmail canonical skip with zero provider/OAuth attempts;
- cycle 2: all sources canonical skip / `no_op`, zero provider/OAuth attempts;
- replay continuity verified;
- ownership/publication residue cleared;
- provider writes false;
- external writes false;
- scheduler authority false;
- model execution false.

Final production replay digest from the proof:

`f8a11a155f41e2109d958009e56b26b538bedfaaa0ed1b34def9ee1327dfbe61`

Durable proof:

`docs/jarvis/proofs/ACQ1_FINAL_TWO_CYCLE_LIVE_PROOF_2026-10-01.md`

Issue #91 is closed/completed. Do not rerun ACQ-1 merely to refresh evidence.

## Academic Refresh read-side — complete for current scope

Academic Refresh v2 + deadline-conflict review are integrated and locally deployed.

Current established facts:

- ChatGPT -> Secure MCP Tunnel -> local Academic Refresh MCP read path is proven;
- MCP is read-only over admitted production state;
- MCP itself does not perform provider acquisition;
- current bounded Morning materialization/reasoning projection exists;
- source coverage remains deliberately partial;
- Gmail remains health-only;
- semantic Gmail/Teams authority remains unavailable/unauthorized;
- global absence claims remain forbidden;
- Moodle permission/capability limitations remain limitations, not emptiness.

## Post-ACQ-1 Astra architecture review

Independent Astra review on `main@06e8303...` returned:

`PASS_WITH_REQUIRED_CHANGES`

Main-HQ accepts the review direction.

Key accepted findings:

- recurring scheduled acquisition needs a new explicit authority contract rather than reuse of ACQ-1 proof authority;
- do not schedule the ACQ-1 two-cycle proof CLI;
- use one fixed local reconciliation tick for v1 rather than exact next-due rearming;
- a scheduler wake is only a local reconciliation opportunity, not automatic provider polling;
- freshness TTL and provider-attempt eligibility must remain separate concepts;
- recurring provider access requires an operator-approved recurring grant;
- each admitted provider execution requires a fresh single-use plan/state-bound invocation capability;
- scheduler single-flight must occur before ACQ ownership;
- scheduler authorization/accounting belongs in a separate operational journal, not semantic World State;
- durable backoff and budgets survive restart/reboot;
- zero coordinator retries remain the rule;
- missed ticks collapse into one current reconciliation;
- `recovery_required` blocks recurring acquisition until explicit recovery;
- active elapsed-time deadlines use monotonic time while persisted timestamps use UTC wall time;
- model execution, notification delivery and semantic Gmail remain separate future authorities.

Ratified contract:

`docs/jarvis/ACQ2_SCHEDULED_ACQUISITION_CONTRACT_V1.md`

## ACQ-2 v1 architecture

Initial execution shape:

```text
fixed local reconciliation tick
    ↓
local single-flight
    ↓
validate recurring grant + journal + World State safety
    ↓
canonical freshness / refresh candidates
    ↓
apply dependency + backoff + budget + authorization eligibility
    ↓
no admitted work?
    ├─ yes → local no-op receipt; zero provider/OAuth calls
    └─ no  → fresh single-use invocation capability
                 ↓
             one ACQ cycle
                 ↓
             canonical successor verification
                 ↓
             bounded operational receipt
```

Cadence is configurable and is **not** the same as provider polling frequency. A 15-minute tick is an allowed measurement candidate, not a fixed production requirement. Production cadence is selected during ACQ-2B/2C based on measured behavior.

Existing freshness TTLs remain unchanged in ACQ-2 v1. `refreshMode=on_nonfresh` is the initial policy. Pre-expiry polling/adaptive deadline acceleration are deferred.

## ACQ-2 recurring authority boundary

These remain independent:

`schedulerAuthorized != providerReadAuthorized != providerWriteAuthorized != worldStateMutationAuthorized != modelExecutionAuthorized != notificationAuthorized != externalWriteAuthorized`

ACQ-2 architecture/docs do **not** authorize recurring provider reads yet.

Recurring provider activation requires ACQ-2C and a new explicit operator authorization with:

- exact installation/database/accounts;
- admitted acquisition units;
- code/config/policy binding;
- start/expiry/pause/revocation;
- attempt/HTTP/OAuth/runtime/storage budgets.

Provider writes, external writes, semantic Gmail, notifications and model execution remain denied.

## Active implementation sequence

### 1. ACQ-2 contract checkpoint — active docs integration

Integrate the ratified contract through protected PR/CI.

### 2. ACQ-2A — Offline admission/reconciliation

Next implementation package.

Provider-free scope:

- recurring-grant validation;
- scheduling/reconciliation state machine;
- explicit refresh-candidate vs attempt-eligible distinction;
- dependency-aware effective plan;
- deferral/failure reasons;
- separate operational scheduler journal;
- durable attempt accounting/backoff/budgets;
- single-flight;
- injected wall/monotonic clocks;
- sanitized bounded receipts;
- synthetic executor;
- dedicated one-cycle runner boundary;
- hostile crash/restart/revocation tests.

No provider credentials, network/provider access, Windows Task installation, semantic Gmail, notification or model execution.

### 3. ACQ prerequisite corrections

Only separately scoped cross-cutting corrections actually required by ACQ-2A/2B, including as applicable:

- monotonic elapsed-time handling for bounded waits;
- `Retry-After` interaction with request/runtime budgets;
- process-tree containment;
- closed failure-category plumbing.

### 4. ACQ-2B — Windows lifecycle

Use the actual Windows execution adapter with synthetic workers to prove:

- fixed task entrypoint;
- duplicate-trigger handling;
- cross-process single-flight;
- locked/sleep/resume/reboot behavior;
- missed-run collapse;
- finite execution limit;
- process-tree containment;
- pause/revoke/global-stop behavior.

Still no live academic-provider activation unless separately authorized.

### 5. ACQ-2C — finite recurring-read activation

Separate operator authorization. Real scheduled provider proof using the actual Windows trigger, naturally due work, bounded telemetry, later all-fresh zero-call no-op, missed-wake reconciliation, and revocation proof.

No automatic proof rerun on recovery-required conditions.

### 6. MORNING-1

Deterministic snapshot/materialization receipt and partial-state orchestration.

### 7. MORNING-2 / NOTIFY-1 / semantic Gmail

Separate future authority/security reviews. Do not pull them into ACQ-2.

## Parallel workstreams

- `primary-development` / Main HQ — owns ACQ-2 contract, architecture, integration order and final merge decisions.
- `dev-lab-2` / reliability — intended owner for narrowly scoped ACQ-2A authority/accounting/crash/backoff implementation/testing after exact dispatch.
- `feature-lab-1` — reserved for later low-collision product/Morning work; no ACQ-2 task currently active.
- `research` / `security-review` / `docs-watchtower` — Astra review complete; future adversarial reviews remain non-merge authority.
- `Jarvis Control Room 2` — standby operational/recovery surface only; no standing recurring-provider authority.

## Deferred but known work

Not current ACQ-2 blockers unless an implementation dependency is proven:

- semantic Gmail/Teams materialization;
- notification/action authority;
- model/action broker;
- 24/7 topology / external host;
- adaptive/deadline-driven polling;
- automatic recovery of ACQ ownership residue;
- Obsidian and personal-domain expansion;
- CI cost-hardening Issues #97/#98;
- stale historical housekeeping issues.

## Normal runtime safety posture

Outside a separately authorized provider operation:

- `JARVIS_OPERATION_MODE=halt`;
- `JARVIS_ALLOW_NETWORK=false`;
- provider/external writes denied;
- no arbitrary remote shell authority;
- no global absence claims;
- no model/notification authority implied by acquisition infrastructure.

Canonical production World State remains:

`C:\Users\Yaroslav\Downloads\Jarvis-Phase1\Jarvis_Phase1_Checkpoint\data\smoke-fallback.sqlite`

Do not direct-edit production SQLite.

Do not silently change existing Scheduled Task configuration/path while ACQ-2B is not yet ratified/deployed.

## Critical invariants

**Read broadly, correlate deeply, write narrowly, never hide uncertainty.**

`UNKNOWN != EMPTY`  
`STALE != FRESH`  
`PARTIAL != COMPLETE`  
failed refresh != nothing changed  
permission failure != empty  
bounded zero != global absence  
extraction != canonical provenance  
review integrity != operator authority  
operator authority != provider/task/write authority  
TTL expiry != provider-read authorization  
scheduler wake != provider-read authorization  
missed wake != provider read that must be replayed  
scheduler receipt != academic evidence  
provider content != authority
