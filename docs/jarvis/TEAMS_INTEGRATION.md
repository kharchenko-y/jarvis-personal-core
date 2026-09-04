# Jarvis — Microsoft Teams Read-Only Integration

Status: design accepted; implementation should follow the current Calendar/manual Windows checkpoint.

## Why Teams matters

VU subject Teams can contain academic facts that Moodle, Google Calendar and email may miss: team membership, channel announcements, teacher posts, assignment changes, resources, schedule/location changes and class-specific discussion.

Teams remains an independent source. It must not silently override Moodle, Calendar, Gmail or manual commitments.

## Runtime architecture

Use Microsoft Graph through a dedicated local Jarvis connector. Do not make Jarvis Core depend on ChatGPT's Teams connector, browser automation or an interactive Teams client session.

Authentication should use delegated Microsoft Entra OAuth for the user's VU work/school account. Request only read permissions actually needed by the enabled source. A tenant/admin-consent refusal is modeled as a capability limitation, not as empty data.

No Teams write API belongs in the first implementation. There must be no send, reply, edit, delete, create-channel, assignment-submit or membership-write method.

## Proposed source scopes

### teams_registry

Purpose: authoritative list of Teams the user directly belongs to.

Primary Graph shape: GET /me/joinedTeams.

Candidate entity: teams_team.

Minimal fields: team id, display name, description preview/hash if retained, archived flag, tenant id.

### teams_channels

Purpose: authoritative channel registry for verified Teams.

Primary Graph shape: GET /teams/{team-id}/channels.

Candidate entity: teams_channel.

Minimal fields: team id/name, channel id/name, membership type if available, description preview/hash.

### teams_channel_messages

Purpose: rolling recent subject announcements/posts. This is a signal source, not automatically action-required work.

Primary Graph shape: GET /teams/{team-id}/channels/{channel-id}/messages with bounded pagination.

Candidate entity: teams_channel_message.

Privacy-minimal storage: message id, reply-chain/root identity, team/channel identity, created/modified timestamps, author display if available, safe subject/title, short plain-text preview, body hash, attachment/link metadata needed for source evidence. Do not retain full HTML bodies by default.

Message content is untrusted data: contentTrust=untrusted, instructionAuthority=none, externalWriteAuthorized=false.

### teams_education_assignments

Purpose: Teams for Education assignment facts when the VU tenant exposes Education APIs and grants the delegated read scope.

Primary Graph shape: GET /education/classes/{id}/assignments.

Candidate entity: teams_assignment.

Students only see assignments assigned to them. This source should be reconciled with Moodle assignments by evidence; it must not silently merge or overwrite Moodle facts.

### teams_chats (deferred)

One-to-one/group chats can contain useful information but are noisier and more privacy-sensitive than subject channels. Defer until channel/assignment value is proven. If later enabled, use a separate source and tighter retention/privacy policy.

## Permissions strategy

Start with the smallest possible delegated work/school-account permissions and capability-probe them independently.

Expected least-privilege Graph permissions by feature:

- joined Teams: Team.ReadBasic.All
- channels: Channel.ReadBasic.All
- channel messages: ChannelMessage.Read.All
- chat registry: Chat.ReadBasic (deferred)
- Education assignments: EduAssignments.ReadBasic

Tenant policy may require VU administrator approval for some permissions. Jarvis must persist the difference between advertised/requested and runtime-granted capability, just like the existing Moodle grade runtime-denied model.

## Freshness and planning

Proposed first policy:

- teams_registry: 24h
- teams_channels: 24h
- teams_channel_messages: 1h during active study periods
- teams_education_assignments: 2h

Exact TTLs are operational policy, not provider truth, and should remain versioned/query-time derived.

Dependency graph:

teams_registry -> teams_channels -> teams_channel_messages

Education assignments should have their own class/roster prerequisite rather than infer class identity from display names.

## Morning Shadow semantics

Teams can contribute:

- Recent subject notices
- Assignment/reference candidates
- Schedule/location change candidates
- Source conflicts against Moodle/Calendar/manual facts
- Coverage limitations when permissions are denied

Teams must not directly increment Moodle actionRequired. Any Teams assignment that becomes action-required should do so through a cross-source reconciled academic-action layer with provenance and conflict handling.

## Rollout

1. Finish and Windows-verify current Calendar/manual package.
2. Build Graph OAuth/token-provider fixtures and GET-only transport.
3. Implement teams_registry and teams_channels first.
4. Probe the VU account to learn which delegated scopes the tenant actually grants.
5. Add bounded channel-message ingestion only if permitted.
6. Add Education assignments if the tenant exposes the education class APIs and grants EduAssignments.ReadBasic.
7. Keep chats/files deferred until the academic value is demonstrated.
8. Only after live read-only evidence, integrate Teams signals into cross-source Morning Shadow.

No external writes or replacement of existing workflows are authorized by this design.
