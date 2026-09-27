import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { initializeGmailNewSourceRecovery } from "../src/cli/initialize-gmail-new-source-recovery.js";
import { proveGmailLiveRecoveryProviderAnchor } from "../src/cli/prove-gmail-provider-identity-anchor.js";
import { finalizeGmailNewSourceRecovery } from "../src/cli/finalize-gmail-new-source-recovery.js";
import { publishGmailNewSourceRecovery } from "../src/cli/publish-gmail-new-source-recovery.js";

const LOGICAL = "gsrc.11111111111111111111111111111111";
const SOURCE = "gmail.111111111111111111111111";
const OTHER_SOURCE = "gmail.222222222222222222222222";
const INSTANCE = "local";
const OWNER_SECRET = "OWNER_PROOF_SECRET_CANARY";
const PRIVACY_CANARIES = Object.freeze([
  "RAW_PROVIDER_SUBJECT_CANARY",
  "ACCESS_TOKEN_CANARY",
  "REFRESH_TOKEN_CANARY",
  "CLIENT_SECRET_CANARY",
  OWNER_SECRET,
]);

const offlineEnv = Object.freeze({
  JARVIS_OPERATION_MODE: "halt",
  JARVIS_ALLOW_NETWORK: "false",
});
const providerEnv = Object.freeze({
  JARVIS_OPERATION_MODE: "read_only",
  JARVIS_ALLOW_NETWORK: "true",
});

test("initialize generates exactly one logicalSourceId and creates a persistent 32-byte key", async (t) => {
  await withTemp(t, async (dir) => {
    const p = initPaths(dir);
    fs.writeFileSync(p.source, "source");
    let logicalCalls = 0;
    const result = await initializeGmailNewSourceRecovery({
      argv: initArgv(p),
      env: offlineEnv,
      dependencies: {
        createGmailLogicalSourceId() {
          logicalCalls += 1;
          return LOGICAL;
        },
        async prepareGmailNewSourceEnrollmentCandidateBase() {
          fs.writeFileSync(p.stage, "stage");
          fs.writeFileSync(p.stageManifest, "{}");
          return basePreparation();
        },
      },
    });

    assert.equal(logicalCalls, 1);
    assert.equal(result.logicalSourceId, LOGICAL);
    assert.equal(result.anchorKeyCreated, true);
    assert.equal(fs.statSync(p.anchorKey).size, 32);
    const artifact = JSON.parse(fs.readFileSync(p.preparationOut, "utf8"));
    assert.equal(artifact.logicalSourceId, LOGICAL);
    assert.equal(artifact.instanceId, INSTANCE);
    assert.equal(artifact.newSourceAccount, SOURCE);
    assert.equal(typeof artifact.anchorKeyPathHash, "string");
    assert.equal(artifact.anchorKeyPathHash.length, 64);
  });
});

test("initialize reuses an existing exact 32-byte key without rotating it", async (t) => {
  await withTemp(t, async (dir) => {
    const p = initPaths(dir);
    fs.writeFileSync(p.source, "source");
    const original = Buffer.alloc(32, 7);
    fs.writeFileSync(p.anchorKey, original);

    const result = await initializeGmailNewSourceRecovery({
      argv: initArgv(p),
      env: offlineEnv,
      dependencies: initDependencies(p),
    });

    assert.equal(result.anchorKeyCreated, false);
    assert.deepEqual(fs.readFileSync(p.anchorKey), original);
  });
});

test("initialize rejects malformed existing key before preparation action", async (t) => {
  await withTemp(t, async (dir) => {
    const p = initPaths(dir);
    fs.writeFileSync(p.source, "source");
    fs.writeFileSync(p.anchorKey, Buffer.alloc(31));
    let prepared = false;

    await assert.rejects(
      () => initializeGmailNewSourceRecovery({
        argv: initArgv(p),
        env: offlineEnv,
        dependencies: {
          createGmailLogicalSourceId: () => LOGICAL,
          prepareGmailNewSourceEnrollmentCandidateBase: async () => {
            prepared = true;
          },
        },
      }),
      { code: "anchor_key_invalid" },
    );
    assert.equal(prepared, false);
  });
});

test("preparation artifact contains no anchor-key bytes or credential canaries", async (t) => {
  await withTemp(t, async (dir) => {
    const p = initPaths(dir);
    fs.writeFileSync(p.source, "source");
    await initializeGmailNewSourceRecovery({
      argv: initArgv(p),
      env: offlineEnv,
      dependencies: initDependencies(p),
    });
    const text = fs.readFileSync(p.preparationOut, "utf8");
    assert.equal(text.includes(Buffer.alloc(32, 7).toString("hex")), false);
    for (const canary of PRIVACY_CANARIES) assert.equal(text.includes(canary), false);
  });
});

test("unsafe initialize parent environment fails before dependency actions", async (t) => {
  await withTemp(t, async (dir) => {
    const p = initPaths(dir);
    let actions = 0;
    const deps = {
      createGmailLogicalSourceId() { actions += 1; return LOGICAL; },
      async prepareGmailNewSourceEnrollmentCandidateBase() { actions += 1; },
    };
    for (const env of [
      { JARVIS_OPERATION_MODE: "read_only", JARVIS_ALLOW_NETWORK: "false" },
      { JARVIS_OPERATION_MODE: "halt", JARVIS_ALLOW_NETWORK: "true" },
      { ...offlineEnv, GMAIL_READONLY_REFRESH_TOKEN: "REFRESH_TOKEN_CANARY" },
      { ...offlineEnv, JARVIS_ALLOW_WRITES: "false" },
    ]) {
      await assert.rejects(() => initializeGmailNewSourceRecovery({
        argv: initArgv(p),
        env,
        dependencies: deps,
      }));
    }
    assert.equal(actions, 0);
  });
});

test("provider anchor binds explicit credential file to exact preparation tuple", async (t) => {
  await withProviderFixture(t, async (ctx) => {
    let proofInput = null;
    const result = await proveGmailLiveRecoveryProviderAnchor({
      argv: providerArgv(ctx),
      env: providerEnv,
      dependencies: providerDependencies({
        prove(input) {
          proofInput = input;
          return providerProof();
        },
      }),
    });

    assert.equal(proofInput.instanceId, INSTANCE);
    assert.equal(proofInput.logicalSourceId, LOGICAL);
    assert.equal(proofInput.connectionId, "new-connection");
    assert.equal(proofInput.anchorKey.length, 32);
    assert.equal(result.newSourceAccount, SOURCE);
    assert.equal(result.gmailContentApiCalled, false);

    const stored = JSON.parse(fs.readFileSync(ctx.anchorOut, "utf8"));
    assert.equal(stored.sourceAccount, SOURCE);
    assert.equal(stored.anchor.sourceAccount, SOURCE);
  });
});

test("provider sourceAccount mismatch fails before tokeninfo/provider proof", async (t) => {
  await withProviderFixture(t, async (ctx) => {
    let proofCalls = 0;
    await assert.rejects(
      () => proveGmailLiveRecoveryProviderAnchor({
        argv: providerArgv(ctx),
        env: providerEnv,
        dependencies: providerDependencies({
          sourceAccount: OTHER_SOURCE,
          prove() {
            proofCalls += 1;
            return providerProof();
          },
        }),
      }),
      { code: "source_account_mismatch" },
    );
    assert.equal(proofCalls, 0);
    assert.equal(fs.existsSync(ctx.anchorOut), false);
  });
});

test("provider proof stdout/artifact contain no raw subject token secret or key", async (t) => {
  await withProviderFixture(t, async (ctx) => {
    const result = await proveGmailLiveRecoveryProviderAnchor({
      argv: providerArgv(ctx),
      env: providerEnv,
      dependencies: providerDependencies(),
    });
    const serialized = JSON.stringify(result) + fs.readFileSync(ctx.anchorOut, "utf8");
    for (const canary of PRIVACY_CANARIES) assert.equal(serialized.includes(canary), false);
    assert.equal(serialized.includes("CLIENT_SECRET_CANARY"), false);
    assert.equal(serialized.includes("REFRESH_TOKEN_CANARY"), false);
  });
});

test("unsafe provider parent env fails before credential loader or proof action", async (t) => {
  await withProviderFixture(t, async (ctx) => {
    let actions = 0;
    const deps = providerDependencies({
      load() { actions += 1; return {}; },
      prove() { actions += 1; return providerProof(); },
    });
    await assert.rejects(() => proveGmailLiveRecoveryProviderAnchor({
      argv: providerArgv(ctx),
      env: { ...providerEnv, GMAIL_OAUTH_CLIENT_SECRET: "CLIENT_SECRET_CANARY" },
      dependencies: deps,
    }), { code: "provider_credentials_present" });
    assert.equal(actions, 0);
  });
});

test("finalize rejects tuple disagreement before Candidate or Publication actions", async (t) => {
  await withFinalizeFixture(t, async (ctx) => {
    const stage = stageEvidence();
    stage.sourceAccount = OTHER_SOURCE;
    fs.writeFileSync(ctx.stageEvidence, JSON.stringify(stage));
    let calls = 0;

    await assert.rejects(
      () => finalizeGmailNewSourceRecovery({
        argv: finalizeArgv(ctx),
        env: offlineEnv,
        nowUnix: () => 1_800_000_100,
        dependencies: {
          async buildGmailNewSourceEnrollmentCandidate() { calls += 1; },
          async prepareGmailNewSourceEnrollmentPublication() { calls += 1; },
        },
      }),
      { code: "recovery_tuple_mismatch" },
    );
    assert.equal(calls, 0);
  });
});

test("finalize creates Candidate and Publication artifacts without production mutation", async (t) => {
  await withFinalizeFixture(t, async (ctx) => {
    const before = fs.readFileSync(ctx.source);
    const calls = [];
    const result = await finalizeGmailNewSourceRecovery({
      argv: finalizeArgv(ctx),
      env: offlineEnv,
      nowUnix: () => 1_800_000_100,
      dependencies: finalizeDependencies(ctx, calls),
    });
    const after = fs.readFileSync(ctx.source);

    assert.deepEqual(after, before);
    assert.deepEqual(calls, ["candidate", "publication"]);
    assert.equal(fs.existsSync(ctx.candidateManifest), true);
    assert.equal(fs.existsSync(ctx.backup), true);
    assert.equal(fs.existsSync(ctx.installCandidate), true);
    assert.equal(fs.existsSync(ctx.publicationManifest), true);
    assert.equal(result.productionWorldStateMutated, false);
    assert.equal(result.ownershipAcquired, false);
    assert.equal(result.networkUsed, false);
    assert.equal(result.providerCalled, false);
  });
});

test("finalize requires explicit verified_promotable saved evidence", async (t) => {
  await withFinalizeFixture(t, async (ctx) => {
    const stage = stageEvidence();
    delete stage.gmailVerifierStatus;
    fs.writeFileSync(ctx.stageEvidence, JSON.stringify(stage));
    await assert.rejects(
      () => finalizeGmailNewSourceRecovery({
        argv: finalizeArgv(ctx),
        env: offlineEnv,
        dependencies: finalizeDependencies(ctx, []),
      }),
      { code: "stage_evidence_invalid" },
    );
  });
});

test("publish success order is owner barrier apply complete release verify", async (t) => {
  await withPublishFixture(t, async (ctx) => {
    const calls = [];
    const deps = publishDependencies(ctx, calls);
    const result = await publishGmailNewSourceRecovery({
      argv: ["--publication-manifest", ctx.manifest],
      env: offlineEnv,
      dependencies: deps,
    });
    assert.deepEqual(calls, ["base", "owner", "barrier", "apply", "complete", "release", "verify"]);
    assert.deepEqual(result.sequence, ["owner", "barrier", "apply", "complete", "release", "verify"]);
    assert.equal(result.backupRetained, true);
    assert.equal(result.originalArchiveRetained, true);
    assert.equal(result.ownerProofPersisted, false);
    assert.equal(result.ownerProofPrinted, false);
    assert.equal(result.retryAttempted, false);
    assert.equal(JSON.stringify(result).includes(OWNER_SECRET), false);
  });
});

test("publish never persists ownerProof secret", async (t) => {
  await withPublishFixture(t, async (ctx) => {
    await publishGmailNewSourceRecovery({
      argv: ["--publication-manifest", ctx.manifest],
      env: offlineEnv,
      dependencies: publishDependencies(ctx, []),
    });
    for (const file of fs.readdirSync(ctx.dir)) {
      const full = path.join(ctx.dir, file);
      if (fs.statSync(full).isFile()) {
        assert.equal(fs.readFileSync(full).toString("utf8").includes(OWNER_SECRET), false);
      }
    }
  });
});

test("safe pre-swap failure aborts/releases only after exact original base proof", async (t) => {
  await withPublishFixture(t, async (ctx) => {
    const calls = [];
    const deps = publishDependencies(ctx, calls, {
      execute() {
        calls.push("apply");
        const error = new Error("preflight failed");
        error.code = "publication_preflight_changed";
        throw error;
      },
    });
    await assert.rejects(
      () => publishGmailNewSourceRecovery({
        argv: ["--publication-manifest", ctx.manifest],
        env: offlineEnv,
        dependencies: deps,
      }),
      { code: "publication_preflight_changed" },
    );
    assert.deepEqual(calls, [
      "base", "owner", "barrier", "apply", "base-owned", "abort", "release-original",
    ]);
  });
});

test("pre-swap failure leaves recovery residue when original generation cannot be proven", async (t) => {
  await withPublishFixture(t, async (ctx) => {
    const calls = [];
    const deps = publishDependencies(ctx, calls, {
      execute() {
        calls.push("apply");
        throw Object.assign(new Error("preflight failed"), { code: "publication_apply_failed" });
      },
      verifyOwnedBase() {
        calls.push("base-owned");
        throw new Error("generation ambiguous");
      },
    });
    await assert.rejects(
      () => publishGmailNewSourceRecovery({
        argv: ["--publication-manifest", ctx.manifest],
        env: offlineEnv,
        dependencies: deps,
      }),
      { code: "recovery_required" },
    );
    assert.equal(calls.includes("abort"), false);
    assert.equal(calls.includes("release-original"), false);
  });
});

test("successor completion failure leaves residue and never aborts old generation", async (t) => {
  await withPublishFixture(t, async (ctx) => {
    const calls = [];
    let applyCalls = 0;
    const deps = publishDependencies(ctx, calls, {
      execute() {
        calls.push("apply");
        applyCalls += 1;
        return applyEvidence();
      },
      async complete() {
        calls.push("complete");
        throw new Error("synthetic completion ambiguity");
      },
    });
    await assert.rejects(
      () => publishGmailNewSourceRecovery({
        argv: ["--publication-manifest", ctx.manifest],
        env: offlineEnv,
        dependencies: deps,
      }),
      { code: "recovery_required" },
    );
    assert.equal(applyCalls, 1);
    assert.equal(calls.includes("abort"), false);
    assert.equal(calls.includes("release-original"), false);
    assert.equal(calls.includes("apply") && calls.lastIndexOf("apply") === calls.indexOf("apply"), true);
  });
});

test("release failure after successor completion is fail-closed without retry", async (t) => {
  await withPublishFixture(t, async (ctx) => {
    const calls = [];
    let applyCalls = 0;
    const deps = publishDependencies(ctx, calls, {
      execute() {
        calls.push("apply");
        applyCalls += 1;
        return applyEvidence();
      },
      async release() {
        calls.push("release");
        throw new Error("synthetic release failure");
      },
    });
    await assert.rejects(
      () => publishGmailNewSourceRecovery({
        argv: ["--publication-manifest", ctx.manifest],
        env: offlineEnv,
        dependencies: deps,
      }),
      { code: "recovery_required" },
    );
    assert.equal(applyCalls, 1);
    assert.equal(calls.includes("abort"), false);
  });
});

test("unsafe finalize and publish environments fail before dependencies", async (t) => {
  await withFinalizeFixture(t, async (finalCtx) => {
    let finalCalls = 0;
    await assert.rejects(() => finalizeGmailNewSourceRecovery({
      argv: finalizeArgv(finalCtx),
      env: { ...offlineEnv, JARVIS_ALLOW_EXTERNAL_WRITES: "false" },
      dependencies: {
        async buildGmailNewSourceEnrollmentCandidate() { finalCalls += 1; },
        async prepareGmailNewSourceEnrollmentPublication() { finalCalls += 1; },
      },
    }), { code: "external_write_flag_present" });
    assert.equal(finalCalls, 0);
  });

  await withPublishFixture(t, async (pubCtx) => {
    let pubCalls = 0;
    await assert.rejects(() => publishGmailNewSourceRecovery({
      argv: ["--publication-manifest", pubCtx.manifest],
      env: { ...offlineEnv, GMAIL_READONLY_ACCESS_TOKEN: "ACCESS_TOKEN_CANARY" },
      dependencies: new Proxy({}, {
        get() { pubCalls += 1; throw new Error("must not access dependencies"); },
      }),
    }), { code: "provider_credentials_present" });
    assert.equal(pubCalls, 0);
  });
});

test("all operator public outputs remain privacy bounded", async (t) => {
  await withPublishFixture(t, async (ctx) => {
    const result = await publishGmailNewSourceRecovery({
      argv: ["--publication-manifest", ctx.manifest],
      env: offlineEnv,
      dependencies: publishDependencies(ctx, []),
    });
    const text = JSON.stringify(result);
    for (const canary of PRIVACY_CANARIES) assert.equal(text.includes(canary), false);
  });
});

async function withTemp(t, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-live-recovery-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  await fn(dir);
}

function initPaths(dir) {
  return {
    source: path.join(dir, "source.sqlite"),
    stage: path.join(dir, "stage.sqlite"),
    stageManifest: path.join(dir, "stage.json"),
    preparationOut: path.join(dir, "preparation.json"),
    anchorKey: path.join(dir, "anchor.key"),
  };
}

function initArgv(p) {
  return [
    "--source", p.source,
    "--stage", p.stage,
    "--stage-manifest", p.stageManifest,
    "--preparation-out", p.preparationOut,
    "--anchor-key", p.anchorKey,
    "--new-source-account", SOURCE,
    "--instance-id", INSTANCE,
  ];
}

function initDependencies(p) {
  return {
    createGmailLogicalSourceId: () => LOGICAL,
    async prepareGmailNewSourceEnrollmentCandidateBase() {
      fs.writeFileSync(p.stage, "stage");
      fs.writeFileSync(p.stageManifest, "{}");
      return basePreparation();
    },
  };
}

function basePreparation() {
  return {
    version: "gmail-new-source-enrollment-base-v1",
    status: "fresh_stage_verified",
    instanceId: INSTANCE,
    newSourceAccount: SOURCE,
    sourceSequenceGaps: { observationEvent: 0, scopeCommit: 0 },
    sourceReplayDigest: "a".repeat(64),
    sourceDurableFingerprint: "b".repeat(64),
    sourceUnaffectedDigest: "c".repeat(64),
    newSourceFresh: true,
    preAcquisitionDurableRows: 0,
    providerStateInherited: false,
  };
}

async function withProviderFixture(t, fn) {
  await withTemp(t, async (dir) => {
    const preparation = path.join(dir, "preparation.json");
    const anchorKey = path.join(dir, "anchor.key");
    const envFile = path.join(dir, "gmail.env");
    const anchorOut = path.join(dir, "anchor.json");
    fs.writeFileSync(anchorKey, Buffer.alloc(32, 7));
    fs.writeFileSync(envFile, "placeholder");
    fs.writeFileSync(preparation, JSON.stringify(preparationArtifact(anchorKey)));
    await fn({ dir, preparation, anchorKey, envFile, anchorOut });
  });
}

function preparationArtifact(anchorKeyPath) {
  return {
    version: "gmail-live-recovery-preparation-v1",
    status: "prepared",
    logicalSourceId: LOGICAL,
    instanceId: INSTANCE,
    newSourceAccount: SOURCE,
    anchorKeyPathHash: hashPath(anchorKeyPath),
    preparation: basePreparation(),
  };
}

function providerArgv(ctx) {
  return [
    "--env", ctx.envFile,
    "--preparation", ctx.preparation,
    "--anchor-key", ctx.anchorKey,
    "--anchor-out", ctx.anchorOut,
  ];
}

function providerDependencies({
  sourceAccount = SOURCE,
  load = null,
  prove = null,
} = {}) {
  return {
    loadGmailReadonlyEnvFile: load || (() => ({
      GMAIL_READONLY_CONNECTION_ID: "new-connection",
      GMAIL_OAUTH_CLIENT_ID: "client-id-123456",
      GMAIL_OAUTH_CLIENT_SECRET: "CLIENT_SECRET_CANARY",
      GMAIL_READONLY_REFRESH_TOKEN: "REFRESH_TOKEN_CANARY",
    })),
    resolveGmailReadonlyConnectionId: () => "new-connection",
    deriveGmailCredentialSourceAccount: () => ({ sourceAccount }),
    proveGmailProviderIdentityAnchor: async (input) =>
      prove ? prove(input) : providerProof(),
  };
}

function providerProof() {
  return {
    version: "gmail-provider-identity-proof-v1",
    sourceAccount: SOURCE,
    providerIdentityVerified: true,
    clientVerified: true,
    scopeVerified: true,
    anchor: {
      version: "gmail-provider-identity-anchor-v1",
      proofMethodVersion: "google-oauth2-tokeninfo-post-bearer-v1",
      subjectDigest: "hmac-sha256:" + "a".repeat(64),
      anchorKeyId: "gmail-anchor-key." + "b".repeat(16),
      sourceAccount: SOURCE,
      clientBindingId: "sha256:" + "c".repeat(64),
      scopeSetId: "gmail-readonly-v1",
      verifiedAtUnix: 1_800_000_000,
      validUntilUnix: 1_800_003_600,
      attestationRef: "sha256:" + "d".repeat(64),
    },
  };
}

async function withFinalizeFixture(t, fn) {
  await withTemp(t, async (dir) => {
    const ctx = {
      dir,
      source: path.join(dir, "source.sqlite"),
      stage: path.join(dir, "stage.sqlite"),
      stageManifest: path.join(dir, "stage-manifest.json"),
      preparation: path.join(dir, "preparation.json"),
      stageEvidence: path.join(dir, "stage-evidence.json"),
      providerAnchor: path.join(dir, "provider-anchor.json"),
      candidateManifest: path.join(dir, "candidate.json"),
      backup: path.join(dir, "backup.sqlite"),
      installCandidate: path.join(dir, "install.sqlite"),
      publicationManifest: path.join(dir, "publication.json"),
    };
    fs.writeFileSync(ctx.source, "PRODUCTION_WORLD_STATE_CANARY");
    fs.writeFileSync(ctx.stage, "STAGE");
    fs.writeFileSync(ctx.stageManifest, "{}");
    const keyPath = path.join(dir, "not-read-anchor.key");
    fs.writeFileSync(ctx.preparation, JSON.stringify(preparationArtifact(keyPath)));
    fs.writeFileSync(ctx.stageEvidence, JSON.stringify(stageEvidence()));
    fs.writeFileSync(ctx.providerAnchor, JSON.stringify(providerProof()));
    await fn(ctx);
  });
}

function finalizeArgv(ctx) {
  return [
    "--source", ctx.source,
    "--stage", ctx.stage,
    "--stage-manifest", ctx.stageManifest,
    "--preparation", ctx.preparation,
    "--stage-evidence", ctx.stageEvidence,
    "--provider-anchor", ctx.providerAnchor,
    "--candidate-manifest", ctx.candidateManifest,
    "--backup", ctx.backup,
    "--install-candidate", ctx.installCandidate,
    "--publication-manifest", ctx.publicationManifest,
  ];
}

function finalizeDependencies(ctx, calls) {
  return {
    async buildGmailNewSourceEnrollmentCandidate(input) {
      calls.push("candidate");
      assert.equal(input.logicalSourceId, LOGICAL);
      assert.equal(input.newSourceAccount, SOURCE);
      assert.equal(input.gmailStageEvidence.gmailVerifierStatus, "verified_promotable");
      fs.writeFileSync(ctx.candidateManifest, "{}");
      return {
        candidateReplayDigest: "e".repeat(64),
        candidateDurableFingerprint: "f".repeat(64),
      };
    },
    async prepareGmailNewSourceEnrollmentPublication(input) {
      calls.push("publication");
      assert.equal(input.logicalSourceId, LOGICAL);
      assert.equal(input.bindingRevision, 1);
      fs.writeFileSync(ctx.backup, "backup");
      fs.writeFileSync(ctx.installCandidate, "install");
      fs.writeFileSync(ctx.publicationManifest, "{}");
      return {
        status: "publication_candidate_verified",
        candidateReverified: true,
        productionBackupCreated: true,
        installCandidateCreated: true,
      };
    },
  };
}

function stageEvidence() {
  return {
    version: "gmail-readonly-stage-operator-v1",
    status: "verified_stage_evidence",
    sourceAccount: SOURCE,
    lookbackDays: 7,
    inserted: 1,
    duplicates: 0,
    changed: 0,
    restored: 0,
    removed: 0,
    entityCount: 2,
    receiptCount: 1,
    healthCount: 1,
    healthState: "healthy",
    zeroMatchingMessages: false,
    scopeComplete: true,
    stageReplayDigest: "e".repeat(64),
    sourceWorldStateUnchanged: true,
    nonGmailStateUnchanged: true,
    stageReplayMatched: true,
    databaseIntegrity: "ok",
    schemaVersion: 3,
    activeLocks: 0,
    gmailVerifierStatus: "verified_promotable",
    checkpointPresent: true,
    checkpointValid: true,
    queryContractBound: true,
    bootstrapProvenancePresent: true,
    projectionStatus: "verified",
    projectionValid: true,
    replayEligible: true,
    verificationLineageValid: true,
    failureCodes: [],
    liveChildOperationMode: "read_only",
    liveChildNetworkEnabled: true,
    verifierChildOperationMode: "halt",
    verifierChildNetworkEnabled: false,
    credentialSource: "local_env_file",
    providerContentPersistedToStage: true,
    providerContentPersistedToProduction: false,
    providerContentReturnedToOperator: false,
    providerContentLogged: false,
    rawBodyPersisted: false,
    rawHtmlPersisted: false,
    rawHeadersPersisted: false,
    rawAddressesPersisted: false,
    urlsPersisted: false,
    attachmentsDownloaded: false,
    contentTrust: "untrusted",
    instructionAuthority: "none",
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    productionWorldStateWriteAuthorized: false,
    stagePromotionAuthorized: false,
    parentEnvironmentMutationAttempted: false,
    secretValuesPrinted: false,
    cliVersion: "gmail-readonly-stage-operator-cli-v1",
    queryContractRebootstrapApplied: false,
  };
}

async function withPublishFixture(t, fn) {
  await withTemp(t, async (dir) => {
    const ctx = {
      dir,
      manifest: path.join(dir, "publication.json"),
      source: path.join(dir, "production.sqlite"),
      backup: path.join(dir, "backup.sqlite"),
      archive: path.join(dir, "archive.sqlite"),
    };
    fs.writeFileSync(ctx.manifest, "{}");
    fs.writeFileSync(ctx.source, "source");
    fs.writeFileSync(ctx.backup, "backup");
    fs.writeFileSync(ctx.archive, "archive");
    await fn(ctx);
  });
}

function publishBase(ctx) {
  return {
    version: "gmail-new-source-enrollment-publication-v1",
    status: "verified_publication_base",
    sourcePath: ctx.source,
    logicalSourceId: LOGICAL,
    bindingRevision: 1,
    newSourceAccount: SOURCE,
    legacySourceAccount: null,
    sourceReplayDigest: "a".repeat(64),
    candidateReplayDigest: "b".repeat(64),
    publicationManifestPath: ctx.manifest,
    backupPath: ctx.backup,
    originalArchivePath: ctx.archive,
  };
}

function applyEvidence() {
  return {
    status: "verified_production_enrollment_state",
    logicalSourceId: LOGICAL,
    bindingRevision: 1,
    newSourceAccount: SOURCE,
    replayDigest: "b".repeat(64),
    callerMustCompletePublicationGeneration: true,
  };
}

function publishDependencies(ctx, calls, overrides = {}) {
  let baseCalls = 0;
  return {
    verifyGmailNewSourceEnrollmentPublicationBase(args) {
      baseCalls += 1;
      if (baseCalls === 1) {
        calls.push("base");
        return publishBase(ctx);
      }
      if (overrides.verifyOwnedBase) return overrides.verifyOwnedBase(args);
      calls.push("base-owned");
      return publishBase(ctx);
    },
    async acquireWorldStateOwnership() {
      calls.push("owner");
      return { ownerProof: { version: "world-state-owner-proof-v1", ownerId: "owner", secret: OWNER_SECRET } };
    },
    async establishWorldStatePublicationBarrier() {
      calls.push("barrier");
      return { barrierId: "barrier", state: "ready" };
    },
    executeGmailNewSourceEnrollmentPublication: overrides.execute || (() => {
      calls.push("apply");
      return applyEvidence();
    }),
    completeWorldStatePublication: overrides.complete || (async () => {
      calls.push("complete");
      return { completed: true, expectedReplayDigest: "b".repeat(64) };
    }),
    async abortWorldStatePublication() {
      calls.push("abort");
      return { aborted: true, expectedReplayDigest: "a".repeat(64) };
    },
    releaseWorldStateOwnership: overrides.release || (async ({ finalReplayDigest }) => {
      calls.push(finalReplayDigest === "a".repeat(64) ? "release-original" : "release");
      return { released: true, finalReplayDigest };
    }),
    verifyGmailNewSourceEnrollmentPublication() {
      calls.push("verify");
      return {
        status: "verified_production_enrollment_state",
        logicalSourceId: LOGICAL,
        bindingRevision: 1,
        newSourceAccount: SOURCE,
        replayDigest: "b".repeat(64),
      };
    },
  };
}

function hashPath(value) {
  return createHash("sha256").update(path.resolve(value), "utf8").digest("hex");
}
