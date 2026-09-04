const DATA_TYPES = [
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
];

const STATES = new Set(["unknown", "partial", "multi_path", "authoritative_for_scope", "degraded"]);
const HEALTH = new Set(["healthy", "degraded", "unavailable", "unknown"]);
const COVERAGE = new Set(["none", "partial", "authoritative_candidate"]);

function freezeCoverage(values = {}) {
  const result = {};
  for (const dataType of DATA_TYPES) {
    const value = values[dataType] ?? "none";
    if (!COVERAGE.has(value)) throw new Error(`Invalid static Teams coverage for ${dataType}`);
    result[dataType] = value;
  }
  return Object.freeze(result);
}

function path(value) {
  return Object.freeze({
    ...value,
    coverage: freezeCoverage(value.coverage),
    requiredDelegatedScopes: Object.freeze([...(value.requiredDelegatedScopes ?? [])]),
    adminConsentRequired: value.adminConsentRequired ?? null,
    durableDropFields: Object.freeze([...(value.durableDropFields ?? [])]),
  });
}

export const TEAMS_MAX_CONTEXT_DATA_TYPES = Object.freeze([...DATA_TYPES]);
export const TEAMS_MAX_CONTEXT_STATES = Object.freeze([...STATES]);

// Research-only capability descriptions. Nothing in this file authorizes a provider call.
export const TEAMS_MAX_CONTEXT_PATHS = Object.freeze({
  graph_joined_teams: path({
    acquisitionFamily: "graph",
    coverage: { team: "partial" },
    requiredDelegatedScopes: ["Team.ReadBasic.All"],
    adminConsentRequired: false,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "authoritative_only_for_direct_membership_after_full_pagination_and_shared-channel-host-gap-accounted_for",
    sideEffectRisk: "get_only_no_known_provider_mutation",
    durableDropFields: [],
  }),
  graph_channels: path({
    acquisitionFamily: "graph",
    coverage: { channel: "authoritative_candidate" },
    requiredDelegatedScopes: ["Channel.ReadBasic.All"],
    adminConsentRequired: false,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "authoritative_only_for_channels_visible_to_the_user_in_a_known_team_after_full_pagination",
    sideEffectRisk: "get_only_no_known_provider_mutation",
    durableDropFields: [],
  }),
  graph_channel_messages: path({
    acquisitionFamily: "graph",
    coverage: {
      post: "authoritative_candidate",
      reply: "authoritative_candidate",
      mention: "authoritative_candidate",
      announcement: "authoritative_candidate",
      schedule_change: "partial",
    },
    requiredDelegatedScopes: ["ChannelMessage.Read.All"],
    adminConsentRequired: true,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "authoritative_only_for_explicitly_enumerated_channels_after_all_root_and_reply_pages_complete",
    sideEffectRisk: "get_only_no_known_provider_mutation",
    durableDropFields: ["rawBody", "hostedContents", "fullMemberProfiles", "authBearingUrls"],
  }),
  graph_chats: path({
    acquisitionFamily: "graph",
    coverage: {
      chat: "authoritative_candidate",
      mention: "authoritative_candidate",
      schedule_change: "partial",
    },
    requiredDelegatedScopes: ["Chat.Read"],
    adminConsentRequired: false,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "authoritative_only_after_chat_inventory_and_every_relevant_per_chat_message_page_complete",
    sideEffectRisk: "get_only_no_known_provider_mutation",
    durableDropFields: ["rawBody", "hostedContents", "fullMemberProfiles", "authBearingUrls"],
  }),
  graph_education_assignments: path({
    acquisitionFamily: "graph",
    coverage: { assignment: "authoritative_candidate", schedule_change: "partial" },
    requiredDelegatedScopes: ["EduAssignments.ReadBasic"],
    adminConsentRequired: true,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "authoritative_only_for_the_education_assignment_scope_exposed_to_the_signed_in_user",
    sideEffectRisk: "get_only_no_known_provider_mutation",
    durableDropFields: ["studentSubmissions", "grades", "fullRosterProfiles", "rawInstructions"],
  }),
  graph_files: path({
    acquisitionFamily: "graph",
    coverage: { file: "authoritative_candidate" },
    requiredDelegatedScopes: ["Files.Read.All"],
    adminConsentRequired: false,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "authoritative_only_for_explicitly_bounded_drive_or_folder_roots_after_full_or_delta_round_completion",
    sideEffectRisk: "get_only_no_known_provider_mutation",
    durableDropFields: ["downloadUrl", "shareTokens", "rawFileContent"],
  }),
  graph_outlook_calendar: path({
    acquisitionFamily: "graph",
    coverage: { meeting: "authoritative_candidate", schedule_change: "authoritative_candidate" },
    requiredDelegatedScopes: ["Calendars.Read"],
    adminConsentRequired: false,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "authoritative_only_for_the_bounded_user_calendar_view_after_delta_round_completion",
    sideEffectRisk: "get_only_no_known_provider_mutation",
    durableDropFields: ["rawBody", "attachments", "authBearingUrls"],
  }),
  graph_online_meetings: path({
    acquisitionFamily: "graph",
    coverage: { meeting: "partial" },
    requiredDelegatedScopes: ["OnlineMeetings.Read"],
    adminConsentRequired: false,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "not_a_general_attendee_calendar_and_must_not_be_used_to_claim_no_meetings",
    sideEffectRisk: "get_only_no_known_provider_mutation",
    durableDropFields: ["joinTokens", "rawMeetingArtifacts", "fullParticipantProfiles"],
  }),
  ui_reader: path({
    acquisitionFamily: "ui_reader",
    coverage: {
      team: "partial",
      channel: "partial",
      post: "partial",
      reply: "partial",
      chat: "partial",
      assignment: "partial",
      file: "partial",
      meeting: "partial",
      notification: "partial",
      mention: "partial",
      schedule_change: "partial",
      announcement: "partial",
    },
    requiredDelegatedScopes: [],
    adminConsentRequired: null,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "never_authoritative_empty_due_virtualization_filters_session_state_and_unknown_read_side_effects",
    sideEffectRisk: "semantic_write_risk_unknown_read_unread_or_read_receipt_state_may_change",
    durableDropFields: ["cookies", "tokens", "localStorage", "sessionStorage", "csrfValues", "fullPageHtml", "authBearingUrls"],
  }),
  windows_notification: path({
    acquisitionFamily: "windows_notification",
    coverage: {
      post: "partial",
      reply: "partial",
      chat: "partial",
      meeting: "partial",
      notification: "partial",
      mention: "partial",
      schedule_change: "partial",
      announcement: "partial",
    },
    requiredDelegatedScopes: [],
    adminConsentRequired: null,
    tenantPolicyCanStillBlock: false,
    runtimeAuthorized: false,
    emptyResultSemantics: "never_authoritative_empty_access_must_be_allowed_and_notifications_may_be_suppressed_or_missed",
    sideEffectRisk: "local_read_only_wrapper_must_never_clear_or_remove_notifications",
    durableDropFields: ["rawNotificationXml", "allOtherAppsNotifications", "actionArguments", "authBearingUrls"],
  }),
  email_bridge: path({
    acquisitionFamily: "email_bridge",
    coverage: {
      post: "partial",
      reply: "partial",
      assignment: "partial",
      meeting: "partial",
      notification: "partial",
      mention: "partial",
      schedule_change: "partial",
      announcement: "partial",
    },
    requiredDelegatedScopes: [],
    adminConsentRequired: null,
    tenantPolicyCanStillBlock: false,
    runtimeAuthorized: false,
    emptyResultSemantics: "never_authoritative_empty_microsoft_only_emails_activity_classified_as_missed_and_forwarding_may_fail",
    sideEffectRisk: "read_only_mail_ingestion_no_provider_write_required",
    durableDropFields: ["fullEmailBody", "trackingUrls", "actionUrls", "authBearingUrls"],
  }),
  sharepoint_onedrive_sync: path({
    acquisitionFamily: "sharepoint_onedrive_sync",
    coverage: { file: "authoritative_candidate", schedule_change: "partial" },
    requiredDelegatedScopes: [],
    adminConsentRequired: null,
    tenantPolicyCanStillBlock: true,
    runtimeAuthorized: false,
    emptyResultSemantics: "authoritative_only_for_configured_current_local_tree_after_sync_health_and_full_reconciliation_are_proven",
    sideEffectRisk: "any_local_write_inside_sync_root_can_become_external_cloud_write",
    durableDropFields: ["rawFileContentByDefault", "shareTokens", "onedriveCredentials", "officeAuthCaches"],
  }),
});

export const TEAMS_GRAPH_PERMISSION_AUDIT = Object.freeze({
  "Team.ReadBasic.All": Object.freeze({ delegatedAdminConsentRequired: false, runtimeAuthorized: false }),
  "Channel.ReadBasic.All": Object.freeze({ delegatedAdminConsentRequired: false, runtimeAuthorized: false }),
  "ChannelMessage.Read.All": Object.freeze({ delegatedAdminConsentRequired: true, runtimeAuthorized: false }),
  "Chat.Read": Object.freeze({ delegatedAdminConsentRequired: false, runtimeAuthorized: false }),
  "EduAssignments.ReadBasic": Object.freeze({ delegatedAdminConsentRequired: true, runtimeAuthorized: false }),
  "EduRoster.ReadBasic": Object.freeze({ delegatedAdminConsentRequired: true, runtimeAuthorized: false }),
  "Files.Read": Object.freeze({ delegatedAdminConsentRequired: false, runtimeAuthorized: false }),
  "Files.Read.All": Object.freeze({ delegatedAdminConsentRequired: false, runtimeAuthorized: false }),
  "Mail.Read": Object.freeze({ delegatedAdminConsentRequired: false, runtimeAuthorized: false }),
  "Calendars.Read": Object.freeze({ delegatedAdminConsentRequired: false, runtimeAuthorized: false }),
  "OnlineMeetings.Read": Object.freeze({ delegatedAdminConsentRequired: false, runtimeAuthorized: false }),
});

export function evaluateTeamsMaximumContextCoverage(reports = []) {
  if (!Array.isArray(reports)) throw new TypeError("reports must be an array");
  const normalized = reports.map(normalizeReport);
  const duplicatePaths = new Set();
  for (const report of normalized) {
    if (duplicatePaths.has(report.pathId)) throw new TypeError(`duplicate Teams maximum-context path report: ${report.pathId}`);
    duplicatePaths.add(report.pathId);
  }

  const byDataType = {};
  for (const dataType of DATA_TYPES) {
    const relevant = normalized.filter((report) => TEAMS_MAX_CONTEXT_PATHS[report.pathId].coverage[dataType] !== "none");
    const healthy = relevant.filter((report) => report.status === "healthy" && report.fresh);
    const authoritative = healthy.filter((report) => {
      const contract = TEAMS_MAX_CONTEXT_PATHS[report.pathId];
      return contract.coverage[dataType] === "authoritative_candidate" && report.scopeComplete;
    });
    const lostExpectedAuthority = relevant.some((report) => {
      const contract = TEAMS_MAX_CONTEXT_PATHS[report.pathId];
      if (contract.coverage[dataType] !== "authoritative_candidate" || !report.expectedAuthority) return false;
      return report.status !== "healthy" || !report.fresh || !report.scopeComplete;
    });

    let state = "unknown";
    if (authoritative.length > 0) state = "authoritative_for_scope";
    else if (lostExpectedAuthority) state = "degraded";
    else if (healthy.length >= 2) state = "multi_path";
    else if (healthy.length === 1) state = "partial";
    else if (relevant.some((report) => ["degraded", "unavailable"].includes(report.status))) state = "degraded";

    byDataType[dataType] = Object.freeze({
      state,
      absenceClaimAllowed: authoritative.length > 0,
      healthyPaths: Object.freeze(healthy.map((report) => report.pathId).sort()),
      authoritativePaths: Object.freeze(authoritative.map((report) => report.pathId).sort()),
      limitations: Object.freeze(buildLimitations({ dataType, state, relevant, authoritative, lostExpectedAuthority })),
    });
  }

  return Object.freeze({
    version: "teams-maximum-context-coverage-v1",
    states: TEAMS_MAX_CONTEXT_STATES,
    dataTypes: Object.freeze(byDataType),
    reports: Object.freeze(normalized),
  });
}

function normalizeReport(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new TypeError("Teams path report must be an object");
  if (!Object.hasOwn(TEAMS_MAX_CONTEXT_PATHS, value.pathId)) throw new TypeError(`Unknown Teams path: ${value.pathId}`);
  if (!HEALTH.has(value.status)) throw new TypeError(`Invalid Teams path health: ${value.status}`);
  return Object.freeze({
    pathId: value.pathId,
    status: value.status,
    fresh: value.fresh === true,
    scopeComplete: value.scopeComplete === true,
    expectedAuthority: value.expectedAuthority === true,
  });
}

function buildLimitations({ dataType, state, relevant, authoritative, lostExpectedAuthority }) {
  const limitations = [];
  if (state === "unknown") limitations.push(`${dataType}:no_verified_path`);
  if (lostExpectedAuthority) limitations.push(`${dataType}:expected_authoritative_path_lost`);
  if (authoritative.length === 0) limitations.push(`${dataType}:absence_unproven`);
  for (const report of relevant) {
    if (report.status !== "healthy" || !report.fresh) limitations.push(`${dataType}:${report.pathId}:${report.status}${report.fresh ? "" : ":stale"}`);
  }
  return [...new Set(limitations)].sort();
}
