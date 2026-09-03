import assert from "node:assert/strict";
import test from "node:test";
import { buildAcademicMorningShadowBrief } from "../src/academic/morning-shadow-brief.js";
import { renderAcademicMorningShadowText } from "../src/academic/morning-shadow-text.js";

function academicBrief() {
  return {
    generatedAtUnix: Math.floor(Date.parse("2026-09-04T04:00:00Z") / 1000),
    horizonDays: 14,
    freshness: "fresh",
    freshnessPolicyId: "academic-v1",
    summary: { activeCourses: 7, actionRequired: 35, studentComplete: 0 },
    attention: {
      overdueAssignments: 0,
      assignmentsDueWithin24Hours: 0,
      quizzesClosingWithin24Hours: 0,
      undatedActions: 2,
      sourceConflicts: 0,
      announcementsWithin24Hours: 0,
    },
    nextItems: [{
      kind: "assignment",
      id: 10,
      courseName: "Course",
      name: "Assignment",
      timing: "upcoming",
      timestampUnix: Math.floor(Date.parse("2026-09-10T04:00:00Z") / 1000),
    }],
    undatedActions: [],
    recentAnnouncements: [],
    sourceConflicts: [],
    activityCompletion: null,
    courseUpdates: null,
    limitations: [],
  };
}

function calendarSchedule() {
  const firstStart = Math.floor(Date.parse("2026-09-04T07:00:00Z") / 1000);
  const secondStart = Math.floor(Date.parse("2026-09-04T07:30:00Z") / 1000);
  return {
    summary: {
      timedVisible: 2,
      allDayVisible: 1,
      timedConflicts: 1,
    },
    timed: [
      {
        providerKey: "cal:a",
        summary: "Lecture",
        location: "Room 201",
        startsUnix: firstStart,
        endsUnix: firstStart + 3_600,
        selfResponseStatus: "accepted",
      },
      {
        providerKey: "cal:b",
        summary: "Meeting",
        startsUnix: secondStart,
        endsUnix: secondStart + 3_600,
      },
    ],
    allDay: [{
      providerKey: "cal:all",
      summary: "University day",
      startDate: "2026-09-04",
      endDateExclusive: "2026-09-05",
    }],
    conflicts: [{
      overlapStartUnix: secondStart,
      overlapEndUnix: firstStart + 3_600,
      left: { summary: "Lecture" },
      right: { summary: "Meeting" },
    }],
  };
}

test("calendar schedule does not change academic action count or action queue", () => {
  const model = buildAcademicMorningShadowBrief({
    academicBrief: academicBrief(),
    calendarSchedule: calendarSchedule(),
  });

  assert.equal(model.summary.actionRequired, 35);
  assert.deepEqual(model.nextActions.map((item) => item.id), [10]);
  assert.equal(model.summary.calendarTimedVisible, 2);
  assert.equal(model.summary.calendarAllDayVisible, 1);
  assert.equal(model.summary.calendarTimedConflicts, 1);
  assert.equal(model.schedule.timed.length, 2);
  assert.equal(model.schedule.conflicts.length, 1);
});

test("human morning shadow renders schedule, all-day and conflicts before actions", () => {
  const model = buildAcademicMorningShadowBrief({
    academicBrief: academicBrief(),
    calendarSchedule: calendarSchedule(),
  });
  const text = renderAcademicMorningShadowText(model, {
    locale: "en-GB",
    timeZone: "Europe/Vilnius",
  });

  assert.match(text, /Schedule:/);
  assert.match(text, /Lecture/);
  assert.match(text, /Room 201/);
  assert.match(text, /All-day:/);
  assert.match(text, /University day/);
  assert.match(text, /Calendar conflicts:/);
  assert.match(text, /Lecture ↔ Meeting/);
  assert.equal(text.indexOf("Schedule:") < text.indexOf("Next actions:"), true);
  assert.match(text, /Work: 35 action-required/);
});

test("calendar display limit does not undercount total calendar occurrences", () => {
  const schedule = calendarSchedule();
  schedule.summary.timedVisible = 9;
  const model = buildAcademicMorningShadowBrief({
    academicBrief: academicBrief(),
    calendarSchedule: schedule,
    maxCalendarItems: 1,
  });

  assert.equal(model.schedule.timed.length, 1);
  assert.equal(model.schedule.totalTimed, 9);
  assert.equal(model.summary.calendarTimedVisible, 9);
});
