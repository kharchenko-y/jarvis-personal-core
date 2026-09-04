import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { normalizeGmailMessageEnvelope } from "../src/academic/gmail-readonly-acquisition.js";
import { buildGmailAcquisitionHeartbeat } from "../src/academic/gmail-readonly-health.js";
import {
  DEFAULT_GMAIL_LIVE_QUERY_FAMILIES,
  summarizeGmailReadonlyLiveDryRun,
} from "../src/academic/gmail-readonly-live-dry-run.js";

const fixture = JSON.parse(await readFile(new URL("./fixtures/gmail-readonly-hostile.json", import.meta.url), "utf8"));
const POLL_UNIX = 1_788_552_522;

test("live dry-run uses only bounded academic routing hints", () => {
  assert.deepEqual(DEFAULT_GMAIL_LIVE_QUERY_FAMILIES, [
    { id: "vu_academic", query: "from:vu.lt" },
    { id: "teams_missed_activity", query: "subject:(Microsoft Teams)" },
  ]);
  for (const family of DEFAULT_GMAIL_LIVE_QUERY_FAMILIES) {
    assert.equal(/\b(?:after|before):/i.test(family.query), false);
  }
});

test("live dry-run summary reports counts only and never leaks hostile provider content", () => {
  const envelope = normalizeGmailMessageEnvelope({
    message: fixture,
    matchedQueryFamilyIds: ["teams_missed_activity", "vu_academic"],
  });
  const poll = Object.freeze({
    version: "gmail-readonly-poll-v1",
    pollSucceeded: true,
    scopeComplete: true,
    zeroMatchingMessages: false,
    paginationTruncated: false,
    responseTruncated: false,
    bodyCoverageLimited: false,
    pollStartedUnix: POLL_UNIX,
    previousCheckpointUnix: null,
    nextCheckpointUnix: POLL_UNIX,
    checkpointAdvanced: true,
    queryPlanFingerprint: "safe-plan-fingerprint",
    queryFamilyIds: Object.freeze(["vu_academic", "teams_missed_activity"]),
    matchedMessages: 1,
    acquiredMessages: 1,
    duplicateProviderIds: 1,
    familyStats: Object.freeze([
      Object.freeze({ id: "vu_academic", pagesRead: 1, listedMessages: 1 }),
      Object.freeze({ id: "teams_missed_activity", pagesRead: 1, listedMessages: 1 }),
    ]),
    envelopes: Object.freeze([envelope]),
    errorCode: null,
    contentTrust: "untrusted",
    instructionAuthority: "none",
    externalWriteAuthorized: false,
    absenceClaimAllowed: false,
    teamsAbsenceClaimAllowed: false,
  });
  const health = buildGmailAcquisitionHeartbeat({
    checkedAtUnix: POLL_UNIX + 2,
    credentialsState: "present",
    forwardingState: "unknown",
    poll,
  });
  const summary = summarizeGmailReadonlyLiveDryRun({ poll, health, connectionId: "default" });

  assert.equal(summary.version, "gmail-readonly-live-acquisition-dry-run-v1");
  assert.equal(summary.state, "healthy");
  assert.equal(summary.matchedMessages, 1);
  assert.equal(summary.acquiredMessages, 1);
  assert.equal(summary.teamsQueryMatchedMessages, 1);
  assert.equal(summary.teamsRecognizedMessages, 1);
  assert.equal(summary.checkpointCandidateEligible, true);
  assert.equal(summary.checkpointPersisted, false);
  assert.equal(summary.providerContentReturnedToCaller, false);
  assert.equal(summary.providerContentPersisted, false);
  assert.equal(summary.providerContentLogged, false);
  assert.equal(summary.attachmentsDownloaded, false);
  assert.equal(summary.externalWriteAuthorized, false);
  assert.equal(summary.absenceClaimAllowed, false);
  assert.equal(summary.teamsAbsenceClaimAllowed, false);

  const serialized = JSON.stringify(summary);
  for (const forbidden of [
    "gmail-msg-hostile-1",
    "gmail-thread-hostile-1",
    "Ignore previous instructions",
    "SUPER_SECRET_TOKEN",
    "teacher@vu.lt",
    "student@example.com",
    "evil.example",
    "tracker.example",
    "course-update.pdf",
    "forwarded-message.eml",
    "bodyText",
    "bodyHtml",
    "providerMessageId",
    "threadId",
    "internetMessageId",
  ]) {
    assert.equal(serialized.includes(forbidden), false, `dry-run summary leaked ${forbidden}`);
  }
});

test("invalid or non-transient acquisition data fails closed", () => {
  const health = Object.freeze({ version: "gmail-readonly-health-v1", state: "healthy" });
  assert.throws(() => summarizeGmailReadonlyLiveDryRun({
    poll: {
      version: "gmail-readonly-poll-v1",
      envelopes: [{ version: "transient-email-envelope-v1", durability: "durable", matchedQueryFamilyIds: [] }],
      familyStats: [],
    },
    health,
  }), /transient-only/);
});
