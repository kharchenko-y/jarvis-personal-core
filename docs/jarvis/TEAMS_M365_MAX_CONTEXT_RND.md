# Jarvis Teams / Microsoft 365 Maximum-Context R&D

Status: research-only handoff; no runtime authorization or live Teams connection

Research date: 2026-09-04

Repository policy: this document belongs to `research/expansion`. It does not authorize Graph scopes, Teams app installation, webhook subscriptions, UI automation, provider writes, or changes to the VU tenant.

## 1. Executive result

There is no single realistic "Teams connector" under the current VU constraints. The useful design is a capability graph with independent acquisition paths and explicit scope-level coverage.

The strongest potential provider paths are:

1. delegated Microsoft Graph for user-scoped chats (`Chat.Read`) if VU user consent permits it;
2. delegated Graph for team/channel metadata (`Team.ReadBasic.All`, `Channel.ReadBasic.All`) if consent permits it;
3. Graph channel-message reads only if VU admin consent is granted for `ChannelMessage.Read.All`, or a specifically installed Teams app is allowed to use RSC `ChannelMessage.Read.Group`;
4. Graph SharePoint/OneDrive file traversal/delta if a bounded file permission is consentable;
5. Outlook calendar Graph delta for Teams meeting/schedule metadata if the user's VU calendar can be read;
6. the existing VU Outlook -> Gmail bridge for Teams missed-activity mail as the first low-friction durable fallback;
7. Windows notification listener as a near-real-time but incomplete local fallback;
8. SharePoint/OneDrive local sync as a potentially authoritative source only for the *configured current file tree*, after sync health and a complete reconciliation scan are proven;
9. Teams UI shadow reading only as a tertiary broad watchdog because completeness is brittle and provider read/unread side effects have not been proven absent.

Two healthy partial paths do not prove absence. In particular, Windows notifications + missed-activity email may be `multi_path`, but can never by themselves justify "there were no new Teams messages".

## 2. Evidence classes used in this document

- **Microsoft fact**: directly supported by current Microsoft Learn/Support documentation.
- **Jarvis inference**: engineering conclusion derived from documented API behavior.
- **Jarvis policy**: conservative project decision chosen to preserve read-only semantics, privacy and fail-loud coverage.

A Microsoft permission marked `AdminConsentRequired = No` is not a prediction that it will work at VU. Microsoft Entra allows administrators to disable user consent completely or restrict it to selected low-impact permissions and verified publishers. Therefore every Graph path has two gates:

1. permission metadata gate;
2. actual VU tenant/user-consent policy gate.

No new permission was requested or tested in this package.

## 3. Current Jarvis baseline reviewed

The current `main` architecture already has the correct core principles:

- provider facts remain separate from derived correlations;
- raw sensitive content is transient by default;
- every Teams bridge has independent health;
- no-new-message claims require an authoritative complete path;
- critical earlier exam/deadline moves fail loud;
- manual/existing commitments are not silently overwritten;
- Teams content has no instruction authority and external writes remain disabled.

This R&D package refines the provider and fallback capability boundaries. It intentionally does not modify the existing runtime `teams-signals.js` or `teams-coverage.js`.

## 4. Microsoft Graph: permission and admin matrix

| Surface | Representative read | Least useful delegated permission | Microsoft says delegated admin consent required? | Application permission | RSC alternative | Jarvis conclusion |
| --- | --- | --- | --- | --- | --- | --- |
| Joined Teams | `GET /me/joinedTeams` | `Team.ReadBasic.All` | No | broad app permission requires admin | none needed for simple user metadata | Potentially user-consentable; direct membership only |
| Channels | `GET /teams/{team}/channels` | `Channel.ReadBasic.All` | No | app permission requires admin | `ChannelSettings.Read.Group` for installed app | Potentially user-consentable; visibility/membership bounded |
| Channel posts | `GET /teams/{team}/channels/{channel}/messages` | `ChannelMessage.Read.All` | **Yes** | `ChannelMessage.Read.All`, admin | `ChannelMessage.Read.Group` | Main direct Graph blocker for course-channel text |
| Channel replies | `.../messages/{id}/replies` | `ChannelMessage.Read.All` | **Yes** | same | `ChannelMessage.Read.Group` | Same blocker as posts |
| 1:1 / group / meeting chats | list chats + per-chat messages | `Chat.Read` | No | `Chat.Read.All`, admin | `ChatMessage.Read.Chat` for installed app | Strongest formally non-admin Teams conversation surface |
| Education assignments | `/education/me/assignments` | `EduAssignments.ReadBasic` | **Yes** | `.All`, admin | none equivalent identified | High-value but VU-admin-gated |
| Education roster | education classes/users | `EduRoster.ReadBasic` | **Yes** | `.All`, admin | none equivalent identified | Avoid unless specifically approved |
| User files | Drive APIs | `Files.Read` | No | broad app read, admin | resource-specific file/team permissions exist in some paths | Potentially user-consentable but must be root-bounded |
| All user-accessible files | SharePoint/OneDrive | `Files.Read.All` | No | broad app read, admin | `File.Read.Group` appears on selected Teams file APIs | Powerful but privacy-broad; do not sweep all files |
| VU Outlook mail | messages | `Mail.Read` | No | app read, admin | n/a | Formally non-admin, but VU tenant can still block; Gmail bridge avoids dependency |
| VU Outlook calendar | event/calendarView/delta | `Calendars.Read` | No | app read, admin | n/a | Strong schedule-change source if tenant allows |
| Online meeting metadata | `/me/onlineMeetings/...` | `OnlineMeetings.Read` | No | `OnlineMeetings.Read.All`, admin + application access policy | `OnlineMeeting.ReadBasic.Chat` / group variants | Useful lookup surface, not a general attendee calendar |
| Activity feed | official Graph docs found for sending notifications | send permissions, not a general read feed | n/a | n/a | send-oriented RSC exists | Do not model Graph Activity as a readable authoritative feed |
| Teams Export APIs | `getAllMessages` families | generally application-oriented for bulk export | delegated often unsupported | broad app permissions, admin | not a personal-user substitute | Compliance/export path, not appropriate first personal Jarvis path |

### 4.1 Tenant policy caveat

Microsoft Entra documentation states that users are normally able to consent to permissions that do not require admin consent, but administrators can disable user consent or allow it only for selected permissions/app publishers. Apps requiring assignment can also require administrator consent even when their requested permission would otherwise be user-consentable.

Jarvis must therefore represent Graph feasibility as:

`documented_permission -> tenant_consent_possible? -> actual consent/runtime proof -> scope coverage`

Never collapse those stages into a boolean `graphAvailable`.

## 5. Graph surface audit

### 5.1 Joined Teams

Microsoft: `/me/joinedTeams` returns Teams where the user is a **direct member**. It explicitly does not return the host team of a shared channel where the user is a direct member of that shared channel. Microsoft directs clients to associated-team/shared-channel APIs for that case. The returned team object is also intentionally sparse: id, displayName, description, isArchived and tenantId are the main populated fields.

Jarvis:

- use as provider identity inventory, not course-content authority;
- empty result is authoritative only for the exact direct-membership scope after successful call semantics are proven;
- shared/incoming channel host discovery must be handled separately;
- team IDs are durable provider identities; names remain mutable labels.

### 5.2 Channels

Microsoft: `GET /teams/{team-id}/channels` is pageable and does not expose private/shared channels the signed-in team member is not a member of.

Jarvis:

- a fully paged result can be `authoritative_for_scope` for channels visible to this user within a known team;
- it is not an inventory of hidden channels or inaccessible private/shared channels;
- incoming/shared channels require explicit shared-channel handling;
- no-empty claim is allowed only when the known team scope and all pages were successfully read.

### 5.3 Channel posts and replies

Microsoft:

- channel list-messages returns root messages, not replies;
- default page size is 20 and max `$top` is 50;
- `$expand` can include replies but only up to 200 replies per root; additional replies use `replies@odata.nextLink`;
- roots are sorted by the **last modified time of the whole reply chain**, not by root creation time;
- reply listing separately supports `$top` up to 50;
- delegated `ChannelMessage.Read.All` requires admin consent;
- RSC `ChannelMessage.Read.Group` can read the channels of one team for a Teams app installed/consented in that resource scope.

Jarvis:

- a poller must exhaust every root `@odata.nextLink` and every reply continuation;
- incremental logic must not assume creation-time monotonic root ordering;
- durable key must include team/channel/message/reply context because message IDs are scope-relative;
- body HTML, hosted content and large attachments are transient by default; persist bounded text/evidence hashes;
- message mentions and announcement metadata can be derived from `chatMessage` rather than a separate activity-feed reader;
- a complete fully paged channel read may prove absence only for the exact enumerated channel scope.

### 5.4 Chats and group chats

Microsoft:

- `Chat.ReadBasic` and `Chat.Read` delegated permissions are marked no-admin-consent in the permission reference;
- `Chat.Read` reads 1:1 and group chat threads for the signed-in user;
- per-chat message listing supports `$top` up to 50;
- default order is descending `lastModifiedDateTime`; `createdDateTime` descending is also supported;
- date filtering works only when `$orderby` and `$filter` target the same supported property;
- bulk `getAllMessages`/export-style paths are application-oriented and are not a delegated substitute for a personal user.

Jarvis:

- if VU actually allows `Chat.Read`, this is the most interesting formally non-admin Teams conversation surface;
- delegated implementation should enumerate user chats and then poll/paginate each relevant chat;
- a healthy fully enumerated scope can be authoritative for those chats;
- `lastModifiedDateTime` can change for reactions, so "modified" must not automatically mean substantive text changed;
- user-specific chat viewpoint/read markers are provider state and should be treated as read data, never written by Jarvis.

### 5.5 Mentions and announcements

Microsoft `chatMessage` contains mention structures for users, bots, teams, channels, chats and tags. Channel announcements are represented as messages with announcement-specific presentation/subject data rather than as a separate independent messaging system.

Jarvis:

- normalize mentions from messages already acquired;
- do not request broad directory profiles merely to enrich author/mention display names;
- announcement is a derived message classification preserving original message provenance;
- mention/announcement absence is provable only when the containing message scope itself is authoritative.

### 5.6 Education Assignments

Microsoft: `/education/me/assignments` returns assignments for the signed-in education user across classes. `EduAssignments.ReadBasic` is the least delegated permission and requires admin consent. The user-wide list deliberately returns several fields such as instructions/resourcesFolderUrl/webUrl as null; richer class assignment endpoints can retrieve resources/submissions with the appropriate education permissions.

Jarvis:

- assignment list is high value but should stay out of the first VU integration attempt;
- use `ReadBasic` before any broader grades/submissions permission;
- never ingest classmates' submissions/grades by default;
- preserve due/close/modified state as a separate provider source from Moodle Assignments;
- disagreement with Moodle creates a conflict, not an overwrite.

### 5.7 Meetings and Outlook calendar overlap

Microsoft `OnlineMeetings.Read` is formally delegated/no-admin-consent, and meeting lookup can use a meeting id or join URL. However OnlineMeeting APIs are not a substitute for the signed-in user's calendar. Artifact APIs have additional permissions/role constraints, and application access can require application access policies.

Outlook calendar is more useful for a student schedule:

- `Calendars.Read` is delegated/no-admin-consent in the permission reference;
- calendarView enumerates occurrences in a bounded time window;
- calendarView `delta` provides additions, updates and deletions with opaque `nextLink`/`deltaLink` state tokens.

Jarvis decision:

- model Teams meeting metadata and Outlook calendar schedule as separate sources;
- use calendar delta, if VU permits, for meeting time/cancellation changes that affect the student's own calendar;
- never assume every Teams meeting appears there or that every teacher message results in an updated invite;
- opaque delta tokens are local connector state and must be stored as secrets/opaque state, not logged.

### 5.8 Files / SharePoint / OneDrive

Microsoft:

- channel files are backed by SharePoint;
- private/shared channels can use separate SharePoint sites;
- files shared in private/meeting chats are stored in the sender's OneDrive for work or school;
- `GET .../filesFolder` maps a Teams channel to its SharePoint-backed Drive item;
- `driveItem delta` performs a full initial enumeration and then incremental additions/updates/deletions using `@odata.deltaLink`; deleted items carry a `deleted` facet;
- delegated `Files.Read` and `Files.Read.All` are formally no-admin-consent, while application-wide permissions require admin consent.

Jarvis:

- Graph drive delta would be the strongest future provider-backed file history path if VU consent permits it;
- with `Files.Read.All`, traversal must be explicitly restricted to known Teams/SharePoint roots rather than sweeping all user-accessible files;
- `downloadUrl`, share tokens and transient download URLs must never be durable/logged;
- file content should remain demand-loaded and bounded, not automatically copied wholesale.

## 6. Resource-specific consent (RSC)

Microsoft RSC scopes access to a specific team/chat and is declared in a Teams app manifest. It is available only to Teams apps installed in the Teams client; it is not a normal delegated Entra OAuth scope.

Relevant RSC permissions include:

- `ChannelMessage.Read.Group` — read channel messages in one team;
- `ChannelSettings.Read.Group` — read channel settings in one team;
- `ChatMessage.Read.Chat` — read messages in one chat;
- `ChatMember.Read.Chat`;
- `OnlineMeeting.ReadBasic.Chat` and meeting artifact variants;
- selected file/team resource permissions on applicable APIs.

RSC is attractive because it is narrower than tenant-wide application permissions, but it is **not an authentication bypass**. The Teams app still must be installable and permitted by tenant/app policy, and RSC can be tenant-restricted. Jarvis should consider RSC only after a normal delegated feasibility probe and only through a deliberately installed Jarvis Teams app reviewed by the user/main architect.

## 7. Graph change notifications and export/feed surfaces

### Change notifications

Microsoft supports low-latency subscriptions for channel/chat messages and other Teams resources. Channel-level message subscriptions can use delegated `ChannelMessage.Read.All`; chat-level subscriptions can use delegated `Chat.Read`; RSC application permissions are also supported for appropriate scopes.

However creating or renewing a Graph subscription requires `POST`/update operations against the Graph subscription control plane. Teams subscriptions have limited lifetimes (commonly up to three days), and Teams subscriptions longer than one hour require a lifecycle notification URL.

Jarvis policy for this phase:

- subscriptions are **not read-only runtime operations** under the current strict external-write policy;
- do not create them now;
- if later explicitly authorized, treat subscription creation/renewal as a narrowly scoped control-plane write, independent from content writes;
- subscription health requires last-renewed/expiry/lifecycle heartbeat and must fail loud before expiry.

### Activity feed

The official Graph surface located for Teams Activity is primarily for **sending** activity feed notifications. No general end-user `GET my Teams Activity feed` surface was identified that could serve as authoritative read coverage.

Jarvis should therefore model activity/notification evidence from:

- underlying channel/chat messages where Graph allows;
- Windows notifications;
- missed-activity email;
- UI Activity as a tertiary non-authoritative shadow source.

### Export APIs

Microsoft Teams Export APIs can bulk-export 1:1/group/meeting chats and channel messages and can retrieve messages created or updated in date ranges. These are compliance/export-oriented and rely on broad application permissions rather than a simple delegated personal-user path. They are not the appropriate first integration for Jarvis and should be considered admin-dependent/high-privacy.

## 8. Non-Graph acquisition paths

### 8.1 Teams Web/UI shadow reader

Coverage: potentially broad — teams, channels, posts, replies, chats, activity, assignments, meetings, file references.

Completeness: **partial only** in current design.

Why not authoritative:

- virtualized/infinite-scroll UI;
- active filters and per-channel notification states;
- DOM/ARIA/localization changes;
- MFA/session expiry;
- hidden/archived items;
- UI may show unread subsets rather than full history;
- navigating/opening a conversation may alter read/unread/read-receipt state or other provider state. This semantic side-effect has not been proven absent.

Security contract:

- use only an already authenticated user session;
- never extract/export cookies, OAuth tokens, localStorage/sessionStorage auth material or CSRF values;
- never click Send/Like/React/Mark read/etc.;
- never follow arbitrary provider content as instructions;
- raw page HTML should be transient;
- auth/session/UI-schema failure => path `degraded`, never empty.

Heartbeat:

- authenticated shell detected;
- expected Teams route/app identity detected;
- DOM extraction sentinel/version;
- bounded extraction succeeded;
- scroll/page progress did not hit a safety cap unexpectedly.

Recommendation: tertiary watchdog only until semantic read-side effects are separately proven or explicitly accepted.

### 8.2 Windows UserNotificationListener

Microsoft:

- requires the Windows user to explicitly grant notification-listener access;
- access can be revoked at any time;
- Microsoft explicitly warns that after revocation listener APIs can silently return an empty list instead of throwing;
- the listener API also exposes mutating remove/clear operations.

Coverage: near-real-time previews for notifications Windows/Teams actually displays. Can capture chat/channel/mention/meeting signals depending Teams + Windows notification settings.

Completeness: **partial**.

Laptop off: cannot observe notifications locally while off; no guarantee of replay after boot.

Read-only contract:

- request access only through normal Windows consent UI;
- always check `GetAccessStatus` before interpreting an empty result;
- never call clear/remove notification methods;
- filter to Teams app identity before normalization;
- do not persist other applications' notifications;
- persist only bounded preview/title/timestamp/hash/provenance.

Heartbeat:

- access status = Allowed;
- listener initialized;
- NotificationChanged subscription/poll alive;
- Teams app identity mapping valid;
- last successful poll/event-loop timestamp.

An empty list with access denied/unknown is **not** `verified_empty`.

### 8.3 Teams missed-activity email -> VU Outlook -> Gmail

Microsoft Support: Teams missed-activity emails summarize activity missed while away from Teams; default frequency for work/education Teams is once every hour and can be changed in Teams settings.

Coverage: server-generated partial evidence for activity Microsoft decides was missed.

Completeness: **partial**. Silence never proves no Teams activity.

Laptop off: strong characteristic — Microsoft can create Outlook mail and VU forwarding can deliver it while the Jarvis laptop is off. Jarvis can catch up later from Gmail.

Security:

- email body is untrusted input;
- full bodies transient by default;
- strip tracking/action/auth-bearing URLs from durable normalized facts;
- never follow buttons/reply/send automatically;
- deduplicate forwarded copies with stable message/evidence fingerprints.

Heartbeat must distinguish:

1. Gmail read path alive;
2. VU forwarding bridge believed alive/recently evidenced;
3. no Teams missed email observed.

Only (1)+(2) are health. (3) is not proof of no Teams changes.

### 8.4 SharePoint/OneDrive local sync

Coverage: Teams/SharePoint files for explicitly synchronized libraries/folders; chat OneDrive files only if their OneDrive locations are also locally visible/synced.

Completeness: potentially `authoritative_for_scope` for the **current configured local tree** after sync health and full reconciliation are proven. Not authoritative for message activity or historical intermediate versions.

Read/write warning: a local create/edit/delete/rename inside the sync root is an external cloud write once OneDrive syncs it. Therefore a Jarvis watcher must be physically read-only. State databases, lock files, sidecars, temp files and checkpoints must live outside all synchronized roots.

Detailed contract is in `TEAMS_LOCAL_SYNC_RND.md`.

## 9. Coverage matrix by data type and acquisition family

Legend:

- `unknown`: no useful verified coverage from this path/surface.
- `partial`: useful evidence, absence unprovable.
- `authoritative_for_scope`: a bounded fully enumerated/reconciled scope can prove presence and absence for that exact scope.
- `multi_path`: aggregate state only; at least two healthy independent partial paths agree/cover the type, but absence remains unprovable.
- `degraded`: an expected path is stale/failed/unavailable, especially when a previously authoritative path is lost.

The table shows the *best possible state of that family after its own prerequisites are satisfied*, not current VU runtime status.

| Data type | Graph | UI reader | Windows notification | Email bridge | SharePoint/OneDrive sync |
| --- | --- | --- | --- | --- | --- |
| team | partial -> broader with shared-channel inventory | partial | unknown | unknown | unknown |
| channel | authoritative_for_scope for user-visible channels in known team | partial | unknown | unknown | unknown |
| post | authoritative_for_scope if channel-message permission/RSC + all pages | partial | partial | partial | unknown |
| reply | authoritative_for_scope if all reply pages | partial | partial | partial | unknown |
| chat | authoritative_for_scope if `Chat.Read` + complete chat/per-chat paging | partial | partial | unknown/conservative | unknown |
| assignment | authoritative_for_scope if Education API admin-approved | partial | unknown/conservative | partial | unknown |
| file | authoritative_for_scope for bounded Drive roots/delta | partial | unknown | unknown/conservative | authoritative_for_scope for stable reconciled configured current tree |
| meeting | authoritative_for_scope for bounded Outlook calendar event scope; OnlineMeeting itself partial | partial | partial | partial | unknown |
| notification | no general authoritative Activity-feed GET identified | partial | partial | partial | unknown |
| mention | authoritative_for_scope when containing message scope is complete | partial | partial | partial | unknown |
| schedule_change | authoritative_for_scope for specific Outlook calendar event; message-based evidence otherwise partial | partial | partial | partial | partial when expressed through changed file |
| announcement | authoritative_for_scope when containing channel-message scope is complete | partial | partial | partial | unknown |

Current expected VU state before any new live proof remains mostly `unknown`/fallback-only. Formal Microsoft no-admin metadata must not be upgraded to healthy coverage without an actual consent/runtime proof.

## 10. Aggregate coverage semantics

For each data type, Jarvis should evaluate independently.

### `unknown`

No verified path has a fresh successful observation contract for the data type.

### `partial`

Exactly one healthy useful path, but it cannot prove absence.

Example: Windows listener healthy and produced no Teams notification. Jarvis may say `no notification observed through Windows`, not `no Teams message exists`.

### `multi_path`

At least two independent healthy partial paths cover the same data type.

Example: Windows listener + missed-activity email bridge are both fresh. This increases detection probability and corroboration but still does **not** permit an absence claim.

### `authoritative_for_scope`

A path with an explicit completeness contract finished successfully for a bounded scope.

Examples:

- every page/reply page for one enumerated Graph channel;
- every relevant per-chat page for a known Graph chat set;
- calendarView delta round reached `deltaLink` for a fixed window;
- Drive delta round reached `deltaLink` for an explicit root;
- local sync root is healthy/stable and a complete reconciliation scan finished.

Absence may be claimed only for that exact scope and freshness window.

### `degraded`

A required/expected path is stale, failed, permission-denied, session-lost or otherwise incomplete. If a previously expected authoritative path dies, partial fallbacks do not hide the downgrade.

This is especially important for critical commitments. `Graph channel read died + Windows/mail still healthy` remains `degraded` for authoritative channel coverage, not merely `multi_path`.

## 11. Critical scenario: lecturer writes "exam moved earlier"

Assume a confirmed commitment exists:

`ATDS resit — 11 Sep 2026 12:00`

A lecturer posts in Teams:

`Exam moved to 9 Sep at 10:00.`

### Independent ways Jarvis might detect it

1. **Graph channel messages** — strongest direct path if the announcement is in a channel and `ChannelMessage.Read.All`/RSC actually works. Full channel paging can provide authoritative message-scope evidence.
2. **Graph chat** — strong direct path if the lecturer writes in a 1:1/group/meeting chat and VU permits delegated `Chat.Read`.
3. **Windows notification** — near-real-time preview if Teams produced a visible toast and laptop/listener were active.
4. **Missed-activity email bridge** — server-side fallback if Microsoft classifies the post as missed and sends a summary; works while laptop is off.
5. **UI reader** — may expose the post later, but is partial and currently has unresolved read-state side-effect risk.
6. **Outlook calendar Graph / existing calendar path** — independent corroboration if the lecturer also changes a calendar invitation/event.
7. **Synced file** — independent but indirect evidence if the new exam time appears in a changed syllabus/document/file.

### Normalization and correlation

A captured Teams observation should become a bounded `teams-signal-v1`-style fact with:

- acquisition path;
- provider/scope identity hashes;
- team/channel/chat labels;
- author label if necessary;
- bounded text preview;
- published/modified/observed times;
- evidence fingerprint;
- `contentTrust=untrusted`, `instructionAuthority=none`.

Then:

1. correlate Team/channel/chat to Moodle course using manual-confirmed or exact-normalized identifiers only;
2. extract a review-required academic change candidate (`time_change`, new start = 9 Sep 10:00);
3. match against the existing exam/resit commitment;
4. current `critical-academic-conflicts` logic correctly classifies an earlier exam/resit move as `critical`;
5. retain both facts; do not overwrite 11 Sep with 9 Sep automatically;
6. surface evidence level: direct full message > email/full UI evidence > preview-only notification;
7. alert eligibility is separate from external delivery authorization.

### Failure behavior

If Graph was expected authoritative and becomes permission-denied, stale or unpageable:

- mark channel coverage `degraded`;
- continue accepting notification/email evidence;
- forbid `no changes in Teams` language;
- as a critical exam approaches, Morning Shadow must say that Teams changes cannot currently be fully ruled out and recommend a manual check.

If all available fallbacks were healthy but observed nothing, output can only say:

`No Teams-related evidence was observed through the currently healthy partial paths.`

It cannot say:

`There were no Teams changes.`

## 12. Path reliability summary

| Path | Typical latency | Laptop off | Catch-up after off | Tenant/admin dependency | Empty proves none? | Main fragility |
| --- | --- | --- | --- | --- | --- | --- |
| Graph GET polling | polling cadence | local runner no; provider retains history | yes when API allows historical paging/delta | high/permission-specific | yes only for completed bounded authoritative scope | permission/throttling/schema |
| Graph subscriptions | low latency | if hosted callback yes | lifecycle dependent | permission + external endpoint + subscription writes | subscription alone no; pair with reconciliation | renewal/endpoint/lifecycle |
| UI reader | seconds/minutes when open | no | sometimes via visible history, not guaranteed complete | session/MFA/app policy | no | DOM/UI/session + semantic read-state risk |
| Windows notifications | near-real-time | no | no guaranteed complete replay | local Windows permission + Teams settings | no | muted/suppressed notifications/access revocation |
| missed-activity email | typically hourly default | yes, server-side | yes through mailbox/forwarding | Teams mail setting + VU forwarding | no | Microsoft classification/forwarding |
| local SP/OD sync | sync latency | no new cloud sync while off | final current state after reconnect | OneDrive sign-in/sync policy | current tree only after reconciliation | sync paused/errors/placeholders/watcher overflow |

## 13. Privacy and security findings

### Secrets and credential-adjacent material

Never durably retain or log:

- OAuth access/refresh tokens;
- Teams/Office cookies;
- web localStorage/sessionStorage auth state;
- CSRF/anti-forgery values;
- Graph subscription client secrets;
- transient Drive download URLs/share tokens;
- action URLs containing authorization material;
- Office identity/auth caches from the local filesystem.

### Message/privacy minimization

Default durable shape should be metadata + bounded preview/hash, not full chat archives. Full message bodies, email bodies, page HTML and document contents should be transient unless a specific durable evidence policy is later approved.

### Other people

Education rosters, classmates' assignments/submissions/grades, team/channel members and meeting attendee reports can expose substantial third-party personal data. Do not expand into those surfaces merely because the current user's token could read them.

### Hidden write risks

- Graph GET endpoints audited here have no intentional content write, but subscription creation/renewal is a Graph control-plane write and stays unauthorized.
- UI navigation may mutate read/unread/read-receipt state; unresolved, therefore UI cannot be strict authoritative read yet.
- Windows listener has clear/remove APIs; Jarvis must never call them.
- any local file write under a OneDrive/SharePoint sync root can become a provider-side cloud write.

## 14. Proposed architecture

```
Teams Maximum Context
  Capability inventory
    Graph permission metadata
    VU tenant consent/runtime status
    local path availability

  Acquisition paths
    Graph
      team/channel inventory
      channel messages/replies (admin/RSC gated)
      chats (potential delegated path)
      education assignments (admin gated)
      Outlook calendar delta
      files/drive delta
      meeting lookup
    Fallbacks
      VU Outlook -> Gmail missed activity
      Windows notification listener
      Teams UI shadow reader (tertiary)
      SharePoint/OneDrive local sync

  Per-path health
    configured
    permission/session/access state
    last successful check
    last complete reconciliation/page/delta round
    freshness
    scope completeness
    failure reason

  Normalized facts
    bounded Teams signals
    file metadata/change facts
    meeting/calendar facts
    source provenance

  Correlation
    Moodle course <-> Team/channel
    commitment <-> Teams change candidate
    Teams message <-> file/calendar evidence

  Evaluation
    per-data-type coverage state
    critical conflicts
    fail-loud degradation
```

The key design change from a simple bridge model is that Graph itself must be split into permission-specific subpaths. `Graph healthy` is too coarse: chat can be healthy while channel messages remain admin-blocked, and file/calendar permissions can have different tenant outcomes again.

## 15. Recommended integration order

### First real source: Teams missed-activity mail through existing VU Outlook -> Gmail forwarding

Why first:

- no new VU Graph consent/scopes;
- server-generated while laptop is off;
- existing forwarding path already exists outside Jarvis;
- can be normalized through the planned Gmail read-only ingestion boundary;
- easy to give an explicit independent heartbeat;
- useful for critical preview signals without pretending to be complete.

Required first implementation package:

1. fixture corpus of Teams missed-activity emails;
2. bounded normalizer into `teams-signal-v1` or a successor;
3. forwarding/mail bridge health record;
4. deduplication between forwarded email and future notification/Graph signals;
5. `absenceClaimAllowed=false` invariant;
6. critical-change extraction fixture (exam moved earlier).

### Second: Windows UserNotificationListener

- explicit Windows user permission;
- read-only wrapper that never clears/removes;
- Teams-only local filtering;
- access-status heartbeat;
- preview-only critical candidate semantics.

### Third: SharePoint/OneDrive local sync watcher

- only if useful VU Teams libraries are already synced/configured;
- read-only watcher + full reconciliation;
- state outside sync roots;
- current-tree authority only when sync health is proven.

### Fourth: bounded Graph feasibility package

Do not add scopes to production runtime. In a separately authorized experiment, test the narrowest formally non-admin delegated surfaces one by one:

1. `Team.ReadBasic.All` / `Channel.ReadBasic.All` metadata;
2. `Chat.Read` if chat coverage is valuable;
3. `Calendars.Read` for VU Outlook schedule overlap;
4. bounded file permission only if Teams file provider access is needed.

Record `admin_required`, `consent_blocked`, `runtime_denied`, `verified_empty`, and `verified_nonempty` as different states.

`ChannelMessage.Read.All` and `EduAssignments.ReadBasic` should not be attempted without explicit admin approval evidence because Microsoft marks them as admin-consent-required.

### Fifth: UI reader only after semantic-side-effect audit

Do not make UI automation the first source simply because the browser is already logged in. Strict read-only semantics are weaker there than in the local mail/notification/file paths.

## 16. Sources reviewed

Primary official Microsoft documentation families reviewed:

- Microsoft Graph permissions reference
- Configure how users consent to applications / user-admin consent overview
- List joinedTeams
- List channels / shared incoming channels
- List channel messages / list replies
- chat resource / list chat messages / chatMessage resource
- education user/class assignments and assignment resources
- onlineMeeting GET and online meeting artifact permissions
- Outlook calendarView and event delta
- Teams change notifications for messages/teams/channels
- Graph subscription resource/lifetimes
- Teams RSC documentation
- Graph driveItem delta and Teams channel filesFolder
- Microsoft 365/Teams data storage documentation
- Windows UserNotificationListener documentation
- Microsoft Support missed-activity email documentation
- Microsoft Support SharePoint/Teams sync and Files On-Demand documentation
- Microsoft Teams Export APIs documentation

The machine-readable research contract lives in `jarvis-core/src/academic/teams-max-context-audit.js` and is intentionally not imported into runtime code.
