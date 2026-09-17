import assert from "node:assert/strict";
import test from "node:test";

import { buildAcademicRefreshV1 } from "../src/academic/academic-refresh.js";
import { MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS } from "../src/context/morning-brief-context-candidates.js";

const GENERATED_AT = 2_000_000_000;
const MOODLE_WITNESS = "R74-MOODLE-DELTA-WITNESS";
const CALENDAR_WITNESS = "R74-CALENDAR-RETAINED-WITNESS";
const SECRET_SENTINELS = Object.freeze([
  "R74-OAUTH-TOKEN-SECRET",
  "Authorization: Bearer R74-BEARER-SECRET",
  "R74-REFRESH-TOKEN-SECRET",
  "R74-RAW-PROVIDER-ERROR-SECRET",
  "R74-RAW-PROVIDER-STACK-SECRET",
  "https://provider.invalid/private?token=R74-URL-SECRET",
  "R74-ACCOUNT-IDENTIFIER-SECRET",
]);

const COVERAGE_CLAIMS = Object.freeze({
  moodle: "moodle_world_state_bounded_scopes",
  calendar: "calendar_world_state_bounded_scopes",
  gmail: "gmail_query_scope_only",
  manual: null,
});

const STATUS_LIMITATION = Object.freeze({
  refresh_unavailable: "current_refresh_unavailable",
  refresh_failed: "current_refresh_failed",
  stale_verified: "verified_state_stale",
  uninitialized: "source_uninitialized",
  not_connected: "source_not_connected",
});

function sourceRecord(sourceId, overrides = {}) {
  const disconnected = sourceId === "manual";
  const record = {
    sourceId,
    status: disconnected ? "not_connected" : "fresh_verified",
    refreshAttempted: false,
    refreshSucceeded: false,
    lastVerifiedAtUnix: disconnected ? null : GENERATED_AT - 60,
    ageSeconds: disconnected ? null : 60,
    freshnessState: disconnected ? "uninitialized" : "fresh",
    coverageClaim: COVERAGE_CLAIMS[sourceId],
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    limitations: disconnected ? ["source_not_connected"] : [],
    ...overrides,
  };

  if (Object.hasOwn(overrides, "lastVerifiedAtUnix") && !Object.hasOwn(overrides, "ageSeconds")) {
    record.ageSeconds = record.lastVerifiedAtUnix === null ? null : GENERATED_AT - record.lastVerifiedAtUnix;
  }
  if (Object.hasOwn(overrides, "status") && !Object.hasOwn(overrides, "limitations")) {
    const mandatory = STATUS_LIMITATION[record.status];
    record.limitations = mandatory ? [mandatory] : [];
  }
  if (["not_connected", "uninitialized"].includes(record.status)) {
    if (!Object.hasOwn(overrides, "lastVerifiedAtUnix")) record.lastVerifiedAtUnix = null;
    if (!Object.hasOwn(overrides, "ageSeconds")) record.ageSeconds = null;
    if (!Object.hasOwn(overrides, "coverageClaim")) record.coverageClaim = null;
  }
  return record;
}

function overallHealth(sources) {
  const required = Object.values(sources).filter((record) => record.status !== "not_connected");
  if (required.length === 0) return "insufficient";
  if (required.some((record) => record.status === "uninitialized")) return "insufficient";
  if (required.some((record) => record.status !== "fresh_verified" || record.limitations.length > 0)) return "degraded";
  return "healthy";
}

function actionItem(index, overrides = {}) {
  return {
    kind: "assignment",
    id: `assignment-${index}`,
    courseId: "course-security",
    courseName: "Security Engineering",
    name: index === 1 ? MOODLE_WITNESS : `Bounded action ${index}`,
    actionState: "action_required",
    timing: "due_within_24h",
    timestampUnix: GENERATED_AT + 3_600 + index,
    opensUnix: GENERATED_AT - 3_600,
    effectiveDeadlineUnix: GENERATED_AT + 3_600 + index,
    deadlineKind: "due",
    completionState: "not_submitted",
    providerStatus: "new",
    sourceQueue: "urgent",
    sourceConflict: null,
    ...overrides,
  };
}

function scheduleFixture() {
  return {
    timed: [{
      providerKey: "gcal:event-1",
      calendarId: "vu-calendar",
      calendarName: "VU",
      eventId: "event-1",
      summary: CALENDAR_WITNESS,
      location: "Room 101",
      status: "confirmed",
      transparency: "opaque",
      selfResponseStatus: "accepted",
      calendarRole: "schedule",
      allDay: false,
      pointInTime: false,
      startsUnix: GENERATED_AT + 7_200,
      endsUnix: GENERATED_AT + 10_800,
      startDate: null,
      endDateExclusive: null,
      timing: "upcoming",
    }],
    allDay: [],
    conflicts: [],
    totalTimed: 1,
    totalAllDay: 0,
    totalConflicts: 0,
  };
}

function makeSnapshot({
  sourceOverrides = {},
  sourceOrder = ["moodle", "gmail", "calendar", "manual"],
  urgentItems = [actionItem(1)],
  nextActions = [],
  announcements = [],
  schedule = scheduleFixture(),
  gmailOverrides = {},
} = {}) {
  const records = {
    moodle: sourceRecord("moodle", sourceOverrides.moodle),
    gmail: sourceRecord("gmail", sourceOverrides.gmail),
    calendar: sourceRecord("calendar", sourceOverrides.calendar),
    manual: sourceRecord("manual", sourceOverrides.manual),
  };
  const sources = Object.fromEntries(sourceOrder.map((sourceId) => [sourceId, records[sourceId]]));
  const sourceHealth = {
    version: "morning-source-health-v1",
    generatedAtUnix: GENERATED_AT,
    overallHealth: overallHealth(sources),
    sources,
  };

  const morning = {
    version: "morning-shadow-v5",
    generatedAtUnix: GENERATED_AT,
    freshness: records.moodle.freshnessState,
    sourceHealthVersion: "morning-source-health-v1",
    sourceHealth: sources,
    calendarFreshness: { state: records.calendar.freshnessState },
    sourceConflicts: [],
    limitations: [],
    urgentItems,
    nextActions,
    crossSourceAcademic: null,
    schedule,
    manualCommitments: null,
    announcements,
    summary: {
      activeCourses: 1,
      actionRequired: urgentItems.length,
      studentComplete: 0,
      overdue: 0,
      dueWithin24Hours: urgentItems.length,
      quizClosingWithin24Hours: 0,
      undatedActions: 0,
      sourceConflicts: 0,
      announcementsWithin24Hours: announcements.length,
      calendarTimedVisible: schedule?.totalTimed ?? null,
      calendarAllDayVisible: schedule?.totalAllDay ?? null,
      calendarTimedConflicts: schedule?.totalConflicts ?? null,
      calendarReferenceTimedVisible: null,
      calendarReferenceAllDayVisible: null,
      manualRequired: null,
      manualOptional: null,
      manualUnknownObligation: null,
      crossSourceLinkedOccurrences: null,
      crossSourceConflicts: null,
      crossSourceCritical: null,
      crossSourceHigh: null,
      crossSourceUnresolved: null,
    },
    referenceSchedule: null,
    signals: { activityCompletion: null, courseUpdates: null },
  };

  return {
    version: "morning-shadow-read-model-v5",
    generatedAtUnix: GENERATED_AT,
    horizonDays: 14,
    moodleAccount: `${SECRET_SENTINELS[6]}:moodle`,
    gmailAccount: `${SECRET_SENTINELS[6]}:gmail`,
    calendarAccount: `${SECRET_SENTINELS[6]}:calendar`,
    manualAccount: null,
    academic: {},
    gmail: {
      version: "gmail-readonly-read-model-v1",
      semanticContentAvailable: false,
      semanticRecognitionAuthorized: false,
      contentTrust: "untrusted",
      instructionAuthority: "none",
      receiptCount: 7,
      currentPollMatchedMessages: 7,
      currentPollAcquiredMessages: 7,
      absenceClaimAllowed: false,
      teamsAbsenceClaimAllowed: false,
      externalWriteAuthorized: false,
      ...gmailOverrides,
    },
    calendar: {},
    manual: null,
    crossSourceAcademic: null,
    sourceHealth,
    morning,
  };
}

function sourceById(result, sourceId) {
  return result.sources.find((source) => source.sourceId === sourceId);
}

function unavailableSource(lastVerifiedAtUnix) {
  return {
    status: "refresh_unavailable",
    refreshAttempted: false,
    refreshSucceeded: false,
    lastVerifiedAtUnix,
    freshnessState: "fresh",
    coverageClaim: null,
    limitations: ["current_refresh_unavailable"],
  };
}

function failedSource(lastVerifiedAtUnix) {
  return {
    status: "refresh_failed",
    refreshAttempted: true,
    refreshSucceeded: false,
    lastVerifiedAtUnix,
    freshnessState: "fresh",
    limitations: ["current_refresh_failed"],
  };
}

function assertFailure(result, code) {
  assert.deepEqual(result, {
    version: "academic-refresh-v1",
    outcome: "failed",
    failure: { code },
  });
}

function assertNoSecretLeak(result) {
  const serialized = JSON.stringify(result);
  for (const sentinel of SECRET_SENTINELS) {
    assert.equal(serialized.includes(sentinel), false, `public envelope leaked ${sentinel}`);
  }
}

test("complete snapshot has fixed source order, complete coverage, and Gmail health-only authority", () => {
  const result = buildAcademicRefreshV1({ morningShadowReadModel: makeSnapshot() });

  assert.equal(result.outcome, "success");
  assert.equal(result.coverage.state, "complete");
  assert.deepEqual(result.coverage.sourceOrder, ["moodle", "calendar", "gmail"]);
  assert.deepEqual(result.sources.map((source) => source.sourceId), ["moodle", "calendar", "gmail"]);
  assert.deepEqual(result.delta.gmail, {
    mode: "health_only",
    semanticContentAvailable: false,
    semanticRecognitionAuthorized: false,
    semanticItems: [],
  });
});

test("Moodle survives Calendar and Gmail refresh_unavailable without unavailable becoming empty/no_changes/not_connected", () => {
  const result = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      sourceOverrides: {
        calendar: unavailableSource(GENERATED_AT - 600),
        gmail: unavailableSource(GENERATED_AT - 900),
      },
    }),
  });

  assert.equal(result.outcome, "success");
  assert.equal(result.coverage.state, "partial");
  assert.equal(JSON.stringify(result.delta.moodle).includes(MOODLE_WITNESS), true);

  for (const [sourceId, expectedLastVerified] of [["calendar", GENERATED_AT - 600], ["gmail", GENERATED_AT - 900]]) {
    const source = sourceById(result, sourceId);
    assert.equal(source.status, "refresh_unavailable");
    assert.equal(source.refreshAttempted, false);
    assert.equal(source.refreshSucceeded, false);
    assert.equal(source.lastVerifiedAtUnix, expectedLastVerified);
    assert.equal(source.absenceClaimAllowed, false);
    assert.deepEqual(source.limitations, ["current_refresh_unavailable"]);
    assert.equal(Object.hasOwn(source, "empty"), false);
    assert.equal(Object.hasOwn(source, "noChanges"), false);
    assert.notEqual(source.status, "not_connected");
  }
});

test("retained stale Calendar stays stale while retaining its admitted schedule material", () => {
  const fresh = buildAcademicRefreshV1({ morningShadowReadModel: makeSnapshot() });
  const stale = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      sourceOverrides: {
        calendar: {
          status: "stale_verified",
          lastVerifiedAtUnix: GENERATED_AT - 90_000,
          freshnessState: "stale",
          limitations: ["verified_state_stale"],
        },
      },
    }),
  });

  assert.equal(fresh.coverage.state, "complete");
  assert.equal(stale.outcome, "success");
  assert.equal(stale.coverage.state, "partial");
  assert.equal(sourceById(stale, "calendar").status, "stale_verified");
  assert.equal(sourceById(stale, "calendar").freshnessState, "stale");
  assert.equal(sourceById(stale, "calendar").lastVerifiedAtUnix, GENERATED_AT - 90_000);
  assert.equal(JSON.stringify(stale.delta.calendar).includes(CALENDAR_WITNESS), true);
});

test("Calendar refresh_failed cannot contaminate Moodle source state or Moodle delta", () => {
  const control = buildAcademicRefreshV1({ morningShadowReadModel: makeSnapshot() });
  const failedCalendar = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      sourceOverrides: { calendar: failedSource(GENERATED_AT - 300) },
    }),
  });

  assert.equal(failedCalendar.outcome, "success");
  assert.equal(failedCalendar.coverage.state, "partial");
  assert.deepEqual(sourceById(failedCalendar, "moodle"), sourceById(control, "moodle"));
  assert.deepEqual(failedCalendar.delta.moodle, control.delta.moodle);
  assert.equal(sourceById(failedCalendar, "calendar").status, "refresh_failed");
});

test("Gmail health-only input cannot create semantic email/task/deadline/announcement facts", () => {
  const hostileSemanticFields = {
    subject: "R74-GMAIL-SUBJECT",
    sender: "R74-GMAIL-SENDER",
    body: "R74-GMAIL-BODY",
    task: "R74-GMAIL-TASK",
    deadline: "R74-GMAIL-DEADLINE",
    announcement: "R74-GMAIL-ANNOUNCEMENT",
    rawMessage: "R74-GMAIL-RAW-MESSAGE",
  };
  const result = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      gmailOverrides: {
        receiptCount: 999,
        currentPollMatchedMessages: 999,
        currentPollAcquiredMessages: 999,
        ...hostileSemanticFields,
      },
    }),
  });

  assert.equal(result.outcome, "success");
  assert.deepEqual(result.delta.gmail, {
    mode: "health_only",
    semanticContentAvailable: false,
    semanticRecognitionAuthorized: false,
    semanticItems: [],
  });
  const serialized = JSON.stringify(result.delta.gmail);
  for (const value of Object.values(hostileSemanticFields)) assert.equal(serialized.includes(value), false);
});

test("source/warning/delta ordering and repeated output are deterministic", () => {
  const sourceOverrides = {
    moodle: {
      status: "stale_verified",
      lastVerifiedAtUnix: GENERATED_AT - 90_000,
      freshnessState: "stale",
      limitations: ["verified_state_stale", "capability_unavailable"],
    },
    calendar: unavailableSource(GENERATED_AT - 600),
    gmail: unavailableSource(GENERATED_AT - 900),
  };
  const first = buildAcademicRefreshV1({ morningShadowReadModel: makeSnapshot({ sourceOverrides }) });
  const permuted = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      sourceOverrides,
      sourceOrder: ["manual", "calendar", "moodle", "gmail"],
    }),
  });
  const repeated = buildAcademicRefreshV1({ morningShadowReadModel: makeSnapshot({ sourceOverrides }) });

  assert.deepEqual(permuted, first);
  assert.deepEqual(repeated, first);
  assert.equal(JSON.stringify(permuted), JSON.stringify(first));
  assert.deepEqual(first.sources.map((source) => source.sourceId), ["moodle", "calendar", "gmail"]);
  assert.deepEqual(first.warnings, [
    { sourceId: "moodle", code: "capability_unavailable" },
    { sourceId: "moodle", code: "verified_state_stale" },
    { sourceId: "calendar", code: "current_refresh_unavailable" },
    { sourceId: "gmail", code: "current_refresh_unavailable" },
    { sourceId: "gmail", code: "gmail_semantic_content_not_authorized" },
  ]);
  assert.deepEqual(Object.keys(first.delta), ["moodle", "calendar", "gmail"]);
  assert.deepEqual(Object.keys(first.delta.moodle), ["urgentItems", "nextActions", "announcements", "signals"]);
  assert.deepEqual(Object.keys(first.delta.calendar), ["schedule", "referenceSchedule"]);
});

test("success and failure envelopes do not leak account/token/credential/raw-provider sentinels", () => {
  const success = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      gmailOverrides: {
        oauthToken: SECRET_SENTINELS[0],
        authorization: SECRET_SENTINELS[1],
        refreshToken: SECRET_SENTINELS[2],
        rawProviderError: SECRET_SENTINELS[3],
        rawProviderStack: SECRET_SENTINELS[4],
        providerUrl: SECRET_SENTINELS[5],
      },
    }),
  });
  assert.equal(success.outcome, "success");
  assertNoSecretLeak(success);

  const failing = makeSnapshot({
    sourceOverrides: { gmail: { limitations: ["unknown_but_identifier_shaped_reason"] } },
    gmailOverrides: { rawProviderError: SECRET_SENTINELS[3] },
  });
  const failure = buildAcademicRefreshV1({ morningShadowReadModel: failing });
  assertFailure(failure, "unsupported_source_health_value");
  assertNoSecretLeak(failure);
  assert.equal(Object.hasOwn(failure, "delta"), false);
  assert.equal(Object.hasOwn(failure, "coverage"), false);
});

test("duplicate/unknown source identity, status, freshness and limitation domains fail whole operation closed", () => {
  const duplicate = makeSnapshot({ sourceOverrides: { gmail: { sourceId: "moodle" } } });
  assertFailure(buildAcademicRefreshV1({ morningShadowReadModel: duplicate }), "unsupported_source_health_value");

  const unknownId = makeSnapshot();
  unknownId.sourceHealth.sources.gmail.sourceId = "outlook";
  assertFailure(buildAcademicRefreshV1({ morningShadowReadModel: unknownId }), "unsupported_source_health_value");

  const unknownStatus = makeSnapshot({ sourceOverrides: { calendar: { status: "mystery_status" } } });
  assertFailure(buildAcademicRefreshV1({ morningShadowReadModel: unknownStatus }), "unsupported_source_health_value");

  const unknownFreshness = makeSnapshot({ sourceOverrides: { calendar: { freshnessState: "mystery_freshness" } } });
  assertFailure(buildAcademicRefreshV1({ morningShadowReadModel: unknownFreshness }), "unsupported_source_health_value");

  const unknownLimitation = makeSnapshot({ sourceOverrides: { moodle: { limitations: ["unknown_reason_code"] } } });
  assertFailure(buildAcademicRefreshV1({ morningShadowReadModel: unknownLimitation }), "unsupported_source_health_value");
});

test("source-health mirror contradiction fails closed", () => {
  const snapshot = makeSnapshot();
  snapshot.morning.sourceHealth = {
    ...snapshot.morning.sourceHealth,
    calendar: {
      ...snapshot.morning.sourceHealth.calendar,
      lastVerifiedAtUnix: GENERATED_AT - 120,
      ageSeconds: 120,
    },
  };
  assertFailure(buildAcademicRefreshV1({ morningShadowReadModel: snapshot }), "inconsistent_snapshot");
});

test("complete, partial and insufficient coverage remain distinguishable without fabricated absence", () => {
  const complete = buildAcademicRefreshV1({ morningShadowReadModel: makeSnapshot() });
  const partial = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({ sourceOverrides: { calendar: unavailableSource(GENERATED_AT - 600) } }),
  });
  const insufficient = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      sourceOverrides: {
        moodle: { status: "uninitialized", freshnessState: "uninitialized" },
        calendar: { status: "not_connected", freshnessState: "uninitialized" },
        gmail: { status: "uninitialized", freshnessState: "uninitialized" },
      },
      schedule: null,
      urgentItems: [],
    }),
  });

  assert.equal(complete.coverage.state, "complete");
  assert.equal(partial.coverage.state, "partial");
  assert.equal(insufficient.coverage.state, "insufficient");
  assert.equal(insufficient.sources.every((source) => source.absenceClaimAllowed === false), true);
});

test("candidate item structural bound accepts 256 items and rejects 257 with bounded resource failure", () => {
  const atLimitItems = Array.from(
    { length: MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS.maxInputSectionItems },
    (_, index) => actionItem(index + 1),
  );
  const atLimit = buildAcademicRefreshV1({ morningShadowReadModel: makeSnapshot({ urgentItems: atLimitItems }) });
  assert.equal(atLimit.outcome, "success");

  const overflowItems = Array.from(
    { length: MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS.maxInputSectionItems + 1 },
    (_, index) => actionItem(index + 1),
  );
  const overflow = buildAcademicRefreshV1({ morningShadowReadModel: makeSnapshot({ urgentItems: overflowItems }) });
  assertFailure(overflow, "resource_limit_exceeded");
  assert.equal(Object.hasOwn(overflow, "delta"), false);
  assert.equal(Object.hasOwn(overflow, "coverage"), false);
});

test("UTF-8 byte bound is byte-accurate for multibyte text and fails one byte over", () => {
  const exact1024Bytes = "é".repeat(MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS.maxTextUtf8Bytes / 2);
  assert.equal(Buffer.byteLength(exact1024Bytes, "utf8"), MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS.maxTextUtf8Bytes);

  const atLimit = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({ urgentItems: [actionItem(1, { name: exact1024Bytes })] }),
  });
  assert.equal(atLimit.outcome, "success");

  const overflow = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({ urgentItems: [actionItem(1, { name: `${exact1024Bytes}x` })] }),
  });
  assertFailure(overflow, "resource_limit_exceeded");
  assert.equal(Object.hasOwn(overflow, "delta"), false);
});
