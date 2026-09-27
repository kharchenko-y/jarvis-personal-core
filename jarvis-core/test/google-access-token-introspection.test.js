import assert from "node:assert/strict";
import test from "node:test";
import {
  GoogleAccessTokenIntrospectionError,
  introspectGoogleUserAccessToken,
} from "../src/connectors/google-access-token-introspection.js";

const NOW = 1_800_000_000;
const ACCESS_TOKEN = "ACCESS_TOKEN_CANARY_123456789";
const CLIENT_ID = "client-id.apps.googleusercontent.com";
const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const OPENID = "openid";
const IDENTITY_BOUND_SCOPE = `${OPENID} ${SCOPE}`;

test("tokeninfo transport uses exact POST Bearer request with no token in URL or body", async () => {
  let observed = null;
  const result = await introspectGoogleUserAccessToken({
    accessToken: ACCESS_TOKEN,
    nowUnix: NOW,
    fetchImpl: async (url, options) => {
      observed = { url, options };
      return jsonResponse(validPayload());
    },
  });

  assert.equal(observed.url, "https://oauth2.googleapis.com/tokeninfo");
  assert.equal(observed.options.method, "POST");
  assert.equal(observed.options.redirect, "error");
  assert.equal(observed.options.headers.authorization, `Bearer ${ACCESS_TOKEN}`);
  assert.equal(observed.options.headers["content-type"], "application/x-www-form-urlencoded;charset=UTF-8");
  assert.equal(observed.options.headers.accept, "application/json");
  assert.equal(String(observed.options.url || observed.url).includes(ACCESS_TOKEN), false);
  assert.equal(String(observed.options.body).includes(ACCESS_TOKEN), false);
  assert.equal(result.authorizedParty, CLIENT_ID);
  assert.equal(result.audience, CLIENT_ID);
});

test("normalized tokeninfo result is frozen and privacy-minimal", async () => {
  const result = await introspect(validPayload({
    email: "EMAIL_CANARY@example.test",
    email_verified: true,
    access_type: "offline",
    ignored: "provider-extra",
  }));
  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.scopeSet), true);
  assert.deepEqual(Object.keys(result).sort(), [
    "audience",
    "authorizedParty",
    "expiresAtUnix",
    "expiresInSeconds",
    "scopeSet",
    "subject",
  ]);
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes("EMAIL_CANARY"), false);
  assert.equal(serialized.includes("provider-extra"), false);
});

test("timeout must remain inside 1..30000 ms", async () => {
  for (const timeoutMs of [0, 30_001]) {
    await assert.rejects(
      () => introspectGoogleUserAccessToken({
        accessToken: ACCESS_TOKEN,
        fetchImpl: async () => jsonResponse(validPayload()),
        timeoutMs,
        nowUnix: NOW,
      }),
      { code: "gmail_provider_identity_invalid_response" },
    );
  }
});

test("response body exactly at 16 KiB is accepted", async () => {
  const text = payloadTextAtBytes(16 * 1024);
  const result = await introspectGoogleUserAccessToken({
    accessToken: ACCESS_TOKEN,
    fetchImpl: async () => textResponse(text),
    nowUnix: NOW,
  });
  assert.equal(result.subject, "provider-subject-123");
});

test("response body one byte above 16 KiB fails closed", async () => {
  const text = payloadTextAtBytes((16 * 1024) + 1);
  await assert.rejects(
    () => introspectGoogleUserAccessToken({
      accessToken: ACCESS_TOKEN,
      fetchImpl: async () => textResponse(text),
      nowUnix: NOW,
    }),
    { code: "gmail_provider_identity_response_too_large" },
  );
});

test("declared Content-Length above 16 KiB fails before body parsing", async () => {
  const response = textResponse(JSON.stringify(validPayload()), {
    headers: { "content-length": String((16 * 1024) + 1) },
  });
  await assert.rejects(
    () => introspectGoogleUserAccessToken({
      accessToken: ACCESS_TOKEN,
      fetchImpl: async () => response,
      nowUnix: NOW,
    }),
    { code: "gmail_provider_identity_response_too_large" },
  );
});

test("malformed JSON fails closed", async () => {
  await assert.rejects(
    () => introspectGoogleUserAccessToken({
      accessToken: ACCESS_TOKEN,
      fetchImpl: async () => textResponse("{bad"),
      nowUnix: NOW,
    }),
    { code: "gmail_provider_identity_invalid_response" },
  );
});

test("array and null JSON responses fail closed", async () => {
  for (const value of [[], null]) {
    await assert.rejects(
      () => introspectGoogleUserAccessToken({
        accessToken: ACCESS_TOKEN,
        fetchImpl: async () => jsonResponse(value),
        nowUnix: NOW,
      }),
      { code: "gmail_provider_identity_invalid_response" },
    );
  }
});

test("HTTP 400 and 401 map to authentication required", async () => {
  for (const status of [400, 401]) {
    await assert.rejects(
      () => withStatus(status),
      { code: "gmail_provider_identity_authentication_required" },
    );
  }
});

test("HTTP 403 maps to permission denied", async () => {
  await assert.rejects(() => withStatus(403), { code: "gmail_provider_identity_permission_denied" });
});

test("HTTP 429 maps to rate limited", async () => {
  await assert.rejects(() => withStatus(429), { code: "gmail_provider_identity_rate_limited" });
});

test("HTTP 5xx maps to provider unavailable", async () => {
  for (const status of [500, 502, 503, 599]) {
    await assert.rejects(
      () => withStatus(status),
      { code: "gmail_provider_identity_provider_unavailable" },
    );
  }
});

test("transport performs no automatic retry", async () => {
  let calls = 0;
  await assert.rejects(
    () => introspectGoogleUserAccessToken({
      accessToken: ACCESS_TOKEN,
      nowUnix: NOW,
      fetchImpl: async () => {
        calls += 1;
        return textResponse("", { status: 503 });
      },
    }),
    { code: "gmail_provider_identity_provider_unavailable" },
  );
  assert.equal(calls, 1);
});

test("network failures map safely without secret leakage", async () => {
  const error = await captureAsync(() => introspectGoogleUserAccessToken({
    accessToken: ACCESS_TOKEN,
    nowUnix: NOW,
    fetchImpl: async () => {
      throw new Error(`network failed with ${ACCESS_TOKEN}`);
    },
  }));
  assert.equal(error.code, "gmail_provider_identity_network_error");
  assert.equal(String(error).includes(ACCESS_TOKEN), false);
});

test("timeout failures map safely", async () => {
  const error = await captureAsync(() => introspectGoogleUserAccessToken({
    accessToken: ACCESS_TOKEN,
    nowUnix: NOW,
    fetchImpl: async () => {
      const timeout = new Error("synthetic timeout");
      timeout.name = "TimeoutError";
      throw timeout;
    },
  }));
  assert.equal(error.code, "gmail_provider_identity_timeout");
});

test("exact Gmail readonly + openid scope set is admitted", async () => {
  const result = await introspect(validPayload({ scope: IDENTITY_BOUND_SCOPE }));
  assert.deepEqual(result.scopeSet, [SCOPE, OPENID]);
});

test("missing, broader, different, and duplicate scopes fail closed", async () => {
  for (const scope of [
    undefined,
    SCOPE,
    OPENID,
    `${IDENTITY_BOUND_SCOPE} https://www.googleapis.com/auth/gmail.modify`,
    `${SCOPE} ${OPENID} ${OPENID}`,
  ]) {
    const payload = validPayload();
    if (scope === undefined) delete payload.scope;
    else payload.scope = scope;
    await assert.rejects(
      () => introspect(payload),
      { code: "gmail_provider_scope_mismatch" },
    );
  }
});

test("scope entry/count bounds fail closed", async () => {
  const tooMany = Array.from({ length: 17 }, (_, index) => `scope-${index}`).join(" ");
  for (const scope of [tooMany, "x".repeat(257)]) {
    await assert.rejects(
      () => introspect(validPayload({ scope })),
      { code: "gmail_provider_scope_mismatch" },
    );
  }
});

test("missing, control-bearing, and oversized provider subject fail closed", async () => {
  const missing = validPayload();
  delete missing.sub;
  for (const payload of [
    missing,
    validPayload({ sub: "bad\nsubject" }),
    validPayload({ sub: "x".repeat(257) }),
  ]) {
    await assert.rejects(
      () => introspect(payload),
      { code: "gmail_provider_subject_unavailable" },
    );
  }
});

test("exact azp and aud are returned as bounded client evidence", async () => {
  const result = await introspect(validPayload({ azp: CLIENT_ID, aud: CLIENT_ID }));
  assert.equal(result.authorizedParty, CLIENT_ID);
  assert.equal(result.audience, CLIENT_ID);
});

test("missing or malformed azp/aud fail closed", async () => {
  const missingAzp = validPayload();
  delete missingAzp.azp;
  const missingAud = validPayload();
  delete missingAud.aud;
  for (const payload of [
    missingAzp,
    missingAud,
    validPayload({ azp: "x".repeat(513) }),
    validPayload({ aud: "bad\0aud" }),
  ]) {
    await assert.rejects(
      () => introspect(payload),
      { code: "gmail_provider_client_mismatch" },
    );
  }
});

test("missing exp or expires_in required evidence fails closed", async () => {
  const missingExp = validPayload();
  delete missingExp.exp;
  const missingExpiresIn = validPayload();
  delete missingExpiresIn.expires_in;
  for (const payload of [missingExp, missingExpiresIn]) {
    await assert.rejects(
      () => introspect(payload),
      { code: "gmail_provider_token_validity_incoherent" },
    );
  }
});

test("expired access-token evidence fails closed", async () => {
  await assert.rejects(
    () => introspect(validPayload({ exp: NOW })),
    { code: "gmail_provider_token_expired" },
  );
});

test("zero, negative, and excessive expires_in fail closed", async () => {
  for (const expires_in of [0, -1, 7_201]) {
    await assert.rejects(
      () => introspect(validPayload({ expires_in })),
      { code: "gmail_provider_token_validity_incoherent" },
    );
  }
});

test("Google tokeninfo decimal-string expiry fields normalize to bounded integers", async () => {
  const result = await introspect(validPayload({
    exp: String(NOW + 3600),
    expires_in: "3600",
  }));
  assert.equal(result.expiresAtUnix, NOW + 3600);
  assert.equal(result.expiresInSeconds, 3600);
});

test("malformed or non-integer expiry fields fail closed", async () => {
  for (const patch of [
    { exp: String(NOW + 3600) + ".5" },
    { expires_in: "3600s" },
    { exp: NOW + 3600.5 },
    { expires_in: 3600.5 },
  ]) {
    await assert.rejects(
      () => introspect(validPayload(patch)),
      { code: "gmail_provider_token_validity_incoherent" },
    );
  }
});

test("expiry inconsistency above 120 seconds fails and exact 120-second boundary is accepted", async () => {
  await assert.rejects(
    () => introspect(validPayload({
      exp: NOW + 3_721,
      expires_in: 3_600,
    })),
    { code: "gmail_provider_token_validity_incoherent" },
  );

  const result = await introspect(validPayload({
    exp: NOW + 3_720,
    expires_in: 3_600,
  }));
  assert.equal(result.expiresAtUnix, NOW + 3_720);
  assert.equal(result.expiresInSeconds, 3_600);
});

test("error strings never echo tokeninfo response body or access token", async () => {
  const bodyCanary = "TOKENINFO_BODY_CANARY";
  const error = await captureAsync(() => introspectGoogleUserAccessToken({
    accessToken: ACCESS_TOKEN,
    nowUnix: NOW,
    fetchImpl: async () => textResponse(JSON.stringify({ error: bodyCanary }), { status: 401 }),
  }));
  const serialized = `${error.name}:${error.code}:${error.message}`;
  assert.equal(serialized.includes(ACCESS_TOKEN), false);
  assert.equal(serialized.includes(bodyCanary), false);
});

async function introspect(payload) {
  return introspectGoogleUserAccessToken({
    accessToken: ACCESS_TOKEN,
    fetchImpl: async () => jsonResponse(payload),
    nowUnix: NOW,
  });
}

async function withStatus(status) {
  return introspectGoogleUserAccessToken({
    accessToken: ACCESS_TOKEN,
    fetchImpl: async () => textResponse(JSON.stringify({ provider: "ignored" }), { status }),
    nowUnix: NOW,
  });
}

function validPayload(patch = {}) {
  return {
    sub: "provider-subject-123",
    scope: IDENTITY_BOUND_SCOPE,
    azp: CLIENT_ID,
    aud: CLIENT_ID,
    exp: NOW + 3_600,
    expires_in: 3_600,
    ...patch,
  };
}

function payloadTextAtBytes(targetBytes) {
  const payload = { ...validPayload(), padding: "" };
  let text = JSON.stringify(payload);
  const required = targetBytes - Buffer.byteLength(text, "utf8");
  assert.ok(required >= 0);
  payload.padding = "x".repeat(required);
  text = JSON.stringify(payload);
  assert.equal(Buffer.byteLength(text, "utf8"), targetBytes);
  return text;
}

function jsonResponse(value, options = {}) {
  return textResponse(JSON.stringify(value), options);
}

function textResponse(text, { status = 200, headers = {} } = {}) {
  return new Response(text, { status, headers });
}

async function captureAsync(fn) {
  try {
    await fn();
    assert.fail("expected Google access-token introspection failure");
  } catch (error) {
    if (error?.code === "ERR_ASSERTION") throw error;
    assert.ok(error instanceof GoogleAccessTokenIntrospectionError);
    return error;
  }
}
