import {
  MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS,
  MorningBriefContextCandidatesError,
  buildMorningBriefContextCandidates,
} from "../context/morning-brief-context-candidates.js";

export const ACADEMIC_REFRESH_VERSION = "academic-refresh-v1";

export const ACADEMIC_REFRESH_LIMITS = Object.freeze({
  maxSources: 3,
  maxLimitationsPerSource: 20,
  maxWarnings: 61,
  maxOutputUtf8Bytes: 131_072,
  maxOutputDepth: 16,
  maxOutputArrayLength: 256,
  maxOutputObjectKeys: 32,
  maxOutputStringUtf8Bytes: MORNING_BRIEF_CONTEXT_CANDIDATE_LIMITS.maxTextUtf8Bytes,
  maxKeyUtf8Bytes: 256,
  maxVisitedNodes: 16_384,
});

const READ_MODEL_VERSION = "morning-shadow-read-model-v5";
const BRIEF_VERSION = "morning-shadow-v5";
const SOURCE_HEALTH_VERSION = "morning-source-health-v1";
const GMAIL_READ_MODEL_VERSION = "gmail-readonly-read-model-v1";

const SOURCE_ORDER = Object.freeze(["moodle", "calendar", "gmail"]);
const CANONICAL_SOURCE_KEYS = Object.freeze(["moodle", "gmail", "calendar", "manual"]);
const SOURCE_STATUSES = new Set([
  "fresh_verified",
  "stale_verified",
  "refresh_unavailable",
  "refresh_failed",
  "incomplete",
  "uninitialized",
  "not_connected",
]);
const FRESHNESS_STATES = new Set([
  "fresh",
  "expired",
  "stale",
  "incomplete",
  "unknown",
  "uninitialized",
]);
const OVERALL_HEALTH_STATES = new Set(["healthy", "degraded", "insufficient"]);
const COVERAGE_CLAIMS = Object.freeze({
  moodle: "moodle_world_state_bounded_scopes",
  calendar: "calendar_world_state_bounded_scopes",
  gmail: "gmail_query_scope_only",
});
const SOURCE_RECORD_FIELDS = new Set([
  "sourceId",
  "status",
  "refreshAttempted",
  "refreshSucceeded",
  "lastVerifiedAtUnix",
  "ageSeconds",
  "freshnessState",
  "coverageClaim",
  "absenceClaimAllowed",
  "teamsAbsenceClaimAllowed",
  "limitations",
]);
const STATUS_LIMITATIONS = Object.freeze([
  "current_refresh_unavailable",
  "current_refresh_failed",
  "verified_state_stale",
  "source_uninitialized",
  "source_not_connected",
]);
const LIMITATION_DOMAINS = Object.freeze({
  moodle: new Set([
    "capability_unavailable",
    "capability_unknown",
    "runtime_capability_denied",
    "projection_stale",
    "projection_uninitialized",
    "freshness_expired",
    "freshness_unknown",
    ...STATUS_LIMITATIONS,
  ]),
  calendar: new Set([
    "calendar_projection_uninitialized",
    "calendar_projection_stale",
    "calendar_freshness_expired",
    "calendar_freshness_unknown",
    "calendar_role_unclassified",
    "calendar_occurrence_registry_mismatch",
    ...STATUS_LIMITATIONS,
  ]),
  gmail: new Set([
    "gmail_durable_state_invalid",
    "gmail_projection_uninitialized",
    "gmail_projection_stale",
    "gmail_projection_unknown",
    "gmail_health_entity_count_invalid",
    "gmail_health_not_healthy",
    "gmail_scope_incomplete",
    "gmail_freshness_expired",
    "gmail_freshness_unknown",
    ...STATUS_LIMITATIONS,
  ]),
});
const DELTA_FAMILIES = Object.freeze({
  urgentItems: "morning.urgent_items",
  nextActions: "morning.next_actions",
  announcements: "morning.announcements",
  signals: "morning.signals",
  schedule: "morning.calendar_schedule",
  referenceSchedule: "morning.calendar_reference_schedule",
});
const FAILURE_CODES = new Set([
  "invalid_input",
  "unsupported_snapshot_version",
  "inconsistent_snapshot",
  "unsupported_source_health_value",
  "canonical_delta_rejected",
  "resource_limit_exceeded",
]);

export function buildAcademicRefreshV1({ morningShadowReadModel } = {}) {
  try {
    return buildSuccessEnvelope(morningShadowReadModel);
  } catch (error) {
    if (error instanceof AcademicRefreshContractError) return failureEnvelope(error.code);
    if (error instanceof MorningBriefContextCandidatesError) {
      return failureEnvelope(error.code === "morning_brief_context_resource_limit"
        ? "resource_limit_exceeded"
        : "canonical_delta_rejected");
    }
    return failureEnvelope("invalid_input");
  }
}

function buildSuccessEnvelope(modelValue) {
  const model = requirePlainObject(modelValue, "morningShadowReadModel");
  if (model.version !== READ_MODEL_VERSION) fail("unsupported_snapshot_version");
  assertUnix(model.generatedAtUnix, "generatedAtUnix");

  const morning = requirePlainObject(model.morning, "morningShadowReadModel.morning");
  if (morning.version !== BRIEF_VERSION) fail("unsupported_snapshot_version");
  if (morning.generatedAtUnix !== model.generatedAtUnix) fail("inconsistent_snapshot");

  const sourceHealth = validateSourceHealthEnvelope(model.sourceHealth, model.generatedAtUnix);
  if (morning.sourceHealthVersion !== SOURCE_HEALTH_VERSION) fail("inconsistent_snapshot");
  validateSourceMirror(morning.sourceHealth, sourceHealth.sources, model.generatedAtUnix);
  validateGmailAuthorityBoundary(model.gmail);

  const adapted = buildMorningBriefContextCandidates({ morningShadowReadModel: model });
  if (adapted.generatedAtUnix !== model.generatedAtUnix
    || adapted.sourceReadModelVersion !== READ_MODEL_VERSION
    || adapted.sourceBriefVersion !== BRIEF_VERSION) {
    fail("inconsistent_snapshot");
  }

  const candidateById = new Map(adapted.candidates.map((candidate) => [candidate.id, candidate]));
  const delta = Object.freeze({
    moodle: Object.freeze({
      urgentItems: candidateContent(candidateById, DELTA_FAMILIES.urgentItems),
      nextActions: candidateContent(candidateById, DELTA_FAMILIES.nextActions),
      announcements: candidateContent(candidateById, DELTA_FAMILIES.announcements),
      signals: candidateContent(candidateById, DELTA_FAMILIES.signals),
    }),
    calendar: Object.freeze({
      schedule: candidateContent(candidateById, DELTA_FAMILIES.schedule),
      referenceSchedule: candidateContent(candidateById, DELTA_FAMILIES.referenceSchedule),
    }),
    gmail: Object.freeze({
      mode: "health_only",
      semanticContentAvailable: false,
      semanticRecognitionAuthorized: false,
      semanticItems: Object.freeze([]),
    }),
  });

  const sources = Object.freeze(SOURCE_ORDER.map((sourceId) => publicSourceRecord(sourceHealth.sources[sourceId])));
  const coverage = buildCoverage(sources);
  const warnings = buildWarnings(sources);
  const envelope = {
    version: ACADEMIC_REFRESH_VERSION,
    outcome: "success",
    generatedAtUnix: model.generatedAtUnix,
    sourceSnapshot: Object.freeze({
      readModelVersion: READ_MODEL_VERSION,
      briefVersion: BRIEF_VERSION,
      sourceHealthVersion: SOURCE_HEALTH_VERSION,
    }),
    coverage,
    sources,
    delta,
    warnings,
  };

  assertOutputBounds(envelope);
  return deepFreeze(envelope);
}

function validateSourceHealthEnvelope(value, generatedAtUnix) {
  const sourceHealth = requirePlainObject(value, "morningShadowReadModel.sourceHealth");
  if (sourceHealth.version !== SOURCE_HEALTH_VERSION) fail("unsupported_snapshot_version");
  if (sourceHealth.generatedAtUnix !== generatedAtUnix) fail("inconsistent_snapshot");
  if (!OVERALL_HEALTH_STATES.has(sourceHealth.overallHealth)) fail("unsupported_source_health_value");

  const sources = requirePlainObject(sourceHealth.sources, "morningShadowReadModel.sourceHealth.sources");
  assertExactKeys(sources, CANONICAL_SOURCE_KEYS, "sourceHealth.sources");
  for (const sourceId of CANONICAL_SOURCE_KEYS) {
    validateSourceRecord(sources[sourceId], sourceId, generatedAtUnix, sourceId !== "manual");
  }
  return sourceHealth;
}

function validateSourceMirror(value, canonicalSources, generatedAtUnix) {
  const mirror = requirePlainObject(value, "morningShadowReadModel.morning.sourceHealth");
  assertExactKeys(mirror, CANONICAL_SOURCE_KEYS, "morning.sourceHealth");
  for (const sourceId of CANONICAL_SOURCE_KEYS) {
    validateSourceRecord(mirror[sourceId], sourceId, generatedAtUnix, sourceId !== "manual");
    if (!sameSourceRecord(mirror[sourceId], canonicalSources[sourceId])) fail("inconsistent_snapshot");
  }
}

function validateSourceRecord(value, sourceId, generatedAtUnix, enforceClosedLimitations) {
  const record = requirePlainObject(value, `sourceHealth.sources.${sourceId}`);
  assertExactFieldSet(record, SOURCE_RECORD_FIELDS, `sourceHealth.sources.${sourceId}`);
  if (record.sourceId !== sourceId) fail("unsupported_source_health_value");
  if (!SOURCE_STATUSES.has(record.status) || !FRESHNESS_STATES.has(record.freshnessState)) {
    fail("unsupported_source_health_value");
  }
  if (typeof record.refreshAttempted !== "boolean" || typeof record.refreshSucceeded !== "boolean") {
    fail("unsupported_source_health_value");
  }
  if (record.refreshSucceeded && !record.refreshAttempted) fail("unsupported_source_health_value");
  if (record.status === "refresh_failed" && (!record.refreshAttempted || record.refreshSucceeded)) {
    fail("unsupported_source_health_value");
  }
  if (record.status === "refresh_unavailable" && record.refreshSucceeded) fail("unsupported_source_health_value");
  if (["not_connected", "uninitialized"].includes(record.status)
    && (record.refreshAttempted || record.refreshSucceeded)) {
    fail("unsupported_source_health_value");
  }
  if (!["refresh_failed", "refresh_unavailable"].includes(record.status)
    && record.refreshAttempted && !record.refreshSucceeded) {
    fail("unsupported_source_health_value");
  }

  const lastVerifiedAtUnix = optionalUnix(record.lastVerifiedAtUnix);
  if (lastVerifiedAtUnix !== null && lastVerifiedAtUnix > generatedAtUnix) fail("inconsistent_snapshot");
  if (lastVerifiedAtUnix === null) {
    if (record.ageSeconds !== null) fail("inconsistent_snapshot");
  } else if (!Number.isSafeInteger(record.ageSeconds)
    || record.ageSeconds < 0
    || record.ageSeconds !== generatedAtUnix - lastVerifiedAtUnix) {
    fail("inconsistent_snapshot");
  }
  if (record.status === "fresh_verified"
    && (record.freshnessState !== "fresh" || lastVerifiedAtUnix === null)) {
    fail("unsupported_source_health_value");
  }
  if (record.status === "stale_verified"
    && (!["stale", "expired"].includes(record.freshnessState) || lastVerifiedAtUnix === null)) {
    fail("unsupported_source_health_value");
  }

  if (typeof record.absenceClaimAllowed !== "boolean"
    || typeof record.teamsAbsenceClaimAllowed !== "boolean"
    || record.absenceClaimAllowed !== false
    || record.teamsAbsenceClaimAllowed !== false) {
    fail("unsupported_source_health_value");
  }

  if (sourceId !== "manual") {
    const expectedCoverage = COVERAGE_CLAIMS[sourceId];
    if (!(record.coverageClaim === null || record.coverageClaim === expectedCoverage)) {
      fail("unsupported_source_health_value");
    }
  } else if (!(record.coverageClaim === null || isSafeScope(record.coverageClaim))) {
    fail("unsupported_source_health_value");
  }

  if (!Array.isArray(record.limitations)
    || record.limitations.length > ACADEMIC_REFRESH_LIMITS.maxLimitationsPerSource) {
    fail("unsupported_source_health_value");
  }
  const seen = new Set();
  for (const code of record.limitations) {
    if (typeof code !== "string" || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(code) || seen.has(code)) {
      fail("unsupported_source_health_value");
    }
    if (enforceClosedLimitations && !LIMITATION_DOMAINS[sourceId].has(code)) {
      fail("unsupported_source_health_value");
    }
    seen.add(code);
  }
  requireStatusLimitation(record);
}

function requireStatusLimitation(record) {
  const required = {
    refresh_unavailable: "current_refresh_unavailable",
    refresh_failed: "current_refresh_failed",
    stale_verified: "verified_state_stale",
    uninitialized: "source_uninitialized",
    not_connected: "source_not_connected",
  }[record.status];
  if (required && !record.limitations.includes(required)) fail("unsupported_source_health_value");
}

function validateGmailAuthorityBoundary(gmail) {
  if (gmail === null || gmail === undefined) return;
  const view = requirePlainObject(gmail, "morningShadowReadModel.gmail");
  if (view.version !== GMAIL_READ_MODEL_VERSION
    || view.semanticContentAvailable !== false
    || view.semanticRecognitionAuthorized !== false
    || view.instructionAuthority !== "none"
    || view.externalWriteAuthorized !== false) {
    fail("inconsistent_snapshot");
  }
}

function candidateContent(candidateById, id) {
  const candidate = candidateById.get(id);
  if (!candidate || candidate.id !== id || candidate.kind !== id || !isPlainObject(candidate.content)) {
    fail("canonical_delta_rejected");
  }
  return candidate.content;
}

function publicSourceRecord(record) {
  return Object.freeze({
    sourceId: record.sourceId,
    status: record.status,
    refreshAttempted: record.refreshAttempted,
    refreshSucceeded: record.refreshSucceeded,
    lastVerifiedAtUnix: record.lastVerifiedAtUnix,
    ageSeconds: record.ageSeconds,
    freshnessState: record.freshnessState,
    coverageClaim: record.coverageClaim,
    absenceClaimAllowed: record.absenceClaimAllowed,
    limitations: Object.freeze([...record.limitations]),
  });
}

function buildCoverage(sources) {
  const complete = sources.every((record) => record.status === "fresh_verified"
    && record.coverageClaim !== null
    && record.limitations.length === 0);
  const represented = sources.some((record) => !["not_connected", "uninitialized"].includes(record.status));
  return Object.freeze({
    state: complete ? "complete" : represented ? "partial" : "insufficient",
    sourceOrder: SOURCE_ORDER,
    freshVerifiedSources: Object.freeze(sources
      .filter((record) => record.status === "fresh_verified")
      .map((record) => record.sourceId)),
    limitedSources: Object.freeze(sources
      .filter((record) => record.status !== "fresh_verified" || record.limitations.length > 0)
      .map((record) => record.sourceId)),
  });
}

function buildWarnings(sources) {
  const warnings = [];
  for (const sourceId of SOURCE_ORDER) {
    const source = sources.find((item) => item.sourceId === sourceId);
    const codes = [...source.limitations];
    if (sourceId === "gmail") codes.push("gmail_semantic_content_not_authorized");
    codes.sort(compareText);
    for (const code of codes) warnings.push(Object.freeze({ sourceId, code }));
  }
  if (warnings.length > ACADEMIC_REFRESH_LIMITS.maxWarnings) fail("resource_limit_exceeded");
  return Object.freeze(warnings);
}

function sameSourceRecord(left, right) {
  for (const field of SOURCE_RECORD_FIELDS) {
    if (field === "limitations") {
      if (left.limitations.length !== right.limitations.length) return false;
      for (let index = 0; index < left.limitations.length; index += 1) {
        if (left.limitations[index] !== right.limitations[index]) return false;
      }
    } else if (left[field] !== right[field]) return false;
  }
  return true;
}

function assertOutputBounds(root) {
  const bytes = Buffer.byteLength(JSON.stringify(root), "utf8");
  if (bytes > ACADEMIC_REFRESH_LIMITS.maxOutputUtf8Bytes) fail("resource_limit_exceeded");

  const stack = [{ value: root, depth: 0 }];
  const seen = new Set();
  let visitedNodes = 0;
  while (stack.length > 0) {
    const { value, depth } = stack.pop();
    visitedNodes += 1;
    if (visitedNodes > ACADEMIC_REFRESH_LIMITS.maxVisitedNodes
      || depth > ACADEMIC_REFRESH_LIMITS.maxOutputDepth) {
      fail("resource_limit_exceeded");
    }
    if (typeof value === "string") {
      if (Buffer.byteLength(value, "utf8") > ACADEMIC_REFRESH_LIMITS.maxOutputStringUtf8Bytes) {
        fail("resource_limit_exceeded");
      }
      continue;
    }
    if (value === null || typeof value !== "object") continue;
    if (seen.has(value)) fail("resource_limit_exceeded");
    seen.add(value);

    if (Array.isArray(value)) {
      if (value.length > ACADEMIC_REFRESH_LIMITS.maxOutputArrayLength) fail("resource_limit_exceeded");
      for (let index = value.length - 1; index >= 0; index -= 1) {
        stack.push({ value: value[index], depth: depth + 1 });
      }
      continue;
    }

    const keys = Object.keys(value);
    if (keys.length > ACADEMIC_REFRESH_LIMITS.maxOutputObjectKeys) fail("resource_limit_exceeded");
    for (const key of keys) {
      if (Buffer.byteLength(key, "utf8") > ACADEMIC_REFRESH_LIMITS.maxKeyUtf8Bytes) {
        fail("resource_limit_exceeded");
      }
      stack.push({ value: value[key], depth: depth + 1 });
    }
  }
}

function failureEnvelope(code) {
  const safeCode = FAILURE_CODES.has(code) ? code : "invalid_input";
  return Object.freeze({
    version: ACADEMIC_REFRESH_VERSION,
    outcome: "failed",
    failure: Object.freeze({ code: safeCode }),
  });
}

class AcademicRefreshContractError extends Error {
  constructor(code) {
    super(code);
    this.name = "AcademicRefreshContractError";
    this.code = code;
  }
}

function fail(code) {
  throw new AcademicRefreshContractError(code);
}

function assertExactKeys(value, expected, field) {
  const keys = Object.keys(value);
  if (keys.length !== expected.length || expected.some((key) => !Object.hasOwn(value, key))) {
    throw new TypeError(`${field} does not match the canonical source set`);
  }
}

function assertExactFieldSet(value, expected, field) {
  const keys = Object.keys(value);
  if (keys.length !== expected.size || keys.some((key) => !expected.has(key))) {
    throw new TypeError(`${field} does not match the canonical field set`);
  }
}

function assertUnix(value, field) {
  if (!Number.isSafeInteger(value) || value < 0) throw new TypeError(`${field} must be a non-negative safe integer`);
}

function optionalUnix(value) {
  if (value === null) return null;
  if (!Number.isSafeInteger(value) || value < 0) fail("unsupported_source_health_value");
  return value;
}

function isSafeScope(value) {
  return typeof value === "string" && /^[a-z0-9][a-z0-9_.-]{0,79}$/.test(value);
}

function requirePlainObject(value, field) {
  if (!isPlainObject(value)) throw new TypeError(`${field} must be a plain object`);
  return value;
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function compareText(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function deepFreeze(root) {
  const stack = [root];
  const seen = new Set();
  while (stack.length > 0) {
    const value = stack.pop();
    if (!value || typeof value !== "object" || seen.has(value)) continue;
    seen.add(value);
    for (const child of Object.values(value)) stack.push(child);
    Object.freeze(value);
  }
  return root;
}
