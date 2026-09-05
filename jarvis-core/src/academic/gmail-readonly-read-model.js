import {
  GMAIL_HEALTH_TYPE,
  GMAIL_RECEIPT_TYPE,
  GMAIL_WORLD_STATE_SCOPE,
  GMAIL_WORLD_STATE_SOURCE,
} from "./gmail-readonly-durable-state-contract.js";

const HOUR = 3_600;

export const GMAIL_MORNING_FRESHNESS_POLICY = Object.freeze({
  id: "gmail-morning-v1",
  maxAgeSeconds: 6 * HOUR,
  coverageClaim: "gmail_query_scope_only",
});

export function buildLocalGmailReadonlyReadModel({
  store,
  account,
  nowUnix,
  policy = GMAIL_MORNING_FRESHNESS_POLICY,
} = {}) {
  if (!store) throw new TypeError("store is required");
  if (!account || typeof account !== "string") throw new TypeError("Gmail account is required");
  if (!Number.isInteger(nowUnix) || nowUnix < 0) throw new TypeError("nowUnix must be a non-negative integer");
  validatePolicy(policy);

  const identity = Object.freeze({
    sourceType: GMAIL_WORLD_STATE_SOURCE,
    sourceAccount: account,
    scope: GMAIL_WORLD_STATE_SCOPE,
  });
  const projection = store.getProjectionScope(identity);
  const checkpoint = store.getCheckpoint(identity);
  const healthRows = store.getCurrentEntities({ ...identity, entityType: GMAIL_HEALTH_TYPE });
  const receiptRows = store.getCurrentEntities({ ...identity, entityType: GMAIL_RECEIPT_TYPE });
  const health = healthRows.length === 1 && isObject(healthRows[0]?.payload) ? healthRows[0].payload : null;
  const freshness = evaluateGmailMorningFreshness({ projection, health, nowUnix, policy });
  const healthLimitations = buildHealthLimitations({ projection, healthRows, health, freshness });
  const capabilityLimitations = Object.freeze([
    Object.freeze({
      source: "gmail",
      code: "gmail_semantic_content_not_materialized",
      message: "Gmail World State currently contains privacy-minimal delivery receipts and health only; message semantics cannot become tasks, deadlines or announcements.",
    }),
  ]);
  const coverageLimitations = buildCoverageLimitations(health);

  return Object.freeze({
    version: "gmail-readonly-read-model-v1",
    identity,
    projection,
    checkpoint,
    freshness,
    receiptCount: receiptRows.length,
    healthState: safeHealthState(health?.state),
    lastSuccessfulPollUnix: optionalUnix(health?.lastSuccessfulPollUnix),
    checkedAtUnix: optionalUnix(health?.checkedAtUnix),
    currentPollMatchedMessages: nonNegativeIntegerOrZero(health?.matchedMessages),
    currentPollAcquiredMessages: nonNegativeIntegerOrZero(health?.acquiredMessages),
    currentPollDuplicateProviderIds: nonNegativeIntegerOrZero(health?.duplicateProviderIds),
    zeroMatchingMessages: health?.zeroMatchingMessages === true,
    scopeComplete: health?.scopeComplete === true,
    coverageClaim: health?.coverageClaim === policy.coverageClaim ? policy.coverageClaim : null,
    forwardingState: safeForwardingState(health?.forwardingState),
    semanticContentAvailable: false,
    semanticRecognitionAuthorized: false,
    contentTrust: "untrusted",
    instructionAuthority: "none",
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    externalWriteAuthorized: false,
    healthLimitations,
    capabilityLimitations,
    coverageLimitations,
  });
}

export function evaluateGmailMorningFreshness({ projection, health, nowUnix, policy = GMAIL_MORNING_FRESHNESS_POLICY } = {}) {
  if (!Number.isInteger(nowUnix) || nowUnix < 0) throw new TypeError("nowUnix must be a non-negative integer");
  validatePolicy(policy);
  const projectionStatus = typeof projection?.status === "string" ? projection.status : "uninitialized";
  const lastVerifiedAtUnix = optionalUnix(health?.lastSuccessfulPollUnix);

  let state;
  if (projectionStatus === "uninitialized") state = "uninitialized";
  else if (projectionStatus === "stale") state = "stale";
  else if (projectionStatus !== "verified") state = "unknown";
  else if (!health || health.state !== "healthy" || health.scopeComplete !== true) state = "incomplete";
  else if (!Number.isInteger(lastVerifiedAtUnix) || lastVerifiedAtUnix > nowUnix) state = "unknown";
  else if (nowUnix - lastVerifiedAtUnix > policy.maxAgeSeconds) state = "expired";
  else state = "fresh";

  return Object.freeze({
    policyId: policy.id,
    state,
    evaluatedAtUnix: nowUnix,
    maxAgeSeconds: policy.maxAgeSeconds,
    lastVerifiedAtUnix: Number.isInteger(lastVerifiedAtUnix) && lastVerifiedAtUnix <= nowUnix ? lastVerifiedAtUnix : null,
    ageSeconds: Number.isInteger(lastVerifiedAtUnix) && lastVerifiedAtUnix <= nowUnix ? nowUnix - lastVerifiedAtUnix : null,
  });
}

function buildHealthLimitations({ projection, healthRows, health, freshness }) {
  const limitations = [];
  if (!projection || projection.status === "uninitialized") {
    limitations.push(limitation("gmail_projection_uninitialized", "Gmail World State has not been verified yet."));
  } else if (projection.status === "stale") {
    limitations.push(limitation("gmail_projection_stale", "The latest Gmail World State refresh failed; retained bounded facts may be outdated."));
  } else if (projection.status !== "verified") {
    limitations.push(limitation("gmail_projection_unknown", "Gmail World State projection status is not verified."));
  }
  if (healthRows.length !== 1) {
    limitations.push(limitation("gmail_health_entity_count_invalid", "Exactly one Gmail acquisition health entity is required for bounded source health."));
  } else if (!health || health.state !== "healthy") {
    limitations.push(limitation("gmail_health_not_healthy", "The latest durable Gmail acquisition health is not healthy."));
  }
  if (health && health.scopeComplete !== true) {
    limitations.push(limitation("gmail_scope_incomplete", "The latest Gmail query scope was not completely acquired."));
  }
  if (freshness.state === "expired") {
    limitations.push(limitation("gmail_freshness_expired", "The last successful Gmail poll is older than the Morning Shadow freshness policy."));
  } else if (freshness.state === "unknown") {
    limitations.push(limitation("gmail_freshness_unknown", "Gmail freshness cannot be established from bounded durable state."));
  }
  return Object.freeze(limitations);
}

function buildCoverageLimitations(health) {
  const limitations = [];
  if (!health || health.forwardingState !== "verified") {
    limitations.push(limitation(
      "gmail_forwarding_coverage_unverified",
      "Gmail query health does not prove complete forwarding or Microsoft 365 / Teams message coverage.",
    ));
  }
  return Object.freeze(limitations);
}

function limitation(code, message) {
  return Object.freeze({ source: "gmail", code, message });
}

function validatePolicy(policy) {
  if (!policy || typeof policy !== "object" || typeof policy.id !== "string"
    || !Number.isInteger(policy.maxAgeSeconds) || policy.maxAgeSeconds <= 0
    || policy.coverageClaim !== "gmail_query_scope_only") {
    throw new TypeError("Gmail Morning Shadow freshness policy is invalid");
  }
}

function safeHealthState(value) {
  return ["healthy", "degraded", "unavailable", "unknown"].includes(value) ? value : "unknown";
}

function safeForwardingState(value) {
  return ["verified", "unknown", "stale", "unavailable"].includes(value) ? value : "unknown";
}

function optionalUnix(value) {
  return Number.isInteger(value) && value >= 0 ? value : null;
}

function nonNegativeIntegerOrZero(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
