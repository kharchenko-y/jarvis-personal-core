import test from "node:test";
import assert from "node:assert/strict";
import {
  executeAcademicRefreshRuntime,
  validateConfiguredBindings,
} from "../src/mcp/academic-refresh-runtime.js";

function config(overrides = {}) {
  return {
    dbPath: process.platform === "win32" ? "C:\\tmp\\jarvis.sqlite" : "/tmp/jarvis.sqlite",
    moodleAccount: "emokymai.vu.lt",
    calendarMode: "disabled",
    calendarAccount: null,
    gmailMode: "disabled",
    gmailLogicalSourceId: null,
    gmailBindingRevision: null,
    gmailAccount: null,
    storeRole: "test",
    runningSha: "unknown",
    instanceId: "test",
    bindingSetId: "0123456789abcdef01234567",
    horizonDays: 14,
    ...overrides,
  };
}

function bindingModel(overrides = {}) {
  const moodle = "emokymai.vu.lt";
  return {
    version: "morning-shadow-read-model-v5",
    moodleAccount: moodle,
    calendarAccount: null,
    gmailAccount: null,
    manualAccount: null,
    manual: null,
    academic: {
      identities: {
        courses: { sourceType: "vu_moodle", sourceAccount: moodle, scope: "active_courses" },
        assignments: { sourceType: "vu_moodle", sourceAccount: moodle, scope: "active_assignments" },
        submissions: { sourceType: "vu_moodle", sourceAccount: moodle, scope: "assignment_submission_states" },
        quizzes: { sourceType: "vu_moodle", sourceAccount: moodle, scope: "active_quizzes" },
        capabilities: { sourceType: "vu_moodle", sourceAccount: moodle, scope: "source_capabilities" },
        activityCompletion: { sourceType: "vu_moodle", sourceAccount: moodle, scope: "activity_completion_states" },
        announcements: { sourceType: "vu_moodle", sourceAccount: moodle, scope: "recent_announcements" },
        courseUpdates: { sourceType: "vu_moodle", sourceAccount: moodle, scope: "recent_course_updates" },
        grades: { sourceType: "vu_moodle", sourceAccount: moodle, scope: "active_grade_items" },
      },
      projections: {
        courses: { status: "verified" },
        assignments: { status: "uninitialized" },
        submissions: { status: "uninitialized" },
        quizzes: { status: "uninitialized" },
        capabilities: { status: "uninitialized" },
        activityCompletion: { status: "uninitialized" },
        announcements: { status: "uninitialized" },
        courseUpdates: { status: "uninitialized" },
        grades: { status: "uninitialized" },
      },
    },
    calendar: null,
    gmail: null,
    ...overrides,
  };
}

function boundGmailModel(cfg) {
  return bindingModel({
    gmailAccount: cfg.gmailAccount,
    gmail: {
      identity: {
        sourceType: "gmail",
        sourceAccount: cfg.gmailAccount,
        scope: "academic_mail_receipts",
      },
      projection: { status: "verified" },
    },
  });
}

function fakeRegistryStore({
  logicalSourceId,
  bindingRevision,
  sourceAccount,
  superseded = [],
  projectionStatus = "verified",
}) {
  const activatedAtUnix = 9_000;
  const runId = "registry-run";
  const entities = [
    {
      entityType: "gmail_logical_source_binding",
      entityKey: logicalSourceId,
      payload: {
        version: "gmail-logical-source-binding-v1",
        logicalSourceId,
        state: "active",
        activeBindingRevision: bindingRevision,
        activeSourceAccount: sourceAccount,
        createdAtUnix: 8_000,
        updatedAtUnix: 9_000,
      },
      verificationStatus: "verified",
    },
    ...superseded.map((item, index) => ({
      entityType: "gmail_credential_generation",
      entityKey: `${logicalSourceId}:${item.bindingRevision}`,
      payload: {
        version: "gmail-credential-generation-v1",
        logicalSourceId,
        bindingRevision: item.bindingRevision,
        sourceAccount: item.sourceAccount,
        state: "superseded",
        providerAnchor: registryAnchor(item.sourceAccount, index + 1, activatedAtUnix - 100),
        activatedAtUnix: activatedAtUnix - 100,
        supersededAtUnix: activatedAtUnix,
      },
      verificationStatus: "verified",
    })),
    {
      entityType: "gmail_credential_generation",
      entityKey: `${logicalSourceId}:${bindingRevision}`,
      payload: {
        version: "gmail-credential-generation-v1",
        logicalSourceId,
        bindingRevision,
        sourceAccount,
        state: "active",
        providerAnchor: registryAnchor(sourceAccount, 99, activatedAtUnix),
        activatedAtUnix,
        supersededAtUnix: null,
      },
      verificationStatus: "verified",
    },
  ];
  return {
    registryReads: 0,
    getCurrentEntities() { this.registryReads += 1; return entities; },
    getProjectionScope() {
      this.registryReads += 1;
      return projectionStatus === "verified"
        ? { status: "verified", lastCompleteRunId: runId, updatedAt: "2026-09-27T09:00:00.000Z" }
        : { status: projectionStatus, lastCompleteRunId: runId, updatedAt: "2026-09-27T09:00:00.000Z" };
    },
    getCheckpoint() {
      this.registryReads += 1;
      return { cursor: {}, lastCompleteRunId: runId, updatedAt: "2026-09-27T09:00:00.000Z" };
    },
    close() {},
  };
}

function registryAnchor(sourceAccount, index, activatedAtUnix) {
  const hex = (value, width) => Number(value).toString(16).padStart(width, "0").slice(-width);
  return {
    version: "gmail-provider-identity-anchor-v1",
    proofMethodVersion: "google-oauth2-tokeninfo-post-bearer-v1",
    subjectDigest: `hmac-sha256:${hex(index, 64)}`,
    anchorKeyId: `gmail-anchor-key.${hex(index, 16)}`,
    sourceAccount,
    clientBindingId: `sha256:${hex(1_000 + index, 64)}`,
    scopeSetId: "gmail-readonly-v1",
    verifiedAtUnix: activatedAtUnix,
    validUntilUnix: activatedAtUnix + 3_600,
    attestationRef: `sha256:${hex(2_000 + index, 64)}`,
  };
}

test("exclusive runtime passes exact same bounded object reference to core", () => {
  const model = bindingModel();
  const store = { closeCalls: 0, close() { this.closeCalls += 1; } };
  let captured = null;
  let materializerArgs = null;
  const output = executeAcademicRefreshRuntime({
    config: config(),
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() { return store; },
      buildBoundedLocalMorningShadowReadModel(args) {
        materializerArgs = args;
        return model;
      },
      buildAcademicRefreshV1(args) {
        captured = args.morningShadowReadModel;
        return { version: "academic-refresh-v1", outcome: "failed", failure: { code: "invalid_input" } };
      },
    },
  });

  assert.strictEqual(captured, model);
  assert.equal(materializerArgs.store, store);
  assert.equal(materializerArgs.manualAccount, null);
  assert.equal(materializerArgs.horizonDays, 14);
  assert.equal(output.kind, "academic_refresh");
  assert.equal(output.academicRefresh.failure.code, "invalid_input");
  assert.equal(store.closeCalls, 1);
});

test("binding validation occurs only after bounded materializer returns", () => {
  const events = [];
  const store = { close() { events.push("close"); } };
  const model = bindingModel();
  const output = executeAcademicRefreshRuntime({
    config: config(),
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() {
        events.push("open");
        return store;
      },
      buildBoundedLocalMorningShadowReadModel() {
        events.push("materialize");
        return model;
      },
      buildAcademicRefreshV1() {
        events.push("core");
        return { version: "academic-refresh-v1", outcome: "failed", failure: { code: "invalid_input" } };
      },
    },
  });
  assert.deepEqual(events, ["open", "materialize", "core", "close"]);
  assert.equal(output.kind, "academic_refresh");
});

test("uninitialized configured Moodle binding fails visibly before core", () => {
  const model = bindingModel();
  model.academic.projections = Object.fromEntries(
    Object.keys(model.academic.projections).map((key) => [key, { status: "uninitialized" }]),
  );
  let coreCalls = 0;
  const output = executeAcademicRefreshRuntime({
    config: config(),
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() { return { close() {} }; },
      buildBoundedLocalMorningShadowReadModel() { return model; },
      buildAcademicRefreshV1() { coreCalls += 1; },
    },
  });
  assert.equal(coreCalls, 0);
  assert.equal(output.kind, "adapter_failure");
  assert.deepEqual(output.failure, {
    stage: "binding",
    code: "source_binding_uninitialized",
    domainCode: null,
  });
  assert.deepEqual(output.runtimeBoundary.sourceBindings.map((item) => [item.sourceId, item.representation]), [
    ["moodle", "unrepresented"],
    ["calendar", "disabled"],
    ["gmail", "disabled"],
  ]);
});

test("bound Calendar and Gmail require exact bounded-object identities and representation", () => {
  const cfg = config({
    calendarMode: "bound",
    calendarAccount: "calendar.primary",
    gmailMode: "bound",
    gmailLogicalSourceId: "gsrc.11111111111111111111111111111111",
    gmailBindingRevision: 1,
    gmailAccount: "gmail.0123456789abcdef01234567",
  });
  const model = bindingModel({
    calendarAccount: cfg.calendarAccount,
    gmailAccount: cfg.gmailAccount,
    calendar: {
      account: cfg.calendarAccount,
      identities: {
        registry: { sourceType: "google_calendar", sourceAccount: cfg.calendarAccount, scope: "calendar_registry" },
        occurrences: { sourceType: "google_calendar", sourceAccount: cfg.calendarAccount, scope: "calendar_occurrences" },
      },
      projections: {
        registry: { status: "verified" },
        occurrences: { status: "uninitialized" },
      },
    },
    gmail: {
      identity: { sourceType: "gmail", sourceAccount: cfg.gmailAccount, scope: "academic_mail_receipts" },
      projection: { status: "verified" },
    },
  });
  assert.deepEqual(validateConfiguredBindings(model, cfg), {
    moodle: "represented",
    calendar: "represented",
    gmail: "represented",
  });

  const mismatch = structuredClone(model);
  mismatch.gmail.identity.sourceAccount = "gmail.ffffffffffffffffffffffff";
  assert.throws(() => validateConfiguredBindings(mismatch, cfg), (error) => error.code === "source_binding_mismatch");
});

test("bound Gmail registry proof uses the same opened store before materialization", () => {
  const cfg = config({
    gmailMode: "bound",
    gmailLogicalSourceId: "gsrc.11111111111111111111111111111111",
    gmailBindingRevision: 1,
    gmailAccount: "gmail.0123456789abcdef01234567",
  });
  const store = fakeRegistryStore({
    logicalSourceId: cfg.gmailLogicalSourceId,
    bindingRevision: cfg.gmailBindingRevision,
    sourceAccount: cfg.gmailAccount,
  });
  const model = boundGmailModel(cfg);
  let materializerStore = null;
  let materializerAccount = null;
  const output = executeAcademicRefreshRuntime({
    config: cfg,
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() { return store; },
      buildBoundedLocalMorningShadowReadModel(args) {
        materializerStore = args.store;
        materializerAccount = args.gmailAccount;
        return model;
      },
      buildAcademicRefreshV1() {
        return { version: "academic-refresh-v1", outcome: "failed", failure: { code: "invalid_input" } };
      },
    },
  });

  assert.strictEqual(materializerStore, store);
  assert.equal(materializerAccount, cfg.gmailAccount);
  assert.equal(store.registryReads, 3);
  assert.equal(output.kind, "academic_refresh");
});

test("bound Gmail uninitialized registry fails before materialization", () => {
  const cfg = config({
    gmailMode: "bound",
    gmailLogicalSourceId: "gsrc.11111111111111111111111111111111",
    gmailBindingRevision: 1,
    gmailAccount: "gmail.0123456789abcdef01234567",
  });
  let materializerCalls = 0;
  const store = {
    getCurrentEntities() { return []; },
    getProjectionScope() { return { status: "uninitialized", lastCompleteRunId: null, updatedAt: null }; },
    getCheckpoint() { return null; },
    close() {},
  };
  const output = executeAcademicRefreshRuntime({
    config: cfg,
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() { return store; },
      buildBoundedLocalMorningShadowReadModel() { materializerCalls += 1; },
    },
  });
  assert.equal(materializerCalls, 0);
  assert.equal(output.kind, "adapter_failure");
  assert.equal(output.failure.code, "source_binding_uninitialized");
});

test("bound Gmail stale registry fails source_binding_mismatch before materialization", () => {
  const cfg = config({
    gmailMode: "bound",
    gmailLogicalSourceId: "gsrc.11111111111111111111111111111111",
    gmailBindingRevision: 1,
    gmailAccount: "gmail.0123456789abcdef01234567",
  });
  let materializerCalls = 0;
  const store = fakeRegistryStore({
    logicalSourceId: cfg.gmailLogicalSourceId,
    bindingRevision: 1,
    sourceAccount: cfg.gmailAccount,
    projectionStatus: "stale",
  });
  const output = executeAcademicRefreshRuntime({
    config: cfg,
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() { return store; },
      buildBoundedLocalMorningShadowReadModel() { materializerCalls += 1; },
    },
  });
  assert.equal(materializerCalls, 0);
  assert.equal(output.kind, "adapter_failure");
  assert.equal(output.failure.code, "source_binding_mismatch");
});

test("bound Gmail unknown logical source and wrong sourceAccount fail closed", () => {
  const base = {
    gmailMode: "bound",
    gmailLogicalSourceId: "gsrc.11111111111111111111111111111111",
    gmailBindingRevision: 1,
    gmailAccount: "gmail.0123456789abcdef01234567",
  };
  const storeFactory = () => fakeRegistryStore({
    logicalSourceId: base.gmailLogicalSourceId,
    bindingRevision: 1,
    sourceAccount: base.gmailAccount,
  });

  for (const overrides of [
    { gmailLogicalSourceId: "gsrc.22222222222222222222222222222222" },
    { gmailAccount: "gmail.ffffffffffffffffffffffff" },
  ]) {
    const output = executeAcademicRefreshRuntime({
      config: config({ ...base, ...overrides }),
      nowUnix: 10_000,
      dependencies: {
        openReadOnlyStore: storeFactory,
        buildBoundedLocalMorningShadowReadModel() {
          assert.fail("materializer must not run for registry tuple mismatch");
        },
      },
    });
    assert.equal(output.kind, "adapter_failure");
    assert.equal(output.failure.code, "source_binding_mismatch");
  }
});

test("superseded old Gmail tuple fails while exact new active tuple succeeds", () => {
  const logicalSourceId = "gsrc.11111111111111111111111111111111";
  const oldAccount = "gmail.0123456789abcdef01234567";
  const newAccount = "gmail.89abcdef0123456789abcdef";
  const storeFactory = () => fakeRegistryStore({
    logicalSourceId,
    bindingRevision: 2,
    sourceAccount: newAccount,
    superseded: [{ bindingRevision: 1, sourceAccount: oldAccount }],
  });

  const oldResult = executeAcademicRefreshRuntime({
    config: config({
      gmailMode: "bound",
      gmailLogicalSourceId: logicalSourceId,
      gmailBindingRevision: 1,
      gmailAccount: oldAccount,
    }),
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore: storeFactory,
      buildBoundedLocalMorningShadowReadModel() {
        assert.fail("old superseded tuple must not materialize");
      },
    },
  });
  assert.equal(oldResult.kind, "adapter_failure");
  assert.equal(oldResult.failure.code, "source_binding_mismatch");

  const newCfg = config({
    gmailMode: "bound",
    gmailLogicalSourceId: logicalSourceId,
    gmailBindingRevision: 2,
    gmailAccount: newAccount,
  });
  let received = null;
  const newResult = executeAcademicRefreshRuntime({
    config: newCfg,
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore: storeFactory,
      buildBoundedLocalMorningShadowReadModel(args) {
        received = args.gmailAccount;
        return boundGmailModel(newCfg);
      },
      buildAcademicRefreshV1() {
        return { version: "academic-refresh-v1", outcome: "failed", failure: { code: "invalid_input" } };
      },
    },
  });
  assert.equal(received, newAccount);
  assert.equal(newResult.kind, "academic_refresh");
});

test("registry/model Gmail identity disagreement fails after same-snapshot proof", () => {
  const cfg = config({
    gmailMode: "bound",
    gmailLogicalSourceId: "gsrc.11111111111111111111111111111111",
    gmailBindingRevision: 1,
    gmailAccount: "gmail.0123456789abcdef01234567",
  });
  const store = fakeRegistryStore({
    logicalSourceId: cfg.gmailLogicalSourceId,
    bindingRevision: 1,
    sourceAccount: cfg.gmailAccount,
  });
  const model = boundGmailModel(cfg);
  model.gmail.identity.sourceAccount = "gmail.ffffffffffffffffffffffff";
  const output = executeAcademicRefreshRuntime({
    config: cfg,
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() { return store; },
      buildBoundedLocalMorningShadowReadModel() { return model; },
    },
  });
  assert.equal(output.kind, "adapter_failure");
  assert.equal(output.failure.code, "source_binding_mismatch");
});

test("disabled Gmail never reads identity registry", () => {
  let registryReads = 0;
  const store = {
    getCurrentEntities() { registryReads += 1; throw new Error("registry must not be read"); },
    getProjectionScope() { registryReads += 1; throw new Error("registry must not be read"); },
    getCheckpoint() { registryReads += 1; throw new Error("registry must not be read"); },
    close() {},
  };
  const output = executeAcademicRefreshRuntime({
    config: config(),
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() { return store; },
      buildBoundedLocalMorningShadowReadModel() { return bindingModel(); },
      buildAcademicRefreshV1() {
        return { version: "academic-refresh-v1", outcome: "failed", failure: { code: "invalid_input" } };
      },
    },
  });
  assert.equal(registryReads, 0);
  assert.equal(output.kind, "academic_refresh");
});

test("disabled Calendar/Gmail cannot be silently represented", () => {
  const model = bindingModel({ calendarAccount: "surprise", calendar: {} });
  assert.throws(() => validateConfiguredBindings(model, config()), (error) => error.code === "source_binding_mismatch");
});

test("runtime never calls provider/network fallback through dependency path", () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error("OUTBOUND_NETWORK_SENTINEL"); };
  try {
    const output = executeAcademicRefreshRuntime({
      config: config(),
      nowUnix: 10_000,
      dependencies: {
        openReadOnlyStore() { return { close() {} }; },
        buildBoundedLocalMorningShadowReadModel() { return bindingModel(); },
        buildAcademicRefreshV1() {
          return { version: "academic-refresh-v1", outcome: "failed", failure: { code: "invalid_input" } };
        },
      },
    });
    assert.equal(output.kind, "academic_refresh");
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test("materialization failure keeps bound representation not_evaluated", () => {
  const output = executeAcademicRefreshRuntime({
    config: config(),
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() { return { close() {} }; },
      buildBoundedLocalMorningShadowReadModel() { throw new Error("MATERIALIZATION_SENTINEL"); },
      buildAcademicRefreshV1() { throw new Error("CORE_MUST_NOT_RUN"); },
    },
  });
  assert.equal(output.kind, "adapter_failure");
  assert.equal(output.failure.stage, "materialization");
  assert.deepEqual(output.runtimeBoundary.sourceBindings.map((item) => item.representation), [
    "not_evaluated", "disabled", "disabled",
  ]);
  assert.equal(JSON.stringify(output).includes("MATERIALIZATION_SENTINEL"), false);
});

test("reader close failure overrides apparent success with finite database failure", () => {
  const model = bindingModel();
  const output = executeAcademicRefreshRuntime({
    config: config(),
    nowUnix: 10_000,
    dependencies: {
      openReadOnlyStore() {
        return { close() { throw new Error("CLOSE_SECRET_SENTINEL"); } };
      },
      buildBoundedLocalMorningShadowReadModel() { return model; },
      buildAcademicRefreshV1() {
        return { version: "academic-refresh-v1", outcome: "failed", failure: { code: "invalid_input" } };
      },
    },
  });
  assert.equal(output.kind, "adapter_failure");
  assert.deepEqual(output.failure, {
    stage: "database",
    code: "database_unavailable",
    domainCode: "database_read_failed",
  });
  assert.deepEqual(output.runtimeBoundary.sourceBindings.map((item) => item.representation), [
    "represented", "disabled", "disabled",
  ]);
  assert.equal(JSON.stringify(output).includes("CLOSE_SECRET_SENTINEL"), false);
});


test("Moodle canonical identity scope mismatch fails closed", () => {
  const model = bindingModel();
  model.academic.identities.assignments = {
    ...model.academic.identities.assignments,
    scope: "active_courses",
  };
  assert.throws(
    () => validateConfiguredBindings(model, config()),
    (error) => error.code === "source_binding_mismatch",
  );
});
