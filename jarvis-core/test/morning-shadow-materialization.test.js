import assert from "node:assert/strict";
import test from "node:test";
import {
  MORNING_SHADOW_MATERIALIZATION_FAILURE_VERSION,
  MORNING_SHADOW_MATERIALIZATION_RESOURCE_DOMAIN,
  MorningShadowMaterializationError,
  assertCrossSourceCandidateFactKeyTotals,
  assertTimedCalendarConflictBounds,
  buildBoundedLocalMorningShadowReadModel,
} from "../src/academic/morning-shadow-materialization.js";

const NOW = 1_800_000_000;

test("bounded orchestrator preserves canonical v5 result on admitted empty Moodle scope", () => {
  let call = null;
  const boundedStore = fakeBoundedStore();
  const store = {
    createBoundedMorningReadSession(args) { call = args; return boundedStore; },
  };
  const result = buildBoundedLocalMorningShadowReadModel({ store, moodleAccount: "moodle-test", nowUnix: NOW });
  assert.equal(result.version, "morning-shadow-read-model-v5");
  assert.ok(call);
  const assignments = call.plan.currentEntities.find((item) => item.scope === "active_assignments");
  assert.deepEqual(assignments, {
    sourceType: "vu_moodle", sourceAccount: "moodle-test", scope: "active_assignments",
    entityType: "academic_assignment", maxRows: 512,
  });
  assert.equal(call.limits.maxCurrentEntityReadUtf8Bytes, 16_777_216);
  assert.equal(call.limits.json.maxVisitedNodes, 4_096);
});

test("Calendar schedule partition accepts exactly 256 overlaps and fails on 257 before conflict materialization", () => {
  assert.equal(assertTimedCalendarConflictBounds({ occurrences: starOverlaps(256, "schedule"), nowUnix: NOW }), true);
  const error = capture(() => assertTimedCalendarConflictBounds({ occurrences: starOverlaps(257, "schedule"), nowUnix: NOW }));
  assertMaterializationFailure(error, "morning_calendar_conflict_limit_exceeded", 256, 257);
  assert.equal(error.failure.scope, "calendar_schedule");
});

test("Calendar reference partition has the same exact 256/257 guard", () => {
  assert.equal(assertTimedCalendarConflictBounds({ occurrences: starOverlaps(256, "reference"), nowUnix: NOW }), true);
  const error = capture(() => assertTimedCalendarConflictBounds({ occurrences: starOverlaps(257, "reference"), nowUnix: NOW }));
  assertMaterializationFailure(error, "morning_calendar_conflict_limit_exceeded", 256, 257);
  assert.equal(error.failure.scope, "calendar_reference_schedule");
});

test("cross-source Calendar unresolved refs accept 2048 and fail whole operation at 2049", () => {
  assert.equal(assertCrossSourceCandidateFactKeyTotals({ calendarUnresolved: 2_048, derivedChange: 0 }), true);
  const error = capture(() => assertCrossSourceCandidateFactKeyTotals({ calendarUnresolved: 2_049, derivedChange: 0 }));
  assertMaterializationFailure(error, "morning_cross_source_ref_limit_exceeded", 2_048, 2_049);
});

test("cross-source derived-change refs accept 2048 and fail whole operation at 2049", () => {
  assert.equal(assertCrossSourceCandidateFactKeyTotals({ calendarUnresolved: 0, derivedChange: 2_048 }), true);
  const error = capture(() => assertCrossSourceCandidateFactKeyTotals({ calendarUnresolved: 0, derivedChange: 2_049 }));
  assertMaterializationFailure(error, "morning_cross_source_ref_limit_exceeded", 2_048, 2_049);
});

test("bounded failure envelope is closed, <=1024 bytes, flat, and never echoes rejected account content", () => {
  const secret = "DO_NOT_ECHO_SECRET_";
  const oversizedAccount = secret.repeat(40);
  let sessionCalled = false;
  const error = capture(() => buildBoundedLocalMorningShadowReadModel({
    store: { createBoundedMorningReadSession() { sessionCalled = true; throw new Error("must not execute"); } },
    moodleAccount: oversizedAccount,
    nowUnix: NOW,
  }));
  assert.equal(sessionCalled, false);
  assertMaterializationFailure(error, "morning_input_out_of_bounds", 256, 257);
  const encoded = JSON.stringify(error.failure);
  assert.equal(encoded.includes(secret), false);
  assert.ok(Buffer.byteLength(encoded, "utf8") <= 1_024);
  assert.equal(Object.keys(error.failure).length, 9);
  assert.equal(Object.values(error.failure).some(Array.isArray), false);
  assert.equal(Object.values(error.failure).some((value) => value && typeof value === "object"), false);
  for (const value of Object.values(error.failure)) {
    if (typeof value === "string") assert.ok(Buffer.byteLength(value, "utf8") <= 96);
  }
});

function fakeBoundedStore() {
  return {
    databaseReadOnly: true,
    getProjectionScope() { return { status: "uninitialized", lastCompleteRunId: null, updatedAt: null }; },
    getCheckpoint() { return null; },
    getCurrentEntities() { return []; },
    getLatestRunForScope() { return null; },
  };
}

function starOverlaps(conflicts, role) {
  const base = NOW + 60;
  const shorts = Array.from({ length: conflicts }, (_, index) => ({
    providerKey: `${role}-short-${index}`, calendarRole: role, status: "confirmed", allDay: false,
    startsUnix: base + 2 + index * 2, endsUnix: base + 3 + index * 2,
    calendarBlocksTime: true, selfResponseStatus: "accepted", transparency: "opaque",
  }));
  return [{
    providerKey: `${role}-long`, calendarRole: role, status: "confirmed", allDay: false,
    startsUnix: base, endsUnix: base + conflicts * 2 + 4,
    calendarBlocksTime: true, selfResponseStatus: "accepted", transparency: "opaque",
  }, ...shorts];
}

function capture(fn) {
  try { fn(); assert.fail("expected bounded Morning materialization failure"); }
  catch (error) { if (error?.code === "ERR_ASSERTION") throw error; return error; }
}
function assertMaterializationFailure(error, code, limit, observedLowerBound) {
  assert.ok(error instanceof MorningShadowMaterializationError);
  assert.equal(error.failure.version, MORNING_SHADOW_MATERIALIZATION_FAILURE_VERSION);
  assert.equal(error.failure.code, code);
  assert.equal(error.failure.limit, limit);
  assert.equal(error.failure.observedLowerBound, observedLowerBound);
  assert.ok(Buffer.byteLength(JSON.stringify(error.failure), "utf8") <= MORNING_SHADOW_MATERIALIZATION_RESOURCE_DOMAIN.maxFailureCanonicalUtf8Bytes);
}
