import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { assertAcq2bOfflineBoundary } from "../academic/scheduled-acquisition-windows-task.js";

export const ACQ2B_WORKER_VERSION = "scheduled-acquisition-windows-worker-v1";
const REPLAY = "a".repeat(64);
const DURABLE = "b".repeat(64);
const UNIT = "calendar:grouped";
const MAX_HOLD_MS = 90_000;

export async function runAcq2bSyntheticWorker({
  argv = process.argv.slice(2),
  env = process.env,
  dependencies = null,
} = {}) {
  assertAcq2bOfflineBoundary(env);
  const args = parseWorkerArguments(argv);
  const root = args.fixtureRoot;
  if (!fs.existsSync(root)) fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  if (!fs.statSync(root).isDirectory()) fail("acq2b_fixture_invalid");
  const journalPath = path.join(root, "scheduler-journal.json");
  const now = Math.floor(Date.now() / 1000);
  const epoch = randomUUID();
  const runId = "acq2b-" + randomUUID();
  const deps = dependencies || await loadAcq2a();

  const descriptor = deps.scheduledAcquisitionUnitDescriptor(UNIT);
  const grant = deps.createScheduledAcquisitionGrant({
    installationId: "acq2b.synthetic.local",
    databaseIdentity: "acq2b.disposable.synthetic",
    accounts: {
      moodle: "synthetic.moodle",
      calendar: "synthetic.calendar",
      gmail: "gmail.000000000000000000000000",
    },
    admittedUnits: [UNIT],
    allowedOperationIds: [descriptor.operationId],
    allowedQueryIds: [descriptor.queryId],
    allowedDependencyIds: [...descriptor.dependencies],
    codeIdentity: "acq2b.synthetic.code.v1",
    configIdentity: "acq2b.synthetic.config.v1",
    policyIdentity: deps.SCHEDULED_ACQUISITION_POLICY_VERSION,
    refreshMode: "on_nonfresh",
    activeFromUnix: 1_600_000_000,
    expiresAtUnix: 4_000_000_000,
    paused: args.mode === "paused",
    revoked: false,
    unitBudgets: {
      [UNIT]: { attemptLimit: 100, httpAttemptLimit: 1, oauthAttemptLimit: 1, runtimeMsLimit: 100_000 },
    },
    rollingBudget: {
      windowSeconds: 86_400,
      attemptLimit: 100,
      httpAttemptLimit: 100,
      oauthAttemptLimit: 100,
      runtimeMsLimit: 10_000_000,
    },
    journalPolicy: { maxBytes: 1_048_576, maxRuns: 128, maxNoopReceipts: 32 },
  });

  if (!fs.existsSync(journalPath)) {
    try {
      deps.initializeScheduledAcquisitionReconciliationJournal({
        journalPath, grant, nowUnix: now - 1, runtimeEpoch: epoch,
      });
    } catch (e) {
      // Concurrent first-wake initialization must fail closed, never overwrite.
      if (!fs.existsSync(journalPath)) throw e;
    }
  }

  const plan = {
    version: "current-academic-acquisition-plan-v1",
    plan: {
      version: "supervised-academic-acquisition-plan-v1",
      sourceOrder: ["moodle", "calendar", "gmail"],
      sources: [
        { source: "moodle", decision: "skip", sourceKeys: [], scopes: [] },
        {
          source: "calendar",
          decision: args.mode === "fresh" || args.mode === "paused" ? "skip" : "refresh",
          sourceKeys: args.mode === "fresh" || args.mode === "paused" ? [] : ["registry", "occurrences"],
          scopes: args.mode === "fresh" || args.mode === "paused" ? [] : ["calendar_registry", "calendar_occurrences"],
        },
        { source: "gmail", decision: "skip", sourceKeys: [], scopes: [] },
      ],
    },
    initialReplayDigest: REPLAY,
    initialDurableFingerprint: DURABLE,
    evidence: { evaluatedAtUnix: now, syntheticFixture: true, providerContentUsedAsAuthority: false },
  };
  const initialStateBinding = { replayDigest: REPLAY, durableFingerprint: DURABLE };
  const reconciled = deps.reconcileScheduledAcquisitionTick({
    journalPath,
    candidatePlan: plan,
    grant,
    schedulerRunId: runId,
    runtimeIdentity: "acq2b.synthetic.runtime",
    runtimeEpoch: epoch,
    installationId: grant.installationId,
    databaseIdentity: grant.databaseIdentity,
    accounts: grant.accounts,
    codeIdentity: grant.codeIdentity,
    configIdentity: grant.configIdentity,
    policyIdentity: grant.policyIdentity,
    initialStateBinding,
    worldStateSafety: {
      version: "scheduled-acquisition-world-state-safety-v1",
      integrityOk: true,
      replayMatched: true,
      replayDigest: REPLAY,
      durableFingerprint: DURABLE,
      ownerPresent: false,
      publicationPresent: false,
      writeLeasePresent: false,
      recoveryRequired: false,
    },
    wallNowUnix: now,
    monotonicNowMs: performance.now(),
    priorLiveness: null,
    globalStop: false,
    wake: { kind: "scheduled", missedTickCount: args.missedTickCount },
  });

  let execution = null;
  if (reconciled.status === "admitted") {
    execution = await deps.runScheduledAcquisitionOneCycle({
      reconciliation: reconciled,
      grant,
      journalPath,
      runtimeIdentity: "acq2b.synthetic.runtime",
      installationId: grant.installationId,
      databaseIdentity: grant.databaseIdentity,
      accounts: grant.accounts,
      initialStateBinding,
      policyIdentity: grant.policyIdentity,
      wallNowUnix: now,
      monotonicNowMs: performance.now(),
      executeSyntheticCycle: async (contract) => {
        if (args.holdMs > 0) await new Promise(resolve => setTimeout(resolve, args.holdMs));
        const finalStateBinding = {
          replayDigest: createHash("sha256").update("replay:" + runId).digest("hex"),
          durableFingerprint: createHash("sha256").update("durable:" + runId).digest("hex"),
        };
        return {
          status: "completed",
          failureCategory: null,
          finalStateBinding,
          successorProof: deps.verifyScheduledAcquisitionSyntheticSuccessor({
            executionContract: contract,
            suppliedFinalStateBinding: finalStateBinding,
            observedFinalStateBinding: finalStateBinding,
          }),
          retryNotBeforeUnix: null,
          artifactRefs: [],
          providerCalls: 0,
          oauthCalls: 0,
          providerWriteAttempted: false,
          externalWriteAttempted: false,
          modelExecutionAttempted: false,
          notificationAttempted: false,
          semanticEmailAttempted: false,
        };
      },
    });
  }
  const receipt = Object.freeze({
    version: ACQ2B_WORKER_VERSION,
    runId,
    mode: args.mode,
    status: execution?.status || reconciled.status,
    schedulerStatus: reconciled.status,
    executorCalls: execution?.executorCalls || 0,
    missedTickCountObserved: args.missedTickCount,
    missedRunsReplayed: 0,
    providerCalls: 0,
    oauthCalls: 0,
    productionWorldStateMutated: false,
    notificationAuthorized: false,
    modelAuthorized: false,
    semanticGmailAuthorized: false,
  });
  fs.writeFileSync(path.join(root, "receipt-" + runId + ".json"),
    JSON.stringify(receipt) + "\n", { encoding: "utf8", flag: "wx", mode: 0o600 });
  return receipt;
}

async function loadAcq2a() {
  const [grant, reconciliation, runner] = await Promise.all([
    import("../academic/scheduled-acquisition-grant.js"),
    import("../academic/scheduled-acquisition-reconciliation.js"),
    import("../academic/scheduled-acquisition-runner.js"),
  ]);
  return { ...grant, ...reconciliation, ...runner };
}

function parseWorkerArguments(argv) {
  const values = new Map();
  const allowed = new Set(["--mode", "--fixture-root", "--hold-ms", "--missed-ticks"]);
  if (!Array.isArray(argv) || argv.length % 2 !== 0 || argv.length > 8) fail("acq2b_worker_args_invalid");
  for (let i=0;i<argv.length;i+=2) {
    if (!allowed.has(argv[i]) || values.has(argv[i])) fail("acq2b_worker_args_invalid");
    values.set(argv[i], argv[i+1]);
  }
  const mode = values.get("--mode") || "fresh";
  if (!["fresh","due","paused"].includes(mode)) fail("acq2b_worker_args_invalid");
  const holdMs = parseBounded(values.get("--hold-ms") || "0",0,MAX_HOLD_MS);
  const missedTickCount = parseBounded(values.get("--missed-ticks") || "0",0,1_000_000_000);
  const fixtureRoot = values.get("--fixture-root") || path.join(os.tmpdir(),"jarvis-acq2b-default");
  if (!path.isAbsolute(fixtureRoot) || fixtureRoot.length > 4096) fail("acq2b_fixture_invalid");
  const resolved = path.resolve(fixtureRoot), base = path.resolve(os.tmpdir());
  const rel = path.relative(base, resolved);
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)
    || !path.basename(resolved).startsWith("jarvis-acq2b-")) fail("acq2b_fixture_invalid");
  return Object.freeze({ mode, holdMs, missedTickCount, fixtureRoot: resolved });
}
function parseBounded(s,min,max){if(!/^(0|[1-9][0-9]{0,10})$/.test(s||""))fail("acq2b_worker_args_invalid");const n=Number(s);if(!Number.isSafeInteger(n)||n<min||n>max)fail("acq2b_worker_args_invalid");return n;}
function fail(code){const e=new Error(code);e.code=code;throw e;}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runAcq2bSyntheticWorker().then(result => {
    process.stdout.write(JSON.stringify(result)+"\n");
  }, error => {
    process.stderr.write(JSON.stringify({version:ACQ2B_WORKER_VERSION,status:"failed",errorCode: /^[a-z0-9_-]{1,80}$/.test(error?.code||"")?error.code:"acq2b_worker_failed"})+"\n");
    process.exitCode=1;
  });
}
