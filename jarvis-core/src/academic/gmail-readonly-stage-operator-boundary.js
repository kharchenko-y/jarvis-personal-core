const WRITE_AUTHORITY_NAMES = Object.freeze([
  "JARVIS_EXTERNAL_WRITE_AUTHORIZED",
  "JARVIS_ALLOW_WRITES",
  "JARVIS_ALLOW_EXTERNAL_WRITES",
]);

const GMAIL_CREDENTIAL_NAMES = Object.freeze([
  "GMAIL_READONLY_ACCESS_TOKEN",
  "GMAIL_ACCESS_TOKEN",
  "GMAIL_OAUTH_CLIENT_ID",
  "GMAIL_OAUTH_CLIENT_SECRET",
  "GMAIL_READONLY_REFRESH_TOKEN",
  "GMAIL_REFRESH_TOKEN",
  "GOOGLE_GMAIL_ACCESS_TOKEN",
  "GOOGLE_GMAIL_REFRESH_TOKEN",
]);

export class GmailReadonlyStageOperatorBoundaryError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "GmailReadonlyStageOperatorBoundaryError";
    this.code = code;
  }
}

export function assertGmailReadonlyStageOperatorBoundary(env = process.env) {
  if (env.JARVIS_OPERATION_MODE !== "halt") {
    throw new GmailReadonlyStageOperatorBoundaryError(
      "Gmail stage operator gate requires halt mode",
      "unsafe_operation_mode",
    );
  }
  if (env.JARVIS_ALLOW_NETWORK !== "false") {
    throw new GmailReadonlyStageOperatorBoundaryError(
      "Gmail stage operator gate requires disabled parent networking",
      "network_not_disabled",
    );
  }
  if (GMAIL_CREDENTIAL_NAMES.some((name) => hasValue(env[name]))) {
    throw new GmailReadonlyStageOperatorBoundaryError(
      "Gmail credentials must not be present in the operator environment",
      "provider_credentials_present",
    );
  }
  if (WRITE_AUTHORITY_NAMES.some((name) => Object.prototype.hasOwnProperty.call(env, name))) {
    throw new GmailReadonlyStageOperatorBoundaryError(
      "External write flags must be absent from the operator environment",
      "external_write_flag_present",
    );
  }
}

export function sanitizedGmailStageChildEnv(env = process.env, { live } = {}) {
  const child = { ...env };
  for (const name of [...GMAIL_CREDENTIAL_NAMES, ...WRITE_AUTHORITY_NAMES]) {
    delete child[name];
  }
  child.JARVIS_OPERATION_MODE = live ? "read_only" : "halt";
  child.JARVIS_ALLOW_NETWORK = live ? "true" : "false";
  return child;
}

function hasValue(value) {
  return typeof value === "string" && value.trim().length > 0;
}
