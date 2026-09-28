import test from "node:test";
import assert from "node:assert/strict";
import {
  ACADEMIC_REFRESH_MCP_WIRE_V2_VERSION,
  AcademicRefreshMcpContractError,
  buildAcademicWireObject,
  buildAcademicWireObjectV2,
  buildAdapterFailureWireObjectV2,
  buildRuntimeBoundary,
  toolResultFromPublicObjectV2,
  validatePublicWireObject,
  validatePublicWireObjectV2,
} from "../src/mcp/academic-refresh-contract.js";

function runtimeBoundary() {
  return buildRuntimeBoundary({
    storeRole: "test",
    calendarMode: "disabled",
    gmailMode: "disabled",
  }, {
    representations: { moodle: "represented", calendar: "disabled", gmail: "disabled" },
  });
}

function emptyCollection() {
  return { available: true, total: 0, retained: 0, truncated: false, items: [] };
}

function reviewCollection() {
  return {
    available: true,
    version: "academic-deadline-review-v1",
    policyId: "academic-deadline-review-policy-v1",
    generatedAtUnix: 10_000,
    scope: "existing_detector_evidence_among_outstanding_assignments_current_local_snapshot",
    academicTimeZone: "Europe/Vilnius",
    total: 1,
    retained: 1,
    omitted: 0,
    truncated: false,
    absenceClaimAllowed: false,
    rawTemporalActionRequired: { overdue: 1, dueWithin24Hours: 0 },
    planningApplicableReview: { overdue: 1, dueWithin24Hours: 0 },
    remainderNotPlanningApplicable: { overdue: 0, dueWithin24Hours: 0 },
    items: [{
      assignmentId: 1,
      courseId: 10,
      courseName: "Arqus",
      name: "3rd Self-reflection until 21st of December",
      actionState: "action_required",
      rawTiming: "overdue_open",
      effectiveDeadlineUnix: 9_000,
      deadlineKind: "due",
      sourceConflictKind: "title_structured_deadline_conflict",
      detectionConfidence: "high",
      planningApplicability: "applicable_current_effective_deadline",
      reviewRequired: true,
      winnerSelected: false,
      urgencyAdjustmentAuthorized: false,
    }],
  };
}

function source(sourceId, coverageClaim) {
  return {
    sourceId,
    status: "fresh_verified",
    refreshAttempted: false,
    refreshSucceeded: false,
    lastVerifiedAtUnix: 9_900,
    ageSeconds: 100,
    freshnessState: "fresh",
    coverageClaim,
    absenceClaimAllowed: false,
    limitations: [],
  };
}

function coreV2() {
  const compatible = { state: "compatible", reasonCodes: [] };
  return {
    version: "academic-refresh-v2",
    outcome: "success",
    generatedAtUnix: 10_000,
    readSemantics: {
      mode: "read_current_admitted_state",
      providerAcquisitionPerformed: false,
      checkpointComparisonPerformed: false,
      temporalDeltaComputed: false,
      noChangesClaimAllowed: false,
      generatedAtUnixMeaning: "evaluation_materialization_time",
      sourceLastVerifiedAtUnixMeaning: "provider_verification_time_when_available",
    },
    sourceSnapshot: {
      readModelVersion: "morning-shadow-read-model-v5",
      briefVersion: "morning-shadow-v5",
      sourceHealthVersion: "morning-source-health-v1",
    },
    coverage: {
      dimension: "admitted_read_health_view",
      state: "complete",
      semanticAcademicCoverage: "not_proven",
      gmailSemanticCoverage: "not_proven",
      gmailForwardingTeamsCoverage: "not_proven",
      globalAbsenceClaimAllowed: false,
      sourceOrder: ["moodle", "calendar", "gmail"],
      freshVerifiedSources: ["moodle", "calendar", "gmail"],
      limitedSources: [],
    },
    sourceHealthCompatibility: {
      version: "academic-refresh-source-health-compatibility-v1",
      producerVersion: "morning-source-health-v1",
      olderConsumerDomainsWidened: false,
      sources: ["moodle", "calendar", "gmail"].map((sourceId) => ({
        sourceId,
        academicRefreshV1: compatible,
        morningBriefSourceHealthAdapterV1: compatible,
        morningBriefReasoningProjectionV1: compatible,
      })),
    },
    sources: [
      source("moodle", "moodle_world_state_bounded_scopes"),
      source("calendar", "calendar_world_state_bounded_scopes"),
      source("gmail", "gmail_query_scope_only"),
    ],
    currentAdmittedState: {
      moodle: {
        urgentItems: emptyCollection(),
        nextActions: emptyCollection(),
        announcements: emptyCollection(),
        signals: { available: true, activityCompletion: null, courseUpdates: null },
        deadlineConflictReviews: reviewCollection(),
      },
      calendar: {
        schedule: { available: false },
        referenceSchedule: { available: false },
      },
      gmail: {
        mode: "health_only",
        semanticContentAvailable: false,
        semanticRecognitionAuthorized: false,
        semanticItems: [],
      },
    },
    safetyContext: {
      viewClass: "scoped_read_current_admitted_state",
      rds3ReasoningProjectionEquivalent: false,
      selectedCandidateEnvelope: "content_only",
      contextPackSelectionPerformed: false,
      contextPackAuthorityWidened: false,
      contextPackWithheldPayloadReintroduced: false,
      omittedEvidence: [
        { family: "morning.conflicts", state: "not_included_not_absent" },
        { family: "morning.limitations", state: "not_included_not_absent" },
        { family: "morning.cross_source_academic", state: "not_included_not_absent" },
        { family: "morning.manual_commitments", state: "not_included_not_absent" },
      ],
    },
    warnings: [{ sourceId: "gmail", code: "gmail_semantic_content_not_authorized" }],
  };
}

test("v2 wire explicitly carries review inventory and retains conflict noncoverage marker", () => {
  const wire = buildAcademicWireObjectV2({ academicRefresh: coreV2(), runtimeBoundary: runtimeBoundary() });
  assert.equal(wire.version, ACADEMIC_REFRESH_MCP_WIRE_V2_VERSION);
  assert.equal(wire.academicRefresh.version, "academic-refresh-v2");
  assert.equal(wire.academicRefresh.currentAdmittedState.moodle.deadlineConflictReviews.total, 1);
  assert.deepEqual(
    wire.academicRefresh.safetyContext.omittedEvidence[0],
    { family: "morning.conflicts", state: "not_included_not_absent" },
  );
  assert.deepEqual(validatePublicWireObjectV2(wire), wire);
});

test("v2 structured/text result validates one explicit v2 object", () => {
  const wire = buildAcademicWireObjectV2({ academicRefresh: coreV2(), runtimeBoundary: runtimeBoundary() });
  const result = toolResultFromPublicObjectV2(wire);
  assert.equal(result.isError, false);
  assert.equal(result.structuredContent.version, "academic-refresh-mcp-wire-v2");
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
});

test("legacy v1 validator rejects v2 wire and v2 validator rejects v1 wire", () => {
  const v2 = buildAcademicWireObjectV2({ academicRefresh: coreV2(), runtimeBoundary: runtimeBoundary() });
  assert.throws(() => validatePublicWireObject(v2), AcademicRefreshMcpContractError);

  const v1core = structuredClone(coreV2());
  v1core.version = "academic-refresh-v1";
  delete v1core.currentAdmittedState.moodle.deadlineConflictReviews;
  const v1 = buildAcademicWireObject({ academicRefresh: v1core, runtimeBoundary: runtimeBoundary() });
  assert.throws(() => validatePublicWireObjectV2(v1), AcademicRefreshMcpContractError);
});

test("v2 wire rejects silent removal or authority widening of review contract", () => {
  const missing = coreV2();
  delete missing.currentAdmittedState.moodle.deadlineConflictReviews;
  assert.throws(
    () => buildAcademicWireObjectV2({ academicRefresh: missing, runtimeBoundary: runtimeBoundary() }),
    AcademicRefreshMcpContractError,
  );

  const widened = coreV2();
  widened.currentAdmittedState.moodle.deadlineConflictReviews.absenceClaimAllowed = true;
  assert.throws(
    () => buildAcademicWireObjectV2({ academicRefresh: widened, runtimeBoundary: runtimeBoundary() }),
    AcademicRefreshMcpContractError,
  );

  const winner = coreV2();
  winner.currentAdmittedState.moodle.deadlineConflictReviews.items[0].winnerSelected = true;
  assert.throws(
    () => buildAcademicWireObjectV2({ academicRefresh: winner, runtimeBoundary: runtimeBoundary() }),
    AcademicRefreshMcpContractError,
  );
});

test("v2 wire validates review arithmetic and exact retained/omitted semantics", () => {
  const badArithmetic = coreV2();
  badArithmetic.currentAdmittedState.moodle.deadlineConflictReviews.remainderNotPlanningApplicable.overdue = 1;
  assert.throws(
    () => buildAcademicWireObjectV2({ academicRefresh: badArithmetic, runtimeBoundary: runtimeBoundary() }),
    AcademicRefreshMcpContractError,
  );

  const badOmission = coreV2();
  badOmission.currentAdmittedState.moodle.deadlineConflictReviews.omitted = 1;
  assert.throws(
    () => buildAcademicWireObjectV2({ academicRefresh: badOmission, runtimeBoundary: runtimeBoundary() }),
    AcademicRefreshMcpContractError,
  );
});

test("v2 wire rejects review snapshot drift, duplicate identities and impossible applicable relations", () => {
  const drift = coreV2();
  drift.currentAdmittedState.moodle.deadlineConflictReviews.generatedAtUnix += 1;
  assert.throws(
    () => buildAcademicWireObjectV2({ academicRefresh: drift, runtimeBoundary: runtimeBoundary() }),
    AcademicRefreshMcpContractError,
  );

  const duplicate = coreV2();
  const original = duplicate.currentAdmittedState.moodle.deadlineConflictReviews.items[0];
  duplicate.currentAdmittedState.moodle.deadlineConflictReviews.total = 2;
  duplicate.currentAdmittedState.moodle.deadlineConflictReviews.retained = 2;
  duplicate.currentAdmittedState.moodle.deadlineConflictReviews.items = [
    original,
    { ...original },
  ];
  assert.throws(
    () => buildAcademicWireObjectV2({ academicRefresh: duplicate, runtimeBoundary: runtimeBoundary() }),
    AcademicRefreshMcpContractError,
  );

  const impossible = coreV2();
  impossible.currentAdmittedState.moodle.deadlineConflictReviews.items[0].deadlineKind = "extension";
  assert.throws(
    () => buildAcademicWireObjectV2({ academicRefresh: impossible, runtimeBoundary: runtimeBoundary() }),
    AcademicRefreshMcpContractError,
  );
});

test("v2 wire enforces the producer total ceiling even when retained rows remain bounded", () => {
  const oversized = coreV2();
  oversized.currentAdmittedState.moodle.deadlineConflictReviews.total = 513;
  oversized.currentAdmittedState.moodle.deadlineConflictReviews.omitted = 512;
  oversized.currentAdmittedState.moodle.deadlineConflictReviews.truncated = true;
  assert.throws(
    () => buildAcademicWireObjectV2({ academicRefresh: oversized, runtimeBoundary: runtimeBoundary() }),
    AcademicRefreshMcpContractError,
  );
});

test("v2 adapter failures carry v2 wire version with no v1 downgrade", () => {
  const wire = buildAdapterFailureWireObjectV2({
    runtimeBoundary: runtimeBoundary(),
    stage: "core",
    code: "internal_transport_error",
    domainCode: null,
  });
  assert.equal(wire.version, "academic-refresh-mcp-wire-v2");
  assert.equal(wire.kind, "adapter_failure");
  assert.deepEqual(validatePublicWireObjectV2(wire), wire);
});
