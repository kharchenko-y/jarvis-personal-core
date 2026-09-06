import { canonicalJson } from "../canonical.js";

export const CONTEXT_PACK_VERSION = "context-pack-v1";
export const CONTEXT_PACK_BUDGET_UNIT = "canonical_utf8_bytes";

const KNOWLEDGE_STATES = new Set(["KNOWN", "UNKNOWN"]);
const FRESHNESS_STATES = new Set(["FRESH", "STALE", "EXPIRED", "UNKNOWN"]);
const COVERAGE_STATES = new Set(["COMPLETE", "PARTIAL", "UNKNOWN"]);

export function buildContextPack({ candidates = [], budget } = {}) {
  if (!Array.isArray(candidates)) {
    throw invalid("candidates must be an array", "invalid_context_pack_candidates");
  }

  const normalizedBudget = normalizeBudget(budget);
  const normalizedCandidates = candidates.map((candidate, index) => normalizeCandidate(candidate, index));
  assertUniqueCandidateIds(normalizedCandidates);

  const ordered = [...normalizedCandidates].sort(compareCandidates);
  const included = [];
  const excluded = [];
  let usedContextBytes = 0;

  for (const candidate of ordered) {
    const candidateContextBytes = contextBytes(candidate);

    if (included.length >= normalizedBudget.maxItems) {
      excluded.push(exclusion(candidate, "budget_item_limit", candidateContextBytes, usedContextBytes));
      continue;
    }

    if (candidateContextBytes > normalizedBudget.maxContextBytes) {
      excluded.push(exclusion(candidate, "candidate_exceeds_byte_budget", candidateContextBytes, usedContextBytes));
      continue;
    }

    if (usedContextBytes + candidateContextBytes > normalizedBudget.maxContextBytes) {
      excluded.push(exclusion(candidate, "remaining_byte_budget_insufficient", candidateContextBytes, usedContextBytes));
      continue;
    }

    included.push(Object.freeze({
      candidate,
      inclusion: Object.freeze({
        reason: "selected_by_priority_within_budget",
        selectionPriority: candidate.selectionPriority,
        contextBytes: candidateContextBytes,
      }),
    }));
    usedContextBytes += candidateContextBytes;
  }

  const includedIds = new Set(included.map((entry) => entry.candidate.id));
  const safetyLedger = ordered
    .filter(hasExplicitSafetySignal)
    .map((candidate) => Object.freeze({
      candidateId: candidate.id,
      included: includedIds.has(candidate.id),
      knowledgeState: candidate.state.knowledge,
      freshnessState: candidate.state.freshness,
      coverageState: candidate.state.coverage,
      conflicts: candidate.conflicts,
    }));

  const pack = {
    version: CONTEXT_PACK_VERSION,
    sourceOfTruth: false,
    authorityMutationAllowed: false,
    freshnessMutationAllowed: false,
    budget: Object.freeze({
      unit: CONTEXT_PACK_BUDGET_UNIT,
      maxItems: normalizedBudget.maxItems,
      maxContextBytes: normalizedBudget.maxContextBytes,
      scope: "included_candidate_payload_only",
      tokenizerAdapter: null,
      tokenBudgetClaimed: false,
      diagnosticsBudgeted: false,
    }),
    usage: Object.freeze({
      includedItems: included.length,
      excludedItems: excluded.length,
      contextBytes: usedContextBytes,
      remainingContextBytes: normalizedBudget.maxContextBytes - usedContextBytes,
    }),
    included,
    excluded,
    safetyLedger,
  };

  return deepFreeze(pack);
}

export class ContextPackError extends Error {
  constructor(message, code = "context_pack_error", cause) {
    super(message, { cause });
    this.name = "ContextPackError";
    this.code = code;
  }
}

function normalizeBudget(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw invalid("budget must be an object", "invalid_context_pack_budget");
  }
  const maxItems = requiredNonNegativeSafeInteger(value.maxItems, "budget.maxItems");
  const maxContextBytes = requiredNonNegativeSafeInteger(value.maxContextBytes, "budget.maxContextBytes");
  return Object.freeze({ maxItems, maxContextBytes });
}

function normalizeCandidate(value, index) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw invalid(`candidate at index ${index} must be an object`, "invalid_context_pack_candidate");
  }

  const id = requiredText(value.id, 240, `candidate[${index}].id`);
  const kind = requiredText(value.kind, 120, `candidate[${index}].kind`);
  const selectionPriority = requiredNonNegativeSafeInteger(
    value.selectionPriority,
    `candidate[${index}].selectionPriority`,
  );

  const state = normalizeState(value.state, index);
  const trust = requiredText(value.trust, 160, `candidate[${index}].trust`);
  const authority = requiredText(value.authority, 160, `candidate[${index}].authority`);
  const provenance = normalizeProvenance(value.provenance, index);
  const conflicts = normalizeConflicts(value.conflicts ?? [], index);
  const content = cloneJsonValue(value.content, `candidate[${index}].content`);

  return deepFreeze({
    id,
    kind,
    selectionPriority,
    state,
    trust,
    authority,
    provenance,
    conflicts,
    content,
  });
}

function normalizeState(value, index) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw invalid(`candidate[${index}].state must be an object`, "invalid_context_pack_state");
  }

  const knowledge = requiredEnum(value.knowledge, KNOWLEDGE_STATES, `candidate[${index}].state.knowledge`);
  const freshness = requiredEnum(value.freshness, FRESHNESS_STATES, `candidate[${index}].state.freshness`);
  const coverage = requiredEnum(value.coverage, COVERAGE_STATES, `candidate[${index}].state.coverage`);

  return Object.freeze({ knowledge, freshness, coverage });
}

function normalizeProvenance(value, index) {
  if (!Array.isArray(value) || value.length === 0) {
    throw invalid(`candidate[${index}].provenance must be a non-empty array`, "invalid_context_pack_provenance");
  }

  return value.map((entry, provenanceIndex) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw invalid(
        `candidate[${index}].provenance[${provenanceIndex}] must be an object`,
        "invalid_context_pack_provenance",
      );
    }
    requiredText(entry.source, 200, `candidate[${index}].provenance[${provenanceIndex}].source`);
    return deepFreeze(cloneJsonValue(entry, `candidate[${index}].provenance[${provenanceIndex}]`));
  });
}

function normalizeConflicts(value, index) {
  if (!Array.isArray(value)) {
    throw invalid(`candidate[${index}].conflicts must be an array`, "invalid_context_pack_conflicts");
  }

  const seen = new Set();
  return value.map((entry, conflictIndex) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw invalid(
        `candidate[${index}].conflicts[${conflictIndex}] must be an object`,
        "invalid_context_pack_conflicts",
      );
    }
    const id = requiredText(entry.id, 240, `candidate[${index}].conflicts[${conflictIndex}].id`);
    if (seen.has(id)) {
      throw invalid(`duplicate conflict id ${id} for candidate at index ${index}`, "duplicate_context_pack_conflict_id");
    }
    seen.add(id);
    return deepFreeze(cloneJsonValue(entry, `candidate[${index}].conflicts[${conflictIndex}]`));
  });
}

function assertUniqueCandidateIds(candidates) {
  const seen = new Set();
  for (const candidate of candidates) {
    if (seen.has(candidate.id)) {
      throw invalid(`duplicate candidate id ${candidate.id}`, "duplicate_context_pack_candidate_id");
    }
    seen.add(candidate.id);
  }
}

function compareCandidates(left, right) {
  if (left.selectionPriority !== right.selectionPriority) {
    return right.selectionPriority - left.selectionPriority;
  }
  if (left.id === right.id) return 0;
  return left.id < right.id ? -1 : 1;
}

function contextBytes(candidate) {
  return Buffer.byteLength(canonicalJson(candidate), "utf8");
}

function exclusion(candidate, reason, candidateContextBytes, usedContextBytes) {
  return Object.freeze({
    candidateId: candidate.id,
    reason,
    selectionPriority: candidate.selectionPriority,
    candidateContextBytes,
    usedContextBytesAtDecision: usedContextBytes,
    state: candidate.state,
    conflictIds: candidate.conflicts.map((conflict) => conflict.id),
  });
}

function hasExplicitSafetySignal(candidate) {
  return candidate.state.knowledge === "UNKNOWN"
    || candidate.state.freshness === "STALE"
    || candidate.state.freshness === "EXPIRED"
    || candidate.state.freshness === "UNKNOWN"
    || candidate.state.coverage === "PARTIAL"
    || candidate.state.coverage === "UNKNOWN"
    || candidate.conflicts.length > 0;
}

function cloneJsonValue(value, label) {
  assertJsonValue(value, label, new Set());
  return JSON.parse(canonicalJson(value));
}

function assertJsonValue(value, label, seen) {
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw invalid(`${label} must contain only finite JSON numbers`, "invalid_context_pack_json");
    return;
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) throw invalid(`${label} must not contain cycles`, "invalid_context_pack_json");
    seen.add(value);
    value.forEach((entry, index) => assertJsonValue(entry, `${label}[${index}]`, seen));
    seen.delete(value);
    return;
  }
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    if (seen.has(value)) throw invalid(`${label} must not contain cycles`, "invalid_context_pack_json");
    seen.add(value);
    for (const [key, entry] of Object.entries(value)) {
      assertJsonValue(entry, `${label}.${key}`, seen);
    }
    seen.delete(value);
    return;
  }
  throw invalid(`${label} must be JSON-safe`, "invalid_context_pack_json");
}

function requiredText(value, maxLength, label) {
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength) {
    throw invalid(`${label} must be a non-empty string up to ${maxLength} characters`, "invalid_context_pack_text");
  }
  return value;
}

function requiredEnum(value, allowed, label) {
  if (!allowed.has(value)) {
    throw invalid(`${label} is invalid`, "invalid_context_pack_state");
  }
  return value;
}

function requiredNonNegativeSafeInteger(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw invalid(`${label} must be a non-negative safe integer`, "invalid_context_pack_integer");
  }
  return value;
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const entry of Object.values(value)) deepFreeze(entry);
  return Object.freeze(value);
}

function invalid(message, code, cause) {
  return new ContextPackError(message, code, cause);
}
