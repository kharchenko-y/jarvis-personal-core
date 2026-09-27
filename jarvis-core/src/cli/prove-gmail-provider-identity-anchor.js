import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";

const VERSION = "gmail-live-recovery-provider-anchor-v1";
const PREPARATION_VERSION = "gmail-live-recovery-preparation-v1";
const LOGICAL_SOURCE_ID = /^gsrc\.[a-f0-9]{32}$/;
const SOURCE_ACCOUNT = /^gmail\.[a-f0-9]{24}$/;
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SHA256 = /^[a-f0-9]{64}$/;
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
const PREPARATION_KEYS = Object.freeze([
  "version",
  "status",
  "logicalSourceId",
  "instanceId",
  "newSourceAccount",
  "anchorKeyPathHash",
  "preparation",
]);

export async function proveGmailLiveRecoveryProviderAnchor({
  argv = process.argv.slice(2),
  env = process.env,
  dependencies = null,
} = {}) {
  assertProviderProofBoundary(env);
  const args = parseArgs(argv);
  assertRegularFile(args.envFile, "credential env");
  assertRegularFile(args.preparationPath, "preparation");
  assertRegularFile(args.anchorKeyPath, "anchor key");
  assertAbsent(args.anchorOut, "anchor output");

  const preparation = readPreparation(args.preparationPath);
  if (preparation.anchorKeyPathHash !== hashPath(args.anchorKeyPath)) {
    throw failure("anchor_key_path_mismatch", "Provider-anchor key path does not match preparation");
  }

  const anchorKey = fs.readFileSync(args.anchorKeyPath);
  if (anchorKey.length !== 32) {
    throw failure("anchor_key_invalid", "Provider-anchor key must be exactly 32 bytes");
  }

  let credentialEnv;
  try {
    const deps = dependencies || await loadDependencies();
    credentialEnv = deps.loadGmailReadonlyEnvFile(args.envFile);
    const connectionId = deps.resolveGmailReadonlyConnectionId(credentialEnv);
    const binding = deps.deriveGmailCredentialSourceAccount({
      connectionId,
      clientId: credentialEnv.GMAIL_OAUTH_CLIENT_ID,
      refreshToken: credentialEnv.GMAIL_READONLY_REFRESH_TOKEN,
    });
    if (binding.sourceAccount !== preparation.newSourceAccount) {
      throw failure("source_account_mismatch", "Credential sourceAccount does not match recovery preparation");
    }

    const proof = await deps.proveGmailProviderIdentityAnchor({
      connectionId,
      clientId: credentialEnv.GMAIL_OAUTH_CLIENT_ID,
      clientSecret: credentialEnv.GMAIL_OAUTH_CLIENT_SECRET,
      refreshToken: credentialEnv.GMAIL_READONLY_REFRESH_TOKEN,
      instanceId: preparation.instanceId,
      logicalSourceId: preparation.logicalSourceId,
      anchorKey,
    });

    if (!proof
      || proof.version !== "gmail-provider-identity-proof-v1"
      || proof.sourceAccount !== preparation.newSourceAccount
      || proof.providerIdentityVerified !== true
      || proof.clientVerified !== true
      || proof.scopeVerified !== true
      || proof.anchor?.sourceAccount !== preparation.newSourceAccount) {
      throw failure("provider_anchor_invalid", "Provider identity proof does not match recovery tuple");
    }

    writeExclusiveJson(args.anchorOut, proof);

    return Object.freeze({
      version: VERSION,
      status: "provider_identity_proven",
      logicalSourceId: preparation.logicalSourceId,
      instanceId: preparation.instanceId,
      newSourceAccount: preparation.newSourceAccount,
      bindingRevision: 1,
      providerIdentityVerified: true,
      clientVerified: true,
      scopeVerified: true,
      attestationRef: proof.anchor.attestationRef,
      anchorKeyId: proof.anchor.anchorKeyId,
      gmailContentApiCalled: false,
      secretValuesPrinted: false,
    });
  } finally {
    anchorKey.fill(0);
  }
}

async function loadDependencies() {
  const [runtime, binding, provider] = await Promise.all([
    import("../connectors/gmail-readonly-runtime.js"),
    import("../academic/gmail-credential-source-binding.js"),
    import("../academic/gmail-provider-identity-anchor.js"),
  ]);
  return Object.freeze({
    loadGmailReadonlyEnvFile: runtime.loadGmailReadonlyEnvFile,
    resolveGmailReadonlyConnectionId: runtime.resolveGmailReadonlyConnectionId,
    deriveGmailCredentialSourceAccount: binding.deriveGmailCredentialSourceAccount,
    proveGmailProviderIdentityAnchor: provider.proveGmailProviderIdentityAnchor,
  });
}

function parseArgs(argv) {
  const allowed = new Set(["--env", "--preparation", "--anchor-key", "--anchor-out"]);
  const values = new Map();
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!allowed.has(key) || values.has(key)) {
      throw failure("invalid_argument", "Unknown or duplicate provider-anchor argument");
    }
    const value = argv[++index];
    if (!value) throw failure("invalid_argument", "Provider-anchor argument is missing a value");
    values.set(key, value);
  }
  for (const key of allowed) {
    if (!values.has(key)) throw failure("invalid_argument", "Required provider-anchor argument is missing");
  }
  const envFile = absolute(values.get("--env"), "env");
  const preparationPath = absolute(values.get("--preparation"), "preparation");
  const anchorKeyPath = absolute(values.get("--anchor-key"), "anchor-key");
  const anchorOut = absolute(values.get("--anchor-out"), "anchor-out");
  if (new Set([envFile, preparationPath, anchorKeyPath, anchorOut].map(pathKey)).size !== 4) {
    throw failure("invalid_argument", "Provider-anchor paths must be distinct");
  }
  return Object.freeze({ envFile, preparationPath, anchorKeyPath, anchorOut });
}

function readPreparation(filePath) {
  const value = readJson(filePath, "preparation_invalid");
  if (!hasExactKeys(value, PREPARATION_KEYS)
    || value.version !== PREPARATION_VERSION
    || value.status !== "prepared"
    || !LOGICAL_SOURCE_ID.test(value.logicalSourceId || "")
    || !INSTANCE_ID.test(value.instanceId || "")
    || !SOURCE_ACCOUNT.test(value.newSourceAccount || "")
    || !SHA256.test(value.anchorKeyPathHash || "")
    || !value.preparation
    || typeof value.preparation !== "object"
    || value.preparation.instanceId !== value.instanceId
    || value.preparation.newSourceAccount !== value.newSourceAccount) {
    throw failure("preparation_invalid", "Recovery preparation artifact is invalid");
  }
  return Object.freeze(value);
}

function assertProviderProofBoundary(env) {
  if (env.JARVIS_OPERATION_MODE !== "read_only") {
    throw failure("unsafe_operation_mode", "Provider identity proof requires read_only mode");
  }
  if (env.JARVIS_ALLOW_NETWORK !== "true") {
    throw failure("network_not_enabled", "Provider identity proof requires enabled networking");
  }
  if (CREDENTIAL_ENV_NAMES.some((name) => hasValue(env[name]))) {
    throw failure("provider_credentials_present", "Provider credentials must come only from explicit --env file");
  }
  if (WRITE_FLAG_NAMES.some((name) => Object.hasOwn(env, name))) {
    throw failure("external_write_flag_present", "External write flags must be absent");
  }
}

function readJson(filePath, code) {
  let raw;
  try {
    raw = fs.readFileSync(filePath, "utf8");
  } catch (cause) {
    throw failure(code, "Required recovery JSON artifact is unavailable", cause);
  }
  if (Buffer.byteLength(raw, "utf8") > 64 * 1024) {
    throw failure(code, "Recovery JSON artifact exceeds bounded size");
  }
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("object required");
    return value;
  } catch (cause) {
    throw failure(code, "Recovery JSON artifact is invalid", cause);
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
    throw failure("anchor_output_write_failed", "Could not write provider-anchor artifact", cause);
  }
}

function assertRegularFile(filePath, name) {
  let stat;
  try { stat = fs.statSync(filePath); }
  catch (cause) { throw failure("input_missing", name + " file is unavailable", cause); }
  if (!stat.isFile()) throw failure("input_invalid", name + " must be a regular file");
}

function assertAbsent(filePath, name) {
  if (fs.existsSync(filePath)) throw failure("output_exists", name + " already exists");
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

function hasExactKeys(value, keys) {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && expected.every((key, index) => key === actual[index]);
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
    : "gmail_live_recovery_provider_anchor_failed";
}

export function isMainModule(metaUrl, argvPath) {
  return Boolean(argvPath && metaUrl === pathToFileURL(argvPath).href);
}

if (isMainModule(import.meta.url, process.argv[1])) {
  try {
    const result = await proveGmailLiveRecoveryProviderAnchor();
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(JSON.stringify({
      version: VERSION,
      status: "provider_anchor_failed",
      errorCode: safeCode(error),
      gmailContentApiCalled: false,
      externalWriteAuthorized: false,
      secretValuesPrinted: false,
    }) + "\n");
    process.exitCode = 1;
  }
}
