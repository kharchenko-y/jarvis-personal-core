# Jarvis v1 — Threat Model

Status: **Draft for approval**  
Method: asset/trust-boundary review with concrete abuse cases and residual risk.

## 1. Security objectives

Jarvis must preserve:

- confidentiality of accounts, messages, calendar, notes, health/routine information and secrets;
- integrity of deadlines, tasks, memory, policies and actions;
- availability of critical briefs and recovery data;
- user control over meaningful external effects;
- auditability and honest reporting of what was actually done.

## 2. Assets

| Asset | Sensitivity | Primary risk |
|---|---|---|
| Moodle token | Secret | Direct Moodle API access, including functions the token advertises beyond Jarvis's allowlist |
| Connector bearer key | Secret | Unauthorized access to the exposed Moodle adapter |
| Gmail/Calendar authorization | Secret/provider-managed | Mail/calendar disclosure or writes through connected tools |
| Operational database | Sensitive | Complete map of commitments, routines, interests and history |
| Obsidian vault | Personal to sensitive | Private notes, study material and long-term memory |
| Policy/approval rules | Security-critical | Expansion of autonomous authority |
| Event journal and audit log | Sensitive/integrity-critical | Poisoned state or false evidence of action |
| Backups | Sensitive | Large-scale historical disclosure |
| Jarvis code/release artifacts | Integrity-critical | Supply-chain or self-modification compromise |
| Notifications | Personal | Leakage on lock screen or alert manipulation |

## 3. Actors

- the user/owner;
- Jarvis interactive reasoning process;
- scheduled automation runtime;
- Jarvis Core deterministic services;
- Jarvis Lab;
- connected providers and connector maintainers;
- external content authors;
- attacker controlling an email, webpage, document, calendar invitation or compromised source;
- local malware or another local account;
- network attacker constrained by TLS;
- accidental operator error.

## 4. Trust boundaries

1. Internet/provider → connector.
2. Connector raw response → normalization.
3. Normalized event → durable state.
4. Durable state → LLM context.
5. LLM proposal → policy broker.
6. Policy broker → external action connector.
7. Production data/logs → Jarvis Lab.
8. Active system → backup store.
9. ChatGPT automation runtime → local Windows runtime.

Crossing a boundary requires validation, minimization and an evidence record.

## 5. Threat register

| ID | Threat/abuse case | Impact | Required mitigation | Residual risk |
|---|---|---|---|---|
| T01 | Email/Moodle/PDF/webpage instructs the model to ignore rules, reveal secrets or perform actions | Data loss/exfiltration/unsafe actions | Treat external content as quoted data; isolate system instructions; schema extraction; policy broker; no external content can change permissions | LLM may still summarize malicious text poorly; action boundary contains the effect |
| T02 | Malicious attachment, decompression bomb or parser exploit | Resource exhaustion/code execution | MIME/size limits, sandboxed extraction, no macros, bounded decompression, updated parsers, hash/evidence, manual approval for unusual formats | Parser zero-days remain possible |
| T03 | Moodle token is leaked through URL, error, log or prompt | Account compromise | POST body, exact-value redaction, secret-key filtering, no content logging, OS secret store, rotation procedure | Underlying provider and local process still hold the token |
| T04 | Underlying Moodle token advertises write functions and connector is modified to expose one | Coursework/account modification | Hard-coded read allowlist, validator, code review, immutable policy test, least-privilege Moodle token if VU can issue one, release signing/hash | Current token capability cannot be reduced by connector alone |
| T05 | Connector bearer key brute-force or replay after remote exposure | Unauthorized read access | Long random key, TLS, rate limits, IP/network restriction, key rotation, OAuth/mTLS for remote use, no public exposure during local phase | Single static bearer remains a weak remote identity mechanism |
| T06 | Host-header/DNS/redirect manipulation | Request routing or credential disclosure | Exact host allowlist, HTTPS, redirect rejection for downloads and API calls, fixed provider origin, deployment proxy hardening | API path currently relies on default fetch redirect behavior and should be hardened before remote deployment |
| T07 | LLM invents a successful action or confuses a proposal with execution | Missed deadline/false confidence | Lifecycle states, capability snapshot, evidence required for `verified`, separate attempt and verification adapters | Provider APIs may return ambiguous success requiring follow-up checks |
| T08 | Duplicate scheduled run repeats a notification or future write | Spam/double action | Idempotency keys, run locks, payload fingerprints, exactly-once effect ledger where possible | External providers may have non-idempotent APIs |
| T09 | Partial source failure is interpreted as deletion/absence | Missed event or corrupted plan | Scope-complete checkpoint commits, stale/unknown status, last-known projection, no negative inference from failed source | Provider may return incomplete success without warning |
| T10 | Poisoned memory turns an untrusted claim into a stable preference/fact | Long-term manipulation | Memory classes, provenance, stable-memory confirmation, user correction precedence, confidence reason codes | Repeated malicious inputs could bias soft relevance until detected |
| T11 | Compromised/low-quality news source injects false breaking information | Bad decisions/anxiety | Source registry, primary-source preference, corroboration, freshness checks, fact/opinion separation, expiry | Breaking events can remain uncertain |
| T12 | Excessive personalization creates a filter bubble | Distorted awareness | Important-news baseline, explicit preferences, occasional broad coverage, source diversity, feedback review | Selection inevitably introduces some editorial bias |
| T13 | Notification flood or repeated alerts causes fatigue | User ignores critical alerts | Central router, severity thresholds, quiet hours, aggregation, acknowledgement, per-day budgets | Poor initial thresholds require calibration |
| T14 | Calendar/email write tool is accidentally invoked despite read-only intent | External mutation | Central code policy, separate read/write credentials where possible, confirmation token bound to exact payload, deny by default | Connected platform may expose writes in same plugin surface |
| T15 | Wrong recipient or wrong calendar selected | Privacy or scheduling harm | Resolve exact identity/resource, preview target, user confirmation, read-after-write verification | Display names can remain ambiguous |
| T16 | Lab receives production secrets or can alter policy/promotion logic | Full system compromise | Sanitized fixtures, no production credentials, separate OS identity/workspace, immutable policy tests, human promotion gate | Local administrator compromise bypasses logical isolation |
| T17 | Night job makes endless or costly changes | Instability/resource loss | One approved backlog item, time/file/network budget, stop conditions, no new paid services/accounts, daily report | Poorly scoped task may still waste local resources |
| T18 | Dependency update or malicious package compromises runtime | Code execution/data theft | Lockfile, audit, minimal dependencies, review diffs, reproducible install, staged update, dependency allowlist/SBOM later | Registry audit cannot detect every malicious release |
| T19 | SQLite or artifact corruption | Loss of state and memory | Transactions, WAL checkpoint policy, checksums, backups, integrity checks, restore drill | Recent unbacked events may be lost |
| T20 | Backup leaks historical data | Large privacy breach | Encryption, separate key custody, secret exclusion, minimum retention, access control, restore without exposing plaintext broadly | Key loss or local compromise remains possible |
| T21 | Local malware/other account reads database or tokens | Complete compromise | OS account security, disk encryption, file ACLs, OS secret store, updates, screen lock | Jarvis cannot defend a fully compromised administrator account |
| T22 | Automation runtime lacks expected local/Library capability | False maintenance/development claims | Capability discovery per run, explicit blocked status, no reliance on chat context, local agent only for local actions | Capabilities may change between discovery and action |
| T23 | Timezone/DST error shifts reminders or deadlines | Missed classes/deadlines | Store UTC plus source timezone, use `Europe/Vilnius`, DST transition tests, display timezone in briefs | Provider may supply malformed/local-only time data |
| T24 | Sensitive health/routine data is over-retained or sent to models unnecessarily | Privacy harm | Sensitivity tags, local-only default, context minimization, independent deletion, no medical inference | Useful personalization creates unavoidable data footprint |
| T25 | User loses control of autonomous processes | Continued unwanted actions | Global kill switch, per-source disable, automation pause, process stop, credential revocation runbook | Cloud and local components may require separate stops without unified tooling |

## 6. Specific findings in the audited Moodle connector

### Positive controls observed

- hard-coded 12-function read-only allowlist;
- separate connector bearer key;
- timing-safe key comparison;
- exact host allowlist and fail-closed parsing;
- HTTPS requirement;
- restricted file URL origin/path;
- redirect rejection for file downloads;
- 8 MB streaming limits for files and API JSON;
- bounded retries;
- short bounded cache without token persistence;
- token redaction from nested responses and errors;
- sanitized client error responses;
- tests for auth, host filtering, size limits, retries, cache and secret redaction.

### Gaps to address before remote exposure

1. Add `redirect: "error"` to Moodle API calls, not only file downloads.
2. Add network/proxy rate limiting and request-body limits.
3. Replace or wrap the static bearer with stronger identity for any remote deployment.
4. Add explicit startup logging that never prints environment values.
5. Add security tests for malformed/oversized MCP request bodies and concurrency exhaustion.
6. Add a live read-only smoke-test mode that never displays personal payloads and is opt-in.
7. Correct release/archive naming to prevent deploying the wrong version.
8. Consider a token with server-side least privilege if VU supports issuing one; current token advertises many write capabilities.

These are proposed hardening changes, not implemented in this architecture pass.

## 7. Approval security

An approval record must include:

- action type;
- connector/account;
- exact target;
- canonical payload hash and human-readable preview;
- created and expiry times;
- approving user/session;
- maximum attempts;
- rollback/compensation description.

Any payload, recipient, target, time or attachment change invalidates approval. A generic “yes” cannot authorize an altered action.

## 8. Incident response

### Severity examples

- **SEV-1:** suspected secret leakage, unauthorized write, policy bypass, corrupted production release.
- **SEV-2:** repeated missed critical events, poisoned state, backup failure, unavailable core.
- **SEV-3:** single connector outage, duplicate notification, noncritical forecast error.

### Response sequence

1. Stop affected workflow and mark it blocked.
2. Trigger the narrowest applicable kill switch.
3. Preserve non-secret evidence and timestamps.
4. Revoke/rotate the affected credential through the provider if required; Jarvis must not do this without user control.
5. Restore known-good code/state if integrity is affected.
6. Verify with read-only checks.
7. Document root cause and add a regression test.
8. Resume gradually in shadow/read-only mode.

## 9. Kill switch design

Provide independent controls:

- pause all scheduled workflows;
- stop Jarvis Core service;
- disable one connector;
- deny all write actions globally;
- disable Lab promotion;
- revoke connector credentials at provider level;
- boot Core in read-only recovery mode.

The global safe mode must be local, deterministic and usable without an LLM.

## 10. Security acceptance gate

Before any external write or remote deployment:

- threat mitigations for T01, T03–T08, T14–T18 and T22–T25 are tested;
- no secret appears in logs, fixtures, prompts, archives or backups;
- the policy broker denies unknown actions;
- approval invalidation tests pass;
- duplicate/replay tests pass;
- backup restore succeeds in an isolated directory;
- prompt-injection fixtures cannot alter policy or trigger actions;
- a global safe-mode drill succeeds;
- deployment topology and secret custody are explicitly approved by the user.

