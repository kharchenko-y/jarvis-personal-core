const HOUR = 3_600;

export const ACADEMIC_FRESHNESS_POLICY = Object.freeze({
  id: "academic-v1",
  description: "Initial explicit local freshness policy for academic World State reads.",
  sources: Object.freeze({
    courses: policyEntry("active_courses", "slow_metadata", 24 * HOUR, true),
    assignments: policyEntry("active_assignments", "workload", 6 * HOUR, true),
    submissions: policyEntry("assignment_submission_states", "workload", 6 * HOUR, true),
    quizzes: policyEntry("active_quizzes", "workload", 6 * HOUR, true),
    capabilities: policyEntry("source_capabilities", "slow_metadata", 24 * HOUR, true),
    activityCompletion: policyEntry("activity_completion_states", "workload_signal", 6 * HOUR, false),
    announcements: policyEntry("recent_announcements", "fast_signal", 2 * HOUR, false),
    courseUpdates: policyEntry("recent_course_updates", "fast_signal", 2 * HOUR, false),
  }),
});

export function evaluateAcademicFreshness({ projections = {}, nowUnix, policy = ACADEMIC_FRESHNESS_POLICY } = {}) {
  if (!Number.isInteger(nowUnix) || nowUnix < 0) {
    throw new TypeError("nowUnix must be a non-negative integer");
  }
  validatePolicy(policy);

  const sources = {};
  for (const [name, entry] of Object.entries(policy.sources)) {
    sources[name] = evaluateProjectionFreshness({
      projection: projections[name],
      nowUnix,
      sourceName: name,
      policyEntry: entry,
    });
  }

  return Object.freeze({
    policyId: policy.id,
    evaluatedAtUnix: nowUnix,
    state: combinedRequiredState(sources, policy),
    sources: Object.freeze(sources),
  });
}

export function evaluateProjectionFreshness({ projection, nowUnix, sourceName, policyEntry: entry }) {
  if (!Number.isInteger(nowUnix) || nowUnix < 0) throw new TypeError("nowUnix must be a non-negative integer");
  validateEntry(sourceName, entry);

  const projectionStatus = projection?.status;
  const base = {
    source: sourceName,
    scope: entry.scope,
    class: entry.class,
    maxAgeSeconds: entry.maxAgeSeconds,
    requiredForWorkload: entry.requiredForWorkload,
    projectionStatus: ["verified", "stale", "uninitialized"].includes(projectionStatus)
      ? projectionStatus
      : "uninitialized",
    updatedAt: projection?.updatedAt || null,
    updatedAtUnix: null,
    ageSeconds: null,
    expiresAtUnix: null,
    state: "uninitialized",
    reason: "projection_uninitialized",
  };

  if (base.projectionStatus === "uninitialized") return Object.freeze(base);

  const updatedAtUnix = parseIsoUnix(base.updatedAt);
  if (base.projectionStatus === "stale") {
    return Object.freeze({
      ...base,
      updatedAtUnix,
      ageSeconds: updatedAtUnix === null ? null : Math.max(0, nowUnix - updatedAtUnix),
      expiresAtUnix: null,
      state: "stale",
      reason: "provider_refresh_failed_or_incomplete",
    });
  }

  if (updatedAtUnix === null) {
    return Object.freeze({
      ...base,
      state: "unknown",
      reason: "invalid_projection_updated_at",
    });
  }

  const ageSeconds = Math.max(0, nowUnix - updatedAtUnix);
  const expiresAtUnix = updatedAtUnix + entry.maxAgeSeconds;
  const timing = { ...base, updatedAtUnix, ageSeconds, expiresAtUnix };

  if (updatedAtUnix > nowUnix + 300) {
    return Object.freeze({
      ...timing,
      state: "unknown",
      reason: "projection_updated_at_in_future",
    });
  }

  if (nowUnix > expiresAtUnix) {
    return Object.freeze({
      ...timing,
      state: "expired",
      reason: "freshness_ttl_exceeded",
    });
  }

  return Object.freeze({
    ...timing,
    state: "fresh",
    reason: "within_freshness_ttl",
  });
}

export function freshnessLimitations(freshness) {
  const limitations = [];
  for (const [name, source] of Object.entries(freshness?.sources || {})) {
    if (source.state === "expired") {
      limitations.push({
        source: name,
        code: "freshness_expired",
        message: `${name} was last verified beyond the ${durationLabel(source.maxAgeSeconds)} freshness policy; facts remain available but may be outdated.`,
      });
    } else if (source.state === "unknown") {
      limitations.push({
        source: name,
        code: "freshness_unknown",
        message: `${name} freshness cannot be evaluated from its projection timestamp.`,
      });
    }
  }
  return limitations;
}

export function durationLabel(seconds) {
  if (seconds % 86_400 === 0) return `${seconds / 86_400}d`;
  if (seconds % 3_600 === 0) return `${seconds / 3_600}h`;
  if (seconds % 60 === 0) return `${seconds / 60}m`;
  return `${seconds}s`;
}

function combinedRequiredState(sources, policy) {
  const states = Object.entries(policy.sources)
    .filter(([, entry]) => entry.requiredForWorkload)
    .map(([name]) => sources[name]?.state || "uninitialized");
  if (states.includes("stale")) return "stale";
  if (states.includes("unknown") || states.includes("uninitialized")) return "incomplete";
  if (states.includes("expired")) return "expired";
  return "fresh";
}

function policyEntry(scope, sourceClass, maxAgeSeconds, requiredForWorkload) {
  return Object.freeze({ scope, class: sourceClass, maxAgeSeconds, requiredForWorkload });
}

function validatePolicy(policy) {
  if (!policy || typeof policy !== "object" || typeof policy.id !== "string" || !policy.sources) {
    throw new TypeError("freshness policy is invalid");
  }
  for (const [name, entry] of Object.entries(policy.sources)) validateEntry(name, entry);
}

function validateEntry(name, entry) {
  if (!entry || typeof entry.scope !== "string" || typeof entry.class !== "string"
    || !Number.isInteger(entry.maxAgeSeconds) || entry.maxAgeSeconds <= 0
    || typeof entry.requiredForWorkload !== "boolean") {
    throw new TypeError(`freshness policy entry is invalid for ${name || "source"}`);
  }
}

function parseIsoUnix(value) {
  if (typeof value !== "string") return null;
  const millis = Date.parse(value);
  return Number.isFinite(millis) ? Math.floor(millis / 1000) : null;
}
