export function renderAcademicMorningShadowText(model, {
  locale = "en-GB",
  timeZone = "Europe/Vilnius",
} = {}) {
  if (!model || typeof model !== "object") throw new TypeError("morning shadow model is required");

  const lines = [];
  lines.push(`Jarvis Morning Shadow - ${formatDateOnly(model.generatedAtUnix, locale, timeZone)}`);
  lines.push(`Health: ${model.health} | Freshness: ${model.freshness}${model.freshnessPolicyId ? ` (${model.freshnessPolicyId})` : ""}`);
  lines.push(`Work: ${model.summary.actionRequired} action-required | overdue ${model.summary.overdue} | due <24h ${model.summary.dueWithin24Hours} | undated ${model.summary.undatedActions}`);

  lines.push("");
  lines.push("Next actions:");
  if ((model.nextActions || []).length === 0) {
    lines.push("  None visible in the current academic horizon.");
  } else {
    model.nextActions.forEach((item, index) => {
      lines.push(`  ${index + 1}. ${actionLine(item, locale, timeZone)}`);
    });
  }

  if ((model.urgentItems || []).length > 0) {
    lines.push("");
    lines.push("Urgent:");
    for (const item of model.urgentItems) lines.push(`  ! ${actionLine(item, locale, timeZone)}`);
  }

  if ((model.announcements || []).length > 0) {
    lines.push("");
    lines.push("Recent announcements:");
    for (const item of model.announcements) {
      const whenUnix = Number.isInteger(item.modifiedUnix) ? item.modifiedUnix : item.createdUnix;
      const when = Number.isInteger(whenUnix) ? formatDateTime(whenUnix, locale, timeZone) : "unknown time";
      lines.push(`  - ${when} | ${item.courseName}: ${item.title}`);
    }
  }

  const completion = model.signals?.activityCompletion;
  const updates = model.signals?.courseUpdates;
  if (completion || updates) {
    lines.push("");
    lines.push("Signals:");
    if (completion) {
      lines.push(`  - Moodle completion: ${completion.incomplete}/${completion.totalTracked} tracked incomplete; passed ${completion.passed}, failed ${completion.failed}.`);
    }
    if (updates) {
      lines.push(`  - Course updates: ${updates.total} rolling facts across ${updates.coursesWithUpdates} courses; ${updates.within24Hours} exact-timed within 24h, ${updates.untimedSignals} interval-bounded, ${updates.coverageGaps} coverage gaps.`);
    }
  }

  if ((model.sourceConflicts || []).length > 0) {
    lines.push("");
    lines.push("Source conflicts:");
    for (const item of model.sourceConflicts) lines.push(`  ! ${item.courseName}: ${item.name}`);
  }

  if ((model.limitations || []).length > 0) {
    lines.push("");
    lines.push("Coverage limitations:");
    for (const limitation of model.limitations) lines.push(`  - ${limitation.message || `${limitation.source}:${limitation.code}`}`);
  }

  lines.push("");
  lines.push("Shadow mode: no external writes or automation replacement authorized.");
  return `${lines.join("\n")}\n`;
}

function actionLine(item, locale, timeZone) {
  const label = item.kind === "quiz" ? "QUIZ" : "ASSIGNMENT";
  const when = Number.isInteger(item.timestampUnix)
    ? formatDateTime(item.timestampUnix, locale, timeZone)
    : "UNDATED";
  return `${when} | ${label} | ${item.courseName || "Unknown course"}: ${item.name || "Untitled"}`;
}

function formatDateOnly(unix, locale, timeZone) {
  if (!Number.isInteger(unix)) return "unknown date";
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    dateStyle: "medium",
  }).format(new Date(unix * 1000));
}

function formatDateTime(unix, locale, timeZone) {
  return new Intl.DateTimeFormat(locale, {
    timeZone,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(unix * 1000));
}
