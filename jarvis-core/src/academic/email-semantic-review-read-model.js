import { canonicalJson, sha256 } from "../canonical.js";
import {
  EMAIL_REVIEW_AUTHORITY_MODE,
  EMAIL_REVIEW_DOCUMENT_VERSION,
  EMAIL_REVIEW_ENTITY_TYPE,
  EMAIL_REVIEW_SCOPE,
  EMAIL_REVIEW_SOURCE,
} from "../adapters/local-email-semantic-reviews.js";
import {
  normalizeEmailSemanticReviewDecision,
  resolveEmailSemanticReview,
} from "./email-semantic-review.js";

export function buildEmailSemanticReviewReadModel({ store, account } = {}) {
  if (!store) throw new TypeError("store is required");
  if (!account || typeof account !== "string") throw new TypeError("email semantic review account is required");

  const identity = Object.freeze({
    sourceType: EMAIL_REVIEW_SOURCE,
    sourceAccount: account,
    scope: EMAIL_REVIEW_SCOPE,
  });
  const projection = store.getProjectionScope(identity);
  const checkpoint = store.getCheckpoint(identity);
  const rows = store.getCurrentEntities(identity);
  const contract = validateDurableReviewSnapshot({ rows, projection, checkpoint });
  const decisions = contract.valid
    ? Object.freeze(rows.map((row) => normalizeEmailSemanticReviewDecision(row.payload)))
    : Object.freeze([]);
  const correlationAuthorityAvailable = contract.valid && projection.status === "verified";

  return Object.freeze({
    version: "email-semantic-review-read-model-v1",
    identity,
    projection,
    checkpoint,
    status: projection.status === "uninitialized"
      ? "uninitialized"
      : contract.valid
        ? projection.status
        : "incomplete",
    durableStateValid: contract.valid,
    contractFailureCodes: contract.failureCodes,
    decisionCount: contract.valid ? decisions.length : null,
    decisions,
    correlationAuthorityAvailable,
    authorityMode: correlationAuthorityAvailable ? EMAIL_REVIEW_AUTHORITY_MODE : null,
    contentTrust: "untrusted",
    reviewSourceTrust: "local_operator_asserted",
    instructionAuthority: "none",
    taskCreationAuthorized: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    limitations: buildLimitations({ projection, contract }),
  });
}

export function selectDurablyReviewedEmailCandidatesForAcademicCorrelation({
  candidates = [],
  reviewReadModel,
} = {}) {
  if (!Array.isArray(candidates)) throw new TypeError("candidates must be an array");
  if (!reviewReadModel || typeof reviewReadModel !== "object") {
    throw new TypeError("reviewReadModel is required");
  }

  if (reviewReadModel.version !== "email-semantic-review-read-model-v1"
      || reviewReadModel.durableStateValid !== true
      || reviewReadModel.status !== "verified"
      || reviewReadModel.correlationAuthorityAvailable !== true
      || !Array.isArray(reviewReadModel.decisions)) {
    return blockedSelection(candidates, "review_source_not_verified");
  }

  const authorized = [];
  const blocked = [];
  for (const candidate of candidates) {
    const outcome = resolveEmailSemanticReview({
      candidate,
      reviewDecisions: reviewReadModel.decisions,
    });
    if (outcome.academicCorrelationAuthorized) {
      const decision = reviewReadModel.decisions.find(
        (item) => item.reviewDecisionKey === outcome.reviewDecisionKey,
      );
      if (!decision) {
        throw new EmailSemanticReviewReadModelError(
          "Resolved review decision is absent from the verified durable decision set",
          "email_semantic_review_resolution_inconsistent",
        );
      }
      authorized.push(Object.freeze({
        candidate,
        reviewDecision: decision,
        review: outcome,
      }));
    } else {
      blocked.push(Object.freeze({
        candidateFamily: outcome.candidateFamily,
        candidateKey: outcome.candidateKey,
        state: outcome.state,
        limitationCodes: outcome.limitationCodes,
      }));
    }
  }

  return selectionResult({ candidates, authorized, blocked });
}

export class EmailSemanticReviewReadModelError extends Error {
  constructor(message, code = "email_semantic_review_read_model_error", cause) {
    super(message, { cause });
    this.name = "EmailSemanticReviewReadModelError";
    this.code = code;
  }
}

function validateDurableReviewSnapshot({ rows, projection, checkpoint }) {
  const failures = new Set();
  const initialized = projection?.status !== "uninitialized";

  if (!initialized) {
    if (rows.length !== 0) failures.add("uninitialized_scope_contains_entities");
    if (checkpoint !== null) failures.add("uninitialized_scope_has_checkpoint");
    return Object.freeze({
      valid: failures.size === 0,
      failureCodes: Object.freeze([...failures].sort()),
    });
  }

  if (!projection || !["verified", "stale"].includes(projection.status)
      || typeof projection.lastCompleteRunId !== "string" || projection.lastCompleteRunId.length === 0
      || !isTimestamp(projection.updatedAt)) {
    failures.add("review_projection_invalid");
  }

  const checkpointTimestampAligned = checkpoint && projection
    && isTimestamp(checkpoint.updatedAt) && isTimestamp(projection.updatedAt)
    && (projection.status === "stale"
      ? Date.parse(checkpoint.updatedAt) <= Date.parse(projection.updatedAt)
      : checkpoint.updatedAt === projection.updatedAt);
  if (!checkpoint || typeof checkpoint !== "object"
      || typeof checkpoint.lastCompleteRunId !== "string" || checkpoint.lastCompleteRunId.length === 0
      || !isTimestamp(checkpoint.updatedAt)
      || checkpoint.lastCompleteRunId !== projection?.lastCompleteRunId
      || !checkpointTimestampAligned) {
    failures.add("review_checkpoint_invalid");
  }

  const cursor = checkpoint?.cursor;
  if (!cursor || typeof cursor !== "object"
      || cursor.document_version !== EMAIL_REVIEW_DOCUMENT_VERSION
      || cursor.authority_mode !== EMAIL_REVIEW_AUTHORITY_MODE
      || !Number.isInteger(cursor.observed_unix) || cursor.observed_unix < 0
      || !Number.isInteger(cursor.decision_count) || cursor.decision_count < 0
      || cursor.decision_count !== rows.length) {
    failures.add("review_checkpoint_contract_invalid");
  }

  const keys = new Set();
  for (const row of rows) {
    if (!row || typeof row !== "object"
        || row.entityType !== EMAIL_REVIEW_ENTITY_TYPE
        || typeof row.entityKey !== "string"
        || row.entityKey.length === 0
        || row.verificationStatus !== "verified"
        || typeof row.contentHash !== "string"
        || !row.payload || typeof row.payload !== "object" || Array.isArray(row.payload)
        || sha256(canonicalJson(row.payload)) !== row.contentHash
        || row.lastRunId !== projection?.lastCompleteRunId) {
      failures.add("review_entity_contract_invalid");
      continue;
    }

    let decision;
    try {
      decision = normalizeEmailSemanticReviewDecision(row.payload);
    } catch {
      failures.add("review_decision_integrity_invalid");
      continue;
    }

    if (canonicalJson(decision) !== canonicalJson(row.payload)) {
      failures.add("review_decision_not_canonical");
    }
    if (row.entityKey !== decision.reviewDecisionKey) {
      failures.add("review_entity_key_mismatch");
    }
    if (keys.has(row.entityKey)) failures.add("duplicate_review_entity_key");
    keys.add(row.entityKey);

    const evidence = row.evidence;
    if (!evidence || typeof evidence !== "object" || Array.isArray(evidence)
        || evidence.source !== "local_email_semantic_reviews"
        || evidence.documentVersion !== EMAIL_REVIEW_DOCUMENT_VERSION
        || evidence.authorityMode !== EMAIL_REVIEW_AUTHORITY_MODE
        || evidence.reviewDecisionKey !== decision.reviewDecisionKey
        || evidence.candidateFamily !== decision.candidateFamily
        || evidence.candidateKeyHash !== sha256(decision.candidateKey)
        || evidence.reviewedUnix !== decision.reviewedUnix
        || evidence.reviewedByHash !== sha256(decision.reviewedBy)) {
      failures.add("review_evidence_contract_invalid");
    }
  }

  return Object.freeze({
    valid: failures.size === 0,
    failureCodes: Object.freeze([...failures].sort()),
  });
}

function buildLimitations({ projection, contract }) {
  const limitations = [];
  if (!contract.valid) {
    limitations.push(limitation(
      "email_semantic_review_durable_state_invalid",
      "Durable email semantic review state failed its integrity, projection, checkpoint or evidence contract and cannot authorize correlation.",
    ));
  }
  if (!projection || projection.status === "uninitialized") {
    limitations.push(limitation(
      "email_semantic_reviews_uninitialized",
      "No complete local email semantic review decision scope has been imported.",
    ));
  } else if (projection.status === "stale") {
    limitations.push(limitation(
      "email_semantic_reviews_stale",
      "The latest local review source read failed; retained approvals cannot authorize correlation because a newer reject or supersede decision may be missing.",
    ));
  } else if (projection.status !== "verified") {
    limitations.push(limitation(
      "email_semantic_reviews_projection_unknown",
      "Email semantic review projection status is not verified.",
    ));
  }
  return Object.freeze(limitations);
}

function blockedSelection(candidates, code) {
  return selectionResult({
    candidates,
    authorized: [],
    blocked: candidates.map((candidate) => Object.freeze({
      candidateFamily: null,
      candidateKey: typeof candidate?.candidateKey === "string"
        ? candidate.candidateKey
        : typeof candidate?.noticeKey === "string"
          ? candidate.noticeKey
          : typeof candidate?.deliveryKey === "string"
            ? candidate.deliveryKey
            : null,
      state: "review_source_unavailable",
      limitationCodes: Object.freeze([code]),
    })),
  });
}

function selectionResult({ candidates, authorized, blocked }) {
  return Object.freeze({
    version: "durable-email-semantic-correlation-selection-v1",
    authorized: Object.freeze([...authorized]),
    blocked: Object.freeze([...blocked]),
    summary: Object.freeze({
      candidates: candidates.length,
      authorized: authorized.length,
      blocked: blocked.length,
    }),
    taskCreationAuthorized: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  });
}

function limitation(code, message) {
  return Object.freeze({ source: "email_semantic_reviews", code, message });
}

function isTimestamp(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}
