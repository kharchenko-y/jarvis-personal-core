import {
  EMAIL_REVIEW_AUTHORITY_SCOPE,
  createLocalEmailSemanticReviewAuthorityAdapter,
} from "../adapters/local-email-semantic-review-authority.js";
import { buildEmailSemanticReviewAuthorityReadModel } from "../academic/email-semantic-review-authority-read-model.js";
import { buildEmailSemanticReviewReadModel } from "../academic/email-semantic-review-read-model.js";
import { ConfigurationError, loadConfig } from "../config.js";
import { runIngestion } from "../ingest.js";
import { createLogger } from "../logger.js";
import { openStore } from "../store.js";

let store;
try {
  const config = loadConfig();
  const args = parseArgs(process.argv.slice(2));
  if (!args.applyLocalAuthority) {
    throw new ConfigurationError("Email semantic review authority append requires explicit --apply-local-authority");
  }
  if (!args.reviewDecisionKey) {
    throw new ConfigurationError("Email semantic review authority append requires --review-decision-key");
  }
  if (config.operationMode !== "read_only") {
    throw new ConfigurationError("Email semantic review authority append requires JARVIS_OPERATION_MODE=read_only");
  }
  if (config.allowNetwork !== false) {
    throw new ConfigurationError("Email semantic review authority append requires JARVIS_ALLOW_NETWORK=false");
  }

  const logger = createLogger({ level: config.logLevel });
  store = openStore(config.dbPath);

  const reviewModel = buildEmailSemanticReviewReadModel({
    store,
    account: config.instanceId,
  });
  if (reviewModel.version !== "email-semantic-review-read-model-v1"
      || reviewModel.status !== "verified"
      || reviewModel.durableStateValid !== true
      || reviewModel.decisionIntegrityAvailable !== true
      || !Array.isArray(reviewModel.decisions)) {
    throw new ConfigurationError("Email semantic review decisions must be durable and verified before authority can be recorded");
  }

  const reviewDecision = reviewModel.decisions.find(
    (decision) => decision.reviewDecisionKey === args.reviewDecisionKey,
  ) || null;
  if (!reviewDecision) {
    throw new ConfigurationError("Requested review decision key is not present in the verified durable review set");
  }

  const adapter = createLocalEmailSemanticReviewAuthorityAdapter({
    store,
    account: config.instanceId,
    reviewDecision,
  });
  const result = await runIngestion({
    store,
    config,
    logger,
    scope: EMAIL_REVIEW_AUTHORITY_SCOPE,
    adapter,
    triggerName: "cli_local_email_semantic_review_authority",
  });

  const authorityModel = buildEmailSemanticReviewAuthorityReadModel({
    store,
    account: config.instanceId,
  });
  const authority = authorityModel.records.find(
    (record) => record.reviewDecisionKey === reviewDecision.reviewDecisionKey,
  ) || null;
  if (!authority || authorityModel.status !== "verified" || authorityModel.correlationAuthorityAvailable !== true) {
    throw new ConfigurationError("Recorded email semantic review authority did not verify after append");
  }

  process.stdout.write(`${JSON.stringify({
    ...result,
    authorityEventKey: authority.authorityEventKey,
    authoritySequence: authority.authoritySequence,
    reviewDecisionKey: reviewDecision.reviewDecisionKey,
    decision: reviewDecision.decision,
    scope: reviewDecision.scope,
    authorityTrust: authorityModel.authorityTrust,
    orderingAuthority: authorityModel.orderingAuthority,
    operatorAuthorityRecorded: true,
    localWorldStateMutationAuthorized: true,
    providerReadPerformed: false,
    networkUsed: false,
    providerContentConsumed: false,
    semanticDecisionCreatedByAuthorityGate: false,
    taskCreationAuthorized: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  })}\n`);
} catch (error) {
  process.stderr.write(`${JSON.stringify({
    level: "error",
    event: "jarvis_email_semantic_review_authority_append_failed",
    error_code: error.code || "internal_error",
    message: error.message,
  })}\n`);
  process.exitCode = 1;
} finally {
  store?.close();
}

function parseArgs(args) {
  let applyLocalAuthority = false;
  let reviewDecisionKey = null;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--apply-local-authority") {
      applyLocalAuthority = true;
      continue;
    }
    if (arg === "--review-decision-key") {
      reviewDecisionKey = args[++index] || null;
      if (!reviewDecisionKey) throw new RangeError("--review-decision-key requires a value");
      continue;
    }
    throw new RangeError(`Unknown email semantic review authority argument: ${arg}`);
  }
  return { applyLocalAuthority, reviewDecisionKey };
}
