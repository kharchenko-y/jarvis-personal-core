import { openReadOnlyStore, ReadOnlyStoreError } from "../read-only-store.js";
import {
  buildBoundedLocalMorningShadowReadModel,
  MorningShadowMaterializationError,
} from "../academic/morning-shadow-materialization.js";
import { buildAcademicRefreshV1 } from "../academic/academic-refresh.js";
import {
  buildAcademicWireObject,
  buildAdapterFailureWireObject,
  buildRuntimeBoundary,
} from "./academic-refresh-contract.js";

export class AcademicRefreshMcpBindingError extends Error {
  constructor(code) {
    super(code);
    this.name = "AcademicRefreshMcpBindingError";
    this.code = code;
  }
}

export function executeAcademicRefreshRuntime({
  config,
  nowUnix,
  dependencies = {},
} = {}) {
  const openStore = dependencies.openReadOnlyStore || openReadOnlyStore;
  const materialize = dependencies.buildBoundedLocalMorningShadowReadModel || buildBoundedLocalMorningShadowReadModel;
  const buildCore = dependencies.buildAcademicRefreshV1 || buildAcademicRefreshV1;
  const runtimeBoundary = buildRuntimeBoundary(config);
  let store = null;

  try {
    store = openStore(config.dbPath);
  } catch (error) {
    return adapterFailure(runtimeBoundary, mapStoreFailure(error));
  }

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
      return adapterFailure(runtimeBoundary, mapMaterializationFailure(error));
    }

    try {
      validateConfiguredBindings(model, config);
    } catch (error) {
      return adapterFailure(runtimeBoundary, {
        stage: "binding",
        code: error instanceof AcademicRefreshMcpBindingError ? error.code : "source_binding_mismatch",
        domainCode: null,
      });
    }

    let academicRefresh;
    try {
      academicRefresh = buildCore({ morningShadowReadModel: model });
    } catch {
      return adapterFailure(runtimeBoundary, {
        stage: "core",
        code: "internal_transport_error",
        domainCode: null,
      });
    }
    return buildAcademicWireObject({ academicRefresh, runtimeBoundary });
  } finally {
    try { store.close(); } catch { /* reader is already terminal; do not leak raw close errors */ }
  }
}

export function validateConfiguredBindings(model, config) {
  if (!plain(model) || model.version !== "morning-shadow-read-model-v5" || model.manualAccount !== null || model.manual !== null) {
    binding("source_binding_mismatch");
  }

  if (model.moodleAccount !== config.moodleAccount || !plain(model.academic)
    || !plain(model.academic.identities) || !plain(model.academic.projections)) binding("source_binding_mismatch");
  for (const identity of Object.values(model.academic.identities)) {
    if (!identityMatches(identity, "vu_moodle", config.moodleAccount, null)) binding("source_binding_mismatch");
  }
  if (!Object.values(model.academic.projections).some((projection) => projection?.status !== "uninitialized")) {
    binding("source_binding_uninitialized");
  }

  validateCalendarBinding(model, config);
  validateGmailBinding(model, config);
  return true;
}

function validateCalendarBinding(model, config) {
  if (config.calendarMode === "disabled") {
    if (model.calendarAccount !== null || model.calendar !== null) binding("source_binding_mismatch");
    return;
  }
  if (model.calendarAccount !== config.calendarAccount || !plain(model.calendar)
    || model.calendar.account !== config.calendarAccount
    || !identityMatches(model.calendar.identities?.registry, "google_calendar", config.calendarAccount, "calendar_registry")
    || !identityMatches(model.calendar.identities?.occurrences, "google_calendar", config.calendarAccount, "calendar_occurrences")) {
    binding("source_binding_mismatch");
  }
  const projections = model.calendar.projections;
  if (!plain(projections) || ![projections.registry, projections.occurrences]
    .some((projection) => projection?.status !== "uninitialized")) binding("source_binding_uninitialized");
}

function validateGmailBinding(model, config) {
  if (config.gmailMode === "disabled") {
    if (model.gmailAccount !== null || model.gmail !== null) binding("source_binding_mismatch");
    return;
  }
  if (model.gmailAccount !== config.gmailAccount || !plain(model.gmail)
    || !identityMatches(model.gmail.identity, "gmail", config.gmailAccount, "academic_mail_receipts")) {
    binding("source_binding_mismatch");
  }
  if (!plain(model.gmail.projection) || model.gmail.projection.status === "uninitialized") {
    binding("source_binding_uninitialized");
  }
}

function identityMatches(value, sourceType, sourceAccount, scope) {
  if (!plain(value) || value.sourceType !== sourceType || value.sourceAccount !== sourceAccount) return false;
  return scope === null || value.scope === scope;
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

function adapterFailure(runtimeBoundary, failure) {
  return buildAdapterFailureWireObject({ runtimeBoundary, ...failure });
}

function binding(code) {
  throw new AcademicRefreshMcpBindingError(code);
}

function plain(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
