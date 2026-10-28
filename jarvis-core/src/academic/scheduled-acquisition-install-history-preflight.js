// ACQ-2C: bounded, offline, read-only inventory. Never confers recurring authority.
import fs from "node:fs";
import path from "node:path";
import {
  readScheduledAcquisitionJournal,
  SCHEDULED_ACQUISITION_JOURNAL_VERSION,
} from "./scheduled-acquisition-journal.js";

const VERSION = "scheduled-acquisition-install-history-preflight-v1";
const MAX_CANDIDATES = 16;
const DEFAULT_MAX_BYTES = 1_048_576;
const MAX_PATH_LENGTH = 4_096;
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const GRANT_REF = /^sgrant\.[a-f0-9]{32}$/;
const ACCOUNTING_REF = /^(?:sacct|sgrant)\.[a-f0-9]{32}$/;
const REVIEW = new Set([
  "invalid_inspection_request", "history_path_unsafe", "ambiguous_history_paths",
  "history_unreadable", "history_foreign_identity", "history_state_requires_review",
  "legacy_or_unknown_history_requires_operator_review",
]);

class PreflightRefusal extends Error {
  constructor(reason) { super("installation history requires operator review"); this.reason = reason; }
}
function refuse(reason) { throw new PreflightRefusal(reason); }
function plain(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}
// Snapshot untrusted records without resolving any caller-owned property value.
// Object.keys()/hasOwn() alone cannot distinguish getters from data properties.
function dataRecord(value, keys) {
  if (!plain(value)) refuse("invalid_inspection_request");
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const ownKeys = Reflect.ownKeys(descriptors);
  if (ownKeys.length !== keys.length
      || ownKeys.some(key => typeof key !== "string" || !keys.includes(key))) {
    refuse("invalid_inspection_request");
  }
  const snapshot = Object.create(null);
  for (const key of keys) {
    const descriptor = descriptors[key];
    if (!descriptor || descriptor.enumerable !== true
        || !Object.hasOwn(descriptor, "value")) {
      refuse("invalid_inspection_request");
    }
    snapshot[key] = descriptor.value;
  }
  return snapshot;
}

// Read no array element via indexing, spread, iteration or inherited lookup.
// Arrays permit precisely the intrinsic "length" and dense own data indices.
function dataCandidates(value) {
  if (!Array.isArray(value)) refuse("invalid_inspection_request");
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const lengthDescriptor = descriptors.length;
  const length = lengthDescriptor?.value;
  if (!lengthDescriptor || !Object.hasOwn(lengthDescriptor, "value")
      || lengthDescriptor.enumerable !== false
      || !Number.isSafeInteger(length) || length < 1
      || length > MAX_CANDIDATES || Reflect.ownKeys(descriptors).length !== length + 1) {
    refuse("invalid_inspection_request");
  }
  const snapshot = [];
  for (let index = 0; index < length; index++) {
    const descriptor = descriptors[String(index)];
    if (!descriptor || descriptor.enumerable !== true
        || !Object.hasOwn(descriptor, "value")) {
      refuse("invalid_inspection_request");
    }
    snapshot.push(dataRecord(descriptor.value, ["journalPath", "installationId"]));
  }
  return snapshot;
}
function identifier(value) { return typeof value === "string" && IDENTIFIER.test(value); }
function safePath(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > MAX_PATH_LENGTH
      || !path.isAbsolute(value) || value.includes("\0")
      || value.normalize("NFC") !== value || path.normalize(value) !== value
      || value.split(/[\\/]/).some(segment => segment === "." || segment === "..")
      || (process.platform === "win32" && path.parse(value).root.startsWith("\\\\"))) {
    refuse("history_path_unsafe");
  }
  return value;
}
function pathKey(value) {
  const normalized = path.normalize(value).normalize("NFC");
  // Conservative on Unix too: case aliases must not produce a clean inventory.
  return normalized.toLowerCase();
}
function contained(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== "" && relative !== ".."
    && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
}
function sameFile(left, right) {
  // Hosted Windows Node 22.16 reports a DIFFERENT dev for lstat/fstat of
  // the same exact regular file, while inode, size and mtime agree. Confirmed
  // by CI-owned read-only fd witness; do not reject a real journal for that.
  // Existing-path lstat, canonical root confinement, and byte re-read remain.
  return left.ino === right.ino && left.size === right.size
    && (process.platform === "win32"
      || (left.dev === right.dev && left.mtimeMs === right.mtimeMs));
}
// lstat EVERY existing component, including ancestors of the declared root.
// Never follow symlinks, junctions, or an already-existing non-directory parent.
function inspectComponents(target, fileAtEnd = false) {
  const volume = path.parse(target).root;
  let cursor = volume;
  const segments = path.relative(volume, target).split(path.sep).filter(Boolean);
  for (let i = 0; i < segments.length; i++) {
    cursor = path.join(cursor, segments[i]);
    let stat;
    try { stat = fs.lstatSync(cursor); }
    catch (error) {
      if (error?.code === "ENOENT") return { missing: true };
      refuse("history_unreadable");
    }
    if (stat.isSymbolicLink()) refuse("history_path_unsafe");
    const last = i === segments.length - 1;
    if (fileAtEnd && last ? !stat.isFile() : !stat.isDirectory()) {
      refuse("history_path_unsafe");
    }
    let resolved;
    try { resolved = fs.realpathSync.native(cursor); }
    catch { refuse("history_unreadable"); }
    // Windows realpath may expand 8.3 aliases or reformat a native path.
    // lstat rejects reparse links; compare canonical ROOT to canonical FILE below.
    if (process.platform !== "win32" && pathKey(resolved) !== pathKey(cursor)) {
      refuse("history_path_unsafe");
    }
    if (last) return { missing: false, stat };
  }
  refuse("history_path_unsafe");
}
function readBoundedFile(location, expectedStat, maxBytes) {
  let fd;
  try {
    // NONBLOCK is POSIX-specific and can reject normal Windows file opens.
    // lstat has already attested a regular file, not a device or pipe.
    const flags = fs.constants.O_RDONLY
      | (process.platform === "win32" ? 0
        : (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0));
    fd = fs.openSync(location, flags);
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || !sameFile(expectedStat, opened) || opened.size > maxBytes) {
      refuse("history_unreadable");
    }
    // A file may grow AFTER fstat. Never allocate/read without a hard cap.
    const buffer = Buffer.alloc(maxBytes + 1);
    let length = 0;
    while (length < buffer.length) {
      const n = fs.readSync(fd, buffer, length, buffer.length - length, null);
      if (n === 0) break;
      length += n;
    }
    if (length > maxBytes || !sameFile(opened, fs.fstatSync(fd))) {
      refuse("history_unreadable");
    }
    return buffer.subarray(0, length);
  } catch (error) {
    if (error instanceof PreflightRefusal) throw error;
    refuse("history_unreadable");
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
function inspectSidecars(location) {
  // These are only known adjacent warning signals, never a global owner search.
  for (const suffix of [".scheduler-lock", ".write-lock", ".owner", ".publication"]) {
    const state = inspectComponents(location + suffix, true);
    if (!state.missing) refuse("history_state_requires_review");
  }
}
function frozenDiagnosis(status, reason, count, inspected, present, missing, v3, charged, recover) {
  return Object.freeze({
    version: VERSION,
    trust: "untrusted",
    authoritative: false,
    installationHistoryVerified: false,
    operatorReviewRequired: true,
    status, reason,
    declaredPathsInspected: inspected === count && count > 0,
    candidateCount: count,
    inspectedCount: inspected,
    presentCount: present,
    missingCount: missing,
    currentV3Count: v3,
    chargedV3Count: charged,
    recoveryOrPublicationObserved: recover,
  });
}
/**
 * Only the explicitly enumerated paths are inspected. Even complete absence in
 * this declared scope is NOT proof of the operator's full installation history.
 * Each candidate is {journalPath: absolute path, installationId: declared ID}.
 * expectedIdentity binds installationId, databaseIdentity, policyIdentity,
 * grantRef AND grantAccountingRef; no grant is created or inferred.
 */
export function inspectScheduledAcquisitionInstallationHistory({
  inspectionRoot, candidateJournalPaths, expectedIdentity,
  maxBytes = DEFAULT_MAX_BYTES,
} = {}) {
  let count = 0, inspected = 0, present = 0, missing = 0, v3 = 0, charged = 0;
  let recoveryOrPublicationObserved = false;
  try {
    // Validate and copy all caller-owned descriptors before ANY path traversal.
    // In particular, a for...of over the unvalidated array would invoke getters.
    const expected = dataRecord(expectedIdentity, [
      "installationId", "databaseIdentity", "policyIdentity",
      "grantRef", "grantAccountingRef",
    ]);
    const candidates = dataCandidates(candidateJournalPaths);
    if (!identifier(expected.installationId)
        || !identifier(expected.databaseIdentity)
        || !identifier(expected.policyIdentity)
        || !GRANT_REF.test(expected.grantRef)
        || !ACCOUNTING_REF.test(expected.grantAccountingRef)
        || !Number.isSafeInteger(maxBytes) || maxBytes < 16_384
        || maxBytes > 16 * 1024 * 1024) {
      refuse("invalid_inspection_request");
    }
    for (const candidate of candidates) {
      if (!identifier(candidate.installationId)) refuse("invalid_inspection_request");
    }
    count = candidates.length;
    const root = safePath(inspectionRoot);
    const rootStat = inspectComponents(root);
    if (rootStat.missing) refuse("history_unreadable");
    const canonicalRoot = fs.realpathSync.native(root);
    const seenPaths = new Set(), seenFiles = new Set();
    for (const candidate of candidates) {
      const location = safePath(candidate.journalPath);
      if (!contained(root, location)) refuse("history_path_unsafe");
      const key = pathKey(location);
      if (seenPaths.has(key)) refuse("ambiguous_history_paths");
      seenPaths.add(key);
      // Reject both the journal and any known adjacent owner/lock signals.
      inspectSidecars(location);
      const state = inspectComponents(location, true);
      if (state.missing) {
        missing++;
        inspected++;
        continue;
      }
      present++;
      // Canonical confinement is independent of Windows short-name spelling.
      const canonicalCandidate = fs.realpathSync.native(location);
      if (!contained(canonicalRoot, canonicalCandidate)) refuse("history_path_unsafe");
      const inode = state.stat.ino > 0 ? state.stat.dev + ":" + state.stat.ino : null;
      if (inode && seenFiles.has(inode)) refuse("ambiguous_history_paths");
      if (inode) seenFiles.add(inode);
      if (state.stat.size > maxBytes) refuse("history_unreadable");
      const bytes = readBoundedFile(location, state.stat, maxBytes);
      let raw;
      try { raw = JSON.parse(bytes.toString("utf8")); }
      catch { refuse("legacy_or_unknown_history_requires_operator_review"); }
      if (!plain(raw) || raw.version !== SCHEDULED_ACQUISITION_JOURNAL_VERSION) {
        refuse("legacy_or_unknown_history_requires_operator_review");
      }
      let journal;
      try { journal = readScheduledAcquisitionJournal({ journalPath: location, maxBytes }); }
      catch { refuse("legacy_or_unknown_history_requires_operator_review"); }
      // Detect a concurrent replacement/change across the existing v3 reader.
      const again = inspectComponents(location, true);
      if (again.missing || !sameFile(state.stat, again.stat)) refuse("history_unreadable");
      if (!readBoundedFile(location, again.stat, maxBytes).equals(bytes)
          || JSON.stringify(journal) !== JSON.stringify(raw)) {
        refuse("history_unreadable");
      }
      if (candidate.installationId !== journal.installationId
          || journal.installationId !== expected.installationId
          || journal.databaseIdentity !== expected.databaseIdentity
          || journal.policyIdentity !== expected.policyIdentity
          || journal.grantRef !== expected.grantRef
          || journal.grantAccountingRef !== expected.grantAccountingRef) {
        refuse("history_foreign_identity");
      }
      v3++;
      const budget = journal.budgetWindow;
      if (budget.lastChargeAtUnix !== null) charged++;
      const risk = journal.runs.some(run => run.state !== "completed" || run.uncertain
        || run.unitOutcomes.some(unit => unit.publication === "verified_published"))
        || Object.values(journal.units).some(unit => unit.recoveryRequired
          || unit.authenticationRequired || unit.authorizationBlocked
          || unit.lastOutcome === "recovery_required");
      if (risk) {
        recoveryOrPublicationObserved = true;
        refuse("history_state_requires_review");
      }
      inspected++;
    }
    if (v3 > 1) refuse("ambiguous_history_paths");
    const status = v3 === 0 ? "no_history_within_declared_scope"
      : charged > 0 ? "current_v3_charged_history" : "current_v3_uncharged_history";
    const reason = v3 === 0 ? "declared_scope_only"
      : charged > 0 ? "charged_history_present" : "current_journal_present";
    return frozenDiagnosis(status, reason, count, inspected, present, missing,
      v3, charged, recoveryOrPublicationObserved);
  } catch (error) {
    const reason = error instanceof PreflightRefusal && REVIEW.has(error.reason)
      ? error.reason : "history_unreadable";
    return frozenDiagnosis("operator_review_required", reason, count, inspected, present,
      missing, v3, charged, recoveryOrPublicationObserved);
  }
}
