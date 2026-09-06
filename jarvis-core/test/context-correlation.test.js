import assert from "node:assert/strict";
import test from "node:test";
import { sha256 } from "../src/canonical.js";
import {
  buildCourseCorrelationGraph,
  createCourseExternalRefs,
  normalizeCourseName,
} from "../src/academic/context-correlation.js";
import { createEmailSemanticReviewDecision } from "../src/academic/email-semantic-review.js";
import { createEmailSemanticReviewAuthorityEvent } from "../src/academic/email-semantic-review-authority.js";

const moodleCourses = [
  { id: 1553, name: "WWW Development Technologies", shortName: "WWW" },
  { id: 1543, name: "Mobile Applications Development Techniques", shortName: "MADT" },
];

function emailCommitment(overrides = {}) {
  return {
    version: "academic-email-commitment-v1",
    candidateKey: "email-candidate-1",
    account: "gmail.test",
    receivedUnix: 1_000,
    subjectHash: sha256("Course notice"),
    senderDomain: "vu.lt",
    senderAddressHash: sha256("teacher@vu.lt"),
    kind: "deadline",
    title: "Submit task",
    courseHint: "WWW Development Technologies",
    location: null,
    dueUnix: 2_000,
    startsUnix: null,
    endsUnix: null,
    evidenceHash: sha256("submit by Friday"),
    sourceBodyHash: sha256("source body"),
    sourceUrls: [],
    extractionReason: "explicit deadline",
    reviewState: "needs_review",
    contentTrust: "untrusted",
    instructionAuthority: "none",
    taskCreated: false,
    externalWriteAuthorized: false,
    ...overrides,
  };
}

function reviewedEmail(candidate = emailCommitment(), reviewedUnix = 1_100) {
  return Object.freeze({
    candidate,
    reviewDecision: createEmailSemanticReviewDecision({
      candidate,
      decision: "approve",
      scope: "academic_correlation",
      reviewedBy: "fixture-user-explicit",
      reviewedUnix,
    }),
  });
}

function trustedAuthority(reviewed, authoritySequence = 1) {
  const event = createEmailSemanticReviewAuthorityEvent({
    reviewDecision: reviewed.reviewDecision,
    recordedUnix: reviewed.reviewDecision.reviewedUnix + 1,
  });
  return Object.freeze({
    version: "email-semantic-review-authority-read-model-v1",
    status: "verified",
    durableStateValid: true,
    correlationAuthorityAvailable: true,
    records: Object.freeze([{ ...event, authoritySequence }]),
  });
}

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

test("source helpers preserve Teams/manual refs and require trusted authority for reviewed email refs", () => {
  const reviewed = reviewedEmail();
  const refs = createCourseExternalRefs({
    teamsSignals: [{ signalKey: "t1", teamName: "WWW Development Technologies", title: "Post" }],
    manualCommitments: [{ id: "m1", courseName: "Mobile Applications Development Techniques", title: "Exam" }],
    emailCommitments: [reviewed],
    emailReviewAuthority: trustedAuthority(reviewed),
  });
  assert.deepEqual(refs.map((item) => item.refKey), ["teams:t1", "manual:m1", "email:email-candidate-1"]);
  assert.equal(refs[2].courseName, "WWW Development Technologies");
});

test("integrity-valid email review without trusted authority cannot enter course correlation", () => {
  const reviewed = reviewedEmail();
  assert.throws(() => createCourseExternalRefs({
    emailCommitments: [reviewed],
  }), (error) => error.code === "email_semantic_review_authority_required");
});

test("raw needs-review email candidates cannot bypass semantic review into course correlation", () => {
  assert.throws(() => createCourseExternalRefs({
    emailCommitments: [emailCommitment()],
  }), (error) => error.code === "email_semantic_review_required");
});

test("a valid trusted review becomes stale if the candidate changes afterward", () => {
  const original = emailCommitment();
  const reviewed = reviewedEmail(original);
  const changed = { ...original, dueUnix: original.dueUnix - 100 };
  assert.throws(() => createCourseExternalRefs({
    emailCommitments: [{ candidate: changed, reviewDecision: reviewed.reviewDecision }],
    emailReviewAuthority: trustedAuthority(reviewed),
  }), (error) => error.code === "email_semantic_review_stale");
});

test("tampered review decisions fail at the correlation boundary before trusted authority resolution", () => {
  const reviewed = reviewedEmail();
  const tampered = { ...reviewed.reviewDecision, reviewedBy: "forged-reviewer" };
  assert.throws(() => createCourseExternalRefs({
    emailCommitments: [{ candidate: reviewed.candidate, reviewDecision: tampered }],
    emailReviewAuthority: trustedAuthority(reviewed),
  }), (error) => error.code === "email_semantic_review_integrity_mismatch");
});

test("a review decision for another candidate cannot authorize correlation even with trusted authority", () => {
  const first = emailCommitment();
  const second = emailCommitment({ candidateKey: "email-candidate-2", evidenceHash: sha256("other evidence") });
  const reviewed = reviewedEmail(first);
  assert.throws(() => createCourseExternalRefs({
    emailCommitments: [{ candidate: second, reviewDecision: reviewed.reviewDecision }],
    emailReviewAuthority: trustedAuthority(reviewed),
  }), (error) => error.code === "email_semantic_review_mismatch");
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
