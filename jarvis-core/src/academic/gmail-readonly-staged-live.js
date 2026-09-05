import { openStore } from "../store.js";
import { runIngestion } from "../ingest.js";
import { createGmailReadonlyReceiptsAdapter } from "../adapters/gmail-readonly-receipts.js";
import {
  verifyGmailReadonlyStageAfterExecution,
  verifyGmailReadonlyStagePreExecution,
} from "./gmail-readonly-stage.js";

export const GMAIL_READONLY_STAGED_LIVE_VERSION = "gmail-readonly-staged-live-v1";
const SCOPE = "academic_mail_receipts";

export async function runGmailReadonlyStagedLive({
  stagePath,
  manifestPath = null,
  sourceAccount,
  client,
  logger,
  lookbackDays = 7,
} = {}) {
  if (!client || typeof client.listMessages !== "function" || typeof client.getMessage !== "function") {
    throw new TypeError("Gmail read-only client is required");
  }
  if (!logger || typeof logger.info !== "function" || typeof logger.warn !== "function" || typeof logger.error !== "function") {
    throw new TypeError("Bounded logger is required");
  }
  if (!Number.isInteger(lookbackDays) || lookbackDays < 1 || lookbackDays > 14) {
    throw new RangeError("lookbackDays must be between 1 and 14");
  }

  verifyGmailReadonlyStagePreExecution({ stagePath, manifestPath });

  let store = null;
  let result;
  try {
    store = openStore(stagePath);
    const adapter = createGmailReadonlyReceiptsAdapter({
      client,
      account: sourceAccount,
      store,
      bootstrapLookbackSeconds: lookbackDays * 86_400,
    });
    result = await runIngestion({
      store,
      adapter,
      config: Object.freeze({ operationMode: "read_only", allowNetwork: true }),
      logger,
      scope: SCOPE,
      triggerName: "gmail_readonly_receipts_staged_live",
    });
  } finally {
    store?.close();
  }

  if (result?.status !== "verified") {
    throw new Error("Gmail staged ingestion did not finish verified");
  }

  const verified = verifyGmailReadonlyStageAfterExecution({
    stagePath,
    manifestPath,
    account: sourceAccount,
  });
  if (verified.status !== "verified_stage_evidence") {
    const error = new Error("Gmail staged evidence did not pass offline verification");
    error.code = "gmail_stage_evidence_invalid";
    throw error;
  }

  return Object.freeze({
    version: GMAIL_READONLY_STAGED_LIVE_VERSION,
    status: verified.status,
    sourceAccount,
    lookbackDays,
    inserted: result.inserted || 0,
    duplicates: result.duplicates || 0,
    changed: result.changed || 0,
    restored: result.restored || 0,
    removed: result.removed || 0,
    sourceWorldStateUnchanged: verified.sourceWorldStateUnchanged,
    nonGmailStateUnchanged: verified.nonGmailStateUnchanged,
    stageReplayMatched: verified.stageReplayMatched,
    stageReplayDigest: verified.stageReplayDigest,
    databaseIntegrity: verified.databaseIntegrity,
    schemaVersion: verified.schemaVersion,
    activeLocks: verified.activeLocks,
    gmailVerifierStatus: verified.gmailVerifierStatus,
    entityCount: verified.entityCount,
    receiptCount: verified.receiptCount,
    healthCount: verified.healthCount,
    healthState: verified.healthState,
    zeroMatchingMessages: verified.zeroMatchingMessages,
    scopeComplete: verified.scopeComplete,
    checkpointPresent: verified.checkpointPresent,
    checkpointValid: verified.checkpointValid,
    queryContractBound: verified.queryContractBound,
    bootstrapProvenancePresent: verified.bootstrapProvenancePresent,
    projectionStatus: verified.projectionStatus,
    projectionValid: verified.projectionValid,
    replayEligible: verified.replayEligible,
    verificationLineageValid: verified.verificationLineageValid,
    failureCodes: verified.failureCodes,
    providerContentPersistedToStage: true,
    providerContentPersistedToProduction: false,
    providerContentReturnedToOperator: false,
    providerContentLogged: false,
    rawBodyPersisted: false,
    rawHtmlPersisted: false,
    rawHeadersPersisted: false,
    rawAddressesPersisted: false,
    urlsPersisted: false,
    attachmentsDownloaded: false,
    contentTrust: "untrusted",
    instructionAuthority: "none",
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    productionWorldStateWriteAuthorized: false,
    stagePromotionAuthorized: false,
  });
}
