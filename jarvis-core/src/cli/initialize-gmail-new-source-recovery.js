import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

const VERSION = "gmail-live-recovery-initialize-v1";
const PREPARATION_ARTIFACT_VERSION = "gmail-live-recovery-preparation-v1";
const SOURCE_ACCOUNT = /^gmail\.[a-f0-9]{24}$/;
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const CREDENTIAL_ENV_NAMES = Object.freeze([
  "GMAIL_READONLY_ACCESS_TOKEN",
  "GMAIL_ACCESS_TOKEN",
  "GMAIL_OAUTH_CLIENT_ID",
  "GMAIL_OAUTH_CLIENT_SECRET",
  "GMAIL_READONLY_REFRESH_TOKEN",
  "GMAIL_REFRESH_TOKEN",
  "GOOGLE_GMAIL_ACCESS_TOKEN",
  "GOOGLE_GMAIL_REFRESH_TOKEN",
]);
const WRITE_FLAG_NAMES = Object.freeze([
  "JARVIS_EXTERNAL_WRITE_AUTHORIZED",
  "JARVIS_ALLOW_WRITES",
  "JARVIS_ALLOW_EXTERNAL_WRITES",
]);

export async function initializeGmailNewSourceRecovery({
  argv = process.argv.slice(2),
  env = process.env,
  dependencies = null,
} = {}) {
  assertOfflineParentBoundary(env);
  const args = parseArgs(argv);
  assertAbsent(args.stagePath, "stage");
  assertAbsent(args.stageManifestPath, "stage-manifest");
  assertAbsent(args.preparationOut, "preparation-out");
  assertKeyOutsideRepository(args.anchorKeyPath);

  const key = ensureAnchorKey(args.anchorKeyPath);
  const deps = dependencies || await loadDependencies();
  const logicalSourceId = deps.createGmailLogicalSourceId();
  const preparation = await deps.prepareGmailNewSourceEnrollmentCandidateBase({
    sourcePath: args.sourcePath,
    stagePath: args.stagePath,
    stageManifestPath: args.stageManifestPath,
    instanceId: args.instanceId,
    newSourceAccount: args.newSourceAccount,
  });

  const artifact = Object.freeze({
    version: PREPARATION_ARTIFACT_VERSION,
    status: "prepared",
    logicalSourceId,
    instanceId: args.instanceId,
    newSourceAccount: args.newSourceAccount,
    anchorKeyPathHash: hashPath(args.anchorKeyPath),
    preparation,
  });
  writeExclusiveJson(args.preparationOut, artifact);

  return Object.freeze({
    version: VERSION,
    status: "initialized",
    logicalSourceId,
    instanceId: args.instanceId,
    newSourceAccount: args.newSourceAccount,
    bindingRevision: 1,
    anchorKeyCreated: key.created,
    preparationWritten: true,
    providerStateInherited: false,
    networkUsed: false,
    providerCalled: false,
    productionWorldStateMutated: false,
    secretValuesPrinted: false,
  });
}

async function loadDependencies() {
  const [registry, candidate] = await Promise.all([
    import("../academic/gmail-source-identity-registry.js"),
    import("../academic/gmail-new-source-enrollment-candidate.js"),
  ]);
  return Object.freeze({
    createGmailLogicalSourceId: registry.createGmailLogicalSourceId,
    prepareGmailNewSourceEnrollmentCandidateBase:
      candidate.prepareGmailNewSourceEnrollmentCandidateBase,
  });
}

function ensureAnchorKey(filePath) {
  if (fs.existsSync(filePath)) {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size !== 32) {
      throw failure("anchor_key_invalid", "Existing provider-anchor key must be a regular 32-byte file");
    }
    const key = fs.readFileSync(filePath);
    if (key.length !== 32) {
      throw failure("anchor_key_invalid", "Existing provider-anchor key must be exactly 32 bytes");
    }
    return Object.freeze({ created: false });
  }

  const key = randomBytes(32);
  let fd;
  try {
    fd = fs.openSync(filePath, "wx", 0o600);
    fs.writeFileSync(fd, key);
  } catch (cause) {
    throw failure("anchor_key_create_failed", "Could not create provider-anchor key", cause);
  } finally {
    try { if (fd !== undefined) fs.closeSync(fd); } catch {}
    key.fill(0);
  }

  const stat = fs.statSync(filePath);
  if (!stat.isFile() || stat.size !== 32) {
    throw failure("anchor_key_create_failed", "Created provider-anchor key failed size verification");
  }
  return Object.freeze({ created: true });
}

function parseArgs(argv) {
  const values = new Map();
  const allowed = new Set([
    "--source",
    "--stage",
    "--stage-manifest",
    "--preparation-out",
    "--anchor-key",
    "--new-source-account",
    "--instance-id",
  ]);
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!allowed.has(key) || values.has(key)) {
      throw failure("invalid_argument", "Unknown or duplicate recovery initialization argument");
    }
    const value = argv[++index];
    if (!value) throw failure("invalid_argument", "Recovery initialization argument is missing a value");
    values.set(key, value);
  }
  for (const key of allowed) {
    if (!values.has(key)) throw failure("invalid_argument", "Required recovery initialization argument is missing");
  }

  const sourcePath = absolute(values.get("--source"), "source");
  const stagePath = absolute(values.get("--stage"), "stage");
  const stageManifestPath = absolute(values.get("--stage-manifest"), "stage-manifest");
  const preparationOut = absolute(values.get("--preparation-out"), "preparation-out");
  const anchorKeyPath = absolute(values.get("--anchor-key"), "anchor-key");
  const newSourceAccount = values.get("--new-source-account");
  const instanceId = values.get("--instance-id");

  if (!SOURCE_ACCOUNT.test(newSourceAccount || "")) {
    throw failure("invalid_argument", "New Gmail sourceAccount is invalid");
  }
  if (!INSTANCE_ID.test(instanceId || "")) {
    throw failure("invalid_argument", "Jarvis instance id is invalid");
  }

  const paths = [sourcePath, stagePath, stageManifestPath, preparationOut, anchorKeyPath];
  if (new Set(paths.map(pathKey)).size !== paths.length) {
    throw failure("invalid_argument", "Recovery initialization paths must be distinct");
  }

  return Object.freeze({
    sourcePath,
    stagePath,
    stageManifestPath,
    preparationOut,
    anchorKeyPath,
    newSourceAccount,
    instanceId,
  });
}

function assertOfflineParentBoundary(env) {
  if (env.JARVIS_OPERATION_MODE !== "halt") {
    throw failure("unsafe_operation_mode", "Recovery initialization requires halt mode");
  }
  if (env.JARVIS_ALLOW_NETWORK !== "false") {
    throw failure("network_not_disabled", "Recovery initialization requires disabled networking");
  }
  if (CREDENTIAL_ENV_NAMES.some((name) => hasValue(env[name]))) {
    throw failure("provider_credentials_present", "Provider credentials are forbidden in recovery parent environment");
  }
  if (WRITE_FLAG_NAMES.some((name) => Object.hasOwn(env, name))) {
    throw failure("external_write_flag_present", "External write flags must be absent");
  }
}

function assertKeyOutsideRepository(keyPath) {
  const repoRoot = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)));
  const relative = path.relative(repoRoot, keyPath);
  if (relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative))) {
    throw failure("anchor_key_path_invalid", "Provider-anchor key must be stored outside the repository");
  }
}

function writeExclusiveJson(filePath, value) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2) + "\n", {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
  } catch (cause) {
    throw failure("preparation_write_failed", "Could not write recovery preparation artifact", cause);
  }
}

function assertAbsent(filePath, name) {
  if (fs.existsSync(filePath)) {
    throw failure("output_exists", "Recovery " + name + " output already exists");
  }
}

function absolute(value, name) {
  if (typeof value !== "string" || value.length < 1 || value.length > 4096 || !path.isAbsolute(value)) {
    throw failure("invalid_argument", name + " must be a bounded absolute path");
  }
  return path.resolve(value);
}

function hashPath(value) {
  return createHash("sha256").update(path.resolve(value), "utf8").digest("hex");
}

function pathKey(value) {
  const resolved = path.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function hasValue(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function failure(code, message, cause = undefined) {
  const error = new Error(message, cause === undefined ? undefined : { cause });
  error.name = "GmailLiveRecoveryOperatorError";
  error.code = code;
  return error;
}

function safeCode(error) {
  return typeof error?.code === "string" && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(error.code)
    ? error.code
    : "gmail_live_recovery_initialize_failed";
}

export function isMainModule(metaUrl, argvPath) {
  return Boolean(argvPath && metaUrl === pathToFileURL(argvPath).href);
}

if (isMainModule(import.meta.url, process.argv[1])) {
  try {
    const result = await initializeGmailNewSourceRecovery();
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(JSON.stringify({
      version: VERSION,
      status: "initialization_failed",
      errorCode: safeCode(error),
      ownerProofPersisted: false,
      secretValuesPrinted: false,
      providerCalled: false,
      productionWorldStateMutated: false,
    }) + "\n");
    process.exitCode = 1;
  }
}
