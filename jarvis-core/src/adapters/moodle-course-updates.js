import { sha256 } from "../canonical.js";

const MAX_COURSES = 30;
const MAX_ROLLING_UPDATES = 1_000;
const DEFAULT_CONCURRENCY = 2;
const DEFAULT_RETENTION_DAYS = 7;

export function createMoodleCourseUpdatesAdapter({
  client,
  account,
  courses,
  retainedEntities = [],
  now = Date.now,
  concurrency = DEFAULT_CONCURRENCY,
  retentionDays = DEFAULT_RETENTION_DAYS,
}) {
  if (!client || typeof client.getCourseUpdates !== "function") {
    throw new TypeError("Moodle client with course-update reads is required");
  }
  if (!account) throw new TypeError("Moodle account identifier is required");
  if (!Array.isArray(courses)) throw new TypeError("Verified course projection is required");
  if (!Array.isArray(retainedEntities)) throw new TypeError("Retained course-update entities must be an array");
  if (courses.length > MAX_COURSES) throw new RangeError(`Course-update refresh is limited to ${MAX_COURSES} courses`);
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 4) {
    throw new RangeError("Course-update concurrency must be between 1 and 4");
  }
  if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 30) {
    throw new RangeError("Course-update retentionDays must be between 1 and 30");
  }

  const normalizedCourses = courses.map((course) => ({
    id: positiveInteger(course?.id),
    name: stringValue(course?.name || course?.fullName || course?.displayName || course?.shortName),
  }));
  if (normalizedCourses.some((course) => course.id === null)) {
    throw new TypeError("Course projection contains an invalid provider id");
  }
  const courseIds = new Set(normalizedCourses.map((course) => course.id));

  return Object.freeze({
    sourceType: "vu_moodle",
    sourceAccount: account,
    readOnly: true,
    async read({ checkpoint } = {}) {
      const checkedAtUnix = Math.floor(now() / 1000);
      const windowStartUnix = checkedAtUnix - retentionDays * 86_400;
      const priorSince = normalizeCheckpoint(checkpoint, checkedAtUnix);

      const responses = await mapLimit(normalizedCourses, concurrency, async (course) => {
        const sinceUnix = Math.max(priorSince.get(course.id) ?? windowStartUnix, windowStartUnix);
        const payload = await client.getCourseUpdates(course.id, sinceUnix);
        return { course, sinceUnix, payload };
      });

      const retained = new Map();
      for (const entity of retainedEntities) {
        const payload = entity?.payload;
        if (!payload || !courseIds.has(Number(payload.courseId))) continue;
        const anchor = retentionAnchor(payload);
        if (anchor < windowStartUnix) continue;
        const updateKey = stringValue(payload.updateKey);
        if (!updateKey) throw new TypeError("Retained course update lacks a stable updateKey");
        retained.set(updateKey, {
          entityType: "academic_course_update",
          entityKey: updateKey,
          payload,
          evidence: entity.evidence || {},
        });
      }

      for (const { course, sinceUnix, payload } of responses) {
        for (const item of normalizeCourseUpdateResponse({ course, sinceUnix, checkedAtUnix, payload })) {
          if (retentionAnchor(item.payload) < windowStartUnix) continue;
          if (!retained.has(item.entityKey)) retained.set(item.entityKey, item);
        }
      }

      if (retained.size > MAX_ROLLING_UPDATES) {
        throw new RangeError(`Rolling course-update scope exceeds ${MAX_ROLLING_UPDATES} entities`);
      }

      const items = [...retained.values()].sort((left, right) => compareUpdatePayloads(left.payload, right.payload));
      return {
        complete: true,
        cursor: {
          retention_days: retentionDays,
          checked_at_unix: checkedAtUnix,
          course_since: Object.fromEntries(normalizedCourses.map((course) => [String(course.id), checkedAtUnix])),
          source_scope: "active_courses",
        },
        items,
      };
    },
  });
}

export function normalizeCourseUpdateResponse({ course, sinceUnix, checkedAtUnix, payload }) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TypeError("Moodle course-update response must be an object");
  }
  if (payload.instances !== undefined && !Array.isArray(payload.instances)) {
    throw new TypeError("Moodle course-update response has malformed instances");
  }
  if (payload.warnings !== undefined && !Array.isArray(payload.warnings)) {
    throw new TypeError("Moodle course-update response has malformed warnings");
  }
  if (Array.isArray(payload.warnings) && payload.warnings.length > 0) {
    throw new TypeError("Moodle course-update response contains warnings and cannot be treated as complete");
  }

  const items = [];
  for (const instance of payload.instances || []) {
    if (!instance || typeof instance !== "object") {
      throw new TypeError("Moodle course-update instance is malformed");
    }
    if (instance.updates !== undefined && !Array.isArray(instance.updates)) {
      throw new TypeError("Moodle course-update instance has malformed updates");
    }
    const contextLevel = stringOrNull(instance.contextlevel);
    const contextId = integerOrNull(instance.id);
    for (const update of instance.updates || []) {
      if (!update || typeof update !== "object") {
        throw new TypeError("Moodle course-update entry is malformed");
      }
      const name = stringValue(update.name);
      if (!name) throw new TypeError("Moodle course-update entry lacks a change name");
      const changedAtUnix = nonNegativeIntegerOrNull(update.timeupdated);
      const itemIds = Array.isArray(update.itemids)
        ? [...new Set(update.itemids.map(integerOrNull).filter((value) => value !== null))].sort((a, b) => a - b)
        : [];
      const updateKey = sha256({
        courseId: course.id,
        contextLevel,
        contextId,
        name,
        changedAtUnix,
        itemIds,
      });
      items.push({
        entityType: "academic_course_update",
        entityKey: updateKey,
        payload: {
          updateKey,
          courseId: course.id,
          courseName: course.name,
          contextLevel,
          contextId,
          name,
          changedAtUnix,
          itemIds,
          firstSeenUnix: checkedAtUnix,
        },
        evidence: {
          connector: "vu-moodle-connector",
          connectorVersion: "0.1.12",
          moodleFunction: "core_course_get_updates_since",
          courseId: course.id,
          querySinceUnix: sinceUnix,
          checkedAtUnix,
        },
      });
    }
  }
  return items;
}

function normalizeCheckpoint(checkpoint, checkedAtUnix) {
  const map = new Map();
  const raw = checkpoint?.course_since;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return map;
  for (const [courseIdText, sinceValue] of Object.entries(raw)) {
    const courseId = positiveInteger(courseIdText);
    const sinceUnix = nonNegativeIntegerOrNull(sinceValue);
    if (courseId === null || sinceUnix === null) continue;
    if (sinceUnix > checkedAtUnix) throw new TypeError("Course-update checkpoint cannot be in the future");
    map.set(courseId, sinceUnix);
  }
  return map;
}

function retentionAnchor(payload) {
  if (Number.isInteger(payload?.changedAtUnix) && payload.changedAtUnix >= 0) return payload.changedAtUnix;
  if (Number.isInteger(payload?.firstSeenUnix) && payload.firstSeenUnix >= 0) return payload.firstSeenUnix;
  return -1;
}

function compareUpdatePayloads(left, right) {
  return retentionAnchor(right) - retentionAnchor(left)
    || Number(left.courseId || 0) - Number(right.courseId || 0)
    || String(left.updateKey || "").localeCompare(String(right.updateKey || ""));
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function runWorker() {
    while (true) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runWorker));
  return results;
}

function stringValue(value) {
  return typeof value === "string" ? value.trim() : "";
}

function stringOrNull(value) {
  const text = stringValue(value);
  return text || null;
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function integerOrNull(value) {
  if (value === null || value === undefined || value === "") return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

function nonNegativeIntegerOrNull(value) {
  const number = integerOrNull(value);
  return number !== null && number >= 0 ? number : null;
}
