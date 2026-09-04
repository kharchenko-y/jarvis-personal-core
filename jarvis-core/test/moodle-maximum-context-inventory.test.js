import assert from "node:assert/strict";
import test from "node:test";
import { buildMoodleMaximumContextInventory } from "../src/academic/moodle-maximum-context-inventory.js";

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

test("new snapshot summarizes advertised and unavailable candidate surfaces without granting execution", () => {
  const model = buildMoodleMaximumContextInventory({
    advertisedFunctionList: true,
    supportedFunctions: ["core_webservice_get_site_info"],
    unavailableFunctions: [],
    capabilities: {},
    candidateReadSurfaces: [
      {
        id: "forum_replies",
        discoveryStatus: "advertised",
        advertisedFunctions: ["mod_forum_get_discussion_posts"],
        missingFunctions: [],
      },
      {
        id: "resource_files",
        discoveryStatus: "not_advertised",
        advertisedFunctions: [],
        missingFunctions: ["mod_resource_get_resources_by_courses"],
      },
    ],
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

test("missing capability snapshot stays unknown instead of implying no candidates exist", () => {
  const model = buildMoodleMaximumContextInventory(null);
  assert.equal(model.snapshotAvailable, false);
  assert.equal(model.discoveryAvailable, false);
  assert.equal(model.summary.notAdvertised, 0);
  assert.equal(model.limitation.code, "capability_snapshot_uninitialized");
});
