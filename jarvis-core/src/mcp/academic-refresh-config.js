import path from "node:path";
import { createHash } from "node:crypto";
import { ACADEMIC_REFRESH_MCP_LIMITS } from "./academic-refresh-contract.js";

const GENERIC_ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const GMAIL_ACCOUNT = /^gmail\.[a-f0-9]{24}$/;
const GMAIL_LOGICAL_SOURCE_ID = /^gsrc\.[a-f0-9]{32}$/;
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const STORE_ROLES = new Set(["production", "staging", "development", "test"]);
const MODES = new Set(["bound", "disabled"]);
const PROVIDER_SECRET_KEYS = Object.freeze([
  "VU_MOODLE_TOKEN",
  "GOOGLE_CALENDAR_ACCESS_TOKEN", "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "GOOGLE_CALENDAR_REFRESH_TOKEN",
  "GMAIL_READONLY_ACCESS_TOKEN", "GMAIL_OAUTH_CLIENT_ID", "GMAIL_OAUTH_CLIENT_SECRET", "GMAIL_READONLY_REFRESH_TOKEN",
  "GMAIL_ACCESS_TOKEN", "GMAIL_REFRESH_TOKEN", "GOOGLE_GMAIL_ACCESS_TOKEN", "GOOGLE_GMAIL_REFRESH_TOKEN",
]);
const WRITE_KEYS = Object.freeze([
  "JARVIS_EXTERNAL_WRITE_AUTHORIZED", "JARVIS_ALLOW_WRITES", "JARVIS_ALLOW_EXTERNAL_WRITES",
]);

export class AcademicRefreshMcpConfigurationError extends Error {
  constructor(code) {
    super(code);
    this.name = "AcademicRefreshMcpConfigurationError";
    this.code = code;
  }
}

export function loadAcademicRefreshMcpConfig(env = process.env) {
  if (env.JARVIS_OPERATION_MODE !== "halt") fail("mcp_configuration_invalid");
  if (env.JARVIS_ALLOW_NETWORK !== "false") fail("network_mode_invalid");
  for (const key of PROVIDER_SECRET_KEYS) {
    if (Object.prototype.hasOwnProperty.call(env, key)) fail("provider_credentials_present");
  }
  for (const key of WRITE_KEYS) if (truthy(env[key])) fail("write_authority_invalid");

  const dbPath = boundedAbsolutePath(env.JARVIS_DB_PATH);
  const moodleAccount = account(env.ACADEMIC_REFRESH_MOODLE_ACCOUNT, GENERIC_ACCOUNT);

  const calendarMode = mode(env.ACADEMIC_REFRESH_CALENDAR_MODE);
  const calendarAccount = optionalModeAccount(calendarMode, env.ACADEMIC_REFRESH_CALENDAR_ACCOUNT, GENERIC_ACCOUNT);
  const gmailMode = mode(env.ACADEMIC_REFRESH_GMAIL_MODE);
  const gmailBinding = parseGmailBinding(gmailMode, env);
  const gmailLogicalSourceId = gmailBinding.logicalSourceId;
  const gmailBindingRevision = gmailBinding.bindingRevision;
  const gmailAccount = gmailBinding.sourceAccount;

  const mcpKey = boundedString(env.ACADEMIC_REFRESH_MCP_KEY,
    ACADEMIC_REFRESH_MCP_LIMITS.minBearerUtf8Bytes,
    ACADEMIC_REFRESH_MCP_LIMITS.maxBearerUtf8Bytes);
  const allowedHosts = parseAllowedHosts(env.ACADEMIC_REFRESH_ALLOWED_HOSTS);
  const port = integerInRange(env.ACADEMIC_REFRESH_PORT, 1, 65_535);
  const storeRole = typeof env.ACADEMIC_REFRESH_STORE_ROLE === "string" && STORE_ROLES.has(env.ACADEMIC_REFRESH_STORE_ROLE)
    ? env.ACADEMIC_REFRESH_STORE_ROLE
    : fail("mcp_configuration_invalid");
  const runningSha = env.ACADEMIC_REFRESH_RUNNING_SHA === undefined || env.ACADEMIC_REFRESH_RUNNING_SHA === ""
    ? "unknown"
    : /^[a-f0-9]{40}$/.test(env.ACADEMIC_REFRESH_RUNNING_SHA)
      ? env.ACADEMIC_REFRESH_RUNNING_SHA
      : fail("mcp_configuration_invalid");
  const instanceId = env.JARVIS_INSTANCE_ID === undefined || env.JARVIS_INSTANCE_ID === ""
    ? "local"
    : GENERIC_ACCOUNT.test(env.JARVIS_INSTANCE_ID)
      ? env.JARVIS_INSTANCE_ID
      : fail("mcp_configuration_invalid");

  const bindingSetId = createHash("sha256")
    .update(JSON.stringify([
      ["moodle", "bound", moodleAccount],
      ["calendar", calendarMode, calendarAccount],
      ["gmail", gmailMode, gmailLogicalSourceId, gmailBindingRevision, gmailAccount],
    ]))
    .digest("hex")
    .slice(0, 24);

  return deepFreeze({
    dbPath,
    moodleAccount,
    calendarMode,
    calendarAccount,
    gmailMode,
    gmailLogicalSourceId,
    gmailBindingRevision,
    gmailAccount,
    mcpKey,
    allowedHosts,
    port,
    storeRole,
    runningSha,
    instanceId,
    bindingSetId,
    horizonDays: ACADEMIC_REFRESH_MCP_LIMITS.fixedHorizonDays,
  });
}

export function workerRuntimeConfig(config) {
  return Object.freeze({
    dbPath: config.dbPath,
    moodleAccount: config.moodleAccount,
    calendarMode: config.calendarMode,
    calendarAccount: config.calendarAccount,
    gmailMode: config.gmailMode,
    gmailLogicalSourceId: config.gmailLogicalSourceId,
    gmailBindingRevision: config.gmailBindingRevision,
    gmailAccount: config.gmailAccount,
    storeRole: config.storeRole,
    runningSha: config.runningSha,
    instanceId: config.instanceId,
    bindingSetId: config.bindingSetId,
    horizonDays: ACADEMIC_REFRESH_MCP_LIMITS.fixedHorizonDays,
  });
}

export function parseAllowedHosts(value) {
  if (typeof value !== "string" || value.length === 0) fail("mcp_configuration_invalid");
  const entries = value.split(",");
  if (entries.length < 1 || entries.length > ACADEMIC_REFRESH_MCP_LIMITS.maxAllowedHosts) fail("mcp_configuration_invalid");
  const seen = new Set();
  for (const host of entries) {
    if (!validAuthorityHostname(host)
      || Buffer.byteLength(host, "utf8") > ACADEMIC_REFRESH_MCP_LIMITS.maxAllowedHostUtf8Bytes
      || seen.has(host)) fail("mcp_configuration_invalid");
    seen.add(host);
  }
  return Object.freeze([...seen]);
}

function validAuthorityHostname(host) {
  if (typeof host !== "string" || host.length === 0 || host === "*"
    || host.includes("/") || host.includes("@") || host.includes(":")
    || host.includes("?") || host.includes("#")) return false;
  const labels = host.split(".");
  return labels.length > 0 && labels.every((label) => HOST_LABEL.test(label));
}

function mode(value) {
  if (typeof value !== "string" || !MODES.has(value)) fail("mcp_configuration_invalid");
  return value;
}

function parseGmailBinding(sourceMode, env) {
  const logicalSourceId = env.ACADEMIC_REFRESH_GMAIL_LOGICAL_SOURCE_ID;
  const bindingRevision = env.ACADEMIC_REFRESH_GMAIL_BINDING_REVISION;
  const sourceAccount = env.ACADEMIC_REFRESH_GMAIL_ACCOUNT;

  if (sourceMode === "disabled") {
    if (nonEmpty(logicalSourceId) || nonEmpty(bindingRevision) || nonEmpty(sourceAccount)) {
      fail("source_binding_invalid");
    }
    return Object.freeze({
      logicalSourceId: null,
      bindingRevision: null,
      sourceAccount: null,
    });
  }

  if (typeof logicalSourceId !== "string"
    || !GMAIL_LOGICAL_SOURCE_ID.test(logicalSourceId)
    || Buffer.byteLength(logicalSourceId, "utf8") > 256) {
    fail("source_binding_invalid");
  }
  const revision = integerInRange(bindingRevision, 1, 65_535);
  const accountValue = account(sourceAccount, GMAIL_ACCOUNT);
  return Object.freeze({
    logicalSourceId,
    bindingRevision: revision,
    sourceAccount: accountValue,
  });
}

function optionalModeAccount(sourceMode, value, regex) {
  if (sourceMode === "bound") return account(value, regex);
  if (nonEmpty(value)) fail("source_binding_invalid");
  return null;
}

function account(value, regex) {
  if (typeof value !== "string" || !regex.test(value)
    || Buffer.byteLength(value, "utf8") > 256) fail("source_binding_invalid");
  return value;
}

function boundedAbsolutePath(value) {
  if (typeof value !== "string" || value.length === 0 || Buffer.byteLength(value, "utf8") > 4_096
    || !path.isAbsolute(value)) fail("mcp_configuration_invalid");
  return value;
}

function boundedString(value, minBytes, maxBytes) {
  if (typeof value !== "string") fail("mcp_configuration_invalid");
  const bytes = Buffer.byteLength(value, "utf8");
  if (bytes < minBytes || bytes > maxBytes) fail("mcp_configuration_invalid");
  return value;
}

function integerInRange(value, min, max) {
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) fail("mcp_configuration_invalid");
  const numeric = Number(value);
  if (!Number.isSafeInteger(numeric) || numeric < min || numeric > max) fail("mcp_configuration_invalid");
  return numeric;
}

function nonEmpty(value) {
  return typeof value === "string" && value.length > 0;
}

function truthy(value) {
  if (value === undefined || value === "" || value === "false" || value === "0" || value === "no" || value === "off") return false;
  return true;
}

function fail(code) {
  throw new AcademicRefreshMcpConfigurationError(code);
}

function deepFreeze(root) {
  const stack = [root];
  const seen = new Set();
  while (stack.length > 0) {
    const value = stack.pop();
    if (!value || typeof value !== "object" || seen.has(value)) continue;
    seen.add(value);
    for (const child of Object.values(value)) stack.push(child);
    Object.freeze(value);
  }
  return root;
}
