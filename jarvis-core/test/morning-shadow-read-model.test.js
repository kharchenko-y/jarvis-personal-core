import assert from "node:assert/strict";
import test from "node:test";
import { buildLocalMorningShadowReadModel } from "../src/academic/morning-shadow-read-model.js";

const nowUnix = 2_000_000_000;
const freshIso = new Date((nowUnix - 60) * 1000).toISOString();

function storeFixture() {
  const academicPayloads = {
    academic_course: [{ id: 1, name: "Course", endUnix: null }],
    academic_assignment: [{ id: 10, courseId: 1, courseName: "Course", name: "Task", dueUnix: nowUnix + 86_400 }],
    academic_submission_state: [{ assignmentId: 10, completionState: "not_submitted", providerStatus: "new" }],
    academic_quiz: [],
    academic_activity_completion: [],
    academic_announcement: [],
    academic_course_update: [],
    academic_course_update_gap: [],
    source_capability_snapshot: [{
      capabilities: {
        courses: { status: "available", missing_functions: [] },
        assignments: { status: "available", missing_functions: [] },
        assignment_status: { status: "available", missing_functions: [] },
        quizzes: { status: "available", missing_functions: [] },
        grades: { status: "available", missing_functions: [] },
        activity_completion: { status: "available", missing_functions: [] },
        announcements: { status: "available", missing_functions: [] },
        course_updates: { status: "available", missing_functions: [] },
        upcoming: { status: "unavailable", missing_functions: ["core_calendar_get_calendar_upcoming"] },
      },
    }],
  };
  const calendars = [
    { id: "primary", name: "Main", primary: true, timeZone: "Europe/Vilnius" },
    { id: "deadlines", name: "VU Moodle Deadlines", primary: false, timeZone: "Europe/Vilnius" },
  ];
  const occurrences = [
    {
      providerKey: "primary:lecture:single",
      calendarId: "primary",
      calendarName: "Main",
      eventId: "lecture",
      summary: "Lecture",
      status: "confirmed",
      transparency: "opaque",
      selfResponseStatus: "accepted",
      allDay: false,
      pointInTime: false,
      startsUnix: nowUnix + 3_600,
      endsUnix: nowUnix + 7_200,
    },
    {
      providerKey: "deadlines:point:single",
      calendarId: "deadlines",
      calendarName: "VU Moodle Deadlines",
      eventId: "point",
      summary: "Participation",
      status: "confirmed",
      transparency: "opaque",
      selfResponseStatus: null,
      allDay: false,
      pointInTime: true,
      startsUnix: nowUnix + 10_800,
      endsUnix: nowUnix + 10_800,
    },
  ];
  const manualCommitments = [{
    id: "resit-atds",
    title: "ATDS resit",
    domain: "academic",
    kind: "resit",
    obligation: "required",
    status: "active",
    courseName: "ATDS",
    location: null,
    sourceLabel: "user confirmed",
    confirmedAtUnix: nowUnix - 86_400,
    allDay: false,
    pointInTime: false,
    startsUnix: nowUnix + 7 * 86_400,
    endsUnix: nowUnix + 7 * 86_400 + 5_400,
    startDate: null,
    endDateExclusive: null,
  }];
  const gmailHealth = {
    state: "healthy",
    checkedAtUnix: nowUnix - 30,
    lastSuccessfulPollUnix: nowUnix - 60,
    forwardingState: "unknown",
    zeroMatchingMessages: false,
    scopeComplete: true,
    matchedMessages: 2,
    acquiredMessages: 2,
    duplicateProviderIds: 0,
    coverageClaim: "gmail_query_scope_only",
  };

  return {
    getProjectionScope({ sourceType }) {
      return { status: "verified", updatedAt: freshIso, sourceType };
    },
    getCheckpoint() {
      return { updatedAt: freshIso };
    },
    getCurrentEntities({ sourceType, entityType }) {
      let values = [];
      if (sourceType === "vu_moodle") values = academicPayloads[entityType] || [];
      if (sourceType === "google_calendar" && entityType === "calendar_source") values = calendars;
      if (sourceType === "google_calendar" && entityType === "calendar_occurrence") values = occurrences;
      if (sourceType === "manual_academic" && entityType === "manual_commitment") values = manualCommitments;
      if (sourceType === "gmail" && entityType === "gmail_acquisition_health") values = [gmailHealth];
      if (sourceType === "gmail" && entityType === "gmail_delivery_receipt") values = [
        { receivedUnix: nowUnix - 300, privateBody: "must-never-be-exposed" },
        { receivedUnix: nowUnix - 600, privateBody: "must-never-be-exposed-2" },
      ];
      return values.map((payload, index) => ({ entityKey: String(index + 1), payload, evidence: {} }));
    },
    getLatestRunForScope({ scope }) {
      if (scope === "active_grade_items") {
        return { id: "grade-denied", status: "failed", startedAt: freshIso, finishedAt: freshIso, errorCode: "nopermissions" };
      }
      return { id: `verified-${scope}`, status: "verified", startedAt: freshIso, finishedAt: freshIso, errorCode: null };
    },
  };
}

test("cross-source morning model keeps source semantics independent and exposes bounded health", () => {
  const model = buildLocalMorningShadowReadModel({
    store: storeFixture(),
    moodleAccount: "emokymai.vu.lt",
    calendarAccount: "default",
    manualAccount: "instance",
    nowUnix,
    horizonDays: 14,
  });

  assert.equal(model.version, "morning-shadow-read-model-v5");
  assert.equal(model.morning.version, "morning-shadow-v5");
  assert.equal(model.academic.brief.summary.actionRequired, 1);
  assert.equal(model.calendar.freshness.state, "fresh");
  assert.equal(model.manual.status, "verified");
  assert.equal(model.morning.summary.actionRequired, 1);
  assert.equal(model.morning.schedule.totalTimed, 1);
  assert.equal(model.morning.schedule.timed[0].eventId, "lecture");
  assert.equal(model.morning.referenceSchedule.totalTimed, 1);
  assert.equal(model.morning.referenceSchedule.timed[0].eventId, "point");
  assert.equal(model.morning.referenceSchedule.timed[0].calendarRole, "reference");
  assert.equal(model.morning.calendarRolePolicyId, "calendar-role-v1");
  assert.equal(model.morning.summary.manualRequired, 1);
  assert.deepEqual(model.morning.manualCommitments.required.map((item) => item.id), ["resit-atds"]);
  assert.equal(model.crossSourceAcademic.version, "calendar-academic-correlation-v1");
  assert.equal(model.crossSourceAcademic.summary.knownFacts, 2);
  assert.equal(model.crossSourceAcademic.summary.linkedOccurrences, 0);
  assert.equal(model.morning.crossSourceAcademic.summary.unlinkedOccurrences, 2);
  assert.equal(model.morning.summary.crossSourceConflicts, 0);
  assert.equal(model.morning.summary.crossSourceUnresolved, 2);
  assert.deepEqual(model.morning.crossSourceAcademic.unresolvedReasons, { no_exact_title_match: 2 });
  assert.equal(model.morning.crossSourceAcademic.autoResolveAuthorized, false);
  assert.equal(model.morning.crossSourceAcademic.externalWriteAuthorized, false);
  assert.equal(model.sourceHealth.overallHealth, "degraded");
  assert.equal(model.morning.overallHealth, "degraded");
  assert.equal(model.morning.sourceHealth.moodle.status, "fresh_verified");
  assert.ok(model.morning.sourceHealth.moodle.limitations.length > 0);
  assert.equal(model.morning.sourceHealth.calendar.status, "fresh_verified");
  assert.equal(model.morning.sourceHealth.manual.status, "fresh_verified");
  assert.equal(model.morning.sourceHealth.gmail.status, "not_connected");
  assert.equal(model.morning.sourceHealth.moodle.lastVerifiedAtUnix, nowUnix - 60);
  assert.equal(model.morning.sourceHealth.moodle.absenceClaimAllowed, false);
});

test("verified Gmail World State enters Morning Shadow as health only, never semantic actions", () => {
  const model = buildLocalMorningShadowReadModel({
    store: storeFixture(),
    moodleAccount: "emokymai.vu.lt",
    gmailAccount: "default",
    calendarAccount: null,
    manualAccount: null,
    nowUnix,
  });

  assert.equal(model.gmail.version, "gmail-readonly-read-model-v1");
  assert.equal(model.gmail.receiptCount, 2);
  assert.equal(model.gmail.freshness.state, "fresh");
  assert.equal(model.gmail.semanticContentAvailable, false);
  assert.equal(model.gmail.semanticRecognitionAuthorized, false);
  assert.equal(model.gmail.absenceClaimAllowed, false);
  assert.equal(model.gmail.teamsAbsenceClaimAllowed, false);
  assert.equal(model.morning.sourceHealth.gmail.status, "fresh_verified");
  assert.equal(model.morning.sourceHealth.gmail.coverageClaim, "gmail_query_scope_only");
  assert.equal(model.morning.sourceHealth.gmail.absenceClaimAllowed, false);
  assert.equal(model.morning.sourceHealth.gmail.teamsAbsenceClaimAllowed, false);
  assert.equal(model.morning.summary.actionRequired, 1);
  assert.equal(model.morning.announcements.length, 0);
  assert.equal(JSON.stringify(model).includes("must-never-be-exposed"), false);
});

test("optional sources may be omitted without fabricating empty verified state", () => {
  const model = buildLocalMorningShadowReadModel({
    store: storeFixture(),
    moodleAccount: "emokymai.vu.lt",
    gmailAccount: null,
    calendarAccount: null,
    manualAccount: null,
    nowUnix,
  });

  assert.equal(model.gmail, null);
  assert.equal(model.calendar, null);
  assert.equal(model.manual, null);
  assert.equal(model.crossSourceAcademic, null);
  assert.equal(model.morning.schedule, null);
  assert.equal(model.morning.referenceSchedule, null);
  assert.equal(model.morning.manualCommitments, null);
  assert.equal(model.morning.crossSourceAcademic, null);
  assert.equal(model.morning.calendarHealth, "not_connected");
  assert.equal(model.morning.manualHealth, "not_connected");
  assert.equal(model.morning.sourceHealth.calendar.status, "not_connected");
  assert.equal(model.morning.sourceHealth.manual.status, "not_connected");
  assert.equal(model.morning.sourceHealth.gmail.status, "not_connected");
  assert.equal(model.morning.summary.actionRequired, 1);
  assert.equal(model.morning.summary.crossSourceConflicts, null);
});
