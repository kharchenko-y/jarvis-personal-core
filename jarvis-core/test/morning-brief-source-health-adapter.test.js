import test from "node:test";
import assert from "node:assert/strict";

import {
  MorningBriefSourceHealthAdapterError,
  buildMorningBriefSourceHealthDiagnostics,
} from "../src/diagnostics/morning-brief-source-health-adapter.js";
import { SourceHealthDiagnosticError } from "../src/diagnostics/source-health-diagnostics.js";

const GENERATED_AT = 10_000;
const SOURCE_KEYS = ["moodle", "gmail", "calendar", "manual"];

function makeRecord(sourceId, overrides = {}) {
  const base = {
    sourceId,
    status: "fresh_verified",
    refreshAttempted: false,
    refreshSucceeded: false,
    lastVerifiedAtUnix: 9_900,
    ageSeconds: 100,
    freshnessState: "fresh",
    coverageClaim: null,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    limitations: [],
  };
  const record = { ...base, ...overrides };

  if (Object.hasOwn(overrides, "lastVerifiedAtUnix") && !Object.hasOwn(overrides, "ageSeconds")) {
    record.ageSeconds = record.lastVerifiedAtUnix === null
      ? null
      : GENERATED_AT - record.lastVerifiedAtUnix;
  }

  if (!Object.hasOwn(overrides, "limitations")) {
    const mandatory = {
      refresh_unavailable: "current_refresh_unavailable",
      refresh_failed: "current_refresh_failed",
      stale_verified: "verified_state_stale",
      uninitialized: "source_uninitialized",
      not_connected: "source_not_connected",
    }[record.status];
    record.limitations = mandatory ? [mandatory] : [];
  }

  return record;
}

function deriveOverallHealth(sources) {
  const records = Object.values(sources);
  const required = records.filter((record) => record.status !== "not_connected");
  if (required.length === 0) return "insufficient";
  if (required.some((record) => record.status === "uninitialized")) return "insufficient";
  if (required.some((record) => record.status !== "fresh_verified" || record.limitations.length > 0)) return "degraded";
  return "healthy";
}

function makeSourceHealth(overrides = {}) {
  const sources = Object.fromEntries(
    SOURCE_KEYS.map((sourceKey) => [sourceKey, makeRecord(sourceKey, overrides[sourceKey] ?? {})]),
  );
  return {
    version: "morning-source-health-v1",
    generatedAtUnix: GENERATED_AT,
    overallHealth: deriveOverallHealth(sources),
    sources,
  };
}

function codes(items) {
  return items.map((item) => item.code);
}

test("maps the four named Morning sources into canonical diagnostics", () => {
  const output = buildMorningBriefSourceHealthDiagnostics({ sourceHealth: makeSourceHealth() });

  assert.deepEqual(Object.keys(output), SOURCE_KEYS);
  for (const sourceKey of SOURCE_KEYS) {
    assert.equal(output[sourceKey].version, "source-health-diagnostics-v1");
    assert.equal(output[sourceKey].source, sourceKey);
    assert.equal(output[sourceKey].evaluatedAtUnix, GENERATED_AT);
    assert.equal(output[sourceKey].health, "unknown");
    assert.equal(output[sourceKey].freshness, "fresh");
    assert.equal(output[sourceKey].coverage, "unknown");
    assert.equal(output[sourceKey].absenceAuthority, false);
    assert.equal(output[sourceKey].lastSuccessfulObservation, 9_900);
    assert.equal(output[sourceKey].lastRefreshAttempt, null);
    assert.equal(output[sourceKey].refreshOutcome, "not_attempted");
    assert.equal(output[sourceKey].observationCount, null);
  }
});

test("uses sourceHealth.generatedAtUnix as evaluatedAtUnix instead of wall clock", () => {
  const sourceHealth = makeSourceHealth();
  sourceHealth.generatedAtUnix = 123_456;
  for (const record of Object.values(sourceHealth.sources)) {
    record.lastVerifiedAtUnix = 123_400;
    record.ageSeconds = 56;
  }

  const output = buildMorningBriefSourceHealthDiagnostics({ sourceHealth });
  assert.equal(output.moodle.evaluatedAtUnix, 123_456);
  assert.equal(output.manual.evaluatedAtUnix, 123_456);
});

test("maps not_connected status to uninitialized health and coverage without deriving freshness", () => {
  const sourceHealth = makeSourceHealth({
    moodle: {
      status: "not_connected",
      lastVerifiedAtUnix: 9_000,
      freshnessState: "fresh",
      refreshAttempted: false,
      refreshSucceeded: false,
    },
  });

  const diagnostic = buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).moodle;
  assert.equal(diagnostic.health, "uninitialized");
  assert.equal(diagnostic.coverage, "uninitialized");
  assert.equal(diagnostic.freshness, "fresh");
  assert.equal(diagnostic.lastSuccessfulObservation, 9_000);
});

test("maps uninitialized status to uninitialized health and coverage while retaining historical success", () => {
  const sourceHealth = makeSourceHealth({
    gmail: {
      status: "uninitialized",
      freshnessState: "uninitialized",
      lastVerifiedAtUnix: 8_500,
      refreshAttempted: false,
      refreshSucceeded: false,
    },
  });

  const diagnostic = buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).gmail;
  assert.equal(diagnostic.health, "uninitialized");
  assert.equal(diagnostic.freshness, "uninitialized");
  assert.equal(diagnostic.coverage, "uninitialized");
  assert.equal(diagnostic.lastSuccessfulObservation, 8_500);
});

test("maps all other current Morning statuses to unknown generic health and coverage", () => {
  const cases = [
    ["fresh_verified", { freshnessState: "fresh" }],
    ["stale_verified", { freshnessState: "stale" }],
    ["refresh_unavailable", { freshnessState: "fresh" }],
    ["refresh_failed", { freshnessState: "fresh", refreshAttempted: true, refreshSucceeded: false }],
    ["incomplete", { freshnessState: "incomplete" }],
  ];

  for (const [status, extra] of cases) {
    const sourceHealth = makeSourceHealth({ moodle: { status, ...extra } });
    const diagnostic = buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).moodle;
    assert.equal(diagnostic.health, "unknown", status);
    assert.equal(diagnostic.coverage, "unknown", status);
  }
});

test("maps explicit Morning temporal freshness states directly", () => {
  for (const freshnessState of ["fresh", "stale", "expired", "unknown", "uninitialized"]) {
    const sourceHealth = makeSourceHealth({
      moodle: { status: "incomplete", freshnessState },
    });
    const diagnostic = buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).moodle;
    assert.equal(diagnostic.freshness, freshnessState);
  }
});

test("falls back from Morning incomplete freshness to generic unknown without deriving coverage", () => {
  const sourceHealth = makeSourceHealth({
    calendar: { status: "incomplete", freshnessState: "incomplete" },
  });

  const diagnostic = buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).calendar;
  assert.equal(diagnostic.freshness, "unknown");
  assert.equal(diagnostic.coverage, "unknown");
});

test("uses coverageClaim only as diagnostic scope", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { coverageClaim: "course.deadlines" },
  });

  const diagnostic = buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).moodle;
  assert.equal(diagnostic.scope, "course.deadlines");
  assert.equal(diagnostic.coverage, "unknown");
});

test("preserves absenceClaimAllowed exactly and lets canonical diagnostics reject unsupported authority", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { absenceClaimAllowed: true },
  });

  assert.throws(
    () => buildMorningBriefSourceHealthDiagnostics({ sourceHealth }),
    (error) => error instanceof SourceHealthDiagnosticError
      && error.code === "contradictory_source_health_metadata",
  );
});

test("does not convert missing observation count into absence evidence", () => {
  const diagnostic = buildMorningBriefSourceHealthDiagnostics({ sourceHealth: makeSourceHealth() }).moodle;
  assert.equal(diagnostic.observationCount, null);
  assert.equal(diagnostic.absenceAuthority, false);
  assert.ok(codes(diagnostic.unknowns).includes("observation_count_unknown"));
  assert.ok(codes(diagnostic.notProven).includes("absence_not_authorized"));
});

test("dispatches no attempted refresh as not_attempted", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { status: "refresh_unavailable", refreshAttempted: false, refreshSucceeded: false },
  });
  assert.equal(buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).moodle.refreshOutcome, "not_attempted");
});

test("dispatches an attempted successful refresh as success", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { status: "fresh_verified", refreshAttempted: true, refreshSucceeded: true },
  });
  assert.equal(buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).moodle.refreshOutcome, "success");
});

test("dispatches an attempted unsuccessful refresh as failed", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { status: "refresh_failed", refreshAttempted: true, refreshSucceeded: false },
  });
  assert.equal(buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).moodle.refreshOutcome, "failed");
});

test("failed refresh coexists with generic health unknown and explicit freshness fresh", () => {
  const sourceHealth = makeSourceHealth({
    gmail: {
      status: "refresh_failed",
      refreshAttempted: true,
      refreshSucceeded: false,
      freshnessState: "fresh",
      lastVerifiedAtUnix: 9_700,
    },
  });

  const diagnostic = buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).gmail;
  assert.equal(diagnostic.health, "unknown");
  assert.equal(diagnostic.freshness, "fresh");
  assert.equal(diagnostic.refreshOutcome, "failed");
  assert.equal(diagnostic.lastSuccessfulObservation, 9_700);
  assert.equal(diagnostic.lastRefreshAttempt, null);
  assert.ok(codes(diagnostic.notProven).includes("nothing_changed_not_proven"));
  assert.ok(codes(diagnostic.reasons).includes("historical_success_retained"));
});

test("refresh_unavailable with an explicit unsuccessful attempt preserves the failed attempt fact", () => {
  const sourceHealth = makeSourceHealth({
    calendar: {
      status: "refresh_unavailable",
      refreshAttempted: true,
      refreshSucceeded: false,
      freshnessState: "fresh",
    },
  });

  const diagnostic = buildMorningBriefSourceHealthDiagnostics({ sourceHealth }).calendar;
  assert.equal(diagnostic.health, "unknown");
  assert.equal(diagnostic.freshness, "fresh");
  assert.equal(diagnostic.refreshOutcome, "failed");
});

test("fails closed when refreshSucceeded=true but refreshAttempted=false", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { refreshAttempted: false, refreshSucceeded: true },
  });
  assertAdapterContradiction(sourceHealth);
});

test("fails closed when refresh_failed status omits the attempted refresh fact", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { status: "refresh_failed", refreshAttempted: false, refreshSucceeded: false },
  });
  assertAdapterContradiction(sourceHealth);
});

test("fails closed when a steady status hides an unsuccessful attempted refresh", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { status: "fresh_verified", refreshAttempted: true, refreshSucceeded: false },
  });
  assertAdapterContradiction(sourceHealth);
});

test("fails closed when not_connected carries refresh activity", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { status: "not_connected", refreshAttempted: true, refreshSucceeded: true },
  });
  assertAdapterContradiction(sourceHealth);
});

test("fails closed when uninitialized carries refresh activity", () => {
  const sourceHealth = makeSourceHealth({
    manual: { status: "uninitialized", freshnessState: "uninitialized", refreshAttempted: true, refreshSucceeded: false },
  });
  assertAdapterContradiction(sourceHealth);
});

test("fails closed when refresh_unavailable claims refresh success", () => {
  const sourceHealth = makeSourceHealth({
    calendar: { status: "refresh_unavailable", refreshAttempted: true, refreshSucceeded: true },
  });
  assertAdapterContradiction(sourceHealth);
});

test("fails closed when fresh_verified lacks matching fresh verified evidence", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { status: "fresh_verified", freshnessState: "unknown", lastVerifiedAtUnix: null },
  });
  assertAdapterContradiction(sourceHealth);
});

test("fails closed when stale_verified lacks matching stale or expired evidence", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { status: "stale_verified", freshnessState: "fresh" },
  });
  assertAdapterContradiction(sourceHealth);
});

test("fails closed when record.sourceId disagrees with its named source key", () => {
  const sourceHealth = makeSourceHealth();
  sourceHealth.sources.moodle.sourceId = "gmail";

  assert.throws(
    () => buildMorningBriefSourceHealthDiagnostics({ sourceHealth }),
    (error) => error instanceof MorningBriefSourceHealthAdapterError
      && error.code === "source_id_mismatch",
  );
});

test("fails closed on a wrong Morning envelope version", () => {
  const sourceHealth = makeSourceHealth();
  sourceHealth.version = "morning-source-health-v2";
  assert.throws(() => buildMorningBriefSourceHealthDiagnostics({ sourceHealth }), MorningBriefSourceHealthAdapterError);
});

test("fails closed on unknown envelope fields", () => {
  const sourceHealth = makeSourceHealth();
  sourceHealth.providerPayload = { secret: true };
  assert.throws(() => buildMorningBriefSourceHealthDiagnostics({ sourceHealth }), MorningBriefSourceHealthAdapterError);
});

test("fails closed on unknown record fields", () => {
  const sourceHealth = makeSourceHealth();
  sourceHealth.sources.gmail.rawBody = "forbidden";
  assert.throws(() => buildMorningBriefSourceHealthDiagnostics({ sourceHealth }), MorningBriefSourceHealthAdapterError);
});

test("fails closed on unsupported Morning status or freshness enums", () => {
  const badStatus = makeSourceHealth({ moodle: { status: "healthy" } });
  assert.throws(() => buildMorningBriefSourceHealthDiagnostics({ sourceHealth: badStatus }), MorningBriefSourceHealthAdapterError);

  const badFreshness = makeSourceHealth({ moodle: { freshnessState: "complete" } });
  assert.throws(() => buildMorningBriefSourceHealthDiagnostics({ sourceHealth: badFreshness }), MorningBriefSourceHealthAdapterError);
});

test("fails closed on impossible verification age or future verification time", () => {
  const badAge = makeSourceHealth({ moodle: { lastVerifiedAtUnix: 9_900, ageSeconds: 99 } });
  assertAdapterContradiction(badAge);

  const future = makeSourceHealth({ moodle: { lastVerifiedAtUnix: 10_001, ageSeconds: -1 } });
  assertAdapterContradiction(future);
});

test("fails closed on malformed coverage claims and limitation metadata", () => {
  const badScope = makeSourceHealth({ moodle: { coverageClaim: "https://provider.example/raw" } });
  assert.throws(() => buildMorningBriefSourceHealthDiagnostics({ sourceHealth: badScope }), MorningBriefSourceHealthAdapterError);

  const duplicateLimitations = makeSourceHealth({ moodle: { limitations: ["bounded", "bounded"] } });
  assertAdapterContradiction(duplicateLimitations);
});

test("is deterministic for repeated equivalent input", () => {
  const sourceHealth = makeSourceHealth({
    gmail: { status: "refresh_failed", refreshAttempted: true, refreshSucceeded: false, freshnessState: "fresh" },
    calendar: { status: "stale_verified", freshnessState: "expired" },
  });

  const first = buildMorningBriefSourceHealthDiagnostics({ sourceHealth });
  const second = buildMorningBriefSourceHealthDiagnostics({ sourceHealth: structuredClone(sourceHealth) });
  assert.deepEqual(first, second);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
});

test("does not mutate the supplied morning-source-health-v1 envelope", () => {
  const sourceHealth = makeSourceHealth({
    moodle: { coverageClaim: "course.deadlines" },
    gmail: { status: "refresh_failed", refreshAttempted: true, refreshSucceeded: false, freshnessState: "fresh" },
  });
  const before = structuredClone(sourceHealth);

  buildMorningBriefSourceHealthDiagnostics({ sourceHealth });
  assert.deepEqual(sourceHealth, before);
});

test("returns a frozen adapter result and canonical frozen diagnostics", () => {
  const output = buildMorningBriefSourceHealthDiagnostics({ sourceHealth: makeSourceHealth() });
  assert.equal(Object.isFrozen(output), true);
  assert.equal(Object.isFrozen(output.moodle), true);
  assert.equal(Object.isFrozen(output.moodle.authorityBoundary), true);
});

function assertAdapterContradiction(sourceHealth) {
  assert.throws(
    () => buildMorningBriefSourceHealthDiagnostics({ sourceHealth }),
    (error) => error instanceof MorningBriefSourceHealthAdapterError
      && error.code === "contradictory_morning_source_health",
  );
}
