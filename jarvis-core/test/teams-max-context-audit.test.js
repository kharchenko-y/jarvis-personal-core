import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateTeamsMaximumContextCoverage,
  TEAMS_GRAPH_PERMISSION_AUDIT,
  TEAMS_MAX_CONTEXT_DATA_TYPES,
  TEAMS_MAX_CONTEXT_PATHS,
  TEAMS_MAX_CONTEXT_STATES,
} from "../src/academic/teams-max-context-audit.js";

test("maximum-context data types and states are explicit", () => {
  assert.deepEqual(TEAMS_MAX_CONTEXT_DATA_TYPES, [
    "team",
    "channel",
    "post",
    "reply",
    "chat",
    "assignment",
    "file",
    "meeting",
    "notification",
    "mention",
    "schedule_change",
    "announcement",
  ]);
  assert.deepEqual(TEAMS_MAX_CONTEXT_STATES, ["unknown", "partial", "multi_path", "authoritative_for_scope", "degraded"]);
});

test("mail plus Windows notifications is multi-path evidence but never complete Teams coverage", () => {
  const coverage = evaluateTeamsMaximumContextCoverage([
    { pathId: "windows_notification", status: "healthy", fresh: true },
    { pathId: "email_bridge", status: "healthy", fresh: true },
  ]);
  assert.equal(coverage.dataTypes.post.state, "multi_path");
  assert.equal(coverage.dataTypes.post.absenceClaimAllowed, false);
  assert.equal(coverage.dataTypes.reply.state, "multi_path");
  assert.equal(coverage.dataTypes.reply.absenceClaimAllowed, false);
  assert.equal(coverage.dataTypes.chat.state, "partial");
  assert.equal(coverage.dataTypes.channel.state, "unknown");
});

test("fully paged healthy Graph channel-message scope may prove absence only for that scope", () => {
  const coverage = evaluateTeamsMaximumContextCoverage([
    { pathId: "graph_channel_messages", status: "healthy", fresh: true, scopeComplete: true },
  ]);
  for (const dataType of ["post", "reply", "mention", "announcement"]) {
    assert.equal(coverage.dataTypes[dataType].state, "authoritative_for_scope", dataType);
    assert.equal(coverage.dataTypes[dataType].absenceClaimAllowed, true, dataType);
  }
  assert.equal(coverage.dataTypes.schedule_change.state, "partial");
  assert.equal(coverage.dataTypes.schedule_change.absenceClaimAllowed, false);
});

test("loss of an expected authoritative path degrades coverage even when partial fallbacks remain healthy", () => {
  const coverage = evaluateTeamsMaximumContextCoverage([
    {
      pathId: "graph_channel_messages",
      status: "unavailable",
      fresh: false,
      scopeComplete: false,
      expectedAuthority: true,
    },
    { pathId: "windows_notification", status: "healthy", fresh: true },
    { pathId: "email_bridge", status: "healthy", fresh: true },
  ]);
  assert.equal(coverage.dataTypes.post.state, "degraded");
  assert.equal(coverage.dataTypes.post.absenceClaimAllowed, false);
  assert.match(coverage.dataTypes.post.limitations.join(" "), /expected_authoritative_path_lost/);
});

test("stable reconciled local sync can be authoritative for its configured current file tree only", () => {
  const coverage = evaluateTeamsMaximumContextCoverage([
    { pathId: "sharepoint_onedrive_sync", status: "healthy", fresh: true, scopeComplete: true },
  ]);
  assert.equal(coverage.dataTypes.file.state, "authoritative_for_scope");
  assert.equal(coverage.dataTypes.file.absenceClaimAllowed, true);
  assert.equal(coverage.dataTypes.post.state, "unknown");
  assert.equal(coverage.dataTypes.schedule_change.state, "partial");
});

test("UI reader can never become an authoritative empty-proof path", () => {
  const coverage = evaluateTeamsMaximumContextCoverage([
    { pathId: "ui_reader", status: "healthy", fresh: true, scopeComplete: true },
  ]);
  assert.equal(coverage.dataTypes.post.state, "partial");
  assert.equal(coverage.dataTypes.post.absenceClaimAllowed, false);
  assert.match(TEAMS_MAX_CONTEXT_PATHS.ui_reader.sideEffectRisk, /semantic_write_risk_unknown/i);
});

test("unobserved data types remain unknown rather than empty", () => {
  const coverage = evaluateTeamsMaximumContextCoverage([]);
  for (const dataType of TEAMS_MAX_CONTEXT_DATA_TYPES) {
    assert.equal(coverage.dataTypes[dataType].state, "unknown", dataType);
    assert.equal(coverage.dataTypes[dataType].absenceClaimAllowed, false, dataType);
  }
});

test("permission audit separates Microsoft admin-consent metadata from runtime authorization", () => {
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["Team.ReadBasic.All"].delegatedAdminConsentRequired, false);
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["Channel.ReadBasic.All"].delegatedAdminConsentRequired, false);
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["Chat.Read"].delegatedAdminConsentRequired, false);
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["Files.Read.All"].delegatedAdminConsentRequired, false);
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["Mail.Read"].delegatedAdminConsentRequired, false);
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["Calendars.Read"].delegatedAdminConsentRequired, false);
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["OnlineMeetings.Read"].delegatedAdminConsentRequired, false);
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["ChannelMessage.Read.All"].delegatedAdminConsentRequired, true);
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["EduAssignments.ReadBasic"].delegatedAdminConsentRequired, true);
  assert.equal(TEAMS_GRAPH_PERMISSION_AUDIT["EduRoster.ReadBasic"].delegatedAdminConsentRequired, true);
  for (const audit of Object.values(TEAMS_GRAPH_PERMISSION_AUDIT)) assert.equal(audit.runtimeAuthorized, false);
});

test("local notification and sync contracts preserve strict no-write boundaries", () => {
  assert.match(TEAMS_MAX_CONTEXT_PATHS.windows_notification.sideEffectRisk, /never clear or remove/i);
  assert.match(TEAMS_MAX_CONTEXT_PATHS.sharepoint_onedrive_sync.sideEffectRisk, /external_cloud_write/i);
  assert.equal(TEAMS_MAX_CONTEXT_PATHS.windows_notification.adminConsentRequired, null);
  assert.equal(TEAMS_MAX_CONTEXT_PATHS.sharepoint_onedrive_sync.runtimeAuthorized, false);
});
