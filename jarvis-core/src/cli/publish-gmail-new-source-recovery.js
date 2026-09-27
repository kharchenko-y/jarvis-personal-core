import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const VERSION = "gmail-live-recovery-publish-v1";
const WRITE_FLAG_NAMES = Object.freeze([
  "JARVIS_EXTERNAL_WRITE_AUTHORIZED",
  "JARVIS_ALLOW_WRITES",
  "JARVIS_ALLOW_EXTERNAL_WRITES",
]);
const CREDENTIAL_ENV_NAMES = Object.freeze([
  "GMAIL_READONLY_ACCESS_TOKEN",
  "GMAIL_ACCESS_TOKEN",
  "GMAIL_OAUTH_CLIENT_ID",
  "GMAIL_OAUTH_CLIENT_SECRET",
  "GMAIL_READONLY_REFRESH_TOKEN",
  "GMAIL_REFRESH_TOKEN",
  "GOOGLE_GMAIL_ACCESS_TOKEN",
  "GOOGLE_GMAIL_REFRESH_TOKEN",
]);

export async function publishGmailNewSourceRecovery({
  argv = process.argv.slice(2),
  env = process.env,
  dependencies = null,
} = {}) {
  assertOfflineParentBoundary(env);
  const args = parseArgs(argv);
  assertRegularFile(args.publicationManifestPath);

  const deps = dependencies || await loadDependencies();
  const base = deps.verifyGmailNewSourceEnrollmentPublicationBase({
    publicationManifestPath: args.publicationManifestPath,
  });
  if (!base
    || base.status !== "verified_publication_base"
    || typeof base.sourcePath !== "string"
    || typeof base.sourceReplayDigest !== "string"
    || typeof base.candidateReplayDigest !== "string") {
    throw failure("publication_base_invalid", "Publication base verification returned invalid evidence");
  }

  const sequence = [];
  let owner = null;
  let barrier = null;
  let apply = null;
  let completionStarted = false;
  let completion = null;
  let releaseStarted = false;
  let release = null;

  try {
    owner = await deps.acquireWorldStateOwnership({
      dbPath: base.sourcePath,
      initialReplayDigest: base.sourceReplayDigest,
    });
    sequence.push("owner");

    barrier = await deps.establishWorldStatePublicationBarrier({
      dbPath: base.sourcePath,
      ownerProof: owner.ownerProof,
    });
    sequence.push("barrier");

    apply = deps.executeGmailNewSourceEnrollmentPublication({
      publicationManifestPath: args.publicationManifestPath,
      ownerProof: owner.ownerProof,
      publicationBarrierId: barrier.barrierId,
    });
    sequence.push("apply");

    if (!apply
      || apply.status !== "verified_production_enrollment_state"
      || apply.replayDigest !== base.candidateReplayDigest
      || apply.callerMustCompletePublicationGeneration !== true) {
      throw failure("publication_apply_invalid", "Publication apply returned invalid successor evidence");
    }

    completionStarted = true;
    completion = await deps.completeWorldStatePublication({
      dbPath: base.sourcePath,
      ownerProof: owner.ownerProof,
      publicationBarrierId: barrier.barrierId,
      nextReplayDigest: apply.replayDigest,
    });
    sequence.push("complete");
    if (completion.completed !== true
      || completion.expectedReplayDigest !== apply.replayDigest) {
      throw failure("publication_completion_invalid", "Publication generation completion returned invalid evidence");
    }

    releaseStarted = true;
    release = await deps.releaseWorldStateOwnership({
      dbPath: base.sourcePath,
      ownerProof: owner.ownerProof,
      finalReplayDigest: apply.replayDigest,
    });
    sequence.push("release");
    if (release.released !== true || release.finalReplayDigest !== apply.replayDigest) {
      throw failure("ownership_release_invalid", "World State ownership release returned invalid evidence");
    }

    const verified = deps.verifyGmailNewSourceEnrollmentPublication({
      publicationManifestPath: args.publicationManifestPath,
    });
    sequence.push("verify");
    if (!verified
      || verified.status !== "verified_production_enrollment_state"
      || verified.replayDigest !== apply.replayDigest
      || verified.logicalSourceId !== base.logicalSourceId
      || verified.bindingRevision !== base.bindingRevision
      || verified.newSourceAccount !== base.newSourceAccount) {
      throw recoveryFailure("Post-release production verification is ambiguous");
    }

    const backupRetained = fs.existsSync(base.backupPath);
    const originalArchiveRetained = fs.existsSync(base.originalArchivePath);
    if (!backupRetained || !originalArchiveRetained) {
      throw recoveryFailure("Required publication recovery artifacts are not retained");
    }

    return Object.freeze({
      version: VERSION,
      status: "published",
      logicalSourceId: base.logicalSourceId,
      bindingRevision: base.bindingRevision,
      newSourceAccount: base.newSourceAccount,
      replayDigest: apply.replayDigest,
      sequence: Object.freeze([...sequence]),
      backupRetained,
      originalArchiveRetained,
      ownerProofPersisted: false,
      ownerProofPrinted: false,
      networkUsed: false,
      providerCalled: false,
      retryAttempted: false,
    });
  } catch (cause) {
    const successorMayExist = apply !== null || completionStarted || completion !== null
      || releaseStarted || release !== null;
    if (!successorMayExist && owner?.ownerProof) {
      const cleaned = await tryCleanupOriginal({
        deps,
        base,
        publicationManifestPath: args.publicationManifestPath,
        ownerProof: owner.ownerProof,
        publicationBarrierId: barrier?.barrierId || null,
      });
      if (cleaned) {
        throw failure(
          safeDependencyCode(cause) || "publication_failed_original_restored",
          "Publication failed before successor generation and original authority was safely released",
          cause,
        );
      }
    }

    throw recoveryFailure(
      "Publication state requires explicit recovery; no retry or old-generation abort was attempted",
      cause,
    );
  }
}

async function tryCleanupOriginal({
  deps,
  base,
  publicationManifestPath,
  ownerProof,
  publicationBarrierId,
}) {
  try {
    const verifiedBase = deps.verifyGmailNewSourceEnrollmentPublicationBase({
      publicationManifestPath,
      ownerProof,
      publicationBarrierId,
    });
    if (verifiedBase.sourceReplayDigest !== base.sourceReplayDigest) return false;

    if (publicationBarrierId !== null) {
      const aborted = await deps.abortWorldStatePublication({
        dbPath: base.sourcePath,
        ownerProof,
        publicationBarrierId,
      });
      if (aborted.aborted !== true || aborted.expectedReplayDigest !== base.sourceReplayDigest) {
        return false;
      }
    }

    const released = await deps.releaseWorldStateOwnership({
      dbPath: base.sourcePath,
      ownerProof,
      finalReplayDigest: base.sourceReplayDigest,
    });
    return released.released === true
      && released.finalReplayDigest === base.sourceReplayDigest;
  } catch {
    return false;
  }
}

async function loadDependencies() {
  const [publication, ownership] = await Promise.all([
    import("../academic/gmail-new-source-enrollment-publication.js"),
    import("../world-state-access-ownership.js"),
  ]);
  return Object.freeze({
    verifyGmailNewSourceEnrollmentPublicationBase:
      publication.verifyGmailNewSourceEnrollmentPublicationBase,
    executeGmailNewSourceEnrollmentPublication:
      publication.executeGmailNewSourceEnrollmentPublication,
    verifyGmailNewSourceEnrollmentPublication:
      publication.verifyGmailNewSourceEnrollmentPublication,
    acquireWorldStateOwnership: ownership.acquireWorldStateOwnership,
    establishWorldStatePublicationBarrier: ownership.establishWorldStatePublicationBarrier,
    completeWorldStatePublication: ownership.completeWorldStatePublication,
    abortWorldStatePublication: ownership.abortWorldStatePublication,
    releaseWorldStateOwnership: ownership.releaseWorldStateOwnership,
  });
}

function parseArgs(argv) {
  if (argv.length !== 2 || argv[0] !== "--publication-manifest" || !argv[1]) {
    throw failure("invalid_argument", "Publish requires exactly --publication-manifest <absolute path>");
  }
  return Object.freeze({
    publicationManifestPath: absolute(argv[1], "publication-manifest"),
  });
}

function assertOfflineParentBoundary(env) {
  if (env.JARVIS_OPERATION_MODE !== "halt") {
    throw failure("unsafe_operation_mode", "Recovery publication requires halt mode");
  }
  if (env.JARVIS_ALLOW_NETWORK !== "false") {
    throw failure("network_not_disabled", "Recovery publication requires disabled networking");
  }
  if (CREDENTIAL_ENV_NAMES.some((name) => hasValue(env[name]))) {
    throw failure("provider_credentials_present", "Provider credentials are forbidden during recovery publication");
  }
  if (WRITE_FLAG_NAMES.some((name) => Object.hasOwn(env, name))) {
    throw failure("external_write_flag_present", "External write flags must be absent");
  }
}

function assertRegularFile(filePath) {
  let stat;
  try { stat = fs.statSync(filePath); }
  catch (cause) { throw failure("publication_manifest_missing", "Publication manifest is unavailable", cause); }
  if (!stat.isFile()) throw failure("publication_manifest_invalid", "Publication manifest must be a regular file");
}

function absolute(value, name) {
  if (typeof value !== "string" || value.length < 1 || value.length > 4096 || !path.isAbsolute(value)) {
    throw failure("invalid_argument", name + " must be a bounded absolute path");
  }
  return path.resolve(value);
}

function hasValue(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function safeDependencyCode(error) {
  return typeof error?.code === "string" && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(error.code)
    ? error.code
    : null;
}

function failure(code, message, cause = undefined) {
  const error = new Error(message, cause === undefined ? undefined : { cause });
  error.name = "GmailLiveRecoveryOperatorError";
  error.code = code;
  return error;
}

function recoveryFailure(message, cause = undefined) {
  return failure("recovery_required", message, cause);
}

function safeCode(error) {
  return safeDependencyCode(error) || "gmail_live_recovery_publish_failed";
}

export function isMainModule(metaUrl, argvPath) {
  return Boolean(argvPath && metaUrl === pathToFileURL(argvPath).href);
}

if (isMainModule(import.meta.url, process.argv[1])) {
  try {
    const result = await publishGmailNewSourceRecovery();
    process.stdout.write(JSON.stringify(result) + "\n");
  } catch (error) {
    process.stderr.write(JSON.stringify({
      version: VERSION,
      status: error?.code === "recovery_required" ? "recovery_required" : "publication_failed",
      errorCode: safeCode(error),
      ownerProofPersisted: false,
      ownerProofPrinted: false,
      networkUsed: false,
      providerCalled: false,
      retryAttempted: false,
      secretValuesPrinted: false,
    }) + "\n");
    process.exitCode = 1;
  }
}
