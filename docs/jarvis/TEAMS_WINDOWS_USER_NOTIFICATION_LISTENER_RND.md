# Teams Windows UserNotificationListener — Read-Only R&D Note

Status: research-only follow-up; no live notification access

Date: 2026-09-04

## Goal

Define the safest future Windows notification observation contract for Teams without turning local notification access into hidden user-visible writes or false authoritative coverage.

This note does not request notification permission, enumerate real notifications, clear/remove notifications, or connect the source to runtime.

## Microsoft API facts

Microsoft Learn documents `Windows.UI.Notifications.Management.UserNotificationListener`.

Relevant APIs:

- `Current`
- `GetAccessStatus()`
- `GetNotification(id)`
- `GetNotificationsAsync(NotificationKinds)`
- `NotificationChanged`
- `RequestAccessAsync()`
- `ClearNotifications()`
- `RemoveNotification(id)`

References:

- https://learn.microsoft.com/en-us/uwp/api/windows.ui.notifications.management.usernotificationlistener
- https://learn.microsoft.com/en-us/uwp/api/windows.ui.notifications.management.usernotificationlistener.getaccessstatus
- https://learn.microsoft.com/en-us/uwp/api/windows.ui.notifications.management.usernotificationlistener.getnotificationsasync
- https://learn.microsoft.com/en-us/uwp/api/windows.ui.notifications.management.usernotificationlisteneraccessstatus
- https://learn.microsoft.com/en-us/uwp/api/windows.ui.notifications.usernotification

Microsoft documents that explicit user permission is required before notification access is used. `RequestAccessAsync()` is the permission request and must be invoked from a UI thread.

`UserNotificationListenerAccessStatus` has three states:

- `Unspecified`
- `Allowed`
- `Denied`

`UserNotification` exposes at least:

- `AppInfo`
- `CreationTime`
- `Id`
- `Notification` content.

## Jarvis strict read-only API subset

Future Jarvis code may use only the observation subset after explicit local user permission:

- `GetAccessStatus()`
- `GetNotificationsAsync(...)`
- optionally `GetNotification(id)`
- optionally observe `NotificationChanged` as a hint/trigger.

Jarvis MUST NOT call:

- `ClearNotifications()`
- `RemoveNotification(id)`.

Those methods alter the user's notification state and therefore violate the current read-only observation policy.

`RequestAccessAsync()` is not a data write, but it is a user-visible permission action. It must live in a separate explicit bootstrap step rather than silently running inside a background reader.

## Heartbeat contract

Recommended local heartbeat mapping:

### `Allowed` + successful enumeration

State: `healthy`

Meaning:

- permission is currently granted;
- the listener API responded;
- Jarvis successfully enumerated the requested notification kind(s).

It does **not** mean Teams produced every relevant notification.

### `Unspecified`

State: `unknown`

Meaning:

- access has not been granted or denied;
- do not attempt to infer notification coverage.

### `Denied`

State: `unavailable`

Meaning:

- listener cannot be used;
- fail loud in aggregate Teams coverage when this bridge was expected.

### API/enumeration failure after prior Allowed state

State: `degraded`

Examples:

- WinRT call failure;
- process/runtime compatibility problem;
- unexpected notification content shape;
- Teams app identity can no longer be resolved.

Do not convert a failed enumeration to an empty notification set.

## Empty-list semantics

A successful empty `GetNotificationsAsync(...)` call can only establish:

> no matching notifications were present in the Windows notification surface at that observation moment.

It can never establish:

> Teams had no new messages or academic updates.

Possible misses include:

- Teams notification settings disabled/muted;
- channel/reply notification policy does not produce a toast;
- Focus/Windows notification policy effects;
- laptop was off/asleep;
- notification already disappeared before observation;
- Teams did not classify the event for a local toast;
- a relevant activity happened only in another Teams surface/account/org.

Therefore this bridge remains `partial` and `absenceClaimAllowed=false`.

## Filtering/privacy boundary

`UserNotificationListener` can observe notifications from applications other than Teams.

Future Jarvis implementation should:

1. inspect enough `AppInfo` to identify the Teams application;
2. discard non-Teams notifications before academic parsing;
3. never persist raw notification collections from unrelated apps;
4. persist only bounded Teams-derived fields/hashes;
5. never persist raw notification XML/content wholesale;
6. treat all notification text as `contentTrust=untrusted`, `instructionAuthority=none`.

Application identity itself should be normalized/bounded and proven on the user's Windows installation rather than assuming one package/display name across classic/new Teams variants.

## Dedupe contract

Windows notification `Id` is useful local evidence but should not be treated as a global Teams provider message ID.

Recommended identities:

### Delivery/notification identity

Hash of bounded:

- Teams application identity;
- Windows notification `Id`;
- `CreationTime`.

Use only for repeat observation of the same local notification instance.

### Semantic notice fingerprint

Normalized bounded notification title/body preview + observed/creation time + Team/channel hints where available.

### Cross-path academic fingerprint

For extracted academic changes use the same source-independent `academicChangeFingerprint` introduced by the missed-activity mail package:

- change type;
- target course/title;
- old time when known;
- new time/deadline/location.

This lets Windows + mail evidence converge on the same academic change without deleting either provenance record.

Two notifications with similar text are not deduplicated merely because their title matches.

## Event versus reconciliation semantics

`NotificationChanged` should be a trigger/hint, not an authoritative journal.

Recommended future pattern:

1. event wakes/queues a bounded read;
2. call `GetAccessStatus()`;
3. if Allowed, enumerate current notifications;
4. normalize/dedupe;
5. periodically perform full bounded reconciliation even if no events fired.

This avoids treating a missed process event as proof that nothing changed.

## Offline/device-off behavior

This path is laptop-dependent.

When Jarvis is not running or the laptop is off:

- no local heartbeat is produced;
- Jarvis cannot prove it observed all notifications generated during that time;
- later notifications may or may not still be present in the current Windows surface.

On resume/startup the bridge must mark the gap explicitly and perform a reconciliation read. It remains partial even after a successful catch-up enumeration.

The mail bridge is valuable specifically because it is server-side and can produce evidence while the laptop is off; the two sources complement each other but do not become authoritative together.

## Proposed coverage record

Future normalized health should preserve the existing Teams semantics:

```text
bridge = windows_notification
quality = partial
scopeComplete = false
absenceClaimAllowed = false
```

Suggested health evidence:

- `accessStatus`: allowed / unspecified / denied;
- `checkedAtUnix`;
- `lastSuccessfulEnumerationUnix`;
- `lastTeamsNotificationEvidenceUnix`;
- `notificationsEnumerated` count;
- `teamsNotificationsMatched` count;
- bounded error code;
- startup/resume observation gap flag.

A zero `teamsNotificationsMatched` count is positive evidence only about the current local Windows notification surface, not Teams itself.

## Recommended implementation order

Do not implement live access automatically after this research note.

When the main chat chooses to proceed:

1. build synthetic notification fixtures and a pure normalizer first;
2. build a WinRT adapter interface with forbidden mutating methods absent from its wrapper;
3. Windows-verify API availability/runtime packaging;
4. add an explicit local permission bootstrap using `RequestAccessAsync()`;
5. prove `GetAccessStatus()` heartbeat;
6. perform a bounded real read-only enumeration;
7. inspect Teams app identity/content shapes;
8. keep the source partial/non-authoritative;
9. correlate with mail using the shared academic-change fingerprint.

No production delivery or provider write should be coupled to the listener.
