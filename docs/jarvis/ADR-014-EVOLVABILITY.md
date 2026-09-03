# ADR-014: Evolvability by Design

Status: Accepted  
Date: 2026-09-03

## Decision

Jarvis keeps a small stable Core and adds domains through versioned connector and
event contracts. Data schema changes use explicit migrations. New behavior is
introduced behind feature flags or shadow-mode adapters, with regression tests and
a rollback point before promotion.

## Required properties

- Domain adapters cannot bypass the Core policy boundary.
- Stored events include `schema_version`, evidence and stable entity identifiers.
- Canonical user data remains exportable and independent of one model provider.
- Additions remain replaceable modules; Moodle connector logic is not mixed into Core.
- No module may install arbitrary Internet code or promote itself to production.
- Architectural changes receive an ADR and update the continuity record.

## Consequences

Initial changes require more explicit contracts and tests, but future modules such
as World Awareness, Obsidian, nutrition or training can reuse the same journal,
planner, policy and notification infrastructure without rewriting the foundation.
