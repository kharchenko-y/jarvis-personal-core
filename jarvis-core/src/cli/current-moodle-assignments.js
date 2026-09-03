import { loadConfig } from "../config.js";
import { openStore } from "../store.js";

let store;
try {
  const config = loadConfig();
  const account = new URL(config.moodleBaseUrl).host;
  const identity = {
    sourceType: "vu_moodle",
    sourceAccount: account,
    scope: "active_assignments",
  };
  store = openStore(config.dbPath);
  const projection = store.getProjectionScope(identity);
  const nowUnix = Math.floor(Date.now() / 1000);
  const assignments = store.getCurrentEntities({ ...identity, entityType: "academic_assignment" })
    .map((entity) => ({
      id: entity.payload.id ?? entity.entityKey,
      courseId: entity.payload.courseId,
      courseName: entity.payload.courseName,
      name: entity.payload.name,
      timing: assignmentTiming(entity.payload, nowUnix),
      allowsSubmissionsFrom: iso(entity.payload.allowsSubmissionsFromUnix),
      due: iso(entity.payload.dueUnix),
      cutoff: iso(entity.payload.cutoffUnix),
      modified: iso(entity.payload.modifiedUnix),
      noSubmissions: entity.payload.noSubmissions,
      instructionsPreview: entity.payload.instructionsPreview,
      attachmentCount: Array.isArray(entity.payload.attachments) ? entity.payload.attachments.length : 0,
      lastVerifiedAt: entity.lastVerifiedAt,
      verificationStatus: entity.verificationStatus,
    }))
    .sort((left, right) => {
      const leftDue = left.due ? Date.parse(left.due) : Number.POSITIVE_INFINITY;
      const rightDue = right.due ? Date.parse(right.due) : Number.POSITIVE_INFINITY;
      return leftDue - rightDue
        || String(left.courseName || "").localeCompare(String(right.courseName || ""))
        || String(left.name || "").localeCompare(String(right.name || ""));
    });

  process.stdout.write(`${JSON.stringify({
    instanceId: config.instanceId,
    operationMode: config.operationMode,
    networkUsed: false,
    source: { type: identity.sourceType, account, scope: identity.scope },
    projection,
    summary: summarize(assignments),
    assignments,
  }, null, 2)}\n`);
} catch (error) {
  process.stderr.write(`${JSON.stringify({
    level: "error",
    event: "jarvis_current_assignments_failed",
    error_code: error.code || "internal_error",
    message: error.message,
  })}\n`);
  process.exitCode = 1;
} finally {
  store?.close();
}

function assignmentTiming(assignment, nowUnix) {
  if (assignment.allowsSubmissionsFromUnix && assignment.allowsSubmissionsFromUnix > nowUnix) return "not_open_yet";
  if (assignment.dueUnix && assignment.dueUnix < nowUnix) return "overdue_open";
  if (assignment.dueUnix && assignment.dueUnix - nowUnix <= 86_400) return "due_within_24h";
  if (assignment.dueUnix) return "upcoming";
  return "no_due_date";
}

function summarize(assignments) {
  return {
    total: assignments.length,
    overdueOpen: assignments.filter((item) => item.timing === "overdue_open").length,
    dueWithin24Hours: assignments.filter((item) => item.timing === "due_within_24h").length,
    upcoming: assignments.filter((item) => item.timing === "upcoming").length,
    notOpenYet: assignments.filter((item) => item.timing === "not_open_yet").length,
    withoutDueDate: assignments.filter((item) => item.timing === "no_due_date").length,
  };
}

function iso(unix) {
  return unix ? new Date(unix * 1000).toISOString() : null;
}
