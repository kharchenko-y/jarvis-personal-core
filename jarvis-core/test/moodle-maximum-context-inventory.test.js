import assert from "node:assert/strict";
import test from "node:test";
import { buildMoodleMaximumContextInventory } from "../src/academic/moodle-maximum-context-inventory.js";
import { MOODLE_CANDIDATE_READ_SURFACES } from "../../vu-moodle-connector/src/candidate-surfaces.js";

test("old capability snapshot is explicitly marked as predating maximum-context discovery", () => {
  const model = buildMoodleMaximumContextInventory({
    advertisedFunctionList: true,
    supportedFunctions: ["core_webservice_get_site_info"],
    unavailableFunctions: ["core_calendar_get_calendar_upcoming"],
    capabilities: { profile: { status: "available" } },
  });
  assert.equal(model.snapshotAvailable, true);
  assert.equal(model.discoveryAvailable, false);
  assert.equal(model.summary.candidateSurfaces >= 15, true);
  assert.equal(model.summary.unknown, model.summary.candidateSurfaces);
  assert.equal(model.limitation.code, "capability_snapshot_predates_maximum_context_discovery");
  assert.equal(model.candidates.every((item) => item.connectorAuthorization === "not_allowlisted"), true);
});

test("complete new snapshot summarizes advertised and unavailable candidates without granting execution", () => {
  const candidateReadSurfaces = MOODLE_CANDIDATE_READ_SURFACES.map((surface) => ({
    id: surface.id,
    discoveryStatus: surface.id === "forum_replies"
      ? "advertised"
      : surface.id === "resource_files"
        ? "not_advertised"
        : "unknown",
    advertisedFunctions: surface.id === "forum_replies" ? ["mod_forum_get_discussion_posts"] : [],
    missingFunctions: surface.id === "resource_files" ? ["mod_resource_get_resources_by_courses"] : [],
  }));
  const model = buildMoodleMaximumContextInventory({
    advertisedFunctionList: true,
    supportedFunctions: ["core_webservice_get_site_info"],
    unavailableFunctions: [],
    capabilities: {},
    candidateReadSurfaces,
  });
  const replies = model.candidates.find((item) => item.id === "forum_replies");
  const resources = model.candidates.find((item) => item.id === "resource_files");
  assert.equal(model.discoveryAvailable, true);
  assert.equal(replies.discoveryStatus, "advertised");
  assert.equal(replies.runtimeStatus, "untried");
  assert.equal(replies.connectorAuthorization, "not_allowlisted");
  assert.equal(resources.discoveryStatus, "not_advertised");
  assert.equal(model.limitation, null);
});

test("partial candidate payload is incomplete evidence rather than partial proof", () => {
  const model = buildMoodleMaximumContextInventory({
    advertisedFunctionList: true,
    candidateReadSurfaces: [{
      id: "forum_replies",
      discoveryStatus: "advertised",
      advertisedFunctions: ["mod_forum_get_discussion_posts"],
      missingFunctions: [],
    }],
  });
  assert.equal(model.discoveryAvailable, false);
  assert.equal(model.summary.advertised, 0);
  assert.equal(model.summary.unknown, model.summary.candidateSurfaces);
  assert.equal(model.limitation.code, "capability_candidate_discovery_incomplete");
});

test("missing capability snapshot stays unknown instead of implying no candidates exist", () => {
  const model = buildMoodleMaximumContextInventory(null);
  assert.equal(model.snapshotAvailable, false);
  assert.equal(model.discoveryAvailable, false);
  assert.equal(model.summary.notAdvertised, 0);
  assert.equal(model.limitation.code, "capability_snapshot_uninitialized");
});
