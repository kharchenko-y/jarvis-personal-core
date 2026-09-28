import { openReadOnlyStore, ReadOnlyStoreError } from "../read-only-store.js";
import {
  buildBoundedLocalMorningShadowReadModel,
  MorningShadowMaterializationError,
} from "../academic/morning-shadow-materialization.js";
import { buildAcademicRefreshV1, buildAcademicRefreshV2 } from "../academic/academic-refresh.js";
import {
  buildAcademicWireObject,
  buildAcademicWireObjectV2,
  buildAdapterFailureWireObject,
  buildAdapterFailureWireObjectV2,
  buildRuntimeBoundary,
} from "./academic-refresh-contract.js";

const MOODLE_IDENTITY_SCOPES = Object.freeze({
  courses: "active_courses",
  assignments: "active_assignments",
  submissions: "assignment_submission_states",
  quizzes: "active_quizzes",
  capabilities: "source_capabilities",
  activityCompletion: "activity_completion_states",
  announcements: "recent_announcements",
  courseUpdates: "recent_course_updates",
  grades: "active_grade_items",
});

export class AcademicRefreshMcpBindingError extends Error {
  constructor(code, representations) {
    super(code);
    this.name = "AcademicRefreshMcpBindingError";
    this.code = code;
    this.representations = Object.freeze({ ...representations });
  }
}

export function executeAcademicRefreshRuntime({
  config,
  nowUnix,
  dependencies = {},
  testLifecycleControl = null,
} = {}) {
  const openStore = dependencies.openReadOnlyStore || openReadOnlyStore;
  const materialize = dependencies.buildBoundedLocalMorningShadowReadModel || buildBoundedLocalMorningShadowReadModel;
  const buildCore = dependencies.buildAcademicRefreshV1 || buildAcademicRefreshV1;
  let representations = initialRepresentations(config);
  let store = null;

  try {
    store = openStore(config.dbPath);
  } catch (error) {
    return adapterFailure(config, representations, mapStoreFailure(error));
  }

  applyTestLifecycleControl(testLifecycleControl);

  let result;
  try {
    let model;
    try {
      model = materialize({
        store,
        moodleAccount: config.moodleAccount,
        calendarAccount: config.calendarMode === "bound" ? config.calendarAccount : null,
        gmailAccount: config.gmailMode === "bound" ? config.gmailAccount : null,
        manualAccount: null,
        nowUnix,
        horizonDays: 14,
        calendarRoleOverrides: {},
        calendarAcademicExplicitLinks: {},
      });
    } catch (error) {
      result = adapterFailure(config, representations, mapMaterializationFailure(error));
      model = null;
    }

    if (model !== null) {
      try {
        representations = validateConfiguredBindings(model, config);
      } catch (error) {
        if (error instanceof AcademicRefreshMcpBindingError) representations = error.representations;
        result = adapterFailure(config, representations, {
          stage: "binding",
          code: error instanceof AcademicRefreshMcpBindingError ? error.code : "source_binding_mismatch",
          domainCode: null,
        });
      }
    }

    if (model !== null && result === undefined) {
      let academicRefresh;
      try {
        academicRefresh = buildCore({ morningShadowReadModel: model });
      } catch {
        result = adapterFailure(config, representations, {
          stage: "core",
          code: "internal_transport_error",
          domainCode: null,
        });
      }
      if (result === undefined) {
        result = buildAcademicWireObject({
          academicRefresh,
          runtimeBoundary: buildRuntimeBoundary(config, { representations }),
        });
      }
    }
  } finally {
    try {
      store.close();
    } catch {
      result = adapterFailure(config, representations, {
        stage: "database",
        code: "database_unavailable",
        domainCode: "database_read_failed",
      });
    }
  }

  return result ?? adapterFailure(config, representations, {
    stage: "transport",
    code: "internal_transport_error",
    domainCode: null,
  });
}

export function executeAcademicRefreshRuntimeV2({
  config,
  nowUnix,
  dependencies = {},
  testLifecycleControl = null,
} = {}) {
  const openStore = dependencies.openReadOnlyStore || openReadOnlyStore;
  const materialize = dependencies.buildBoundedLocalMorningShadowReadModel || buildBoundedLocalMorningShadowReadModel;
  const buildCore = dependencies.buildAcademicRefreshV2 || buildAcademicRefreshV2;
  let representations = initialRepresentations(config);
  let store = null;

  try {
    store = openStore(config.dbPath);
  } catch (error) {
    return adapterFailureV2(config, representations, mapStoreFailure(error));
  }

  applyTestLifecycleControl(testLifecycleControl);

  let result;
  try {
    let model;
    try {
      model = materialize({
        store,
        moodleAccount: config.moodleAccount,
        calendarAccount: config.calendarMode === "bound" ? config.calendarAccount : null,
        gmailAccount: config.gmailMode === "bound" ? config.gmailAccount : null,
        manualAccount: null,
        nowUnix,
        horizonDays: 14,
        calendarRoleOverrides: {},
        calendarAcademicExplicitLinks: {},
      });
    } catch (error) {
      result = adapterFailureV2(config, representations, mapMaterializationFailure(error));
      model = null;
    }

    if (model !== null) {
      try {
        representations = validateConfiguredBindings(model, config);
      } catch (error) {
        if (error instanceof AcademicRefreshMcpBindingError) representations = error.representations;
        result = adapterFailureV2(config, representations, {
          stage: "binding",
          code: error instanceof AcademicRefreshMcpBindingError ? error.code : "source_binding_mismatch",
          domainCode: null,
        });
      }
    }

    if (model !== null && result === undefined) {
      let academicRefresh;
      try {
        academicRefresh = buildCore({ morningShadowReadModel: model });
      } catch {
        result = adapterFailureV2(config, representations, {
          stage: "core",
          code: "internal_transport_error",
          domainCode: null,
        });
      }
      if (result === undefined) {
        result = buildAcademicWireObjectV2({
          academicRefresh,
          runtimeBoundary: buildRuntimeBoundary(config, { representations }),
        });
      }
    }
  } finally {
    try {
      store.close();
    } catch {
      result = adapterFailureV2(config, representations, {
        stage: "database",
        code: "database_unavailable",
        domainCode: "database_read_failed",
      });
    }
  }

  return result ?? adapterFailureV2(config, representations, {
    stage: "transport",
    code: "internal_transport_error",
    domainCode: null,
  });
}

export function validateConfiguredBindings(model, config) {
  const representations = initialRepresentations(config);
  if (!plain(model) || model.version !== "morning-shadow-read-model-v5" || model.manualAccount !== null || model.manual !== null) {
    binding("source_binding_mismatch", representations);
  }

  if (model.moodleAccount !== config.moodleAccount || !plain(model.academic)
    || !plain(model.academic.identities) || !plain(model.academic.projections)) {
    binding("source_binding_mismatch", representations);
  }
  const identityKeys = Object.keys(model.academic.identities);
  const expectedIdentityKeys = Object.keys(MOODLE_IDENTITY_SCOPES);
  if (identityKeys.length !== expectedIdentityKeys.length
    || expectedIdentityKeys.some((key) => !Object.hasOwn(model.academic.identities, key))) {
    binding("source_binding_mismatch", representations);
  }
  for (const [key, scope] of Object.entries(MOODLE_IDENTITY_SCOPES)) {
    if (!identityMatches(model.academic.identities[key], "vu_moodle", config.moodleAccount, scope)) {
      binding("source_binding_mismatch", representations);
    }
  }
  if (!Object.values(model.academic.projections).some((projection) => projection?.status !== "uninitialized")) {
    representations.moodle = "unrepresented";
    binding("source_binding_uninitialized", representations);
  }
  representations.moodle = "represented";

  validateCalendarBinding(model, config, representations);
  validateGmailBinding(model, config, representations);
  return Object.freeze({ ...representations });
}

export function initialRepresentations(config) {
  return {
    moodle: "not_evaluated",
    calendar: config?.calendarMode === "disabled" ? "disabled" : "not_evaluated",
    gmail: config?.gmailMode === "disabled" ? "disabled" : "not_evaluated",
  };
}

function validateCalendarBinding(model, config, representations) {
  if (config.calendarMode === "disabled") {
    if (model.calendarAccount !== null || model.calendar !== null) binding("source_binding_mismatch", representations);
    representations.calendar = "disabled";
    return;
  }
  if (model.calendarAccount !== config.calendarAccount || !plain(model.calendar)
    || model.calendar.account !== config.calendarAccount
    || !identityMatches(model.calendar.identities?.registry, "google_calendar", config.calendarAccount, "calendar_registry")
    || !identityMatches(model.calendar.identities?.occurrences, "google_calendar", config.calendarAccount, "calendar_occurrences")) {
    binding("source_binding_mismatch", representations);
  }
  const projections = model.calendar.projections;
  if (!plain(projections)) binding("source_binding_mismatch", representations);
  if (![projections.registry, projections.occurrences].some((projection) => projection?.status !== "uninitialized")) {
    representations.calendar = "unrepresented";
    binding("source_binding_uninitialized", representations);
  }
  representations.calendar = "represented";
}

function validateGmailBinding(model, config, representations) {
  if (config.gmailMode === "disabled") {
    if (model.gmailAccount !== null || model.gmail !== null) binding("source_binding_mismatch", representations);
    representations.gmail = "disabled";
    return;
  }
  if (model.gmailAccount !== config.gmailAccount || !plain(model.gmail)
    || !identityMatches(model.gmail.identity, "gmail", config.gmailAccount, "academic_mail_receipts")) {
    binding("source_binding_mismatch", representations);
  }
  if (!plain(model.gmail.projection)) binding("source_binding_mismatch", representations);
  if (model.gmail.projection.status === "uninitialized") {
    representations.gmail = "unrepresented";
    binding("source_binding_uninitialized", representations);
  }
  representations.gmail = "represented";
}

function identityMatches(value, sourceType, sourceAccount, scope) {
  if (!plain(value) || value.sourceType !== sourceType || value.sourceAccount !== sourceAccount) return false;
  return scope === null || value.scope === scope;
}

function applyTestLifecycleControl(control) {
  if (!control || !(control.stateBuffer instanceof SharedArrayBuffer)) return;
  const state = new Int32Array(control.stateBuffer);
  if (state.length < 2) return;
  Atomics.store(state, 0, 1);
  Atomics.notify(state, 0);
  if (control.blockAfterStoreOpen === true) {
    Atomics.wait(state, 1, 0);
  }
}

function mapStoreFailure(error) {
  const domainCode = error instanceof ReadOnlyStoreError && [
    "invalid_database_path", "database_not_found", "database_schema_invalid", "database_read_failed",
  ].includes(error.code) ? error.code : null;
  return {
    stage: "database",
    code: domainCode === "database_schema_invalid" ? "database_schema_invalid" : "database_unavailable",
    domainCode,
  };
}

function mapMaterializationFailure(error) {
  const code = error instanceof MorningShadowMaterializationError ? error.code : null;
  return {
    stage: "materialization",
    code: "morning_materialization_failed",
    domainCode: typeof code === "string" ? code : null,
  };
}

function adapterFailure(config, representations, failure) {
  return buildAdapterFailureWireObject({
    runtimeBoundary: buildRuntimeBoundary(config, { representations }),
    ...failure,
  });
}

function adapterFailureV2(config, representations, failure) {
  return buildAdapterFailureWireObjectV2({
    runtimeBoundary: buildRuntimeBoundary(config, { representations }),
    ...failure,
  });
}

function binding(code, representations) {
  throw new AcademicRefreshMcpBindingError(code, representations);
}

function plain(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
