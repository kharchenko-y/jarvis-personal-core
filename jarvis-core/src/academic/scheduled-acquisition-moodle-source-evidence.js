import { canonicalJson, sha256 } from "../canonical.js";
import { ACADEMIC_FRESHNESS_POLICY } from "../freshness.js";
import { verifyReplay } from "../replay.js";
import { computeWorldStateDurableFingerprint } from "../world-state-durable-fingerprint.js";
import { inspectWorldStateAccess } from "../world-state-access-ownership.js";
import { SCHEDULED_ACQUISITION_UNIT_ORDER } from "./scheduled-acquisition-grant.js";
import { deriveUntrustedScheduledMoodlePlanBinding } from "./scheduled-acquisition-moodle-plan-binding.js";
import {
  SCHEDULED_ACQUISITION_UNIT_OUTCOME_CONTRACT_VERSION,
  validateUntrustedScheduledAcquisitionUnitOutcomes,
} from "./scheduled-acquisition-unit-outcome-contract.js";

export const MOODLE_SOURCE_EVIDENCE_VERSION = "acq1-moodle-source-evidence-v1";
const DIGEST = /^[a-f0-9]{64}$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/;
const ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const DEPENDENCY_ORDER = Object.freeze([
  "capabilities", "courses", "assignments", "submissions",
  "quizzes", "activityCompletion", "announcements", "courseUpdates",
]);
const POLICY_ORDER = Object.freeze(Object.keys(ACADEMIC_FRESHNESS_POLICY.sources));
const UNITS = new Set(SCHEDULED_ACQUISITION_UNIT_ORDER);
const RECORD_KEYS = [
  "sourceKey", "scope", "state", "phase", "errorCode", "before", "after",
];
const EVIDENCE_KEYS = [
  "version", "cycleId", "sourceAccount", "planDigest", "sourceKeys", "scopes",
  "ownerId", "ownerGeneration", "initialStateBinding", "finalStateBinding",
  "records", "status",
];
const NORMALIZED_EVIDENCE_KEYS = [...EVIDENCE_KEYS, "trust", "authoritative",
  "httpAttempts", "oauthAttempts", "providerContact", "publication"];
const BINDING = ["replayDigest", "durableFingerprint"];
const SOURCE_PLANNING_KEYS = ["candidatePlan", "reconciliation", "planBinding"];
const RUNTIME_FIELDS = [
  "runId","runtimeEpoch","installationId","databaseIdentity","grantRef",
  "accounts","codeIdentity","configIdentity","policyIdentity",
  "candidatePlanDigest","effectivePlanDigest",
];
const VALID_STATES = new Set(["verified", "failed", "unknown", "blocked"]);
export class MoodleSourceEvidenceError extends Error {
  constructor() {
    super("ACQ-1 Moodle source evidence cannot establish a bounded diagnostic");
    this.name = "MoodleSourceEvidenceError";
    this.code = "moodle_source_evidence_invalid";
  }
}
const invalid = () => { throw new MoodleSourceEvidenceError(); };
const plain = x => x !== null && typeof x === "object" && !Array.isArray(x) &&
  Object.getPrototypeOf(x) === Object.prototype;
function exact(x, keys) {
  if (!plain(x) || Object.keys(x).length !== keys.length ||
    keys.some(k => !Object.hasOwn(x,k))) invalid();
}
const digest = x => typeof x === "string" && DIGEST.test(x);
const ident = x => typeof x === "string" && ID.test(x);
function bind(x) {
  exact(x,BINDING);
  if (!digest(x.replayDigest) || !digest(x.durableFingerprint)) invalid();
  return Object.freeze({ replayDigest:x.replayDigest, durableFingerprint:x.durableFingerprint });
}
function same(a,b) {
  return a.replayDigest === b.replayDigest && a.durableFingerprint === b.durableFingerprint;
}
function arrayEqual(a,b) {
  return Array.isArray(a) && a.length === b.length && a.every((x,i)=>x===b[i]);
}
// The planning diagnostic is caller-visible untrusted data. Compare descriptor
// values against the freshly derived, branded result; never JSON-serialize
// caller arrays/objects before ruling out executable accessors and keys.
function sameClosedData(candidate, expected) {
  const seen=new WeakSet();
  let nodes=0;
  function visit(a,b,depth) {
    if (++nodes>2048 || depth>32) return false;
    if (b===null || typeof b!=="object") return Object.is(a,b);
    const array=Array.isArray(b);
    if (!a || typeof a!=="object" || Array.isArray(a)!==array ||
      Object.getPrototypeOf(a)!==(array?Array.prototype:Object.prototype) ||
      seen.has(a)) return false;
    seen.add(a);
    const expectedKeys=Reflect.ownKeys(b);
    const actualKeys=Reflect.ownKeys(a);
    if (expectedKeys.length!==actualKeys.length ||
      actualKeys.some(k=>typeof k!=="string" || !expectedKeys.includes(k))) return false;
    for(const key of expectedKeys) {
      const descriptor=Object.getOwnPropertyDescriptor(a,key);
      const trusted=Object.getOwnPropertyDescriptor(b,key);
      if (!descriptor || !Object.hasOwn(descriptor,"value") ||
        !Object.hasOwn(trusted,"value") || !visit(descriptor.value,trusted.value,depth+1)) return false;
    }
    return true;
  }
  return visit(candidate,expected,0);
}
function orderedSelection(sourceKeys,scopes) {
  if (!Array.isArray(sourceKeys) || !Array.isArray(scopes) ||
    sourceKeys.length === 0 || sourceKeys.length > DEPENDENCY_ORDER.length ||
    sourceKeys.length !== scopes.length ||
    !arrayEqual(sourceKeys, POLICY_ORDER.filter(x=>sourceKeys.includes(x))) ||
    !arrayEqual(scopes, sourceKeys.map(x=>ACADEMIC_FRESHNESS_POLICY.sources[x]?.scope))) invalid();
  return DEPENDENCY_ORDER.filter(x=>sourceKeys.includes(x));
}
const freeze = x => {
  if (x && typeof x === "object") {
    for (const value of Object.values(x)) freeze(value);
    Object.freeze(x);
  }
  return x;
};

/** Exact, deterministic ACQ-1 plan identity; never an authorization capability. */
export function computeMoodleSourceEvidencePlanDigest({ cycleId, sourceAccount, sourceKeys, scopes }) {
  if (!ident(cycleId) || typeof sourceAccount !== "string" || !ACCOUNT.test(sourceAccount)) invalid();
  orderedSelection(sourceKeys,scopes);
  return sha256(canonicalJson({
    version:MOODLE_SOURCE_EVIDENCE_VERSION,cycleId,sourceAccount,
    sourceKeys:[...sourceKeys],scopes:[...scopes],
  }));
}

/** Read the actual temp/local World State, not a claimed replay digest. */
export function inspectMoodleSourceWorldBinding({ dbPath, ownerId = null, generation = null } = {}) {
  try {
    const replay = verifyReplay(dbPath);
    if (replay.matched !== true || !digest(replay.actualDigest)) invalid();
    const durable = computeWorldStateDurableFingerprint(dbPath);
    if (!digest(durable)) invalid();
    const access = inspectWorldStateAccess(dbPath);
    if (ownerId !== null && (access.owner?.ownerId !== ownerId ||
      access.owner.generation !== generation || access.publication !== null)) invalid();
    return Object.freeze({
      binding:Object.freeze({replayDigest:replay.actualDigest,durableFingerprint:durable}),
      ownerId:access.owner?.ownerId ?? null,
      generation:access.owner?.generation ?? null,
      ownerPresent:access.owner !== null,
      barrierPresent:access.publication !== null,
    });
  } catch { invalid(); }
}

/**
 * Closed, source-qualified diagnostic normalization. The result is never
 * authority, even if an operator supplies an apparently verified record.
 */
export function normalizeMoodleSourceEvidence(value, expected) {
  try {
    exact(expected,["cycleId","sourceAccount","sourceKeys","scopes","ownerId","ownerGeneration"]);
    exact(value,EVIDENCE_KEYS);
    if (value.version !== MOODLE_SOURCE_EVIDENCE_VERSION ||
      value.cycleId !== expected.cycleId || value.sourceAccount !== expected.sourceAccount ||
      value.ownerId !== expected.ownerId || value.ownerGeneration !== expected.ownerGeneration ||
      !ident(value.cycleId) || !ident(value.ownerId) ||
      !Number.isSafeInteger(value.ownerGeneration) || value.ownerGeneration < 0 ||
      !arrayEqual(value.sourceKeys,expected.sourceKeys) ||
      !arrayEqual(value.scopes,expected.scopes)) invalid();
    const order=orderedSelection(expected.sourceKeys,expected.scopes);
    if (value.planDigest !== computeMoodleSourceEvidencePlanDigest(expected) ||
      !Array.isArray(value.records) || value.records.length !== order.length ||
      !["verified","failed","unknown"].includes(value.status)) invalid();
    const initial=bind(value.initialStateBinding);
    let current=initial;
    let terminal=false;
    const records=[];
    for (let i=0;i<order.length;i++) {
      const row=value.records[i]; exact(row,RECORD_KEYS);
      if (row.sourceKey !== order[i] ||
        row.scope !== ACADEMIC_FRESHNESS_POLICY.sources[order[i]].scope ||
        !VALID_STATES.has(row.state) || !["entered","not_entered"].includes(row.phase) ||
        (row.errorCode !== null && !["moodle_provider_read_failed","moodle_ingestion_failed",
          "moodle_evidence_unavailable","blocked_dependency"].includes(row.errorCode))) invalid();
      const before=bind(row.before);
      if (!same(before,current)) invalid();
      let after=null;
      if (row.state==="verified") {
        if (terminal || row.phase!=="entered" || row.errorCode!==null) invalid();
        after=bind(row.after);
        current=after;
      } else if(row.state==="failed" || row.state==="unknown") {
        if (terminal || row.phase!=="entered" || row.after!==null ||
          row.errorCode===null) invalid();
        terminal=true;
      } else {
        if (!terminal || row.phase!=="not_entered" || row.after!==null ||
          row.errorCode!=="blocked_dependency") invalid();
      }
      records.push({sourceKey:row.sourceKey,scope:row.scope,state:row.state,
        phase:row.phase,errorCode:row.errorCode,before,after});
    }
    if ((value.status==="verified")===terminal ||
      (value.status==="failed" && !records.some(x=>x.state==="failed")) ||
      (value.status==="unknown" && !records.some(x=>x.state==="unknown")) ||
      !same(bind(value.finalStateBinding),current)) invalid();
    return freeze({
      version:MOODLE_SOURCE_EVIDENCE_VERSION,trust:"untrusted",authoritative:false,
      cycleId:value.cycleId,sourceAccount:value.sourceAccount,planDigest:value.planDigest,
      sourceKeys:[...value.sourceKeys],scopes:[...value.scopes],
      ownerId:value.ownerId,ownerGeneration:value.ownerGeneration,
      initialStateBinding:initial,finalStateBinding:current,records,status:value.status,
      httpAttempts:null,oauthAttempts:null,providerContact:"unknown",
      publication:"unknown",
    });
  } catch { invalid(); }
}

/**
 * Convert exact source scopes to the existing C1a closed *untrusted* envelope.
 * No applyUnitOutcome, journal mutation, grant mint, or provider transaction.
 */
export function buildUntrustedScheduledMoodleSourceOutcomes({
  dbPath, cycle, sourceEvidence, schedulerContext, sourcePlanning,
} = {}) {
  try {
    if (!plain(cycle) || !plain(schedulerContext) ||
      RUNTIME_FIELDS.some(k=>!Object.hasOwn(schedulerContext,k)) ||
      Object.keys(schedulerContext).length !== RUNTIME_FIELDS.length) invalid();
    // A caller-owned planning DTO is not an admission or dispatch permit:
    // recompute from the real in-process branded reconciliation every time.
    exact(sourcePlanning, SOURCE_PLANNING_KEYS);
    if (cycle.cycleId !== schedulerContext.runId ||
      !Array.isArray(cycle.outcomes) || cycle.outcomes[0]?.source !== "moodle" ||
      !["completed","stopped","recovery_required"].includes(cycle.status)) invalid();
    const raw=sourceEvidence ?? cycle.moodleSourceEvidence;
    if (!plain(raw)) invalid();
    const exp={cycleId:cycle.cycleId,sourceAccount:schedulerContext.accounts?.moodle,
      sourceKeys:cycle.outcomes[0].sourceKeys,scopes:cycle.outcomes[0].scopes,
      ownerId:raw.ownerId,ownerGeneration:cycle.initialOwnerGeneration};
    // The cycle deliberately exports a normalized, untrusted diagnostic.
    // Permit that exact representation as well as the exact raw source wire.
    // Never discard unknown fields or let a caller provide its own authority.
    let sourceWire=raw;
    if (Object.hasOwn(raw,"trust") || Object.hasOwn(raw,"authoritative")) {
      exact(raw,NORMALIZED_EVIDENCE_KEYS);
      if (raw.trust!=="untrusted" || raw.authoritative!==false ||
        raw.httpAttempts!==null || raw.oauthAttempts!==null ||
        raw.providerContact!=="unknown" || raw.publication!=="unknown") invalid();
      sourceWire=Object.fromEntries(EVIDENCE_KEYS.map(k=>[k,raw[k]]));
    }
    const evidence=normalizeMoodleSourceEvidence(sourceWire,exp);
    const aggregate=cycle.outcomes[0];
    if (aggregate.generationBefore !== evidence.ownerGeneration ||
      aggregate.previousReplayDigest !== evidence.initialStateBinding.replayDigest ||
      (aggregate.status === "verified") !== (evidence.status === "verified") ||
      (cycle.status === "completed" && evidence.status !== "verified") ||
      (aggregate.status === "verified" && (
        aggregate.nextReplayDigest !== evidence.finalStateBinding.replayDigest ||
        aggregate.generationAfter !== evidence.ownerGeneration +
          (evidence.initialStateBinding.replayDigest === evidence.finalStateBinding.replayDigest ? 0 : 1)
      ))) invalid();
    if (evidence.initialStateBinding.replayDigest !== cycle.initialReplayDigest ||
      !ident(schedulerContext.runId)) invalid();
    const verifiedPlanBinding = deriveUntrustedScheduledMoodlePlanBinding({
      candidatePlan:sourcePlanning.candidatePlan,
      reconciliation:sourcePlanning.reconciliation,
      expectedRunId:schedulerContext.runId,
      sourceAccount:schedulerContext.accounts?.moodle,
      initialStateBinding:evidence.initialStateBinding,
    });
    if (!plain(sourcePlanning.planBinding) ||
      !sameClosedData(sourcePlanning.planBinding,verifiedPlanBinding) ||
      schedulerContext.candidatePlanDigest !== verifiedPlanBinding.schedulerCandidatePlanDigest ||
      schedulerContext.effectivePlanDigest !== verifiedPlanBinding.schedulerEffectivePlanDigest ||
      schedulerContext.runtimeEpoch !== sourcePlanning.reconciliation.singleFlightLease.runtimeEpoch ||
      schedulerContext.installationId !== sourcePlanning.reconciliation.invocationCapability.installationId ||
      schedulerContext.databaseIdentity !== sourcePlanning.reconciliation.invocationCapability.databaseIdentity ||
      schedulerContext.grantRef !== sourcePlanning.reconciliation.invocationCapability.grantRef ||
      canonicalJson(schedulerContext.accounts) !==
        canonicalJson(sourcePlanning.reconciliation.invocationCapability.accounts) ||
      schedulerContext.policyIdentity !== sourcePlanning.reconciliation.effectivePlan.policyIdentity ||
      !arrayEqual(verifiedPlanBinding.sourcePlanInputs.sourceKeys, evidence.sourceKeys) ||
      !arrayEqual(verifiedPlanBinding.sourcePlanInputs.scopes, evidence.scopes) ||
      verifiedPlanBinding.sourcePlanInputs.cycleId !== cycle.cycleId ||
      verifiedPlanBinding.sourcePlanInputs.sourceAccount !== evidence.sourceAccount ||
      !same(verifiedPlanBinding.initialStateBinding,evidence.initialStateBinding)) invalid();
    // Source-plan identity is derived independently from the *executed*
    // ACQ-1 source-owned selection; it is NOT either scheduler plan digest.
    const sourcePlanDigest = computeMoodleSourceEvidencePlanDigest({
      cycleId:cycle.cycleId,sourceAccount:evidence.sourceAccount,
      sourceKeys:aggregate.sourceKeys,scopes:aggregate.scopes,
    });
    if (sourcePlanDigest !== evidence.planDigest ||
      sourcePlanDigest !== computeMoodleSourceEvidencePlanDigest(verifiedPlanBinding.sourcePlanInputs)) invalid();
    // Independently inspect the *current* durable state: a mocked
    // verified_in_place response does not suffice, nor does owner residue.
    const actual=inspectMoodleSourceWorldBinding({dbPath});
    const exactSuccessor=same(actual.binding,evidence.finalStateBinding);
    if (actual.ownerPresent && (actual.ownerId!==evidence.ownerId ||
      actual.generation!==evidence.ownerGeneration)) invalid();
    if (!exactSuccessor) {
      // A failed/unknown later scope can leave a FAILED ingestion run in
      // World State after earlier scope checkpoints were truly verified.
      // Retain only *untrusted* per-unit diagnostics in the exact owned
      // recovery state; never call that changed durable state a published
      // successor. Foreign/removed owners or stale successful claims fail.
      if (cycle.status!=="recovery_required" ||
        evidence.status==="verified" || !actual.ownerPresent ||
        actual.barrierPresent) invalid();
    }
    if (cycle.status==="completed" && (actual.ownerPresent || actual.barrierPresent ||
      cycle.finalReplayDigest !== actual.binding.replayDigest)) invalid();
    if (cycle.status!=="completed" && evidence.status==="verified" &&
      cycle.outcomes[0].status!=="verified") invalid();
    const ordered=SCHEDULED_ACQUISITION_UNIT_ORDER.filter(x=>
      x.startsWith("moodle:") && evidence.sourceKeys.includes(x.slice(7)));
    const lookup=new Map(evidence.records.map(x=>[x.sourceKey,x]));
    const units=ordered.map(unitId=>{
      const row=lookup.get(unitId.slice(7));
      if (!row) invalid();
      const notEntered=row.phase==="not_entered";
      const errorCode=notEntered?"blocked_dependency":
        row.state==="verified"?"publication_uncertain":
          "provider_contact_uncertain";
      return {
        unitId,disposition:notEntered?"blocked_pre_dispatch":"uncertain",
        dispatch:notEntered?"not_dispatched":"unknown",
        providerContact:"unknown",publication:"unknown",
        errorCode,retryNotBeforeUnix:null,httpAttempts:null,oauthAttempts:null,
        evidenceRefs:[],initialStateBinding:row.before,finalStateBinding:null,
      };
    });
    const envelope=validateUntrustedScheduledAcquisitionUnitOutcomes({
      version:SCHEDULED_ACQUISITION_UNIT_OUTCOME_CONTRACT_VERSION,
      ...schedulerContext,initialStateBinding:evidence.initialStateBinding,
      finalStateBinding:null,cycleStatus:"recovery_required",
      selectedUnits:ordered,units,
    });
    return Object.freeze({
      ...envelope,sourceEvidence:evidence,sourcePlanDigest,
      schedulerPlanBinding:verifiedPlanBinding,durableReplayVerified:true,
      sourceSuccessorBindingMatched:exactSuccessor,
      recoveryRequired:true,trust:"untrusted",authoritative:false,
    });
  } catch { invalid(); }
}
