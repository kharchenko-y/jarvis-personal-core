import assert from "node:assert/strict";
import test from "node:test";
import { createMoodleAssignmentsAdapter } from "../src/adapters/moodle-assignments.js";

test("assignment scope includes only active-course assignments that are not cutoff-closed", async () => {
  const nowMs = 2_000_000 * 1000;
  let requestedCourseIds;
  const client = {
    async listCourses() {
      return [
        { id: 10, fullname: "Networks", enddate: 2_100_000 },
        { id: 20, fullname: "Old Course", enddate: 1_900_000 },
      ];
    },
    async listAssignments(courseIds) {
      requestedCourseIds = courseIds;
      return {
        courses: [
          {
            id: 10,
            fullname: "Networks",
            assignments: [
              {
                id: 101,
                cmid: 1001,
                name: "Future lab",
                intro: "<p>Build &amp; submit</p>",
                allowsubmissionsfromdate: 1_990_000,
                duedate: 2_050_000,
                cutoffdate: 2_060_000,
                timemodified: 1_995_000,
                nosubmissions: 0,
                introattachments: [{
                  filename: "brief.pdf",
                  fileurl: "https://emokymai.vu.lt/webservice/pluginfile.php/1/brief.pdf?wstoken=secret",
                  mimetype: "application/pdf",
                  filesize: 1234,
                }],
              },
              {
                id: 102,
                name: "Overdue but open",
                intro: "Still accepted",
                duedate: 1_990_000,
                cutoffdate: 0,
              },
              {
                id: 103,
                name: "Closed",
                intro: "Too late",
                duedate: 1_980_000,
                cutoffdate: 1_999_999,
              },
            ],
          },
          {
            id: 20,
            fullname: "Old Course",
            assignments: [{ id: 201, name: "Old task", cutoffdate: 0 }],
          },
        ],
      };
    },
  };

  const adapter = createMoodleAssignmentsAdapter({
    client,
    account: "emokymai.vu.lt",
    now: () => nowMs,
  });
  const result = await adapter.read();

  assert.deepEqual(requestedCourseIds, [10]);
  assert.equal(result.complete, true);
  assert.deepEqual(result.cursor.active_course_ids, [10]);
  assert.deepEqual(result.items.map((item) => item.entityKey), ["101", "102"]);

  const future = result.items[0];
  assert.equal(future.entityType, "academic_assignment");
  assert.equal(future.payload.courseId, 10);
  assert.equal(future.payload.courseName, "Networks");
  assert.equal(future.payload.instructionsPreview, "Build & submit");
  assert.equal(future.payload.instructionsHash.length, 64);
  assert.equal(future.payload.attachments[0].fileUrl.includes("secret"), false);
  assert.equal(future.evidence.moodleFunction, "mod_assign_get_assignments");
});

test("assignment adapter returns a complete empty scope when there are no active courses", async () => {
  let assignmentCalls = 0;
  const adapter = createMoodleAssignmentsAdapter({
    account: "emokymai.vu.lt",
    now: () => 2_000_000 * 1000,
    client: {
      async listCourses() { return [{ id: 1, enddate: 1_000_000 }]; },
      async listAssignments() { assignmentCalls += 1; return { courses: [] }; },
    },
  });

  const result = await adapter.read();
  assert.equal(result.complete, true);
  assert.deepEqual(result.items, []);
  assert.equal(assignmentCalls, 0);
});
