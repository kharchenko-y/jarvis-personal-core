import {
  GMAIL_CREDENTIAL_GENERATION_VERSION,
  GMAIL_LEGACY_RETIREMENT_REASON_CODES,
  GMAIL_LEGACY_SOURCE_RETIREMENT_VERSION,
  GMAIL_LOGICAL_SOURCE_BINDING_VERSION,
  GmailSourceIdentityRegistryError,
  isCanonicalGmailLogicalSourceId,
  isCanonicalGmailSourceAccount,
  validateGmailProviderAnchor,
  validateGmailSourceIdentityRegistry,
} from "./gmail-source-identity-registry.js";

export const GMAIL_NEW_SOURCE_ENROLLMENT_PLAN_VERSION = "gmail-new-source-enrollment-plan-v1";

const REQUEST_KEYS = new Set([
  "registry",
  "logicalSourceId",
  "sourceAccount",
  "providerAnchor",
  "bindingRevision",
  "activatedAtUnix",
  "legacyRetirement",
]);

const LEGACY_REQUEST_KEYS = Object.freeze([
  "sourceAccount",
  "retiredAtUnix",
  "reasonCode",
]);

const REASON_CODES = new Set(GMAIL_LEGACY_RETIREMENT_REASON_CODES);

export function planNewGmailSourceEnrollment(input = {}) {
  if (!isPlainObject(input)) {
    throw transitionError("gmail_identity_registry_invalid", "Gmail enrollment request is invalid");
  }
  for (const key of Object.keys(input)) {
    if (!REQUEST_KEYS.has(key)) {
      throw transitionError("gmail_identity_registry_invalid", "Gmail enrollment request contains an unsupported field");
    }
  }

  const registry = normalizeRegistry(input.registry ?? []);
  const logicalSourceId = input.logicalSourceId;
  const sourceAccount = input.sourceAccount;
  const bindingRevision = input.bindingRevision ?? 1;
  const activatedAtUnix = input.activatedAtUnix;

  if (!isCanonicalGmailLogicalSourceId(logicalSourceId)) {
    throw transitionError("gmail_identity_registry_invalid", "New Gmail logical source identifier is invalid");
  }
  if (!isCanonicalGmailSourceAccount(sourceAccount)) {
    throw transitionError("gmail_identity_registry_invalid", "New Gmail source account is invalid");
  }
  if (bindingRevision !== 1) {
    throw transitionError("gmail_binding_revision_conflict", "New Gmail enrollment must start at binding revision 1");
  }
  assertUnix(activatedAtUnix);

  if (registry.logicalSources.some((item) => item.logicalSourceId === logicalSourceId)) {
    throw transitionError("gmail_logical_source_conflict", "New Gmail logical source identifier is already in use");
  }
  if (registry.credentialGenerations.some((item) => item.sourceAccount === sourceAccount)) {
    throw transitionError("gmail_source_account_conflict", "New Gmail source account is already assigned");
  }
  if (registry.legacyRetirements.some((item) => item.sourceAccount === sourceAccount)) {
    throw transitionError("gmail_legacy_lineage_forbidden", "Retired legacy Gmail source account cannot be enrolled as active");
  }

  if (input.providerAnchor === null || input.providerAnchor === undefined) {
    throw transitionError("gmail_anchor_required", "New Gmail enrollment requires a provider identity anchor");
  }
  const providerAnchor = validateGmailProviderAnchor(input.providerAnchor, {
    expectedSourceAccount: sourceAccount,
  });

  const appended = registry.entities.map((entity) => ({
    entityType: entity.entityType,
    entityKey: entity.entityKey,
    payload: entity.payload,
  }));

  appended.push({
    entityType: "gmail_logical_source_binding",
    entityKey: logicalSourceId,
    payload: {
      version: GMAIL_LOGICAL_SOURCE_BINDING_VERSION,
      logicalSourceId,
      state: "active",
      activeBindingRevision: 1,
      activeSourceAccount: sourceAccount,
      createdAtUnix: activatedAtUnix,
      updatedAtUnix: activatedAtUnix,
    },
  });

  appended.push({
    entityType: "gmail_credential_generation",
    entityKey: `${logicalSourceId}:1`,
    payload: {
      version: GMAIL_CREDENTIAL_GENERATION_VERSION,
      logicalSourceId,
      bindingRevision: 1,
      sourceAccount,
      state: "active",
      providerAnchor,
      activatedAtUnix,
      supersededAtUnix: null,
    },
  });

  let legacyRetirementRecorded = false;
  if (input.legacyRetirement !== null && input.legacyRetirement !== undefined) {
    const retirement = normalizeLegacyRetirementRequest(input.legacyRetirement);
    if (retirement.sourceAccount === sourceAccount) {
      throw transitionError("gmail_legacy_lineage_forbidden", "Legacy retirement cannot target the newly enrolled credential instance");
    }
    if (registry.credentialGenerations.some((item) => item.sourceAccount === retirement.sourceAccount)) {
      throw transitionError("gmail_legacy_lineage_forbidden", "Legacy retirement cannot convert a credential generation into lineage history");
    }
    if (registry.legacyRetirements.some((item) => item.sourceAccount === retirement.sourceAccount)) {
      throw transitionError("gmail_source_account_conflict", "Legacy Gmail source account is already retired");
    }
    appended.push({
      entityType: "gmail_legacy_source_retirement",
      entityKey: retirement.sourceAccount,
      payload: {
        version: GMAIL_LEGACY_SOURCE_RETIREMENT_VERSION,
        sourceAccount: retirement.sourceAccount,
        retiredAtUnix: retirement.retiredAtUnix,
        reasonCode: retirement.reasonCode,
        configurationSuccessorLogicalSourceId: logicalSourceId,
        mailboxContinuityProven: false,
        lineageClaimAllowed: false,
      },
    });
    legacyRetirementRecorded = true;
  }

  const nextRegistry = validateGmailSourceIdentityRegistry(appended);
  return deepFreeze({
    version: GMAIL_NEW_SOURCE_ENROLLMENT_PLAN_VERSION,
    transition: "new_source_enrollment",
    logicalSourceId,
    bindingRevision: 1,
    sourceAccount,
    legacyRetirementRecorded,
    mailboxContinuityClaimed: false,
    providerStateInherited: false,
    inheritedProviderArtifactTypes: [],
    nextRegistry,
  });
}

export function planFutureGmailSourceRebind() {
  throw transitionError(
    "gmail_rebind_not_enabled",
    "Gmail source rebind is not enabled in the identity foundation package",
  );
}

function normalizeRegistry(input) {
  if (Array.isArray(input)) return validateGmailSourceIdentityRegistry(input);
  if (input && typeof input === "object" && Array.isArray(input.entities)) {
    return validateGmailSourceIdentityRegistry(input.entities);
  }
  throw transitionError("gmail_identity_registry_invalid", "Gmail enrollment registry input is invalid");
}

function normalizeLegacyRetirementRequest(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, LEGACY_REQUEST_KEYS)) {
    throw transitionError("gmail_legacy_lineage_forbidden", "Legacy Gmail retirement request contains unsupported lineage material");
  }
  if (!isCanonicalGmailSourceAccount(value.sourceAccount)) {
    throw transitionError("gmail_identity_registry_invalid", "Legacy Gmail retirement source account is invalid");
  }
  assertUnix(value.retiredAtUnix);
  if (!REASON_CODES.has(value.reasonCode)) {
    throw transitionError("gmail_identity_registry_invalid", "Legacy Gmail retirement reason is invalid");
  }
  return Object.freeze({
    sourceAccount: value.sourceAccount,
    retiredAtUnix: value.retiredAtUnix,
    reasonCode: value.reasonCode,
  });
}

function assertUnix(value) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw transitionError("gmail_identity_registry_invalid", "Gmail enrollment timestamp is invalid");
  }
}

function hasExactKeys(value, keys) {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function transitionError(code, message) {
  return new GmailSourceIdentityRegistryError(message, code);
}
