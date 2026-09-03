import { buildLocalAcademicReadModel } from "../academic/local-read-model.js";
import { buildAcademicShadowEvidence } from "../academic/shadow-evidence.js";
import { ConfigurationError, loadConfig } from "../config.js";
import { verifyReplay } from "../replay.js";
import { openStore } from "../store.js";

const STABILITY_COUNTERS = Object.freeze([
  "schemaVersion",
  "runs",
  "events",
  "checkpoints",
  "currentEntities",
  "projectionScopes",
  "scopeCommits",
  "staleProjectionScopes",
  "activeLocks",
]);

let store;
try {
  const config = loadConfig();
  if (config.operationMode !== "halt" || config.allowNetwork !== false) {
    throw new ConfigurationError("Shadow evidence snapshot requires JARVIS_OPERATION_MODE=halt and JARVIS_ALLOW_NETWORK=false");
  }

  const account = new URL(config.moodleBaseUrl).host;
  const nowUnix = Math.floor(Date.now() / 1000);
  const horizonDays = parseHorizon(process.argv.slice(2));

  store = openStore(config.dbPath);
  const databaseBefore = store.getStatus();
  if (databaseBefore.activeLocks !== 0) {
    throw new ConfigurationError("Shadow evidence snapshot requires zero active ingestion locks");
  }
  const model = buildLocalAcademicReadModel({
    store,
    account,
    nowUnix,
    horizonDays,
  });
  store.close();
  store = null;

  const replay = verifyReplay(config.dbPath);

  store = openStore(config.dbPath);
  const databaseAfter = store.getStatus();
  assertStableDatabase(databaseBefore, databaseAfter);
  store.close();
  store = null;

  const evidence = buildAcademicShadowEvidence({
    generatedAtUnix: nowUnix,
    plan: model.shadowPlan,
    brief: model.brief,
    replay,
    database: databaseAfter,
  });

  process.stdout.write(`${JSON.stringify({
    instanceId: config.instanceId,
    operationMode: config.operationMode,
    networkUsed: false,
    generatedAt: iso(evidence.generatedAtUnix),
    version: evidence.version,
    semanticFingerprint: evidence.semanticFingerprint,
    evidenceFingerprint: evidence.evidenceFingerprint,
    worldStateDigest: evidence.worldStateDigest,
    replayMatched: evidence.replayMatched,
    semantic: evidence.semantic,
    audit: evidence.audit,
  }, null, 2)}\n`);

  if (!evidence.replayMatched) process.exitCode = 2;
} catch (error) {
  process.stderr.write(`${JSON.stringify({
    level: "error",
    event: "jarvis_shadow_evidence_failed",
    error_code: error.code || "internal_error",
    message: error.message,
  })}\n`);
  process.exitCode = 1;
} finally {
  store?.close();
}

function assertStableDatabase(before, after) {
  for (const key of STABILITY_COUNTERS) {
    if (before?.[key] !== after?.[key]) {
      throw new ConfigurationError(`World State changed during shadow evidence snapshot: ${key}`);
    }
  }
  if (after?.activeLocks !== 0) {
    throw new ConfigurationError("Shadow evidence snapshot observed an active ingestion lock after replay verification");
  }
}

function parseHorizon(args) {
  if (args.length === 0) return 14;
  if (args.length > 1) throw new RangeError("Shadow evidence accepts at most one horizon argument");
  const parsed = Number(args[0]);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 90) {
    throw new RangeError("Shadow evidence horizon must be an integer between 1 and 90 days");
  }
  return parsed;
}

function iso(unix) {
  return Number.isInteger(unix) && unix >= 0 ? new Date(unix * 1000).toISOString() : null;
}
