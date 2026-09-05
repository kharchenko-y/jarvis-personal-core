# Morning Shadow Calendar Production Live Proof — 2026-09-05

## Purpose

This immutable proof records the first successful privacy-minimal offline verification that canonical production Google Calendar World State is consumed by the production Morning Shadow read path.

This proof is evidence of local World State consumption only. It is not a provider refresh, does not establish schedule absence, and does not grant Calendar write authority.

## Operator environment

Before verification:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`
- direct Google Calendar credential environment variables removed
- external-write authorization environment variables removed
- canonical production World State path resolved from the retained verified Calendar stage binding manifest

After verification, the parent shell remained:

- `JARVIS_OPERATION_MODE=halt`
- `JARVIS_ALLOW_NETWORK=false`

## Verified result

Verifier version:

- `morning-shadow-calendar-production-verifier-v1`

CLI version:

- `morning-shadow-calendar-production-verifier-cli-v1`

Status:

- `verified_calendar_morning_shadow_integration`

Generated at Unix:

- `1788618245`

Source account:

- `default`

Read-model contracts:

- Morning Shadow version: `morning-shadow-v4`
- Morning Shadow read model: `morning-shadow-read-model-v3`
- Calendar World State consumed: `true`
- registry projection: `verified`
- occurrence projection: `verified`
- registry checkpoint present: `true`
- occurrence checkpoint present: `true`

## Calendar freshness and health

- freshness policy: `calendar-v1`
- freshness state: `expired`
- Morning Shadow Calendar source health: `stale_verified`
- source-health freshness state: `expired`
- last verified at Unix: `1788613320`
- age at verification: `4925` seconds
- coverage claim: `calendar_world_state_bounded_scopes`
- overall source health: `degraded`

This is the expected conservative behavior: production promotion did not fabricate a fresh provider observation. Retained verified Calendar state remained readable, while the one-hour occurrence freshness policy correctly degraded the source to expired/stale-verified.

Limitations:

- `calendar_freshness_expired`
- source-health additionally reports `verified_state_stale`

## Role and busy-time semantics

Role policy:

- `calendar-role-v1`
- role policy aligned: `true`
- freshness aligned: `true`
- busy-time semantics bounded: `true`

Registry:

- calendars: `4`
- schedule role: `2`
- reference role: `2`
- explicit overrides: `0`
- primary schedule: `1`
- named schedule: `1`
- deadline reference: `1`
- holiday reference: `1`
- unclassified reference: `0`

Occurrences:

- total: `17`
- schedule-role occurrences: `9`
- reference-role occurrences: `8`
- occurrences allowed to block time: `9`

Morning Shadow visible bounded schedule:

- schedule timed visible: `9`
- schedule all-day visible: `0`
- schedule timed conflicts: `0`
- reference timed visible: `5`
- reference all-day visible: `0`
- reference timed conflicts: `0`

The difference between total reference occurrences (`8`) and reference timed visible (`5`) is a presentation/horizon/filtering result and must not be interpreted as absence.

## Safety / privacy facts

- provider read performed: `false`
- network used: `false`
- provider client instantiated: `false`
- credentials loaded: `false`
- provider content returned to operator: `false`
- provider content logged: `false`
- production World State mutated: `false`
- external write authorized: `false`
- Calendar write authorized: `false`
- absence claim allowed: `false`
- schedule-absence claim allowed: `false`

No event titles, locations, Calendar IDs, event IDs, descriptions, attendee data, or provider content were emitted in the proof output.

## What this proves

This proves that the canonical production World State Calendar projections can be consumed through the production Calendar read model and Morning Shadow path while preserving:

1. conservative Calendar role semantics;
2. bounded busy-time semantics;
3. provider freshness provenance;
4. degraded health when retained Calendar evidence expires;
5. privacy-minimal verification output;
6. zero provider/network activity;
7. zero World State mutation;
8. zero external-write authority;
9. zero absence authority.

## What this does not prove

This does not prove:

- current provider freshness after Unix `1788613320`;
- global schedule completeness;
- absence outside the retained bounded acquisition scope;
- semantic agreement between Calendar and Moodle/manual commitments;
- Calendar-to-course correlation correctness;
- cross-source conflict resolution;
- provider write authority.

The next bounded engineering step is offline Calendar ↔ Moodle ↔ manual correlation/conflict synthesis with exact/evidence-backed matching only and no silent overwrite.