import { randomBytes } from "node:crypto";

export const GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE = "jarvis_control";
export const GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE = "gmail_source_identity_registry";
export const GMAIL_SOURCE_IDENTITY_REGISTRY_VERSION = "gmail-source-identity-registry-v1";
export const GMAIL_LOGICAL_SOURCE_BINDING_VERSION = "gmail-logical-source-binding-v1";
export const GMAIL_CREDENTIAL_GENERATION_VERSION = "gmail-credential-generation-v1";
export const GMAIL_LEGACY_SOURCE_RETIREMENT_VERSION = "gmail-legacy-source-retirement-v1";
export const GMAIL_PROVIDER_ANCHOR_VERSION = "gmail-provider-identity-anchor-v1";

export const GMAIL_SOURCE_IDENTITY_LIMITS = Object.freeze({
  maxLogicalSources: 8,
  maxCredentialGenerationsPerLogicalSource: 16,
  maxLegacyRetirements: 16,
  maxTotalRegistryEntities: 152,
  maxBindingRevision: 65_535,
  maxInstanceIdUtf8Bytes: 64,
  maxAnchorOpaqueIdUtf8Bytes: 96,
  maxProofMethodVersionUtf8Bytes: 64,
});

export const GMAIL_LEGACY_RETIREMENT_REASON_CODES = Object.freeze([
  "credential_replaced_continuity_unproven",
  "operator_retired_source",
]);

const LOGICAL_SOURCE_ID = /^gsrc\.[a-f0-9]{32}$/;
const SOURCE_ACCOUNT = /^gmail\.[a-f0-9]{24}$/;
const SHA256_OPAQUE_DIGEST = /^sha256:[a-f0-9]{64}$/;
const HMAC_SHA256_SUBJECT_DIGEST = /^hmac-sha256:[a-f0-9]{64}$/;
const OPAQUE_ID = /^[a-z0-9][a-z0-9._:-]*$/;
const PROOF_METHOD_VERSION = /^[a-z0-9][a-z0-9._-]*$/;
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const REASON_CODES = new Set(GMAIL_LEGACY_RETIREMENT_REASON_CODES);

const ENTITY_TYPES = Object.freeze({
  logical: "gmail_logical_source_binding",
  generation: "gmail_credential_generation",
  retirement: "gmail_legacy_source_retirement",
});

const LOGICAL_KEYS = Object.freeze([
  "version",
  "logicalSourceId",
  "state",
  "activeBindingRevision",
  "activeSourceAccount",
  "createdAtUnix",
  "updatedAtUnix",
]);

const GENERATION_KEYS = Object.freeze([
  "version",
  "logicalSourceId",
  "bindingRevision",
  "sourceAccount",
  "state",
  "providerAnchor",
  "activatedAtUnix",
  "supersededAtUnix",
]);

const RETIREMENT_KEYS = Object.freeze([
  "version",
  "sourceAccount",
  "retiredAtUnix",
  "reasonCode",
  "configurationSuccessorLogicalSourceId",
  "mailboxContinuityProven",
  "lineageClaimAllowed",
]);

const ANCHOR_KEYS = Object.freeze([
  "version",
  "proofMethodVersion",
  "subjectDigest",
  "anchorKeyId",
  "sourceAccount",
  "clientBindingId",
  "scopeSetId",
  "verifiedAtUnix",
  "validUntilUnix",
  "attestationRef",
]);

export class GmailSourceIdentityRegistryError extends Error {
  constructor(message, code = "gmail_identity_registry_invalid", cause = undefined) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "GmailSourceIdentityRegistryError";
    this.code = code;
  }
}

export function createGmailLogicalSourceId({ randomBytesImpl = randomBytes } = {}) {
  if (typeof randomBytesImpl !== "function") {
    throw registryError("gmail_identity_registry_invalid", "Logical-source random generator is invalid");
  }
  let bytes;
  try {
    bytes = Buffer.from(randomBytesImpl(16));
  } catch (cause) {
    throw new GmailSourceIdentityRegistryError(
      "Logical-source identifier generation failed",
      "gmail_identity_registry_invalid",
      cause,
    );
  }
  if (bytes.length !== 16) {
    throw registryError("gmail_identity_registry_invalid", "Logical-source random generator returned an invalid byte length");
  }
  return `gsrc.${bytes.toString("hex")}`;
}

export function isCanonicalGmailLogicalSourceId(value) {
  return typeof value === "string" && LOGICAL_SOURCE_ID.test(value);
}

export function isCanonicalGmailSourceAccount(value) {
  return typeof value === "string" && SOURCE_ACCOUNT.test(value);
}

export function validateGmailProviderAnchor(anchor, { expectedSourceAccount = null } = {}) {
  if (!isPlainObject(anchor)) {
    throw registryError("gmail_anchor_required", "Provider identity anchor is required");
  }
  if (!hasExactKeys(anchor, ANCHOR_KEYS)) {
    throw registryError("gmail_identity_registry_invalid", "Provider identity anchor shape is invalid");
  }
  if (anchor.version !== GMAIL_PROVIDER_ANCHOR_VERSION) {
    throw registryError("gmail_identity_registry_invalid", "Provider identity anchor version is invalid");
  }
  assertBoundedOpaque(
    anchor.proofMethodVersion,
    GMAIL_SOURCE_IDENTITY_LIMITS.maxProofMethodVersionUtf8Bytes,
    PROOF_METHOD_VERSION,
    "Provider proof method version is invalid",
  );
  assertSubjectDigest(anchor.subjectDigest);
  assertBoundedOpaque(
    anchor.anchorKeyId,
    GMAIL_SOURCE_IDENTITY_LIMITS.maxAnchorOpaqueIdUtf8Bytes,
    OPAQUE_ID,
    "Provider anchor key identifier is invalid",
  );
  assertSourceAccount(anchor.sourceAccount);
  assertDigest(anchor.clientBindingId, "Provider client binding identifier is invalid");
  assertBoundedOpaque(
    anchor.scopeSetId,
    GMAIL_SOURCE_IDENTITY_LIMITS.maxAnchorOpaqueIdUtf8Bytes,
    OPAQUE_ID,
    "Provider scope-set identifier is invalid",
  );
  assertUnix(anchor.verifiedAtUnix, "Provider anchor verification timestamp is invalid");
  assertUnix(anchor.validUntilUnix, "Provider anchor validity timestamp is invalid");
  if (anchor.validUntilUnix < anchor.verifiedAtUnix) {
    throw registryError("gmail_identity_registry_invalid", "Provider anchor validity interval is invalid");
  }
  assertDigest(anchor.attestationRef, "Provider attestation reference is invalid");
  if (expectedSourceAccount !== null && anchor.sourceAccount !== expectedSourceAccount) {
    throw registryError("gmail_source_account_conflict", "Provider anchor source account does not match generation");
  }

  return deepFreeze({
    version: anchor.version,
    proofMethodVersion: anchor.proofMethodVersion,
    subjectDigest: anchor.subjectDigest,
    anchorKeyId: anchor.anchorKeyId,
    sourceAccount: anchor.sourceAccount,
    clientBindingId: anchor.clientBindingId,
    scopeSetId: anchor.scopeSetId,
    verifiedAtUnix: anchor.verifiedAtUnix,
    validUntilUnix: anchor.validUntilUnix,
    attestationRef: anchor.attestationRef,
  });
}

export function validateGmailSourceIdentityRegistry(rawEntities = []) {
  if (!Array.isArray(rawEntities)) {
    throw registryError("gmail_identity_registry_invalid", "Gmail source identity registry must be an entity array");
  }
  if (rawEntities.length > GMAIL_SOURCE_IDENTITY_LIMITS.maxTotalRegistryEntities) {
    throw registryError("gmail_identity_registry_limit_exceeded", "Gmail source identity registry entity limit exceeded");
  }

  const logicalRows = [];
  const generationRows = [];
  const retirementRows = [];
  const normalizedEntities = [];

  const logicalById = new Map();
  const generationsByLogical = new Map();
  const generationBySourceAccount = new Map();
  const retirementBySourceAccount = new Map();

  for (const raw of rawEntities) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)
      || typeof raw.entityType !== "string"
      || typeof raw.entityKey !== "string"
      || !isPlainObject(raw.payload)) {
      throw registryError("gmail_identity_registry_invalid", "Registry entity shape is invalid");
    }

    let payload;
    if (raw.entityType === ENTITY_TYPES.logical) {
      payload = normalizeLogicalBinding(raw.entityKey, raw.payload);
      if (logicalById.has(payload.logicalSourceId)) {
        throw registryError("gmail_logical_source_conflict", "Duplicate logical source binding");
      }
      logicalById.set(payload.logicalSourceId, payload);
      logicalRows.push(payload);
    } else if (raw.entityType === ENTITY_TYPES.generation) {
      payload = normalizeCredentialGeneration(raw.entityKey, raw.payload);
      let revisions = generationsByLogical.get(payload.logicalSourceId);
      if (!revisions) {
        revisions = new Map();
        generationsByLogical.set(payload.logicalSourceId, revisions);
      }
      if (revisions.has(payload.bindingRevision)) {
        throw registryError("gmail_binding_revision_conflict", "Duplicate Gmail binding revision");
      }
      revisions.set(payload.bindingRevision, payload);
      if (generationBySourceAccount.has(payload.sourceAccount)) {
        throw registryError("gmail_source_account_conflict", "Gmail source account is already assigned to a credential generation");
      }
      generationBySourceAccount.set(payload.sourceAccount, payload);
      generationRows.push(payload);
    } else if (raw.entityType === ENTITY_TYPES.retirement) {
      payload = normalizeLegacyRetirement(raw.entityKey, raw.payload);
      if (retirementBySourceAccount.has(payload.sourceAccount)) {
        throw registryError("gmail_source_account_conflict", "Duplicate Gmail legacy retirement source account");
      }
      retirementBySourceAccount.set(payload.sourceAccount, payload);
      retirementRows.push(payload);
    } else {
      throw registryError("gmail_identity_registry_invalid", "Registry contains an unknown entity type");
    }

    normalizedEntities.push(deepFreeze({
      entityType: raw.entityType,
      entityKey: raw.entityKey,
      payload,
    }));
  }

  if (logicalRows.length > GMAIL_SOURCE_IDENTITY_LIMITS.maxLogicalSources
    || retirementRows.length > GMAIL_SOURCE_IDENTITY_LIMITS.maxLegacyRetirements) {
    throw registryError("gmail_identity_registry_limit_exceeded", "Gmail source identity registry cardinality limit exceeded");
  }

  for (const [logicalSourceId, revisions] of generationsByLogical) {
    if (!logicalById.has(logicalSourceId)) {
      throw registryError("gmail_logical_source_conflict", "Credential generation has no logical source binding");
    }
    if (revisions.size > GMAIL_SOURCE_IDENTITY_LIMITS.maxCredentialGenerationsPerLogicalSource) {
      throw registryError("gmail_identity_registry_limit_exceeded", "Gmail credential generation limit exceeded");
    }
  }

  for (const binding of logicalRows) {
    const revisions = generationsByLogical.get(binding.logicalSourceId) || new Map();
    const generations = [...revisions.values()];
    const active = generations.filter((item) => item.state === "active");

    for (const generation of generations) {
      if (generation.activatedAtUnix < binding.createdAtUnix) {
        throw registryError("gmail_binding_revision_conflict", "Credential generation activation precedes logical source creation");
      }
    }

    if (binding.state === "active") {
      if (active.length !== 1) {
        throw registryError(
          active.length === 0 ? "gmail_binding_not_active" : "gmail_binding_revision_conflict",
          "Active logical source must have exactly one active credential generation",
        );
      }
      const current = active[0];
      if (binding.activeBindingRevision !== current.bindingRevision
        || binding.activeSourceAccount !== current.sourceAccount) {
        throw registryError("gmail_binding_revision_conflict", "Active logical source tuple does not match active generation");
      }
      const highestRevision = generations.reduce((max, item) => Math.max(max, item.bindingRevision), 0);
      if (current.bindingRevision !== highestRevision) {
        throw registryError("gmail_binding_revision_conflict", "Active binding revision is not the latest lineage revision");
      }
    } else {
      if (binding.activeBindingRevision !== null || binding.activeSourceAccount !== null || active.length !== 0) {
        throw registryError("gmail_binding_not_active", "Retired logical source cannot contain an active binding");
      }
    }
  }

  for (const retirement of retirementRows) {
    if (retirement.configurationSuccessorLogicalSourceId !== null
      && !logicalById.has(retirement.configurationSuccessorLogicalSourceId)) {
      throw registryError("gmail_legacy_lineage_forbidden", "Legacy retirement configuration successor is not present in the registry");
    }
    if (generationBySourceAccount.has(retirement.sourceAccount)) {
      throw registryError("gmail_legacy_lineage_forbidden", "Legacy retirement source account cannot also belong to a credential generation");
    }
  }

  const sortedLogical = [...logicalRows].sort((a, b) => binaryCompare(a.logicalSourceId, b.logicalSourceId));
  const sortedGenerations = [...generationRows].sort((a, b) =>
    binaryCompare(a.logicalSourceId, b.logicalSourceId) || a.bindingRevision - b.bindingRevision);
  const sortedRetirements = [...retirementRows].sort((a, b) => binaryCompare(a.sourceAccount, b.sourceAccount));
  const sortedEntities = [...normalizedEntities].sort((a, b) =>
    binaryCompare(a.entityType, b.entityType) || binaryCompare(a.entityKey, b.entityKey));

  return deepFreeze({
    version: GMAIL_SOURCE_IDENTITY_REGISTRY_VERSION,
    sourceType: GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE,
    scope: GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE,
    entityCount: sortedEntities.length,
    logicalSources: sortedLogical,
    credentialGenerations: sortedGenerations,
    legacyRetirements: sortedRetirements,
    entities: sortedEntities,
  });
}

export function readGmailSourceIdentityRegistry({ store, instanceId } = {}) {
  if (!store
    || typeof store.getCurrentEntities !== "function"
    || typeof store.getProjectionScope !== "function"
    || typeof store.getCheckpoint !== "function") {
    throw registryError("gmail_identity_registry_not_verified", "Verified Gmail source identity registry read surface is unavailable");
  }
  assertInstanceId(instanceId);
  const identity = {
    sourceType: GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE,
    sourceAccount: instanceId,
    scope: GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE,
  };
  const rows = store.getCurrentEntities(identity);
  const projection = store.getProjectionScope(identity);
  const checkpoint = store.getCheckpoint(identity);

  if (!Array.isArray(rows) || !isPlainObject(projection)) {
    throw registryError("gmail_identity_registry_not_verified", "Gmail source identity registry authority state is malformed");
  }

  if (projection.status === "uninitialized") {
    if (projection.lastCompleteRunId !== null
      || projection.updatedAt !== null
      || rows.length !== 0
      || checkpoint !== null) {
      throw registryError("gmail_identity_registry_not_verified", "Uninitialized Gmail source identity registry authority state is incoherent");
    }
    return validateGmailSourceIdentityRegistry([]);
  }

  if (projection.status !== "verified") {
    throw registryError("gmail_identity_registry_not_verified", "Gmail source identity registry projection is not verified");
  }

  if (typeof projection.lastCompleteRunId !== "string"
    || projection.lastCompleteRunId.length === 0
    || typeof projection.updatedAt !== "string"
    || !Number.isFinite(Date.parse(projection.updatedAt))
    || !isPlainObject(checkpoint)
    || typeof checkpoint.lastCompleteRunId !== "string"
    || checkpoint.lastCompleteRunId !== projection.lastCompleteRunId
    || typeof checkpoint.updatedAt !== "string"
    || !Number.isFinite(Date.parse(checkpoint.updatedAt))) {
    throw registryError("gmail_identity_registry_not_verified", "Verified Gmail source identity registry checkpoint state is incoherent");
  }

  if (rows.some((row) => Object.prototype.hasOwnProperty.call(row, "verificationStatus")
    && row.verificationStatus !== "verified")) {
    throw registryError("gmail_identity_registry_not_verified", "Gmail source identity registry contains unverified current rows");
  }

  return validateGmailSourceIdentityRegistry(rows);
}

export function resolveActiveGmailLogicalSource(registryInput, logicalSourceId) {
  assertLogicalSourceId(logicalSourceId);
  const registry = normalizeRegistryInput(registryInput);
  const binding = registry.logicalSources.find((item) => item.logicalSourceId === logicalSourceId);
  if (!binding || binding.state !== "active") {
    throw registryError("gmail_binding_not_active", "Requested Gmail logical source is not active");
  }
  const generation = registry.credentialGenerations.find((item) =>
    item.logicalSourceId === logicalSourceId
    && item.bindingRevision === binding.activeBindingRevision
    && item.sourceAccount === binding.activeSourceAccount);
  if (!generation || generation.state !== "active") {
    throw registryError("gmail_binding_not_active", "Requested Gmail logical source has no active generation");
  }
  return deepFreeze({
    logicalSourceId,
    bindingRevision: generation.bindingRevision,
    sourceAccount: generation.sourceAccount,
    providerAnchor: generation.providerAnchor,
  });
}

export function assertActiveGmailBinding(registryInput, {
  logicalSourceId,
  bindingRevision,
  sourceAccount,
} = {}) {
  assertLogicalSourceId(logicalSourceId);
  assertBindingRevision(bindingRevision);
  assertSourceAccount(sourceAccount);
  const registry = normalizeRegistryInput(registryInput);
  const generation = registry.credentialGenerations.find((item) =>
    item.logicalSourceId === logicalSourceId && item.bindingRevision === bindingRevision);
  if (!generation) {
    throw registryError("gmail_binding_not_active", "Requested Gmail binding revision does not exist");
  }
  if (generation.state === "superseded") {
    throw registryError("gmail_binding_superseded", "Requested Gmail binding revision is superseded");
  }
  const active = resolveActiveGmailLogicalSource(registry, logicalSourceId);
  if (active.bindingRevision !== bindingRevision || active.sourceAccount !== sourceAccount) {
    throw registryError("gmail_binding_revision_conflict", "Requested Gmail binding tuple is not active");
  }
  return active;
}

function normalizeRegistryInput(input) {
  if (Array.isArray(input)) return validateGmailSourceIdentityRegistry(input);
  if (input && typeof input === "object" && Array.isArray(input.entities)) {
    return validateGmailSourceIdentityRegistry(input.entities);
  }
  throw registryError("gmail_identity_registry_invalid", "Gmail source identity registry input is invalid");
}

function normalizeLogicalBinding(entityKey, payload) {
  if (!hasExactKeys(payload, LOGICAL_KEYS)
    || payload.version !== GMAIL_LOGICAL_SOURCE_BINDING_VERSION) {
    throw registryError("gmail_identity_registry_invalid", "Logical source binding payload is invalid");
  }
  assertLogicalSourceId(payload.logicalSourceId);
  if (entityKey !== payload.logicalSourceId) {
    throw registryError("gmail_logical_source_conflict", "Logical source binding entity key is invalid");
  }
  if (!["active", "retired"].includes(payload.state)) {
    throw registryError("gmail_identity_registry_invalid", "Logical source binding state is invalid");
  }
  assertUnix(payload.createdAtUnix, "Logical source creation timestamp is invalid");
  assertUnix(payload.updatedAtUnix, "Logical source update timestamp is invalid");
  if (payload.updatedAtUnix < payload.createdAtUnix) {
    throw registryError("gmail_identity_registry_invalid", "Logical source timestamp order is invalid");
  }

  if (payload.state === "active") {
    assertBindingRevision(payload.activeBindingRevision);
    assertSourceAccount(payload.activeSourceAccount);
  } else if (payload.activeBindingRevision !== null || payload.activeSourceAccount !== null) {
    throw registryError("gmail_binding_not_active", "Retired logical source must have null active fields");
  }

  return deepFreeze({
    version: payload.version,
    logicalSourceId: payload.logicalSourceId,
    state: payload.state,
    activeBindingRevision: payload.activeBindingRevision,
    activeSourceAccount: payload.activeSourceAccount,
    createdAtUnix: payload.createdAtUnix,
    updatedAtUnix: payload.updatedAtUnix,
  });
}

function normalizeCredentialGeneration(entityKey, payload) {
  if (!hasExactKeys(payload, GENERATION_KEYS)
    || payload.version !== GMAIL_CREDENTIAL_GENERATION_VERSION) {
    throw registryError("gmail_identity_registry_invalid", "Credential generation payload is invalid");
  }
  assertLogicalSourceId(payload.logicalSourceId);
  assertBindingRevision(payload.bindingRevision);
  assertSourceAccount(payload.sourceAccount);
  if (entityKey !== `${payload.logicalSourceId}:${payload.bindingRevision}`) {
    throw registryError("gmail_binding_revision_conflict", "Credential generation entity key is invalid");
  }
  if (!["active", "superseded"].includes(payload.state)) {
    throw registryError("gmail_identity_registry_invalid", "Credential generation state is invalid");
  }
  assertUnix(payload.activatedAtUnix, "Credential generation activation timestamp is invalid");

  if (payload.state === "active") {
    if (payload.supersededAtUnix !== null) {
      throw registryError("gmail_binding_revision_conflict", "Active credential generation cannot have a supersession timestamp");
    }
  } else {
    assertUnix(payload.supersededAtUnix, "Superseded credential generation timestamp is invalid");
    if (payload.supersededAtUnix < payload.activatedAtUnix) {
      throw registryError("gmail_binding_revision_conflict", "Credential generation supersession precedes activation");
    }
  }

  if (payload.providerAnchor === null || payload.providerAnchor === undefined) {
    throw registryError("gmail_anchor_required", "Credential generation requires a provider identity anchor");
  }
  const providerAnchor = validateGmailProviderAnchor(payload.providerAnchor, {
    expectedSourceAccount: payload.sourceAccount,
  });
  if (providerAnchor.verifiedAtUnix > payload.activatedAtUnix
    || providerAnchor.validUntilUnix < payload.activatedAtUnix) {
    throw registryError("gmail_identity_registry_invalid", "Provider identity anchor does not cover credential generation activation");
  }

  return deepFreeze({
    version: payload.version,
    logicalSourceId: payload.logicalSourceId,
    bindingRevision: payload.bindingRevision,
    sourceAccount: payload.sourceAccount,
    state: payload.state,
    providerAnchor,
    activatedAtUnix: payload.activatedAtUnix,
    supersededAtUnix: payload.supersededAtUnix,
  });
}

function normalizeLegacyRetirement(entityKey, payload) {
  if (!hasExactKeys(payload, RETIREMENT_KEYS)
    || payload.version !== GMAIL_LEGACY_SOURCE_RETIREMENT_VERSION) {
    throw registryError("gmail_identity_registry_invalid", "Legacy source retirement payload is invalid");
  }
  assertSourceAccount(payload.sourceAccount);
  if (entityKey !== payload.sourceAccount) {
    throw registryError("gmail_source_account_conflict", "Legacy source retirement entity key is invalid");
  }
  assertUnix(payload.retiredAtUnix, "Legacy source retirement timestamp is invalid");
  if (!REASON_CODES.has(payload.reasonCode)) {
    throw registryError("gmail_identity_registry_invalid", "Legacy source retirement reason is invalid");
  }
  if (payload.configurationSuccessorLogicalSourceId !== null) {
    assertLogicalSourceId(payload.configurationSuccessorLogicalSourceId);
  }
  if (payload.mailboxContinuityProven !== false || payload.lineageClaimAllowed !== false) {
    throw registryError("gmail_legacy_lineage_forbidden", "Legacy source retirement cannot assert Gmail lineage continuity");
  }
  return deepFreeze({
    version: payload.version,
    sourceAccount: payload.sourceAccount,
    retiredAtUnix: payload.retiredAtUnix,
    reasonCode: payload.reasonCode,
    configurationSuccessorLogicalSourceId: payload.configurationSuccessorLogicalSourceId,
    mailboxContinuityProven: false,
    lineageClaimAllowed: false,
  });
}

function assertLogicalSourceId(value) {
  if (!isCanonicalGmailLogicalSourceId(value)) {
    throw registryError("gmail_identity_registry_invalid", "Gmail logical source identifier is invalid");
  }
}

function assertSourceAccount(value) {
  if (!isCanonicalGmailSourceAccount(value)) {
    throw registryError("gmail_identity_registry_invalid", "Gmail credential-instance source account is invalid");
  }
}

function assertBindingRevision(value) {
  if (!Number.isSafeInteger(value)
    || value < 1
    || value > GMAIL_SOURCE_IDENTITY_LIMITS.maxBindingRevision) {
    throw registryError("gmail_binding_revision_conflict", "Gmail binding revision is invalid");
  }
}

function assertUnix(value, message) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw registryError("gmail_identity_registry_invalid", message);
  }
}

function assertInstanceId(value) {
  if (typeof value !== "string"
    || !INSTANCE_ID.test(value)
    || Buffer.byteLength(value, "utf8") > GMAIL_SOURCE_IDENTITY_LIMITS.maxInstanceIdUtf8Bytes) {
    throw registryError("gmail_identity_registry_invalid", "Jarvis instance identifier is invalid");
  }
}

function assertSubjectDigest(value) {
  if (typeof value !== "string" || !HMAC_SHA256_SUBJECT_DIGEST.test(value)) {
    throw registryError("gmail_identity_registry_invalid", "Provider subject digest is invalid");
  }
}

function assertDigest(value, message) {
  if (typeof value !== "string" || !SHA256_OPAQUE_DIGEST.test(value)) {
    throw registryError("gmail_identity_registry_invalid", message);
  }
}

function assertBoundedOpaque(value, maxBytes, pattern, message) {
  if (typeof value !== "string"
    || value.length === 0
    || Buffer.byteLength(value, "utf8") > maxBytes
    || !pattern.test(value)) {
    throw registryError("gmail_identity_registry_invalid", message);
  }
}

function hasExactKeys(value, keys) {
  if (!isPlainObject(value)) return false;
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function binaryCompare(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function registryError(code, message) {
  return new GmailSourceIdentityRegistryError(message, code);
}
