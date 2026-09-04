import assert from "node:assert/strict";
import test from "node:test";
import {
  assertGoogleCalendarCredentialSet,
  googleCalendarSecretValues,
  hasGoogleCalendarCredentialSet,
  resolveGoogleCalendarConnectionId,
} from "../src/connectors/google-calendar-runtime.js";

test("calendar connection id defaults to a privacy-preserving local alias", () => {
  assert.equal(resolveGoogleCalendarConnectionId({}), "default");
});

test("calendar connection id accepts explicit local alias and rejects unsafe values", () => {
  assert.equal(resolveGoogleCalendarConnectionId({ GOOGLE_CALENDAR_CONNECTION_ID: "personal-1" }), "personal-1");
  assert.throws(() => resolveGoogleCalendarConnectionId({ GOOGLE_CALENDAR_CONNECTION_ID: "user@example.com" }), (error) => {
    assert.equal(error.code, "configuration_error");
    return true;
  });
});

test("calendar credential preflight accepts either fixed token or complete refresh credentials", () => {
  assert.equal(hasGoogleCalendarCredentialSet({ GOOGLE_CALENDAR_ACCESS_TOKEN: "access-token-123" }), true);
  assert.equal(hasGoogleCalendarCredentialSet({
    GOOGLE_OAUTH_CLIENT_ID: "client-id-123",
    GOOGLE_OAUTH_CLIENT_SECRET: "client-secret-123",
    GOOGLE_CALENDAR_REFRESH_TOKEN: "refresh-token-123",
  }), true);
  assert.equal(hasGoogleCalendarCredentialSet({
    GOOGLE_OAUTH_CLIENT_ID: "client-id-123",
    GOOGLE_OAUTH_CLIENT_SECRET: "client-secret-123",
  }), false);
});

test("calendar credential preflight fails before provider execution when credentials are incomplete", () => {
  assert.throws(() => assertGoogleCalendarCredentialSet({
    GOOGLE_OAUTH_CLIENT_ID: "client-id-123",
    GOOGLE_OAUTH_CLIENT_SECRET: "client-secret-123",
  }), (error) => {
    assert.equal(error.code, "configuration_error");
    assert.equal(error.message.includes("credentials are not configured"), true);
    return true;
  });
});

test("calendar logger secret list contains credentials but not public client id", () => {
  const secrets = googleCalendarSecretValues({
    GOOGLE_CALENDAR_ACCESS_TOKEN: "access-secret",
    GOOGLE_OAUTH_CLIENT_ID: "public-client-id",
    GOOGLE_OAUTH_CLIENT_SECRET: "client-secret",
    GOOGLE_CALENDAR_REFRESH_TOKEN: "refresh-secret",
  });
  assert.deepEqual(secrets, ["access-secret", "client-secret", "refresh-secret"]);
});
