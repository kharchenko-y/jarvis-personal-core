# Jarvis — Current State Audit

Audit timestamp: **2026-09-03 16:43 Europe/Vilnius**  
Scope: read-only capability and repository audit. No production code, Moodle data, mail, calendar events, or automation configuration was changed.

## Status vocabulary

- **Verified** — observed directly in this pass.
- **Verified with limitation** — observed, but the capability is partial or constrained.
- **Claimed** — inherited from earlier context without direct evidence in this pass.
- **Exposed, untested** — a tool/capability is visible but was not invoked.
- **Unavailable** — an attempted capability returned a confirmed failure.
- **Not found** — searched in the current scope and no artifact was found.

## Environment and source inventory

| Component/capability | Claimed | Observed evidence | Status | Limitations |
|---|---|---|---|---|
| Current execution environment | General ChatGPT Work/Codex environment | Linux kernel 6.18; Node.js v24.19.0; Python 3.12.13 | Verified | This is not the user's Windows 11 machine |
| PowerShell/Windows access | Earlier background tasks were described as if they could change Windows files | `pwsh` is unavailable; no Windows filesystem is mounted | Unavailable | Cannot audit or modify the running Windows installation from this environment |
| Git repository | Existing Jarvis project/repository may exist elsewhere | `git rev-parse` reports no repository in the scratch workspace | Not found | ZIP contains no `.git` history |
| Local scratch source | Connector source might have been present locally | Initial workspace inventory contained prompts and course materials only | Not found | Source had to be retrieved from durable storage |
| Durable source archive | `VU-Moodle-Connector-v0.1.0.zip` exists | Library search resolved `/Учёба/VU-Moodle-Connector-v0.1.0.zip`; SHA-256 `d2a8c1ad0cccb7325d378107bebaa087aad70f371c9f97dfe3c21a549d5c4f46` | Verified | Filename says 0.1.0 although package contents say 0.1.12 |
| Connector package version | Version 0.1.12 | `package.json`, package lock, plugin manifest, server metadata and validator agree on 0.1.12 | Verified | Archive naming is misleading and should be corrected in a future controlled release |
| Source structure | Read-only MCP connector | Two source files, seven test files, plugin validator, Dockerfile, manifest, README and IDEAS.md | Verified | Small single-service connector, not a complete Jarvis Core |
| Dependency installation | Package is installable | `npm ci --ignore-scripts` installed 94 dependency packages in the isolated audit copy | Verified | Does not prove reproducibility on Windows without a Windows CI run |
| Automated tests | 45 tests pass | `npm test`: 45 passed, 0 failed | Verified | Tests are mocked/local, not live Moodle integration tests |
| Static/package validation | 12 Moodle functions are read-only | `npm run check` passed; validator reports 12 read-only functions | Verified | The function-name validator is a guardrail, not a formal Moodle permission proof |
| Test coverage | Not previously measured | Node coverage: 77.39% lines, 77.42% branches, 81.25% functions overall | Verified | MCP registration handlers and startup/error branches have weaker coverage |
| Dependency vulnerability audit | No known production vulnerabilities expected | `npm audit --omit=dev --json`: 0 known vulnerabilities | Verified | Point-in-time registry result, not a guarantee against undisclosed issues |

## Moodle connector and live service

| Component/capability | Claimed | Observed evidence | Status | Limitations |
|---|---|---|---|---|
| Live Moodle account | Yaroslav Kharchenko on VU Moodle 5.2.2 | Live profile call returned matching account, site and release | Verified | This confirms read access, not ownership of the Windows process |
| Live connector tool surface | 14 read-only tools | 14 Jarvis VU Moodle tools are exposed in the current environment | Verified | `fetch_file` returns content and should still be treated as untrusted input |
| Active courses | Seven autumn 2026/27 courses | Live course call returned seven current courses | Verified | French B1 visibility does not prove final registration status |
| Token readiness | Most required functions available | Readiness reports 11 of 12 required Moodle functions advertised | Verified with limitation | `core_calendar_get_calendar_upcoming` is not advertised |
| Upcoming calendar | Previously failed | Direct live call returned an error; readiness marks capability unavailable | Unavailable | Must use assignment/quiz/course sources and Google Calendar fallback |
| Study brief | Partial-source fallback works | Live brief returned courses, assignments and quizzes while reporting Moodle calendar failure | Verified with limitation | Brief cannot claim complete calendar coverage |
| Visible grades | Advertised function but previous `nopermissions` error | Direct grade call returned Moodle `nopermissions` | Unavailable | Readiness based on advertised functions overstates effective authorization |
| Course changes | Connector supports caller-owned cursor | Source and tests cover `core_course_get_updates_since` and `next_since_unix` | Verified in code/tests | No persistent cursor store exists yet; live change call not exercised in this audit |
| Completion, assignments, quizzes, announcements, file fetch | Implemented in connector | Source, tool registration, manifest, and tests confirm implementations | Verified in code/tests | Individual live endpoint success was not tested for every course in this pass |
| Moodle write isolation | Connector should be read-only | Hard-coded allowlist has 12 read functions; all exposed tools carry read-only annotations | Verified in audited source | The underlying Moodle token advertises many write-capable Moodle functions; safety depends on the connector never exposing them |

## Connected applications and scheduling

| Component/capability | Claimed | Observed evidence | Status | Limitations |
|---|---|---|---|---|
| Gmail connection | Gmail is connected and receives forwarded VU/Outlook mail | Profile call succeeded; a bounded read-only search returned results | Verified | This pass did not inspect forwarding configuration itself |
| Direct Outlook connection | Outlook may be available | Outlook profile returned `USER_NOT_LOGGED_IN` | Unavailable | Current design must rely on Gmail forwarding unless Outlook is explicitly connected later |
| Google Calendar connection | Four calendars available | Profile and calendar list calls succeeded; four calendars returned | Verified | Calendar event search was tested only on primary within a bounded window |
| Calendar set | Primary, Ukrainian holidays, VU year-2 schedule, VU Moodle deadlines | All four were returned by the live list call | Verified | Two secondary calendars are read-only to the authenticated user |
| Calendar read query | Morning automation can search bounded windows | Read-only primary-calendar search completed successfully | Verified | Zero events were returned for the tested primary window; this is not a failure |
| Morning Jarvis | Enabled daily at 05:30 Europe/Vilnius | Automation registry contains an enabled exact daily schedule beginning 2026-09-04 05:30 | Verified as configured | `last_run_time` is null; actual execution and delivery are not yet verified |
| Evening shutdown | Desired around 21:30 | Automation registry contains an enabled exact daily schedule at **21:00**, beginning 2026-09-03 | Verified as configured | Existing time differs from the earlier 21:30 design suggestion; `last_run_time` is null |
| Weekly Maxima check | Existing nutrition automation | Enabled weekly Sunday task is present | Verified as configured | It has a prior run but no next run is exposed in the registry result |
| IND registration reminder | Reminder for spring 2027 | Enabled one-time automation is present for 2026-12-08 | Verified as configured | Execution is future and therefore unverified |
| Old night build/report jobs | Earlier autonomous build experiment | Two tasks are present but disabled; both have past run timestamps | Verified | Their prompts exceeded the environment's actual local-code capabilities |
| Hourly condition watch | Desired quiet heartbeat | Automation platform documents a maximum hourly polling cadence without webhooks | Exposed, untested | No heartbeat automation is currently configured |
| Gmail webhook wake-up | Potential event-driven mail monitoring | Automation platform exposes webhook schema discovery for Gmail | Exposed, untested | No webhook was discovered or created in this pass |

## Jarvis-wide capabilities

| Component/capability | Observed evidence | Status | Limitation/gap |
|---|---|---|---|
| Persistent World State | No database, event journal or state files in connector archive | Not found | Current automations reconstruct context from sources and prompt text |
| Durable change checkpoints | Course update API accepts a cursor, but connector stores none | Not found | Scheduled jobs cannot reliably compare changes without external state |
| Unified memory | No structured profile, episodic memory, provenance model or retention policy in source | Not found | Chat/personal context is useful but is not an operational database |
| Planner with time/energy calibration | Only prompt-level prioritization exists | Not found | No feedback dataset or estimator exists |
| Policy/action broker | Read-only Moodle allowlist exists; no cross-service policy engine | Partial | Gmail and Calendar tools also expose writes, so orchestration must enforce policy outside connector descriptions |
| Obsidian integration | No Obsidian tool or mounted vault is exposed | Not found | Requires an explicit local/sync access design before implementation |
| World Awareness | General web access is available to the current interactive environment | Exposed, untested as a workflow | No source registry, persistent deduplication, event model or scheduled integrated workflow exists |
| Jarvis Lab/staging | Audit uses an extracted copy, but no permanent staging pipeline exists | Not found | No CI, branch isolation, approval gate or production promotion process |
| Backup/restore | ZIP in Library is a recoverable snapshot | Partial | No automated verified backup policy, restore drill or database backup exists |
| Kill switch | Automations can be disabled and connector process can be stopped | Partial | No single documented global stop control exists |

## Immediate audit conclusions

1. The Moodle connector archive is a credible, tested **read-only sensor**, not yet the Jarvis platform.
2. The current automation prompts are orchestration scripts without durable operational state; their ability to compare with a previous run is therefore not guaranteed.
3. Live Moodle capability discovery must distinguish an advertised function from a successful authorized call.
4. True 24/7 availability is not proven. The current interactive environment can reach the exposed Moodle plugin, but the architecture still lacks evidence about what keeps its endpoint alive when the user's Windows machine sleeps or is switched off.
5. The safest next step is an additive Jarvis Core around the connector, not a rewrite of the working connector.

