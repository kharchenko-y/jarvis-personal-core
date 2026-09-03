import { loadConfig } from "../config.js";
import { openStore } from "../store.js";

let store;
try {
  const config = loadConfig();
  const account = new URL(config.moodleBaseUrl).host;
  const identity = {
    sourceType: "vu_moodle",
    sourceAccount: account,
    scope: "recent_course_updates",
  };
  store = openStore(config.dbPath);
  const projection = store.getProjectionScope(identity);
  const nowUnix = Math.floor(Date.now() / 1000);
  const updates = store.getCurrentEntities({ ...identity, entityType: "academic_course_update" })
    .map((entity) => ({
      ...entity.payload,
      lastVerifiedAt: entity.lastVerifiedAt,
      verificationStatus: entity.verificationStatus,
    }))
    .sort((left, right) => timestamp(right) - timestamp(left)
      || String(left.courseName || "").localeCompare(String(right.courseName || ""))
      || String(left.name || "").localeCompare(String(right.name || "")));
  const coverageGaps = store.getCurrentEntities({ ...identity, entityType: "academic_course_update_gap" })
    .map((entity) => ({
      ...entity.payload,
      lastVerifiedAt: entity.lastVerifiedAt,
      verificationStatus: entity.verificationStatus,
    }))
    .sort((left, right) => String(left.courseName || "").localeCompare(String(right.courseName || ""))
      || Number(left.courseModuleId || 0) - Number(right.courseModuleId || 0));

  const courseIds = new Set(updates.map((item) => item.courseId));
  const gapCourseIds = new Set(coverageGaps.map((item) => item.courseId));
  const within24Hours = updates.filter((item) => timestamp(item) >= nowUnix - 86_400).length;
  const within7Days = updates.filter((item) => timestamp(item) >= nowUnix - 7 * 86_400).length;

  process.stdout.write(`${JSON.stringify({
    instanceId: config.instanceId,
    operationMode: config.operationMode,
    networkUsed: false,
    source: { type: identity.sourceType, account, scope: identity.scope },
    projection,
    summary: {
      total: updates.length,
      coursesWithUpdates: courseIds.size,
      within24Hours,
      within7Days,
      coverageGaps: coverageGaps.length,
      coursesWithCoverageGaps: gapCourseIds.size,
    },
    updates: updates.map((item) => ({
      ...item,
      changedAt: iso(item.changedAtUnix),
      firstSeenAt: iso(item.firstSeenUnix),
    })),
    coverageGaps,
  }, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${JSON.stringify({
    level: "error",
    event: "jarvis_current_course_updates_failed",
    error_code: error.code || "internal_error",
    message: error.message,
  })}\n`);
  process.exitCode = 1;
} finally {
  store?.close();
}

function timestamp(item) {
  return Number.isInteger(item?.changedAtUnix) ? item.changedAtUnix
    : Number.isInteger(item?.firstSeenUnix) ? item.firstSeenUnix
      : 0;
}

function iso(unix) {
  return Number.isInteger(unix) && unix > 0 ? new Date(unix * 1000).toISOString() : null;
}
