import { buildEmailSemanticReviewReadModel } from "../academic/email-semantic-review-read-model.js";
import { ConfigurationError, loadConfig } from "../config.js";
import { openReadOnlyStore } from "../read-only-store.js";

let store;
try {
  const config = loadConfig();
  if (config.allowNetwork !== false) {
    throw new ConfigurationError("Email semantic review status requires JARVIS_ALLOW_NETWORK=false");
  }
  const args = parseArgs(process.argv.slice(2));
  const account = args.account || config.instanceId;
  store = openReadOnlyStore(config.dbPath);
  const model = buildEmailSemanticReviewReadModel({ store, account });
  process.stdout.write(`${JSON.stringify({
    version: "email-semantic-review-status-cli-v1",
    status: model.status,
    decisionCount: model.decisionCount,
    durableStateValid: model.durableStateValid,
    contractFailureCodes: model.contractFailureCodes,
    correlationAuthorityAvailable: model.correlationAuthorityAvailable,
    authorityMode: model.authorityMode,
    projectionStatus: model.projection.status,
    limitations: model.limitations,
    databaseReadOnly: store.databaseReadOnly === true,
    providerReadPerformed: false,
    networkUsed: false,
    credentialsLoaded: false,
    taskCreationAuthorized: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  })}\n`);
} catch (error) {
  process.stderr.write(`${JSON.stringify({
    level: "error",
    event: "jarvis_email_semantic_review_status_failed",
    error_code: error.code || "internal_error",
    message: error.message,
  })}\n`);
  process.exitCode = 1;
} finally {
  store?.close();
}

function parseArgs(args) {
  let account = null;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--account") {
      account = args[++index] || null;
      if (!account || account.length > 256) throw new RangeError("--account requires a bounded value");
      continue;
    }
    throw new RangeError(`Unknown email semantic review status argument: ${arg}`);
  }
  return { account };
}
