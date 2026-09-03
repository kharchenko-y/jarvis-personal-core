import assert from "node:assert/strict";
import test from "node:test";
import {
  createMoodleCourseUpdatesAdapter,
  normalizeCourseUpdateResponse,
} from "../src/adapters/moodle-course-updates.js";

const nowUnix = 2_000_000_000;
const nowMs = nowUnix * 1000;

test("first rolling refresh backfills seven days and normalizes provider deltas", async () => {
  const calls = [];
  const adapter = createMoodleCourseUpdatesAdapter({
    account: "emokymai.vu.lt",
    courses: [{ id: 7, name: "Networks" }],
    now: () => nowMs,
    client: {
      async getCourseUpdates(courseId, sinceUnix) {
        calls.push({ courseId, sinceUnix });
        return {
          instances: [{
            contextlevel: "module",
            id: 42,
            updates: [{ name: "configuration", timeupdated: nowUnix - 100, itemids: [9, "10"] }],
          }],
          warnings: [],
        };
      },
    },
  });

  const result = await adapter.read();
  assert.equal(result.complete, true);
  assert.deepEqual(calls, [{ courseId: 7, sinceUnix: nowUnix - 7 * 86_400 }]);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].payload.courseId, 7);
  assert.equal(result.items[0].payload.name, "configuration");
  assert.deepEqual(result.items[0].payload.itemIds, [9, 10]);
  assert.equal(result.cursor.course_since["7"], nowUnix);
});

test("later refresh merges retained changes, deduplicates overlap, and expires old items", async () => {
  const existing = normalizeCourseUpdateResponse({
    course: { id: 7, name: "Networks" },
    sinceUnix: nowUnix - 200,
    checkedAtUnix: nowUnix - 100,
    payload: {
      instances: [{ contextlevel: "course", id: 7, updates: [{ name: "configuration", timeupdated: nowUnix - 50 }] }],
      warnings: [],
    },
  })[0];
  const expired = {
    entityType: "academic_course_update",
    entityKey: "expired",
    payload: {
      updateKey: "expired",
      courseId: 7,
      courseName: "Networks",
      name: "old",
      changedAtUnix: nowUnix - 8 * 86_400,
      firstSeenUnix: nowUnix - 8 * 86_400,
    },
    evidence: {},
  };

  const adapter = createMoodleCourseUpdatesAdapter({
    account: "emokymai.vu.lt",
    courses: [{ id: 7, name: "Networks" }],
    retainedEntities: [existing, expired],
    now: () => nowMs,
    client: {
      async getCourseUpdates(courseId, sinceUnix) {
        assert.equal(courseId, 7);
        assert.equal(sinceUnix, nowUnix - 100);
        return {
          instances: [{
            contextlevel: "course",
            id: 7,
            updates: [
              { name: "configuration", timeupdated: nowUnix - 50 },
              { name: "items", timeupdated: nowUnix - 10, itemids: [1] },
            ],
          }],
          warnings: [],
        };
      },
    },
  });

  const result = await adapter.read({ checkpoint: { course_since: { 7: nowUnix - 100 } } });
  assert.equal(result.items.length, 2);
  assert.equal(result.items.filter((item) => item.payload.name === "configuration").length, 1);
  assert.equal(result.items.some((item) => item.entityKey === "expired"), false);
  assert.equal(result.items[0].payload.name, "items");
});

test("course-update refresh is bounded and fail-closed on provider warnings", async () => {
  let active = 0;
  let maxActive = 0;
  const courses = Array.from({ length: 7 }, (_, index) => ({ id: index + 1, name: `C${index + 1}` }));
  const adapter = createMoodleCourseUpdatesAdapter({
    account: "emokymai.vu.lt",
    courses,
    concurrency: 2,
    now: () => nowMs,
    client: {
      async getCourseUpdates() {
        active += 1;
        maxActive = Math.max(maxActive, active);
        await new Promise((resolve) => setTimeout(resolve, 5));
        active -= 1;
        return { instances: [], warnings: [] };
      },
    },
  });
  const result = await adapter.read();
  assert.equal(result.items.length, 0);
  assert.ok(maxActive <= 2);
  assert.ok(maxActive >= 2);

  assert.throws(() => normalizeCourseUpdateResponse({
    course: { id: 1, name: "C" },
    sinceUnix: 1,
    checkedAtUnix: 2,
    payload: { instances: [], warnings: [{ warningcode: "partial" }] },
  }), /warnings/);
});

test("malformed course-update shapes and future checkpoints fail closed", async () => {
  assert.throws(() => normalizeCourseUpdateResponse({
    course: { id: 1, name: "C" },
    sinceUnix: 1,
    checkedAtUnix: 2,
    payload: { instances: {} },
  }), /malformed instances/);

  const adapter = createMoodleCourseUpdatesAdapter({
    account: "emokymai.vu.lt",
    courses: [{ id: 1, name: "C" }],
    now: () => nowMs,
    client: { async getCourseUpdates() { return { instances: [], warnings: [] }; } },
  });
  await assert.rejects(
    adapter.read({ checkpoint: { course_since: { 1: nowUnix + 1 } } }),
    /cannot be in the future/,
  );
});

test("zero verified courses produces a complete empty rolling scope without network", async () => {
  let calls = 0;
  const adapter = createMoodleCourseUpdatesAdapter({
    account: "emokymai.vu.lt",
    courses: [],
    now: () => nowMs,
    client: {
      async getCourseUpdates() {
        calls += 1;
        return { instances: [], warnings: [] };
      },
    },
  });
  const result = await adapter.read();
  assert.equal(result.complete, true);
  assert.equal(result.items.length, 0);
  assert.equal(calls, 0);
});
