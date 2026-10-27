import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { openStore } from "../src/store.js";
import { verifyReplay } from "../src/replay.js";
import { computeWorldStateDurableFingerprint } from "../src/world-state-durable-fingerprint.js";
import { inspectWorldStateAccess } from "../src/world-state-access-ownership.js";
import { READ_ONLY_FUNCTIONS } from "../../vu-moodle-connector/src/moodle-client.js";
import { canonicalJson, sha256 } from "../src/canonical.js";
import { ACADEMIC_FRESHNESS_POLICY } from "../src/freshness.js";
import {
  createScheduledAcquisitionGrant, scheduledAcquisitionUnitDescriptor,
  SCHEDULED_ACQUISITION_POLICY_VERSION, SCHEDULED_ACQUISITION_UNIT_ORDER,
} from "../src/academic/scheduled-acquisition-grant.js";
import {
  initializeScheduledAcquisitionReconciliationJournal,
  reconcileScheduledAcquisitionTick,
} from "../src/academic/scheduled-acquisition-reconciliation.js";
import { releaseScheduledAcquisitionSingleFlight } from "../src/academic/scheduled-acquisition-journal.js";
import { deriveUntrustedScheduledMoodlePlanBinding } from "../src/academic/scheduled-acquisition-moodle-plan-binding.js";
import {
  buildSupervisedAcademicAcquisitionPlan,
  createSupervisedAcquisitionAuthority,
  runSupervisedAcademicAcquisitionCycle,
} from "../src/academic/supervised-acquisition-cycle.js";
import { createExistingAcademicSourceOperations } from "../src/academic/supervised-acquisition-existing-sources.js";
import {
  MOODLE_SOURCE_EVIDENCE_VERSION,
  computeMoodleSourceEvidencePlanDigest,
  normalizeMoodleSourceEvidence,
  buildUntrustedScheduledMoodleSourceOutcomes,
  inspectMoodleSourceWorldBinding,
} from "../src/academic/scheduled-acquisition-moodle-source-evidence.js";

const NOW=1_800_100_000;
const ACCOUNT="emokymai.vu.lt";
const quiet=Object.freeze({info(){},warn(){},error(){}});
const binding=dbPath=>({
  replayDigest:verifyReplay(dbPath).actualDigest,
  durableFingerprint:computeWorldStateDurableFingerprint(dbPath),
});
function fixture(t,label){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-c2b1-"+label+"-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const dbPath=path.join(dir,"world.sqlite");
  const store=openStore(dbPath);store.close();
  return {dbPath,base:binding(dbPath)};
}
function siteInfo(){
  return {siteurl:"https://emokymai.vu.lt",release:"offline-fixture",
    functions:[...READ_ONLY_FUNCTIONS].map(name=>({name}))};
}
function course(){
  return {id:101,fullname:"Synthetic Academic Course",shortname:"SYN",
    startdate:NOW-10000,enddate:NOW+100000,enablecompletion:1};
}
function configured({client,enabled=true}){
  return createExistingAcademicSourceOperations({
    moodle:{account:ACCOUNT,client,logger:quiet,sourceEvidence:enabled},
  });
}
async function cycle({dbPath,initialReplayDigest,client,keys,cycleId,enabled=true,
  withEvidence=true,account=ACCOUNT, now=NOW+8, operations=null}){
  const plan=buildSupervisedAcademicAcquisitionPlan({moodleRefreshSources:keys});
  return runSupervisedAcademicAcquisitionCycle({
    dbPath,cycleId,plan,
    operations:operations??configured({client,enabled}),
    initialReplayDigest,
    executionAuthority:createSupervisedAcquisitionAuthority({approved:true}),
    nowUnix:NOW,publicationMaxWaitMs:0,
    includeMoodleSourceEvidence:withEvidence,moodleSourceAccount:account,
    completionNowUnix:()=>now,
  });
}
function preparePlanning(t, world, { keys, runId, admittedUnits = SCHEDULED_ACQUISITION_UNIT_ORDER }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jarvis-c2b1-integrated-journal-"));
  const journalPath = path.join(dir, "scheduler-v3.json");
  const descriptors = admittedUnits.map(scheduledAcquisitionUnitDescriptor);
  const unique = values => [...new Set(values)];
  const grant = createScheduledAcquisitionGrant({
    installationId:"synthetic.installation", databaseIdentity:"synthetic.database",
    accounts:{ moodle:ACCOUNT, calendar:"synthetic.calendar", gmail:"synthetic.gmail" },
    admittedUnits,
    allowedOperationIds:unique(descriptors.map(x=>x.operationId)),
    allowedQueryIds:unique(descriptors.map(x=>x.queryId)),
    allowedDependencyIds:unique(descriptors.flatMap(x=>x.dependencies)),
    codeIdentity:"synthetic.code", configIdentity:"synthetic.config",
    policyIdentity:SCHEDULED_ACQUISITION_POLICY_VERSION, refreshMode:"on_nonfresh",
    activeFromUnix:NOW-3600, expiresAtUnix:NOW+604800,
    paused:false, revoked:false,
    unitBudgets:Object.fromEntries(admittedUnits.map(id=>[id,{
      attemptLimit:10,httpAttemptLimit:2,oauthAttemptLimit:1,runtimeMsLimit:5000,
    }])),
    rollingBudget:{ windowSeconds:86400,attemptLimit:100,httpAttemptLimit:200,
      oauthAttemptLimit:100,runtimeMsLimit:1000000 },
    journalPolicy:{maxBytes:1048576,maxRuns:128,maxNoopReceipts:32},
  });
  const candidatePlan = {
    version:"current-academic-acquisition-plan-v1",
    plan:structuredClone(buildSupervisedAcademicAcquisitionPlan({moodleRefreshSources:keys})),
    initialReplayDigest:world.base.replayDigest,
    initialDurableFingerprint:world.base.durableFingerprint,
    evidence:{ evaluatedAtUnix:NOW,providerContentUsedAsAuthority:false },
  };
  initializeScheduledAcquisitionReconciliationJournal({
    journalPath,grant,nowUnix:NOW-60,runtimeEpoch:"synthetic-epoch",
  });
  const reconciliation = reconcileScheduledAcquisitionTick({
    journalPath,candidatePlan,grant,schedulerRunId:runId,
    runtimeIdentity:"synthetic.runtime",runtimeEpoch:"synthetic-epoch",
    installationId:grant.installationId,databaseIdentity:grant.databaseIdentity,
    accounts:grant.accounts,codeIdentity:grant.codeIdentity,
    configIdentity:grant.configIdentity,policyIdentity:grant.policyIdentity,
    initialStateBinding:{...world.base},
    worldStateSafety:{
      version:"scheduled-acquisition-world-state-safety-v1",
      integrityOk:true,replayMatched:true,
      replayDigest:world.base.replayDigest,durableFingerprint:world.base.durableFingerprint,
      ownerPresent:false,publicationPresent:false,writeLeasePresent:false,
      recoveryRequired:false,
    },
    wallNowUnix:NOW,monotonicNowMs:10000,globalStop:false,
    wake:{kind:"scheduled",missedTickCount:0},
  });
  t.after(()=>{
    try {
      if(reconciliation.singleFlightLease)releaseScheduledAcquisitionSingleFlight(reconciliation.singleFlightLease);
    } finally { fs.rmSync(dir,{recursive:true,force:true}); }
  });
  assert.equal(reconciliation.status,"admitted");
  const planBinding = deriveUntrustedScheduledMoodlePlanBinding({
    candidatePlan,reconciliation,expectedRunId:runId,
    sourceAccount:ACCOUNT,initialStateBinding:{...world.base},
  });
  const schedulerContext = {
    runId,runtimeEpoch:"synthetic-epoch",
    installationId:grant.installationId,databaseIdentity:grant.databaseIdentity,
    grantRef:grant.grantRef,accounts:grant.accounts,
    codeIdentity:grant.codeIdentity,configIdentity:grant.configIdentity,
    policyIdentity:grant.policyIdentity,
    candidatePlanDigest:planBinding.schedulerCandidatePlanDigest,
    effectivePlanDigest:planBinding.schedulerEffectivePlanDigest,
  };
  return { sourcePlanning:{ candidatePlan,reconciliation,planBinding },
    schedulerContext, planBinding,grant,reconciliation };
}
test("C2B1 deterministic source plan digest admits exactly policy keys and source scopes",()=>{
  const keys=["courses","assignments","capabilities"];
  const scopes=["active_courses","active_assignments","source_capabilities"];
  const a=computeMoodleSourceEvidencePlanDigest({cycleId:"c-1",sourceAccount:ACCOUNT,
    sourceKeys:keys,scopes});
  const b=computeMoodleSourceEvidencePlanDigest({cycleId:"c-1",sourceAccount:ACCOUNT,
    sourceKeys:keys,scopes});
  assert.equal(a,b);assert.match(a,/^[a-f0-9]{64}$/);
  for(const v of [
    {sourceKeys:["capabilities","courses","assignments"],scopes},
    {sourceKeys:["courses","courses"],scopes:["active_courses","active_courses"]},
    {sourceKeys:keys,scopes:["active_courses","active_assignments","grades"]},
    {sourceKeys:["grades"],scopes:["grades"]},
  ])assert.throws(()=>computeMoodleSourceEvidencePlanDigest({
    cycleId:"c-1",sourceAccount:ACCOUNT,...v,
  }),{code:"moodle_source_evidence_invalid"});
  assert.notEqual(a,computeMoodleSourceEvidencePlanDigest({
    cycleId:"c-2",sourceAccount:ACCOUNT,sourceKeys:keys,scopes,
  }));
});
test("C2B1 recorded real temporary World State course ingestion is untrusted and carries null transport counts",async(t)=>{
  const f=fixture(t,"success");
  const planned=preparePlanning(t,f,{keys:["courses"],runId:"course-success"});
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"course-success",keys:planned.planBinding.sourcePlanInputs.sourceKeys,
    client:{async listCourses(){return [course()];}}});
  assert.equal(result.status,"completed");
  assert.equal(result.completedAtUnix,NOW+8);
  assert.equal(result.sourceEvidenceTrust,"untrusted");
  assert.equal(result.moodleSourceEvidence.status,"verified");
  assert.deepEqual(result.moodleSourceEvidence.sourceKeys,["courses"]);
  const e=result.moodleSourceEvidence;
  assert.equal(e.records[0].sourceKey,"courses");
  assert.equal(e.records[0].state,"verified");
  assert.notEqual(e.records[0].before.replayDigest,e.records[0].after.replayDigest);
  assert.equal(e.records[0].before.durableFingerprint,f.base.durableFingerprint);
  assert.equal(e.records[0].after.replayDigest,result.finalReplayDigest);
  assert.equal(e.httpAttempts,null);
  assert.equal(e.oauthAttempts,null);
  assert.equal(e.providerContact,"unknown");
  assert.equal(e.publication,"unknown");
  assert.equal(inspectWorldStateAccess(f.dbPath).owner,null);
  assert.deepEqual(inspectMoodleSourceWorldBinding({dbPath:f.dbPath}).binding,binding(f.dbPath));
  const translated=buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:result,schedulerContext:planned.schedulerContext,sourcePlanning:planned.sourcePlanning,
  });
  assert.equal(translated.authoritative,false);
  assert.equal(translated.trust,"untrusted");
  assert.equal(translated.cycleStatus,"recovery_required");
  assert.equal(translated.recoveryRequired,true);
  assert.deepEqual(translated.selectedUnits,["moodle:courses"]);
  assert.equal(planned.planBinding.sourcePlanDigest,null);
  assert.equal(planned.planBinding.schedulerCandidatePlanDigest,sha256(planned.sourcePlanning.candidatePlan));
  assert.equal(planned.planBinding.schedulerEffectivePlanDigest,sha256(planned.reconciliation.effectivePlan));
  assert.notEqual(translated.sourcePlanDigest,planned.schedulerContext.candidatePlanDigest);
  assert.notEqual(translated.sourcePlanDigest,planned.schedulerContext.effectivePlanDigest);
  assert.equal(translated.sourcePlanDigest,e.planDigest);
  assert.deepEqual(translated.schedulerPlanBinding.sourcePlanInputs,
    planned.planBinding.sourcePlanInputs);
  const unit=translated.units[0];
  assert.equal(unit.disposition,"uncertain");
  assert.equal(unit.dispatch,"unknown");
  assert.equal(unit.providerContact,"unknown");
  assert.equal(unit.publication,"unknown");
  assert.equal(unit.httpAttempts,null);
  assert.equal(unit.oauthAttempts,null);
  assert.equal(unit.finalStateBinding,null);
  assert.equal(unit.errorCode,"publication_uncertain");
});
test("C2B1 capabilities and courses evidence survives later assignments failure with future selected scopes blocked",async(t)=>{
  const f=fixture(t,"partial");
  const client={
    async getSiteInfo(){return siteInfo();},
    async listCourses(){return [course()];},
    async listAssignments(){throw new Error("Bearer fake-secret /student/991");},
  };
  const planned=preparePlanning(t,f,{keys:["courses","assignments","submissions","capabilities"],runId:"partial-moodle"});
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"partial-moodle",keys:planned.planBinding.sourcePlanInputs.sourceKeys,
    client});
  assert.equal(result.status,"recovery_required");
  const e=result.moodleSourceEvidence;
  assert.ok(e,"source evidence must survive coordinator release refusal");
  assert.deepEqual(e.records.map(x=>x.sourceKey),[
    "capabilities","courses","assignments","submissions",
  ]);
  assert.equal(e.records[0].state,"verified");
  assert.equal(e.records[1].state,"verified");
  assert.notEqual(e.records[0].after.replayDigest,e.records[0].before.replayDigest);
  assert.equal(e.records[1].before.replayDigest,e.records[0].after.replayDigest);
  assert.ok(["failed","unknown"].includes(e.records[2].state));
  assert.equal(e.records[2].phase,"entered");
  assert.equal(e.records[2].after,null);
  assert.equal(e.records[3].state,"blocked");
  assert.equal(e.records[3].phase,"not_entered");
  assert.equal(e.records[3].errorCode,"blocked_dependency");
  assert.equal(e.httpAttempts,null);
  assert.equal(e.oauthAttempts,null);
  assert.ok(inspectWorldStateAccess(f.dbPath).owner,"partial ingest must not discard owner");
  assert.ok(!JSON.stringify(e).includes("fake-secret"));
  assert.ok(!JSON.stringify(result).includes("/student/991"));
  // Failed ingestion can mutate replay and leave a purpose-bound
  // publication barrier from coordinator release. Its local scope record
  // remains available, but no scheduler terminal evidence can be emitted
  // while that recovery state is ambiguous.
  const beforeAccess=inspectWorldStateAccess(f.dbPath);
  const savedOwner=fs.readFileSync(f.dbPath+".acq-access/owner.json");
  const barrierPath=f.dbPath+".acq-access/publication.json";
  const savedBarrier=fs.existsSync(barrierPath)?fs.readFileSync(barrierPath):null;
  assert.throws(()=>buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:result,schedulerContext:planned.schedulerContext,sourcePlanning:planned.sourcePlanning,
  }),{code:"moodle_source_evidence_invalid"});
  assert.deepEqual(fs.readFileSync(f.dbPath+".acq-access/owner.json"),savedOwner);
  assert.equal(fs.existsSync(barrierPath),savedBarrier!==null);
  if(savedBarrier!==null)assert.deepEqual(fs.readFileSync(barrierPath),savedBarrier);
  assert.ok(beforeAccess.owner);
  assert.equal(result.moodleSourceEvidence.records[0].state,"verified");
  assert.equal(result.moodleSourceEvidence.records[1].state,"verified");

  // A foreign changed owner must NEVER be mistaken for the original
  // generation; the adapter must refuse without deleting or fixing residue.
  const ownerPath=f.dbPath+".acq-access/owner.json";
  const original=JSON.parse(fs.readFileSync(ownerPath,"utf8"));
  original.ownerId="00000000-0000-4000-8000-000000000000";
  fs.writeFileSync(ownerPath,JSON.stringify(original)+"\n");
  const foreign=fs.readFileSync(ownerPath);
  assert.throws(()=>buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:result,schedulerContext:planned.schedulerContext,sourcePlanning:planned.sourcePlanning,
  }),{code:"moodle_source_evidence_invalid"});
  assert.deepEqual(fs.readFileSync(ownerPath),foreign);
});
test("C2B1 fake verified result without source-owned receipt fails closed and retains owner",async(t)=>{
  const f=fixture(t,"fake");
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"fake-verified",keys:["courses"],client:{},
    operations:{moodle:async()=>({status:"verified_in_place",
      nextReplayDigest:"b".repeat(64)})}});
  assert.equal(result.status,"recovery_required");
  assert.equal(result.moodleSourceEvidence,null);
  assert.ok(inspectWorldStateAccess(f.dbPath).owner);
});
test("C2B1 absent/malformed owner, source, plan, scope or successor claims fail closed",async(t)=>{
  const f=fixture(t,"forge");
  const planned=preparePlanning(t,f,{keys:["courses"],runId:"forge-base"});
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"forge-base",keys:planned.planBinding.sourcePlanInputs.sourceKeys,
    client:{async listCourses(){return [course()];}}});
  assert.equal(result.status,"completed");
  const e=result.moodleSourceEvidence;
  const expected={cycleId:e.cycleId,sourceAccount:e.sourceAccount,
    sourceKeys:e.sourceKeys,scopes:e.scopes,
    ownerId:e.ownerId,ownerGeneration:e.ownerGeneration};
  const raw={
    version:MOODLE_SOURCE_EVIDENCE_VERSION,cycleId:e.cycleId,sourceAccount:e.sourceAccount,
    planDigest:e.planDigest,sourceKeys:[...e.sourceKeys],scopes:[...e.scopes],
    ownerId:e.ownerId,ownerGeneration:e.ownerGeneration,
    initialStateBinding:e.initialStateBinding,finalStateBinding:e.finalStateBinding,
    records:e.records.map(x=>({...x})),status:e.status,
  };
  assert.equal(normalizeMoodleSourceEvidence(raw,expected).authoritative,false);
  for(const altered of [
    {...raw,sourceAccount:"foreign"}, {...raw,planDigest:"b".repeat(64)},
    {...raw,ownerId:"foreign"},{...raw,ownerGeneration:9},
    {...raw,sourceKeys:["capabilities"]},
    {...raw,scopes:["grades"]},
    {...raw,records:[...raw.records,raw.records[0]]},
    {...raw,records:[{...raw.records[0],after:{...raw.records[0].after,
      replayDigest:"f".repeat(64)} }]},
    {...raw,records:[{...raw.records[0],state:"verified",phase:"not_entered"}]},
    {...raw,records:[{...raw.records[0],httpAttempts:0}]},
    {...raw,status:"failed"},
  ])assert.throws(()=>normalizeMoodleSourceEvidence(altered,expected),
    {code:"moodle_source_evidence_invalid"});
  const ctx=planned.schedulerContext;
  for(const alteredCycle of [
    {...result, outcomes:[{...result.outcomes[0],status:"failed"},...result.outcomes.slice(1)]},
    {...result, outcomes:[{...result.outcomes[0],nextReplayDigest:"f".repeat(64)},...result.outcomes.slice(1)]},
    {...result, outcomes:[{...result.outcomes[0],generationAfter:99},...result.outcomes.slice(1)]},
    {...result, outcomes:[{...result.outcomes[0],generationBefore:99},...result.outcomes.slice(1)]},
    {...result,status:"completed",moodleSourceEvidence:{...e,status:"failed"}},
  ]) assert.throws(()=>buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:alteredCycle,schedulerContext:ctx,sourcePlanning:planned.sourcePlanning,
  }),{code:"moodle_source_evidence_invalid"});
  const context=planned.schedulerContext;
  for(const c of [
    {...context,accounts:{...context.accounts,moodle:"foreign"}},
    {...context,candidatePlanDigest:"f".repeat(64)},
    {...context,effectivePlanDigest:"f".repeat(64)},
    {...context,runId:"other"},
  ])assert.throws(()=>buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:result,schedulerContext:c,sourcePlanning:planned.sourcePlanning,
  }),{code:"moodle_source_evidence_invalid"});
  assert.throws(()=>buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:result,sourceEvidence:{...raw,status:"completed"},
    schedulerContext:context,sourcePlanning:planned.sourcePlanning,
  }),{code:"moodle_source_evidence_invalid"});
});
test("C2B1 existing unsupervised evidence default remains unchanged, no fabricated UTC",async(t)=>{
  const f=fixture(t,"legacy");
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"legacy-cycle",keys:["courses"],enabled:false,withEvidence:false,
    client:{async listCourses(){return [course()];}}});
  assert.equal(result.status,"completed");
  assert.equal(result.completedAtUnix,NOW);
  assert.equal(Object.hasOwn(result,"moodleSourceEvidence"),false);
  assert.equal(Object.hasOwn(result,"sourceEvidenceTrust"),false);
});
test("C2B1 completion clock unknown is explicit null rather than synthetic start UTC",async(t)=>{
  const f=fixture(t,"clock");
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"clock-unknown",keys:["courses"],now:NOW-1,
    client:{async listCourses(){return [course()];}}});
  assert.equal(result.status,"completed");
  assert.equal(result.completedAtUnix,null);
  assert.equal(result.sourceEvidenceTrust,"untrusted");
});
test("C2B1 source receipt has no tokens, raw names or fabricated HTTP/OAuth counters",async(t)=>{
  const f=fixture(t,"privacy");
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"privacy-cycle",keys:["courses"],
    client:{async listCourses(){return [{...course(),fullname:"Private Student Name"}];}}});
  assert.equal(result.status,"completed");
  const encoded=JSON.stringify(result.moodleSourceEvidence);
  for(const secret of ["Private Student Name","authorization","wstoken",
    "Bearer","studentId","token="]) assert.equal(encoded.includes(secret),false);
  assert.equal(result.moodleSourceEvidence.httpAttempts,null);
  assert.equal(result.moodleSourceEvidence.oauthAttempts,null);
});
