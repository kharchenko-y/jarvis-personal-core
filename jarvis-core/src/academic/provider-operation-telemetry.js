export const PROVIDER_OPERATION_TELEMETRY_VERSION = "provider-operation-telemetry-v1";

const PROVIDER = /^[a-z][a-z0-9_-]{0,39}$/;
const METHOD_KEYS = Object.freeze(["GET", "POST", "OTHER"]);

export class ProviderOperationTelemetryError extends Error {
  constructor(message, code = "provider_operation_telemetry_error", cause) {
    super(message, { cause });
    this.name = "ProviderOperationTelemetryError";
    this.code = code;
  }
}

export function createProviderHttpTelemetry({
  provider,
  fetchImpl = globalThis.fetch,
  maxAttempts = 5_000,
} = {}) {
  if (typeof provider !== "string" || !PROVIDER.test(provider)) {
    throw new ProviderOperationTelemetryError("provider is invalid", "invalid_provider_telemetry_config");
  }
  if (typeof fetchImpl !== "function") {
    throw new ProviderOperationTelemetryError("fetchImpl is required", "invalid_provider_telemetry_config");
  }
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10_000) {
    throw new ProviderOperationTelemetryError("maxAttempts is out of bounds", "invalid_provider_telemetry_config");
  }

  let attempts = 0;
  const methods = { GET: 0, POST: 0, OTHER: 0 };

  const wrappedFetch = async (input, init = undefined) => {
    if (attempts >= maxAttempts) {
      throw new ProviderOperationTelemetryError(
        "Provider HTTP attempt limit reached",
        "provider_http_attempt_limit_reached",
      );
    }
    attempts += 1;
    methods[normalizeMethod(input, init)] += 1;
    return fetchImpl(input, init);
  };

  const snapshot = () => Object.freeze({
    version: PROVIDER_OPERATION_TELEMETRY_VERSION,
    provider,
    httpAttempts: attempts,
    methods: Object.freeze({
      GET: methods.GET,
      POST: methods.POST,
      OTHER: methods.OTHER,
    }),
    maxAttempts,
    limitReached: attempts >= maxAttempts,
    urlsRecorded: false,
    headersRecorded: false,
    bodiesRecorded: false,
    credentialsRecorded: false,
    providerContentRecorded: false,
  });

  return Object.freeze({
    fetchImpl: wrappedFetch,
    snapshot,
  });
}

export function combineProviderHttpTelemetry({
  provider,
  providerHttp,
  oauthHttp = null,
} = {}) {
  const providerSnapshot = requireSnapshot(providerHttp, "providerHttp");
  const oauthSnapshot = oauthHttp === null ? null : requireSnapshot(oauthHttp, "oauthHttp");
  return Object.freeze({
    version: PROVIDER_OPERATION_TELEMETRY_VERSION,
    provider,
    providerHttpAttempts: providerSnapshot.httpAttempts,
    oauthHttpAttempts: oauthSnapshot?.httpAttempts ?? 0,
    totalHttpAttempts: providerSnapshot.httpAttempts + (oauthSnapshot?.httpAttempts ?? 0),
    providerHttpLimitReached: providerSnapshot.limitReached,
    oauthHttpLimitReached: oauthSnapshot?.limitReached ?? false,
    urlsRecorded: false,
    headersRecorded: false,
    bodiesRecorded: false,
    credentialsRecorded: false,
    providerContentRecorded: false,
  });
}

function requireSnapshot(value, name) {
  const snapshot = typeof value?.snapshot === "function" ? value.snapshot() : value;
  if (!snapshot || snapshot.version !== PROVIDER_OPERATION_TELEMETRY_VERSION
    || typeof snapshot.provider !== "string"
    || !Number.isInteger(snapshot.httpAttempts) || snapshot.httpAttempts < 0
    || !Number.isInteger(snapshot.maxAttempts) || snapshot.maxAttempts < 1
    || typeof snapshot.limitReached !== "boolean"
    || !snapshot.methods || typeof snapshot.methods !== "object") {
    throw new ProviderOperationTelemetryError(
      name + " is not valid provider telemetry",
      "invalid_provider_telemetry_snapshot",
    );
  }
  for (const key of METHOD_KEYS) {
    if (!Number.isInteger(snapshot.methods[key]) || snapshot.methods[key] < 0) {
      throw new ProviderOperationTelemetryError(
        name + " has invalid method telemetry",
        "invalid_provider_telemetry_snapshot",
      );
    }
  }
  if (METHOD_KEYS.reduce((sum, key) => sum + snapshot.methods[key], 0) !== snapshot.httpAttempts) {
    throw new ProviderOperationTelemetryError(
      name + " method counts do not match total attempts",
      "invalid_provider_telemetry_snapshot",
    );
  }
  return snapshot;
}

function normalizeMethod(input, init) {
  const method = typeof init?.method === "string"
    ? init.method
    : (typeof input?.method === "string" ? input.method : "GET");
  const normalized = String(method || "GET").toUpperCase();
  if (normalized === "GET" || normalized === "POST") return normalized;
  return "OTHER";
}
