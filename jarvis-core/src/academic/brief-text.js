import { durationLabel } from "../freshness.js";

export function renderAcademicBriefText(brief, { locale = "en-GB" } = {}) {
  if (!brief || typeof brief !== "object") throw new TypeError("brief is required");
  const lines = [];
  lines.push(`Jarvis Academic Brief - next ${brief.horizonDays} days`);
  lines.push(`Freshness: ${brief.freshness}${brief.freshnessPolicyId ? ` (policy ${brief.freshnessPolicyId})` : ""}`);
  if (brief.sourceFreshness) lines.push(`Source freshness: ${sourceFreshnessText(brief.sourceFreshness)}`);
  lines.push(`Coverage: ${coverageText(brief.coverage)}`);
  lines.push("");
  lines.push(`Courses: ${brief.summary.activeCourses} | Assignments: ${brief.summary.totalAssignments} | Action required: ${brief.summary.actionRequired} | Complete: ${brief.summary.studentComplete} | Active quizzes: ${brief.summary.activeQuizzes}`);
  lines.push(`Attention: overdue ${brief.attention.overdueAssignments}, due within 24h ${brief.attention.assignmentsDueWithin24Hours}, undated ${brief.attention.undatedActions}, quiz closing within 24h ${brief.attention.quizzesClosingWithin24Hours}, announcements within 24h ${brief.attention.announcementsWithin24Hours ?? 0}, source conflicts ${brief.attention.sourceConflicts}`);

  if (brief.activityCompletion && brief.coverage?.activityCompletion) {
    const c = brief.activityCompletion;
    lines.push(`Moodle completion signal: tracked ${c.totalTracked}, incomplete ${c.incomplete}, complete ${c.complete}, passed ${c.passed}, failed ${c.failed}, unknown ${c.unknown} (manual ${c.manual}, automatic ${c.automatic}).`);
  }
  if (brief.coverage?.announcements) {
    lines.push(`Moodle announcements signal: recent ${brief.summary.recentAnnouncements ?? 0}, within 24h ${brief.summary.announcementsWithin24Hours ?? 0}, within 7d ${brief.summary.announcementsWithin7Days ?? 0}.`);
  }
  if (brief.courseUpdates && brief.coverage?.courseUpdates) {
    const u = brief.courseUpdates;
    lines.push(`Moodle course-update signal: rolling ${u.total} facts across ${u.coursesWithUpdates} courses; exact-timed ${u.providerTimed} (${u.within24Hours} within 24h, ${u.within7Days} within 7d), interval-bounded untimed ${u.untimedSignals}; coverage gaps ${u.coverageGaps} across ${u.coursesWithCoverageGaps} courses.`);
    if (Array.isArray(u.updateKinds) && u.updateKinds.length > 0) {
      lines.push(`Course-update kinds: ${u.updateKinds.slice(0, 6).map((item) => `${item.name}=${item.total}`).join(", ")}.`);
    }
  }

  lines.push("");
  lines.push("Next dated items:");
  if (brief.nextItems.length === 0) {
    lines.push("  None in this horizon.");
  } else {
    for (const item of brief.nextItems) lines.push(`  ${datedItemLine(item, locale)}`);
  }

  lines.push("");
  lines.push("Undated actions:");
  if (brief.undatedActions.length === 0) {
    lines.push("  None.");
  } else {
    for (const item of brief.undatedActions) {
      lines.push(`  - ${item.courseName}: ${item.name}${futureOpenText(item, brief.generatedAtUnix, locale)}`);
    }
  }

  if (Array.isArray(brief.recentAnnouncements) && brief.recentAnnouncements.length > 0) {
    lines.push("");
    lines.push("Recent announcements:");
    for (const item of brief.recentAnnouncements) {
      const whenUnix = Number.isInteger(item.modifiedUnix) ? item.modifiedUnix : item.createdUnix;
      const when = Number.isInteger(whenUnix) ? formatUnix(whenUnix, locale) : "unknown time";
      lines.push(`  - ${when} | ${item.courseName}: ${item.title}`);
      if (item.messagePreview) lines.push(`    ${item.messagePreview}`);
    }
  }

  if (brief.sourceConflicts.length > 0) {
    lines.push("");
    lines.push("Source conflicts:");
    for (const item of brief.sourceConflicts) {
      const conflict = item.conflict;
      const hinted = conflict?.titleHint ? `${conflict.titleHint.day}/${conflict.titleHint.month}` : "title date";
      const structured = conflict?.structured?.iso ? formatIso(conflict.structured.iso, locale) : "structured deadline";
      lines.push(`  ! ${item.courseName}: ${item.name} - title suggests ${hinted}, Moodle ${conflict?.structured?.field || "deadline"} is ${structured}. Provider fact preserved.`);
    }
  }

  if (brief.limitations.length > 0) {
    lines.push("");
    lines.push("Limitations:");
    for (const limitation of brief.limitations) lines.push(`  - ${limitation.message}`);
  }

  return `${lines.join("\n")}\n`;
}

function coverageText(coverage = {}) {
  return Object.entries(coverage).map(([name, status]) => `${name}=${status}`).join(", ");
}

function sourceFreshnessText(sources = {}) {
  return Object.entries(sources).map(([name, source]) => {
    const age = Number.isInteger(source.ageSeconds) ? `${ageLabel(source.ageSeconds)}/${durationLabel(source.maxAgeSeconds)}` : durationLabel(source.maxAgeSeconds);
    return `${name}=${source.state} (${age})`;
  }).join(", ");
}

function ageLabel(seconds) {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3_600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86_400) {
    const hours = Math.floor(seconds / 3_600);
    const minutes = Math.floor((seconds % 3_600) / 60);
    return minutes > 0 ? `${hours}h${minutes}m` : `${hours}h`;
  }
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3_600);
  return hours > 0 ? `${days}d${hours}h` : `${days}d`;
}

function datedItemLine(item, locale) {
  const when = item.timestampUnix ? formatUnix(item.timestampUnix, locale) : "no timestamp";
  const label = item.kind === "quiz" ? "QUIZ" : "ASSIGNMENT";
  return `- ${when} | ${label} | ${item.courseName}: ${item.name}`;
}

function futureOpenText(item, generatedAtUnix, locale) {
  if (!Number.isInteger(item.opensUnix) || !Number.isInteger(generatedAtUnix)) return "";
  return item.opensUnix > generatedAtUnix ? ` (opens ${formatUnix(item.opensUnix, locale)})` : "";
}

function formatUnix(unix, locale) {
  return formatDate(new Date(unix * 1000), locale);
}

function formatIso(iso, locale) {
  return formatDate(new Date(iso), locale);
}

function formatDate(date, locale) {
  if (!Number.isFinite(date.getTime())) return "invalid date";
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
