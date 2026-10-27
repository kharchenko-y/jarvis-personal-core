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
function scheduler(evidence){
  return {
    runId:evidence.cycleId,runtimeEpoch:"epoch-1",
    installationId:"local-install",databaseIdentity:"temp-state",
    grantRef:"sgrant."+"a".repeat(32),
    accounts:{moodle:ACCOUNT,calendar:"default",gmail:"default"},
    codeIdentity:"code-1",configIdentity:"config-1",policyIdentity:"policy-1",
    candidatePlanDigest:evidence.planDigest,effectivePlanDigest:evidence.planDigest,
  };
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
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"course-success",keys:["courses"],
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
    dbPath:f.dbPath,cycle:result,schedulerContext:scheduler(e),
  });
  assert.equal(translated.authoritative,false);
  assert.equal(translated.trust,"untrusted");
  assert.equal(translated.cycleStatus,"recovery_required");
  assert.equal(translated.recoveryRequired,true);
  assert.deepEqual(translated.selectedUnits,["moodle:courses"]);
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
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"partial-moodle",keys:["courses","assignments","submissions","capabilities"],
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
  // The failed run can mutate replay beyond the last verified scope.
  // Recovery-only diagnostics retain earlier verified local source scopes,
  // but never claim that the changed state is a published successor.
  const diagnostic=buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:result,schedulerContext:scheduler(e),
  });
  assert.equal(diagnostic.trust,"untrusted");
  assert.equal(diagnostic.authoritative,false);
  assert.equal(diagnostic.cycleStatus,"recovery_required");
  assert.equal(diagnostic.recoveryRequired,true);
  assert.equal(diagnostic.finalStateBinding,null);
  assert.deepEqual(diagnostic.selectedUnits,[
    "moodle:capabilities","moodle:courses","moodle:assignments","moodle:submissions",
  ]);
  assert.deepEqual(diagnostic.units.map(u=>u.disposition),[
    "uncertain","uncertain","uncertain","blocked_pre_dispatch",
  ]);
  for (const row of diagnostic.units) {
    assert.equal(row.providerContact,"unknown");
    assert.equal(row.publication,"unknown");
    assert.equal(row.httpAttempts,null);
    assert.equal(row.oauthAttempts,null);
    assert.equal(row.finalStateBinding,null);
  }
  const realFinal=binding(f.dbPath);
  assert.equal(diagnostic.durableReplayVerified,true);
  assert.equal(diagnostic.sourceSuccessorBindingMatched,
    realFinal.replayDigest===e.finalStateBinding.replayDigest &&
    realFinal.durableFingerprint===e.finalStateBinding.durableFingerprint);

  // A foreign changed owner must NEVER be mistaken for the original
  // generation; the adapter must refuse without deleting or fixing residue.
  const ownerPath=f.dbPath+".acq-access/owner.json";
  const original=JSON.parse(fs.readFileSync(ownerPath,"utf8"));
  original.ownerId="00000000-0000-4000-8000-000000000000";
  fs.writeFileSync(ownerPath,JSON.stringify(original)+"\n");
  const foreign=fs.readFileSync(ownerPath);
  assert.throws(()=>buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:result,schedulerContext:scheduler(e),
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
  const result=await cycle({dbPath:f.dbPath,initialReplayDigest:f.base.replayDigest,
    cycleId:"forge-base",keys:["courses"],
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
  const ctx=scheduler(e);
  for(const alteredCycle of [
    {...result, outcomes:[{...result.outcomes[0],status:"failed"},...result.outcomes.slice(1)]},
    {...result, outcomes:[{...result.outcomes[0],nextReplayDigest:"f".repeat(64)},...result.outcomes.slice(1)]},
    {...result, outcomes:[{...result.outcomes[0],generationAfter:99},...result.outcomes.slice(1)]},
    {...result, outcomes:[{...result.outcomes[0],generationBefore:99},...result.outcomes.slice(1)]},
    {...result,status:"completed",moodleSourceEvidence:{...e,status:"failed"}},
  ]) assert.throws(()=>buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:alteredCycle,schedulerContext:ctx,
  }),{code:"moodle_source_evidence_invalid"});
  const context=scheduler(e);
  for(const c of [
    {...context,accounts:{...context.accounts,moodle:"foreign"}},
    {...context,candidatePlanDigest:"f".repeat(64)},
    {...context,effectivePlanDigest:"f".repeat(64)},
    {...context,runId:"other"},
  ])assert.throws(()=>buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:result,schedulerContext:c,
  }),{code:"moodle_source_evidence_invalid"});
  assert.throws(()=>buildUntrustedScheduledMoodleSourceOutcomes({
    dbPath:f.dbPath,cycle:result,sourceEvidence:{...raw,status:"completed"},
    schedulerContext:context,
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
