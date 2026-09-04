import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalCalendarReadModel } from "../src/academic/calendar-read-model.js";

function makeStore({ registryStatus = "verified", occurrenceStatus = "verified", verifiedAt = "2026-09-04T08:00:00.000Z", occurrences = [] } = {}) {
  return {
    getProjectionScope({ scope }) {
      const status = scope === "calendar_registry" ? registryStatus : occurrenceStatus;
      return status === "uninitialized"
        ? { status: "uninitialized", lastCompleteRunId: null, updatedAt: null }
        : { status, lastCompleteRunId: `run-${scope}`, updatedAt: verifiedAt };
    },
    getCheckpoint({ scope }) {
      const status = scope === "calendar_registry" ? registryStatus : occurrenceStatus;
      return status === "uninitialized" ? null : { cursor: {}, lastCompleteRunId: `run-${scope}`, updatedAt: verifiedAt };
    },
    getCurrentEntities({ scope, entityType }) {
      if (scope === "calendar_registry" && entityType === "calendar_source") {
        return [{ payload: { id: "primary", name: "Main", timeZone: "Europe/Vilnius" } }];
      }
      if (scope === "calendar_occurrences" && entityType === "calendar_occurrence") {
        return occurrences.map((payload) => ({ payload }));
      }
      return [];
    },
  };
}

function timedOccurrence(overrides = {}) {
  return {
    providerKey: "primary:event-1:single",
    calendarId: "primary",
    eventId: "event-1",
    summary: "Lecture",
    allDay: false,
    status: "confirmed",
    transparency: "opaque",
    selfResponseStatus: "accepted",
    startsUnix: 1_788_566_400,
    endsUnix: 1_788_570_000,
    ...overrides,
  };
}

test("verified calendar projections produce a fresh local schedule", () => {
  const model = buildLocalCalendarReadModel({
    store: makeStore({ occurrences: [timedOccurrence()] }),
    account: "student@example.com",
    nowUnix: 1_788_537_600,
    horizonDays: 14,
  });

  assert.equal(model.freshness.policyId, "calendar-v1");
  assert.equal(model.freshness.state, "fresh");
  assert.equal(model.calendars.length, 1);
  assert.equal(model.occurrences.length, 1);
  assert.equal(model.schedule.summary.timedVisible, 1);
  assert.deepEqual(model.limitations, []);
});

test("uninitialized occurrence projection never becomes verified empty schedule", () => {
  const model = buildLocalCalendarReadModel({
    store: makeStore({ occurrenceStatus: "uninitialized", occurrences: [] }),
    account: "student@example.com",
    nowUnix: 1_788_537_600,
  });

  assert.equal(model.freshness.state, "incomplete");
  assert.equal(model.schedule, null);
  assert.equal(model.limitations.some((item) => item.code === "calendar_projection_uninitialized"), true);
});

test("expired occurrence facts remain visible but carry an explicit limitation", () => {
  const model = buildLocalCalendarReadModel({
    store: makeStore({
      verifiedAt: "2026-09-04T06:00:00.000Z",
      occurrences: [timedOccurrence()],
    }),
    account: "student@example.com",
    nowUnix: 1_788_544_800,
  });

  assert.equal(model.freshness.sources.occurrences.state, "expired");
  assert.equal(model.freshness.state, "expired");
  assert.equal(model.schedule.summary.timedVisible, 1);
  assert.equal(model.limitations.some((item) => item.code === "calendar_freshness_expired"), true);
});

test("stale occurrence projection preserves last-known schedule without claiming freshness", () => {
  const model = buildLocalCalendarReadModel({
    store: makeStore({ occurrenceStatus: "stale", occurrences: [timedOccurrence()] }),
    account: "student@example.com",
    nowUnix: 1_788_537_600,
  });

  assert.equal(model.freshness.state, "stale");
  assert.equal(model.schedule.summary.timedVisible, 1);
  assert.equal(model.limitations.some((item) => item.code === "calendar_projection_stale"), true);
});
