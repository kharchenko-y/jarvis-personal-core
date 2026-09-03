export function buildAcademicMorningShadowBrief({
  academicBrief,
  maxActions = 3,
  maxAnnouncements = 3,
} = {}) {
  if (!academicBrief || typeof academicBrief !== "object") throw new TypeError("academicBrief is required");
  if (!Number.isInteger(maxActions) || maxActions < 1 || maxActions > 10) throw new RangeError("maxActions must be between 1 and 10");
  if (!Number.isInteger(maxAnnouncements) || maxAnnouncements < 0 || maxAnnouncements > 10) throw new RangeError("maxAnnouncements must be between 0 and 10");

  const dated = (academicBrief.nextItems || []).map((item) => ({ ...item, sourceQueue: "dated" }));
  const undated = (academicBrief.undatedActions || []).map((item) => ({ ...item, sourceQueue: "undated" }));
  const nextActions = [...dated, ...undated].slice(0, maxActions);
  const urgent = dated.filter((item) => [
    "overdue_open",
    "due_within_24h",
    "closing_within_24h",
  ].includes(item.timing));

  const health = deriveHealth(academicBrief);
  const limitations = [...(academicBrief.limitations || [])];
  const announcements = (academicBrief.recentAnnouncements || []).slice(0, maxAnnouncements);
  const conflicts = [...(academicBrief.sourceConflicts || [])];

  return Object.freeze({
    version: "morning-shadow-v1",
    generatedAtUnix: academicBrief.generatedAtUnix,
    horizonDays: academicBrief.horizonDays,
    freshness: academicBrief.freshness,
    freshnessPolicyId: academicBrief.freshnessPolicyId || null,
    health,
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
    }),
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

function deriveHealth(brief) {
  if (brief.freshness === "stale" || brief.freshness === "incomplete") return "degraded";
  if (brief.freshness === "expired") return "refresh_recommended";
  if ((brief.limitations || []).some((item) => item.code === "projection_stale" || item.code === "projection_uninitialized")) {
    return "degraded";
  }
  if ((brief.limitations || []).length > 0) return "limited";
  return "healthy";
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
