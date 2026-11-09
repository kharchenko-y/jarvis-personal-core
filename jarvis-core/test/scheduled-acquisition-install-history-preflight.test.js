import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { SCHEDULED_ACQUISITION_UNIT_ORDER } from "../src/academic/scheduled-acquisition-grant.js";
import {
  initializeScheduledAcquisitionJournal,
  readScheduledAcquisitionJournal,
} from "../src/academic/scheduled-acquisition-journal.js";
import {
  inspectScheduledAcquisitionInstallationHistory,
} from "../src/academic/scheduled-acquisition-install-history-preflight.js";

const NOW = 1_800_000_000;
const EXPECTED = Object.freeze({
  installationId: "install.synthetic",
  databaseIdentity: "db.synthetic",
  policyIdentity: "scheduled-acquisition-policy-v1",
  grantRef: "sgrant." + "a".repeat(32),
  grantAccountingRef: "sgrant." + "a".repeat(32),
});
const EXPECTED_KEYS = Object.keys(EXPECTED);
const MAX_BYTES = 1_048_576;

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-acq2c-history-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const newPath = path.join(root, "new", "scheduler-journal.json");
  const oldPath = path.join(root, "legacy", "scheduler-journal.json");
  const candidate = (journalPath = newPath, installationId = EXPECTED.installationId) =>
    ({ journalPath, installationId });
  const inspect = (candidates = [candidate()]) => inspectScheduledAcquisitionInstallationHistory({
    inspectionRoot: root,
    candidateJournalPaths: candidates,
    expectedIdentity: EXPECTED,
    maxBytes: MAX_BYTES,
  });
  return { root, newPath, oldPath, candidate, inspect };
}
function createV3(target, overrides = {}) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  initializeScheduledAcquisitionJournal({
    journalPath: target,
    installationId: EXPECTED.installationId,
    databaseIdentity: EXPECTED.databaseIdentity,
    policyIdentity: EXPECTED.policyIdentity,
    grantRef: EXPECTED.grantRef,
    grantAccountingRef: EXPECTED.grantAccountingRef,
    nowUnix: NOW,
    runtimeEpoch: "epoch.synthetic",
    maxBytes: MAX_BYTES,
  });
  if (Object.keys(overrides).length) changeJson(target, j => Object.assign(j, overrides));
}
function changeJson(target, change) {
  const journal = JSON.parse(fs.readFileSync(target, "utf8"));
  change(journal);
  fs.writeFileSync(target, JSON.stringify(journal) + "\n");
}
function assertUntrusted(out, status, reason) {
  assert.equal(out.version, "scheduled-acquisition-install-history-preflight-v1");
  assert.equal(out.trust, "untrusted");
  assert.equal(out.authoritative, false);
  assert.equal(out.installationHistoryVerified, false);
  assert.equal(out.operatorReviewRequired, true);
  assert.equal(Object.isFrozen(out), true);
  assert.equal(out.status, status);
  assert.equal(out.reason, reason);
  assert.deepEqual(Object.keys(out), [
    "version", "trust", "authoritative", "installationHistoryVerified",
    "operatorReviewRequired", "status", "reason", "declaredPathsInspected",
    "candidateCount", "inspectedCount", "presentCount", "missingCount",
    "currentV3Count", "chargedV3Count", "recoveryOrPublicationObserved",
  ]);
  assert.doesNotMatch(JSON.stringify(out), /jarvis-acq2c-history-|\\\\Users\\\\|\/tmp\/|sgrant\.|install\.synthetic/);
}
function assertUnchanged(target, invoke) {
  const before = fs.readFileSync(target);
  const names = fs.readdirSync(path.dirname(target)).sort();
  invoke();
  assert.deepEqual(fs.readFileSync(target), before, "a journal's exact bytes changed");
  assert.deepEqual(fs.readdirSync(path.dirname(target)).sort(), names,
    "unexpected sibling artifact created/deleted");
}
function refused(result, reason) {
  assertUntrusted(result, "operator_review_required", reason);
}

test("clean absence is scoped to declared paths, NEVER installation-history verification", t => {
  const { newPath, oldPath, candidate, inspect } = fixture(t);
  const result = inspect([candidate(newPath), candidate(oldPath, "install.prior")]);
  assertUntrusted(result, "no_history_within_declared_scope", "declared_scope_only");
  assert.equal(result.declaredPathsInspected, true);
  assert.equal(result.candidateCount, 2);
  assert.equal(result.inspectedCount, 2);
  assert.equal(result.missingCount, 2);
  assert.equal(result.presentCount, 0);
  assert.equal(fs.existsSync(path.dirname(newPath)), false,
    "preflight initialized a missing journal parent");
  assert.equal(fs.existsSync(path.dirname(oldPath)), false,
    "preflight initialized historical journal parent");
});

test("existing valid uncharged v3 is observed but does NOT authorize operation", t => {
  const f = fixture(t);
  createV3(f.newPath);
  const before = fs.readFileSync(f.newPath);
  const result = f.inspect();
  assertUntrusted(result, "current_v3_uncharged_history", "current_journal_present");
  assert.equal(result.currentV3Count, 1);
  assert.equal(result.chargedV3Count, 0);
  assert.equal(result.declaredPathsInspected, true);
  assert.deepEqual(fs.readFileSync(f.newPath), before);
});

test("current v3 preserves nonzero charged attempt, OAuth, HTTP and runtime budgets", t => {
  const f = fixture(t);
  createV3(f.newPath);
  changeJson(f.newPath, j => {
    j.budgetWindow.lastChargeAtUnix = NOW;
    j.budgetWindow.attempts = 3;
    j.budgetWindow.httpAttempts = 4;
    j.budgetWindow.oauthAttempts = 2;
    j.budgetWindow.runtimeMs = 9000;
    j.budgetWindow.unitAttempts["calendar:grouped"] = 3;
  });
  const validatedBefore = readScheduledAcquisitionJournal({ journalPath: f.newPath, maxBytes: MAX_BYTES });
  assert.equal(validatedBefore.budgetWindow.attempts, 3);
  assertUnchanged(f.newPath, () => {
    const result = f.inspect();
    assertUntrusted(result, "current_v3_charged_history", "charged_history_present");
    assert.equal(result.chargedV3Count, 1);
    assert.equal(result.recoveryOrPublicationObserved, false);
  });
  assert.deepEqual(readScheduledAcquisitionJournal({
    journalPath: f.newPath, maxBytes: MAX_BYTES,
  }).budgetWindow, validatedBefore.budgetWindow);
});

test("missing NEW v3 path never hides an explicitly declared legacy v2 or v1 elsewhere", t => {
  for (const version of ["scheduled-acquisition-journal-v1", "scheduled-acquisition-journal-v2"]) {
    const f = fixture(t);
    fs.mkdirSync(path.dirname(f.oldPath), { recursive: true });
    const legacyBytes = Buffer.from(JSON.stringify({
      version, installationId: "install.prior", budgetWindow: { attempts: 7 },
      recoveryRequired: true,
    }) + "\n");
    fs.writeFileSync(f.oldPath, legacyBytes);
    assertUnchanged(f.oldPath, () => {
      const result = f.inspect([f.candidate(f.newPath), f.candidate(f.oldPath, "install.prior")]);
      refused(result, "legacy_or_unknown_history_requires_operator_review");
      assert.equal(result.candidateCount, 2);
      assert.equal(result.missingCount, 1);
      assert.equal(result.presentCount, 1);
    });
    assert.equal(fs.existsSync(f.newPath), false);
  }
});

test("legacy at the new path is review-only; no implicit v3 reset or migration", t => {
  for (const version of ["scheduled-acquisition-journal-v1", "scheduled-acquisition-journal-v2"]) {
    const f = fixture(t);
    fs.mkdirSync(path.dirname(f.newPath), { recursive: true });
    fs.writeFileSync(f.newPath, JSON.stringify({ version, budgets: { spent: 20 } }));
    assertUnchanged(f.newPath, () => {
      refused(f.inspect(), "legacy_or_unknown_history_requires_operator_review");
    });
  }
});

test("malformed, empty, truncated, unknown version and invalid v3 fail without writing", t => {
  const inputs = [
    "", "{", '{"version":', "null", "[]", '{"version":"future-v7"}',
    '{"version":"scheduled-acquisition-journal-v3","installationId":"install.synthetic"}',
  ];
  for (const input of inputs) {
    const f = fixture(t);
    fs.mkdirSync(path.dirname(f.newPath), { recursive: true });
    fs.writeFileSync(f.newPath, input);
    assertUnchanged(f.newPath, () => {
      refused(f.inspect(), "legacy_or_unknown_history_requires_operator_review");
    });
  }
});

test("oversized journals and nonregular directories refuse without modification", t => {
  const large = fixture(t);
  fs.mkdirSync(path.dirname(large.newPath), { recursive: true });
  fs.writeFileSync(large.newPath, Buffer.alloc(MAX_BYTES + 1, 88));
  assertUnchanged(large.newPath, () => refused(large.inspect(), "history_unreadable"));
  const dir = fixture(t);
  fs.mkdirSync(dir.newPath, { recursive: true });
  fs.writeFileSync(path.join(dir.newPath, "unowned-file"), "preserve");
  refused(dir.inspect(), "history_path_unsafe");
  assert.equal(fs.readFileSync(path.join(dir.newPath, "unowned-file"), "utf8"), "preserve");
});

test("foreign/declared installation, database, policy, grant and accounting identities fail closed", t => {
  for (const key of EXPECTED_KEYS) {
    const f = fixture(t);
    createV3(f.newPath);
    changeJson(f.newPath, j => {
      j[key] = key.endsWith("Ref")
        ? (key === "grantRef" ? "sgrant." : "sacct.") + "b".repeat(32)
        : "foreign." + key;
    });
    assertUnchanged(f.newPath, () => refused(f.inspect(), "history_foreign_identity"));
  }
  const declared = fixture(t);
  createV3(declared.newPath);
  assertUnchanged(declared.newPath, () => refused(
    declared.inspect([declared.candidate(declared.newPath, "install.prior")]),
    "history_foreign_identity",
  ));
});

test("recovery and published-state signs require operator review, not v3 approval", t => {
  for (const update of [
    j => { j.units["calendar:grouped"].recoveryRequired = true; },
    j => { j.units["calendar:grouped"].authenticationRequired = true; },
    j => { j.units["calendar:grouped"].authorizationBlocked = true; },
    j => { j.units["calendar:grouped"].lastOutcome = "recovery_required"; },
  ]) {
    const f = fixture(t);
    createV3(f.newPath);
    changeJson(f.newPath, update);
    assertUnchanged(f.newPath, () => {
      const result = f.inspect();
      refused(result, "history_state_requires_review");
      assert.equal(result.recoveryOrPublicationObserved, true);
    });
  }
});

test("valid v3 with an orphaned reserved run refuses; no budget reset or mutation", t => {
  const f = fixture(t);
  createV3(f.newPath);
  changeJson(f.newPath, j => {
    j.runs.push({
      runId: "orphaned.synthetic", runtimeEpoch: "epoch.synthetic", state: "reserved",
      unitIds: ["calendar:grouped"],
      candidatePlanDigest: "c".repeat(64),
      effectivePlanDigest: "d".repeat(64),
      initialStateBinding: { replayDigest: "a".repeat(64), durableFingerprint: "b".repeat(64) },
      reservedAtUnix: NOW, startedAtUnix: null, completedAtUnix: null,
      outcomeCategory: null, finalStateBinding: null,
      reservedBudget: {
        attempts: 1, httpAttempts: 1, oauthAttempts: 0, runtimeMs: 1000,
        unitAttempts: Object.fromEntries(SCHEDULED_ACQUISITION_UNIT_ORDER.map(id =>
          [id, id === "calendar:grouped" ? 1 : 0])),
      },
      artifactRefs: [], uncertain: false, unitOutcomes: [], outcomeProvenance: null,
    });
    j.budgetWindow.attempts = 1;
    j.budgetWindow.httpAttempts = 1;
    j.budgetWindow.runtimeMs = 1000;
    j.budgetWindow.lastChargeAtUnix = NOW;
    j.budgetWindow.unitAttempts["calendar:grouped"] = 1;
  });
  assert.equal(readScheduledAcquisitionJournal({
    journalPath: f.newPath, maxBytes: MAX_BYTES,
  }).runs[0].state, "reserved");
  assertUnchanged(f.newPath, () => {
    const result = f.inspect();
    refused(result, "history_state_requires_review");
    assert.equal(result.recoveryOrPublicationObserved, true);
    assert.equal(result.chargedV3Count, 1);
  });
});

test("orphaned lock and ownership/publication sidecars conservatively refuse, even if journal absent", t => {
  for (const suffix of [".scheduler-lock", ".write-lock", ".owner", ".publication"]) {
    const f = fixture(t);
    fs.mkdirSync(path.dirname(f.newPath), { recursive: true });
    const indicator = f.newPath + suffix;
    fs.writeFileSync(indicator, "do not remove");
    assertUnchanged(indicator, () => refused(
      f.inspect(), "history_state_requires_review",
    ));
    assert.equal(fs.existsSync(f.newPath), false);
  }
});

test("duplicates, case-fold aliases, canonical collisions and distinct v3 histories are ambiguous", t => {
  const f = fixture(t);
  refused(f.inspect([f.candidate(), f.candidate()]), "ambiguous_history_paths");
  const alias = path.join(path.dirname(f.newPath), "SCHEDULER-JOURNAL.JSON");
  refused(f.inspect([f.candidate(), f.candidate(alias)]), "ambiguous_history_paths");
  createV3(f.newPath);
  createV3(f.oldPath);
  assertUnchanged(f.newPath, () => {
    refused(f.inspect([f.candidate(f.newPath), f.candidate(f.oldPath)]),
      "ambiguous_history_paths");
  });
  const hard = fixture(t);
  createV3(hard.newPath);
  fs.mkdirSync(path.dirname(hard.oldPath), { recursive: true });
  fs.linkSync(hard.newPath, hard.oldPath);
  assertUnchanged(hard.newPath, () => refused(
    hard.inspect([hard.candidate(hard.newPath), hard.candidate(hard.oldPath)]),
    "ambiguous_history_paths",
  ));
});

test("traversal, outside-root, root-as-journal, mismatched and relative paths refuse", t => {
  const f = fixture(t);
  for (const location of [
    f.root + path.sep + ".." + path.sep + "escape.json",
    path.join(os.tmpdir(), "not-declared-journal.json"),
    f.root,
    "relative.json",
    path.join(f.root, ".", "new", "scheduler-journal.json").replace(
      "new" + path.sep, "new" + path.sep + "." + path.sep,
    ),
  ]) {
    refused(f.inspect([f.candidate(location)]), "history_path_unsafe");
  }
  refused(inspectScheduledAcquisitionInstallationHistory({
    inspectionRoot: path.join(f.root, "absent"),
    candidateJournalPaths: [f.candidate()],
    expectedIdentity: EXPECTED,
  }), "history_unreadable");
});

test("symlinked file, inspection root and intermediate directory are rejected when supported", t => {
  const f = fixture(t);
  const target = path.join(f.root, "real", "journal.json");
  createV3(target);
  fs.mkdirSync(path.dirname(f.newPath), { recursive: true });
  let linkWorks = true;
  try { fs.symlinkSync(target, f.newPath, "file"); }
  catch (e) {
    if (["EPERM", "ENOTSUP", "EACCES"].includes(e?.code)) linkWorks = false;
    else throw e;
  }
  if (linkWorks) {
    assertUnchanged(target, () => refused(f.inspect(), "history_path_unsafe"));
    fs.unlinkSync(f.newPath);
  }
  const linkedDir = path.join(f.root, "linked");
  let dirLinkWorks = true;
  try { fs.symlinkSync(path.dirname(target), linkedDir,
    process.platform === "win32" ? "junction" : "dir"); }
  catch (e) {
    if (["EPERM", "ENOTSUP", "EACCES"].includes(e?.code)) dirLinkWorks = false;
    else throw e;
  }
  if (dirLinkWorks) {
    refused(f.inspect([f.candidate(path.join(linkedDir, "journal.json"))]),
      "history_path_unsafe");
    refused(inspectScheduledAcquisitionInstallationHistory({
      inspectionRoot: linkedDir,
      candidateJournalPaths: [f.candidate(path.join(linkedDir, "journal.json"))],
      expectedIdentity: EXPECTED,
    }), "history_path_unsafe");
  }
  if (!linkWorks && !dirLinkWorks) t.diagnostic("Windows runner cannot create symlinks; no privilege escalation attempted");
});

test("unreadable candidates fail closed without repairing/changing permissions", t => {
  if (process.platform === "win32") return t.skip("POSIX mode bits not authoritative on Windows");
  const f = fixture(t);
  createV3(f.newPath);
  const bytes = fs.readFileSync(f.newPath);
  fs.chmodSync(f.newPath, 0);
  try {
    if (process.getuid?.() === 0) return t.skip("root can bypass mode bits");
    refused(f.inspect(), "history_unreadable");
  } finally {
    fs.chmodSync(f.newPath, 0o600);
  }
  assert.deepEqual(fs.readFileSync(f.newPath), bytes);
});

test("malformed API scope, unbounded sets or incomplete identity never return green", t => {
  const f = fixture(t);
  for (const candidates of [
    [], Array.from({ length: 17 }, () => f.candidate()),
    [null], [{ journalPath: f.newPath }], [{ ...f.candidate(), extras: "foreign" }],
  ]) {
    refused(inspectScheduledAcquisitionInstallationHistory({
      inspectionRoot: f.root, candidateJournalPaths: candidates,
      expectedIdentity: EXPECTED,
    }), "invalid_inspection_request");
  }
  for (const expectedIdentity of [{ ...EXPECTED, grantRef: "foreign" },
    { installationId: EXPECTED.installationId }, null]) {
    refused(inspectScheduledAcquisitionInstallationHistory({
      inspectionRoot: f.root, candidateJournalPaths: [f.candidate()],
      expectedIdentity,
    }), "invalid_inspection_request");
  }
  for (const maxBytes of [0, 1, 16_383, 16 * 1024 * 1024 + 1, NaN]) {
    refused(inspectScheduledAcquisitionInstallationHistory({
      inspectionRoot: f.root, candidateJournalPaths: [f.candidate()],
      expectedIdentity: EXPECTED, maxBytes,
    }), "invalid_inspection_request");
  }
});

test("security: expected identity accessors never execute, leak or modify historical files", t => {
  const f = fixture(t);
  createV3(f.newPath);
  for (const field of EXPECTED_KEYS) {
    for (const mode of ["side_effect", "throwing"]) {
      const input = { ...EXPECTED };
      let getterCalls = 0;
      Object.defineProperty(input, field, {
        enumerable: true, configurable: true,
        get() {
          getterCalls++;
          if (mode === "throwing") throw new Error("secret-caller-getter");
          fs.writeFileSync(f.newPath, "side effect must not run");
          return EXPECTED[field];
        },
      });
      assertUnchanged(f.newPath, () => {
        const result = inspectScheduledAcquisitionInstallationHistory({
          inspectionRoot: f.root,
          candidateJournalPaths: [f.candidate()],
          expectedIdentity: input,
        });
        refused(result, "invalid_inspection_request");
        assert.equal(getterCalls, 0);
        assert.doesNotMatch(JSON.stringify(result), /secret-caller-getter|side effect/);
      });
    }
  }
  const setterOnly = { ...EXPECTED };
  Object.defineProperty(setterOnly, "installationId", {
    enumerable: true, configurable: true,
    set(_unused) { throw new Error("setter must not execute"); },
  });
  refused(inspectScheduledAcquisitionInstallationHistory({
    inspectionRoot: f.root, candidateJournalPaths: [f.candidate()],
    expectedIdentity: setterOnly,
  }), "invalid_inspection_request");
});

test("security: candidate field accessors never execute or write to a valid journal", t => {
  const f = fixture(t);
  createV3(f.newPath);
  for (const field of ["journalPath", "installationId"]) {
    for (const mode of ["side_effect", "throwing"]) {
      let getterCalls = 0;
      const candidate = f.candidate();
      Object.defineProperty(candidate, field, {
        enumerable: true, configurable: true,
        get() {
          getterCalls++;
          if (mode === "throwing") throw new Error("secret-candidate-getter");
          fs.writeFileSync(f.newPath, "candidate getter mutation");
          return field === "journalPath" ? f.newPath : EXPECTED.installationId;
        },
      });
      assertUnchanged(f.newPath, () => {
        const result = f.inspect([candidate]);
        refused(result, "invalid_inspection_request");
        assert.equal(getterCalls, 0);
        assert.doesNotMatch(JSON.stringify(result), /secret-candidate-getter/);
      });
    }
  }
  const setterOnly = f.candidate();
  Object.defineProperty(setterOnly, "journalPath", {
    enumerable: true, configurable: true,
    set(_unused) { throw new Error("setter must not execute"); },
  });
  assertUnchanged(f.newPath, () => refused(
    f.inspect([setterOnly]), "invalid_inspection_request",
  ));
});

test("security: candidate array indices and own iterator accessors never execute", t => {
  const f = fixture(t);
  createV3(f.newPath);
  for (const mode of ["side_effect", "throwing"]) {
    let getterCalls = 0;
    const candidates = [f.candidate()];
    Object.defineProperty(candidates, "0", {
      enumerable: true, configurable: true,
      get() {
        getterCalls++;
        if (mode === "throwing") throw new Error("secret-array-index-getter");
        fs.writeFileSync(f.newPath, "array index mutation");
        return f.candidate();
      },
    });
    assertUnchanged(f.newPath, () => {
      const result = f.inspect(candidates);
      refused(result, "invalid_inspection_request");
      assert.equal(getterCalls, 0);
      assert.doesNotMatch(JSON.stringify(result), /secret-array-index-getter/);
    });
  }
  let iteratorGetterCalls = 0;
  const arrayWithIterator = [f.candidate()];
  Object.defineProperty(arrayWithIterator, Symbol.iterator, {
    configurable: true,
    get() {
      iteratorGetterCalls++;
      throw new Error("secret-iterator-getter");
    },
  });
  assertUnchanged(f.newPath, () => {
    refused(f.inspect(arrayWithIterator), "invalid_inspection_request");
    assert.equal(iteratorGetterCalls, 0);
  });
});

test("security: sparse arrays, extra keys, symbols and nonenumerable properties fail before traversal", t => {
  const f = fixture(t);
  createV3(f.newPath);
  const sparse = new Array(2);
  sparse[1] = f.candidate();
  const extra = [f.candidate()];
  extra.unexpected = "not allowed";
  const symbol = [f.candidate()];
  symbol[Symbol("hidden-index")] = "not allowed";
  const nonenumerable = [f.candidate()];
  Object.defineProperty(nonenumerable, "0", {
    value: f.candidate(), enumerable: false, configurable: true, writable: true,
  });
  const inheritedIndex = new Array(1);
  const prototype = Object.create(Array.prototype);
  let inheritedCalls = 0;
  Object.defineProperty(prototype, "0", {
    get() { inheritedCalls++; throw new Error("inherited-index-getter"); },
  });
  Object.setPrototypeOf(inheritedIndex, prototype);
  for (const candidates of [sparse, extra, symbol, nonenumerable, inheritedIndex]) {
    assertUnchanged(f.newPath, () => refused(
      f.inspect(candidates), "invalid_inspection_request",
    ));
  }
  assert.equal(inheritedCalls, 0);
  const badRecords = [];
  const hiddenIdentity = { ...EXPECTED };
  Object.defineProperty(hiddenIdentity, "installationId", {
    value: EXPECTED.installationId, enumerable: false, configurable: true,
  });
  const symIdentity = { ...EXPECTED, [Symbol("metadata")]: "extra" };
  const extraIdentity = { ...EXPECTED, unexpected: true };
  const hiddenCandidate = f.candidate();
  Object.defineProperty(hiddenCandidate, "journalPath", {
    value: f.newPath, enumerable: false, configurable: true,
  });
  const symCandidate = { ...f.candidate(), [Symbol("metadata")]: true };
  const extraCandidate = { ...f.candidate(), unexpected: true };
  badRecords.push(
    { candidateJournalPaths: [f.candidate()], expectedIdentity: hiddenIdentity },
    { candidateJournalPaths: [f.candidate()], expectedIdentity: symIdentity },
    { candidateJournalPaths: [f.candidate()], expectedIdentity: extraIdentity },
    { candidateJournalPaths: [hiddenCandidate], expectedIdentity: EXPECTED },
    { candidateJournalPaths: [symCandidate], expectedIdentity: EXPECTED },
    { candidateJournalPaths: [extraCandidate], expectedIdentity: EXPECTED },
  );
  for (const input of badRecords) {
    assertUnchanged(f.newPath, () => refused(
      inspectScheduledAcquisitionInstallationHistory({
        inspectionRoot: f.root, ...input,
      }), "invalid_inspection_request",
    ));
  }
});

test("security: valid dense data descriptors still inventory a charged v3 without mutation", t => {
  const f = fixture(t);
  createV3(f.newPath);
  changeJson(f.newPath, journal => {
    journal.budgetWindow.lastChargeAtUnix = NOW;
    journal.budgetWindow.attempts = 1;
    journal.budgetWindow.unitAttempts["calendar:grouped"] = 1;
  });
  const identity = Object.fromEntries(EXPECTED_KEYS.map(key => [key, EXPECTED[key]]));
  const candidates = [f.candidate()];
  assertUnchanged(f.newPath, () => {
    const result = inspectScheduledAcquisitionInstallationHistory({
      inspectionRoot: f.root, candidateJournalPaths: candidates,
      expectedIdentity: identity,
    });
    assertUntrusted(result, "current_v3_charged_history", "charged_history_present");
    assert.equal(result.chargedV3Count, 1);
    assert.equal(result.declaredPathsInspected, true);
  });
});

test("Windows read-only descriptor and pathname metadata agreement is observable", t => {
  if (process.platform !== "win32") return t.skip("Windows-hosted evidence only");
  const f = fixture(t);
  createV3(f.newPath);
  const before = fs.lstatSync(f.newPath);
  const fd = fs.openSync(f.newPath, fs.constants.O_RDONLY);
  let opened, readBytes = 0;
  try {
    opened = fs.fstatSync(fd);
    readBytes = fs.readSync(fd, Buffer.alloc(16), 0, 16, null);
  } finally {
    fs.closeSync(fd);
  }
  const after = fs.lstatSync(f.newPath);
  const diagnosis = Object.freeze({
    openedRegular: opened.isFile(),
    devMatches: before.dev === opened.dev,
    inodeMatches: before.ino === opened.ino,
    sizeMatches: before.size === opened.size,
    mtimeMatches: before.mtimeMs === opened.mtimeMs,
    pathnameStable: before.dev === after.dev && before.ino === after.ino
      && before.size === after.size,
    readNonempty: readBytes > 0,
    preflightReason: f.inspect().reason,
  });
  // Fixed-field diagnostics only: no file content, paths, identities or environment.
  console.error("ACQ2C_WINDOWS_FD_PARITY " + JSON.stringify(diagnosis));
  assert.equal(diagnosis.openedRegular, true);
  assert.equal(diagnosis.readNonempty, true);
  assert.equal(diagnosis.pathnameStable, true);
  assert.equal(diagnosis.inodeMatches, true);
  assert.equal(diagnosis.sizeMatches, true);
  assert.equal(diagnosis.preflightReason, "current_journal_present");
});

test("no candidate count, source path or identity leaks through malformed operator input", () => {
  const result = inspectScheduledAcquisitionInstallationHistory({
    inspectionRoot: "/secret/token/Bearer",
    candidateJournalPaths: undefined,
    expectedIdentity: null,
  });
  assertUntrusted(result, "operator_review_required", "invalid_inspection_request");
  assert.equal(result.candidateCount, 0);
  assert.doesNotMatch(JSON.stringify(result), /Bearer|secret|token/);
});
