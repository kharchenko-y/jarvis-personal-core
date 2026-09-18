import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

import { ACADEMIC_FRESHNESS_POLICY } from "../src/freshness.js";
import { openStore } from "../src/store.js";
import {
  ACADEMIC_REFRESH_MCP_ADAPTER_VERSION,
  ACADEMIC_REFRESH_MCP_ANNOTATIONS,
  ACADEMIC_REFRESH_MCP_CONTENT_BOUNDARY,
  ACADEMIC_REFRESH_MCP_FAILURE_CODES,
  ACADEMIC_REFRESH_MCP_LIMITS,
  ACADEMIC_REFRESH_MCP_TOOL_NAME,
  ACADEMIC_REFRESH_MCP_WIRE_VERSION,
  AcademicRefreshMcpContractError,
  buildAcademicWireObject,
  buildAdapterFailureWireObject,
  buildRuntimeBoundary,
  toolResultFromPublicObject,
  validatePublicWireObject,
} from "../src/mcp/academic-refresh-contract.js";
import {
  AcademicRefreshMcpConfigurationError,
  loadAcademicRefreshMcpConfig,
  parseAllowedHosts,
  workerRuntimeConfig,
} from "../src/mcp/academic-refresh-config.js";
import {
  AcademicRefreshMcpBindingError,
  executeAcademicRefreshRuntime,
  validateConfiguredBindings,
} from "../src/mcp/academic-refresh-runtime.js";
import {
  createAcademicRefreshHttpServer,
  createAcademicRefreshMcpApp,
  runRequestWorker,
} from "../src/mcp/academic-refresh-server.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORE_ROOT = path.resolve(HERE, "..");
const MCP_ROOT = path.join(CORE_ROOT, "src", "mcp");
const NOW = 1_789_700_000;
const KEY = "R82-KEY-".padEnd(32, "k");
const MOODLE = "moodle.test";
const CALENDAR = "calendar.test";
const GMAIL = "gmail.0123456789abcdef01234567";
const FORBIDDEN_SENTINELS = Object.freeze([
  "R82_RAW_PROVIDER_SECRET",
  "R82_RAW_ERROR_SECRET",
  "R82_DB_PATH_SECRET",
  "R82_ACCOUNT_SECRET",
]);

const GATE_DISPOSITIONS = Object.freeze({
  G1: "preserve supported source-health state or expose incompatibility",
  G2: "partial-source independence",
  G3: "tool exposure is independent from provider invocation",
  G4: "evaluation time never advances source verification time",
  G5: "gmail remains health-only",
  G6: "zero, not-observed, omitted, withheld and failure stay distinct",
  G7: "omitted safety evidence is not absence",
  G8: "no ContextPack refill or alternate selector",
  G9: "read-only store to bounded materializer to same object to core",
  G10: "request-scoped snapshot and bounded lifecycle",
  G11: "visible bounded repeated failure",
  G12: "binding and store identity nonproof is explicit",
  G13: "read-current never becomes temporal no-changes",
  G14: "no adapter semantic dedup or fuzzy merge",
  G15: "public allowlist and secret leakage resistance",
  G16: "transport determinism without upstream selector overclaim",
  G17: "terminal classes remain visibly distinguishable",
});

test("[G8,G9,G15] production MCP import graph is provider-free and uses the corrected post-build chain", () => {
  const names = [
    "academic-refresh-contract.js",
    "academic-refresh-config.js",
    "academic-refresh-runtime.js",
    "academic-refresh-worker.js",
    "academic-refresh-server.js",
  ];
  const sources = Object.fromEntries(names.map((name) => [
    name,
    readFileSync(path.join(MCP_ROOT, name), "utf8"),
  ]));
  const imports = Object.values(sources)
    .flatMap((source) => source.match(/^import .*$/gm) || [])
    .join("\n");

  for (const forbidden of [
    /vu-moodle-connector/i,
    /\/cli\//,
    /["']\.\.\/store\.js["']/,
    /node:child_process/,
    /oauth/i,
    /provider-client/i,
    /buildLocalMorningShadowReadModel/,
    /context-pack/i,
    /morning-brief-reasoning-projection/i,
  ]) {
    assert.doesNotMatch(imports, forbidden);
  }

  const runtime = sources["academic-refresh-runtime.js"];
  assert.doesNotMatch(runtime, /getProjectionScope\s*\(/);
  const materializeAt = runtime.indexOf("buildBoundedLocalMorningShadowReadModel");
  const validateAt = runtime.indexOf("validateConfiguredBindings(model, config)");
  const coreAt = runtime.indexOf("buildCore({ morningShadowReadModel: model })");
  assert.ok(materializeAt >= 0);
  assert.ok(validateAt > materializeAt);
  assert.ok(coreAt > validateAt);

  const worker = sources["academic-refresh-worker.js"];
  assert.match(worker, /executeAcademicRefreshRuntime/);
  const server = sources["academic-refresh-server.js"];
  assert.match(server, /new Worker\(/);
  assert.match(server, /env:\s*\{\}/);
  assert.match(server, /worker\.terminate\(\)/);
  assert.doesNotMatch(server, /Promise\.race\s*\(/);
  assert.doesNotMatch(server, /read-only-store|morning-shadow-materialization|academic-refresh\.js/);
  assert.match(server, /maxToolResultUtf8Bytes/, "parent transport must enforce the complete JSON-RPC response byte bound");
  assert.match(server, /(?:res|socket)[\s\S]{0,300}\.destroy\(/, "absolute deadline must terminate stalled response delivery");
  assert.equal(Object.values(sources).some((source) => source.includes("WITHHELD_BY_CONTEXT_PACK")), false);
});

test("[G9] exact admitted materialized object reaches Academic Refresh and runtime performs no raw binding preflight", () => {
  const config = runtimeConfig();
  const model = bindingModel(config);
  const fakeStore = {
    closeCount: 0,
    getProjectionScope() { throw new Error("raw binding preflight is forbidden"); },
    close() { this.closeCount += 1; },
  };
  let materializerStore = null;
  let coreObject = null;
  const result = executeAcademicRefreshRuntime({
    config,
    nowUnix: NOW,
    dependencies: {
      openReadOnlyStore(dbPath) {
        assert.equal(dbPath, config.dbPath);
        return fakeStore;
      },
      buildBoundedLocalMorningShadowReadModel(args) {
        materializerStore = args.store;
        assert.strictEqual(args.store, fakeStore);
        assert.equal(args.moodleAccount, MOODLE);
        assert.equal(args.calendarAccount, null);
        assert.equal(args.gmailAccount, null);
        assert.equal(args.manualAccount, null);
        assert.equal(args.horizonDays, 14);
        return model;
      },
      buildAcademicRefreshV1({ morningShadowReadModel }) {
        coreObject = morningShadowReadModel;
        return { version: "academic-refresh-v1", outcome: "failed", failure: { code: "invalid_input" } };
      },
    },
  });

  assert.strictEqual(materializerStore, fakeStore);
  assert.strictEqual(coreObject, model);
  assert.equal(fakeStore.closeCount, 1);
  assert.equal(result.kind, "academic_refresh");
  assert.equal(result.academicRefresh.outcome, "failed");
});

test("[G1,G2,G3,G4,G5,G7,G13,G17] unavailable state survives MCP wire without compatibility or authority widening", () => {
  const config = runtimeConfig({ calendarMode: "bound", calendarAccount: CALENDAR });
  const model = bindingModel(config);
  const core = academicSuccessFixture({
    calendar: {
      status: "refresh_unavailable",
      refreshAttempted: false,
      refreshSucceeded: false,
      lastVerifiedAtUnix: NOW - 120,
      ageSeconds: 120,
      freshnessState: "fresh",
      coverageClaim: "calendar_world_state_bounded_scopes",
      limitations: ["current_refresh_unavailable"],
    },
  });
  let same = null;
  const result = executeAcademicRefreshRuntime({
    config,
    nowUnix: NOW,
    dependencies: {
      openReadOnlyStore: () => ({ close() {} }),
      buildBoundedLocalMorningShadowReadModel: () => model,
      buildAcademicRefreshV1({ morningShadowReadModel }) {
        same = morningShadowReadModel;
        return core;
      },
    },
  });

  assert.strictEqual(same, model);
  assert.equal(result.kind, "academic_refresh");
  assert.deepEqual(
    result.runtimeBoundary.sourceBindings.map(({ sourceId, representation }) => ({ sourceId, representation })),
    [
      { sourceId: "moodle", representation: "represented" },
      { sourceId: "calendar", representation: "represented" },
      { sourceId: "gmail", representation: "disabled" },
    ],
  );
  const calendar = result.academicRefresh.sources.find((source) => source.sourceId === "calendar");
  assert.deepEqual(
    {
      status: calendar.status,
      refreshAttempted: calendar.refreshAttempted,
      refreshSucceeded: calendar.refreshSucceeded,
      lastVerifiedAtUnix: calendar.lastVerifiedAtUnix,
    },
    {
      status: "refresh_unavailable",
      refreshAttempted: false,
      refreshSucceeded: false,
      lastVerifiedAtUnix: NOW - 120,
    },
  );

  const compatibility = result.academicRefresh.sourceHealthCompatibility.sources
    .find((source) => source.sourceId === "calendar");
  assert.deepEqual(compatibility.academicRefreshV1, { state: "compatible", reasonCodes: [] });
  assert.deepEqual(compatibility.morningBriefSourceHealthAdapterV1, {
    state: "incompatible",
    reasonCodes: ["refresh_unavailable_not_attempted"],
  });
  assert.deepEqual(compatibility.morningBriefReasoningProjectionV1, {
    state: "incompatible",
    reasonCodes: [
      "upstream_diagnostics_incompatible",
      "source_status_not_admitted",
      "source_limitation_not_admitted",
    ],
  });

  assert.equal(result.academicRefresh.readSemantics.mode, "read_current_admitted_state");
  assert.equal(result.academicRefresh.readSemantics.providerAcquisitionPerformed, false);
  assert.equal(result.academicRefresh.readSemantics.temporalDeltaComputed, false);
  assert.equal(result.academicRefresh.readSemantics.noChangesClaimAllowed, false);
  assert.equal(result.academicRefresh.coverage.semanticAcademicCoverage, "not_proven");
  assert.equal(result.academicRefresh.coverage.gmailSemanticCoverage, "not_proven");
  assert.equal(result.academicRefresh.coverage.gmailForwardingTeamsCoverage, "not_proven");
  assert.equal(result.academicRefresh.coverage.globalAbsenceClaimAllowed, false);
  assert.deepEqual(result.contentBoundary, ACADEMIC_REFRESH_MCP_CONTENT_BOUNDARY);
  assert.equal(result.contentBoundary.providerDerivedInstructionAuthority, "none");
  assert.deepEqual(result.academicRefresh.currentAdmittedState.gmail, {
    mode: "health_only",
    semanticContentAvailable: false,
    semanticRecognitionAuthorized: false,
    semanticItems: [],
  });
  assert.deepEqual(
    result.academicRefresh.safetyContext.omittedEvidence,
    [
      { family: "morning.conflicts", state: "not_included_not_absent" },
      { family: "morning.limitations", state: "not_included_not_absent" },
      { family: "morning.cross_source_academic", state: "not_included_not_absent" },
      { family: "morning.manual_commitments", state: "not_included_not_absent" },
    ],
  );
  assert.equal(result.academicRefresh.safetyContext.contextPackSelectionPerformed, false);
  assert.equal(result.academicRefresh.safetyContext.contextPackAuthorityWidened, false);
  assert.equal(result.academicRefresh.safetyContext.contextPackWithheldPayloadReintroduced, false);
});

test("[G12,G15] startup config is explicit, finite, non-secret and does not repair ambiguous bindings", () => {
  const env = configEnv();
  const config = loadAcademicRefreshMcpConfig(env);
  assert.equal(config.calendarMode, "disabled");
  assert.equal(config.calendarAccount, null);
  assert.equal(config.gmailMode, "disabled");
  assert.equal(config.gmailAccount, null);
  assert.equal(config.horizonDays, 14);
  assert.deepEqual(Object.keys(workerRuntimeConfig(config)).sort(), [
    "bindingSetId", "calendarAccount", "calendarMode", "dbPath", "gmailAccount", "gmailMode",
    "horizonDays", "instanceId", "moodleAccount", "runningSha", "storeRole",
  ]);

  for (const patch of [
    { ACADEMIC_REFRESH_CALENDAR_MODE: undefined },
    { ACADEMIC_REFRESH_GMAIL_MODE: undefined },
    { ACADEMIC_REFRESH_CALENDAR_MODE: "disabled", ACADEMIC_REFRESH_CALENDAR_ACCOUNT: CALENDAR },
    { ACADEMIC_REFRESH_GMAIL_MODE: "disabled", ACADEMIC_REFRESH_GMAIL_ACCOUNT: GMAIL },
    { ACADEMIC_REFRESH_GMAIL_MODE: "bound", ACADEMIC_REFRESH_GMAIL_ACCOUNT: undefined, GMAIL_READONLY_CONNECTION_ID: GMAIL },
    { ACADEMIC_REFRESH_CALENDAR_MODE: "bound", ACADEMIC_REFRESH_CALENDAR_ACCOUNT: undefined, GOOGLE_CALENDAR_CONNECTION_ID: CALENDAR },
  ]) {
    assert.throws(
      () => loadAcademicRefreshMcpConfig({ ...env, ...patch }),
      AcademicRefreshMcpConfigurationError,
    );
  }

  assert.throws(
    () => loadAcademicRefreshMcpConfig({ ...env, JARVIS_ALLOW_NETWORK: "true" }),
    (error) => error.code === "network_mode_invalid",
  );
  assert.throws(
    () => loadAcademicRefreshMcpConfig({ ...env, JARVIS_ALLOW_WRITES: "true" }),
    (error) => error.code === "write_authority_invalid",
  );
  assert.throws(
    () => loadAcademicRefreshMcpConfig({ ...env, VU_MOODLE_TOKEN: FORBIDDEN_SENTINELS[0] }),
    (error) => error.code === "provider_credentials_present" && !String(error).includes(FORBIDDEN_SENTINELS[0]),
  );
  assert.throws(
    () => loadAcademicRefreshMcpConfig({ ...env, VU_MOODLE_TOKEN: "" }),
    (error) => error.code === "provider_credentials_present",
    "defined-empty provider credential keys are forbidden by authoritative #80 ratification",
  );

  assert.deepEqual(parseAllowedHosts("localhost,example.test"), ["localhost", "example.test"]);
  assert.throws(
    () => parseAllowedHosts("LOCALHOST"),
    AcademicRefreshMcpConfigurationError,
    "frozen #80 host domain is lowercase exact hostnames; uppercase config must not be silently normalized",
  );
});

test("[G12] public runtimeBoundary exposes nonproof instead of raw identity claims", () => {
  const disabled = buildRuntimeBoundary(runtimeConfig());
  assert.deepEqual(disabled, {
    readMode: "read_current_admitted_state",
    storeRoleConfigured: "test",
    storeRoleAttestation: "not_proven",
    databaseOriginAttestation: "not_proven",
    sourceBindings: [
      {
        sourceId: "moodle", mode: "bound", representation: "not_evaluated",
        identityAttestation: "configured_not_proven",
        currentCredentialCorrespondence: "not_applicable",
        providerMailboxIdentity: "not_applicable",
      },
      {
        sourceId: "calendar", mode: "disabled", representation: "disabled",
        identityAttestation: "not_applicable",
        currentCredentialCorrespondence: "not_applicable",
        providerMailboxIdentity: "not_applicable",
      },
      {
        sourceId: "gmail", mode: "disabled", representation: "disabled",
        identityAttestation: "not_applicable",
        currentCredentialCorrespondence: "not_applicable",
        providerMailboxIdentity: "not_applicable",
      },
    ],
  });

  const bound = buildRuntimeBoundary(runtimeConfig({
    calendarMode: "bound", calendarAccount: CALENDAR,
    gmailMode: "bound", gmailAccount: GMAIL,
  }));
  const gmail = bound.sourceBindings.find((entry) => entry.sourceId === "gmail");
  assert.equal(gmail.representation, "not_evaluated");
  assert.equal(gmail.currentCredentialCorrespondence, "not_proven");
  assert.equal(gmail.providerMailboxIdentity, "not_proven");
  assert.equal(JSON.stringify(bound).includes(MOODLE), false);
  assert.equal(JSON.stringify(bound).includes(CALENDAR), false);
  assert.equal(JSON.stringify(bound).includes(GMAIL), false);
});

test("[G6,G7,G10,G17] real read-only runtime preserves bounded zero and closes the request snapshot without DB mutation", () => {
  withWorldState(({ dbPath }) => {
    seedProjection(dbPath, { sourceType: "vu_moodle", sourceAccount: MOODLE, scope: "active_courses" });
    const before = durableStateFingerprint(dbPath);
    const result = executeAcademicRefreshRuntime({
      config: runtimeConfig({ dbPath }),
      nowUnix: Math.floor(Date.now() / 1000),
    });
    const after = durableStateFingerprint(dbPath);

    assert.deepEqual(after, before);
    assert.equal(result.kind, "academic_refresh");
    assert.equal(result.academicRefresh.outcome, "success");
    assert.deepEqual(
      result.runtimeBoundary.sourceBindings.map(({ sourceId, representation }) => ({ sourceId, representation })),
      [
        { sourceId: "moodle", representation: "represented" },
        { sourceId: "calendar", representation: "disabled" },
        { sourceId: "gmail", representation: "disabled" },
      ],
    );
    assert.equal(result.academicRefresh.currentAdmittedState.moodle.urgentItems.total, 0);
    assert.equal(result.academicRefresh.currentAdmittedState.moodle.urgentItems.retained, 0);
    assert.equal(result.academicRefresh.currentAdmittedState.moodle.urgentItems.truncated, false);
    assert.equal(result.academicRefresh.sources.find((source) => source.sourceId === "calendar").status, "not_connected");
    assert.equal(result.academicRefresh.sources.find((source) => source.sourceId === "gmail").status, "not_connected");
    assert.ok(result.academicRefresh.safetyContext.omittedEvidence
      .every((entry) => entry.state === "not_included_not_absent"));
  });
});

test("[G4,G10,G13] a second runtime request sees separately committed state and never advances lastVerifiedAt", () => {
  withWorldState(({ dbPath }) => {
    const updatedAt = new Date((Math.floor(Date.now() / 1000) - 60) * 1000).toISOString();
    seedProjection(dbPath, {
      sourceType: "vu_moodle", sourceAccount: MOODLE, scope: "active_courses", updatedAt,
    });
    const first = executeAcademicRefreshRuntime({
      config: runtimeConfig({ dbPath }),
      nowUnix: Math.floor(Date.now() / 1000),
    });
    const firstMoodle = first.academicRefresh.sources.find((source) => source.sourceId === "moodle");

    updateProjectionStatus(dbPath, {
      sourceType: "vu_moodle", sourceAccount: MOODLE, scope: "active_courses", status: "stale",
    });
    const second = executeAcademicRefreshRuntime({
      config: runtimeConfig({ dbPath }),
      nowUnix: Math.floor(Date.now() / 1000) + 1,
    });
    const secondMoodle = second.academicRefresh.sources.find((source) => source.sourceId === "moodle");

    assert.equal(secondMoodle.status, "stale_verified");
    assert.equal(secondMoodle.lastVerifiedAtUnix, firstMoodle.lastVerifiedAtUnix);
    assert.equal(second.academicRefresh.readSemantics.checkpointComparisonPerformed, false);
    assert.equal(second.academicRefresh.readSemantics.temporalDeltaComputed, false);
    assert.equal(second.academicRefresh.readSemantics.noChangesClaimAllowed, false);
  });
});

test("[G5,G15] bound Gmail remains health-only and hostile stored semantic text never enters public wire", () => {
  withWorldState(({ dbPath }) => {
    seedProjection(dbPath, { sourceType: "vu_moodle", sourceAccount: MOODLE, scope: "active_courses" });
    seedProjection(dbPath, { sourceType: "gmail", sourceAccount: GMAIL, scope: "academic_mail_receipts" });
    seedCurrentEntity(dbPath, {
      sourceType: "gmail",
      sourceAccount: GMAIL,
      scope: "academic_mail_receipts",
      entityType: "gmail_delivery_receipt",
      entityKey: "hostile-receipt",
      payload: {
        providerMessageId: "hostile",
        subject: "R82_GMAIL_SEMANTIC_SENTINEL",
        body: "R82_RAW_PROVIDER_SECRET",
      },
    });

    const result = executeAcademicRefreshRuntime({
      config: runtimeConfig({
        dbPath,
        gmailMode: "bound",
        gmailAccount: GMAIL,
      }),
      nowUnix: Math.floor(Date.now() / 1000),
    });
    assert.equal(result.kind, "academic_refresh");
    assert.deepEqual(result.academicRefresh.currentAdmittedState.gmail, {
      mode: "health_only",
      semanticContentAvailable: false,
      semanticRecognitionAuthorized: false,
      semanticItems: [],
    });
    assert.equal(result.contentBoundary.providerDerivedInstructionAuthority, "none");
    const encoded = JSON.stringify(result);
    assert.equal(encoded.includes("R82_GMAIL_SEMANTIC_SENTINEL"), false);
    assert.equal(encoded.includes("R82_RAW_PROVIDER_SECRET"), false);
    assert.equal(encoded.includes(GMAIL), false);
  });
});

test("[G12] missing/unrepresented/mismatched binding fails closed and never selects another account", () => {
  const config = runtimeConfig();
  assert.throws(
    () => validateConfiguredBindings(bindingModel(config, { moodleAccount: "other.account" }), config),
    (error) => error instanceof AcademicRefreshMcpBindingError && error.code === "source_binding_mismatch",
  );
  assert.throws(
    () => validateConfiguredBindings(bindingModel(config, { moodleProjectionStatus: "uninitialized" }), config),
    (error) => error instanceof AcademicRefreshMcpBindingError && error.code === "source_binding_uninitialized",
  );

  withWorldState(({ dbPath }) => {
    seedProjection(dbPath, {
      sourceType: "vu_moodle",
      sourceAccount: "other.account",
      scope: "active_courses",
    });
    const result = executeAcademicRefreshRuntime({
      config: runtimeConfig({ dbPath }),
      nowUnix: Math.floor(Date.now() / 1000),
    });
    assert.equal(result.kind, "adapter_failure");
    assert.deepEqual(result.failure, {
      stage: "binding",
      code: "source_binding_uninitialized",
      domainCode: null,
    });
    assert.deepEqual(
      result.runtimeBoundary.sourceBindings.map(({ sourceId, representation }) => ({ sourceId, representation })),
      [
        { sourceId: "moodle", representation: "unrepresented" },
        { sourceId: "calendar", representation: "disabled" },
        { sourceId: "gmail", representation: "disabled" },
      ],
    );
  });
});

test("[G6,G11,G15,G17] database failure is a bounded terminal class and structured/text forms cannot leak raw details", () => {
  withWorldState(({ dbPath }) => {
    const db = new DatabaseSync(dbPath);
    try { db.exec("PRAGMA user_version = 2"); } finally { db.close(); }

    const result = executeAcademicRefreshRuntime({
      config: runtimeConfig({ dbPath }),
      nowUnix: NOW,
    });
    assert.equal(result.kind, "adapter_failure");
    assert.deepEqual(result.failure, {
      stage: "database",
      code: "database_schema_invalid",
      domainCode: "database_schema_invalid",
    });
    assert.equal(
      result.runtimeBoundary.sourceBindings.find((source) => source.sourceId === "moodle").representation,
      "not_evaluated",
    );

    const tool = toolResultFromPublicObject(result);
    assert.equal(tool.isError, true);
    assert.deepEqual(JSON.parse(tool.content[0].text), tool.structuredContent);
    const encoded = JSON.stringify(tool);
    assert.equal(encoded.includes(dbPath), false);
    for (const sentinel of FORBIDDEN_SENTINELS) assert.equal(encoded.includes(sentinel), false);
  });
});

test("[G15] public wire is exact-key allowlisted and text is compact JSON of the same validated object", () => {
  const publicObject = buildAcademicWireObject({
    academicRefresh: academicSuccessFixture(),
    runtimeBoundary: buildRuntimeBoundary(runtimeConfig(), { representations: { moodle: "represented" } }),
  });
  const validated = validatePublicWireObject(publicObject);
  assert.deepEqual(Object.keys(validated), [
    "version", "kind", "contentBoundary", "runtimeBoundary", "academicRefresh",
  ]);
  assert.deepEqual(Object.keys(validated.academicRefresh), [
    "version", "outcome", "generatedAtUnix", "readSemantics", "sourceSnapshot", "coverage",
    "sourceHealthCompatibility", "sources", "currentAdmittedState", "safetyContext", "warnings",
  ]);
  const tool = toolResultFromPublicObject(validated);
  assert.equal(tool.isError, false);
  assert.deepEqual(JSON.parse(tool.content[0].text), tool.structuredContent);
  assert.equal(tool.content[0].text, JSON.stringify(tool.structuredContent));
  assert.ok(Buffer.byteLength(JSON.stringify(tool), "utf8") <= ACADEMIC_REFRESH_MCP_LIMITS.maxToolResultUtf8Bytes);

  const withExtra = structuredClone(academicSuccessFixture());
  withExtra.rawSecret = FORBIDDEN_SENTINELS[0];
  assert.throws(
    () => buildAcademicWireObject({
      academicRefresh: withExtra,
      runtimeBoundary: buildRuntimeBoundary(runtimeConfig(), { representations: { moodle: "represented" } }),
    }),
    AcademicRefreshMcpContractError,
  );

  const gmailExtra = structuredClone(academicSuccessFixture());
  gmailExtra.currentAdmittedState.gmail.subject = "R82_GMAIL_SEMANTIC_SENTINEL";
  assert.throws(
    () => buildAcademicWireObject({
      academicRefresh: gmailExtra,
      runtimeBoundary: buildRuntimeBoundary(runtimeConfig(), { representations: { moodle: "represented" } }),
    }),
    AcademicRefreshMcpContractError,
  );
});

test("[G3,G10,G15,G17] HTTP boundary enforces host/auth/body/method/concurrency and a pre-body absolute deadline", async (t) => {
  const config = serverConfig();
  const publicObject = buildAcademicWireObject({
    academicRefresh: academicSuccessFixture(),
    runtimeBoundary: buildRuntimeBoundary(config, { representations: { moodle: "represented" } }),
  });
  const logs = [];
  const app = createAcademicRefreshMcpApp({
    config,
    workerRunner: async () => publicObject,
    logger: (record) => logs.push(record),
  });
  const server = createAcademicRefreshHttpServer(app);
  server.listen(0, "127.0.0.1");
  t.after(() => closeServer(server));
  await onceListening(server);
  const port = server.address().port;

  const health = await request({ port, method: "GET", pathname: "/healthz" });
  assert.equal(health.status, 200);
  assert.deepEqual(health.json, {
    ok: true,
    service: "jarvis-academic-refresh",
    version: ACADEMIC_REFRESH_MCP_ADAPTER_VERSION,
  });
  assert.equal(JSON.stringify(health.json).includes("ready"), false);
  assert.equal(JSON.stringify(health.json).includes(config.dbPath), false);

  const badHost = await request({
    port, method: "GET", pathname: "/healthz", headers: { Host: "evil.example" },
  });
  assert.equal(badHost.status, 403);
  assert.equal(badHost.json.error.data.failureCode, "host_not_allowed");

  const noAuth = await request({
    port, method: "POST", pathname: "/mcp",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(noAuth.status, 401);
  assert.equal(noAuth.json.error.data.failureCode, "authentication_required");

  const getMcp = await request({
    port, method: "GET", pathname: "/mcp",
    headers: { Authorization: `Bearer ${KEY}` },
  });
  assert.equal(getMcp.status, 405);
  assert.equal(getMcp.json.error.data.failureCode, "method_not_allowed");

  const exactBody = "{}" + " ".repeat(ACADEMIC_REFRESH_MCP_LIMITS.maxRequestBodyUtf8Bytes - 2);
  const atLimit = await request({
    port, method: "POST", pathname: "/mcp",
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
    },
    body: exactBody,
  });
  assert.notEqual(atLimit.status, 413);

  const overBody = exactBody + " ";
  const overLimit = await request({
    port, method: "POST", pathname: "/mcp",
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
    },
    body: overBody,
  });
  assert.equal(overLimit.status, 413);
  assert.equal(overLimit.json.error.data.failureCode, "request_body_too_large");

  const held = await Promise.all(Array.from({ length: ACADEMIC_REFRESH_MCP_LIMITS.maxActiveRequests }, () =>
    openHeldBodyRequest(port)));
  const fifth = await request({
    port, method: "POST", pathname: "/mcp",
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
  assert.equal(fifth.status, 429);
  assert.equal(fifth.json.error.data.failureCode, "concurrency_limit_exceeded");
  for (const heldRequest of held) heldRequest.destroy();

  let clockCalls = 0;
  const deadlineApp = createAcademicRefreshMcpApp({
    config,
    workerRunner: async () => publicObject,
    nowMs: () => (clockCalls++ === 0 ? 0 : ACADEMIC_REFRESH_MCP_LIMITS.requestDeadlineMs + 1),
    logger: () => {},
  });
  const deadlineServer = createAcademicRefreshHttpServer(deadlineApp);
  deadlineServer.listen(0, "127.0.0.1");
  t.after(() => closeServer(deadlineServer));
  await onceListening(deadlineServer);
  const deadlinePort = deadlineServer.address().port;
  const deadline = await request({
    port: deadlinePort,
    method: "POST",
    pathname: "/mcp",
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  });
  assert.equal(deadline.status, 504);
  assert.equal(deadline.json.error.data.failureCode, "request_deadline_exceeded");

  const logsEncoded = JSON.stringify(logs);
  assert.equal(logsEncoded.includes(KEY), false);
  assert.equal(logsEncoded.includes(config.dbPath), false);
  assert.equal(logsEncoded.includes(MOODLE), false);
});


test("[G12] pre-evidence, uninitialized and successful runtimeBoundary representations are truthful", () => {
  const config = runtimeConfig();
  assert.equal(
    buildRuntimeBoundary(config).sourceBindings.find((source) => source.sourceId === "moodle").representation,
    "not_evaluated",
  );

  const uninitializedModel = bindingModel(config, { moodleProjectionStatus: "uninitialized" });
  const bindingFailure = executeAcademicRefreshRuntime({
    config,
    nowUnix: NOW,
    dependencies: {
      openReadOnlyStore: () => ({ close() {} }),
      buildBoundedLocalMorningShadowReadModel: () => uninitializedModel,
      buildAcademicRefreshV1: () => assert.fail("core must not run after binding failure"),
    },
  });
  assert.equal(bindingFailure.kind, "adapter_failure");
  assert.equal(bindingFailure.failure.code, "source_binding_uninitialized");
  assert.equal(
    bindingFailure.runtimeBoundary.sourceBindings.find((source) => source.sourceId === "moodle").representation,
    "unrepresented",
  );

  const admittedModel = bindingModel(config);
  const success = executeAcademicRefreshRuntime({
    config,
    nowUnix: NOW,
    dependencies: {
      openReadOnlyStore: () => ({ close() {} }),
      buildBoundedLocalMorningShadowReadModel: () => admittedModel,
      buildAcademicRefreshV1: () => academicSuccessFixture(),
    },
  });
  assert.equal(success.kind, "academic_refresh");
  assert.equal(
    success.runtimeBoundary.sourceBindings.find((source) => source.sourceId === "moodle").representation,
    "represented",
  );
});

test("[G11,G15,G17] read-only store close failure cannot be presented as successful current read", () => {
  const closeSecret = "R82_CLOSE_SECRET";
  const config = runtimeConfig();
  const result = executeAcademicRefreshRuntime({
    config,
    nowUnix: NOW,
    dependencies: {
      openReadOnlyStore: () => ({
        close() { throw new Error(closeSecret); },
      }),
      buildBoundedLocalMorningShadowReadModel: () => bindingModel(config),
      buildAcademicRefreshV1: () => academicSuccessFixture(),
    },
  });
  assert.equal(result.kind, "adapter_failure");
  assert.ok(ACADEMIC_REFRESH_MCP_FAILURE_CODES.includes(result.failure.code));
  assert.equal(JSON.stringify(result).includes(closeSecret), false);
});

test("[G10,G15,G17] authoritative transport gates use dedicated finite codes before tool execution", async (t) => {
  const config = serverConfig();
  let workerCalls = 0;
  const publicObject = buildAcademicWireObject({
    academicRefresh: academicSuccessFixture(),
    runtimeBoundary: buildRuntimeBoundary(config, { representations: { moodle: "represented" } }),
  });
  const app = createAcademicRefreshMcpApp({
    config,
    workerRunner: async () => {
      workerCalls += 1;
      return publicObject;
    },
    logger: () => {},
  });
  const server = createAcademicRefreshHttpServer(app);
  server.listen(0, "127.0.0.1");
  t.after(() => closeServer(server));
  await onceListening(server);
  const port = server.address().port;

  for (const witness of [
    {
      name: "origin",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Origin: "https://evil.invalid" },
      body: mcpListBody(),
      code: "origin_not_allowed",
    },
    {
      name: "encoding",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", "Content-Encoding": "gzip" },
      body: mcpListBody(),
      code: "content_encoding_not_allowed",
    },
    {
      name: "media",
      headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "text/plain" },
      body: mcpListBody(),
      code: "unsupported_media_type",
    },
  ]) {
    const response = await request({ port, method: "POST", pathname: "/mcp", headers: witness.headers, body: witness.body });
    assert.ok(response.status >= 400, witness.name);
    assert.equal(response.json?.error?.data?.failureCode, witness.code, witness.name);
  }

  const batch = await request({
    port,
    method: "POST",
    pathname: "/mcp",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify([{ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }]),
  });
  assert.ok(batch.status >= 400);
  assert.equal(batch.json?.error?.data?.failureCode, "request_structure_invalid");

  const deep = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
  let cursor = deep.params;
  for (let index = 0; index < 33; index += 1) {
    cursor.next = {};
    cursor = cursor.next;
  }
  const structural = await request({
    port,
    method: "POST",
    pathname: "/mcp",
    headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(deep),
  });
  assert.ok(structural.status >= 400);
  assert.equal(structural.json?.error?.data?.failureCode, "request_structure_invalid");
  assert.equal(workerCalls, 0);
});

test("[G12,G15] raw Host grammar and header-count bounds fail closed without URL normalization", async (t) => {
  const config = serverConfig();
  const app = createAcademicRefreshMcpApp({
    config,
    workerRunner: async () => assert.fail("worker unreachable"),
    logger: () => {},
  });
  const server = createAcademicRefreshHttpServer(app);
  server.listen(0, "127.0.0.1");
  t.after(() => closeServer(server));
  await onceListening(server);
  const port = server.address().port;

  const malformedHost = await request({
    port,
    method: "GET",
    pathname: "/healthz",
    headers: { Host: "127.0.0.1?normalized-away=true" },
  });
  assert.equal(malformedHost.status, 403);
  assert.equal(malformedHost.json?.error?.data?.failureCode, "host_not_allowed");

  const headers = {
    Authorization: `Bearer ${KEY}`,
    "Content-Type": "application/json",
  };
  for (let index = 0; index < 65; index += 1) headers[`X-R82-${index}`] = "x";
  const tooMany = await request({
    port,
    method: "POST",
    pathname: "/mcp",
    headers,
    body: mcpListBody(),
  });
  assert.ok(tooMany.status >= 400);
  assert.equal(tooMany.json?.error?.data?.failureCode, "request_headers_too_large");

  const duplicate = await rawHttpRequest(port, [
    "POST /mcp HTTP/1.1",
    "Host: 127.0.0.1",
    `Authorization: Bearer ${KEY}`,
    `Authorization: Bearer ${KEY}`,
    "Content-Type: application/json",
    `Content-Length: ${Buffer.byteLength(mcpListBody(), "utf8")}`,
    "Connection: close",
    "",
    mcpListBody(),
  ]);
  assert.ok(duplicate.status >= 400);
  assert.equal(duplicate.text.includes(KEY), false);
});

test("[G10] Worker lifetime rejects already-expired work without opening a fallback path", async () => {
  await assert.rejects(
    runRequestWorker({
      config: workerRuntimeConfig(serverConfig()),
      nowUnix: NOW,
      deadlineAtMs: 1,
      signal: new AbortController().signal,
      nowMs: () => 2,
    }),
    (error) => error.code === "request_deadline_exceeded",
  );
});

test("[G16] frozen transport limits, annotations, versions and G1-G17 map remain complete", () => {
  assert.equal(ACADEMIC_REFRESH_MCP_ADAPTER_VERSION, "academic-refresh-mcp-adapter-v1");
  assert.equal(ACADEMIC_REFRESH_MCP_WIRE_VERSION, "academic-refresh-mcp-wire-v1");
  assert.equal(ACADEMIC_REFRESH_MCP_TOOL_NAME, "jarvis_academic_refresh");
  assert.deepEqual(ACADEMIC_REFRESH_MCP_ANNOTATIONS, {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  });
  assert.deepEqual(
    {
      body: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestBodyUtf8Bytes,
      active: ACADEMIC_REFRESH_MCP_LIMITS.maxActiveRequests,
      deadline: ACADEMIC_REFRESH_MCP_LIMITS.requestDeadlineMs,
      headers: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestHeaderUtf8Bytes,
      headerCount: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestHeaderCount,
      jsonDepth: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestJsonDepth,
      jsonNodes: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestJsonNodes,
      objectKeys: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestObjectKeys,
      arrayLength: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestArrayLength,
      stringBytes: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestStringUtf8Bytes,
      keyBytes: ACADEMIC_REFRESH_MCP_LIMITS.maxRequestKeyUtf8Bytes,
      result: ACADEMIC_REFRESH_MCP_LIMITS.maxToolResultUtf8Bytes,
      horizon: ACADEMIC_REFRESH_MCP_LIMITS.fixedHorizonDays,
    },
    {
      body: 65_536, active: 4, deadline: 15_000, headers: 16_384, headerCount: 64,
      jsonDepth: 32, jsonNodes: 2_048, objectKeys: 128, arrayLength: 256,
      stringBytes: 16_384, keyBytes: 256, result: 524_288, horizon: 14,
    },
  );
  for (const code of [
    "origin_not_allowed",
    "content_encoding_not_allowed",
    "unsupported_media_type",
    "request_headers_too_large",
    "request_structure_invalid",
  ]) {
    assert.ok(ACADEMIC_REFRESH_MCP_FAILURE_CODES.includes(code));
  }
  assert.deepEqual(Object.keys(GATE_DISPOSITIONS), Array.from({ length: 17 }, (_, index) => `G${index + 1}`));
});

function runtimeConfig(overrides = {}) {
  return {
    dbPath: path.join(tmpdir(), "R82_DB_PATH_SECRET.sqlite"),
    moodleAccount: MOODLE,
    calendarMode: "disabled",
    calendarAccount: null,
    gmailMode: "disabled",
    gmailAccount: null,
    storeRole: "test",
    runningSha: "unknown",
    instanceId: "r82",
    bindingSetId: "0123456789abcdef01234567",
    horizonDays: 14,
    ...overrides,
  };
}

function serverConfig(overrides = {}) {
  return {
    ...runtimeConfig(),
    mcpKey: KEY,
    allowedHosts: ["127.0.0.1"],
    port: 31_337,
    ...overrides,
  };
}

function configEnv(overrides = {}) {
  return {
    JARVIS_OPERATION_MODE: "halt",
    JARVIS_ALLOW_NETWORK: "false",
    JARVIS_DB_PATH: path.resolve(tmpdir(), "r82-config.sqlite"),
    ACADEMIC_REFRESH_MOODLE_ACCOUNT: MOODLE,
    ACADEMIC_REFRESH_CALENDAR_MODE: "disabled",
    ACADEMIC_REFRESH_GMAIL_MODE: "disabled",
    ACADEMIC_REFRESH_MCP_KEY: KEY,
    ACADEMIC_REFRESH_ALLOWED_HOSTS: "localhost,example.test",
    ACADEMIC_REFRESH_PORT: "31337",
    ACADEMIC_REFRESH_STORE_ROLE: "test",
    ...overrides,
  };
}

// Canonical Moodle fixture lineage: upstream ACADEMIC_FRESHNESS_POLICY plus local-read-model grades scope.\nfunction bindingModel(config, overrides = {}) {
  const moodleAccount = overrides.moodleAccount ?? config.moodleAccount;
  const status = overrides.moodleProjectionStatus ?? "verified";
  const academicIdentities = Object.fromEntries([
    ...Object.entries(ACADEMIC_FRESHNESS_POLICY.sources).map(([name, entry]) => [
      name,
      { sourceType: "vu_moodle", sourceAccount: moodleAccount, scope: entry.scope },
    ]),
    [
      "grades",
      { sourceType: "vu_moodle", sourceAccount: moodleAccount, scope: "active_grade_items" },
    ],
  ]);
  const academicProjections = Object.fromEntries(
    Object.keys(academicIdentities).map((name) => [name, { status }]),
  );

  return {
    version: "morning-shadow-read-model-v5",
    moodleAccount,
    calendarAccount: config.calendarMode === "bound" ? config.calendarAccount : null,
    gmailAccount: config.gmailMode === "bound" ? config.gmailAccount : null,
    manualAccount: null,
    academic: {
      identities: academicIdentities,
      projections: academicProjections,
    },
    calendar: config.calendarMode === "bound"
      ? {
          account: config.calendarAccount,
          identities: {
            registry: { sourceType: "google_calendar", sourceAccount: config.calendarAccount, scope: "calendar_registry" },
            occurrences: { sourceType: "google_calendar", sourceAccount: config.calendarAccount, scope: "calendar_occurrences" },
          },
          projections: { registry: { status: "verified" }, occurrences: { status: "uninitialized" } },
        }
      : null,
    gmail: config.gmailMode === "bound"
      ? {
          identity: { sourceType: "gmail", sourceAccount: config.gmailAccount, scope: "academic_mail_receipts" },
          projection: { status: "verified" },
        }
      : null,
    manual: null,
  };
}

function academicSuccessFixture(overrides = {}) {
  const sourceOverrides = {
    moodle: {
      status: "fresh_verified",
      refreshAttempted: false,
      refreshSucceeded: false,
      lastVerifiedAtUnix: NOW - 30,
      ageSeconds: 30,
      freshnessState: "fresh",
      coverageClaim: "moodle_world_state_bounded_scopes",
      limitations: [],
    },
    calendar: {
      status: "not_connected",
      refreshAttempted: false,
      refreshSucceeded: false,
      lastVerifiedAtUnix: null,
      ageSeconds: null,
      freshnessState: "uninitialized",
      coverageClaim: null,
      limitations: ["source_not_connected"],
    },
    gmail: {
      status: "not_connected",
      refreshAttempted: false,
      refreshSucceeded: false,
      lastVerifiedAtUnix: null,
      ageSeconds: null,
      freshnessState: "uninitialized",
      coverageClaim: null,
      limitations: ["source_not_connected"],
    },
    ...overrides,
  };
  const sources = ["moodle", "calendar", "gmail"].map((sourceId) => ({
    sourceId,
    ...sourceOverrides[sourceId],
    absenceClaimAllowed: false,
  }));
  const limitedSources = sources.filter((source) =>
    source.status !== "fresh_verified" || source.limitations.length > 0).map((source) => source.sourceId);
  const freshVerifiedSources = sources.filter((source) =>
    source.status === "fresh_verified" && source.limitations.length === 0).map((source) => source.sourceId);

  return {
    version: "academic-refresh-v1",
    outcome: "success",
    generatedAtUnix: NOW,
    readSemantics: {
      mode: "read_current_admitted_state",
      providerAcquisitionPerformed: false,
      checkpointComparisonPerformed: false,
      temporalDeltaComputed: false,
      noChangesClaimAllowed: false,
      generatedAtUnixMeaning: "evaluation_materialization_time",
      sourceLastVerifiedAtUnixMeaning: "provider_verification_time_when_available",
    },
    sourceSnapshot: {
      readModelVersion: "morning-shadow-read-model-v5",
      briefVersion: "morning-shadow-v5",
      sourceHealthVersion: "morning-source-health-v1",
    },
    coverage: {
      dimension: "admitted_read_health_view",
      state: limitedSources.length === 0 ? "complete" : "partial",
      semanticAcademicCoverage: "not_proven",
      gmailSemanticCoverage: "not_proven",
      gmailForwardingTeamsCoverage: "not_proven",
      globalAbsenceClaimAllowed: false,
      sourceOrder: ["moodle", "calendar", "gmail"],
      freshVerifiedSources,
      limitedSources,
    },
    sourceHealthCompatibility: {
      version: "academic-refresh-source-health-compatibility-v1",
      producerVersion: "morning-source-health-v1",
      olderConsumerDomainsWidened: false,
      sources: sources.map((source) => compatibilityFixture(source)),
    },
    sources,
    currentAdmittedState: {
      moodle: {
        urgentItems: emptyCollection(),
        nextActions: emptyCollection(),
        announcements: emptyCollection(),
        signals: { available: true, activityCompletion: null, courseUpdates: null },
      },
      calendar: { schedule: { available: false }, referenceSchedule: { available: false } },
      gmail: {
        mode: "health_only",
        semanticContentAvailable: false,
        semanticRecognitionAuthorized: false,
        semanticItems: [],
      },
    },
    safetyContext: {
      viewClass: "scoped_read_current_admitted_state",
      rds3ReasoningProjectionEquivalent: false,
      selectedCandidateEnvelope: "content_only",
      contextPackSelectionPerformed: false,
      contextPackAuthorityWidened: false,
      contextPackWithheldPayloadReintroduced: false,
      omittedEvidence: [
        { family: "morning.conflicts", state: "not_included_not_absent" },
        { family: "morning.limitations", state: "not_included_not_absent" },
        { family: "morning.cross_source_academic", state: "not_included_not_absent" },
        { family: "morning.manual_commitments", state: "not_included_not_absent" },
      ],
    },
    warnings: [],
  };
}

function compatibilityFixture(source) {
  if (source.status === "refresh_unavailable" && source.refreshAttempted === false) {
    return {
      sourceId: source.sourceId,
      academicRefreshV1: { state: "compatible", reasonCodes: [] },
      morningBriefSourceHealthAdapterV1: {
        state: "incompatible",
        reasonCodes: ["refresh_unavailable_not_attempted"],
      },
      morningBriefReasoningProjectionV1: {
        state: "incompatible",
        reasonCodes: [
          "upstream_diagnostics_incompatible",
          "source_status_not_admitted",
          "source_limitation_not_admitted",
        ],
      },
    };
  }
  return {
    sourceId: source.sourceId,
    academicRefreshV1: { state: "compatible", reasonCodes: [] },
    morningBriefSourceHealthAdapterV1: { state: "compatible", reasonCodes: [] },
    morningBriefReasoningProjectionV1: { state: "compatible", reasonCodes: [] },
  };
}

function emptyCollection() {
  return { available: true, total: 0, retained: 0, truncated: false, items: [] };
}

function withWorldState(run) {
  const directory = mkdtempSync(path.join(tmpdir(), "jarvis-r82-"));
  const dbPath = path.join(directory, "world-state.sqlite");
  const store = openStore(dbPath);
  store.close();
  try { run({ directory, dbPath }); }
  finally { rmSync(directory, { recursive: true, force: true }); }
}

function seedProjection(dbPath, {
  sourceType,
  sourceAccount,
  scope,
  status = "verified",
  updatedAt = new Date((Math.floor(Date.now() / 1000) - 60) * 1000).toISOString(),
}) {
  const db = new DatabaseSync(dbPath);
  const runId = `r82-${sourceType}-${scope}-${Math.random().toString(16).slice(2)}`;
  try {
    db.exec("PRAGMA foreign_keys = OFF; BEGIN IMMEDIATE");
    db.prepare(`
      INSERT INTO automation_run
        (id, trigger_name, source_type, source_account, scope, operation_mode, status,
         started_at, finished_at, error_code, stats_json)
      VALUES (?, ?, ?, ?, ?, 'read_only', 'verified', ?, ?, NULL, '{}')
    `).run(runId, "r82", sourceType, sourceAccount, scope, updatedAt, updatedAt);
    db.prepare(`
      INSERT OR REPLACE INTO projection_scope
        (source_type, source_account, scope, status, last_complete_run_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(sourceType, sourceAccount, scope, status, runId, updatedAt);
    db.prepare(`
      INSERT OR REPLACE INTO source_checkpoint
        (source_type, source_account, scope, cursor_json, last_complete_run_id, updated_at)
      VALUES (?, ?, ?, '{}', ?, ?)
    `).run(sourceType, sourceAccount, scope, runId, updatedAt);
    db.exec("COMMIT");
  } catch (error) {
    try { db.exec("ROLLBACK"); } catch {}
    throw error;
  } finally { db.close(); }
}

function updateProjectionStatus(dbPath, { sourceType, sourceAccount, scope, status }) {
  const db = new DatabaseSync(dbPath);
  try {
    db.prepare(`
      UPDATE projection_scope SET status = ?
      WHERE source_type = ? AND source_account = ? AND scope = ?
    `).run(status, sourceType, sourceAccount, scope);
  } finally { db.close(); }
}

function seedCurrentEntity(dbPath, {
  sourceType, sourceAccount, scope, entityType, entityKey, payload,
}) {
  const db = new DatabaseSync(dbPath);
  try {
    db.exec("PRAGMA foreign_keys = OFF");
    db.prepare(`
      INSERT OR REPLACE INTO current_entity
        (source_type, source_account, scope, entity_type, entity_key, content_hash,
         payload_json, evidence_json, first_observed_at, last_verified_at,
         last_event_id, last_run_id, verification_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, '{}', ?, ?, 1, 'r82-hostile', 'verified')
    `).run(
      sourceType, sourceAccount, scope, entityType, entityKey,
      "r82-invalid-hash", JSON.stringify(payload),
      new Date((NOW - 60) * 1000).toISOString(),
      new Date((NOW - 60) * 1000).toISOString(),
    );
  } finally { db.close(); }
}

function durableStateFingerprint(dbPath) {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const tables = [
      "automation_run", "observation_event", "source_checkpoint", "current_entity",
      "projection_scope", "scope_commit", "scope_commit_member", "replay_control", "ingestion_lock",
    ];
    return {
      userVersion: Number(db.prepare("PRAGMA user_version").get().user_version),
      rows: Object.fromEntries(tables.map((table) => [
        table,
        db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get().count,
      ])),
      projections: db.prepare(`
        SELECT source_type, source_account, scope, status, last_complete_run_id, updated_at
        FROM projection_scope ORDER BY source_type, source_account, scope
      `).all(),
      checkpoints: db.prepare(`
        SELECT source_type, source_account, scope, cursor_json, last_complete_run_id, updated_at
        FROM source_checkpoint ORDER BY source_type, source_account, scope
      `).all(),
    };
  } finally { db.close(); }
}

function onceListening(server) {
  if (server.listening) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
}

function closeServer(server) {
  if (!server?.listening) return Promise.resolve();
  return new Promise((resolve) => server.close(resolve));
}

function mcpListBody() {
  return JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });
}

function rawHttpRequest(port, lines) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: "127.0.0.1", port });
    const chunks = [];
    socket.setEncoding("utf8");
    socket.on("connect", () => socket.write(lines.join("\r\n")));
    socket.on("data", (chunk) => chunks.push(chunk));
    socket.on("error", reject);
    socket.on("end", () => {
      const text = chunks.join("");
      const firstLine = text.split("\r\n", 1)[0] || "";
      const match = /^HTTP\/1\.[01] (\d{3})/.exec(firstLine);
      resolve({ status: match ? Number(match[1]) : 0, text });
    });
  });
}

function request({
  port,
  method,
  pathname,
  headers = {},
  body = null,
}) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "127.0.0.1",
      port,
      path: pathname,
      method,
      headers: { Host: "127.0.0.1", ...headers },
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let json = null;
        try { json = JSON.parse(text); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, text, json });
      });
    });
    req.on("error", reject);
    if (body !== null) req.write(body);
    req.end();
  });
}

function openHeldBodyRequest(port) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: "127.0.0.1",
      port,
      path: "/mcp",
      method: "POST",
      headers: {
        Host: "127.0.0.1",
        Authorization: `Bearer ${KEY}`,
        "Content-Type": "application/json",
        "Content-Length": "128",
      },
    });
    req.on("error", (error) => {
      if (error.code !== "ECONNRESET") reject(error);
    });
    req.write("{");
    setTimeout(() => resolve(req), 25);
  });
}
