import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { runIngestion } from "../src/ingest.js";
import { rebuildReplay, verifyReplay } from "../src/replay.js";
import { openStore } from "../src/store.js";
import {
  GMAIL_SOURCE_IDENTITY_LIMITS,
  GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE,
  GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE,
  assertActiveGmailBinding,
  createGmailLogicalSourceId,
  readGmailSourceIdentityRegistry,
  resolveActiveGmailLogicalSource,
  validateGmailSourceIdentityRegistry,
} from "../src/academic/gmail-source-identity-registry.js";

const INSTANCE_ID = "jarvis-test-instance";
const NOW = 1_800_000_000;
const quietLogger = Object.freeze({ debug() {}, info() {}, warn() {}, error() {} });
const PRIVACY_CANARIES = Object.freeze([
  "rawSubject",
  "refreshToken",
  "accessToken",
  "clientSecret",
]);

test("empty Gmail source identity registry is valid and immutable", () => {
  const registry = validateGmailSourceIdentityRegistry([]);
  assert.equal(registry.entityCount, 0);
  assert.deepEqual(registry.logicalSources, []);
  assert.deepEqual(registry.credentialGenerations, []);
  assert.deepEqual(registry.legacyRetirements, []);
  assert.equal(Object.isFrozen(registry), true);
  assert.equal(Object.isFrozen(registry.entities), true);
});

test("logical source id generator emits canonical 128-bit local identifier", () => {
  const id = createGmailLogicalSourceId({
    randomBytesImpl(size) {
      assert.equal(size, 16);
      return Buffer.alloc(16, 0xab);
    },
  });
  assert.equal(id, `gsrc.${"ab".repeat(16)}`);
});

test("one active anchored source validates and resolves exact active tuple", () => {
  const logicalSourceId = logical(1);
  const sourceAccount = source(1);
  const registry = validateGmailSourceIdentityRegistry(activeSource(logicalSourceId, sourceAccount));
  assert.equal(registry.logicalSources.length, 1);
  assert.equal(registry.credentialGenerations.length, 1);
  assert.deepEqual(resolveActiveGmailLogicalSource(registry, logicalSourceId), {
    logicalSourceId,
    bindingRevision: 1,
    sourceAccount,
    providerAnchor: anchor(sourceAccount, 1),
  });
  assert.deepEqual(assertActiveGmailBinding(registry, {
    logicalSourceId,
    bindingRevision: 1,
    sourceAccount,
  }), resolveActiveGmailLogicalSource(registry, logicalSourceId));
});

test("multiple independent logical Gmail sources validate without lineage crossover", () => {
  const rows = [
    ...activeSource(logical(1), source(1)),
    ...activeSource(logical(2), source(2), { activatedAtUnix: NOW + 10 }),
  ];
  const registry = validateGmailSourceIdentityRegistry(rows);
  assert.equal(registry.logicalSources.length, 2);
  assert.equal(registry.credentialGenerations.length, 2);
  assert.notEqual(registry.logicalSources[0].logicalSourceId, registry.logicalSources[1].logicalSourceId);
});

test("verified registry projection with matching checkpoint is accepted from exact control scope", () => {
  const rows = activeSource(logical(1), source(1));
  const observed = [];
  const store = authorityStore(rows, {
    onRead(identity) { observed.push(identity); },
  });
  const registry = readGmailSourceIdentityRegistry({ store, instanceId: INSTANCE_ID });
  assert.equal(observed.length, 3);
  for (const identityValue of observed) {
    assert.deepEqual(identityValue, {
      sourceType: GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE,
      sourceAccount: INSTANCE_ID,
      scope: GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE,
    });
  }
  assert.equal(registry.entityCount, 2);
});

test("stale registry projection fails closed even with valid last-known rows", () => {
  const error = capture(() => readGmailSourceIdentityRegistry({
    store: authorityStore(activeSource(logical(1), source(1)), { status: "stale" }),
    instanceId: INSTANCE_ID,
  }));
  assert.equal(error.code, "gmail_identity_registry_not_verified");
});

test("verified registry projection requires a checkpoint", () => {
  const error = capture(() => readGmailSourceIdentityRegistry({
    store: authorityStore(activeSource(logical(1), source(1)), { checkpoint: null }),
    instanceId: INSTANCE_ID,
  }));
  assert.equal(error.code, "gmail_identity_registry_not_verified");
});

test("verified registry projection and checkpoint must name the same run", () => {
  const error = capture(() => readGmailSourceIdentityRegistry({
    store: authorityStore(activeSource(logical(1), source(1)), {
      checkpoint: {
        cursor: { version: 1 },
        lastCompleteRunId: "run-other",
        updatedAt: "2026-09-27T00:00:00.000Z",
      },
    }),
    instanceId: INSTANCE_ID,
  }));
  assert.equal(error.code, "gmail_identity_registry_not_verified");
});

test("uninitialized registry with zero rows and no checkpoint is the valid empty registry", () => {
  const registry = readGmailSourceIdentityRegistry({
    store: authorityStore([], { status: "uninitialized", checkpoint: null }),
    instanceId: "local",
  });
  assert.equal(registry.entityCount, 0);
});

test("uninitialized registry with current rows fails closed", () => {
  const error = capture(() => readGmailSourceIdentityRegistry({
    store: authorityStore(activeSource(logical(1), source(1)), {
      status: "uninitialized",
      checkpoint: null,
    }),
    instanceId: INSTANCE_ID,
  }));
  assert.equal(error.code, "gmail_identity_registry_not_verified");
});

test("verified registry rejects current rows exposed as non-verified", () => {
  const rows = activeSource(logical(1), source(1)).map((row, index) => ({
    ...row,
    verificationStatus: index === 0 ? "stale" : "verified",
  }));
  const error = capture(() => readGmailSourceIdentityRegistry({
    store: authorityStore(rows),
    instanceId: INSTANCE_ID,
  }));
  assert.equal(error.code, "gmail_identity_registry_not_verified");
});

test("malformed projection metadata fails authoritative registry read closed", () => {
  const store = authorityStore(activeSource(logical(1), source(1)));
  store.getProjectionScope = () => ({ status: "verified", lastCompleteRunId: null, updatedAt: null });
  const error = capture(() => readGmailSourceIdentityRegistry({ store, instanceId: INSTANCE_ID }));
  assert.equal(error.code, "gmail_identity_registry_not_verified");
});

test("runtime Jarvis instance id grammar accepts local and exact 64-character boundary", () => {
  for (const instanceId of ["local", `a${"b".repeat(63)}`]) {
    const registry = readGmailSourceIdentityRegistry({
      store: authorityStore([], { status: "uninitialized", checkpoint: null }),
      instanceId,
    });
    assert.equal(registry.entityCount, 0);
  }
});

test("runtime Jarvis instance id grammar rejects colon and values longer than 64 characters", () => {
  for (const instanceId of ["local:one", `a${"b".repeat(64)}`]) {
    assertRegistryError(() => readGmailSourceIdentityRegistry({
      store: authorityStore([], { status: "uninitialized", checkpoint: null }),
      instanceId,
    }), "gmail_identity_registry_invalid");
  }
});

test("malformed logicalSourceId fails closed", () => {
  const rows = activeSource(logical(1), source(1));
  rows[0].entityKey = "gsrc.not-canonical";
  rows[0].payload.logicalSourceId = "gsrc.not-canonical";
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_identity_registry_invalid");
});

test("malformed credential-instance sourceAccount fails closed", () => {
  const rows = activeSource(logical(1), source(1));
  rows[1].payload.sourceAccount = "gmail.not-canonical";
  rows[1].payload.providerAnchor.sourceAccount = "gmail.not-canonical";
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_identity_registry_invalid");
});

test("unknown payload fields fail closed", () => {
  const rows = activeSource(logical(1), source(1));
  rows[0].payload.unexpected = true;
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_identity_registry_invalid");
});

test("unknown entity type fails closed", () => {
  assertRegistryError(() => validateGmailSourceIdentityRegistry([{
    entityType: "gmail_unknown_identity_record",
    entityKey: "x",
    payload: {},
  }]), "gmail_identity_registry_invalid");
});

test("duplicate logical source binding fails closed", () => {
  const first = binding(logical(1), 1, source(1));
  const second = binding(logical(1), 1, source(1));
  assertRegistryError(
    () => validateGmailSourceIdentityRegistry([first, second]),
    "gmail_logical_source_conflict",
  );
});

test("credential sourceAccount is globally unique across logical lineages", () => {
  const shared = source(1);
  const rows = [
    binding(logical(1), 1, shared),
    generation(logical(1), 1, shared),
    binding(logical(2), 1, shared),
    generation(logical(2), 1, shared, { anchorIndex: 2 }),
  ];
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_source_account_conflict");
});

test("two active generations in one lineage fail closed", () => {
  const id = logical(1);
  const rows = [
    binding(id, 2, source(2)),
    generation(id, 1, source(1), { state: "active" }),
    generation(id, 2, source(2), { state: "active", anchorIndex: 2 }),
  ];
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_binding_revision_conflict");
});

test("active binding tuple must match the exact active generation", () => {
  const id = logical(1);
  const rows = [
    binding(id, 1, source(1)),
    generation(id, 1, source(2), { anchorIndex: 2 }),
  ];
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_binding_revision_conflict");
});

test("retired logical source cannot retain an active generation", () => {
  const id = logical(1);
  const rows = [
    retiredBinding(id),
    generation(id, 1, source(1)),
  ];
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_binding_not_active");
});

test("missing provider anchor fails with gmail_anchor_required", () => {
  const rows = activeSource(logical(1), source(1));
  rows[1].payload.providerAnchor = null;
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_anchor_required");
});

test("provider anchor rejects malformed and extension-bearing structures", () => {
  const malformed = activeSource(logical(1), source(1));
  malformed[1].payload.providerAnchor.subjectDigest = "raw-provider-subject";
  assertRegistryError(() => validateGmailSourceIdentityRegistry(malformed), "gmail_identity_registry_invalid");

  const extended = activeSource(logical(2), source(2));
  extended[1].payload.providerAnchor.rawSubject = "rawSubject";
  const error = capture(() => validateGmailSourceIdentityRegistry(extended));
  assert.equal(error.code, "gmail_identity_registry_invalid");
  assertCanariesAbsent(String(error));
});

test("provider anchor must be verified no later than credential activation", () => {
  const rows = activeSource(logical(1), source(1));
  rows[1].payload.providerAnchor.verifiedAtUnix = NOW + 1;
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_identity_registry_invalid");
});

test("provider anchor must remain valid through credential activation", () => {
  const rows = activeSource(logical(1), source(1));
  rows[1].payload.activatedAtUnix = NOW + 10;
  rows[0].payload.createdAtUnix = NOW;
  rows[0].payload.updatedAtUnix = NOW + 10;
  rows[1].payload.providerAnchor.validUntilUnix = NOW + 9;
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_identity_registry_invalid");
});

test("credential activation exactly at provider verification boundary is accepted", () => {
  const rows = activeSource(logical(1), source(1));
  rows[1].payload.providerAnchor.verifiedAtUnix = rows[1].payload.activatedAtUnix;
  assert.equal(validateGmailSourceIdentityRegistry(rows).credentialGenerations.length, 1);
});

test("credential activation exactly at provider validity boundary is accepted", () => {
  const rows = activeSource(logical(1), source(1), { activatedAtUnix: NOW + 20 });
  rows[1].payload.providerAnchor.validUntilUnix = NOW + 20;
  assert.equal(validateGmailSourceIdentityRegistry(rows).credentialGenerations.length, 1);
});

test("provider subject digest rejects unkeyed sha256 and accepts keyed hmac-sha256", () => {
  const rejected = activeSource(logical(1), source(1));
  rejected[1].payload.providerAnchor.subjectDigest = digest(1);
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rejected), "gmail_identity_registry_invalid");

  const accepted = activeSource(logical(2), source(2));
  accepted[1].payload.providerAnchor.subjectDigest = subjectDigest(2);
  assert.equal(validateGmailSourceIdentityRegistry(accepted).credentialGenerations.length, 1);
});

test("provider anchor sourceAccount must equal generation sourceAccount", () => {
  const rows = activeSource(logical(1), source(1));
  rows[1].payload.providerAnchor.sourceAccount = source(2);
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_source_account_conflict");
});

test("8 logical sources are accepted and 9 are rejected", () => {
  const eight = [];
  for (let index = 1; index <= 8; index += 1) {
    eight.push(...activeSource(logical(index), source(index), { activatedAtUnix: NOW + index }));
  }
  assert.equal(validateGmailSourceIdentityRegistry(eight).logicalSources.length, 8);

  const nine = [...eight, ...activeSource(logical(9), source(9), { activatedAtUnix: NOW + 9 })];
  assertRegistryError(() => validateGmailSourceIdentityRegistry(nine), "gmail_identity_registry_limit_exceeded");
});

test("16 credential generations in one lineage are accepted and 17 are rejected", () => {
  const accepted = lineageWithGenerations(logical(1), 16, 1);
  const registry = validateGmailSourceIdentityRegistry(accepted);
  assert.equal(registry.credentialGenerations.length, 16);
  assert.equal(resolveActiveGmailLogicalSource(registry, logical(1)).bindingRevision, 16);
  assertRegistryError(
    () => validateGmailSourceIdentityRegistry(lineageWithGenerations(logical(1), 17, 1)),
    "gmail_identity_registry_limit_exceeded",
  );
});

test("16 legacy retirements are accepted and 17 are rejected", () => {
  const sixteen = Array.from({ length: 16 }, (_, index) =>
    retirement(source(100 + index), { retiredAtUnix: NOW + index }));
  assert.equal(validateGmailSourceIdentityRegistry(sixteen).legacyRetirements.length, 16);
  assertRegistryError(
    () => validateGmailSourceIdentityRegistry([
      ...sixteen,
      retirement(source(116), { retiredAtUnix: NOW + 16 }),
    ]),
    "gmail_identity_registry_limit_exceeded",
  );
});

test("total registry entity boundary accepts 152 and rejects an excess snapshot", () => {
  const rows = [];
  for (let lineageIndex = 0; lineageIndex < 8; lineageIndex += 1) {
    rows.push(...lineageWithGenerations(logical(lineageIndex + 1), 16, 1 + (lineageIndex * 16)));
  }
  for (let index = 0; index < 16; index += 1) {
    rows.push(retirement(source(200 + index), { retiredAtUnix: NOW + index }));
  }
  assert.equal(rows.length, GMAIL_SOURCE_IDENTITY_LIMITS.maxTotalRegistryEntities);
  assert.equal(validateGmailSourceIdentityRegistry(rows).entityCount, 152);
  assertRegistryError(
    () => validateGmailSourceIdentityRegistry([
      ...rows,
      retirement(source(216), { retiredAtUnix: NOW + 20 }),
    ]),
    "gmail_identity_registry_limit_exceeded",
  );
});

test("legacy retirement cannot assert lineage or coexist with the same active generation", () => {
  const id = logical(1);
  const activeRows = activeSource(id, source(1));
  assertRegistryError(() => validateGmailSourceIdentityRegistry([
    ...activeRows,
    retirement(source(1), { successor: id }),
  ]), "gmail_legacy_lineage_forbidden");

  const forged = retirement(source(2), { successor: id });
  forged.payload.mailboxContinuityProven = true;
  assertRegistryError(() => validateGmailSourceIdentityRegistry([
    ...activeRows,
    forged,
  ]), "gmail_legacy_lineage_forbidden");
});

test("legacy retirement cannot overlap a superseded generation sourceAccount", () => {
  const id = logical(1);
  const rows = [
    retiredBinding(id),
    generation(id, 1, source(1), {
      state: "superseded",
      activatedAtUnix: NOW,
      supersededAtUnix: NOW + 10,
    }),
    retirement(source(1)),
  ];
  assertRegistryError(() => validateGmailSourceIdentityRegistry(rows), "gmail_legacy_lineage_forbidden");
});

test("superseded binding cannot be resolved as active", () => {
  const id = logical(1);
  const rows = [
    binding(id, 2, source(2)),
    generation(id, 1, source(1), { state: "superseded", supersededAtUnix: NOW + 10 }),
    generation(id, 2, source(2), { activatedAtUnix: NOW + 20, anchorIndex: 2 }),
  ];
  const registry = validateGmailSourceIdentityRegistry(rows);
  assertRegistryError(() => assertActiveGmailBinding(registry, {
    logicalSourceId: id,
    bindingRevision: 1,
    sourceAccount: source(1),
  }), "gmail_binding_superseded");
});

test("registry complete-scope commit survives verifyReplay and rebuildReplay without changing unrelated scope", async (t) => {
  const fixture = createFixture(t);
  const unrelatedAdapter = Object.freeze({
    sourceType: "fixture",
    sourceAccount: "unrelated",
    readOnly: true,
    async read() {
      return {
        complete: true,
        cursor: { version: 1 },
        items: [{
          entityType: "unrelated_fact",
          entityKey: "keep",
          payload: { value: "unchanged" },
          evidence: { source: "offline_test" },
        }],
      };
    },
  });
  await runIngestion({
    store: fixture.store,
    adapter: unrelatedAdapter,
    config: { operationMode: "read_only" },
    logger: quietLogger,
    scope: "unrelated_scope",
  });

  const logicalSourceId = logical(1);
  const sourceAccount = source(1);
  const expectedRegistry = validateGmailSourceIdentityRegistry(activeSource(logicalSourceId, sourceAccount));
  const registryAdapter = registryAdapterFor(expectedRegistry);
  await runIngestion({
    store: fixture.store,
    adapter: registryAdapter,
    config: { operationMode: "read_only" },
    logger: quietLogger,
    scope: GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE,
  });

  const beforeUnrelated = fixture.store.getCurrentEntities({
    sourceType: "fixture",
    sourceAccount: "unrelated",
    scope: "unrelated_scope",
  }).map((item) => item.payload);
  const beforeRegistry = readGmailSourceIdentityRegistry({ store: fixture.store, instanceId: INSTANCE_ID });
  fixture.closeStore();

  const verified = verifyReplay(fixture.dbPath);
  assert.equal(verified.matched, true);
  const rebuilt = rebuildReplay(fixture.dbPath);
  assert.equal(rebuilt.matched, true);
  assert.equal(rebuilt.afterDigest, rebuilt.expectedDigest);
  assert.equal(verifyReplay(fixture.dbPath).matched, true);

  const reopened = openStore(fixture.dbPath);
  try {
    const afterRegistry = readGmailSourceIdentityRegistry({ store: reopened, instanceId: INSTANCE_ID });
    assert.deepEqual(afterRegistry, beforeRegistry);
    const afterUnrelated = reopened.getCurrentEntities({
      sourceType: "fixture",
      sourceAccount: "unrelated",
      scope: "unrelated_scope",
    }).map((item) => item.payload);
    assert.deepEqual(afterUnrelated, beforeUnrelated);
  } finally {
    reopened.close();
  }
});

test("privacy canaries are absent from registry output and durable replay artifacts", async (t) => {
  const fixture = createFixture(t);
  const registry = validateGmailSourceIdentityRegistry(activeSource(logical(1), source(1)));
  const serializedRegistry = JSON.stringify(registry);
  assertCanariesAbsent(serializedRegistry);

  await runIngestion({
    store: fixture.store,
    adapter: registryAdapterFor(registry),
    config: { operationMode: "read_only" },
    logger: quietLogger,
    scope: GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE,
  });
  fixture.closeStore();

  const db = new DatabaseSync(fixture.dbPath, { readOnly: true });
  try {
    const durable = JSON.stringify({
      events: db.prepare(`
        SELECT payload_json, evidence_json
        FROM observation_event
        WHERE source_type = ? AND source_account = ? AND scope = ?
      `).all(GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE, INSTANCE_ID, GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE),
      checkpoint: db.prepare(`
        SELECT cursor_json
        FROM source_checkpoint
        WHERE source_type = ? AND source_account = ? AND scope = ?
      `).get(GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE, INSTANCE_ID, GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE),
      runs: db.prepare(`
        SELECT stats_json
        FROM automation_run
        WHERE source_type = ? AND source_account = ? AND scope = ?
      `).all(GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE, INSTANCE_ID, GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE),
    });
    assertCanariesAbsent(durable);
  } finally {
    db.close();
  }

  const poisoned = activeSource(logical(2), source(2));
  poisoned[1].payload.providerAnchor.rawSubject = "rawSubject";
  const error = capture(() => validateGmailSourceIdentityRegistry(poisoned));
  assertCanariesAbsent(`${error.name}:${error.code}:${error.message}`);
});

function activeSource(logicalSourceId, sourceAccount, { activatedAtUnix = NOW } = {}) {
  return [
    binding(logicalSourceId, 1, sourceAccount, { createdAtUnix: activatedAtUnix }),
    generation(logicalSourceId, 1, sourceAccount, { activatedAtUnix }),
  ];
}

function binding(logicalSourceId, activeBindingRevision, activeSourceAccount, {
  state = "active",
  createdAtUnix = NOW,
  updatedAtUnix = createdAtUnix,
} = {}) {
  return {
    entityType: "gmail_logical_source_binding",
    entityKey: logicalSourceId,
    payload: {
      version: "gmail-logical-source-binding-v1",
      logicalSourceId,
      state,
      activeBindingRevision: state === "active" ? activeBindingRevision : null,
      activeSourceAccount: state === "active" ? activeSourceAccount : null,
      createdAtUnix,
      updatedAtUnix,
    },
  };
}

function retiredBinding(logicalSourceId, { createdAtUnix = NOW, updatedAtUnix = NOW + 10 } = {}) {
  return binding(logicalSourceId, null, null, { state: "retired", createdAtUnix, updatedAtUnix });
}

function generation(logicalSourceId, bindingRevision, sourceAccount, {
  state = "active",
  activatedAtUnix = NOW,
  supersededAtUnix = state === "superseded" ? activatedAtUnix + 10 : null,
  anchorIndex = bindingRevision,
} = {}) {
  return {
    entityType: "gmail_credential_generation",
    entityKey: `${logicalSourceId}:${bindingRevision}`,
    payload: {
      version: "gmail-credential-generation-v1",
      logicalSourceId,
      bindingRevision,
      sourceAccount,
      state,
      providerAnchor: anchor(sourceAccount, anchorIndex),
      activatedAtUnix,
      supersededAtUnix,
    },
  };
}

function retirement(sourceAccount, {
  retiredAtUnix = NOW,
  reasonCode = "operator_retired_source",
  successor = null,
} = {}) {
  return {
    entityType: "gmail_legacy_source_retirement",
    entityKey: sourceAccount,
    payload: {
      version: "gmail-legacy-source-retirement-v1",
      sourceAccount,
      retiredAtUnix,
      reasonCode,
      configurationSuccessorLogicalSourceId: successor,
      mailboxContinuityProven: false,
      lineageClaimAllowed: false,
    },
  };
}

function lineageWithGenerations(logicalSourceId, count, sourceOffset) {
  const rows = [
    binding(logicalSourceId, count, source(sourceOffset + count - 1), {
      createdAtUnix: NOW,
      updatedAtUnix: NOW + count + 10,
    }),
  ];
  for (let revision = 1; revision <= count; revision += 1) {
    const isActive = revision === count;
    rows.push(generation(logicalSourceId, revision, source(sourceOffset + revision - 1), {
      state: isActive ? "active" : "superseded",
      activatedAtUnix: NOW + revision,
      supersededAtUnix: isActive ? null : NOW + revision + 1,
      anchorIndex: sourceOffset + revision,
    }));
  }
  return rows;
}

function anchor(sourceAccount, index = 1) {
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

function authorityStore(rows, {
  status = "verified",
  projectionRunId = "run-1",
  checkpoint = undefined,
  onRead = null,
} = {}) {
  const projection = status === "uninitialized"
    ? { status, lastCompleteRunId: null, updatedAt: null }
    : { status, lastCompleteRunId: projectionRunId, updatedAt: "2026-09-27T00:00:00.000Z" };
  const checkpointValue = checkpoint === undefined
    ? {
        cursor: { version: 1 },
        lastCompleteRunId: projectionRunId,
        updatedAt: "2026-09-27T00:00:00.000Z",
      }
    : checkpoint;
  return {
    getCurrentEntities(identityValue) {
      onRead?.(identityValue);
      return rows;
    },
    getProjectionScope(identityValue) {
      onRead?.(identityValue);
      return projection;
    },
    getCheckpoint(identityValue) {
      onRead?.(identityValue);
      return checkpointValue;
    },
  };
}

function registryAdapterFor(registry) {
  return Object.freeze({
    sourceType: GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE,
    sourceAccount: INSTANCE_ID,
    readOnly: true,
    async read() {
      return {
        complete: true,
        cursor: {
          version: "gmail-source-identity-registry-checkpoint-v1",
          entityCount: registry.entityCount,
        },
        items: registry.entities.map((entity) => ({
          entityType: entity.entityType,
          entityKey: entity.entityKey,
          payload: entity.payload,
          evidence: {
            source: "gmail_source_identity_foundation_v1",
            authority: "offline_structure_only",
          },
        })),
      };
    },
  });
}

function createFixture(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-gmail-source-identity-"));
  const dbPath = path.join(directory, "world.sqlite");
  const store = openStore(dbPath);
  let closed = false;
  t.after(() => {
    if (!closed) store.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });
  return {
    dbPath,
    store,
    closeStore() {
      if (closed) return;
      store.close();
      closed = true;
    },
  };
}

function assertRegistryError(fn, code) {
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
    assert.fail("expected Gmail source identity failure");
  } catch (error) {
    if (error?.code === "ERR_ASSERTION") throw error;
    return error;
  }
}
