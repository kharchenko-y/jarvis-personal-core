import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCourseCorrelationGraph,
  createCourseExternalRefs,
  normalizeCourseName,
} from "../src/academic/context-correlation.js";

const moodleCourses = [
  { id: 1553, name: "WWW Development Technologies", shortName: "WWW" },
  { id: 1543, name: "Mobile Applications Development Techniques", shortName: "MADT" },
];

test("exact normalized course name creates an explainable deterministic link", () => {
  const graph = buildCourseCorrelationGraph({
    moodleCourses,
    externalRefs: [{
      refKey: "teams:signal-1",
      sourceType: "teams",
      sourceId: "signal-1",
      courseName: " WWW   Development Technologies ",
      label: "General post",
    }],
  });
  assert.equal(graph.summary.linked, 1);
  assert.equal(graph.edges[0].courseId, 1553);
  assert.equal(graph.edges[0].strength, "exact_normalized_name");
  assert.equal(graph.edges[0].evidence.normalizedName, "www development technologies");
});

test("manual alias may link a source without an exact name but preserves confirmation provenance", () => {
  const graph = buildCourseCorrelationGraph({
    moodleCourses,
    externalRefs: [{
      refKey: "manual:old-atds",
      sourceType: "manual",
      sourceId: "old-atds",
      courseName: "Algorithms",
      label: "ATDS resit",
    }],
    explicitAliases: [{
      aliasId: "manual-map-1",
      refKey: "manual:old-atds",
      courseId: 1553,
      confirmedBy: "fixture-user",
    }],
  });
  assert.equal(graph.edges[0].strength, "manual_confirmed");
  assert.equal(graph.edges[0].evidence.aliasId, "manual-map-1");
  assert.equal(graph.edges[0].evidence.confirmedBy, "fixture-user");
});

test("no fuzzy matching occurs when source name only looks similar", () => {
  const graph = buildCourseCorrelationGraph({
    moodleCourses,
    externalRefs: [{
      refKey: "teams:signal-2",
      sourceType: "teams",
      sourceId: "signal-2",
      courseName: "WWW Development",
    }],
  });
  assert.equal(graph.summary.linked, 0);
  assert.equal(graph.unlinked[0].reason, "no_exact_course_match");
});

test("ambiguous exact aliases are surfaced instead of silently selecting a course", () => {
  const graph = buildCourseCorrelationGraph({
    moodleCourses: [
      { id: 1, name: "Course A", shortName: "WEB" },
      { id: 2, name: "Course B", shortName: "WEB" },
    ],
    externalRefs: [{ refKey: "teams:s", sourceType: "teams", sourceId: "s", courseName: "web" }],
  });
  assert.equal(graph.summary.linked, 0);
  assert.equal(graph.unlinked[0].reason, "ambiguous_exact_name");
  assert.deepEqual(graph.unlinked[0].candidateCourseIds, [1, 2]);
});

test("source helpers produce common refs without inventing course hints", () => {
  const refs = createCourseExternalRefs({
    teamsSignals: [{ signalKey: "t1", teamName: "WWW Development Technologies", title: "Post" }],
    manualCommitments: [{ id: "m1", courseName: "Mobile Applications Development Techniques", title: "Exam" }],
    emailCommitments: [{ candidateKey: "e1", courseHint: null, title: "Generic admin message" }],
  });
  assert.deepEqual(refs.map((item) => item.refKey), ["teams:t1", "manual:m1", "email:e1"]);
  assert.equal(refs[2].courseName, null);
});

test("normalization is Unicode-safe and deterministic without semantic guessing", () => {
  assert.equal(normalizeCourseName("A & B — Žinios"), "a and b žinios");
});

test("invalid aliases and duplicate Moodle ids fail closed", () => {
  assert.throws(() => buildCourseCorrelationGraph({
    moodleCourses: [{ id: 1, name: "A" }, { id: 1, name: "B" }],
  }), (error) => error.code === "duplicate_course_correlation_input");

  assert.throws(() => buildCourseCorrelationGraph({
    moodleCourses,
    externalRefs: [{ refKey: "teams:s", sourceType: "teams", sourceId: "s", courseName: "WWW Development Technologies" }],
    explicitAliases: [{ refKey: "teams:s", courseId: 999, confirmedBy: "user" }],
  }), (error) => error.code === "invalid_course_alias");
});
