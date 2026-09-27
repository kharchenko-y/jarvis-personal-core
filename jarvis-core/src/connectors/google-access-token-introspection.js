const GOOGLE_TOKENINFO_ENDPOINT = "https://oauth2.googleapis.com/tokeninfo";
const GMAIL_READONLY_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const GOOGLE_OPENID_SCOPE = "openid";
const REQUIRED_SCOPE_SET = Object.freeze([GMAIL_READONLY_SCOPE, GOOGLE_OPENID_SCOPE]);
const MAX_RESPONSE_BYTES = 16 * 1024;
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_TIMEOUT_MS = 30_000;
const MAX_SCOPE_ENTRIES = 16;
const MAX_SCOPE_UTF8_BYTES = 256;
const MAX_SUBJECT_UTF8_BYTES = 256;
const MAX_CLIENT_UTF8_BYTES = 512;
const MAX_EXPIRES_IN_SECONDS = 7_200;
const EXPIRY_TOLERANCE_SECONDS = 120;

export class GoogleAccessTokenIntrospectionError extends Error {
  constructor(message, code = "gmail_provider_identity_invalid_response") {
    super(message);
    this.name = "GoogleAccessTokenIntrospectionError";
    this.code = code;
  }
}

export async function introspectGoogleUserAccessToken({
  accessToken,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  nowUnix = Math.floor(Date.now() / 1000),
} = {}) {
  assertAccessToken(accessToken);
  if (typeof fetchImpl !== "function") {
    throw failure("gmail_provider_identity_network_error", "Google tokeninfo transport is unavailable");
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) {
    throw failure("gmail_provider_identity_invalid_response", "Google tokeninfo timeout configuration is invalid");
  }
  if (!Number.isSafeInteger(nowUnix) || nowUnix < 0) {
    throw failure("gmail_provider_identity_invalid_response", "Google tokeninfo proof time is invalid");
  }

  let response;
  try {
    response = await fetchImpl(GOOGLE_TOKENINFO_ENDPOINT, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${accessToken}`,
        "content-type": "application/x-www-form-urlencoded;charset=UTF-8",
      },
      body: "",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (cause) {
    if (cause?.name === "TimeoutError" || cause?.name === "AbortError") {
      throw failure("gmail_provider_identity_timeout", "Google tokeninfo request timed out");
    }
    throw failure("gmail_provider_identity_network_error", "Google tokeninfo request failed");
  }

  assertResponseShape(response);
  if (!response.ok) throw mapHttpFailure(response.status);

  const payload = await readBoundedJsonObject(response);
  const subject = normalizeSubject(payload.sub);
  const scopeSet = normalizeScopeSet(payload.scope);
  const authorizedParty = normalizeClientField(payload.azp);
  const audience = normalizeClientField(payload.aud);
  const expiresAtUnix = normalizeExpiryInteger(payload.exp);
  const expiresInSeconds = normalizeExpiryInteger(payload.expires_in);

  if (expiresAtUnix <= nowUnix) {
    throw failure("gmail_provider_token_expired", "Google access token is expired");
  }
  if (expiresInSeconds <= 0 || expiresInSeconds > MAX_EXPIRES_IN_SECONDS) {
    throw failure("gmail_provider_token_validity_incoherent", "Google access token lifetime evidence is invalid");
  }
  if (Math.abs((expiresAtUnix - nowUnix) - expiresInSeconds) > EXPIRY_TOLERANCE_SECONDS) {
    throw failure("gmail_provider_token_validity_incoherent", "Google access token lifetime evidence is incoherent");
  }

  return deepFreeze({
    subject,
    scopeSet,
    authorizedParty,
    audience,
    expiresAtUnix,
    expiresInSeconds,
  });
}

function assertAccessToken(value) {
  if (typeof value !== "string" || value.length < 8 || /[\r\n\0]/.test(value)) {
    throw failure("gmail_provider_identity_authentication_required", "A usable Google access token is required");
  }
}

function assertResponseShape(response) {
  if (!response
    || typeof response !== "object"
    || typeof response.ok !== "boolean"
    || !Number.isSafeInteger(response.status)
    || !response.headers
    || typeof response.headers.get !== "function") {
    throw failure("gmail_provider_identity_invalid_response", "Google tokeninfo returned an invalid response");
  }

  const declaredLength = response.headers.get("content-length");
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength)) {
      throw failure("gmail_provider_identity_invalid_response", "Google tokeninfo Content-Length is invalid");
    }
    const bytes = Number(declaredLength);
    if (!Number.isSafeInteger(bytes)) {
      throw failure("gmail_provider_identity_invalid_response", "Google tokeninfo Content-Length is invalid");
    }
    if (bytes > MAX_RESPONSE_BYTES) {
      throw failure("gmail_provider_identity_response_too_large", "Google tokeninfo response exceeds the bounded size limit");
    }
  }
}

function mapHttpFailure(status) {
  if (status === 400 || status === 401) {
    return failure("gmail_provider_identity_authentication_required", "Google tokeninfo rejected authentication");
  }
  if (status === 403) {
    return failure("gmail_provider_identity_permission_denied", "Google tokeninfo denied the proof request");
  }
  if (status === 429) {
    return failure("gmail_provider_identity_rate_limited", "Google tokeninfo rate limited the proof request");
  }
  if (status >= 500 && status <= 599) {
    return failure("gmail_provider_identity_provider_unavailable", "Google tokeninfo provider is unavailable");
  }
  return failure("gmail_provider_identity_invalid_response", "Google tokeninfo returned an unsupported HTTP status");
}

async function readBoundedJsonObject(response) {
  const bytes = await readLimitedBody(response.body, MAX_RESPONSE_BYTES);
  let payload;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    payload = JSON.parse(text);
  } catch {
    throw failure("gmail_provider_identity_invalid_response", "Google tokeninfo response is not valid bounded JSON");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw failure("gmail_provider_identity_invalid_response", "Google tokeninfo response must be a JSON object");
  }
  return payload;
}

async function readLimitedBody(body, maxBytes) {
  if (!body || typeof body.getReader !== "function") {
    throw failure("gmail_provider_identity_invalid_response", "Google tokeninfo response body is unavailable");
  }
  const reader = body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array)) {
        throw failure("gmail_provider_identity_invalid_response", "Google tokeninfo response body is invalid");
      }
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw failure("gmail_provider_identity_response_too_large", "Google tokeninfo response exceeds the bounded size limit");
      }
      chunks.push(value);
    }
  } catch (cause) {
    if (cause instanceof GoogleAccessTokenIntrospectionError) throw cause;
    throw failure("gmail_provider_identity_network_error", "Google tokeninfo response stream failed");
  } finally {
    try { reader.releaseLock(); } catch {}
  }

  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

function normalizeSubject(value) {
  if (typeof value !== "string"
    || value.length === 0
    || Buffer.byteLength(value, "utf8") > MAX_SUBJECT_UTF8_BYTES
    || /[\u0000-\u001f\u007f]/.test(value)) {
    throw failure("gmail_provider_subject_unavailable", "Google provider subject is unavailable");
  }
  return value;
}

function normalizeScopeSet(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw failure("gmail_provider_scope_mismatch", "Google tokeninfo scope evidence is missing");
  }
  const scopes = value.trim().split(/\s+/);
  if (scopes.length > MAX_SCOPE_ENTRIES
    || scopes.some((scope) => scope.length === 0 || Buffer.byteLength(scope, "utf8") > MAX_SCOPE_UTF8_BYTES)) {
    throw failure("gmail_provider_scope_mismatch", "Google tokeninfo scope evidence is outside bounded limits");
  }
  const scopeSet = new Set(scopes);
  if (scopeSet.size !== scopes.length) {
    throw failure("gmail_provider_scope_mismatch", "Google tokeninfo scope evidence contains duplicates");
  }
  if (scopeSet.size !== REQUIRED_SCOPE_SET.length
    || REQUIRED_SCOPE_SET.some((scope) => !scopeSet.has(scope))) {
    throw failure("gmail_provider_scope_mismatch", "Google tokeninfo scope evidence is not the exact identity-bound Gmail read-only set");
  }
  return Object.freeze([...REQUIRED_SCOPE_SET]);
}

function normalizeClientField(value) {
  if (typeof value !== "string"
    || value.length === 0
    || Buffer.byteLength(value, "utf8") > MAX_CLIENT_UTF8_BYTES
    || /[\r\n\0]/.test(value)) {
    throw failure("gmail_provider_client_mismatch", "Google tokeninfo client evidence is missing or invalid");
  }
  return value;
}

function normalizeExpiryInteger(value) {
  let normalized = value;
  if (typeof value === "string" && /^[0-9]{1,20}$/.test(value)) {
    normalized = Number(value);
  }
  if (!Number.isSafeInteger(normalized) || normalized < 0) {
    throw failure("gmail_provider_token_validity_incoherent", "Google tokeninfo expiry evidence is invalid");
  }
  return normalized;
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function failure(code, message) {
  return new GoogleAccessTokenIntrospectionError(message, code);
}
