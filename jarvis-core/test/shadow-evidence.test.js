import assert from "node:assert/strict";
import test from "node:test";
import { buildAcademicShadowEvidence } from "../src/academic/shadow-evidence.js";

function fixture({ freshness = "fresh", timestampUnix = 2_000_100_000, ageSeconds = 60 } = {}) {
  const plan = {
    executionPolicy: "dry_run_only",
    executionAuthorized: false,
    freshnessPolicyId: "academic-v1",
    workloadFreshness: freshness,
    steps: [{
      source: "assignments",
      decision: freshness === "fresh" ? "skip" : "refresh",
      reason: freshness === "fresh" ? "within_freshness_ttl" : "freshness_ttl_exceeded",
      capabilityState: "runtime_verified",
      dependencies: ["courses"],
      replanAfterRefresh: false,
    }],
    blockedCapabilities: [{
      capability: "grades",
      advertisedStatus: "available",
      effectiveStatus: "runtime_denied",
      runtimeStatus: "denied",
      errorCode: "nopermissions",
      missingFunctions: [],
    }],
  };
  const brief = {
    freshness,
    freshnessPolicyId: "academic-v1",
    horizonDays: 14,
    sourceFreshness: {
      assignments: {
        state: freshness,
        reason: freshness === "fresh" ? "within_freshness_ttl" : "freshness_ttl_exceeded",
        requiredForWorkload: true,
        projectionStatus: "verified",
        ageSeconds,
        expiresAtUnix: 2_000_200_000,
      },
    },
    coverage: { assignments: "verified", grades: "runtime_denied" },
    summary: { actionRequired: 1, sourceConflictCandidates: 0 },
    attention: { assignmentsDueWithin24Hours: 0 },
    nextItems: [{
      kind: "assignment",
      id: 10,
      courseId: 1,
      name: "Task",
      actionState: "action_required",
      completionState: "not_submitted",
      timing: "upcoming",
      timestampUnix,
      deadlineKind: "due",
    }],
    undatedActions: [],
    sourceConflicts: [],
    limitations: [{ source: "grades", code: "runtime_capability_denied" }],
  };
  const replay = {
    matched: true,
    actualDigest: "abc123",
    expectedDigest: "abc123",
    replayableScopes: 8,
    replayableEntities: 227,
  };
  const database = {
    integrity: "ok",
    schemaVersion: 3,
    runs: 15,
    events: 269,
    checkpoints: 8,
    currentEntities: 227,
    projectionScopes: 8,
    scopeCommits: 8,
    staleProjectionScopes: 0,
    activeLocks: 0,
  };
  return { plan, brief, replay, database };
}

test("evidence fingerprint ignores generated time and age-only drift", () => {
  const firstFixture = fixture({ ageSeconds: 60 });
  const secondFixture = fixture({ ageSeconds: 120 });

  const first = buildAcademicShadowEvidence({
    generatedAtUnix: 2_000_000_000,
    ...firstFixture,
  });
  const second = buildAcademicShadowEvidence({
    generatedAtUnix: 2_000_000_060,
    ...secondFixture,
  });

  assert.equal(first.contentFingerprint, second.contentFingerprint);
  assert.equal(first.worldStateDigest, "abc123");
  assert.equal(first.replayMatched, true);
});

test("meaningful action deadline change changes fingerprint", () => {
  const first = buildAcademicShadowEvidence({
    generatedAtUnix: 2_000_000_000,
    ...fixture({ timestampUnix: 2_000_100_000 }),
  });
  const second = buildAcademicShadowEvidence({
    generatedAtUnix: 2_000_000_000,
    ...fixture({ timestampUnix: 2_000_100_001 }),
  });

  assert.notEqual(first.contentFingerprint, second.contentFingerprint);
});

test("freshness state change changes fingerprint even when World State digest is identical", () => {
  const first = buildAcademicShadowEvidence({
    generatedAtUnix: 2_000_000_000,
    ...fixture({ freshness: "fresh" }),
  });
  const secondFixture = fixture({ freshness: "expired" });
  secondFixture.brief.limitations.push({ source: "assignments", code: "freshness_expired" });
  const second = buildAcademicShadowEvidence({
    generatedAtUnix: 2_000_000_100,
    ...secondFixture,
  });

  assert.equal(first.worldStateDigest, second.worldStateDigest);
  assert.notEqual(first.contentFingerprint, second.contentFingerprint);
});

test("replay divergence changes fingerprint and is preserved as evidence", () => {
  const goodFixture = fixture();
  const badFixture = fixture();
  badFixture.replay = {
    ...badFixture.replay,
    matched: false,
    actualDigest: "different",
  };

  const good = buildAcademicShadowEvidence({ generatedAtUnix: 2_000_000_000, ...goodFixture });
  const bad = buildAcademicShadowEvidence({ generatedAtUnix: 2_000_000_000, ...badFixture });

  assert.equal(good.replayMatched, true);
  assert.equal(bad.replayMatched, false);
  assert.notEqual(good.contentFingerprint, bad.contentFingerprint);
});
