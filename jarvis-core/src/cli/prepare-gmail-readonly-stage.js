import path from "node:path";

const VERSION = "gmail-readonly-stage-preflight-v2";
const PROVIDER_CREDENTIAL_NAMES = [
  "GMAIL_READONLY_ACCESS_TOKEN",
  "GMAIL_ACCESS_TOKEN",
  "GMAIL_OAUTH_CLIENT_ID",
  "GMAIL_OAUTH_CLIENT_SECRET",
  "GMAIL_READONLY_REFRESH_TOKEN",
  "GMAIL_REFRESH_TOKEN",
  "GOOGLE_GMAIL_ACCESS_TOKEN",
  "GOOGLE_GMAIL_REFRESH_TOKEN",
];
const WRITE_AUTHORITY_NAMES = [
  "JARVIS_EXTERNAL_WRITE_AUTHORIZED",
  "JARVIS_ALLOW_WRITES",
  "JARVIS_ALLOW_EXTERNAL_WRITES",
];

class GmailStagePreflightError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "GmailStagePreflightError";
    this.code = code;
  }
}

try {
  assertExecutionBoundary(process.env);
  const args = parseArgs(process.argv.slice(2));
  const [{ createVerifiedSnapshot }, { verifyReplay }] = await Promise.all([
    import("../backup.js"),
    import("../replay.js"),
  ]);

  // Do not run the legacy replay verifier directly against the historical source DB here:
  // verifyReplay() opens its target as a writable SQLite connection for rebuild compatibility.
  // Instead, create an exact SQLite backup from a physically read-only source handle and
  // prove replay against that disposable snapshot. This keeps the historical source outside
  // every writable verification path while preserving the same logical snapshot evidence.
  const snapshot = await createVerifiedSnapshot({
    sourcePath: args.sourcePath,
    targetPath: args.targetPath,
    replace: false,
  });

  const stageReplay = verifyReplay(args.targetPath);
  if (stageReplay.matched !== true) {
    throw new GmailStagePreflightError("Staged World State replay did not match", "stage_replay_mismatch");
  }

  process.stdout.write(`${JSON.stringify({
    version: VERSION,
    status: "staged_snapshot_verified",
    operationMode: "halt",
    allowNetwork: false,
    networkUsed: false,
    providerClientInstantiated: false,
    credentialsLoaded: false,
    providerContentRead: false,
    providerContentPersisted: false,
    externalWriteAuthorized: false,
    sourceDatabaseOpenedReadOnly: true,
    snapshotCreated: true,
    snapshotStructuralEquivalent: true,
    sourceReplayEvidence: "verified_sqlite_snapshot",
    stageReplayMatched: true,
    replayDigestSelfConsistent: stageReplay.expectedDigest === stageReplay.actualDigest,
    schemaVersion: snapshot.snapshot.schemaVersion,
    structuralCounts: {
      runs: snapshot.snapshot.runs,
      events: snapshot.snapshot.events,
      checkpoints: snapshot.snapshot.checkpoints,
      currentEntities: snapshot.snapshot.currentEntities,
      projectionScopes: snapshot.snapshot.projectionScopes,
      scopeCommits: snapshot.snapshot.scopeCommits,
      scopeCommitMembers: snapshot.snapshot.scopeCommitMembers,
      staleProjectionScopes: snapshot.snapshot.staleProjectionScopes,
      activeLocks: snapshot.snapshot.activeLocks,
    },
  })}\n`);
} catch (error) {
  process.stderr.write(`${JSON.stringify({
    version: VERSION,
    status: "stage_preflight_failed",
    errorCode: safeErrorCode(error),
    networkUsed: false,
    providerClientInstantiated: false,
    credentialsLoaded: false,
    providerContentRead: false,
    providerContentPersisted: false,
    externalWriteAuthorized: false,
  })}\n`);
  process.exitCode = 1;
}

function assertExecutionBoundary(env) {
  if (env.JARVIS_OPERATION_MODE !== "halt") {
    throw new GmailStagePreflightError("Stage preflight requires halt mode", "unsafe_operation_mode");
  }
  if (env.JARVIS_ALLOW_NETWORK !== "false") {
    throw new GmailStagePreflightError("Stage preflight requires disabled networking", "network_not_disabled");
  }
  if (PROVIDER_CREDENTIAL_NAMES.some((name) => hasValue(env[name]))) {
    throw new GmailStagePreflightError("Provider credentials are forbidden", "provider_credentials_present");
  }
  if (WRITE_AUTHORITY_NAMES.some((name) => hasTruthyValue(env[name]))) {
    throw new GmailStagePreflightError("Write authority is forbidden", "external_write_authorized");
  }
}

function parseArgs(args) {
  let sourcePath = null;
  let targetPath = null;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--source" && sourcePath === null) sourcePath = args[++index] || null;
    else if (arg === "--target" && targetPath === null) targetPath = args[++index] || null;
    else throw new GmailStagePreflightError("Unknown or duplicate stage argument", "invalid_stage_argument");
  }
  if (!sourcePath || !targetPath) {
    throw new GmailStagePreflightError("Both --source and --target are required", "invalid_stage_argument");
  }
  if (!path.isAbsolute(sourcePath) || !path.isAbsolute(targetPath)
    || sourcePath.length > 4_096 || targetPath.length > 4_096) {
    throw new GmailStagePreflightError("Stage paths must be bounded absolute paths", "invalid_stage_path");
  }
  if (samePath(sourcePath, targetPath)) {
    throw new GmailStagePreflightError("Stage target must differ from source", "stage_path_collision");
  }
  return { sourcePath, targetPath };
}

function safeErrorCode(error) {
  const allowed = new Set([
    "external_write_authorized",
    "invalid_stage_argument",
    "invalid_stage_path",
    "network_not_disabled",
    "provider_credentials_present",
    "stage_path_collision",
    "stage_replay_mismatch",
    "unsafe_operation_mode",
  ]);
  return allowed.has(error?.code) ? error.code : "gmail_stage_preflight_error";
}

function samePath(left, right) {
  const a = path.resolve(left);
  const b = path.resolve(right);
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function hasValue(value) {
  return typeof value === "string" && value.length > 0;
}

function hasTruthyValue(value) {
  return hasValue(value) && !["0", "false", "no", "off"].includes(value.trim().toLowerCase());
}
