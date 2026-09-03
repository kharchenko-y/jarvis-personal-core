export function effectiveDeadlineUnix(assignment) {
  if (Number.isInteger(assignment?.dueUnix) && assignment.dueUnix > 0) return assignment.dueUnix;
  if (Number.isInteger(assignment?.cutoffUnix) && assignment.cutoffUnix > 0) return assignment.cutoffUnix;
  return null;
}

export function deadlineKind(assignment) {
  if (Number.isInteger(assignment?.dueUnix) && assignment.dueUnix > 0) return "due";
  if (Number.isInteger(assignment?.cutoffUnix) && assignment.cutoffUnix > 0) return "cutoff";
  return null;
}

export function assignmentTiming(assignment, nowUnix) {
  if (assignment?.allowsSubmissionsFromUnix && assignment.allowsSubmissionsFromUnix > nowUnix) {
    return "not_open_yet";
  }
  const deadlineUnix = effectiveDeadlineUnix(assignment);
  if (deadlineUnix === null) return "no_due_date";
  if (deadlineUnix < nowUnix) return "overdue_open";
  if (deadlineUnix - nowUnix <= 86_400) return "due_within_24h";
  return "upcoming";
}

export function summarizeAssignmentTimings(assignments) {
  return {
    total: assignments.length,
    overdueOpen: assignments.filter((item) => item.timing === "overdue_open").length,
    dueWithin24Hours: assignments.filter((item) => item.timing === "due_within_24h").length,
    upcoming: assignments.filter((item) => item.timing === "upcoming").length,
    notOpenYet: assignments.filter((item) => item.timing === "not_open_yet").length,
    withoutDueDate: assignments.filter((item) => item.timing === "no_due_date").length,
  };
}
