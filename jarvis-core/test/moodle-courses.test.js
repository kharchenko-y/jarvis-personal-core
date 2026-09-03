import assert from "node:assert/strict";
import test from "node:test";
import { createMoodleCoursesAdapter } from "../src/adapters/moodle-courses.js";

test("active-course scope excludes courses that already ended", async () => {
  const nowUnix = 2_000_000_000;
  const client = {
    listCourses: async () => [
      { id: 1, fullname: "Active", enddate: nowUnix + 10 },
      { id: 2, fullname: "No end", enddate: 0 },
      { id: 3, fullname: "Past", enddate: nowUnix - 10 },
    ],
  };
  const adapter = createMoodleCoursesAdapter({ client, account: "test", now: () => nowUnix * 1000 });
  const result = await adapter.read();
  assert.deepEqual(result.items.map((item) => item.entityKey), ["1", "2"]);
  assert.equal(result.complete, true);
});

