import assert from "node:assert/strict";
import test from "node:test";
import {
  GMAIL_MORNING_FRESHNESS_POLICY,
  buildLocalGmailReadonlyReadModel,
  evaluateGmailMorningFreshness,
} from "../src/academic/gmail-readonly-read-model.js";

const NOW = 2_000_000_000;
const freshIso = new Date((NOW - 300) * 1000).toISOString();

function healthyHealth(overrides = {}) {
  return {
    version: "gmail-readonly-health-v1",
    state: "healthy",
    checkedAtUnix: NOW - 240,
    lastSuccessfulPollUnix: NOW - 300,
    credentialsState: "present",
    forwardingState: "unknown",
    pollSucceeded: true,
    zeroMatchingMessages: false,
    scopeComplete: true,
    bodyCoverageLimited: false,
    paginationTruncated: false,
    responseTruncated: false,
    matchedMessages: 2,
    acquiredMessages: 2,
    duplicateProviderIds: 0,
    queryFamilyIds: ["academic"],
    queryPlanFingerprint: "a".repeat(64),
    previousCheckpointUnix: NOW - 86_400,
    nextCheckpointUnix: NOW - 300,
    checkpointAdvanced: true,
    failureCode: null,
    coverageClaim: "gmail_query_scope_only",
    providerContentTrust: "untrusted",
    instructionAuthority: "none",
    externalWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    healthFingerprint: "b".repeat(64),
    ...overrides,
  };
}

function storeFixture({ projectionStatus = "verified", health = healthyHealth(), receipts = 2 } = {}) {
  return {
    getProjectionScope() {
      return { status: projectionStatus, updatedAt: freshIso, lastCompleteRunId: "run-1" };
    },
    getCheckpoint() {
      return { updatedAt: freshIso, lastCompleteRunId: "run-1", cursor: {} };
    },
    getCurrentEntities({ entityType }) {
      if (entityType === "gmail_acquisition_health") {
        return health === null ? [] : [{ entityKey: "gmail-readonly-health", payload: health, evidence: {} }];
      }
      if (entityType === "gmail_delivery_receipt") {
        return Array.from({ length: receipts }, (_, index) => ({
          entityKey: `receipt:${index}`,
          payload: {
            receivedUnix: NOW - 1_000 - index,
            providerMessageId: `PRIVATE_PROVIDER_ID_${index}`,
            subject: "PRIVATE SUBJECT",
            sender: "private@example.com",
            body: "PRIVATE BODY",
          },
          evidence: { url: "https://private.example/path" },
        }));
      }
      return [];
    },
  };
}

test("healthy recent Gmail scope becomes fresh privacy-minimal Morning Shadow source", () => {
  const model = buildLocalGmailReadonlyReadModel({
    store: storeFixture(),
    account: "default",
    nowUnix: NOW,
  });

  assert.equal(model.version, "gmail-readonly-read-model-v1");
  assert.equal(model.freshness.policyId, "gmail-morning-v1");
  assert.equal(model.freshness.state, "fresh");
  assert.equal(model.freshness.ageSeconds, 300);
  assert.equal(model.receiptCount, 2);
  assert.equal(model.healthState, "healthy");
  assert.equal(model.currentPollMatchedMessages, 2);
  assert.equal(model.currentPollAcquiredMessages, 2);
  assert.equal(model.scopeComplete, true);
  assert.equal(model.coverageClaim, "gmail_query_scope_only");
  assert.equal(model.semanticContentAvailable, false);
  assert.equal(model.semanticRecognitionAuthorized, false);
  assert.equal(model.contentTrust, "untrusted");
  assert.equal(model.instructionAuthority, "none");
  assert.equal(model.absenceClaimAllowed, false);
  assert.equal(model.teamsAbsenceClaimAllowed, false);
  assert.equal(model.healthLimitations.length, 0);
  assert.ok(model.capabilityLimitations.some((item) => item.code === "gmail_semantic_content_not_materialized"));
  assert.ok(model.coverageLimitations.some((item) => item.code === "gmail_forwarding_coverage_unverified"));

  const serialized = JSON.stringify(model);
  for (const forbidden of [
    "PRIVATE_PROVIDER_ID_0",
    "PRIVATE SUBJECT",
    "private@example.com",
    "PRIVATE BODY",
    "private.example/path",
  ]) assert.equal(serialized.includes(forbidden), false);
});

test("healthy bounded zero-message poll never becomes Gmail or Teams absence authority", () => {
  const model = buildLocalGmailReadonlyReadModel({
    store: storeFixture({
      health: healthyHealth({
        zeroMatchingMessages: true,
        matchedMessages: 0,
        acquiredMessages: 0,
      }),
      receipts: 0,
    }),
    account: "default",
    nowUnix: NOW,
  });

  assert.equal(model.freshness.state, "fresh");
  assert.equal(model.zeroMatchingMessages, true);
  assert.equal(model.receiptCount, 0);
  assert.equal(model.absenceClaimAllowed, false);
  assert.equal(model.teamsAbsenceClaimAllowed, false);
});

test("old successful Gmail poll expires under explicit six-hour Morning Shadow freshness policy", () => {
  const old = NOW - GMAIL_MORNING_FRESHNESS_POLICY.maxAgeSeconds - 1;
  const model = buildLocalGmailReadonlyReadModel({
    store: storeFixture({ health: healthyHealth({ lastSuccessfulPollUnix: old }) }),
    account: "default",
    nowUnix: NOW,
  });

  assert.equal(model.freshness.state, "expired");
  assert.ok(model.healthLimitations.some((item) => item.code === "gmail_freshness_expired"));
  assert.equal(model.absenceClaimAllowed, false);
});

test("stale projection overrides otherwise healthy Gmail heartbeat", () => {
  const model = buildLocalGmailReadonlyReadModel({
    store: storeFixture({ projectionStatus: "stale" }),
    account: "default",
    nowUnix: NOW,
  });
  assert.equal(model.freshness.state, "stale");
  assert.ok(model.healthLimitations.some((item) => item.code === "gmail_projection_stale"));
});

test("missing health remains incomplete and cannot fabricate verified Gmail health", () => {
  const model = buildLocalGmailReadonlyReadModel({
    store: storeFixture({ health: null, receipts: 1 }),
    account: "default",
    nowUnix: NOW,
  });
  assert.equal(model.freshness.state, "incomplete");
  assert.equal(model.healthState, "unknown");
  assert.equal(model.lastSuccessfulPollUnix, null);
  assert.ok(model.healthLimitations.some((item) => item.code === "gmail_health_entity_count_invalid"));
  assert.equal(model.absenceClaimAllowed, false);
});

test("future Gmail verification timestamp fails freshness closed", () => {
  const result = evaluateGmailMorningFreshness({
    projection: { status: "verified" },
    health: healthyHealth({ lastSuccessfulPollUnix: NOW + 10 }),
    nowUnix: NOW,
  });
  assert.equal(result.state, "unknown");
  assert.equal(result.lastVerifiedAtUnix, null);
});
