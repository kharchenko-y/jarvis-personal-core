# Jarvis SharePoint / OneDrive Local Sync as a Teams File Source

Status: research-only sub-package; no watcher wired to runtime

Date: 2026-09-04

## Goal

Determine when a locally synchronized SharePoint/OneDrive tree can be treated as a reliable Teams file source without creating hidden provider writes.

The core result is deliberately narrow:

> A read-only local watcher may become `authoritative_for_scope` for the **current file tree of explicitly configured sync roots** only after local sync health and a complete reconciliation scan are proven. It is not authoritative for Teams conversations, unsynced Teams file locations, or complete historical cloud changes.

## 1. Microsoft storage facts

Microsoft documents that:

- files in normal Teams channels are stored in the Team's SharePoint-backed document library;
- private and shared channels can have separate SharePoint sites;
- files shared in private chats or meeting chats are stored in the sender's OneDrive for work or school;
- SharePoint/Teams libraries can be synchronized by the OneDrive sync client to File Explorer;
- synchronized files can be worked with offline and changes synchronize when the client returns online;
- Files On-Demand exposes cloud files as local filesystem entries without necessarily downloading file contents.

Therefore "the Teams files folder" is not one universal directory. A Jarvis file scope must identify the actual synchronized SharePoint/OneDrive root(s).

## 2. Coverage boundary

### Potentially covered

- current paths/names under configured synchronized libraries/folders;
- directories;
- file size and filesystem timestamps where meaningful;
- Files On-Demand placeholder presence;
- additions/removals/renames visible after synchronization;
- locally available content hashes when content is already hydrated and a content policy allows hashing;
- course/team mapping from explicitly configured sync-root identity.

### Not automatically covered

- Teams channel/chat text;
- files in Teams locations the user never synchronized;
- private/shared channel sites not included in configured roots;
- a file shared by another user's OneDrive if it is only accessible through a link and not present in the local synced namespace;
- cloud version history;
- every intermediate create/edit/delete that occurred while the laptop was off;
- OneDrive recycle bin;
- SharePoint metadata that is not projected into the filesystem;
- unsynchronized web-only content.

An empty configured directory can be provider-backed knowledge only after sync health + full local reconciliation are both known-good. Otherwise it is `unknown` or `degraded`.

## 3. Strict no-write boundary

This path has a uniquely dangerous property: a *local filesystem write* can become an *external Microsoft 365 write*.

A Jarvis watcher MUST NOT do any of the following inside a OneDrive/SharePoint sync root:

- create lock files;
- create checkpoint files;
- write sidecar metadata;
- create temporary files;
- rename a file for normalization;
- touch timestamps;
- delete files;
- move files;
- open/save documents through Office automation;
- write thumbnails/previews;
- store its SQLite database/logs inside the sync root.

All Jarvis state must live in a separate non-synchronized local directory.

The watcher should open files only for bounded read operations that are explicitly justified. For Files On-Demand placeholders, content reads can trigger hydration/network downloads. Jarvis should not automatically hydrate online-only files merely to hash or inspect them.

## 4. Files On-Demand semantics

Microsoft describes three practical states:

- online-only: visible in File Explorer but content not necessarily local;
- locally available: downloaded because it was opened/used;
- always available: pinned/downloaded for offline access.

Important Jarvis consequences:

1. **Placeholder != missing file.** An online-only placeholder still means the file exists in the synchronized namespace.
2. **Not hydrated != deleted.** Content unavailability offline must not create a removal tombstone.
3. **Opening can cause network I/O.** A metadata scan should avoid opening placeholder content.
4. **Content hash coverage differs from tree coverage.** Jarvis can know a placeholder exists without knowing its bytes/hash.
5. **Offline file tree is last-known local state.** When the laptop is disconnected, do not claim freshness against cloud changes.

If a future Windows implementation reads filesystem attributes to distinguish pinned/unpinned/placeholder state, it should record that as source-health evidence rather than changing those attributes.

## 5. Health model

A filesystem watcher event alone is not a health proof.

Recommended health inputs:

- configured sync root exists;
- root remains readable;
- OneDrive work/school process/account appears available through safe documented/local observation;
- known paused/not-running/not-signed-in/error state is absent where that state can be safely observed;
- no watcher overflow/error occurred since last reconciliation;
- last full reconciliation completed successfully;
- time of last reconciliation;
- last filesystem event observed;
- optional Files On-Demand state observations;
- current online/offline state.

Microsoft's administrative Sync Health dashboard distinguishes `last time fully up to date` from `last status reported`, which reinforces the architectural point that "process alive" is not the same as "fully synchronized". That dashboard requires Microsoft 365 admin roles and is **not** a Jarvis dependency.

Recommended local states:

- `uninitialized`: root has never been verified;
- `healthy_current_tree`: sync root stable and full reconciliation completed in the accepted freshness window;
- `offline_last_known`: local tree readable but cloud freshness cannot be guaranteed;
- `sync_paused`: known paused state;
- `sync_error`: local sync error detected;
- `watcher_degraded`: watcher overflow/crash/path loss;
- `root_unavailable`: configured root disappeared or is inaccessible;
- `unknown_sync_health`: directory exists but cloud-sync health cannot be established.

Only `healthy_current_tree` may support `authoritative_for_scope` for current-tree presence/absence.

## 6. Reconciliation algorithm contract

A safe implementation should treat the filesystem watcher as a *hint stream* and a full scan as the authoritative local reconciliation mechanism.

### Startup

1. Resolve configured root identity outside the sync tree.
2. Verify path exists and is within the approved allowlist.
3. Establish safe sync-health observations.
4. Perform a complete metadata-only recursive scan with hard limits.
5. Normalize relative paths.
6. Compare against prior local provider facts.
7. Commit additions/changes/removals only after the scan completes successfully.
8. Start/confirm watcher and remember the reconciliation epoch.

### Normal operation

Watcher events trigger bounded rescans/debounce rather than immediately becoming authoritative facts.

### Mandatory full reconciliation

Run a full reconciliation after:

- process restart;
- laptop resume after substantial offline time;
- network reconnect if cloud state could have advanced;
- OneDrive resume after paused state;
- watcher buffer overflow/error;
- configured root reconnect/remount;
- suspected path move;
- unexpectedly large event burst.

Never produce authoritative deletions from an incomplete scan.

## 7. Deletion semantics

A disappeared local path can mean several things:

- real cloud deletion synchronized down;
- local user deletion, which may itself sync upward;
- root/library stopped syncing;
- OneDrive account disconnected;
- permission/access loss;
- path moved/renamed;
- watcher missed state transitions;
- local filesystem problem.

Therefore a path disappearance becomes a durable removal only when:

1. root identity is still valid;
2. sync health is acceptable;
3. a full reconciliation completes;
4. the path is absent in the completed current tree;
5. no root-loss or permission failure explains the absence.

The watcher itself must never delete anything to "match" cloud state.

Graph `driveItem delta`, if later authorized, is a stronger provider deletion source because Microsoft explicitly returns deleted items with a `deleted` facet.

## 8. Rename and move semantics

Windows watcher behavior can expose rename as:

- rename event;
- old/new name pair;
- delete + create;
- multiple events during Office save/replace behavior.

Do not infer stable file identity from filename alone.

Preferred identity hierarchy:

1. durable provider Drive/SharePoint item ID if a separate safe source supplies it;
2. explicitly mapped provider identity from channel `filesFolder`/Graph;
3. local `syncRootId + normalized relative path` as current-location identity;
4. heuristic rename candidate based on strong metadata/content hash evidence, requiring conservative reconciliation.

Without provider ID, a rename can be represented as remove(old path) + add(new path) plus an optional derived `possible_rename` relation. Never silently transfer identity on weak filename similarity.

## 9. Duplicate files

Duplicate filenames are expected across:

- different Teams;
- different channels;
- standard vs private/shared SharePoint sites;
- multiple synchronized libraries;
- personal OneDrive vs SharePoint.

A durable file key must include at least:

- configured `syncRootId`;
- normalized relative path.

Name alone is never an identity.

Content hash is useful for deduplication/correlation but not identity: two provider files can intentionally have identical bytes.

## 10. File metadata and durable storage

Recommended durable provider fact:

```text
{
  syncRootId,
  relativePath,
  kind: file|directory,
  name,
  bytes?,
  filesystemModifiedUnix?,
  availability: online_only|locally_available|always_available|unknown,
  contentHash?: only_if_already_local_and_policy_allows,
  observedUnix,
  reconciliationEpoch,
  source: sharepoint_onedrive_sync,
  scopeComplete
}
```

Do not durably store by default:

- whole file content;
- Office auth caches;
- OneDrive credentials/config secrets;
- share links carrying tokens;
- arbitrary NTFS alternate streams;
- personal files outside configured academic roots.

## 11. Offline behavior

### Laptop off

No local watcher runs and no local sync occurs. Microsoft 365 continues to change in the cloud.

On next boot:

- do not replay a fictional sequence of changes;
- wait until the configured sync root is available;
- detect obvious paused/error/not-signed-in conditions;
- allow OneDrive to converge;
- run a complete reconciliation;
- treat the result as current-tree state only;
- mark historical intermediate change coverage as unknown unless another source (for example Graph delta) captured it.

### Laptop online but internet disconnected

Local changes made by the user can exist before cloud sync. Jarvis must be careful: local filesystem state is then not provider-current. Mark source `offline_last_known` and forbid cloud-absence claims.

## 12. Watcher overflow and event loss

Filesystem notification APIs are not transaction logs. Buffers can overflow and processes can crash.

Contract:

- watcher events are optimization hints;
- any overflow/error invalidates incremental completeness;
- set path to `watcher_degraded` immediately;
- keep last-known file facts with degraded freshness;
- run a full reconciliation before returning to authoritative status.

## 13. Course/team correlation

Root configuration should be explicit and reviewable, for example:

```text
syncRootId: vu-www-dev-general
path: <local SharePoint synced path>
providerKind: sharepoint_team_channel
courseId: 811
teamNameHint: WWW Development Technologies
channelNameHint: General
confirmedBy: user/manual setup
```

Do not automatically infer a Moodle-course relation solely from a folder name when multiple courses/Teams can normalize to the same name. Existing `manual_confirmed` or exact deterministic correlation rules remain preferred.

## 14. Critical schedule-change example

Suppose `Exam schedule.pdf` changes while the Teams channel post path is unavailable.

A stable reconciled file change can produce:

- file_change provider fact;
- bounded document parse performed separately if content is already local and allowed;
- possible exam-time change candidate;
- conflict against current manual/Moodle/Calendar commitment.

This is independent corroborating evidence, but file-tree authority does not make document-text interpretation authoritative. The extracted semantic change remains review-required.

## 15. Relationship to Graph Drive delta

If VU later allows delegated file Graph permissions, provider Drive delta is stronger for change history:

- initial full enumeration;
- `@odata.nextLink` until round complete;
- reusable `@odata.deltaLink` for later additions/updates/deletions;
- explicit deleted facet.

Best future architecture:

- Graph Drive delta = provider history/current-state authority for bounded roots;
- local sync = fast/offline local materialization + independent current-tree cross-check;
- differences become source-health/conflict evidence rather than one source silently overwriting the other.

Until Graph is available, local sync can still be valuable, but its authority must remain limited to a proven current local tree.

## 16. Recommended implementation package

Do not implement until main chooses this wave. When chosen:

1. new isolated local source module, read-only filesystem access only;
2. explicit root allowlist/config outside sync folders;
3. metadata-only scanner with path/file-count/size/depth limits;
4. Files On-Demand availability detector that never modifies attributes;
5. watcher as hints + debounce;
6. full reconciliation engine;
7. source-health contract;
8. fixtures for add/change/remove/rename/duplicate/placeholder/offline/root-loss/watcher-overflow;
9. assertion that all Jarvis state/log/temp paths are outside synchronized roots;
10. no document-body persistence by default.

## 17. Proof requirements before `authoritative_for_scope`

A Windows proof should demonstrate:

- configured VU academic root detected;
- scanner does not write into it;
- online-only placeholders are not hydrated during metadata scan;
- file counts/paths reproducible over two stable scans;
- watcher event + reconciliation produces deterministic facts;
- rename/delete behavior does not invent provider identity;
- paused/offline/root-loss states downgrade coverage;
- recovery requires complete reconciliation;
- World State/replay remains deterministic;
- no file under the SharePoint/OneDrive root was created, changed, renamed or deleted by Jarvis.

Until that proof exists, this remains a research contract only.
