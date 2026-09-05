export function buildAcademicMorningShadowBrief({
  academicBrief,
  calendarSchedule = null,
  calendarReferenceSchedule = null,
  calendarFreshness = null,
  calendarLimitations = [],
  calendarRolePolicyId = null,
  calendarRoles = [],
  manualCommitmentView = null,
  sourceHealth = null,
  maxActions = 3,
  maxAnnouncements = 3,
  maxCalendarItems = 6,
  maxManualItems = 8,
} = {}) {
  if (!academicBrief || typeof academicBrief !== "object") throw new TypeError("academicBrief is required");
  if (!Number.isInteger(maxActions) || maxActions < 1 || maxActions > 10) throw new RangeError("maxActions must be between 1 and 10");
  if (!Number.isInteger(maxAnnouncements) || maxAnnouncements < 0 || maxAnnouncements > 10) throw new RangeError("maxAnnouncements must be between 0 and 10");
  if (!Number.isInteger(maxCalendarItems) || maxCalendarItems < 0 || maxCalendarItems > 20) throw new RangeError("maxCalendarItems must be between 0 and 20");
  if (!Number.isInteger(maxManualItems) || maxManualItems < 0 || maxManualItems > 20) throw new RangeError("maxManualItems must be between 0 and 20");
  if (calendarSchedule !== null && typeof calendarSchedule !== "object") throw new TypeError("calendarSchedule must be an object or null");
  if (calendarReferenceSchedule !== null && typeof calendarReferenceSchedule !== "object") throw new TypeError("calendarReferenceSchedule must be an object or null");
  if (calendarFreshness !== null && typeof calendarFreshness !== "object") throw new TypeError("calendarFreshness must be an object or null");
  if (!Array.isArray(calendarLimitations)) throw new TypeError("calendarLimitations must be an array");
  if (!Array.isArray(calendarRoles)) throw new TypeError("calendarRoles must be an array");
  if (manualCommitmentView !== null && typeof manualCommitmentView !== "object") throw new TypeError("manualCommitmentView must be an object or null");
  if (sourceHealth !== null && typeof sourceHealth !== "object") throw new TypeError("sourceHealth must be an object or null");

  const dated = (academicBrief.nextItems || []).map((item) => ({ ...item, sourceQueue: "dated" }));
  const undated = (academicBrief.undatedActions || []).map((item) => ({ ...item, sourceQueue: "undated" }));
  const nextActions = [...dated, ...undated].slice(0, maxActions);
  const urgent = dated.filter((item) => [
    "overdue_open",
    "due_within_24h",
    "closing_within_24h",
  ].includes(item.timing));

  const academicHealth = deriveAcademicHealth(academicBrief);
  const calendarHealth = deriveCalendarHealth(calendarFreshness, calendarLimitations);
  const manualHealth = deriveManualHealth(manualCommitmentView);
  const limitations = [
    ...(academicBrief.limitations || []),
    ...calendarLimitations,
    ...(manualCommitmentView?.limitations || []),
  ];
  const announcements = (academicBrief.recentAnnouncements || []).slice(0, maxAnnouncements);
  const conflicts = [...(academicBrief.sourceConflicts || [])];
  const schedule = compactSchedule(calendarSchedule, maxCalendarItems);
  const referenceSchedule = compactSchedule(calendarReferenceSchedule, maxCalendarItems);
  const manualCommitments = compactManualCommitments(manualCommitmentView, maxManualItems);

  return Object.freeze({
    version: "morning-shadow-v4",
    generatedAtUnix: academicBrief.generatedAtUnix,
    horizonDays: academicBrief.horizonDays,
    freshness: academicBrief.freshness,
    freshnessPolicyId: academicBrief.freshnessPolicyId || null,
    health: academicHealth,
    academicHealth,
    calendarHealth,
    manualHealth,
    overallHealth: sourceHealth?.overallHealth || null,
    sourceHealth: sourceHealth?.sources || null,
    sourceHealthVersion: sourceHealth?.version || null,
    calendarFreshness: compactCalendarFreshness(calendarFreshness),
    calendarRolePolicyId: calendarRolePolicyId || null,
    calendarRoles: Object.freeze([...calendarRoles]),
    manualCommitments,
    summary: Object.freeze({
      activeCourses: academicBrief.summary?.activeCourses ?? 0,
      actionRequired: academicBrief.summary?.actionRequired ?? 0,
      studentComplete: academicBrief.summary?.studentComplete ?? 0,
      overdue: academicBrief.attention?.overdueAssignments ?? 0,
      dueWithin24Hours: academicBrief.attention?.assignmentsDueWithin24Hours ?? 0,
      quizClosingWithin24Hours: academicBrief.attention?.quizzesClosingWithin24Hours ?? 0,
      undatedActions: academicBrief.attention?.undatedActions ?? 0,
      sourceConflicts: academicBrief.attention?.sourceConflicts ?? conflicts.length,
      announcementsWithin24Hours: academicBrief.attention?.announcementsWithin24Hours ?? 0,
      calendarTimedVisible: calendarSchedule?.summary?.timedVisible ?? null,
      calendarAllDayVisible: calendarSchedule?.summary?.allDayVisible ?? null,
      calendarTimedConflicts: calendarSchedule?.summary?.timedConflicts ?? null,
      calendarReferenceTimedVisible: calendarReferenceSchedule?.summary?.timedVisible ?? null,
      calendarReferenceAllDayVisible: calendarReferenceSchedule?.summary?.allDayVisible ?? null,
      manualRequired: manualCommitments?.totalRequired ?? null,
      manualOptional: manualCommitments?.totalOptional ?? null,
      manualUnknownObligation: manualCommitments?.totalUnknownObligation ?? null,
    }),
    schedule,
    referenceSchedule,
    nextActions: Object.freeze(nextActions),
    urgentItems: Object.freeze(urgent),
    announcements: Object.freeze(announcements),
    sourceConflicts: Object.freeze(conflicts),
    signals: Object.freeze({
      activityCompletion: compactCompletion(academicBrief.activityCompletion),
      courseUpdates: compactCourseUpdates(academicBrief.courseUpdates),
    }),
    limitations: Object.freeze(limitations),
  });
}

function deriveAcademicHealth(brief) {
  if (brief.freshness === "stale" || brief.freshness === "incomplete") return "degraded";
  if (brief.freshness === "expired") return "refresh_recommended";
  if ((brief.limitations || []).some((item) => item.code === "projection_stale" || item.code === "projection_uninitialized")) {
    return "degraded";
  }
  if ((brief.limitations || []).length > 0) return "limited";
  return "healthy";
}

function deriveCalendarHealth(freshness, limitations) {
  if (!freshness) return "not_connected";
  if (["stale", "incomplete"].includes(freshness.state)) return "degraded";
  if (freshness.state === "expired") return "refresh_recommended";
  if (freshness.state !== "fresh") return "limited";
  if ((limitations || []).length > 0) return "limited";
  return "healthy";
}

function deriveManualHealth(view) {
  if (!view) return "not_connected";
  if (view.status === "stale") return "degraded";
  if (view.status === "uninitialized") return "not_initialized";
  if (view.status !== "verified") return "limited";
  if ((view.limitations || []).length > 0) return "limited";
  return "healthy";
}

function compactCalendarFreshness(value) {
  if (!value || typeof value !== "object") return null;
  return Object.freeze({
    policyId: value.policyId || null,
    state: value.state || "unknown",
    evaluatedAtUnix: Number.isInteger(value.evaluatedAtUnix) ? value.evaluatedAtUnix : null,
  });
}

function compactManualCommitments(view, maxItems) {
  if (!view || typeof view !== "object") return null;
  const required = [...(view.required || [])];
  const optional = [...(view.optional || [])];
  const unknown = [...(view.unknownObligation || [])];
  return Object.freeze({
    status: view.status || "unknown",
    required: Object.freeze(required.slice(0, maxItems)),
    optional: Object.freeze(optional.slice(0, maxItems)),
    unknownObligation: Object.freeze(unknown.slice(0, maxItems)),
    totalRequired: required.length,
    totalOptional: optional.length,
    totalUnknownObligation: unknown.length,
  });
}

function compactSchedule(calendarSchedule, maxCalendarItems) {
  if (!calendarSchedule) return null;
  return Object.freeze({
    timed: Object.freeze([...(calendarSchedule.timed || [])].slice(0, maxCalendarItems)),
    allDay: Object.freeze([...(calendarSchedule.allDay || [])].slice(0, maxCalendarItems)),
    conflicts: Object.freeze([...(calendarSchedule.conflicts || [])].slice(0, maxCalendarItems)),
    totalTimed: calendarSchedule.summary?.timedVisible ?? (calendarSchedule.timed || []).length,
    totalAllDay: calendarSchedule.summary?.allDayVisible ?? (calendarSchedule.allDay || []).length,
    totalConflicts: calendarSchedule.summary?.timedConflicts ?? (calendarSchedule.conflicts || []).length,
  });
}

function compactCompletion(value) {
  if (!value || typeof value !== "object") return null;
  return Object.freeze({
    totalTracked: value.totalTracked ?? 0,
    incomplete: value.incomplete ?? 0,
    complete: value.complete ?? 0,
    passed: value.passed ?? 0,
    failed: value.failed ?? 0,
  });
}

function compactCourseUpdates(value) {
  if (!value || typeof value !== "object") return null;
  return Object.freeze({
    total: value.total ?? 0,
    coursesWithUpdates: value.coursesWithUpdates ?? 0,
    providerTimed: value.providerTimed ?? 0,
    within24Hours: value.within24Hours ?? 0,
    untimedSignals: value.untimedSignals ?? 0,
    coverageGaps: value.coverageGaps ?? 0,
  });
}
