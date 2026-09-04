# Codex Operating Model for Jarvis

Status: initial controlled-pilot workflow.

## Purpose

Codex is an implementation agent for Jarvis. It accelerates repository work that benefits from direct codebase access, multi-file editing, test execution, diff inspection, and iterative repair. It does not replace the main architecture/integration review path.

## Roles

### Project owner

The project owner retains final authority over product intent, credentials, live provider connections, privacy decisions, and external-write capabilities.

### Main architect/integrator

The main architecture chat owns:

- roadmap and subsystem boundaries;
- security and privacy policy;
- World State and replay semantics;
- provider permission decisions;
- cross-source trust/correlation policy;
- task decomposition for coding agents;
- diff/CI review and integration decisions.

### Codex engineering agent

Codex owns the assigned implementation package inside an isolated branch/worktree:

- inspect relevant repository context;
- implement the requested change;
- update/add tests;
- run repository verification;
- inspect failures and iterate;
- return a structured engineering handoff.

Codex does not own unrequested architecture changes, provider permissions, or integration into `main`.

## Pilot topology

```text
Project owner
    |
    v
Main architect/integrator
    |
    | narrow task package
    v
Codex task worktree/branch
    |
    | code + tests + local verification
    v
Architect review + hosted CI
    |
    v
Explicit integration decision
    |
    v
main
```

Start with one Codex agent. Add parallel agents only after repeated clean handoffs and only for genuinely independent packages.

## Pilot acceptance criteria

The controlled pilot is considered successful when Codex demonstrates at least two complete task cycles in which it:

1. obeys `AGENTS.md` without permission expansion;
2. changes only the assigned package;
3. preserves Jarvis safety/truth invariants;
4. adds meaningful regression/boundary tests;
5. runs `npm run verify` successfully;
6. returns a clean, reviewable diff and structured handoff;
7. does not inspect or expose local secrets/provider content;
8. does not modify or merge `main`;
9. does not perform live provider access unless separately authorized.

After that, independent offline packages may be assigned to multiple Codex worktrees in parallel.

## Suitable Codex tasks

Good first-class Codex packages include:

- bounded implementation features with a written contract;
- test expansion and hostile-fixture coverage;
- refactors that preserve established behavior;
- replay/idempotency hardening;
- read-model/CLI implementation around an existing World State contract;
- CI failure investigation;
- mechanical migrations with explicit invariants;
- security review of a specific diff or subsystem.

Tasks that should remain architect-led before implementation include:

- deciding new provider trust semantics;
- choosing OAuth/write scopes;
- redefining World State or replay authority;
- deciding what raw provider content may persist;
- automatic critical-conflict resolution;
- adding generic remote execution/control;
- deciding when external writes become enabled.

## Task package template

Each Codex task should specify:

```text
TASK
<one narrow implementation goal>

BASE
<exact main or reviewed integration commit>

BRANCH
<required isolated branch/worktree name>

READ FIRST
<relevant docs and source files>

MUST IMPLEMENT
<observable requirements>

MUST NOT
<permission/privacy/architecture exclusions>

TESTS
<required regressions, hostile cases, replay/idempotency cases>

VERIFY
npm run verify

git status --short
git diff --check
git diff --stat

LIVE ACCESS
none unless explicitly stated otherwise

HANDOFF
branch, base, HEAD, changed files, tests/results, limitations, secret/live-access confirmation
```

## Integration rules

A Codex result is a candidate, not an automatic merge.

The integrator checks:

- base commit and branch ancestry;
- complete diff and file scope;
- architectural consistency;
- privacy/permission boundaries;
- failure semantics (`unknown`, `stale`, partial coverage);
- checkpoint/replay behavior where relevant;
- tests and hosted CI;
- whether `main` changed while the task was running.

Only then may the result be fast-forwarded or otherwise reconciled through the established integration policy.

## Live-environment rule

Offline implementation and real-provider proof are separate stages. Codex may prepare live-read tooling, but local credentials and provider-content access remain user-controlled boundaries. Real live gates should remain bounded, read-only where specified, privacy-minimal, and independently reviewed before execution.

## Parallelism rule

Parallel Codex work is valuable only when packages are independent. Avoid assigning two agents to overlapping files or unresolved shared architecture. Prefer isolated worktrees and explicit base commits so each result can be reviewed and reconciled deterministically.
