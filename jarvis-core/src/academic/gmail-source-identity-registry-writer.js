import { canonicalJson, sha256 } from "../canonical.js";
import { runIngestion } from "../ingest.js";
import { verifyReplay } from "../replay.js";
import { openStore } from "../store.js";
import {
  GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE,
  GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE,
  readGmailSourceIdentityRegistry,
  validateGmailSourceIdentityRegistry,
} from "./gmail-source-identity-registry.js";

export const GMAIL_SOURCE_IDENTITY_REGISTRY_WRITER_VERSION =
  "gmail-source-identity-registry-writer-v1";

const quietLogger = Object.freeze({
  debug() {},
  info() {},
  warn() {},
  error() {},
});

export class GmailSourceIdentityRegistryWriterError extends Error {
  constructor(message, code = "gmail_enrollment_registry_invalid", cause = undefined) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "GmailSourceIdentityRegistryWriterError";
    this.code = code;
  }
}

export async function writeGmailSourceIdentityRegistrySnapshot({
  dbPath,
  instanceId,
  nextRegistry,
  now = () => new Date(),
  createId,
  logger = quietLogger,
} = {}) {
  const normalized = normalizeRegistry(nextRegistry);
  let store;
  try {
    store = openStore(dbPath);
    try {
      readGmailSourceIdentityRegistry({ store, instanceId });
    } catch (cause) {
      if (cause?.code === "gmail_identity_registry_not_verified") {
        throw writerError(
          "gmail_enrollment_registry_not_verified",
          "Gmail source identity registry base is not verified",
          cause,
        );
      }
      throw writerError(
        "gmail_enrollment_registry_invalid",
        "Gmail source identity registry base is invalid",
        cause,
      );
    }

    const registryDigest = sha256(canonicalJson(normalized.entities));
    const adapter = Object.freeze({
      sourceType: GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE,
      sourceAccount: instanceId,
      readOnly: true,
      async read() {
        return {
          complete: true,
          cursor: {
            version: "gmail-source-identity-registry-checkpoint-v1",
            entityCount: normalized.entityCount,
            registryDigest,
          },
          items: normalized.entities.map((entity) => ({
            entityType: entity.entityType,
            entityKey: entity.entityKey,
            payload: entity.payload,
            evidence: {
              source: "gmail_new_source_enrollment_candidate_v1",
              authority: "offline_registry_transition",
            },
          })),
        };
      },
    });

    const result = await runIngestion({
      store,
      adapter,
      config: Object.freeze({ operationMode: "read_only" }),
      logger,
      scope: GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE,
      triggerName: "gmail_new_source_enrollment_registry_commit",
      now,
      ...(typeof createId === "function" ? { createId } : {}),
    });
    if (result.status !== "verified") {
      throw writerError(
        "gmail_enrollment_registry_invalid",
        "Gmail source identity registry write did not finish verified",
      );
    }
    store.close();
    store = null;

    const replay = verifyReplay(dbPath);
    if (replay.matched !== true) {
      throw writerError(
        "gmail_enrollment_replay_mismatch",
        "Gmail source identity registry write is not replay matched",
      );
    }

    store = openStore(dbPath);
    let current;
    try {
      current = readGmailSourceIdentityRegistry({ store, instanceId });
    } catch (cause) {
      throw writerError(
        "gmail_enrollment_registry_not_verified",
        "Committed Gmail source identity registry is not verified",
        cause,
      );
    }

    if (canonicalJson(current.entities) !== canonicalJson(normalized.entities)) {
      throw writerError(
        "gmail_enrollment_registry_invalid",
        "Committed Gmail source identity registry differs from the supplied snapshot",
      );
    }

    return deepFreeze({
      version: GMAIL_SOURCE_IDENTITY_REGISTRY_WRITER_VERSION,
      status: "verified_registry_commit",
      sourceType: GMAIL_SOURCE_IDENTITY_REGISTRY_SOURCE_TYPE,
      sourceAccount: instanceId,
      scope: GMAIL_SOURCE_IDENTITY_REGISTRY_SCOPE,
      runId: result.runId,
      entityCount: normalized.entityCount,
      registryDigest,
      replayMatched: true,
      directSqlAuthorityMutation: false,
      networkUsed: false,
      providerCalled: false,
    });
  } catch (cause) {
    if (cause instanceof GmailSourceIdentityRegistryWriterError) throw cause;
    throw writerError(
      "gmail_enrollment_registry_invalid",
      "Gmail source identity registry writer failed",
      cause,
    );
  } finally {
    try { store?.close(); } catch {}
  }
}

function normalizeRegistry(input) {
  try {
    if (Array.isArray(input)) return validateGmailSourceIdentityRegistry(input);
    if (input && typeof input === "object" && Array.isArray(input.entities)) {
      return validateGmailSourceIdentityRegistry(input.entities);
    }
  } catch (cause) {
    throw writerError(
      "gmail_enrollment_registry_invalid",
      "Supplied Gmail source identity registry is invalid",
      cause,
    );
  }
  throw writerError(
    "gmail_enrollment_registry_invalid",
    "Supplied Gmail source identity registry is invalid",
  );
}

function writerError(code, message, cause = undefined) {
  return new GmailSourceIdentityRegistryWriterError(message, code, cause);
}

function deepFreeze(value) {
  if (!value || typeof value !== "object" || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}
