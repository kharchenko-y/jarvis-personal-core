import assert from "node:assert/strict";
import test from "node:test";
import { createMoodleWave2ActivityAdapter } from "../src/adapters/moodle-wave2-activities.js";

const ACCOUNT = "emokymai.vu.lt";
const COURSES = [{ id: 1204, name: "Creation" }];
const NOW = () => Date.parse("2026-09-04T14:00:00Z");

async function read(surfaceId, client) {
  return createMoodleWave2ActivityAdapter({ client, account: ACCOUNT, courses: COURSES, surfaceId, now: NOW }).read();
}

test("H5P discovery stores bounded course context without attempt/result data", async () => {
  const result = await read("h5p_activities", {
    async listH5pActivities(ids) {
      assert.deepEqual(ids, [1204]);
      return {
        h5pactivities: [{
          id: 7,
          course: 1204,
          coursemodule: 70,
          name: "Interactive intro",
          intro: "<p>Hello <b>world</b></p>",
          timemodified: 10,
          enabletracking: 1,
          grademethod: 2,
          reviewmode: 1,
          attempts: [{ userid: 999 }],
          results: [{ score: 1 }],
        }],
        warnings: [],
      };
    },
  });

  assert.equal(result.complete, true);
  assert.equal(result.items.length, 1);
  const payload = result.items[0].payload;
  assert.equal(payload.activityType, "h5p");
  assert.equal(payload.introPreview, "Hello world");
  assert.equal(payload.configuration.trackingEnabled, true);
  assert.equal("attempts" in payload, false);
  assert.equal("results" in payload, false);
});

test("SCORM structure preserves tree references but drops launch and arbitrary extradata", async () => {
  const result = await read("scorm_packages", {
    async listScorms() {
      return { scorms: [{ id: 8, course: 1204, name: "SCORM", version: "SCORM_12" }], warnings: [] };
    },
    async getScormScoes(id) {
      assert.equal(id, 8);
      return {
        scoes: [{
          id: 81,
          scorm: 8,
          parent: "ORG-ROOT",
          identifier: "SCO-1",
          title: "Chapter 1",
          scormtype: "sco",
          sortorder: 3,
          launch: "javascript:evil()",
          extradata: [{ element: "secret", value: "do-not-store" }],
        }],
        warnings: [],
      };
    },
  });

  const structure = result.items[0].payload.structure;
  assert.equal(structure.length, 1);
  assert.equal(structure[0].parentRef, "ORG-ROOT");
  assert.equal(structure[0].identifierRef, "SCO-1");
  assert.equal(structure[0].title, "Chapter 1");
  assert.equal("launch" in structure[0], false);
  assert.equal("extradata" in structure[0], false);
});

test("Feedback structure keeps question shape without any response payload", async () => {
  const result = await read("feedback_forms", {
    async listFeedbacks() {
      return { feedbacks: [{ id: 9, course: 1204, name: "Course feedback", timeopen: 100, timeclose: 200 }], warnings: [] };
    },
    async getFeedbackItems(id, courseId) {
      assert.equal(id, 9);
      assert.equal(courseId, 1204);
      return {
        items: [{ id: 91, typ: "textfield", name: "What worked?", required: 1, response: "private answer" }],
        warnings: [],
      };
    },
  });

  const item = result.items[0].payload.structure[0];
  assert.equal(item.type, "textfield");
  assert.equal(item.labelPreview, "What worked?");
  assert.equal(item.required, true);
  assert.equal("response" in item, false);
});

test("Database activity stores field schema without database entries", async () => {
  const result = await read("databases", {
    async listDatabases() {
      return { databases: [{ id: 10, course: 1204, name: "References", requiredentries: 1 }], warnings: [] };
    },
    async getDatabaseFields(id) {
      assert.equal(id, 10);
      return {
        fields: [{ id: 101, name: "URL", type: "url", description: "<p>Reference link</p>", entries: [{ userid: 1 }] }],
        warnings: [],
      };
    },
  });

  const field = result.items[0].payload.structure[0];
  assert.equal(field.name, "URL");
  assert.equal(field.type, "url");
  assert.equal(field.descriptionPreview, "Reference link");
  assert.equal("entries" in field, false);
});

test("Choice structure drops aggregate counts and authenticated-user checked state", async () => {
  const result = await read("choices", {
    async listChoices() {
      return { choices: [{ id: 11, course: 1204, name: "Pick a topic", allowupdate: 1, allowmultiple: 0 }], warnings: [] };
    },
    async getChoiceOptions(id) {
      assert.equal(id, 11);
      return {
        options: [{ id: 111, text: "Security", maxanswers: 5, displaylayout: 0, countanswers: 4, checked: 1, disabled: 0 }],
        warnings: [],
      };
    },
  });

  const option = result.items[0].payload.structure[0];
  assert.deepEqual(option, { id: 111, text: "Security", maxAnswers: 5, displayLayout: false });
  assert.equal("countanswers" in option, false);
  assert.equal("checked" in option, false);
});

test("provider warnings fail closed instead of becoming authoritative empty or partial coverage", async () => {
  await assert.rejects(
    () => read("h5p_activities", {
      async listH5pActivities() {
        return { h5pactivities: [], warnings: [{ warningcode: "partial" }] };
      },
    }),
    (error) => error.code === "wave2_provider_warning",
  );
});

test("unexpected provider course id fails closed", async () => {
  await assert.rejects(
    () => read("h5p_activities", {
      async listH5pActivities() {
        return { h5pactivities: [{ id: 1, course: 999, name: "Wrong course" }], warnings: [] };
      },
    }),
    (error) => error.code === "unexpected_wave2_course",
  );
});
