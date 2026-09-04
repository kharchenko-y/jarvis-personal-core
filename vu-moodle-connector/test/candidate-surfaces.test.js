import assert from "node:assert/strict";
import test from "node:test";
import {
  discoverCandidateReadSurfaces,
  MOODLE_CANDIDATE_READ_SURFACES,
} from "../src/candidate-surfaces.js";

test("candidate catalog is deterministic and does not authorize provider calls", () => {
  assert.equal(MOODLE_CANDIDATE_READ_SURFACES.length >= 15, true);
  assert.equal(new Set(MOODLE_CANDIDATE_READ_SURFACES.map((item) => item.id)).size, MOODLE_CANDIDATE_READ_SURFACES.length);
  for (const surface of MOODLE_CANDIDATE_READ_SURFACES) {
    assert.equal(Array.isArray(surface.functions), true);
    assert.equal(surface.functions.length > 0, true);
  }

  const discovered = discoverCandidateReadSurfaces({
    functions: [
      { name: "mod_forum_get_discussion_posts" },
      { name: "mod_resource_get_resources_by_courses" },
    ],
  });
  assert.equal(discovered.every((item) => item.connectorAuthorization === "not_allowlisted"), true);
  assert.equal(discovered.every((item) => item.runtimeStatus === "untried"), true);
});

test("advertised candidate function becomes discoverable without becoming runtime verified", () => {
  const discovered = discoverCandidateReadSurfaces({
    functions: [
      { name: "mod_forum_get_discussion_posts" },
      { name: "mod_resource_get_resources_by_courses" },
    ],
  });
  const replies = discovered.find((item) => item.id === "forum_replies");
  const resources = discovered.find((item) => item.id === "resource_files");
  const pages = discovered.find((item) => item.id === "pages");

  assert.equal(replies.discoveryStatus, "advertised");
  assert.deepEqual(replies.advertisedFunctions, ["mod_forum_get_discussion_posts"]);
  assert.equal(replies.runtimeStatus, "untried");
  assert.equal(resources.discoveryStatus, "advertised");
  assert.equal(pages.discoveryStatus, "not_advertised");
});

test("multi-function surface distinguishes partial advertisement from full advertisement", () => {
  const partial = discoverCandidateReadSurfaces({
    functions: [{ name: "mod_wiki_get_wikis_by_courses" }],
  }).find((item) => item.id === "wikis");

  assert.equal(partial.discoveryStatus, "partial");
  assert.deepEqual(partial.advertisedFunctions, ["mod_wiki_get_wikis_by_courses"]);
  assert.equal(partial.missingFunctions.length, 3);

  const all = discoverCandidateReadSurfaces({
    functions: partial.functions.map((name) => ({ name })),
  }).find((item) => item.id === "wikis");
  assert.equal(all.discoveryStatus, "advertised");
  assert.equal(all.missingFunctions.length, 0);
});

test("missing advertised function list remains unknown rather than unavailable", () => {
  const discovered = discoverCandidateReadSurfaces({});
  assert.equal(discovered.every((item) => item.discoveryStatus === "unknown"), true);
  assert.equal(discovered.every((item) => item.missingFunctions.length === 0), true);
});

test("malformed advertised entries cannot become candidate evidence", () => {
  const replies = discoverCandidateReadSurfaces({
    functions: [
      { name: "mod_forum_get_discussion_posts" },
      { name: "../../write" },
      null,
      123,
    ],
  }).find((item) => item.id === "forum_replies");
  assert.equal(replies.discoveryStatus, "advertised");
});
