import assert from "node:assert/strict";
import test from "node:test";
import { MoodleClient, READ_ONLY_FUNCTIONS } from "../src/moodle-client.js";

test("listH5pActivities uses exactly the audited H5P discovery function", async () => {
  let body;
  const client = new MoodleClient({
    baseUrl: "http://moodle.test",
    token: "secret-token",
    allowInsecure: true,
    cacheTtlMs: 0,
    fetchImpl: async (_url, init) => {
      body = init.body;
      return new Response(JSON.stringify({ h5pactivities: [], warnings: [] }), {
        headers: { "content-type": "application/json" },
      });
    },
  });

  await client.listH5pActivities([811, 1204]);
  assert.equal(READ_ONLY_FUNCTIONS.has("mod_h5pactivity_get_h5pactivities_by_courses"), true);
  assert.equal(body.get("wsfunction"), "mod_h5pactivity_get_h5pactivities_by_courses");
  assert.equal(body.get("courseids[0]"), "811");
  assert.equal(body.get("courseids[1]"), "1204");
  assert.equal(body.get("wstoken"), "secret-token");
});

test("all other Wave-2 provider functions remain blocked", async () => {
  const client = new MoodleClient({
    baseUrl: "http://moodle.test",
    token: "secret-token",
    allowInsecure: true,
    fetchImpl: async () => assert.fail("blocked function must not reach network"),
  });

  const blocked = [
    "mod_scorm_get_scorms_by_courses",
    "mod_scorm_get_scorm_scoes",
    "mod_feedback_get_feedbacks_by_courses",
    "mod_feedback_get_items",
    "mod_data_get_databases_by_courses",
    "mod_data_get_fields",
    "mod_choice_get_choices_by_courses",
    "mod_choice_get_choice_options",
  ];

  for (const functionName of blocked) {
    assert.equal(READ_ONLY_FUNCTIONS.has(functionName), false, functionName);
    await assert.rejects(
      () => client.call(functionName, {}),
      (error) => error.code === "read_only_violation",
      functionName,
    );
  }
});
