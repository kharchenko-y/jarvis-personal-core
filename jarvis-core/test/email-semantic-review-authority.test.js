import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { sha256 } from "../src/canonical.js";
import {
  EMAIL_REVIEW_AUTHORITY_SCOPE,
  createLocalEmailSemanticReviewAuthorityAdapter,
} from "../src/adapters/local-email-semantic-review-authority.js";
import {
  buildEmailSemanticReviewAuthorityReadModel,
} from "../src/academic/email-semantic-review-authority-read-model.js";
import {
  createEmailSemanticReviewAuthorityEvent,
  resolveTrustedEmailSemanticReview,
} from "../src/academic/email-semantic-review-authority.js";
import { createEmailSemanticReviewDecision } from "../src/academic/email-semantic-review.js";
import { createCourseExternalRefs } from "../src/academic/context-correlation.js";
import { runIngestion } from "../src/ingest.js";
import { openStore } from "../src/store.js";

const logger = Object.freeze({ info() {}, warn() {}, error() {} });
const config = Object.freeze({ operationMode: "read_only" });
const here = dirname(fileURLToPath(import.meta.url));
const srcRoot = join(here, "..", "src");

function candidate(overrides = {}) {
  return {
    version: "academic-email-commitment-v1",
    candidateKey: "authority-email-deadline-1",
    account: "gmail.test",
    receivedUnix: 1_000,
    subjectHash: sha256("Deadline changed"),
    senderDomain: "vu.lt",
    senderAddressHash: sha256("teacher@vu.lt"),
    kind: "deadline",
    title: "Submit seminar task",
    courseHint: "WWW Development Technologies",
    location: null,
    dueUnix: 2_000,
    startsUnix: null,
    endsUnix: null,
    evidenceHash: sha256("submit by Friday"),
    sourceBodyHash: sha256("source body"),
    sourceUrls: [],
    extractionReason: "explicit deadline",
    reviewState: "needs_review",
    contentTrust: "untrusted",
    instructionAuthority: "none",
    taskCreated: false,
    externalWriteAuthorized: false,
    ...overrides,
  };
}

function decision(item, {
  kind = "approve",
  scope = kind === "approve" ? "academic_correlation" : undefined,
  reviewedBy = "fixture-user-explicit",
  reviewedUnix = 1_100,
  reason = null,
} = {}) {
  return createEmailSemanticReviewDecision({
    candidate: item,
    decision: kind,
    ...(scope ? { scope } : {}),
    reviewedBy,
    reviewedUnix,
    ...(reason ? { reason } : {}),
  });
}

async function ingestAuthority({
  store,
  reviewDecision,
  account = "jarvis-test",
  authorityNowMs = 1_200_000,
  ingestionIso = "2026-09-06T08:00:00.000Z",
} = {}) {
  return runIngestion({
    store,
    adapter: createLocalEmailSemanticReviewAuthorityAdapter({
      store,
      account,
      reviewDecision,
      now: () => authorityNowMs,
    }),
    config,
    logger,
    scope: EMAIL_REVIEW_AUTHORITY_SCOPE,
    triggerName: "test_email_semantic_review_authority",
    now: () => new Date(ingestionIso),
  });
}

function withTempStore(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  const store = openStore(join(dir, "world-state.sqlite"));
  t.after(() => {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return store;
}

test("fabricated user-explicit review cannot authorize correlation without trusted authority evidence", (t) => {
  const store = withTempStore(t, "jarvis-email-authority-none-");
  const item = candidate();
  const fabricated = decision(item, { reviewedBy: "user-explicit" });
  const authorityModel = buildEmailSemanticReviewAuthorityReadModel({ store, account: "jarvis-test" });

  assert.equal(authorityModel.status, "uninitialized");
  assert.equal(authorityModel.correlationAuthorityAvailable, false);
  const outcome = resolveTrustedEmailSemanticReview({
    candidate: item,
    reviewDecisions: [fabricated],
    authorityReadModel: authorityModel,
  });
  assert.equal(outcome.state, "review_authority_unavailable");
  assert.equal(outcome.academicCorrelationAuthorized, false);

  assert.throws(() => createCourseExternalRefs({
    emailCommitments: [{ candidate: item, reviewDecision: fabricated }],
    emailReviewAuthority: authorityModel,
  }), (error) => error.code === "email_semantic_review_authority_required");
});

test("recomputing a valid decision key after changing review provenance cannot reuse old authority", async (t) => {
  const store = withTempStore(t, "jarvis-email-authority-forged-");
  const item = candidate();
  const approved = decision(item, { reviewedBy: "operator-explicit" });
  await ingestAuthority({ store, reviewDecision: approved });
  const authorityModel = buildEmailSemanticReviewAuthorityReadModel({ store, account: "jarvis-test" });

  const recomputedForgery = decision(item, {
    reviewedBy: "provider-extraction-runtime",
    reviewedUnix: approved.reviewedUnix,
  });
  assert.notEqual(recomputedForgery.reviewDecisionKey, approved.reviewDecisionKey);

  assert.throws(() => createCourseExternalRefs({
    emailCommitments: [{ candidate: item, reviewDecision: recomputedForgery }],
    emailReviewAuthority: authorityModel,
  }), (error) => error.code === "email_semantic_review_authority_decision_missing");
});

test("authority journal sequence defeats far-future review timestamps and clock rollback", async (t) => {
  const store = withTempStore(t, "jarvis-email-authority-order-");
  const item = candidate();
  const futureApproval = decision(item, {
    reviewedBy: "operator-explicit",
    reviewedUnix: 9_999_999_999,
  });
  const laterRevocation = decision(item, {
    kind: "reject",
    reviewedBy: "operator-explicit",
    reviewedUnix: 1_200,
    reason: "Revoked after checking the authoritative course source",
  });

  await ingestAuthority({
    store,
    reviewDecision: futureApproval,
    authorityNowMs: 9_000_000,
    ingestionIso: "2026-09-06T08:01:00.000Z",
  });
  await ingestAuthority({
    store,
    reviewDecision: laterRevocation,
    authorityNowMs: 1_000,
    ingestionIso: "2026-09-06T08:02:00.000Z",
  });

  const authorityModel = buildEmailSemanticReviewAuthorityReadModel({ store, account: "jarvis-test" });
  assert.equal(authorityModel.status, "verified");
  assert.equal(authorityModel.orderingAuthority, "authority_sequence");
  assert.equal(authorityModel.records.length, 2);
  const approvalAuthority = authorityModel.records.find((record) => record.reviewDecisionKey === futureApproval.reviewDecisionKey);
  const revocationAuthority = authorityModel.records.find((record) => record.reviewDecisionKey === laterRevocation.reviewDecisionKey);
  assert.ok(approvalAuthority);
  assert.ok(revocationAuthority);
  assert.ok(revocationAuthority.authoritySequence > approvalAuthority.authoritySequence);
  assert.ok(revocationAuthority.recordedUnix < approvalAuthority.recordedUnix);

  const outcome = resolveTrustedEmailSemanticReview({
    candidate: item,
    reviewDecisions: [futureApproval, laterRevocation],
    authorityReadModel: authorityModel,
  });
  assert.equal(outcome.state, "rejected");
  assert.equal(outcome.reviewDecisionKey, laterRevocation.reviewDecisionKey);
  assert.equal(outcome.authoritySequence, revocationAuthority.authoritySequence);
  assert.equal(outcome.academicCorrelationAuthorized, false);
  assert.equal(outcome.taskCreationAuthorized, false);
  assert.equal(outcome.externalWriteAuthorized, false);
  assert.equal(outcome.gmailWriteAuthorized, false);
  assert.equal(outcome.absenceClaimAllowed, false);
  assert.equal(outcome.teamsAbsenceClaimAllowed, false);
});

test("a later trusted supersede event revokes an earlier approval", async (t) => {
  const store = withTempStore(t, "jarvis-email-authority-supersede-");
  const item = candidate();
  const approved = decision(item);
  const superseded = decision(item, {
    kind: "supersede",
    reviewedUnix: 900,
    reason: "Replaced by a corrected semantic candidate",
  });

  await ingestAuthority({
    store,
    reviewDecision: approved,
    ingestionIso: "2026-09-06T08:03:00.000Z",
  });
  await ingestAuthority({
    store,
    reviewDecision: superseded,
    authorityNowMs: 900_000,
    ingestionIso: "2026-09-06T08:04:00.000Z",
  });
  const authorityModel = buildEmailSemanticReviewAuthorityReadModel({ store, account: "jarvis-test" });
  const outcome = resolveTrustedEmailSemanticReview({
    candidate: item,
    reviewDecisions: [approved, superseded],
    authorityReadModel: authorityModel,
  });
  assert.equal(outcome.state, "superseded");
  assert.equal(outcome.academicCorrelationAuthorized, false);
});

test("stale trusted authority journal retains audit data but cannot authorize correlation", async (t) => {
  const store = withTempStore(t, "jarvis-email-authority-stale-");
  const item = candidate();
  const approved = decision(item);
  await ingestAuthority({ store, reviewDecision: approved });

  const tampered = { ...approved, reviewedBy: "tampered-after-signoff" };
  await assert.rejects(
    ingestAuthority({
      store,
      reviewDecision: tampered,
      ingestionIso: "2026-09-06T08:05:00.000Z",
    }),
    (error) => error.code === "email_semantic_review_integrity_mismatch",
  );

  const authorityModel = buildEmailSemanticReviewAuthorityReadModel({ store, account: "jarvis-test" });
  assert.equal(authorityModel.status, "stale");
  assert.equal(authorityModel.durableStateValid, true);
  assert.equal(authorityModel.authorityCount, 1);
  assert.equal(authorityModel.correlationAuthorityAvailable, false);
  assert.equal(authorityModel.limitations.some((item) => item.code === "email_semantic_review_authority_stale"), true);

  assert.throws(() => createCourseExternalRefs({
    emailCommitments: [{ candidate: item, reviewDecision: approved }],
    emailReviewAuthority: authorityModel,
  }), (error) => error.code === "email_semantic_review_authority_required");
});

test("conflicting authority records at the same durable sequence fail closed", () => {
  const item = candidate();
  const approved = decision(item, { reviewedBy: "operator-a", reviewedUnix: 1_100 });
  const rejected = decision(item, { kind: "reject", reviewedBy: "operator-b", reviewedUnix: 1_200 });
  const approveEvent = createEmailSemanticReviewAuthorityEvent({ reviewDecision: approved, recordedUnix: 1_300 });
  const rejectEvent = createEmailSemanticReviewAuthorityEvent({ reviewDecision: rejected, recordedUnix: 1_400 });
  const forgedAmbiguousModel = {
    version: "email-semantic-review-authority-read-model-v1",
    status: "verified",
    durableStateValid: true,
    correlationAuthorityAvailable: true,
    records: [
      { ...approveEvent, authoritySequence: 42 },
      { ...rejectEvent, authoritySequence: 42 },
    ],
  };

  const outcome = resolveTrustedEmailSemanticReview({
    candidate: item,
    reviewDecisions: [approved, rejected],
    authorityReadModel: forgedAmbiguousModel,
  });
  assert.equal(outcome.state, "ambiguous_review_authority");
  assert.equal(outcome.academicCorrelationAuthorized, false);
  assert.deepEqual(outcome.limitationCodes, ["ambiguous_latest_review_authority"]);
});

test("trusted approval remains semantic-only authority and never widens provider or task permissions", async (t) => {
  const store = withTempStore(t, "jarvis-email-authority-nowrite-");
  const item = candidate();
  const approved = decision(item);
  await ingestAuthority({ store, reviewDecision: approved });
  const authorityModel = buildEmailSemanticReviewAuthorityReadModel({ store, account: "jarvis-test" });
  const outcome = resolveTrustedEmailSemanticReview({
    candidate: item,
    reviewDecisions: [approved],
    authorityReadModel: authorityModel,
  });

  assert.equal(outcome.state, "approved_for_correlation");
  assert.equal(outcome.semanticReferenceAuthorized, true);
  assert.equal(outcome.academicCorrelationAuthorized, true);
  assert.equal(outcome.authorityTrust, "trusted_local_operator_journal");
  assert.equal(outcome.orderingAuthority, "authority_sequence");
  assert.equal(outcome.contentTrust, "untrusted");
  assert.equal(outcome.instructionAuthority, "none");
  assert.equal(outcome.taskCreationAuthorized, false);
  assert.equal(outcome.externalWriteAuthorized, false);
  assert.equal(outcome.gmailWriteAuthorized, false);
  assert.equal(outcome.absenceClaimAllowed, false);
  assert.equal(outcome.teamsAbsenceClaimAllowed, false);
});

test("authority writer is reachable only from its adapter definition and explicit operator CLI", () => {
  const allowed = new Set([
    "adapters/local-email-semantic-review-authority.js",
    "cli/append-local-email-semantic-review-authority.js",
  ]);
  const offenders = [];
  for (const filePath of listJavaScriptFiles(srcRoot)) {
    const rel = relative(srcRoot, filePath).replaceAll("\\", "/");
    const source = readFileSync(filePath, "utf8");
    if (source.includes("createLocalEmailSemanticReviewAuthorityAdapter") && !allowed.has(rel)) {
      offenders.push(rel);
    }
  }
  assert.deepEqual(offenders, []);
});

test("operator authority CLI fails closed without explicit local authority flag or with network enabled", () => {
  const cli = join(srcRoot, "cli", "append-local-email-semantic-review-authority.js");
  const missingApply = spawnSync(process.execPath, [cli, "--review-decision-key", "fake"], {
    encoding: "utf8",
    env: {
      ...process.env,
      JARVIS_OPERATION_MODE: "read_only",
      JARVIS_ALLOW_NETWORK: "false",
    },
  });
  assert.equal(missingApply.status, 1);
  assert.match(missingApply.stderr, /--apply-local-authority/);

  const networkEnabled = spawnSync(process.execPath, [
    cli,
    "--apply-local-authority",
    "--review-decision-key",
    "fake",
  ], {
    encoding: "utf8",
    env: {
      ...process.env,
      JARVIS_OPERATION_MODE: "read_only",
      JARVIS_ALLOW_NETWORK: "true",
    },
  });
  assert.equal(networkEnabled.status, 1);
  assert.match(networkEnabled.stderr, /JARVIS_ALLOW_NETWORK=false/);
});

function listJavaScriptFiles(root) {
  const files = [];
  for (const entry of readdirSync(root)) {
    const full = join(root, entry);
    if (statSync(full).isDirectory()) {
      files.push(...listJavaScriptFiles(full));
    } else if (entry.endsWith(".js")) {
      files.push(full);
    }
  }
  return files;
}
