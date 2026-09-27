import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import test from "node:test";
import { canonicalJson } from "../src/canonical.js";
import {
  deriveGmailCredentialSourceAccount,
} from "../src/academic/gmail-credential-source-binding.js";
import {
  validateGmailProviderAnchor,
} from "../src/academic/gmail-source-identity-registry.js";
import {
  GmailProviderIdentityAnchorError,
  proveGmailProviderIdentityAnchor,
} from "../src/academic/gmail-provider-identity-anchor.js";

const NOW = 1_800_000_000;
const CONNECTION_ID = "provider-proof";
const CLIENT_ID = "CLIENT_ID_CANARY.apps.googleusercontent.com";
const CLIENT_SECRET = "CLIENT_SECRET_CANARY_123456";
const REFRESH_TOKEN = "REFRESH_TOKEN_CANARY_123456";
const ACCESS_TOKEN = "ACCESS_TOKEN_CANARY_123456";
const RAW_SUBJECT = "RAW_SUBJECT_CANARY_123456";
const EMAIL = "EMAIL_CANARY@example.test";
const INSTANCE_ID = "local";
const LOGICAL_SOURCE_ID = "gsrc.11111111111111111111111111111111";
const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const OPENID = "openid";
const ANCHOR_KEY = Buffer.alloc(32, 0xab);
const ANCHOR_KEY_HEX = ANCHOR_KEY.toString("hex");

test("successful proof returns only bounded frozen identity proof and Foundation-valid anchor", async () => {
  const result = await prove();
  const expectedSourceAccount = deriveGmailCredentialSourceAccount({
    connectionId: CONNECTION_ID,
    clientId: CLIENT_ID,
    refreshToken: REFRESH_TOKEN,
  }).sourceAccount;

  assert.equal(Object.isFrozen(result), true);
  assert.equal(Object.isFrozen(result.anchor), true);
  assert.deepEqual(Object.keys(result).sort(), [
    "anchor",
    "clientVerified",
    "providerIdentityVerified",
    "scopeVerified",
    "sourceAccount",
    "version",
  ]);
  assert.equal(result.version, "gmail-provider-identity-proof-v1");
  assert.equal(result.sourceAccount, expectedSourceAccount);
  assert.equal(result.providerIdentityVerified, true);
  assert.equal(result.clientVerified, true);
  assert.equal(result.scopeVerified, true);
  assert.deepEqual(
    validateGmailProviderAnchor(result.anchor, { expectedSourceAccount }),
    result.anchor,
  );
});

test("access-token provider receives exact clientId/clientSecret/refreshToken and zero retry", async () => {
  let factoryArgs = null;
  let providerCalls = 0;
  let introspectionArgs = null;
  await prove({
    accessTokenProviderFactory(args) {
      factoryArgs = args;
      return async () => {
        providerCalls += 1;
        return ACCESS_TOKEN;
      };
    },
    introspectAccessToken: async (args) => {
      introspectionArgs = args;
      return normalizedProof();
    },
  });

  assert.deepEqual(factoryArgs, {
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
    refreshToken: REFRESH_TOKEN,
    maxRetries: 0,
  });
  assert.equal(providerCalls, 1);
  assert.deepEqual(introspectionArgs, {
    accessToken: ACCESS_TOKEN,
    nowUnix: NOW,
  });
});

test("proof uses exact existing deriveGmailCredentialSourceAccount output", async () => {
  const result = await prove();
  const existing = deriveGmailCredentialSourceAccount({
    connectionId: CONNECTION_ID,
    clientId: CLIENT_ID,
    refreshToken: REFRESH_TOKEN,
  });
  assert.equal(result.sourceAccount, existing.sourceAccount);
  assert.equal(result.anchor.sourceAccount, existing.sourceAccount);
});

test("connectionId, clientId, and refreshToken changes each change physical sourceAccount", async () => {
  const baseline = await prove();
  const variants = [
    await prove({ connectionId: "provider-proof-two" }),
    await prove({
      clientId: "SECOND_CLIENT_ID_CANARY.apps.googleusercontent.com",
      introspectAccessToken: async () => normalizedProof({
        authorizedParty: "SECOND_CLIENT_ID_CANARY.apps.googleusercontent.com",
        audience: "SECOND_CLIENT_ID_CANARY.apps.googleusercontent.com",
      }),
    }),
    await prove({ refreshToken: "SECOND_REFRESH_TOKEN_CANARY_123456" }),
  ];
  for (const variant of variants) {
    assert.notEqual(variant.sourceAccount, baseline.sourceAccount);
  }
});

test("production high-level API rejects arbitrary caller-supplied accessToken before dependencies execute", async () => {
  let factoryCalled = false;
  const error = await captureAsync(() => proveGmailProviderIdentityAnchor({
    ...baseInput(),
    accessToken: "CALLER_SUPPLIED_ACCESS_TOKEN_CANARY",
    accessTokenProviderFactory() {
      factoryCalled = true;
      return async () => ACCESS_TOKEN;
    },
    introspectAccessToken: async () => normalizedProof(),
  }));
  assert.equal(error.code, "gmail_provider_identity_invalid_response");
  assert.equal(factoryCalled, false);
  assertPrivacySafe(error);
});

test("exact expected azp and aud are required by high-level proof", async () => {
  const accepted = await prove();
  assert.equal(accepted.clientVerified, true);

  for (const patch of [
    { authorizedParty: "wrong-client" },
    { audience: "wrong-client" },
    { authorizedParty: undefined },
    { audience: undefined },
  ]) {
    await assert.rejects(
      () => prove({
        introspectAccessToken: async () => normalizedProof(patch),
      }),
      { code: "gmail_provider_client_mismatch" },
    );
  }
});

test("exact Gmail readonly + openid scope set is required by high-level proof", async () => {
  for (const scopeSet of [
    [],
    [SCOPE],
    [OPENID],
    [SCOPE, OPENID, "https://www.googleapis.com/auth/gmail.modify"],
  ]) {
    await assert.rejects(
      () => prove({
        introspectAccessToken: async () => normalizedProof({ scopeSet }),
      }),
      { code: "gmail_provider_scope_mismatch" },
    );
  }
});

test("normalized provider subject is required and bounded before HMAC", async () => {
  for (const subject of [undefined, "", "bad\nsubject", "x".repeat(257)]) {
    await assert.rejects(
      () => prove({
        introspectAccessToken: async () => normalizedProof({ subject }),
      }),
      { code: "gmail_provider_subject_unavailable" },
    );
  }
});

test("normalized token lifetime is rechecked at high-level proof boundary", async () => {
  await assert.rejects(
    () => prove({
      introspectAccessToken: async () => normalizedProof({ expiresAtUnix: NOW }),
    }),
    { code: "gmail_provider_token_expired" },
  );
  await assert.rejects(
    () => prove({
      introspectAccessToken: async () => normalizedProof({
        expiresAtUnix: NOW + 3_721,
        expiresInSeconds: 3_600,
      }),
    }),
    { code: "gmail_provider_token_validity_incoherent" },
  );
});

test("provider anchor key must be exactly 32 bytes", async () => {
  for (const size of [31, 33]) {
    await assert.rejects(
      () => prove({ anchorKey: Buffer.alloc(size, 1) }),
      { code: "gmail_provider_anchor_key_invalid" },
    );
  }
  const accepted = await prove({ anchorKey: new Uint8Array(32).fill(7) });
  assert.match(accepted.anchor.anchorKeyId, /^gmail-anchor-key\.[a-f0-9]{16}$/);
});

test("subjectDigest uses exact HMAC-SHA256 domain-separated message", async () => {
  const result = await prove();
  const message = [
    "jarvis:gmail-provider-subject:v1",
    INSTANCE_ID,
    LOGICAL_SOURCE_ID,
    "google-oauth2",
    RAW_SUBJECT,
  ].join("\0");
  const expected = `hmac-sha256:${createHmac("sha256", ANCHOR_KEY).update(message, "utf8").digest("hex")}`;
  assert.equal(result.anchor.subjectDigest, expected);
  assert.match(result.anchor.subjectDigest, /^hmac-sha256:[a-f0-9]{64}$/);
});

test("subject HMAC is deterministic for identical inputs", async () => {
  const first = await prove();
  const second = await prove();
  assert.equal(first.anchor.subjectDigest, second.anchor.subjectDigest);
});

test("different provider subject changes subjectDigest", async () => {
  const first = await prove();
  const second = await prove({
    introspectAccessToken: async () => normalizedProof({ subject: "different-provider-subject" }),
  });
  assert.notEqual(first.anchor.subjectDigest, second.anchor.subjectDigest);
});

test("different logicalSourceId changes subjectDigest", async () => {
  const first = await prove();
  const second = await prove({
    logicalSourceId: "gsrc.22222222222222222222222222222222",
  });
  assert.notEqual(first.anchor.subjectDigest, second.anchor.subjectDigest);
});

test("different instanceId changes subjectDigest", async () => {
  const first = await prove();
  const second = await prove({ instanceId: "local-two" });
  assert.notEqual(first.anchor.subjectDigest, second.anchor.subjectDigest);
});

test("different dedicated anchor key changes subjectDigest", async () => {
  const first = await prove();
  const second = await prove({ anchorKey: Buffer.alloc(32, 0xcd) });
  assert.notEqual(first.anchor.subjectDigest, second.anchor.subjectDigest);
});

test("anchorKeyId is deterministic exact SHA-256 key-version identifier", async () => {
  const first = await prove();
  const second = await prove();
  const expected = `gmail-anchor-key.${createHash("sha256")
    .update("jarvis:gmail-provider-anchor-key-id:v1\0", "utf8")
    .update(ANCHOR_KEY)
    .digest("hex")
    .slice(0, 16)}`;
  assert.equal(first.anchor.anchorKeyId, expected);
  assert.equal(second.anchor.anchorKeyId, expected);
});

test("clientBindingId is deterministic and domain-separated from raw client id", async () => {
  const first = await prove();
  const second = await prove();
  const expected = `sha256:${createHash("sha256")
    .update(`jarvis:gmail-provider-client-binding:v1\0${CLIENT_ID}`, "utf8")
    .digest("hex")}`;
  assert.equal(first.anchor.clientBindingId, expected);
  assert.equal(second.anchor.clientBindingId, expected);
  assert.equal(first.anchor.clientBindingId.includes(CLIENT_ID), false);
});

test("attestationRef is deterministic over exact privacy-minimal canonical attestation", async () => {
  const result = await prove();
  const attestation = {
    version: "gmail-provider-identity-attestation-v1",
    proofMethodVersion: "google-oauth2-tokeninfo-post-bearer-v1",
    sourceAccount: result.sourceAccount,
    subjectDigest: result.anchor.subjectDigest,
    anchorKeyId: result.anchor.anchorKeyId,
    clientBindingId: result.anchor.clientBindingId,
    scopeSetId: "gmail-readonly-openid-v1",
    verifiedAtUnix: NOW,
    validUntilUnix: NOW + 3_600,
    provider: "google-oauth2",
    transport: "tokeninfo-post-bearer-v1",
  };
  const expected = `sha256:${createHash("sha256").update(canonicalJson(attestation), "utf8").digest("hex")}`;
  assert.equal(result.anchor.attestationRef, expected);
});

test("anchor timestamps are exact proof time and provider expiry without extension", async () => {
  const result = await prove();
  assert.equal(result.anchor.verifiedAtUnix, NOW);
  assert.equal(result.anchor.validUntilUnix, NOW + 3_600);
});

test("proof method and scope-set identifiers are exact v1 constants", async () => {
  const result = await prove();
  assert.equal(result.anchor.proofMethodVersion, "google-oauth2-tokeninfo-post-bearer-v1");
  assert.equal(result.anchor.scopeSetId, "gmail-readonly-openid-v1");
});

test("successful result contains no raw provider subject, email, access token, refresh token, client secret, or HMAC key", async () => {
  const result = await prove({
    introspectAccessToken: async () => ({
      ...normalizedProof(),
      email: EMAIL,
    }),
  });
  const serialized = JSON.stringify(result);
  for (const canary of [
    RAW_SUBJECT,
    EMAIL,
    ACCESS_TOKEN,
    REFRESH_TOKEN,
    CLIENT_SECRET,
    CLIENT_ID,
    ANCHOR_KEY_HEX,
  ]) {
    assert.equal(serialized.includes(canary), false, `secret leaked: ${canary}`);
  }
});

test("dependency errors are remapped to bounded messages without credential/provider canaries", async () => {
  const dependencyError = Object.assign(new Error(
    `${RAW_SUBJECT} ${EMAIL} ${ACCESS_TOKEN} ${REFRESH_TOKEN} ${CLIENT_SECRET} ${ANCHOR_KEY_HEX}`,
  ), { code: "gmail_provider_subject_unavailable" });

  const error = await captureAsync(() => prove({
    introspectAccessToken: async () => {
      throw dependencyError;
    },
  }));
  assert.equal(error.code, "gmail_provider_subject_unavailable");
  assertPrivacySafe(error);
});

test("token-provider failures are safely mapped without forwarding dependency messages", async () => {
  const error = await captureAsync(() => prove({
    accessTokenProviderFactory() {
      return async () => {
        throw Object.assign(new Error(`${REFRESH_TOKEN} ${CLIENT_SECRET}`), {
          code: "authentication_required",
        });
      };
    },
  }));
  assert.equal(error.code, "gmail_provider_identity_authentication_required");
  assertPrivacySafe(error);
});

test("invalid Jarvis instance or logical source identifiers fail closed before proof output", async () => {
  await assert.rejects(
    () => prove({ instanceId: "local:invalid" }),
    { code: "gmail_provider_identity_invalid_response" },
  );
  await assert.rejects(
    () => prove({ logicalSourceId: "gsrc.invalid" }),
    { code: "gmail_provider_identity_invalid_response" },
  );
});

test("success anchor contains exactly the Foundation anchor fields", async () => {
  const result = await prove();
  assert.deepEqual(Object.keys(result.anchor).sort(), [
    "anchorKeyId",
    "attestationRef",
    "clientBindingId",
    "proofMethodVersion",
    "scopeSetId",
    "sourceAccount",
    "subjectDigest",
    "validUntilUnix",
    "verifiedAtUnix",
    "version",
  ]);
});

async function prove(overrides = {}) {
  return proveGmailProviderIdentityAnchor({
    ...baseInput(),
    accessTokenProviderFactory() {
      return async () => ACCESS_TOKEN;
    },
    introspectAccessToken: async () => normalizedProof(),
    ...overrides,
  });
}

function baseInput() {
  return {
    connectionId: CONNECTION_ID,
    clientId: CLIENT_ID,
    clientSecret: CLIENT_SECRET,
    refreshToken: REFRESH_TOKEN,
    instanceId: INSTANCE_ID,
    logicalSourceId: LOGICAL_SOURCE_ID,
    anchorKey: ANCHOR_KEY,
    nowUnix: NOW,
  };
}

function normalizedProof(patch = {}) {
  return {
    subject: RAW_SUBJECT,
    scopeSet: Object.freeze([SCOPE, OPENID]),
    authorizedParty: CLIENT_ID,
    audience: CLIENT_ID,
    expiresAtUnix: NOW + 3_600,
    expiresInSeconds: 3_600,
    ...patch,
  };
}

function assertPrivacySafe(error) {
  const serialized = `${error?.name}:${error?.code}:${error?.message}`;
  for (const canary of [
    RAW_SUBJECT,
    EMAIL,
    ACCESS_TOKEN,
    REFRESH_TOKEN,
    CLIENT_SECRET,
    CLIENT_ID,
    ANCHOR_KEY_HEX,
    "CALLER_SUPPLIED_ACCESS_TOKEN_CANARY",
  ]) {
    assert.equal(serialized.includes(canary), false, `error leaked canary: ${canary}`);
  }
}

async function captureAsync(fn) {
  try {
    await fn();
    assert.fail("expected Gmail provider identity proof failure");
  } catch (error) {
    if (error?.code === "ERR_ASSERTION") throw error;
    assert.ok(error instanceof GmailProviderIdentityAnchorError);
    return error;
  }
}
