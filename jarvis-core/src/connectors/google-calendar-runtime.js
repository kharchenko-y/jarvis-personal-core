import { ConfigurationError } from "../config.js";
import { GoogleCalendarClient } from "./google-calendar-client.js";
import { createGoogleOAuthAccessTokenProviderFromEnv } from "./google-oauth-token-provider.js";

export function resolveGoogleCalendarConnectionId(env = process.env) {
  const value = env.GOOGLE_CALENDAR_CONNECTION_ID || "default";
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(value)) {
    throw new ConfigurationError("GOOGLE_CALENDAR_CONNECTION_ID has an invalid format");
  }
  return value;
}

export function hasGoogleCalendarCredentialSet(env = process.env) {
  const accessToken = nonEmpty(env.GOOGLE_CALENDAR_ACCESS_TOKEN);
  if (accessToken) return true;
  return Boolean(
    nonEmpty(env.GOOGLE_OAUTH_CLIENT_ID)
    && nonEmpty(env.GOOGLE_OAUTH_CLIENT_SECRET)
    && nonEmpty(env.GOOGLE_CALENDAR_REFRESH_TOKEN),
  );
}

export function assertGoogleCalendarCredentialSet(env = process.env) {
  if (!hasGoogleCalendarCredentialSet(env)) {
    throw new ConfigurationError(
      "Google Calendar read-only credentials are not configured; run the OAuth bootstrap or provide a short-lived access token",
    );
  }
}

export function createGoogleCalendarClientFromEnv(env = process.env, options = {}) {
  assertGoogleCalendarCredentialSet(env);
  const getAccessToken = createGoogleOAuthAccessTokenProviderFromEnv(env, options.oauth || {});
  return new GoogleCalendarClient({
    getAccessToken,
    ...(options.client || {}),
  });
}

export function googleCalendarSecretValues(env = process.env) {
  return [
    env.GOOGLE_CALENDAR_ACCESS_TOKEN,
    env.GOOGLE_OAUTH_CLIENT_SECRET,
    env.GOOGLE_CALENDAR_REFRESH_TOKEN,
  ].filter((value) => typeof value === "string" && value.length > 0);
}

function nonEmpty(value) {
  return typeof value === "string" && value.length >= 8 ? value : null;
}
