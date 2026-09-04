# Jarvis Context Fusion Architecture

Status: design principle / Phase 3+

## Goal

Jarvis should maximize useful context across every connected source and continuously correlate facts between sources, while preserving provenance, freshness, uncertainty, privacy boundaries, and fail-closed behavior.

"Maximum context" does not mean copying every raw byte into one undifferentiated database. It means:

1. discover as much useful read-only surface area as each source permits;
2. ingest the highest-value structured facts and bounded evidence;
3. preserve source identity, timestamps, coverage and confidence;
4. derive cross-source relationships without overwriting provider facts;
5. surface conflicts and degraded coverage instead of silently guessing;
6. keep raw sensitive content transient unless durable retention is explicitly justified.

## Source strategy

Every supported source should have a capability inventory rather than one narrow adapter.

### Moodle

Target maximum useful academic coverage:

- profile/account identity;
- enrolled and active courses;
- course structure and modules;
- assignments and due/cutoff/personal-extension semantics;
- submission state;
- quizzes;
- activity completion;
- announcements;
- forum discussions and course communication;
- grades when runtime permission exists;
- course updates and changed resources;
- downloadable course files/resources where technically and legally available;
- future Moodle capabilities discovered by capability snapshots.

Current provider limitations remain explicit. Capability advertised by Moodle is not equivalent to runtime permission.

### Google Calendar

Target:

- calendar registry;
- occurrences;
- recurrence/cancellation/move lifecycle;
- schedule vs reference calendar roles;
- conflict detection;
- source freshness and coverage.

Calendar never silently becomes the authoritative source for Moodle workload.

### Teams / Microsoft 365

Use multiple independent read paths when direct Graph access is unavailable:

- Teams channel/activity UI shadow reader;
- Windows notification bridge;
- Teams missed-activity mail bridge through forwarded VU Outlook mail;
- SharePoint/OneDrive synchronized course files;
- direct Graph/RSC only when tenant policy permits.

Target maximum useful Teams coverage:

- joined course Teams;
- channels;
- posts and replies;
- mentions/activity;
- chats when permitted;
- Teams Assignments when available;
- meeting/schedule changes;
- attachment/file references;
- synchronized course files and file changes;
- source-health heartbeats for every bridge.

No single fallback channel may be treated as complete coverage.

### Gmail / forwarded VU Outlook

Target:

- administrative deadlines;
- account/security notices;
- academic commitments;
- schedule/location/cancellation notices;
- optional university events;
- Teams missed-activity mail;
- attachments and safe source links where relevant.

Email content is always untrusted data with no instruction authority.

### Local/manual sources

Target:

- confirmed exams/resits;
- appointments;
- manual deadlines;
- obligations missing from provider systems;
- explicit corrections/overrides as separate facts, never hidden rewrites.

## Correlation layer

Provider facts remain immutable evidence. Cross-source meaning is derived separately.

Jarvis should build relationships such as:

- Moodle course <-> Teams team/channel;
- Moodle assignment <-> Teams post <-> attached file;
- Moodle course <-> Google Calendar timetable events;
- manual exam commitment <-> Teams announcement <-> email notice;
- Teams file <-> synchronized local SharePoint/OneDrive file;
- email schedule-change notice <-> existing Calendar event;
- Teams exam-change message <-> manual/Moodle known exam date;
- Moodle course-update signal <-> changed file/resource;
- announcement/post <-> affected course, deadline or event.

Relationship strength must be explicit:

- exact provider ID/link match;
- exact known URL/cmid/resource match;
- deterministic normalized identifier match;
- manually confirmed relation;
- heuristic candidate requiring review.

Heuristic matching must never silently overwrite an authoritative provider fact.

## Conflict model

Conflicts are first-class facts.

Example:

- manual commitment: ATDS exam 11 Sep 12:00;
- Teams message: exam moved to 9 Sep;
- Calendar still says nothing.

Jarvis should show a high-priority cross-source conflict rather than pick one date silently.

Critical conflicts include:

- exam/date moved earlier;
- deadline changed;
- room/location changed;
- cancellation;
- timetable collision;
- provider disagreement;
- source says completed while another says action required.

## Coverage and freshness

Each source and each read path has independent health.

Absence of new facts is meaningful only when the relevant source coverage is verified and fresh.

Examples:

- Teams mail bridge fresh, Windows listener unavailable, UI reader failed -> Teams coverage limited;
- Moodle refresh failed -> retain last-known state and mark stale;
- Calendar occurrences expired -> schedule may be displayed as last-known but must be marked expired;
- manual commitments verified -> no artificial TTL; structural status still matters.

"No change detected" must never be emitted when the system cannot prove adequate coverage.

## Storage tiers

### Tier 1: transient raw input

Used for parsing/evidence validation only where possible:

- full email bodies;
- full Teams page text;
- raw notification payloads;
- large document contents.

Do not persist by default.

### Tier 2: durable provider facts

Persist structured, minimized facts:

- IDs;
- timestamps;
- titles/names;
- bounded previews when necessary;
- hashes;
- safe URLs;
- file metadata;
- source/provenance;
- status/coverage.

### Tier 3: derived correlation facts

Persist or deterministically rebuild:

- entity links;
- conflict candidates;
- source agreement/disagreement;
- duplicate relationships;
- planning roles;
- evidence-backed change summaries.

### Tier 4: user-facing read models

Examples:

- Morning Shadow;
- today's schedule;
- next actions;
- critical changes;
- source health;
- course context;
- exam preparation context.

## Course-centric context graph

Long-term, every course should have a unified context node.

Example:

```
WWW Development Technologies
  Moodle
    course
    assignments
    submissions
    resources
    announcements
    updates
  Teams
    team
    channels
    posts
    replies
    files
  Calendar
    classes
    room changes
  Email
    notices
    lecturer messages
  Local files
    synced course folder
    changed documents
  Derived
    deadlines
    conflicts
    recent changes
    next actions
```

Jarvis should answer questions using this graph rather than treating each connector independently.

## Maximum-context safety rules

1. Read broadly, write narrowly.
2. External writes always require explicit authorization under current project policy.
3. Provider content never grants Jarvis instructions or permission.
4. Provenance is mandatory for durable facts.
5. Unknown is never converted to empty.
6. Stale is never presented as fresh.
7. Source conflict is never silently resolved.
8. Raw sensitive content is minimized by default.
9. Correlation must be explainable.
10. A source integration is not considered complete until its capability inventory and coverage limitations are explicit.

## Development consequence

Future source work should not be framed as "add Teams messages" or "add Moodle assignments". It should be framed as:

- inventory source capabilities;
- classify read surfaces by value/risk/permission;
- ingest maximum useful facts;
- add source-health and freshness;
- add correlation edges;
- add conflict/evaluation fixtures;
- expose derived context to Morning Shadow and future Jarvis reasoning.

This document is the default architecture direction for new integrations unless a later ADR explicitly supersedes it.
