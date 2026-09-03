import assert from "node:assert/strict";
import test from "node:test";
import { buildAcademicMorningShadowBrief } from "../src/academic/morning-shadow-brief.js";

function academicBrief(overrides = {}) {
  return {
    generatedAtUnix: 2_000_000_000,
    horizonDays: 14,
    freshness: "fresh",
    freshnessPolicyId: "academic-v1",
    summary: {
      activeCourses: 7,
      actionRequired: 35,
      studentComplete: 0,
    },
    attention: {
      overdueAssignments: 0,
      assignmentsDueWithin24Hours: 0,
      quizzesClosingWithin24Hours: 0,
      undatedActions: 2,
      sourceConflicts: 1,
      announcementsWithin24Hours: 0,
    },
    nextItems: [{ kind: "assignment", id: 1, name: "Dated", timing: "upcoming", timestampUnix: 2_000_100_000 }],
    undatedActions: [
      { kind: "assignment", id: 2, name: "Undated A", timing: "no_due_date", timestampUnix: null },
      { kind: "assignment", id: 3, name: "Undated B", timing: "no_due_date", timestampUnix: null },
    ],
    recentAnnouncements: [],
    sourceConflicts: [{ assignmentId: 30, courseName: "Course", name: "Conflict" }],
    activityCompletion: {
      totalTracked: 32,
      incomplete: 32,
      complete: 0,
      passed: 0,
      failed: 0,
    },
    courseUpdates: {
      total: 111,
      coursesWithUpdates: 3,
      providerTimed: 27,
      within24Hours: 3,
      untimedSignals: 84,
      coverageGaps: 6,
    },
    limitations: [{ source: "grades", code: "runtime_capability_denied", message: "Grades unavailable." }],
    ...overrides,
  };
}

test("morning shadow selects at most three next actions without changing total work", () => {
  const model = buildAcademicMorningShadowBrief({ academicBrief: academicBrief() });

  assert.equal(model.version, "morning-shadow-v1");
  assert.equal(model.summary.actionRequired, 35);
  assert.deepEqual(model.nextActions.map((item) => item.id), [1, 2, 3]);
  assert.equal(model.nextActions[0].sourceQueue, "dated");
  assert.equal(model.nextActions[1].sourceQueue, "undated");
  assert.equal(model.health, "limited");
});

test("urgent queue is derived only from urgent timed states", () => {
  const model = buildAcademicMorningShadowBrief({
    academicBrief: academicBrief({
      nextItems: [
        { kind: "assignment", id: 1, timing: "overdue_open", timestampUnix: 10 },
        { kind: "assignment", id: 2, timing: "due_within_24h", timestampUnix: 20 },
        { kind: "quiz", id: 3, timing: "closing_within_24h", timestampUnix: 30 },
        { kind: "assignment", id: 4, timing: "upcoming", timestampUnix: 40 },
      ],
      undatedActions: [],
    }),
    maxActions: 3,
  });

  assert.deepEqual(model.urgentItems.map((item) => item.id), [1, 2, 3]);
  assert.deepEqual(model.nextActions.map((item) => item.id), [1, 2, 3]);
});

test("expired and stale workload freshness produce distinct health states", () => {
  const expired = buildAcademicMorningShadowBrief({
    academicBrief: academicBrief({ freshness: "expired", limitations: [] }),
  });
  const stale = buildAcademicMorningShadowBrief({
    academicBrief: academicBrief({ freshness: "stale", limitations: [] }),
  });

  assert.equal(expired.health, "refresh_recommended");
  assert.equal(stale.health, "degraded");
});

test("announcement display limit never changes underlying announcement summary", () => {
  const model = buildAcademicMorningShadowBrief({
    academicBrief: academicBrief({
      summary: { activeCourses: 7, actionRequired: 35, studentComplete: 0 },
      recentAnnouncements: [
        { id: 1, title: "A" },
        { id: 2, title: "B" },
        { id: 3, title: "C" },
      ],
    }),
    maxAnnouncements: 1,
  });

  assert.equal(model.announcements.length, 1);
  assert.equal(model.summary.actionRequired, 35);
});
