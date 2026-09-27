import assert from "node:assert/strict";
import test from "node:test";
import {
  validateGmailSourceIdentityRegistry,
} from "../src/academic/gmail-source-identity-registry.js";
import {
  planFutureGmailSourceRebind,
  planNewGmailSourceEnrollment,
} from "../src/academic/gmail-source-identity-transition.js";

const NOW = 1_800_000_000;
const PRIVACY_CANARIES = Object.freeze([
  "rawSubject",
  "refreshToken",
  "accessToken",
  "clientSecret",
]);

test("new anchored enrollment creates exact active revision-1 tuple", () => {
  const logicalSourceId = logical(1);
  const sourceAccount = source(1);
  const result = planNewGmailSourceEnrollment({
    registry: [],
    logicalSourceId,
    sourceAccount,
    bindingRevision: 1,
    activatedAtUnix: NOW,
    providerAnchor: anchor(sourceAccount, 1),
  });

  assert.equal(result.version, "gmail-new-source-enrollment-plan-v1");
  assert.equal(result.transition, "new_source_enrollment");
  assert.equal(result.logicalSourceId, logicalSourceId);
  assert.equal(result.bindingRevision, 1);
  assert.equal(result.sourceAccount, sourceAccount);
  assert.equal(result.legacyRetirementRecorded, false);
  assert.equal(result.mailboxContinuityClaimed, false);
  assert.equal(result.providerStateInherited, false);
  assert.deepEqual(result.inheritedProviderArtifactTypes, []);
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.nextRegistry), true);

  assert.deepEqual(result.nextRegistry.logicalSources, [{
    version: "gmail-logical-source-binding-v1",
    logicalSourceId,
    state: "active",
    activeBindingRevision: 1,
    activeSourceAccount: sourceAccount,
    createdAtUnix: NOW,
    updatedAtUnix: NOW,
  }]);
  assert.equal(result.nextRegistry.credentialGenerations.length, 1);
  assert.equal(result.nextRegistry.credentialGenerations[0].bindingRevision, 1);
  assert.equal(result.nextRegistry.credentialGenerations[0].state, "active");
  assert.equal(result.nextRegistry.credentialGenerations[0].sourceAccount, sourceAccount);
});

test("new enrollment rejects any revision other than exactly 1", () => {
  const sourceAccount = source(1);
  assertTransitionError(() => planNewGmailSourceEnrollment({
    registry: [],
    logicalSourceId: logical(1),
    sourceAccount,
    bindingRevision: 2,
    activatedAtUnix: NOW,
    providerAnchor: anchor(sourceAccount, 1),
  }), "gmail_binding_revision_conflict");
});

test("new enrollment requires an unused logicalSourceId", () => {
  const existing = validateGmailSourceIdentityRegistry(activeSource(logical(1), source(1)));
  assertTransitionError(() => planNewGmailSourceEnrollment({
    registry: existing,
    logicalSourceId: logical(1),
    sourceAccount: source(2),
    activatedAtUnix: NOW + 10,
    providerAnchor: anchor(source(2), 2),
  }), "gmail_logical_source_conflict");
});

test("new enrollment requires an unused credential-instance sourceAccount", () => {
  const existing = validateGmailSourceIdentityRegistry(activeSource(logical(1), source(1)));
  assertTransitionError(() => planNewGmailSourceEnrollment({
    registry: existing,
    logicalSourceId: logical(2),
    sourceAccount: source(1),
    activatedAtUnix: NOW + 10,
    providerAnchor: anchor(source(1), 2),
  }), "gmail_source_account_conflict");
});

test("new enrollment requires a structurally valid provider anchor", () => {
  assertTransitionError(() => planNewGmailSourceEnrollment({
    registry: [],
    logicalSourceId: logical(1),
    sourceAccount: source(1),
    activatedAtUnix: NOW,
    providerAnchor: null,
  }), "gmail_anchor_required");

  const mismatched = anchor(source(2), 2);
  assertTransitionError(() => planNewGmailSourceEnrollment({
    registry: [],
    logicalSourceId: logical(1),
    sourceAccount: source(1),
    activatedAtUnix: NOW,
    providerAnchor: mismatched,
  }), "gmail_source_account_conflict");
});

test("optional legacy retirement is separate configuration history and never a generation predecessor", () => {
  const newLogicalSourceId = logical(1);
  const newSourceAccount = source(2);
  const oldPhysicalSource = source(1);
  const result = planNewGmailSourceEnrollment({
    registry: [],
    logicalSourceId: newLogicalSourceId,
    sourceAccount: newSourceAccount,
    activatedAtUnix: NOW,
    providerAnchor: anchor(newSourceAccount, 2),
    legacyRetirement: {
      sourceAccount: oldPhysicalSource,
      retiredAtUnix: NOW,
      reasonCode: "credential_replaced_continuity_unproven",
    },
  });

  assert.equal(result.legacyRetirementRecorded, true);
  assert.equal(result.nextRegistry.credentialGenerations.length, 1);
  assert.equal(result.nextRegistry.credentialGenerations[0].sourceAccount, newSourceAccount);
  assert.equal(
    result.nextRegistry.credentialGenerations.some((item) => item.sourceAccount === oldPhysicalSource),
    false,
  );

  assert.deepEqual(result.nextRegistry.legacyRetirements, [{
    version: "gmail-legacy-source-retirement-v1",
    sourceAccount: oldPhysicalSource,
    retiredAtUnix: NOW,
    reasonCode: "credential_replaced_continuity_unproven",
    configurationSuccessorLogicalSourceId: newLogicalSourceId,
    mailboxContinuityProven: false,
    lineageClaimAllowed: false,
  }]);
});

test("retired legacy credential cannot be silently reactivated as a new enrollment", () => {
  const registry = validateGmailSourceIdentityRegistry([
    retirement(source(1)),
  ]);
  assertTransitionError(() => planNewGmailSourceEnrollment({
    registry,
    logicalSourceId: logical(1),
    sourceAccount: source(1),
    activatedAtUnix: NOW,
    providerAnchor: anchor(source(1), 1),
  }), "gmail_legacy_lineage_forbidden");
});

test("legacy physical source already in a generation cannot be converted into retirement lineage history", () => {
  const registry = validateGmailSourceIdentityRegistry(activeSource(logical(1), source(1)));
  assertTransitionError(() => planNewGmailSourceEnrollment({
    registry,
    logicalSourceId: logical(2),
    sourceAccount: source(2),
    activatedAtUnix: NOW + 10,
    providerAnchor: anchor(source(2), 2),
    legacyRetirement: {
      sourceAccount: source(1),
      retiredAtUnix: NOW + 10,
      reasonCode: "credential_replaced_continuity_unproven",
    },
  }), "gmail_legacy_lineage_forbidden");
});

test("legacy retirement does not accept connection alias as lineage authority", () => {
  assertLegacyHintRejected({ connectionAlias: "same-local-alias" });
});

test("legacy retirement does not accept matching client metadata as lineage authority", () => {
  assertLegacyHintRejected({ clientBindingId: digest(10_001) });
});

test("legacy retirement does not accept operator replacement intent as lineage authority", () => {
  assertLegacyHintRejected({ mailboxContinuityProven: true });
});

test("enrollment API does not accept or inherit Gmail provider-state artifacts", () => {
  const forbidden = [
    "source_checkpoint",
    "query_contract_checkpoint",
    "bootstrap_window",
    "gmail_delivery_receipt",
    "gmail_acquisition_health",
    "observation_event",
    "scope_commit",
  ];
  const sourceAccount = source(1);

  for (const key of forbidden) {
    assertTransitionError(() => planNewGmailSourceEnrollment({
      registry: [],
      logicalSourceId: logical(1),
      sourceAccount,
      activatedAtUnix: NOW,
      providerAnchor: anchor(sourceAccount, 1),
      [key]: { inherited: true },
    }), "gmail_identity_registry_invalid");
  }

  const result = planNewGmailSourceEnrollment({
    registry: [],
    logicalSourceId: logical(2),
    sourceAccount: source(2),
    activatedAtUnix: NOW,
    providerAnchor: anchor(source(2), 2),
  });
  const serialized = JSON.stringify(result);
  assert.equal(result.providerStateInherited, false);
  assert.deepEqual(result.inheritedProviderArtifactTypes, []);
  for (const key of forbidden) assert.equal(serialized.includes(key), false);
});

test("plausible future rebind remains disabled", () => {
  assertTransitionError(() => planFutureGmailSourceRebind({
    logicalSourceId: logical(1),
    predecessorBindingRevision: 1,
    predecessorSourceAccount: source(1),
    replacementSourceAccount: source(2),
    nextBindingRevision: 2,
    operatorAuthorized: true,
  }), "gmail_rebind_not_enabled");
});

test("matching synthetic provider anchors still do not enable future rebind", () => {
  const oldAnchor = anchor(source(1), 1);
  const newAnchor = {
    ...anchor(source(2), 2),
    subjectDigest: oldAnchor.subjectDigest,
    clientBindingId: oldAnchor.clientBindingId,
    scopeSetId: oldAnchor.scopeSetId,
  };
  assertTransitionError(() => planFutureGmailSourceRebind({
    logicalSourceId: logical(1),
    predecessorBindingRevision: 1,
    predecessorSourceAccount: source(1),
    replacementSourceAccount: source(2),
    nextBindingRevision: 2,
    predecessorAnchor: oldAnchor,
    replacementAnchor: newAnchor,
    operatorAuthorized: true,
  }), "gmail_rebind_not_enabled");
});

test("matching alias, client metadata, and operator intent never create rebind authority", () => {
  for (const hint of [
    { connectionAlias: "same-local-alias" },
    { clientBindingId: digest(99) },
    { operatorReplacementIntent: true },
  ]) {
    assertTransitionError(() => planFutureGmailSourceRebind({
      logicalSourceId: logical(1),
      predecessorSourceAccount: source(1),
      replacementSourceAccount: source(2),
      ...hint,
    }), "gmail_rebind_not_enabled");
  }
});

test("privacy canaries are absent from enrollment results and transition errors", () => {
  const result = planNewGmailSourceEnrollment({
    registry: [],
    logicalSourceId: logical(1),
    sourceAccount: source(1),
    activatedAtUnix: NOW,
    providerAnchor: anchor(source(1), 1),
  });
  assertCanariesAbsent(JSON.stringify(result));

  for (const [field, value] of [
    ["rawSubject", "rawSubject"],
    ["refreshToken", "refreshToken"],
    ["accessToken", "accessToken"],
    ["clientSecret", "clientSecret"],
  ]) {
    const error = capture(() => planNewGmailSourceEnrollment({
      registry: [],
      logicalSourceId: logical(2),
      sourceAccount: source(2),
      activatedAtUnix: NOW,
      providerAnchor: anchor(source(2), 2),
      [field]: value,
    }));
    assert.equal(error.code, "gmail_identity_registry_invalid");
    assertCanariesAbsent(`${error.name}:${error.code}:${error.message}`);
  }

  const rebindError = capture(() => planFutureGmailSourceRebind({
    rawSubject: "rawSubject",
    refreshToken: "refreshToken",
    accessToken: "accessToken",
    clientSecret: "clientSecret",
  }));
  assert.equal(rebindError.code, "gmail_rebind_not_enabled");
  assertCanariesAbsent(`${rebindError.name}:${rebindError.code}:${rebindError.message}`);
});

function assertLegacyHintRejected(extra) {
  const sourceAccount = source(2);
  assertTransitionError(() => planNewGmailSourceEnrollment({
    registry: [],
    logicalSourceId: logical(1),
    sourceAccount,
    activatedAtUnix: NOW,
    providerAnchor: anchor(sourceAccount, 2),
    legacyRetirement: {
      sourceAccount: source(1),
      retiredAtUnix: NOW,
      reasonCode: "credential_replaced_continuity_unproven",
      ...extra,
    },
  }), "gmail_legacy_lineage_forbidden");
}

function activeSource(logicalSourceId, sourceAccount) {
  return [
    {
      entityType: "gmail_logical_source_binding",
      entityKey: logicalSourceId,
      payload: {
        version: "gmail-logical-source-binding-v1",
        logicalSourceId,
        state: "active",
        activeBindingRevision: 1,
        activeSourceAccount: sourceAccount,
        createdAtUnix: NOW,
        updatedAtUnix: NOW,
      },
    },
    {
      entityType: "gmail_credential_generation",
      entityKey: `${logicalSourceId}:1`,
      payload: {
        version: "gmail-credential-generation-v1",
        logicalSourceId,
        bindingRevision: 1,
        sourceAccount,
        state: "active",
        providerAnchor: anchor(sourceAccount, 1),
        activatedAtUnix: NOW,
        supersededAtUnix: null,
      },
    },
  ];
}

function retirement(sourceAccount) {
  return {
    entityType: "gmail_legacy_source_retirement",
    entityKey: sourceAccount,
    payload: {
      version: "gmail-legacy-source-retirement-v1",
      sourceAccount,
      retiredAtUnix: NOW,
      reasonCode: "operator_retired_source",
      configurationSuccessorLogicalSourceId: null,
      mailboxContinuityProven: false,
      lineageClaimAllowed: false,
    },
  };
}

function anchor(sourceAccount, index) {
  return {
    version: "gmail-provider-identity-anchor-v1",
    proofMethodVersion: "provider-proof-v1",
    subjectDigest: subjectDigest(index),
    anchorKeyId: `anchor-key.${hex(index, 8)}`,
    sourceAccount,
    clientBindingId: digest(10_000 + index),
    scopeSetId: "gmail-readonly-v1",
    verifiedAtUnix: NOW,
    validUntilUnix: NOW + 86_400,
    attestationRef: digest(20_000 + index),
  };
}

function logical(index) {
  return `gsrc.${hex(index, 32)}`;
}

function source(index) {
  return `gmail.${hex(index, 24)}`;
}

function subjectDigest(index) {
  return `hmac-sha256:${hex(index, 64)}`;
}

function digest(index) {
  return `sha256:${hex(index, 64)}`;
}

function hex(index, width) {
  return Number(index).toString(16).padStart(width, "0").slice(-width);
}

function assertTransitionError(fn, code) {
  const error = capture(fn);
  assert.equal(error?.code, code);
  assertCanariesAbsent(`${error?.name}:${error?.code}:${error?.message}`);
  return error;
}

function assertCanariesAbsent(text) {
  for (const canary of PRIVACY_CANARIES) {
    assert.equal(String(text).includes(canary), false, `privacy canary leaked: ${canary}`);
  }
}

function capture(fn) {
  try {
    fn();
    assert.fail("expected Gmail source identity transition failure");
  } catch (error) {
    if (error?.code === "ERR_ASSERTION") throw error;
    return error;
  }
}
