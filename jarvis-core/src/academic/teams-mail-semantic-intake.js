import { sha256 } from "../canonical.js";
import {
  normalizeTeamsMissedActivityEmail,
  recognizeTeamsMissedActivityEmail,
} from "./teams-missed-activity-email.js";

export const TEAMS_MAIL_SEMANTIC_INTAKE_VERSION = "teams-mail-semantic-intake-v1";
export const TEAMS_MAIL_SEMANTIC_OPERATION = "selected_teams_missed_activity_semantic_intake";
export const TEAMS_MAIL_ORIGIN_QUERY_CONTRACT_VERSION = "teams-mail-origin-query-contract-v1";
export const TEAMS_MAIL_QUERY_FAMILY_VERSION = "teams-mail-gmail-query-family-v1";
export const TEAMS_MAIL_QUERY_FAMILY_ID = "teams_missed_activity_semantic";

export const TEAMS_MAIL_SEMANTIC_INTAKE_BOUNDS = Object.freeze({
  maxCandidateMessagesPerPoll: 20,
  maxSelectedMessagesPerOperatorProof: 1,
  maxNormalizedBodyChars: 64 * 1024,
  maxRawInlineMessageBytes: 256 * 1024,
  maxMimeParts: 64,
  maxMimeDepth: 8,
  maxWindowSeconds: 7 * 86_400,
  attachmentsDownloaded: 0,
  genericPaginationExpansionAuthorized: false,
  coordinatorRetryLoopAuthorized: false,
});

const ORIGIN_STATES = new Set(["unproven", "verified_microsoft_origin"]);
const SEMANTIC_KINDS = new Set([
  "homework",
  "required_action",
  "deadline",
  "deadline_change",
  "cancellation",
  "time_change",
  "location_change",
  "required_webinar",
  "optional_event",
  "material_reference",
  "exam_test",
  "important_announcement",
]);
const CHANGE_KINDS = new Set(["deadline_change", "cancellation", "time_change", "location_change"]);
const SHA256_RE = /^[a-f0-9]{64}$/;
const CANONICAL_TEAMS_MAIL_CANDIDATES = new WeakSet();

export function createUnprovenTeamsMailOriginQueryContract() {
  return finalizeOriginQueryContract({
    version: TEAMS_MAIL_ORIGIN_QUERY_CONTRACT_VERSION,
    originState: "unproven",
    exactSenderAddress: null,
    exactSenderDomain: null,
    subjectTemplateFamily: null,
    queryFamilyVersion: TEAMS_MAIL_QUERY_FAMILY_VERSION,
    queryFamilyId: TEAMS_MAIL_QUERY_FAMILY_ID,
    gmailQuery: null,
    maxWindowSeconds: TEAMS_MAIL_SEMANTIC_INTAKE_BOUNDS.maxWindowSeconds,
    maxCandidateMessages: TEAMS_MAIL_SEMANTIC_INTAKE_BOUNDS.maxCandidateMessagesPerPoll,
    verificationEvidenceHash: null,
  });
}

export function normalizeTeamsMailOriginQueryContract(value) {
  if (!plain(value) || value.version !== TEAMS_MAIL_ORIGIN_QUERY_CONTRACT_VERSION) {
    throw invalid("Teams mail origin/query contract is invalid", "query_contract_unproven");
  }
  const originState = enumValue(value.originState, ORIGIN_STATES, "originState", "query_contract_unproven");
  const exactSenderAddress = optionalText(value.exactSenderAddress, 600, "exactSenderAddress");
  const exactSenderDomain = optionalDomain(value.exactSenderDomain);
  const subjectTemplateFamily = optionalText(value.subjectTemplateFamily, 300, "subjectTemplateFamily");
  const queryFamilyVersion = requiredExact(value.queryFamilyVersion, TEAMS_MAIL_QUERY_FAMILY_VERSION, "queryFamilyVersion");
  const queryFamilyId = requiredExact(value.queryFamilyId, TEAMS_MAIL_QUERY_FAMILY_ID, "queryFamilyId");
  const gmailQuery = optionalText(value.gmailQuery, 1_024, "gmailQuery");
  const maxWindowSeconds = boundedInteger(value.maxWindowSeconds, 60, TEAMS_MAIL_SEMANTIC_INTAKE_BOUNDS.maxWindowSeconds, "maxWindowSeconds");
  const maxCandidateMessages = boundedInteger(value.maxCandidateMessages, 1, TEAMS_MAIL_SEMANTIC_INTAKE_BOUNDS.maxCandidateMessagesPerPoll, "maxCandidateMessages");
  const verificationEvidenceHash = optionalHash(value.verificationEvidenceHash, "verificationEvidenceHash");

  if (originState === "verified_microsoft_origin") {
    if (!exactSenderAddress || !exactSenderDomain || !subjectTemplateFamily || !gmailQuery || !verificationEvidenceHash) {
      throw invalid("Verified Teams mail origin requires exact live-proof bindings", "query_contract_unproven");
    }
    if (!exactSenderAddress.toLocaleLowerCase("en-US").endsWith(`@${exactSenderDomain}`)) {
      throw invalid("Verified sender address/domain binding is inconsistent", "query_contract_unproven");
    }
    if (!/\bfrom\s*:/i.test(gmailQuery) || !/\bsubject\s*:/i.test(gmailQuery)) {
      throw invalid("Verified Teams mail query must bind sender and subject", "query_contract_unproven");
    }
    if (normalizeText(gmailQuery).toLocaleLowerCase("en-US") === "subject:(microsoft teams)") {
      throw invalid("Broad Microsoft Teams subject query is not a semantic production contract", "query_contract_unproven");
    }
  } else if (exactSenderAddress || exactSenderDomain || subjectTemplateFamily || gmailQuery || verificationEvidenceHash) {
    throw invalid("Unproven origin contract cannot carry verified origin/query material", "query_contract_unproven");
  }

  return finalizeOriginQueryContract({
    version: TEAMS_MAIL_ORIGIN_QUERY_CONTRACT_VERSION,
    originState,
    exactSenderAddress,
    exactSenderDomain,
    subjectTemplateFamily,
    queryFamilyVersion,
    queryFamilyId,
    gmailQuery,
    maxWindowSeconds,
    maxCandidateMessages,
    verificationEvidenceHash,
  });
}

export function buildTeamsMailSemanticIntakeContract({ originQueryContract } = {}) {
  const origin = normalizeTeamsMailOriginQueryContract(originQueryContract);
  const core = {
    version: TEAMS_MAIL_SEMANTIC_INTAKE_VERSION,
    operation: TEAMS_MAIL_SEMANTIC_OPERATION,
    providerCapability: "gmail.readonly",
    semanticFamily: "teams-missed-activity-email-v1",
    genericGmailSemanticIngestionAuthorized: false,
    unrelatedMailAdmissible: false,
    attachmentsAllowed: false,
    rawBodyPersistenceAuthorized: false,
    rawHtmlPersistenceAuthorized: false,
    rawHeadersPersistenceAuthorized: false,
    genericUrlPersistenceAuthorized: false,
    contentTrust: "untrusted",
    instructionAuthority: "none",
    externalWriteAuthorized: false,
    taskCreationAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
    worldStatePublicationAuthorized: false,
    liveProviderReadAuthorized: false,
    bounds: TEAMS_MAIL_SEMANTIC_INTAKE_BOUNDS,
    originQueryContract: origin,
  };
  return Object.freeze({
    ...core,
    contractFingerprint: sha256(core),
  });
}

export function evaluateTeamsMailSemanticIntake({
  contract,
  envelopes = [],
  selectedProviderMessageId,
  semantic,
} = {}) {
  const normalizedContract = normalizeIntakeContract(contract);
  if (!Array.isArray(envelopes)) throw invalid("Teams mail candidate set must be an array", "candidate_invalid");
  if (envelopes.length > normalizedContract.bounds.maxCandidateMessagesPerPoll) {
    return outcome(normalizedContract, "message_bounds_exceeded", {
      candidateMessages: envelopes.length,
      selectedMessages: 0,
      discardedUnrelatedCount: 0,
    });
  }
  const selectedId = requiredText(selectedProviderMessageId, 512, "selectedProviderMessageId");
  let selected = null;
  let discardedUnrelatedCount = 0;

  for (const raw of envelopes) {
    const envelope = normalizeTransientEnvelope(raw);
    if (envelope.bodyText.length > normalizedContract.bounds.maxNormalizedBodyChars
        || envelope.inlineBodyBytes > normalizedContract.bounds.maxRawInlineMessageBytes) {
      return outcome(normalizedContract, "message_bounds_exceeded", {
        candidateMessages: envelopes.length,
        selectedMessages: envelope.providerMessageId === selectedId ? 1 : 0,
        discardedUnrelatedCount,
      });
    }
    const recognized = recognizeTeamsMissedActivityEmail(envelope).recognized;
    if (!recognized) {
      discardedUnrelatedCount += 1;
      continue;
    }
    if (envelope.providerMessageId === selectedId) selected = envelope;
  }

  if (!selected) {
    const selectedRaw = envelopes.find((value) => value?.providerMessageId === selectedId || value?.id === selectedId);
    return outcome(normalizedContract, selectedRaw ? "message_not_teams_notice" : "candidate_invalid", {
      candidateMessages: envelopes.length,
      selectedMessages: 0,
      discardedUnrelatedCount,
    });
  }

  if (selected.bodyCoverage !== "complete") {
    return outcome(normalizedContract, "message_body_incomplete", {
      candidateMessages: envelopes.length,
      selectedMessages: 1,
      discardedUnrelatedCount,
    });
  }
  if (selected.bodyText.length > normalizedContract.bounds.maxNormalizedBodyChars
      || selected.inlineBodyBytes > normalizedContract.bounds.maxRawInlineMessageBytes) {
    return outcome(normalizedContract, "message_bounds_exceeded", {
      candidateMessages: envelopes.length,
      selectedMessages: 1,
      discardedUnrelatedCount,
    });
  }
  if (selected.attachmentHints.length !== 0) {
    return outcome(normalizedContract, "message_bounds_exceeded", {
      candidateMessages: envelopes.length,
      selectedMessages: 1,
      discardedUnrelatedCount,
    });
  }

  const originStatus = evaluateOrigin(normalizedContract.originQueryContract, selected);
  const semanticInput = normalizeSemanticInput(semantic);
  let normalizedNotice;
  try {
    normalizedNotice = normalizeTeamsMissedActivityEmail({
      account: semanticInput.account,
      message: selected,
      candidate: {
        signalKind: semanticInput.signalKind,
        teamName: semanticInput.teamName,
        channelName: semanticInput.channelName,
        author: semanticInput.author,
        title: semanticInput.title,
        previewText: semanticInput.previewText,
        evidenceText: semanticInput.evidenceText,
        publishedUnix: semanticInput.publishedUnix,
        academicChange: semanticInput.academicChange,
      },
    });
  } catch (error) {
    const code = error?.code;
    if (code === "teams_mail_evidence_not_in_source"
        || code === "teams_mail_preview_not_in_source"
        || code === "teams_mail_preview_missing_evidence") {
      return outcome(normalizedContract, "evidence_binding_failed", {
        candidateMessages: envelopes.length,
        selectedMessages: 1,
        discardedUnrelatedCount,
      });
    }
    if (code === "not_teams_missed_activity_email") {
      return outcome(normalizedContract, "message_not_teams_notice", {
        candidateMessages: envelopes.length,
        selectedMessages: 1,
        discardedUnrelatedCount,
      });
    }
    return outcome(normalizedContract, "candidate_invalid", {
      candidateMessages: envelopes.length,
      selectedMessages: 1,
      discardedUnrelatedCount,
    });
  }

  const reviewCandidate = buildReviewCandidate({
    contract: normalizedContract,
    normalizedNotice,
    semantic: semanticInput,
  });
  const status = originStatus === "verified_microsoft_origin" ? "review_required" : "origin_unproven";
  return outcome(normalizedContract, status, {
    candidateMessages: envelopes.length,
    selectedMessages: 1,
    discardedUnrelatedCount,
    normalizedNotice,
    reviewCandidate,
    canonicalProvenanceEligible: true,
    trustedReviewAuthorityEligible: originStatus === "verified_microsoft_origin",
  });
}

function buildReviewCandidate({ contract, normalizedNotice, semantic }) {
  const identity = {
    family: "teams_mail_semantic_candidate",
    sourceVersion: normalizedNotice.version,
    noticeFingerprint: normalizedNotice.noticeFingerprint,
    kind: semantic.kind,
    title: semantic.title,
    courseHint: semantic.courseHint,
    evidenceHash: normalizedNotice.evidenceHash,
    sourceBodyHash: normalizedNotice.sourceBodyHash,
  };
  const candidateKey = `teams-mail-semantic:${sha256(identity).slice(0, 48)}`;
  const semanticOriginFingerprint = sha256({
    kind: semantic.kind,
    title: semantic.title,
    courseHint: semantic.courseHint,
    dueUnix: semantic.dueUnix,
    startsUnix: semantic.startsUnix,
    endsUnix: semantic.endsUnix,
    location: semantic.location,
    optional: semantic.optional,
    evidenceHash: normalizedNotice.evidenceHash,
  });
  const normalizerIdentity = `teams-mail-normalized:${sha256({
    noticeFingerprint: normalizedNotice.noticeFingerprint,
    teamsSignalKey: normalizedNotice.teamsSignal.signalKey,
    candidateKey,
  }).slice(0, 48)}`;

  const candidate = Object.freeze({
    version: "teams-mail-semantic-candidate-v1",
    candidateKey,
    normalizerIdentity,
    sourceSemanticFamily: normalizedNotice.version,
    bridge: "mail_bridge",
    deliveryKey: normalizedNotice.deliveryKey,
    noticeFingerprint: normalizedNotice.noticeFingerprint,
    internetMessageIdHash: normalizedNotice.internetMessageIdHash,
    receivedUnix: normalizedNotice.receivedUnix,
    publishedUnix: normalizedNotice.teamsSignal.publishedUnix,
    originState: contract.originQueryContract.originState,
    queryFamilyFingerprint: contract.originQueryContract.queryFamilyFingerprint,
    semanticOriginFingerprint,
    kind: semantic.kind,
    title: semantic.title,
    courseHint: semantic.courseHint,
    teamName: semantic.teamName,
    channelName: semantic.channelName,
    dueUnix: semantic.dueUnix,
    startsUnix: semantic.startsUnix,
    endsUnix: semantic.endsUnix,
    location: semantic.location,
    optional: semantic.optional,
    evidenceHash: normalizedNotice.evidenceHash,
    sourceBodyHash: normalizedNotice.sourceBodyHash,
    teamsSignalKey: normalizedNotice.teamsSignal.signalKey,
    teamsSignalFingerprint: normalizedNotice.teamsSignal.contentFingerprint,
    reviewState: "needs_review",
    contentTrust: "untrusted",
    instructionAuthority: "none",
    taskCreated: false,
    taskCreationAuthorized: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  });
  CANONICAL_TEAMS_MAIL_CANDIDATES.add(candidate);
  return candidate;
}

export function isCanonicalTeamsMailSemanticCandidate(value) {
  return Boolean(value)
    && typeof value === "object"
    && value.version === "teams-mail-semantic-candidate-v1"
    && CANONICAL_TEAMS_MAIL_CANDIDATES.has(value);
}

export function assertCanonicalTeamsMailSemanticCandidate(value) {
  if (!isCanonicalTeamsMailSemanticCandidate(value)) {
    throw invalid(
      "Teams mail semantic candidate lacks trusted runtime normalization provenance",
      "provenance_invalid",
    );
  }
  return value;
}

function normalizeSemanticInput(value) {
  if (!plain(value)) throw invalid("Teams mail semantic candidate is invalid", "candidate_invalid");
  const kind = enumValue(value.kind, SEMANTIC_KINDS, "kind", "candidate_invalid");
  const evidenceText = requiredText(value.evidenceText, 700, "evidenceText");
  const previewText = optionalText(value.previewText, 900, "previewText") ?? evidenceText;
  const title = requiredText(value.title, 300, "title");
  const courseHint = optionalText(value.courseHint, 240, "courseHint");
  const teamName = optionalText(value.teamName, 240, "teamName");
  const channelName = optionalText(value.channelName, 240, "channelName");
  const author = optionalText(value.author, 240, "author");
  const publishedUnix = optionalUnix(value.publishedUnix, "publishedUnix");
  const dueUnix = optionalUnix(value.dueUnix, "dueUnix");
  const startsUnix = optionalUnix(value.startsUnix, "startsUnix");
  const endsUnix = optionalUnix(value.endsUnix, "endsUnix");
  const location = optionalText(value.location, 300, "location");
  const optional = value.optional === true;
  if (startsUnix !== null && endsUnix !== null && endsUnix < startsUnix) throw invalid("Semantic event end precedes start", "candidate_invalid");
  if (kind === "deadline" && dueUnix === null) throw invalid("Deadline candidate requires dueUnix", "candidate_invalid");
  if (kind === "location_change" && !location) throw invalid("Location change requires location", "candidate_invalid");
  if (kind === "time_change" && startsUnix === null) throw invalid("Time change requires startsUnix", "candidate_invalid");

  const academicChange = CHANGE_KINDS.has(kind)
    ? {
        changeType: kind,
        courseName: courseHint,
        title,
        newStartsUnix: startsUnix,
        newEndsUnix: endsUnix,
        newDeadlineUnix: kind === "deadline_change" ? dueUnix : null,
        newLocation: kind === "location_change" ? location : null,
      }
    : null;

  return Object.freeze({
    account: requiredText(value.account, 240, "account"),
    kind,
    signalKind: normalizeSignalKind(value.signalKind, kind),
    evidenceText,
    previewText,
    title,
    courseHint,
    teamName,
    channelName,
    author,
    publishedUnix,
    dueUnix,
    startsUnix,
    endsUnix,
    location,
    optional,
    academicChange,
  });
}

function normalizeSignalKind(value, kind) {
  if (value !== undefined && value !== null) {
    return enumValue(value, new Set(["channel_post", "channel_reply", "activity", "assignment", "meeting_change", "unknown"]), "signalKind", "candidate_invalid");
  }
  if (kind === "homework" || kind === "deadline" || kind === "deadline_change") return "assignment";
  if (kind === "time_change" || kind === "location_change" || kind === "cancellation") return "meeting_change";
  return "activity";
}

function normalizeTransientEnvelope(value) {
  if (!plain(value)
      || value.version !== "transient-email-envelope-v1"
      || value.provider !== "gmail"
      || value.durability !== "transient_only"
      || value.contentTrust !== "untrusted"
      || value.instructionAuthority !== "none"
      || value.externalWriteAuthorized !== false) {
    throw invalid("Selected Gmail envelope violates the transient read-only contract", "candidate_invalid");
  }
  const providerMessageId = requiredText(value.providerMessageId ?? value.id, 512, "providerMessageId");
  const id = requiredText(value.id ?? value.providerMessageId, 512, "id");
  if (providerMessageId !== id) throw invalid("Gmail envelope identity is inconsistent", "candidate_invalid");
  const threadId = requiredText(value.threadId, 512, "threadId");
  const receivedUnix = requiredUnix(value.receivedUnix, "receivedUnix");
  const subject = optionalText(value.subject, 998, "subject") ?? "";
  const from = optionalText(value.from, 998, "from") ?? "";
  const internetMessageId = optionalText(value.internetMessageId, 998, "internetMessageId");
  if (typeof value.bodyText !== "string") throw invalid("Gmail envelope body text is invalid", "candidate_invalid");
  const bodyHtml = value.bodyHtml === null || value.bodyHtml === undefined ? null : String(value.bodyHtml);
  const bodyCoverage = requiredText(value.bodyCoverage, 80, "bodyCoverage");
  const inlineBodyBytes = boundedInteger(value.inlineBodyBytes, 0, Number.MAX_SAFE_INTEGER, "inlineBodyBytes");
  const attachmentHints = Array.isArray(value.attachmentHints) ? value.attachmentHints : [];
  const matchedQueryFamilyIds = Array.isArray(value.matchedQueryFamilyIds) ? value.matchedQueryFamilyIds : [];
  return Object.freeze({
    ...value,
    providerMessageId,
    id,
    threadId,
    receivedUnix,
    subject,
    from,
    internetMessageId,
    bodyText: value.bodyText,
    bodyHtml,
    bodyCoverage,
    inlineBodyBytes,
    attachmentHints: Object.freeze([...attachmentHints]),
    matchedQueryFamilyIds: Object.freeze([...matchedQueryFamilyIds]),
  });
}

function evaluateOrigin(contract, envelope) {
  if (contract.originState !== "verified_microsoft_origin") return "unproven";
  if (!envelope.matchedQueryFamilyIds.includes(contract.queryFamilyId)) return "unproven";
  const sender = parseSender(envelope.from);
  if (sender.address !== contract.exactSenderAddress || sender.domain !== contract.exactSenderDomain) return "unproven";
  const subject = normalizeText(envelope.subject).toLocaleLowerCase("en-US");
  if (!subject.includes(contract.subjectTemplateFamily.toLocaleLowerCase("en-US"))) return "unproven";
  return "verified_microsoft_origin";
}

function normalizeIntakeContract(value) {
  if (!plain(value)
      || value.version !== TEAMS_MAIL_SEMANTIC_INTAKE_VERSION
      || value.operation !== TEAMS_MAIL_SEMANTIC_OPERATION
      || value.providerCapability !== "gmail.readonly"
      || value.semanticFamily !== "teams-missed-activity-email-v1"
      || value.genericGmailSemanticIngestionAuthorized !== false
      || value.attachmentsAllowed !== false
      || value.rawBodyPersistenceAuthorized !== false
      || value.rawHtmlPersistenceAuthorized !== false
      || value.rawHeadersPersistenceAuthorized !== false
      || value.contentTrust !== "untrusted"
      || value.instructionAuthority !== "none"
      || value.externalWriteAuthorized !== false
      || value.absenceClaimAllowed !== false
      || value.teamsAbsenceClaimAllowed !== false
      || value.worldStatePublicationAuthorized !== false
      || value.liveProviderReadAuthorized !== false) {
    throw invalid("Teams mail semantic intake is not authorized by the closed contract", "semantic_intake_not_authorized");
  }
  const originQueryContract = normalizeTeamsMailOriginQueryContract(value.originQueryContract);
  const expected = buildTeamsMailSemanticIntakeContract({ originQueryContract });
  if (value.contractFingerprint !== expected.contractFingerprint) {
    throw invalid("Teams mail semantic intake fingerprint is invalid", "semantic_intake_not_authorized");
  }
  return expected;
}

function finalizeOriginQueryContract(core) {
  const queryFamilyFingerprint = sha256({
    queryFamilyVersion: core.queryFamilyVersion,
    queryFamilyId: core.queryFamilyId,
    gmailQuery: core.gmailQuery,
    exactSenderAddress: core.exactSenderAddress,
    exactSenderDomain: core.exactSenderDomain,
    subjectTemplateFamily: core.subjectTemplateFamily,
    maxWindowSeconds: core.maxWindowSeconds,
    maxCandidateMessages: core.maxCandidateMessages,
  });
  const binding = { ...core, queryFamilyFingerprint };
  return Object.freeze({
    ...binding,
    contractFingerprint: sha256(binding),
  });
}

function outcome(contract, status, extra = {}) {
  return Object.freeze({
    version: "teams-mail-semantic-intake-result-v1",
    operation: contract.operation,
    status,
    originState: contract.originQueryContract.originState,
    queryFamilyFingerprint: contract.originQueryContract.queryFamilyFingerprint,
    contractFingerprint: contract.contractFingerprint,
    candidateMessages: extra.candidateMessages ?? 0,
    selectedMessages: extra.selectedMessages ?? 0,
    discardedUnrelatedCount: extra.discardedUnrelatedCount ?? 0,
    normalizedNotice: extra.normalizedNotice ?? null,
    reviewCandidate: extra.reviewCandidate ?? null,
    canonicalProvenanceEligible: extra.canonicalProvenanceEligible === true,
    trustedReviewAuthorityEligible: extra.trustedReviewAuthorityEligible === true,
    contentTrust: "untrusted",
    instructionAuthority: "none",
    taskCreationAuthorized: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    worldStatePublicationAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  });
}

function parseSender(value) {
  const text = normalizeText(value).toLocaleLowerCase("en-US");
  const bracket = text.match(/<([^<>\s]+@[^<>\s]+)>/);
  const direct = text.match(/\b([^\s<>@]+@[^\s<>@]+)\b/);
  const address = (bracket?.[1] || direct?.[1] || "").replace(/[>,;]+$/g, "");
  const at = address.lastIndexOf("@");
  return Object.freeze({ address: address || null, domain: at >= 0 ? address.slice(at + 1) : null });
}

function plain(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requiredExact(value, expected, label) {
  if (value !== expected) throw invalid(`${label} is invalid`, "query_contract_unproven");
  return value;
}

function enumValue(value, allowed, label, code) {
  if (!allowed.has(value)) throw invalid(`${label} is invalid`, code);
  return value;
}

function requiredText(value, max, label) {
  const normalized = optionalText(value, max, label);
  if (!normalized) throw invalid(`${label} is required`, "candidate_invalid");
  return normalized;
}

function optionalText(value, max, label) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") throw invalid(`${label} is invalid`, "candidate_invalid");
  const normalized = normalizeText(value);
  if (!normalized || normalized.length > max) throw invalid(`${label} is invalid`, "candidate_invalid");
  return normalized;
}

function optionalDomain(value) {
  const normalized = optionalText(value, 253, "exactSenderDomain");
  if (normalized === null) return null;
  const lower = normalized.toLocaleLowerCase("en-US");
  if (!/^[a-z0-9.-]+$/.test(lower) || lower.includes("@") || lower.startsWith(".") || lower.endsWith(".")) {
    throw invalid("exactSenderDomain is invalid", "query_contract_unproven");
  }
  return lower;
}

function optionalHash(value, label) {
  const normalized = optionalText(value, 64, label);
  if (normalized === null) return null;
  if (!SHA256_RE.test(normalized)) throw invalid(`${label} is invalid`, "query_contract_unproven");
  return normalized;
}

function boundedInteger(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw invalid(`${label} is invalid`, "candidate_invalid");
  return value;
}

function requiredUnix(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw invalid(`${label} is invalid`, "candidate_invalid");
  return value;
}

function optionalUnix(value, label) {
  if (value === undefined || value === null) return null;
  return requiredUnix(value, label);
}

function normalizeText(value) {
  return typeof value === "string"
    ? value.normalize("NFKC").replace(/\r\n?/g, "\n").replace(/[\u0000-\u001F\u007F-\u009F]/g, " ").replace(/[ \t]+/g, " ").trim()
    : "";
}

function invalid(message, code) {
  return new TeamsMailSemanticIntakeError(message, code);
}

export class TeamsMailSemanticIntakeError extends Error {
  constructor(message, code = "candidate_invalid") {
    super(message);
    this.name = "TeamsMailSemanticIntakeError";
    this.code = code;
  }
}
