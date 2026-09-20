import { canonicalJson, sha256 } from "../canonical.js";
import { fingerprintEmailSemanticCandidate } from "./email-semantic-review.js";
import { assertCanonicalTeamsMailSemanticCandidate } from "./teams-mail-semantic-intake.js";

export const TEAMS_MAIL_CANDIDATE_PROVENANCE_VERSION = "teams-mail-semantic-candidate-provenance-v1";
export const TEAMS_MAIL_CANDIDATE_NORMALIZATION_CONTRACT = "teams-mail-semantic-intake-v1";
export const TEAMS_MAIL_CANDIDATE_FAMILY = "teams_mail_semantic_candidate";
export const TEAMS_MAIL_CANDIDATE_VERSION = "teams-mail-semantic-candidate-v1";

const SHA256_RE = /^[a-f0-9]{64}$/;
const ORIGIN_STATES = new Set(["unproven", "verified_microsoft_origin"]);

export function createTeamsMailSemanticCandidateProvenance({
  candidate,
  normalizedNotice,
  recordedUnix,
} = {}) {
  const canonicalCandidate = assertCanonicalTeamsMailSemanticCandidate(candidate);
  const notice = normalizeNoticeBinding(normalizedNotice);
  assertCandidateNoticeBinding(canonicalCandidate, notice);
  const binding = Object.freeze({
    version: TEAMS_MAIL_CANDIDATE_PROVENANCE_VERSION,
    normalizationContract: TEAMS_MAIL_CANDIDATE_NORMALIZATION_CONTRACT,
    candidateFamily: TEAMS_MAIL_CANDIDATE_FAMILY,
    candidateVersion: TEAMS_MAIL_CANDIDATE_VERSION,
    candidateKeyHash: sha256(canonicalCandidate.candidateKey),
    candidateFingerprint: fingerprintEmailSemanticCandidate(canonicalCandidate),
    noticeFingerprint: notice.noticeFingerprint,
    gmailDeliveryIdentityHash: sha256(notice.deliveryKey),
    sourceMessageHash: notice.internetMessageIdHash,
    sourceBodyHash: notice.sourceBodyHash,
    evidenceHash: notice.evidenceHash,
    normalizerIdentity: canonicalCandidate.normalizerIdentity,
    originState: canonicalCandidate.originState,
    queryFamilyFingerprint: canonicalCandidate.queryFamilyFingerprint,
    semanticOriginFingerprint: canonicalCandidate.semanticOriginFingerprint,
  });
  const provenanceEventKey = `teams-mail-candidate-provenance:${sha256(canonicalJson(binding)).slice(0, 48)}`;
  return Object.freeze({
    ...binding,
    provenanceEventKey,
    recordedUnix: requiredUnix(recordedUnix, "recordedUnix"),
    provenanceTrust: "trusted_local_normalizer_journal",
    sourceOriginVerified: canonicalCandidate.originState === "verified_microsoft_origin",
    contentTrust: "untrusted",
    instructionAuthority: "none",
    taskCreationAuthorized: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  });
}

export function normalizeTeamsMailSemanticCandidateProvenance(value) {
  if (!plain(value)) throw invalid("Teams mail semantic candidate provenance is invalid");
  rejectAuthorityEscalation(value);
  if (value.version !== TEAMS_MAIL_CANDIDATE_PROVENANCE_VERSION
      || value.normalizationContract !== TEAMS_MAIL_CANDIDATE_NORMALIZATION_CONTRACT
      || value.candidateFamily !== TEAMS_MAIL_CANDIDATE_FAMILY
      || value.candidateVersion !== TEAMS_MAIL_CANDIDATE_VERSION) {
    throw invalid("Teams mail semantic candidate provenance version/contract is invalid");
  }
  const binding = Object.freeze({
    version: TEAMS_MAIL_CANDIDATE_PROVENANCE_VERSION,
    normalizationContract: TEAMS_MAIL_CANDIDATE_NORMALIZATION_CONTRACT,
    candidateFamily: TEAMS_MAIL_CANDIDATE_FAMILY,
    candidateVersion: TEAMS_MAIL_CANDIDATE_VERSION,
    candidateKeyHash: requiredHash(value.candidateKeyHash, "candidateKeyHash"),
    candidateFingerprint: requiredHash(value.candidateFingerprint, "candidateFingerprint"),
    noticeFingerprint: requiredHash(value.noticeFingerprint, "noticeFingerprint"),
    gmailDeliveryIdentityHash: requiredHash(value.gmailDeliveryIdentityHash, "gmailDeliveryIdentityHash"),
    sourceMessageHash: optionalHash(value.sourceMessageHash, "sourceMessageHash"),
    sourceBodyHash: requiredHash(value.sourceBodyHash, "sourceBodyHash"),
    evidenceHash: requiredHash(value.evidenceHash, "evidenceHash"),
    normalizerIdentity: requiredText(value.normalizerIdentity, 200, "normalizerIdentity"),
    originState: requiredEnum(value.originState, ORIGIN_STATES, "originState"),
    queryFamilyFingerprint: requiredHash(value.queryFamilyFingerprint, "queryFamilyFingerprint"),
    semanticOriginFingerprint: requiredHash(value.semanticOriginFingerprint, "semanticOriginFingerprint"),
  });
  const expectedKey = `teams-mail-candidate-provenance:${sha256(canonicalJson(binding)).slice(0, 48)}`;
  if (value.provenanceEventKey !== expectedKey) {
    throw invalid("Teams mail semantic candidate provenance key does not match binding", "teams_mail_candidate_provenance_integrity_mismatch");
  }
  const sourceOriginVerified = binding.originState === "verified_microsoft_origin";
  if (value.sourceOriginVerified !== sourceOriginVerified) {
    throw invalid("Teams mail origin verification flag does not match provenance binding", "teams_mail_candidate_provenance_integrity_mismatch");
  }
  return Object.freeze({
    ...binding,
    provenanceEventKey: expectedKey,
    recordedUnix: requiredUnix(value.recordedUnix, "recordedUnix"),
    provenanceTrust: "trusted_local_normalizer_journal",
    sourceOriginVerified,
    contentTrust: "untrusted",
    instructionAuthority: "none",
    taskCreationAuthorized: false,
    externalWriteAuthorized: false,
    gmailWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  });
}

export function normalizeTeamsMailSemanticCandidateProvenanceRecord(value) {
  if (!plain(value)) throw invalid("Teams mail semantic candidate provenance record is invalid", "invalid_teams_mail_candidate_provenance_record");
  const event = normalizeTeamsMailSemanticCandidateProvenance(value);
  if (!Number.isSafeInteger(value.provenanceSequence) || value.provenanceSequence <= 0) {
    throw invalid("Teams mail semantic candidate provenance sequence is invalid", "invalid_teams_mail_candidate_provenance_sequence");
  }
  return Object.freeze({ ...event, provenanceSequence: value.provenanceSequence });
}

export function findTeamsMailSemanticCandidateProvenance({
  provenanceReadModel,
  candidateFamily,
  candidateKey,
  candidateFingerprint,
} = {}) {
  if (!isVerifiedProvenanceModel(provenanceReadModel)) return null;
  if (candidateFamily !== TEAMS_MAIL_CANDIDATE_FAMILY) return null;
  if (typeof candidateKey !== "string" || candidateKey.length === 0) return null;
  if (typeof candidateFingerprint !== "string" || !SHA256_RE.test(candidateFingerprint)) return null;
  const candidateKeyHash = sha256(candidateKey);
  const matches = provenanceReadModel.records
    .map(normalizeTeamsMailSemanticCandidateProvenanceRecord)
    .filter((record) => record.candidateFamily === candidateFamily
      && record.candidateKeyHash === candidateKeyHash
      && record.candidateFingerprint === candidateFingerprint);
  if (matches.length !== 1) return null;
  return matches[0];
}

function normalizeNoticeBinding(value) {
  if (!plain(value) || value.version !== "teams-missed-activity-email-v1") {
    throw invalid("Teams mail provenance requires canonical Teams missed-activity normalization");
  }
  return Object.freeze({
    deliveryKey: requiredText(value.deliveryKey, 600, "deliveryKey"),
    noticeFingerprint: requiredHash(value.noticeFingerprint, "noticeFingerprint"),
    internetMessageIdHash: optionalHash(value.internetMessageIdHash, "internetMessageIdHash"),
    sourceBodyHash: requiredHash(value.sourceBodyHash, "sourceBodyHash"),
    evidenceHash: requiredHash(value.evidenceHash, "evidenceHash"),
    teamsSignalKey: requiredText(value.teamsSignal?.signalKey, 200, "teamsSignal.signalKey"),
    teamsSignalFingerprint: requiredHash(value.teamsSignal?.contentFingerprint, "teamsSignal.contentFingerprint"),
  });
}

function assertCandidateNoticeBinding(candidate, notice) {
  if (candidate.sourceSemanticFamily !== "teams-missed-activity-email-v1"
      || candidate.deliveryKey !== notice.deliveryKey
      || candidate.noticeFingerprint !== notice.noticeFingerprint
      || candidate.internetMessageIdHash !== notice.internetMessageIdHash
      || candidate.sourceBodyHash !== notice.sourceBodyHash
      || candidate.evidenceHash !== notice.evidenceHash
      || candidate.teamsSignalKey !== notice.teamsSignalKey
      || candidate.teamsSignalFingerprint !== notice.teamsSignalFingerprint) {
    throw invalid("Teams mail semantic candidate does not match its canonical normalized notice", "provenance_invalid");
  }
}

function isVerifiedProvenanceModel(model) {
  return Boolean(model)
    && model.version === "teams-mail-semantic-candidate-provenance-read-model-v1"
    && model.status === "verified"
    && model.durableStateValid === true
    && model.candidateProvenanceAvailable === true
    && Array.isArray(model.records);
}

function rejectAuthorityEscalation(value) {
  for (const [key, expected] of [
    ["provenanceTrust", "trusted_local_normalizer_journal"],
    ["contentTrust", "untrusted"],
    ["instructionAuthority", "none"],
    ["taskCreationAuthorized", false],
    ["externalWriteAuthorized", false],
    ["gmailWriteAuthorized", false],
    ["absenceClaimAllowed", false],
    ["teamsAbsenceClaimAllowed", false],
  ]) {
    if (Object.prototype.hasOwnProperty.call(value, key) && value[key] !== expected) {
      throw invalid("Teams mail candidate provenance contains forbidden authority escalation");
    }
  }
}

function plain(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requiredText(value, max, label) {
  if (typeof value !== "string") throw invalid(`${label} is required`);
  const normalized = value.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!normalized || normalized.length > max) throw invalid(`${label} is invalid`);
  return normalized;
}

function requiredHash(value, label) {
  const normalized = requiredText(value, 64, label);
  if (!SHA256_RE.test(normalized)) throw invalid(`${label} is invalid`);
  return normalized;
}

function optionalHash(value, label) {
  if (value === undefined || value === null) return null;
  return requiredHash(value, label);
}

function requiredEnum(value, allowed, label) {
  if (!allowed.has(value)) throw invalid(`${label} is invalid`);
  return value;
}

function requiredUnix(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw invalid(`${label} must be a non-negative safe integer`);
  return value;
}

function invalid(message, code = "provenance_invalid") {
  return new TeamsMailSemanticCandidateProvenanceError(message, code);
}

export class TeamsMailSemanticCandidateProvenanceError extends Error {
  constructor(message, code = "provenance_invalid") {
    super(message);
    this.name = "TeamsMailSemanticCandidateProvenanceError";
    this.code = code;
  }
}
