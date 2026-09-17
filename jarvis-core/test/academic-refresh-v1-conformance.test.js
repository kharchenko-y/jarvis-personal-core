import assert from "node:assert/strict";
import test from "node:test";

import { buildAcademicRefreshV1 } from "../src/academic/academic-refresh.js";
import { MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS } from "../src/context/morning-brief-context-candidates.js";

const GENERATED_AT = 2_000_000_000;
const MOODLE_WITNESS = "R74-MOODLE-DELTA-WITNESS";
const CALENDAR_WITNESS = "R74-CALENDAR-RETAINED-WITNESS";
const TOKEN_SENTINEL = "R74-OAUTH-TOKEN-SECRET";
const ERROR_SENTINEL = "R74-RAW-PROVIDER-ERROR-SECRET";
const ACCOUNT_SENTINEL = "R74-ACCOUNT-IDENTIFIER-SECRET";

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
  topLevelOverrides = {},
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
    moodleAccount: `${ACCOUNT_SENTINEL}:moodle`,
    gmailAccount: `${ACCOUNT_SENTINEL}:gmail`,
    calendarAccount: `${ACCOUNT_SENTINEL}:calendar`,
    manualAccount: null,
    academic: {},
    gmail: {
      version: "gmail-readonly-read-model-v1",
      semanticContentAvailable: false,
      semanticRecognitionAuthorized: false,
      receiptCount: 7,
      currentPollMatchedMessages: 7,
      currentPollAcquiredMessages: 7,
      absenceClaimAllowed: false,
      externalWriteAuthorized: false,
      ...gmailOverrides,
    },
    calendar: {},
    manual: null,
    crossSourceAcademic: null,
    sourceHealth,
    morning,
    ...topLevelOverrides,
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

function measureStructure(value) {
  let visitedNodes = 0;
  let maxDepth = 0;
  let maxArrayLength = 0;
  let maxObjectKeys = 0;
  let maxStringUtf8Bytes = 0;
  let maxKeyUtf8Bytes = 0;
  const stack = [{ value, depth: 0 }];
  while (stack.length > 0) {
    const current = stack.pop();
    visitedNodes += 1;
    maxDepth = Math.max(maxDepth, current.depth);
    if (typeof current.value === "string") {
      maxStringUtf8Bytes = Math.max(maxStringUtf8Bytes, Buffer.byteLength(current.value, "utf8"));
      continue;
    }
    if (Array.isArray(current.value)) {
      maxArrayLength = Math.max(maxArrayLength, current.value.length);
      for (let index = current.value.length - 1; index >= 0; index -= 1) {
        stack.push({ value: current.value[index], depth: current.depth + 1 });
      }
      continue;
    }
    if (current.value && typeof current.value === "object") {
      const keys = Object.keys(current.value);
      maxObjectKeys = Math.max(maxObjectKeys, keys.length);
      for (const key of keys) {
        maxKeyUtf8Bytes = Math.max(maxKeyUtf8Bytes, Buffer.byteLength(key, "utf8"));
        stack.push({ value: current.value[key], depth: current.depth + 1 });
      }
    }
  }
  return {
    utf8Bytes: Buffer.byteLength(JSON.stringify(value), "utf8"),
    visitedNodes,
    maxDepth,
    maxArrayLength,
    maxObjectKeys,
    maxStringUtf8Bytes,
    maxKeyUtf8Bytes,
  };
}

test("complete three-source snapshot produces fixed public order and health-only Gmail marker", () => {
  const result = buildAcademicRefreshV1({ morningShadowReadModel: makeSnapshot() });

  assert.equal(result.outcome, "success");
  assert.equal(result.version, "academic-refresh-v1");
  assert.deepEqual(result.sourceSnapshot, {
    readModelVersion: "morning-shadow-read-model-v5",
    briefVersion: "morning-shadow-v5",
    sourceHealthVersion: "morning-source-health-v1",
  });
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

test("Moodle survives Calendar and Gmail refresh_unavailable without unavailable becoming empty or not_connected", () => {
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
    assert.equal(source.limitations.includes("current_refresh_unavailable"), true);
    assert.equal(Object.hasOwn(source, "empty"), false);
    assert.equal(Object.hasOwn(source, "noChanges"), false);
    assert.notEqual(source.status, "not_connected");
  }
});

test("retained stale Calendar remains distinguishable from a fresh current observation", () => {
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
  assert.equal(sourceById(fresh, "calendar").status, "fresh_verified");
  assert.equal(sourceById(stale, "calendar").status, "stale_verified");
  assert.equal(sourceById(stale, "calendar").freshnessState, "stale");
  assert.equal(sourceById(stale, "calendar").lastVerifiedAtUnix, GENERATED_AT - 90_000);
  assert.equal(JSON.stringify(stale.delta.calendar).includes(CALENDAR_WITNESS), true);
});

test("one Calendar failure cannot contaminate Moodle source state or Moodle delta", () => {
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

test("Gmail health counters cannot create semantic email, task, deadline or announcement facts", () => {
  const result = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      gmailOverrides: {
        receiptCount: 999,
        currentPollMatchedMessages: 999,
        currentPollAcquiredMessages: 999,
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
  assert.equal(Object.hasOwn(result.delta.gmail, "tasks"), false);
  assert.equal(Object.hasOwn(result.delta.gmail, "deadlines"), false);
  assert.equal(Object.hasOwn(result.delta.gmail, "announcements"), false);
  assert.equal(Object.hasOwn(result.delta.gmail, "messages"), false);
});

test("source, warning and delta order are deterministic and independent of source object insertion order", () => {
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
  const first = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({ sourceOverrides }),
  });
  const permuted = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      sourceOverrides,
      sourceOrder: ["manual", "calendar", "moodle", "gmail"],
    }),
  });

  assert.deepEqual(permuted, first);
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

test("public success envelope does not leak account identifiers, token sentinels or raw provider errors", () => {
  const result = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      gmailOverrides: {
        oauthToken: TOKEN_SENTINEL,
        rawProviderError: ERROR_SENTINEL,
      },
    }),
  });
  const serialized = JSON.stringify(result);

  assert.equal(result.outcome, "success");
  assert.equal(serialized.includes(ACCOUNT_SENTINEL), false);
  assert.equal(serialized.includes(TOKEN_SENTINEL), false);
  assert.equal(serialized.includes(ERROR_SENTINEL), false);
});

test("unknown source limitation fails closed without echoing hostile raw error detail", () => {
  const snapshot = makeSnapshot({
    sourceOverrides: {
      gmail: {
        limitations: ["unknown_but_identifier_shaped_reason"],
        rawProviderError: ERROR_SENTINEL,
      },
    },
  });
  const result = buildAcademicRefreshV1({ morningShadowReadModel: snapshot });

  assertFailure(result, "unsupported_source_health_value");
  assert.equal(JSON.stringify(result).includes(ERROR_SENTINEL), false);
  assert.equal(Object.hasOwn(result, "delta"), false);
  assert.equal(Object.hasOwn(result, "coverage"), false);
});

test("duplicate and unknown source identities fail the whole operation closed", () => {
  const duplicate = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      sourceOverrides: { gmail: { sourceId: "moodle" } },
    }),
  });
  assertFailure(duplicate, "unsupported_source_health_value");

  const unknown = makeSnapshot();
  unknown.sourceHealth.sources.gmail.sourceId = "outlook";
  assertFailure(buildAcademicRefreshV1({ morningShadowReadModel: unknown }), "unsupported_source_health_value");
});

test("unknown source status fails closed rather than becoming unknown, empty or partial-clean", () => {
  const result = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      sourceOverrides: { calendar: { status: "mystery_status" } },
    }),
  });

  assertFailure(result, "unsupported_source_health_value");
});

test("all not-connected or uninitialized required sources are insufficient without claiming absence", () => {
  const result = buildAcademicRefreshV1({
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

  assert.equal(result.outcome, "success");
  assert.equal(result.coverage.state, "insufficient");
  assert.equal(result.sources.every((source) => source.absenceClaimAllowed === false), true);
});

test("canonical item/structural boundary accepts 256 input items but rejects 257 without fabricated absence", () => {
  const atLimitItems = Array.from(
    { length: MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS.maxInputSectionItems },
    (_, index) => actionItem(index + 1),
  );
  const atLimit = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({ urgentItems: atLimitItems }),
  });
  assert.equal(atLimit.outcome, "success");

  const structure = measureStructure(atLimit);
  assert.equal(structure.utf8Bytes <= 131_072, true);
  assert.equal(structure.maxDepth <= 16, true);
  assert.equal(structure.maxArrayLength <= 256, true);
  assert.equal(structure.maxObjectKeys <= 32, true);
  assert.equal(structure.maxStringUtf8Bytes <= 1_024, true);
  assert.equal(structure.maxKeyUtf8Bytes <= 256, true);
  assert.equal(structure.visitedNodes <= 16_384, true);

  const overflowItems = Array.from(
    { length: MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS.maxInputSectionItems + 1 },
    (_, index) => actionItem(index + 1),
  );
  const overflow = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({ urgentItems: overflowItems }),
  });
  assertFailure(overflow, "canonical_delta_rejected");
  assert.equal(Object.hasOwn(overflow, "delta"), false);
  assert.equal(Object.hasOwn(overflow, "coverage"), false);
});

test("canonical UTF-8 text boundary accepts 1024 bytes and rejects one byte over", () => {
  const atLimit = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      urgentItems: [actionItem(1, { name: "x".repeat(MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS.maxTextUtf8Bytes) })],
    }),
  });
  assert.equal(atLimit.outcome, "success");

  const overflow = buildAcademicRefreshV1({
    morningShadowReadModel: makeSnapshot({
      urgentItems: [actionItem(1, { name: "x".repeat(MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS.maxTextUtf8Bytes + 1) })],
    }),
  });
  assertFailure(overflow, "canonical_delta_rejected");
});

test("repeated build over the same admitted snapshot is deeply deterministic", () => {
  const snapshot = makeSnapshot({
    sourceOverrides: { calendar: unavailableSource(GENERATED_AT - 600) },
  });
  const first = buildAcademicRefreshV1({ morningShadowReadModel: snapshot });
  const second = buildAcademicRefreshV1({ morningShadowReadModel: snapshot });

  assert.deepEqual(second, first);
  assert.equal(JSON.stringify(second), JSON.stringify(first));
});
