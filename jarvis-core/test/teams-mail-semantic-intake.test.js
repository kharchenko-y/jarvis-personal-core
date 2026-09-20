import assert from "node:assert/strict";
import test from "node:test";
import { sha256 } from "../src/canonical.js";
import {
  buildTeamsMailSemanticIntakeContract,
  createUnprovenTeamsMailOriginQueryContract,
  evaluateTeamsMailSemanticIntake,
  isCanonicalTeamsMailSemanticCandidate,
  TEAMS_MAIL_SEMANTIC_INTAKE_BOUNDS,
} from "../src/academic/teams-mail-semantic-intake.js";
import {
  createTeamsMailSemanticCandidateProvenance,
  normalizeTeamsMailSemanticCandidateProvenanceRecord,
} from "../src/academic/teams-mail-semantic-candidate-provenance.js";
import {
  compareTeamsMissedActivityIdentity,
} from "../src/academic/teams-missed-activity-email.js";
import {
  createEmailSemanticReviewDecision,
  resolveEmailSemanticReview,
} from "../src/academic/email-semantic-review.js";
import {
  createEmailSemanticReviewAuthorityEvent,
} from "../src/academic/email-semantic-review-authority.js";

const NOW = 1_790_000_000;

function contract() {
  return buildTeamsMailSemanticIntakeContract({
    originQueryContract: createUnprovenTeamsMailOriginQueryContract(),
  });
}

function envelope(overrides = {}) {
  const bodyText = overrides.bodyText ?? [
    "Microsoft Teams",
    "You have missed activity in Microsoft Teams",
    "Norwegian A1",
    "General",
    "Homework: complete exercises 4 and 5 before Monday.",
  ].join("\n");
  return {
    version: "transient-email-envelope-v1",
    provider: "gmail",
    durability: "transient_only",
    providerMessageId: "gmail-teams-1",
    id: "gmail-teams-1",
    threadId: "thread-teams-1",
    internetMessageId: "<teams-1@example.invalid>",
    receivedUnix: NOW,
    internalDateMs: NOW * 1000,
    subject: "You have missed activity in Microsoft Teams",
    from: "Microsoft Teams <teams-notify@example.invalid>",
    bodyText,
    bodyHtml: null,
    bodyCoverage: "complete",
    inlineBodyBytes: Buffer.byteLength(bodyText),
    providerSizeEstimate: Buffer.byteLength(bodyText),
    attachmentHints: [],
    matchedQueryFamilyIds: ["teams_missed_activity_semantic"],
    deliveryIdentity: sha256({ provider: "gmail", providerMessageId: "gmail-teams-1" }),
    contentTrust: "untrusted",
    instructionAuthority: "none",
    externalWriteAuthorized: false,
    recognitionAuthority: "none",
    ...overrides,
  };
}

function semantic(overrides = {}) {
  return {
    account: "gmail.fixture",
    kind: "homework",
    title: "Norwegian homework",
    courseHint: "Norwegian A1",
    teamName: "Norwegian A1",
    channelName: "General",
    author: "Teacher",
    evidenceText: "Homework: complete exercises 4 and 5 before Monday.",
    previewText: "Homework: complete exercises 4 and 5 before Monday.",
    publishedUnix: NOW - 60,
    ...overrides,
  };
}

function run({ envelopes = [envelope()], selectedProviderMessageId = "gmail-teams-1", candidate = semantic() } = {}) {
  return evaluateTeamsMailSemanticIntake({
    contract: contract(),
    envelopes,
    selectedProviderMessageId,
    semantic: candidate,
  });
}

test("fixture 1: valid missed-activity template normalizes offline but origin remains unproven", () => {
  const result = run();
  assert.equal(result.status, "origin_unproven");
  assert.equal(result.canonicalProvenanceEligible, true);
  assert.equal(result.trustedReviewAuthorityEligible, false);
  assert.equal(result.normalizedNotice.version, "teams-missed-activity-email-v1");
  assert.equal(result.normalizedNotice.teamsSignal.version, "teams-signal-v1");
  assert.equal(result.reviewCandidate.version, "teams-mail-semantic-candidate-v1");
  assert.equal(result.reviewCandidate.kind, "homework");
  assert.equal(result.reviewCandidate.originState, "unproven");
  assert.equal(isCanonicalTeamsMailSemanticCandidate(result.reviewCandidate), true);
});

test("fixture 2: forwarded VU/Outlook-style wrapper is recognized only as a delivery marker", () => {
  const message = envelope({
    subject: "Fwd: You have missed activity in Microsoft Teams",
    bodyText: [
      "---------- Forwarded message ----------",
      "From: Microsoft Teams <teams-notify@example.invalid>",
      "Subject: You have missed activity in Microsoft Teams",
      "",
      "Norwegian A1",
      "Homework: complete exercises 4 and 5 before Monday.",
    ].join("\n"),
  });
  message.inlineBodyBytes = Buffer.byteLength(message.bodyText);
  const result = run({ envelopes: [message] });
  assert.equal(result.status, "origin_unproven");
  assert.equal(result.normalizedNotice.forwardingMarkerObserved, true);
  assert.equal(result.originState, "unproven");
});

test("fixture 3: Microsoft Teams text without missed-activity marker is rejected", () => {
  const bodyText = "Microsoft Teams\nNorwegian A1\nHomework: complete exercises 4 and 5 before Monday.";
  const result = run({ envelopes: [envelope({ bodyText, inlineBodyBytes: Buffer.byteLength(bodyText), subject: "Microsoft Teams update" })] });
  assert.equal(result.status, "message_not_teams_notice");
  assert.equal(result.reviewCandidate, null);
});

test("fixture 4: missed-activity wording without Microsoft Teams marker is rejected", () => {
  const bodyText = "You have missed activity\nNorwegian A1\nHomework: complete exercises 4 and 5 before Monday.";
  const result = run({ envelopes: [envelope({ bodyText, inlineBodyBytes: Buffer.byteLength(bodyText), subject: "You have missed activity" })] });
  assert.equal(result.status, "message_not_teams_notice");
});

test("fixture 5: spoofed sender/text cannot promote synthetic origin", () => {
  const result = run({ envelopes: [envelope({ from: "Microsoft Teams <attacker@example.invalid>" })] });
  assert.equal(result.status, "origin_unproven");
  assert.equal(result.reviewCandidate.originState, "unproven");
  assert.equal(result.trustedReviewAuthorityEligible, false);
});

test("fixture 6: body evidence mismatch fails closed", () => {
  const result = run({ candidate: semantic({ evidenceText: "Professor cancelled every class.", previewText: "Professor cancelled every class." }) });
  assert.equal(result.status, "evidence_binding_failed");
  assert.equal(result.reviewCandidate, null);
});

test("fixture 7: preview must itself be contained in the transient source", () => {
  const result = run({ candidate: semantic({ previewText: "Homework: complete exercises 4 and 5 before Monday. Room ZZZ." }) });
  assert.equal(result.status, "evidence_binding_failed");
});

test("fixture 8: oversized selected body is rejected before semantic normalization", () => {
  const bodyText = "Microsoft Teams missed activity\n" + "x".repeat(TEAMS_MAIL_SEMANTIC_INTAKE_BOUNDS.maxNormalizedBodyChars + 1);
  const result = run({ envelopes: [envelope({ bodyText, inlineBodyBytes: Buffer.byteLength(bodyText) })] });
  assert.equal(result.status, "message_bounds_exceeded");
});

test("fixture 9: attachment hints are forbidden for the selected semantic intake", () => {
  const result = run({
    envelopes: [envelope({ attachmentHints: [{ role: "attachment", filename: "private.pdf", externalized: true }] })],
  });
  assert.equal(result.status, "message_bounds_exceeded");
});

test("fixture 10: unrelated messages in the bounded candidate set are discarded, not semantically ingested", () => {
  const unrelatedBody = "Ordinary university newsletter with no Teams activity marker.";
  const unrelated = envelope({
    providerMessageId: "gmail-unrelated",
    id: "gmail-unrelated",
    threadId: "thread-unrelated",
    internetMessageId: "<unrelated@example.invalid>",
    subject: "University newsletter",
    bodyText: unrelatedBody,
    inlineBodyBytes: Buffer.byteLength(unrelatedBody),
  });
  const result = run({ envelopes: [unrelated, envelope()] });
  assert.equal(result.status, "origin_unproven");
  assert.equal(result.candidateMessages, 2);
  assert.equal(result.selectedMessages, 1);
  assert.equal(result.discardedUnrelatedCount, 1);
});

test("fixture 11: same semantic notice in different deliveries is one notice identity", () => {
  const first = run();
  const secondMessage = envelope({
    providerMessageId: "gmail-teams-2",
    id: "gmail-teams-2",
    threadId: "thread-teams-2",
    internetMessageId: "<teams-2@example.invalid>",
    deliveryIdentity: sha256({ provider: "gmail", providerMessageId: "gmail-teams-2" }),
  });
  const second = run({ envelopes: [secondMessage], selectedProviderMessageId: "gmail-teams-2" });
  assert.notEqual(first.normalizedNotice.deliveryKey, second.normalizedNotice.deliveryKey);
  assert.equal(compareTeamsMissedActivityIdentity(first.normalizedNotice, second.normalizedNotice), "same_notice");
});

test("fixture 12: different delivery wrappers can preserve one underlying academic change", () => {
  const sourceBody = [
    "Microsoft Teams",
    "You have missed activity in Microsoft Teams",
    "German B1",
    "Class moved to 14:00.",
  ].join("\n");
  const baseSemantic = semantic({
    kind: "time_change",
    title: "German class",
    courseHint: "German B1",
    teamName: "German B1",
    evidenceText: "Class moved to 14:00.",
    previewText: "Class moved to 14:00.",
    startsUnix: NOW + 3600,
    endsUnix: NOW + 7200,
  });
  const first = run({ envelopes: [envelope({ bodyText: sourceBody, inlineBodyBytes: Buffer.byteLength(sourceBody) })], candidate: baseSemantic });
  const changedWrapper = envelope({
    providerMessageId: "gmail-wrapper-2",
    id: "gmail-wrapper-2",
    threadId: "thread-wrapper-2",
    internetMessageId: "<wrapper-2@example.invalid>",
    bodyText: sourceBody.replace("German B1", "German B1 / Gruppe 1"),
    inlineBodyBytes: Buffer.byteLength(sourceBody.replace("German B1", "German B1 / Gruppe 1")),
  });
  const second = run({
    envelopes: [changedWrapper],
    selectedProviderMessageId: "gmail-wrapper-2",
    candidate: { ...baseSemantic, teamName: "German B1 / Gruppe 1" },
  });
  assert.notEqual(first.normalizedNotice.noticeFingerprint, second.normalizedNotice.noticeFingerprint);
  assert.equal(compareTeamsMissedActivityIdentity(first.normalizedNotice, second.normalizedNotice), "same_academic_change");
});

test("fixture 13: changed semantic candidate cannot inherit the old review fingerprint", () => {
  const result = run();
  const decision = createEmailSemanticReviewDecision({
    candidate: result.reviewCandidate,
    decision: "approve",
    scope: "academic_correlation",
    reviewedBy: "fixture-user",
    reviewedUnix: NOW + 10,
  });
  const changed = Object.freeze({ ...result.reviewCandidate, location: "Room 404" });
  const resolution = resolveEmailSemanticReview({ candidate: changed, reviewDecisions: [decision] });
  assert.equal(resolution.state, "stale_review");
  assert.equal(resolution.academicCorrelationAuthorized, false);
});

test("fixture 14: homework becomes a review-only semantic candidate", () => {
  const result = run();
  assert.equal(result.reviewCandidate.kind, "homework");
  assert.equal(result.reviewCandidate.reviewState, "needs_review");
  assert.equal(result.reviewCandidate.taskCreationAuthorized, false);
});

test("fixture 15: explicit deadline is represented without automatic task authority", () => {
  const dueUnix = NOW + 86_400;
  const result = run({ candidate: semantic({ kind: "deadline", title: "Norwegian reflection deadline", dueUnix }) });
  assert.equal(result.reviewCandidate.kind, "deadline");
  assert.equal(result.reviewCandidate.dueUnix, dueUnix);
  assert.equal(result.reviewCandidate.taskCreated, false);
});

test("fixture 16: cancellation uses the existing academic-change normalizer and remains review-only", () => {
  const bodyText = "Microsoft Teams\nYou have missed activity in Microsoft Teams\nGerman B1\nTomorrow's class is cancelled.";
  const result = run({
    envelopes: [envelope({ bodyText, inlineBodyBytes: Buffer.byteLength(bodyText) })],
    candidate: semantic({
      kind: "cancellation",
      title: "German class",
      courseHint: "German B1",
      teamName: "German B1",
      evidenceText: "Tomorrow's class is cancelled.",
      previewText: "Tomorrow's class is cancelled.",
    }),
  });
  assert.equal(result.normalizedNotice.academicChangeCandidate.changeType, "cancellation");
  assert.equal(result.reviewCandidate.kind, "cancellation");
});

test("fixture 17: time and location changes remain separate bounded review candidates", () => {
  const timeBody = "Microsoft Teams\nYou have missed activity in Microsoft Teams\nGerman B1\nClass starts at 15:00.";
  const time = run({
    envelopes: [envelope({ bodyText: timeBody, inlineBodyBytes: Buffer.byteLength(timeBody) })],
    candidate: semantic({
      kind: "time_change",
      title: "German class",
      courseHint: "German B1",
      evidenceText: "Class starts at 15:00.",
      previewText: "Class starts at 15:00.",
      startsUnix: NOW + 10_800,
    }),
  });
  assert.equal(time.normalizedNotice.academicChangeCandidate.changeType, "time_change");

  const locationBody = "Microsoft Teams\nYou have missed activity in Microsoft Teams\nGerman B1\nClass moved to room 301.";
  const location = run({
    envelopes: [envelope({ bodyText: locationBody, inlineBodyBytes: Buffer.byteLength(locationBody) })],
    candidate: semantic({
      kind: "location_change",
      title: "German class",
      courseHint: "German B1",
      evidenceText: "Class moved to room 301.",
      previewText: "Class moved to room 301.",
      location: "room 301",
    }),
  });
  assert.equal(location.normalizedNotice.academicChangeCandidate.changeType, "location_change");
});

test("fixture 18: webinar and optional event remain explicit semantic kinds", () => {
  for (const [kind, title] of [["required_webinar", "Required webinar"], ["optional_event", "Language café"]]) {
    const text = `Microsoft Teams\nYou have missed activity in Microsoft Teams\nNorwegian A1\n${title} next week.`;
    const result = run({
      envelopes: [envelope({ bodyText: text, inlineBodyBytes: Buffer.byteLength(text) })],
      candidate: semantic({ kind, title, evidenceText: `${title} next week.`, previewText: `${title} next week.`, optional: kind === "optional_event" }),
    });
    assert.equal(result.reviewCandidate.kind, kind);
    assert.equal(result.reviewCandidate.optional, kind === "optional_event");
  }
});

test("fixture 19: material/reference is review-only and stores no provider URL", () => {
  const bodyText = "Microsoft Teams\nYou have missed activity in Microsoft Teams\nNorwegian A1\nNew grammar worksheet uploaded.";
  const result = run({
    envelopes: [envelope({ bodyText, inlineBodyBytes: Buffer.byteLength(bodyText) })],
    candidate: semantic({
      kind: "material_reference",
      title: "Grammar worksheet",
      evidenceText: "New grammar worksheet uploaded.",
      previewText: "New grammar worksheet uploaded.",
    }),
  });
  assert.equal(result.reviewCandidate.kind, "material_reference");
  assert.equal(Object.hasOwn(result.reviewCandidate, "sourceUrl"), false);
});

test("fixture 20: exam/test is a review candidate, never an approved obligation by extraction alone", () => {
  const bodyText = "Microsoft Teams\nYou have missed activity in Microsoft Teams\nGerman B1\nVocabulary test on Friday.";
  const result = run({
    envelopes: [envelope({ bodyText, inlineBodyBytes: Buffer.byteLength(bodyText) })],
    candidate: semantic({
      kind: "exam_test",
      title: "Vocabulary test",
      evidenceText: "Vocabulary test on Friday.",
      previewText: "Vocabulary test on Friday.",
    }),
  });
  assert.equal(result.reviewCandidate.kind, "exam_test");
  assert.equal(result.status, "origin_unproven");
  assert.equal(result.trustedReviewAuthorityEligible, false);
});

test("important announcement is represented explicitly rather than silently becoming a task", () => {
  const bodyText = "Microsoft Teams\nYou have missed activity in Microsoft Teams\nNorwegian A1\nImportant: classroom procedure changed.";
  const result = run({
    envelopes: [envelope({ bodyText, inlineBodyBytes: Buffer.byteLength(bodyText) })],
    candidate: semantic({
      kind: "important_announcement",
      title: "Classroom procedure",
      evidenceText: "Important: classroom procedure changed.",
      previewText: "Important: classroom procedure changed.",
    }),
  });
  assert.equal(result.reviewCandidate.kind, "important_announcement");
  assert.equal(result.reviewCandidate.taskCreationAuthorized, false);
});

test("candidate set is hard bounded to twenty messages", () => {
  const messages = Array.from({ length: 21 }, (_, index) => envelope({
    providerMessageId: `gmail-${index}`,
    id: `gmail-${index}`,
    threadId: `thread-${index}`,
  }));
  const result = run({ envelopes: messages });
  assert.equal(result.status, "message_bounds_exceeded");
});

test("canonical Teams-mail provenance is privacy-minimal and binds the unproven origin state", () => {
  const result = run();
  const event = createTeamsMailSemanticCandidateProvenance({
    candidate: result.reviewCandidate,
    normalizedNotice: result.normalizedNotice,
    recordedUnix: NOW + 20,
  });
  assert.equal(event.version, "teams-mail-semantic-candidate-provenance-v1");
  assert.equal(event.candidateFamily, "teams_mail_semantic_candidate");
  assert.equal(event.originState, "unproven");
  assert.equal(event.sourceOriginVerified, false);
  assert.equal(event.contentTrust, "untrusted");
  assert.equal(event.instructionAuthority, "none");
  assert.equal(event.externalWriteAuthorized, false);
  assert.equal(event.absenceClaimAllowed, false);
  const serialized = JSON.stringify(event);
  for (const forbidden of [
    "Homework: complete exercises 4 and 5 before Monday.",
    "bodyText",
    "bodyHtml",
    "teams-notify@example.invalid",
  ]) assert.equal(serialized.includes(forbidden), false, forbidden);
});

test("trusted operator authority rejects unproven Teams-mail origin provenance", () => {
  const result = run();
  const provenance = createTeamsMailSemanticCandidateProvenance({
    candidate: result.reviewCandidate,
    normalizedNotice: result.normalizedNotice,
    recordedUnix: NOW + 20,
  });
  const record = normalizeTeamsMailSemanticCandidateProvenanceRecord({ ...provenance, provenanceSequence: 7 });
  const decision = createEmailSemanticReviewDecision({
    candidate: result.reviewCandidate,
    decision: "approve",
    scope: "academic_correlation",
    reviewedBy: "fixture-user",
    reviewedUnix: NOW + 30,
  });
  assert.throws(
    () => createEmailSemanticReviewAuthorityEvent({
      reviewDecision: decision,
      candidateProvenance: record,
      recordedUnix: NOW + 40,
    }),
    (error) => error.code === "teams_mail_origin_unproven",
  );
});

test("provenance binds exact candidate fingerprint and rejects changed semantic content", () => {
  const result = run();
  const provenance = createTeamsMailSemanticCandidateProvenance({
    candidate: result.reviewCandidate,
    normalizedNotice: result.normalizedNotice,
    recordedUnix: NOW + 20,
  });
  assert.match(provenance.candidateFingerprint, /^[a-f0-9]{64}$/);
  const decision = createEmailSemanticReviewDecision({
    candidate: result.reviewCandidate,
    decision: "approve",
    scope: "academic_correlation",
    reviewedBy: "fixture-user",
    reviewedUnix: NOW + 30,
  });
  const changed = Object.freeze({ ...result.reviewCandidate, location: "Different room" });
  const changedDecision = createEmailSemanticReviewDecision({
    candidate: changed,
    decision: "approve",
    scope: "academic_correlation",
    reviewedBy: "fixture-user",
    reviewedUnix: NOW + 31,
  });
  assert.notEqual(decision.candidateFingerprint, changedDecision.candidateFingerprint);
});

test("offline contract explicitly forbids generic Gmail semantics, persistence, retries, writes, and absence authority", () => {
  const value = contract();
  assert.equal(value.operation, "selected_teams_missed_activity_semantic_intake");
  assert.equal(value.providerCapability, "gmail.readonly");
  assert.equal(value.semanticFamily, "teams-missed-activity-email-v1");
  assert.equal(value.genericGmailSemanticIngestionAuthorized, false);
  assert.equal(value.rawBodyPersistenceAuthorized, false);
  assert.equal(value.rawHtmlPersistenceAuthorized, false);
  assert.equal(value.rawHeadersPersistenceAuthorized, false);
  assert.equal(value.liveProviderReadAuthorized, false);
  assert.equal(value.worldStatePublicationAuthorized, false);
  assert.equal(value.bounds.maxCandidateMessagesPerPoll, 20);
  assert.equal(value.bounds.maxSelectedMessagesPerOperatorProof, 1);
  assert.equal(value.bounds.maxNormalizedBodyChars, 64 * 1024);
  assert.equal(value.bounds.maxRawInlineMessageBytes, 256 * 1024);
  assert.equal(value.bounds.maxMimeParts, 64);
  assert.equal(value.bounds.maxMimeDepth, 8);
  assert.equal(value.bounds.attachmentsDownloaded, 0);
  assert.equal(value.bounds.genericPaginationExpansionAuthorized, false);
  assert.equal(value.bounds.coordinatorRetryLoopAuthorized, false);
  assert.equal(value.absenceClaimAllowed, false);
  assert.equal(value.teamsAbsenceClaimAllowed, false);
});

test("broad current Gmail Teams query is not encoded as a verified production semantic query", () => {
  const origin = createUnprovenTeamsMailOriginQueryContract();
  assert.equal(origin.originState, "unproven");
  assert.equal(origin.gmailQuery, null);
  assert.equal(origin.exactSenderAddress, null);
  assert.equal(origin.exactSenderDomain, null);
  assert.equal(origin.subjectTemplateFamily, null);
  assert.notEqual(origin.queryFamilyFingerprint, sha256("subject:(Microsoft Teams)"));
});
