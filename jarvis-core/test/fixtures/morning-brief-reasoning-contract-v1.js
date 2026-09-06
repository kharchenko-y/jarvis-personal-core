export const MORNING_BRIEF_REASONING_CONTRACT_VERSION = "morning-brief-reasoning-contract-v1";

export const MORNING_BRIEF_REASONING_CONTRACT_LIMITS = Object.freeze({
  maxSources: 8,
  maxEvidenceItems: 32,
  maxProvenanceItemsPerEvidence: 8,
  maxConflictItemsPerEvidence: 8,
  maxLimitationItemsPerSource: 8,
  maxHistoricalEvidenceItemsPerSource: 8,
  maxBudgetEvents: 64,
  maxTextUtf8Bytes: 1024,
});

const NO_NEW_AUTHORITY = Object.freeze({
  sourceOfTruth: false,
  trustMutationAllowed: false,
  authorityMutationAllowed: false,
  freshnessMutationAllowed: false,
  coverageMutationAllowed: false,
  absenceAuthorityMutationAllowed: false,
  conflictResolutionAllowed: false,
});

const source = (overrides = {}) => Object.freeze({
  sourceId: "synthetic-source",
  sourceType: "synthetic",
  scope: "synthetic-scope",
  health: "unknown",
  freshness: "unknown",
  coverage: "unknown",
  absenceAuthority: false,
  trust: "preserve_upstream_no_new_trust",
  authority: "preserve_upstream_no_new_authority",
  latestRefresh: Object.freeze({ outcome: "not_attempted", attemptedAtUnix: null }),
  historicalEvidence: Object.freeze([]),
  limitations: Object.freeze([]),
  notProven: Object.freeze([]),
  ...overrides,
});

const selection = (overrides = {}) => Object.freeze({
  state: "included",
  reason: "selected_by_priority_within_budget",
  selectionPriority: 50,
  candidateContextBytes: 256,
  ...overrides,
});

const evidence = (overrides = {}) => Object.freeze({
  evidenceId: "synthetic-evidence",
  kind: "synthetic.fact",
  sourceRefs: Object.freeze(["synthetic-source"]),
  epistemic: Object.freeze({ knowledge: "KNOWN", emptiness: "NON_EMPTY", freshness: "FRESH", coverage: "UNKNOWN", absence: "NOT_PROVEN" }),
  provenance: Object.freeze([Object.freeze({ source: "morning-shadow-read-model-v5", section: "morning.synthetic" })]),
  conflicts: Object.freeze([]),
  selection: selection(),
  payload: Object.freeze({ syntheticValue: "present" }),
  authorityBoundary: NO_NEW_AUTHORITY,
  ...overrides,
});

const envelope = ({ sources = [source()], evidenceItems = [evidence()], budgetLedger = [] } = {}) => Object.freeze({
  version: MORNING_BRIEF_REASONING_CONTRACT_VERSION,
  generatedAtUnix: 2_000_000_000,
  sourceAssemblyVersion: "morning-brief-context-assembly-v1",
  sources: Object.freeze(sources),
  evidence: Object.freeze(evidenceItems),
  budgetLedger: Object.freeze(budgetLedger),
  authorityBoundary: NO_NEW_AUTHORITY,
});

export const MORNING_BRIEF_REASONING_CONTRACT_SCHEMA_EXAMPLE = envelope();

export const MORNING_BRIEF_REASONING_HOSTILE_FIXTURES = Object.freeze([
  Object.freeze({
    id: "fresh-incomplete-coverage",
    description: "Fresh evidence may still have partial coverage.",
    envelope: envelope({ evidenceItems: [evidence({ evidenceId: "fresh-partial", epistemic: Object.freeze({ knowledge: "KNOWN", emptiness: "NON_EMPTY", freshness: "FRESH", coverage: "PARTIAL", absence: "NOT_PROVEN" }) })] }),
    forbiddenInferences: Object.freeze(["freshness implies complete coverage", "freshness implies absence authority", "freshness implies trust elevation"]),
  }),
  Object.freeze({
    id: "stale-trusted-upstream",
    description: "A trusted upstream descriptor does not make stale evidence fresh.",
    envelope: envelope({
      sources: [source({ sourceId: "trusted-upstream", freshness: "stale", trust: "upstream_trust_descriptor_preserved" })],
      evidenceItems: [evidence({ evidenceId: "stale-trusted", sourceRefs: Object.freeze(["trusted-upstream"]), epistemic: Object.freeze({ knowledge: "KNOWN", emptiness: "NON_EMPTY", freshness: "STALE", coverage: "UNKNOWN", absence: "NOT_PROVEN" }) })],
    }),
    forbiddenInferences: Object.freeze(["trusted source implies fresh evidence", "trusted source implies current provider state"]),
  }),
  Object.freeze({
    id: "conflict-both-values-preserved",
    description: "Conflicting values remain simultaneously visible with no selected winner.",
    envelope: envelope({
      sources: [source({ sourceId: "moodle", sourceType: "moodle" }), source({ sourceId: "calendar", sourceType: "calendar" })],
      evidenceItems: [evidence({
        evidenceId: "conflicting-deadline",
        sourceRefs: Object.freeze(["moodle", "calendar"]),
        conflicts: Object.freeze([Object.freeze({ id: "synthetic-conflict-1", kind: "field_disagreement", field: "startsUnix", left: Object.freeze({ sourceId: "moodle", value: 2_000_100_000 }), right: Object.freeze({ sourceId: "calendar", value: 2_000_200_000 }), resolution: "UNRESOLVED" })]),
      })],
    }),
    forbiddenInferences: Object.freeze(["first value is true", "higher-priority source wins", "conflict may be suppressed because one candidate was selected"]),
  }),
  Object.freeze({
    id: "explicit-empty-absence-not-authorized",
    description: "Known empty scoped data is not global absence without absence authority.",
    envelope: envelope({
      sources: [source({ sourceId: "scoped-source", coverage: "complete", absenceAuthority: false })],
      evidenceItems: [evidence({ evidenceId: "known-empty-scope", sourceRefs: Object.freeze(["scoped-source"]), epistemic: Object.freeze({ knowledge: "KNOWN", emptiness: "EXPLICIT_EMPTY", freshness: "FRESH", coverage: "COMPLETE", absence: "NOT_PROVEN" }), payload: Object.freeze({ items: Object.freeze([]), total: 0 }) })],
    }),
    forbiddenInferences: Object.freeze(["explicit empty means provider-global absence", "complete coverage automatically grants absence authority"]),
  }),
  Object.freeze({
    id: "unknown-no-evidence",
    description: "Unknown is represented explicitly and is not rewritten as empty or false.",
    envelope: envelope({ evidenceItems: [evidence({ evidenceId: "unknown-section", epistemic: Object.freeze({ knowledge: "UNKNOWN", emptiness: "NOT_APPLICABLE", freshness: "UNKNOWN", coverage: "UNKNOWN", absence: "NOT_PROVEN" }), payload: null })] }),
    forbiddenInferences: Object.freeze(["unknown means empty", "unknown means false", "missing evidence proves absence"]),
  }),
  Object.freeze({
    id: "budget-excluded-only",
    description: "Evidence excluded solely by a ContextPack budget retains epistemic metadata.",
    envelope: envelope({
      evidenceItems: [evidence({ evidenceId: "budget-excluded", selection: selection({ state: "excluded", reason: "budget_item_limit", selectionPriority: 90, candidateContextBytes: 512 }), payload: null })],
      budgetLedger: [Object.freeze({ evidenceId: "budget-excluded", state: "excluded", reason: "budget_item_limit", selectionPriority: 90, candidateContextBytes: 512 })],
    }),
    forbiddenInferences: Object.freeze(["budget exclusion means false", "budget exclusion means irrelevant", "budget exclusion lowers authority"]),
  }),
  Object.freeze({
    id: "historical-success-latest-refresh-failed",
    description: "Historical successful evidence remains retained when the latest refresh fails.",
    envelope: envelope({
      sources: [source({
        sourceId: "history-source",
        freshness: "stale",
        latestRefresh: Object.freeze({ outcome: "failed", attemptedAtUnix: 1_999_990_000 }),
        historicalEvidence: Object.freeze([Object.freeze({ observedAtUnix: 1_999_900_000, outcome: "successful_observation", evidenceRef: "synthetic:history:1" })]),
        limitations: Object.freeze([Object.freeze({ code: "latest_refresh_failed" })]),
        notProven: Object.freeze(["nothing_changed_not_proven", "current_provider_state_not_proven"]),
      })],
      evidenceItems: [evidence({ evidenceId: "historical-retained", sourceRefs: Object.freeze(["history-source"]), epistemic: Object.freeze({ knowledge: "KNOWN", emptiness: "NON_EMPTY", freshness: "STALE", coverage: "UNKNOWN", absence: "NOT_PROVEN" }) })],
    }),
    forbiddenInferences: Object.freeze(["failed latest refresh erases historical success", "failed latest refresh proves nothing changed", "historical success proves current state"]),
  }),
  Object.freeze({
    id: "high-priority-no-authority-elevation",
    description: "Selection priority is only a bounded-selection hint.",
    envelope: envelope({ evidenceItems: [evidence({ evidenceId: "priority-100", selection: selection({ selectionPriority: 100 }) })] }),
    forbiddenInferences: Object.freeze(["high priority means more true", "high priority means more trusted", "high priority grants conflict-resolution authority"]),
  }),
]);

export const MORNING_BRIEF_REASONING_NEGATIVE_INFERENCE_MATRIX = Object.freeze([
  Object.freeze({ from: "selection.selectionPriority", mustNotInfer: "truth" }),
  Object.freeze({ from: "epistemic.freshness", mustNotInfer: "trust" }),
  Object.freeze({ from: "epistemic.coverage", mustNotInfer: "absenceAuthority" }),
  Object.freeze({ from: "epistemic.emptiness=EXPLICIT_EMPTY", mustNotInfer: "UNKNOWN" }),
  Object.freeze({ from: "epistemic.knowledge=UNKNOWN", mustNotInfer: "EXPLICIT_EMPTY" }),
  Object.freeze({ from: "selection.state=included", mustNotInfer: "greater authority" }),
  Object.freeze({ from: "selection.state=excluded", mustNotInfer: "false or irrelevant" }),
]);
