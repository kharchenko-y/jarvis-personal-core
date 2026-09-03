import assert from "node:assert/strict";
import test from "node:test";
import { requireVerifiedCapability, SourceCapabilityError } from "../src/capability-gate.js";

function fakeStore({ projectionStatus = "verified", capabilityStatus = "available", missing = [] } = {}) {
  return {
    getProjectionScope() {
      return { status: projectionStatus, lastCompleteRunId: "run-1", updatedAt: "2026-09-03T00:00:00Z" };
    },
    getCurrentEntities() {
      return [{
        lastVerifiedAt: "2026-09-03T00:00:00Z",
        payload: {
          capabilities: {
            quizzes: { status: capabilityStatus, missing_functions: missing },
          },
        },
      }];
    },
  };
}

test("verified available capability passes the gate", () => {
  const result = requireVerifiedCapability({
    store: fakeStore(),
    sourceAccount: "emokymai.vu.lt",
    capability: "quizzes",
  });
  assert.equal(result.status, "available");
});

test("stale or uninitialized capability projection fails closed", () => {
  for (const projectionStatus of ["stale", "uninitialized"]) {
    assert.throws(() => requireVerifiedCapability({
      store: fakeStore({ projectionStatus }),
      sourceAccount: "emokymai.vu.lt",
      capability: "quizzes",
    }), (error) => error instanceof SourceCapabilityError && error.code === "source_capability_unverified");
  }
});

test("unavailable capability fails before source execution", () => {
  assert.throws(() => requireVerifiedCapability({
    store: fakeStore({ capabilityStatus: "unavailable", missing: ["mod_quiz_get_quizzes_by_courses"] }),
    sourceAccount: "emokymai.vu.lt",
    capability: "quizzes",
  }), (error) => error instanceof SourceCapabilityError
    && error.code === "source_capability_unavailable"
    && error.message.includes("mod_quiz_get_quizzes_by_courses"));
});
