import { createHash, createHmac } from "node:crypto";
import { canonicalJson } from "../canonical.js";
import {
  deriveGmailCredentialSourceAccount,
} from "./gmail-credential-source-binding.js";
import {
  isCanonicalGmailLogicalSourceId,
  validateGmailProviderAnchor,
} from "./gmail-source-identity-registry.js";
import {
  createGoogleOAuthAccessTokenProvider,
} from "../connectors/google-oauth-token-provider.js";
import {
  introspectGoogleUserAccessToken,
} from "../connectors/google-access-token-introspection.js";

const GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const GOOGLE_OPENID_SCOPE = "openid";
const REQUIRED_SCOPE_SET = Object.freeze([GMAIL_READONLY_SCOPE, GOOGLE_OPENID_SCOPE]);
const PROOF_METHOD_VERSION = "google-oauth2-tokeninfo-post-bearer-v1";
const SCOPE_SET_ID = "gmail-readonly-openid-v1";
const PROVIDER = "google-oauth2";
const TRANSPORT = "tokeninfo-post-bearer-v1";
const INSTANCE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const MAX_SUBJECT_UTF8_BYTES = 256;
const MAX_EXPIRES_IN_SECONDS = 7_200;
const EXPIRY_TOLERANCE_SECONDS = 120;
const SUBJECT_DOMAIN = "jarvis:gmail-provider-subject:v1";
const KEY_ID_DOMAIN = "jarvis:gmail-provider-anchor-key-id:v1";
const CLIENT_BINDING_DOMAIN = "jarvis:gmail-provider-client-binding:v1";

export class GmailProviderIdentityAnchorError extends Error {
  constructor(message, code = "gmail_provider_identity_invalid_response") {
    super(message);
    this.name = "GmailProviderIdentityAnchorError";
    this.code = code;
  }
}

export async function proveGmailProviderIdentityAnchor(input = {}) {
  if (!isPlainObject(input)) {
    throw failure("gmail_provider_identity_invalid_response", "Gmail provider identity proof input is invalid");
  }
  if (Object.prototype.hasOwnProperty.call(input, "accessToken")) {
    throw failure("gmail_provider_identity_invalid_response", "Caller-supplied access tokens are not admitted by Gmail provider identity proof");
  }

  const {
    connectionId,
    clientId,
    clientSecret,
    refreshToken,
    instanceId,
    logicalSourceId,
    anchorKey,
    accessTokenProviderFactory = createGoogleOAuthAccessTokenProvider,
    introspectAccessToken = introspectGoogleUserAccessToken,
    nowUnix = () => Math.floor(Date.now() / 1000),
  } = input;

  assertSafeCredentialString(clientSecret);
  assertInstanceId(instanceId);
  if (!isCanonicalGmailLogicalSourceId(logicalSourceId)) {
    throw failure("gmail_provider_identity_invalid_response", "Gmail logical source identifier is invalid");
  }
  if (typeof accessTokenProviderFactory !== "function" || typeof introspectAccessToken !== "function") {
    throw failure("gmail_provider_identity_invalid_response", "Gmail provider identity proof dependencies are invalid");
  }

  const proofNowUnix = resolveNowUnix(nowUnix);
  const keyBytes = normalizeAnchorKey(anchorKey);

  let binding;
  try {
    binding = deriveGmailCredentialSourceAccount({
      connectionId,
      clientId,
      refreshToken,
    });
  } catch {
    throw failure("gmail_provider_identity_authentication_required", "Gmail credential-instance binding material is invalid");
  }

  let getAccessToken;
  try {
    getAccessToken = accessTokenProviderFactory({
      clientId,
      clientSecret,
      refreshToken,
      maxRetries: 0,
    });
  } catch (cause) {
    throw mapDependencyFailure(cause);
  }
  if (typeof getAccessToken !== "function") {
    throw failure("gmail_provider_identity_invalid_response", "Google access-token provider is invalid");
  }

  let accessToken;
  try {
    accessToken = await getAccessToken();
  } catch (cause) {
    throw mapDependencyFailure(cause);
  }
  if (typeof accessToken !== "string" || accessToken.length < 8 || /[\r\n\0]/.test(accessToken)) {
    throw failure("gmail_provider_identity_authentication_required", "Google access-token acquisition failed");
  }

  let proof;
  try {
    proof = await introspectAccessToken({
      accessToken,
      nowUnix: proofNowUnix,
    });
  } catch (cause) {
    throw mapDependencyFailure(cause);
  }

  const normalized = validateNormalizedProof(proof, {
    expectedClientId: clientId,
    nowUnix: proofNowUnix,
  });

  const subjectDigest = deriveSubjectDigest({
    anchorKey: keyBytes,
    instanceId,
    logicalSourceId,
    subject: normalized.subject,
  });
  const anchorKeyId = deriveAnchorKeyId(keyBytes);
  const clientBindingId = deriveClientBindingId(clientId);
  const attestation = Object.freeze({
    version: "gmail-provider-identity-attestation-v1",
    proofMethodVersion: PROOF_METHOD_VERSION,
    sourceAccount: binding.sourceAccount,
    subjectDigest,
    anchorKeyId,
    clientBindingId,
    scopeSetId: SCOPE_SET_ID,
    verifiedAtUnix: proofNowUnix,
    validUntilUnix: normalized.expiresAtUnix,
    provider: PROVIDER,
    transport: TRANSPORT,
  });
  const attestationRef = `sha256:${createHash("sha256").update(canonicalJson(attestation), "utf8").digest("hex")}`;

  const anchor = validateGmailProviderAnchor({
    version: "gmail-provider-identity-anchor-v1",
    proofMethodVersion: PROOF_METHOD_VERSION,
    subjectDigest,
    anchorKeyId,
    sourceAccount: binding.sourceAccount,
    clientBindingId,
    scopeSetId: SCOPE_SET_ID,
    verifiedAtUnix: proofNowUnix,
    validUntilUnix: normalized.expiresAtUnix,
    attestationRef,
  }, {
    expectedSourceAccount: binding.sourceAccount,
  });

  return deepFreeze({
    version: "gmail-provider-identity-proof-v1",
    sourceAccount: binding.sourceAccount,
    providerIdentityVerified: true,
    clientVerified: true,
    scopeVerified: true,
    anchor,
  });
}

function validateNormalizedProof(value, { expectedClientId, nowUnix }) {
  if (!isPlainObject(value)) {
    throw failure("gmail_provider_identity_invalid_response", "Normalized Google tokeninfo proof is invalid");
  }
  if (typeof value.subject !== "string"
    || value.subject.length === 0
    || Buffer.byteLength(value.subject, "utf8") > MAX_SUBJECT_UTF8_BYTES
    || /[\u0000-\u001f\u007f]/.test(value.subject)) {
    throw failure("gmail_provider_subject_unavailable", "Google provider subject is unavailable");
  }
  if (!Array.isArray(value.scopeSet)
    || value.scopeSet.length !== REQUIRED_SCOPE_SET.length
    || REQUIRED_SCOPE_SET.some((scope, index) => value.scopeSet[index] !== scope)) {
    throw failure("gmail_provider_scope_mismatch", "Google tokeninfo scope evidence is not the exact identity-bound Gmail read-only set");
  }
  if (typeof expectedClientId !== "string"
    || value.authorizedParty !== expectedClientId
    || value.audience !== expectedClientId) {
    throw failure("gmail_provider_client_mismatch", "Google tokeninfo client evidence does not match the expected OAuth client");
  }
  if (!Number.isSafeInteger(value.expiresAtUnix)
    || !Number.isSafeInteger(value.expiresInSeconds)
    || value.expiresAtUnix <= nowUnix) {
    throw failure("gmail_provider_token_expired", "Google access token is expired");
  }
  if (value.expiresInSeconds <= 0 || value.expiresInSeconds > MAX_EXPIRES_IN_SECONDS
    || Math.abs((value.expiresAtUnix - nowUnix) - value.expiresInSeconds) > EXPIRY_TOLERANCE_SECONDS) {
    throw failure("gmail_provider_token_validity_incoherent", "Google access token lifetime evidence is incoherent");
  }
  return value;
}

function deriveSubjectDigest({ anchorKey, instanceId, logicalSourceId, subject }) {
  const message = [
    SUBJECT_DOMAIN,
    instanceId,
    logicalSourceId,
    PROVIDER,
    subject,
  ].join("\0");
  return `hmac-sha256:${createHmac("sha256", anchorKey).update(message, "utf8").digest("hex")}`;
}

function deriveAnchorKeyId(anchorKey) {
  const digest = createHash("sha256")
    .update(`${KEY_ID_DOMAIN}\0`, "utf8")
    .update(anchorKey)
    .digest("hex")
    .slice(0, 16);
  return `gmail-anchor-key.${digest}`;
}

function deriveClientBindingId(clientId) {
  return `sha256:${createHash("sha256")
    .update(`${CLIENT_BINDING_DOMAIN}\0${clientId}`, "utf8")
    .digest("hex")}`;
}

function normalizeAnchorKey(value) {
  if (!(Buffer.isBuffer(value) || value instanceof Uint8Array) || value.byteLength !== 32) {
    throw failure("gmail_provider_anchor_key_invalid", "Gmail provider anchor key must be exactly 32 bytes");
  }
  return Buffer.from(value);
}

function assertSafeCredentialString(value) {
  if (typeof value !== "string" || value.length < 8 || /[\r\n\0]/.test(value)) {
    throw failure("gmail_provider_identity_authentication_required", "Gmail OAuth credential material is invalid");
  }
}

function assertInstanceId(value) {
  if (typeof value !== "string" || !INSTANCE_ID.test(value)) {
    throw failure("gmail_provider_identity_invalid_response", "Jarvis instance identifier is invalid");
  }
}

function resolveNowUnix(value) {
  let now;
  try {
    now = typeof value === "function" ? value() : value;
  } catch {
    throw failure("gmail_provider_identity_invalid_response", "Gmail provider identity proof clock failed");
  }
  if (!Number.isSafeInteger(now) || now < 0) {
    throw failure("gmail_provider_identity_invalid_response", "Gmail provider identity proof time is invalid");
  }
  return now;
}

function mapDependencyFailure(cause) {
  const code = cause?.code;
  const admitted = new Set([
    "gmail_provider_identity_invalid_response",
    "gmail_provider_identity_response_too_large",
    "gmail_provider_identity_timeout",
    "gmail_provider_identity_network_error",
    "gmail_provider_identity_authentication_required",
    "gmail_provider_identity_permission_denied",
    "gmail_provider_identity_rate_limited",
    "gmail_provider_identity_provider_unavailable",
    "gmail_provider_subject_unavailable",
    "gmail_provider_client_mismatch",
    "gmail_provider_scope_mismatch",
    "gmail_provider_token_expired",
    "gmail_provider_token_validity_incoherent",
    "gmail_provider_anchor_key_invalid",
  ]);
  if (admitted.has(code)) return failure(code, boundedMessage(code));

  const mapped = {
    authentication_required: "gmail_provider_identity_authentication_required",
    permission_denied: "gmail_provider_identity_permission_denied",
    rate_limited: "gmail_provider_identity_rate_limited",
    timeout: "gmail_provider_identity_timeout",
    network_error: "gmail_provider_identity_network_error",
    token_refresh_failed: "gmail_provider_identity_provider_unavailable",
    invalid_response: "gmail_provider_identity_invalid_response",
  }[code];
  return failure(mapped || "gmail_provider_identity_invalid_response", boundedMessage(mapped));
}

function boundedMessage(code) {
  const messages = {
    gmail_provider_identity_response_too_large: "Google provider identity response exceeds the bounded size limit",
    gmail_provider_identity_timeout: "Google provider identity proof timed out",
    gmail_provider_identity_network_error: "Google provider identity proof network request failed",
    gmail_provider_identity_authentication_required: "Google provider identity proof requires valid authentication",
    gmail_provider_identity_permission_denied: "Google provider identity proof was denied",
    gmail_provider_identity_rate_limited: "Google provider identity proof was rate limited",
    gmail_provider_identity_provider_unavailable: "Google provider identity service is unavailable",
    gmail_provider_subject_unavailable: "Google provider subject is unavailable",
    gmail_provider_client_mismatch: "Google provider client evidence does not match",
    gmail_provider_scope_mismatch: "Google provider scope evidence does not match",
    gmail_provider_token_expired: "Google provider access token is expired",
    gmail_provider_token_validity_incoherent: "Google provider token validity evidence is incoherent",
    gmail_provider_anchor_key_invalid: "Gmail provider anchor key is invalid",
  };
  return messages[code] || "Google provider identity proof failed";
}

function isPlainObject(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function failure(code, message) {
  return new GmailProviderIdentityAnchorError(message, code);
}
