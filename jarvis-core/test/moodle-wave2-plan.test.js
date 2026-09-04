import assert from "node:assert/strict";
import test from "node:test";
import { buildMoodleWave2IntegrationPlan } from "../src/academic/moodle-wave2-plan.js";
import { MOODLE_CANDIDATE_READ_SURFACES } from "../../vu-moodle-connector/src/candidate-surfaces.js";

function snapshot() {
  return {
    advertisedFunctionList: true,
    candidateReadSurfaces: MOODLE_CANDIDATE_READ_SURFACES.map((surface) => ({
      id: surface.id,
      discoveryStatus: "advertised",
      advertisedFunctions: [...surface.functions],
      missingFunctions: [],
    })),
  };
}

test("wave 2 authorizes only H5P discovery at the first provider gate", () => {
  const plan = buildMoodleWave2IntegrationPlan(snapshot());
  assert.equal(plan.networkUsed, false);
  assert.equal(plan.externalWriteAuthorized, false);
  assert.equal(plan.discoveryAvailable, true);
  assert.equal(plan.summary.surfaces, 5);
  assert.equal(plan.summary.contractReady, 5);
  assert.equal(plan.summary.providerProbeAuthorized, 1);
  assert.equal(plan.summary.blockedOnAuthorization, 4);

  const h5p = plan.surfaces.find((surface) => surface.surfaceId === "h5p_activities");
  assert.equal(h5p.connectorAuthorization, "allowlisted");
  assert.equal(h5p.providerProbeAuthorized, true);

  for (const surface of plan.surfaces.filter((item) => item.surfaceId !== "h5p_activities")) {
    assert.equal(surface.connectorAuthorization, "not_allowlisted", surface.surfaceId);
    assert.equal(surface.providerProbeAuthorized, false, surface.surfaceId);
  }
});

test("wave 2 privacy contracts explicitly exclude user-response and attempt surfaces", () => {
  const plan = buildMoodleWave2IntegrationPlan(snapshot());
  const text = plan.surfaces.map((surface) => surface.privacyBoundary).join("\n");
  assert.match(text, /no attempts or result records/i);
  assert.match(text, /drop launch, extradata and all user tracking/i);
  assert.match(text, /no responses, analysis or respondent lists/i);
  assert.match(text, /no entries or user-generated record contents/i);
  assert.match(text, /drop aggregate counts and authenticated-user checked state/i);
});
