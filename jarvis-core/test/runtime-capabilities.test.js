import assert from "node:assert/strict";
import test from "node:test";
import {
  effectiveCapabilityStatus,
  getRuntimeCapabilityEvidence,
} from "../src/runtime-capabilities.js";

function storeWithRun(run) {
  return {
    getLatestRunForScope() {
      return run;
    },
  };
}

test("verified runtime evidence upgrades an advertised capability", () => {
  const runtime = getRuntimeCapabilityEvidence({
    store: storeWithRun({
      id: "run-1",
      status: "verified",
      startedAt: "2026-09-03T20:45:29Z",
      finishedAt: "2026-09-03T20:45:30Z",
      errorCode: null,
    }),
    sourceAccount: "emokymai.vu.lt",
    capability: "quizzes",
  });
  assert.equal(runtime.status, "verified");
  assert.equal(runtime.scope, "active_quizzes");
  assert.equal(effectiveCapabilityStatus("available", runtime), "runtime_verified");
});

test("provider nopermissions downgrades only the effective status", () => {
  const runtime = getRuntimeCapabilityEvidence({
    store: storeWithRun({
      id: "run-2",
      status: "failed",
      startedAt: "2026-09-03T21:14:51Z",
      finishedAt: "2026-09-03T21:14:52Z",
      errorCode: "nopermissions",
    }),
    sourceAccount: "emokymai.vu.lt",
    capability: "grades",
  });
  assert.equal(runtime.status, "denied");
  assert.equal(effectiveCapabilityStatus("available", runtime), "runtime_denied");
  assert.equal(effectiveCapabilityStatus("unavailable", runtime), "unavailable");
});

test("untried and transient failures remain non-authoritative runtime evidence", () => {
  const untried = getRuntimeCapabilityEvidence({
    store: storeWithRun(null),
    sourceAccount: "emokymai.vu.lt",
    capability: "grades",
  });
  assert.equal(untried.status, "unproven");
  assert.equal(effectiveCapabilityStatus("available", untried), "advertised");

  const transient = getRuntimeCapabilityEvidence({
    store: storeWithRun({
      id: "run-3",
      status: "failed",
      startedAt: "2026-09-03T21:20:00Z",
      finishedAt: "2026-09-03T21:20:01Z",
      errorCode: "network_error",
    }),
    sourceAccount: "emokymai.vu.lt",
    capability: "grades",
  });
  assert.equal(transient.status, "inconclusive");
  assert.equal(effectiveCapabilityStatus("available", transient), "advertised");
});

test("announcements use the recent-announcements runtime scope", () => {
  const runtime = getRuntimeCapabilityEvidence({
    store: storeWithRun(null),
    sourceAccount: "emokymai.vu.lt",
    capability: "announcements",
  });
  assert.equal(runtime.status, "unproven");
  assert.equal(runtime.scope, "recent_announcements");
  assert.equal(effectiveCapabilityStatus("available", runtime), "advertised");
});

test("capabilities without a mapped source scope remain untracked", () => {
  const runtime = getRuntimeCapabilityEvidence({
    store: storeWithRun(null),
    sourceAccount: "emokymai.vu.lt",
    capability: "course_contents",
  });
  assert.equal(runtime.status, "untracked");
  assert.equal(runtime.scope, null);
  assert.equal(effectiveCapabilityStatus("available", runtime), "advertised");
});
