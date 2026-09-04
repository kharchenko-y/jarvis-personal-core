import { sha256 } from "../canonical.js";

const RECEIPT_VERSION = "gmail-readonly-delivery-receipt-v1";
const MAX_PROVIDER_ID = 512;
const MAX_HEADER = 998;
const MAX_QUERY_FAMILIES = 8;

export class GmailReadonlyReceiptError extends Error {
  constructor(message, code = "invalid_gmail_receipt_source") {
    super(message);
    this.name = "GmailReadonlyReceiptError";
    this.code = code;
  }
}

export function normalizeGmailDeliveryReceipt({ account, envelope } = {}) {
  if (!account || typeof account !== "string") throw new TypeError("Gmail account identifier is required");
  assertEnvelope(envelope);

  const providerMessageId = boundedString(envelope.providerMessageId, MAX_PROVIDER_ID, "providerMessageId", true);
  const threadId = boundedString(envelope.threadId, MAX_PROVIDER_ID, "threadId", true);
  const internetMessageId = boundedString(envelope.internetMessageId, MAX_HEADER, "internetMessageId", false);
  const subject = boundedString(envelope.subject, MAX_HEADER, "subject", false) || "";
  const senderDomain = parseSenderDomain(envelope.from);
  const deliveryKey = sha256({ provider: "gmail", account, providerMessageId });

  return Object.freeze({
    version: RECEIPT_VERSION,
    provider: "gmail",
    deliveryKey,
    providerMessageIdHash: sha256(providerMessageId),
    threadIdHash: sha256(threadId),
    internetMessageIdHash: internetMessageId ? sha256(internetMessageId.toLowerCase()) : null,
    receivedUnix: envelope.receivedUnix,
    subjectHash: sha256(subject),
    senderDomain,
    contentTrust: "untrusted",
    instructionAuthority: "none",
    externalWriteAuthorized: false,
    recognitionAuthority: "none",
    semanticContentPersisted: false,
    rawBodyPersisted: false,
    rawHtmlPersisted: false,
    rawHeadersPersisted: false,
    rawAddressesPersisted: false,
    urlsPersisted: false,
    attachmentsDownloaded: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  });
}

export function buildGmailReceiptEvidence({ envelope, plan } = {}) {
  assertEnvelope(envelope);
  if (!plan || typeof plan !== "object" || typeof plan.planFingerprint !== "string") {
    throw new GmailReadonlyReceiptError("Gmail query plan is required for receipt evidence", "invalid_gmail_receipt_plan");
  }
  const queryFamilyIds = normalizeQueryFamilyIds(envelope.matchedQueryFamilyIds);
  return Object.freeze({
    provider: "gmail",
    contract: RECEIPT_VERSION,
    queryPlanFingerprint: plan.planFingerprint,
    acquisitionWindowStartUnix: plan.windowStartUnix,
    acquisitionWindowEndUnix: plan.windowEndUnix,
    matchedQueryFamilyIds: Object.freeze(queryFamilyIds),
    coverageClaim: "gmail_query_scope_only",
    semanticRecognitionPerformed: false,
    contentTrust: "untrusted",
    instructionAuthority: "none",
    externalWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  });
}

function assertEnvelope(envelope) {
  if (!envelope || typeof envelope !== "object") {
    throw new GmailReadonlyReceiptError("Transient Gmail envelope is required");
  }
  if (envelope.version !== "transient-email-envelope-v1" || envelope.provider !== "gmail") {
    throw new GmailReadonlyReceiptError("Unsupported Gmail envelope contract");
  }
  if (envelope.durability !== "transient_only") {
    throw new GmailReadonlyReceiptError("Gmail source envelope must remain transient-only");
  }
  if (envelope.contentTrust !== "untrusted"
    || envelope.instructionAuthority !== "none"
    || envelope.externalWriteAuthorized !== false
    || envelope.recognitionAuthority !== "none") {
    throw new GmailReadonlyReceiptError("Gmail source envelope authority contract is invalid");
  }
  if (!Number.isInteger(envelope.receivedUnix) || envelope.receivedUnix < 0) {
    throw new GmailReadonlyReceiptError("Gmail received timestamp is invalid");
  }
}

function normalizeQueryFamilyIds(values) {
  if (!Array.isArray(values) || values.length > MAX_QUERY_FAMILIES) {
    throw new GmailReadonlyReceiptError("Gmail matched query-family list is invalid");
  }
  const normalized = values.map((value) => {
    if (typeof value !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(value)) {
      throw new GmailReadonlyReceiptError("Gmail query-family id is invalid");
    }
    return value;
  });
  return [...new Set(normalized)].sort();
}

function parseSenderDomain(value) {
  const text = typeof value === "string" ? value.trim().toLowerCase() : "";
  const bracketMatch = text.match(/<([^<>\s]+@[^<>\s]+)>/);
  const directMatch = text.match(/\b([^\s<>@]+@[^\s<>@]+)\b/);
  const address = (bracketMatch?.[1] || directMatch?.[1] || "").replace(/[>,;]+$/g, "");
  const at = address.lastIndexOf("@");
  if (at < 0) return null;
  const domain = address.slice(at + 1).toLowerCase();
  return /^[a-z0-9.-]+$/i.test(domain) && domain.length <= 253 ? domain : null;
}

function boundedString(value, maxLength, field, required) {
  if (value === null || value === undefined || value === "") {
    if (required) throw new GmailReadonlyReceiptError(`${field} is required`);
    return null;
  }
  if (typeof value !== "string" || value.length > maxLength || /\r|\n|\0/.test(value)) {
    throw new GmailReadonlyReceiptError(`${field} is invalid`);
  }
  return value.trim();
}
