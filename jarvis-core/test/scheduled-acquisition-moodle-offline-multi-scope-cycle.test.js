import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { sha256 } from "../src/canonical.js";
import { openStore } from "../src/store.js";
import { verifyReplay } from "../src/replay.js";
import { computeWorldStateDurableFingerprint } from "../src/world-state-durable-fingerprint.js";
import { inspectWorldStateAccess } from "../src/world-state-access-ownership.js";
import { MoodleClient,READ_ONLY_FUNCTIONS } from "../../vu-moodle-connector/src/moodle-client.js";
import { buildSupervisedAcademicAcquisitionPlan } from "../src/academic/supervised-acquisition-cycle.js";
import { deriveUntrustedScheduledMoodlePlanBinding } from "../src/academic/scheduled-acquisition-moodle-plan-binding.js";
import { scheduledAcquisitionUnitDescriptor,createScheduledAcquisitionGrant,SCHEDULED_ACQUISITION_POLICY_VERSION } from "../src/academic/scheduled-acquisition-grant.js";
import { initializeScheduledAcquisitionReconciliationJournal,reconcileScheduledAcquisitionTick } from "../src/academic/scheduled-acquisition-reconciliation.js";
import { readScheduledAcquisitionJournal,releaseScheduledAcquisitionSingleFlight } from "../src/academic/scheduled-acquisition-journal.js";
import { createOfflineScheduledMoodlePrepaidBudget } from "../src/academic/scheduled-acquisition-moodle-prepaid-attempt-budget.js";
import { createOfflineScheduledMoodleTwoScopeCycle,OFFLINE_MOODLE_TWO_SCOPE_CYCLE_VERSION } from "../src/academic/scheduled-acquisition-moodle-offline-multi-scope-cycle.js";

process.env.JARVIS_OPERATION_MODE="halt";
process.env.JARVIS_ALLOW_NETWORK="false";
const NOW=1_800_000_000,ACCOUNT="emokymai.vu.lt",RUN="offline-c2c-t3";
const CAP="moodle:capabilities",COURSES="moodle:courses";
const UNITS=[CAP,COURSES];
const site=()=>JSON.stringify({
  userid:17,siteurl:"https://moodle.invalid",release:"offline",
  functions:[...READ_ONLY_FUNCTIONS].map(name=>({name})),
});
const courses=()=>JSON.stringify([{
  id:1234,fullname:"Offline security",shortname:"SEC",
  startdate:NOW-100,enddate:NOW+1000,enablecompletion:1,
}]);
const ok=(body=site())=>({status:200,body,retryAfter:null});
const fail=(status=503)=>({status,body:"offline simulated refusal",retryAfter:0});
const timeout=()=>({throwCode:"timeout"});
function fixture(t,{budgets={[CAP]:3,[COURSES]:3},keys=["capabilities","courses"]}={}) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"jarvis-c2c-t3-"));
  const dbPath=path.join(dir,"world.sqlite"),journalPath=path.join(dir,"journal.json");
  const store=openStore(dbPath);store.close();
  const initialStateBinding={
    replayDigest:verifyReplay(dbPath).actualDigest,
    durableFingerprint:computeWorldStateDurableFingerprint(dbPath),
  };
  const descriptors=UNITS.map(scheduledAcquisitionUnitDescriptor);
  const grant=createScheduledAcquisitionGrant({
    installationId:"synthetic.installation",databaseIdentity:"synthetic.database",
    accounts:{moodle:ACCOUNT,calendar:"synthetic.calendar",gmail:"synthetic.gmail"},
    admittedUnits:UNITS,
    allowedOperationIds:descriptors.map(d=>d.operationId),
    allowedQueryIds:descriptors.map(d=>d.queryId),
    allowedDependencyIds:[],codeIdentity:"synthetic.code",configIdentity:"synthetic.config",
    policyIdentity:SCHEDULED_ACQUISITION_POLICY_VERSION,
    refreshMode:"on_nonfresh",activeFromUnix:NOW-3600,expiresAtUnix:NOW+3600,
    paused:false,revoked:false,
    unitBudgets:Object.fromEntries(UNITS.map(u=>[u,{
      attemptLimit:10,httpAttemptLimit:budgets[u],oauthAttemptLimit:1,runtimeMsLimit:10000,
    }])),
    rollingBudget:{windowSeconds:86400,attemptLimit:100,httpAttemptLimit:100,
      oauthAttemptLimit:100,runtimeMsLimit:1000000},
    journalPolicy:{maxBytes:1048576,maxRuns:128,maxNoopReceipts:32},
  });
  initializeScheduledAcquisitionReconciliationJournal({
    journalPath,grant,nowUnix:NOW-60,runtimeEpoch:"synthetic-epoch",
  });
  const candidatePlan={
    version:"current-academic-acquisition-plan-v1",
    plan:structuredClone(buildSupervisedAcademicAcquisitionPlan({moodleRefreshSources:keys})),
    initialReplayDigest:initialStateBinding.replayDigest,
    initialDurableFingerprint:initialStateBinding.durableFingerprint,
    evidence:{evaluatedAtUnix:NOW,providerContentUsedAsAuthority:false},
  };
  const reconciliation=reconcileScheduledAcquisitionTick({
    journalPath,candidatePlan,grant,schedulerRunId:RUN,
    runtimeIdentity:"synthetic.runtime",runtimeEpoch:"synthetic-epoch",
    installationId:grant.installationId,databaseIdentity:grant.databaseIdentity,
    accounts:grant.accounts,codeIdentity:grant.codeIdentity,configIdentity:grant.configIdentity,
    policyIdentity:grant.policyIdentity,initialStateBinding:{...initialStateBinding},
    worldStateSafety:{
      version:"scheduled-acquisition-world-state-safety-v1",
      integrityOk:true,replayMatched:true,
      replayDigest:initialStateBinding.replayDigest,
      durableFingerprint:initialStateBinding.durableFingerprint,
      ownerPresent:false,publicationPresent:false,writeLeasePresent:false,recoveryRequired:false,
    },
    wallNowUnix:NOW,monotonicNowMs:10000,globalStop:false,
    wake:{kind:"scheduled",missedTickCount:0},
  });
  t.after(()=>{
    try {if(reconciliation.singleFlightLease)
      releaseScheduledAcquisitionSingleFlight(reconciliation.singleFlightLease);
    } finally {fs.rmSync(dir,{recursive:true,force:true});}
  });
  assert.equal(reconciliation.status,"admitted");
  const journal=readScheduledAcquisitionJournal({journalPath,maxBytes:grant.journalPolicy.maxBytes});
  const schedulerContext={
    runId:RUN,runtimeEpoch:"synthetic-epoch",
    installationId:grant.installationId,databaseIdentity:grant.databaseIdentity,
    grantRef:grant.grantRef,accounts:grant.accounts,
    codeIdentity:grant.codeIdentity,configIdentity:grant.configIdentity,
    policyIdentity:grant.policyIdentity,
    candidatePlanDigest:reconciliation.candidatePlanDigest,
    effectivePlanDigest:reconciliation.effectivePlanDigest,
  };
  const state={
    grantStatus:"active",kill:"enabled",world:"safe",
    epoch:"synthetic-epoch",account:ACCOUNT,
    grantRef:grant.grantRef,worldDigest:initialStateBinding.durableFingerprint,
  };
  const calls={[CAP]:[],[COURSES]:[]};
  const observations={};
  for(const unit of UNITS){
    let mono=10000;
    const log=calls[unit];
    observations[unit]={
      currentGrant:async()=>{
        log.push("grant");
        return {grantRef:state.grantRef,installationId:grant.installationId,
          sourceAccount:state.account,runId:RUN,planDigest:reconciliation.effectivePlanDigest,
          runtimeEpoch:"synthetic-epoch",status:state.grantStatus,expiresAtUnix:NOW+60,
          totalHttpLimit:budgets[unit],unitHttpLimit:budgets[unit]};
      },
      currentKillSwitch:async()=>{
        log.push("kill");
        return {state:state.kill,installationId:grant.installationId,
          sourceAccount:ACCOUNT,operationId:scheduledAcquisitionUnitDescriptor(unit).operationId};
      },
      currentWorldState:async()=>{
        log.push("world");
        return {state:state.world,installationId:grant.installationId,
          sourceAccount:ACCOUNT,runId:RUN,planDigest:reconciliation.effectivePlanDigest,
          worldStateDigest:state.worldDigest};
      },
      readClock:()=>{
        log.push("clock");
        return {utcUnix:NOW,monotonicMs:++mono,runtimeEpoch:state.epoch};
      },
    };
  }
  return {dbPath,journalPath,initialStateBinding,candidatePlan,reconciliation,grant,
    schedulerContext,expectedJournalDigest:sha256(journal),state,calls,observations,
    prepaidTotal:journal.runs[0].reservedBudget.httpAttempts};
}
const expected=(f,overrides={})=>({
  simulationOnly:true,dbPath:f.dbPath,journalPath:f.journalPath,
  expectedJournalDigest:f.expectedJournalDigest,
  grant:f.grant,candidatePlan:f.candidatePlan,reconciliation:f.reconciliation,
  schedulerContext:f.schedulerContext,initialStateBinding:f.initialStateBinding,
  sourceAccount:ACCOUNT,nowUnix:NOW,
  offlineReplies:{
    [CAP]:[ok()],
    [COURSES]:[ok(),ok(courses())],
  },
  observations:f.observations,
  maxRetries:2,...overrides,
});
const bridge=(f,extra={})=>createOfflineScheduledMoodleTwoScopeCycle(expected(f,extra));
const journal=f=>readScheduledAcquisitionJournal({
  journalPath:f.journalPath,maxBytes:f.grant.journalPolicy.maxBytes,
});
function contract(out){
  const {sourceOutcome:o,transportSimulation:s}=out;
  assert.equal(out.trust,"untrusted");assert.equal(out.authoritative,false);
  assert.equal(o.trust,"untrusted");assert.equal(o.authoritative,false);
  assert.equal(o.cycleStatus,"recovery_required");
  assert.equal(o.sourceEvidence.providerContact,"unknown");
  assert.equal(o.sourceEvidence.publication,"unknown");
  assert.equal(o.sourceEvidence.httpAttempts,null);
  assert.equal(o.sourceEvidence.oauthAttempts,null);
  assert.equal(o.finalStateBinding,null);
  assert.deepEqual(o.selectedUnits,UNITS);
  assert.deepEqual(o.units.map(x=>x.unitId),UNITS);
  for(const u of o.units){
    assert.equal(u.providerContact,"unknown");assert.equal(u.publication,"unknown");
    assert.equal(u.httpAttempts,null);assert.equal(u.oauthAttempts,null);
    assert.equal(u.finalStateBinding,null);
  }
  assert.equal(s.shared.trust,"simulation_only");
  assert.equal(s.shared.authoritative,false);
  assert.equal(s.shared.sourceHttpAttempts,null);
  assert.equal(s.shared.sourceOauthAttempts,null);
  assert.equal(s.shared.providerContact,"unknown");
  assert.equal(s.shared.durablePerRequestAccounting,false);
  assert.equal(s.shared.crossProcessExclusivity,false);
}
test("C2C-T3 actual two-scope E2E: branded scheduler -> prepaid C2A -> 2 MoodleClients -> ACQ-1 -> C2B1",async(t)=>{
  const f=fixture(t),oldFetch=globalThis.fetch;
  let touched=0;
  globalThis.fetch=()=>{touched++;throw Error("LIVE NETWORK ROUTE FORBIDDEN");};
  try{
    const cap=f.reconciliation.invocationCapability,ctx=f.schedulerContext;
    const bnd=deriveUntrustedScheduledMoodlePlanBinding({
      candidatePlan:f.candidatePlan,reconciliation:f.reconciliation,
      expectedRunId:ctx.runId,sourceAccount:ACCOUNT,
      initialStateBinding:f.initialStateBinding,
    });
    const checks={
      units:JSON.stringify(bnd.selectedUnitIds)===JSON.stringify(UNITS),
      keys:JSON.stringify(bnd.sourcePlanInputs.sourceKeys)===JSON.stringify(["courses","capabilities"]),
      scopes:JSON.stringify(bnd.sourcePlanInputs.scopes)===JSON.stringify(["active_courses","source_capabilities"]),
      capUnits:JSON.stringify(cap.selectedUnits)===JSON.stringify(UNITS),
      ops:JSON.stringify(cap.selectedOperations.map(o=>o.operationId))===
        JSON.stringify(UNITS.map(id=>scheduledAcquisitionUnitDescriptor(id).operationId)),
      due:JSON.stringify(f.reconciliation.effectivePlan.units.filter(u=>u.disposition==="due").map(u=>u.unitId))===
        JSON.stringify(UNITS),
      run:ctx.runId===cap.schedulerRunId,epoch:ctx.runtimeEpoch===cap.runtimeEpoch,
      install:ctx.installationId===cap.installationId,
      database:ctx.databaseIdentity===cap.databaseIdentity,
      grant:ctx.grantRef===cap.grantRef,
      code:ctx.codeIdentity===f.grant.codeIdentity,
      config:ctx.configIdentity===f.grant.configIdentity,
      policy:ctx.policyIdentity===cap.policyIdentity,
      candidate:ctx.candidatePlanDigest===bnd.schedulerCandidatePlanDigest,
      effective:ctx.effectivePlanDigest===bnd.schedulerEffectivePlanDigest,
      account:ctx.accounts.moodle===ACCOUNT&&ctx.accounts.moodle===cap.accounts.moodle,
      otherAccounts:ctx.accounts.calendar===cap.accounts.calendar&&ctx.accounts.gmail===cap.accounts.gmail,
      binding:cap.initialStateBinding.replayDigest===f.initialStateBinding.replayDigest&&
        cap.initialStateBinding.durableFingerprint===f.initialStateBinding.durableFingerprint,
      trusted:bnd.trust==="untrusted"&&bnd.authoritative===false&&
        bnd.providerReadAuthorized===false&&bnd.providerWriteAuthorized===false,
    };
    assert.deepEqual(Object.entries(checks).filter(([,v])=>!v).map(([k])=>k),[],
      "all positive binding predicates must hold");
    const b=bridge(f);
    assert.equal(b.version,OFFLINE_MOODLE_TWO_SCOPE_CYCLE_VERSION);
    assert.deepEqual(b.planBinding.selectedUnitIds,UNITS);
    assert.deepEqual(b.planBinding.sourcePlanInputs.sourceKeys,["courses","capabilities"]);
    assert.deepEqual(b.planBinding.sourcePlanInputs.scopes,["active_courses","source_capabilities"]);
    assert.equal(b.planBinding.sourcePlanDigest,null);
    assert.equal(b.planBinding.providerReadAuthorized,false);
    const out=await b.runCycle();
    contract(out);
    assert.equal(out.cycle.status,"completed");
    assert.deepEqual(out.sourceOutcome.sourceEvidence.records.map(x=>x.state),["verified","verified"]);
    assert.deepEqual(out.sourceOutcome.sourceEvidence.records.map(x=>x.scope),["active_courses","source_capabilities"]);
    assert.equal(out.sourceOutcome.sourceSuccessorBindingMatched,true);
    assert.equal(out.sourceOutcome.durableReplayVerified,true);
    assert.equal(out.transportSimulation.shared.attemptedHttp,3);
    assert.deepEqual(out.transportSimulation.shared.unitAttempts,{[CAP]:1,[COURSES]:2});
    assert.equal(out.transportSimulation.capabilities.simulatedResponses,1);
    assert.equal(out.transportSimulation.courses.simulatedResponses,2);
    assert.equal(f.calls[CAP].length,4);
    assert.equal(f.calls[COURSES].length,8,"hidden site-info and enrollment both charged to COURSES");
    assert.equal(touched,0);
    assert.equal(journal(f).budgetWindow.httpAttempts,f.prepaidTotal);
    assert.equal(sha256(journal(f)),f.expectedJournalDigest);
    assert.equal(inspectWorldStateAccess(f.dbPath).owner,null);
    assert.equal(inspectWorldStateAccess(f.dbPath).publication,null);
    assert.equal(verifyReplay(f.dbPath).matched,true);
    assert.equal(out.cycle.finalReplayDigest,verifyReplay(f.dbPath).actualDigest);
    assert.equal(out.sourceOutcome.sourceEvidence.finalStateBinding.durableFingerprint,
      computeWorldStateDurableFingerprint(f.dbPath));
    assert.notEqual(out.sourceOutcome.sourcePlanDigest,out.sourceOutcome.candidatePlanDigest);
    assert.notEqual(out.sourceOutcome.sourcePlanDigest,out.sourceOutcome.effectivePlanDigest);
    assert.equal(JSON.stringify(out).includes("dummy-only-no-provider-secret"),false);
    await assert.rejects(()=>b.runCycle(),{code:"offline_moodle_two_scope_binding_invalid"});
  }finally{globalThis.fetch=oldFetch;}
});
test("C2C-T3 capabilities retry costs shared budget; courses still uses only its own operation",async(t)=>{
  const f=fixture(t);
  const b=bridge(f,{offlineReplies:{
    [CAP]:[fail(429),ok()],
    [COURSES]:[ok(),ok(courses())],
  }});
  const out=await b.runCycle();
  contract(out);
  assert.equal(out.cycle.status,"completed");
  assert.deepEqual(out.sourceOutcome.sourceEvidence.records.map(x=>x.state),["verified","verified"]);
  assert.equal(out.transportSimulation.shared.attemptedHttp,4);
  assert.deepEqual(out.transportSimulation.shared.unitAttempts,{[CAP]:2,[COURSES]:2});
  assert.equal(journal(f).budgetWindow.httpAttempts,f.prepaidTotal);
});
test("C2C-T3 first scope denied: second scope is blocked and no courses HTTP was dispatched",async(t)=>{
  for(const mode of ["http_503","timeout","revoked","world"]){
    await t.test(mode,async(t)=>{
      const f=fixture(t);
      let change;
      if(mode==="revoked")change=()=>f.state.grantStatus="revoked";
      if(mode==="world")change=()=>f.state.world="unsafe";
      if(change)change();
      const b=bridge(f,{maxRetries:0,offlineReplies:{
        [CAP]:[mode==="timeout"?timeout():fail(503)],
        [COURSES]:[ok(),ok(courses())],
      }});
      const out=await b.runCycle();
      contract(out);
      assert.notEqual(out.cycle.status,"completed");
      assert.deepEqual(out.sourceOutcome.sourceEvidence.records.map(x=>x.state),["failed","blocked"]);
      assert.deepEqual(out.sourceOutcome.sourceEvidence.records.map(x=>x.phase),["entered","not_entered"]);
      assert.equal(out.transportSimulation.courses.simulatedResponses,0);
      assert.equal(out.transportSimulation.shared.unitAttempts[COURSES],0);
      assert.equal(journal(f).budgetWindow.httpAttempts,f.prepaidTotal);
    });
  }
});
test("C2C-T3 verified capabilities prefix survives denied courses site-info or enrollment",async(t)=>{
  for(const [which,replies] of [
    ["site-info",[fail(503)]],
    ["enrollment",[ok(),fail(503)]],
  ]){
    await t.test(which,async(t)=>{
      const f=fixture(t);
      const b=bridge(f,{maxRetries:0,offlineReplies:{
        [CAP]:[ok()],
        [COURSES]:replies,
      }});
      const out=await b.runCycle();
      contract(out);
      assert.notEqual(out.cycle.status,"completed");
      assert.deepEqual(out.sourceOutcome.sourceEvidence.records.map(x=>x.state),["verified","failed"]);
      assert.equal(out.sourceOutcome.sourceEvidence.records[0].phase,"entered");
      assert.equal(out.transportSimulation.shared.unitAttempts[CAP],1);
      assert.equal(out.transportSimulation.shared.unitAttempts[COURSES],replies.length);
      assert.equal(out.transportSimulation.courses.simulatedResponses,replies.length);
      assert.equal(out.sourceOutcome.units[0].errorCode,"publication_uncertain");
      assert.equal(out.sourceOutcome.units[1].errorCode,"provider_contact_uncertain");
      assert.equal(verifyReplay(f.dbPath).matched,true);
      assert.equal(journal(f).budgetWindow.httpAttempts,f.prepaidTotal);
    });
  }
});
test("C2C-T3 lower shared cap cannot borrow a capability unit reservation for hidden courses requests",async(t)=>{
  const f=fixture(t);
  const b=bridge(f,{sharedHttpCap:2});
  const out=await b.runCycle();
  contract(out);
  assert.notEqual(out.cycle.status,"completed");
  assert.deepEqual(out.sourceOutcome.sourceEvidence.records.map(x=>x.state),["verified","failed"]);
  assert.equal(out.transportSimulation.shared.attemptedHttp,2);
  assert.deepEqual(out.transportSimulation.shared.unitAttempts,{[CAP]:1,[COURSES]:1});
  assert.equal(out.transportSimulation.courses.simulatedResponses,1);
  assert.equal(journal(f).budgetWindow.httpAttempts,f.prepaidTotal);
});
test("C2C-T3 courses per-unit budget 1 cannot use spare capabilities budget on hidden second call",async(t)=>{
  const f=fixture(t,{budgets:{[CAP]:3,[COURSES]:1}});
  const out=await bridge(f).runCycle();
  contract(out);
  assert.notEqual(out.cycle.status,"completed");
  assert.deepEqual(out.sourceOutcome.sourceEvidence.records.map(x=>x.state),["verified","failed"]);
  assert.deepEqual(out.transportSimulation.shared.unitAttempts,{[CAP]:1,[COURSES]:1});
  assert.equal(out.transportSimulation.courses.simulatedResponses,1);
  assert.equal(journal(f).budgetWindow.httpAttempts,f.prepaidTotal);
});
test("C2C-T3 fake run, grant, source account and selected plan fail before HTTP",async(t)=>{
  for(const [label,modify] of [
    ["run",f=>({schedulerContext:{...f.schedulerContext,runId:"forged"}})],
    ["epoch",f=>({schedulerContext:{...f.schedulerContext,runtimeEpoch:"forged"}})],
    ["account",f=>({sourceAccount:"forged.example"})],
    ["grant ref",f=>({schedulerContext:{...f.schedulerContext,grantRef:"sgrant."+("f".repeat(32))}})],
    ["candidate digest",f=>({schedulerContext:{...f.schedulerContext,candidatePlanDigest:"f".repeat(64)}})],
    ["effective digest",f=>({schedulerContext:{...f.schedulerContext,effectivePlanDigest:"f".repeat(64)}})],
    ["wrong operation",f=>({schedulerContext:{...f.schedulerContext,codeIdentity:"moodle.assignments.read"}})],
    ["wrong selected scopes",f=>({candidatePlan:{...f.candidatePlan,
      plan:structuredClone(buildSupervisedAcademicAcquisitionPlan({moodleRefreshSources:["courses"]}))}})],
    ["reconciliation forged",f=>({reconciliation:Object.freeze({
      ...f.reconciliation,invocationCapability:{...f.reconciliation.invocationCapability},
    })})],
    ["alternate grant",f=>({grant:{...f.grant,revoked:true}})],
  ]){
    await t.test(label,t=>{
      const f=fixture(t);
      assert.throws(()=>bridge(f,modify(f)),{code:"offline_moodle_two_scope_binding_invalid"});
      assert.equal(f.calls[CAP].length,0);
      assert.equal(f.calls[COURSES].length,0);
      assert.equal(journal(f).budgetWindow.httpAttempts,f.prepaidTotal);
    });
  }
});
test("C2C-T3 unsafe World State, changed v3 journal and stolen lease deny before source processing",async(t)=>{
  await t.test("World State owned before bridge",t=>{
    const f=fixture(t),access=inspectWorldStateAccess(f.dbPath);
    assert.equal(access.owner,null);
    assert.throws(()=>bridge(f,{initialStateBinding:{
      ...f.initialStateBinding,durableFingerprint:"f".repeat(64),
    }}),{code:"offline_moodle_two_scope_binding_invalid"});
  });
  await t.test("changed journal digest",t=>{
    const f=fixture(t);
    const raw=JSON.parse(fs.readFileSync(f.journalPath,"utf8"));
    raw.updatedAtUnix+=1;
    fs.writeFileSync(f.journalPath,JSON.stringify(raw));
    assert.throws(()=>bridge(f),{code:"offline_moodle_two_scope_binding_invalid"});
  });
  await t.test("missing scheduler lease",t=>{
    const f=fixture(t),lease=f.reconciliation.singleFlightLease;
    const original=fs.readFileSync(lease.lockPath,"utf8");
    try{
      fs.unlinkSync(lease.lockPath);
      assert.throws(()=>bridge(f),{code:"offline_moodle_two_scope_binding_invalid"});
    }finally{fs.writeFileSync(lease.lockPath,original);}
  });
});
test("C2C-T3 retry denied by current kill, grant, world or epoch retains conservative charge",async(t)=>{
  for(const [label,change] of [
    ["revoke",f=>f.state.grantStatus="revoked"],
    ["kill",f=>f.state.kill="disabled"],
    ["world",f=>f.state.world="unsafe"],
    ["epoch",f=>f.state.epoch="rotated"],
  ]){
    await t.test(label,async t=>{
      const f=fixture(t);
      const b=bridge(f,{offlineReplies:{
        [CAP]:[fail(429),ok()],
        [COURSES]:[ok(),ok(courses())],
      },sleep:{
        [CAP]:async()=>change(f),
        [COURSES]:async()=>{},
      }});
      const out=await b.runCycle();
      contract(out);
      assert.notEqual(out.cycle.status,"completed");
      assert.deepEqual(out.sourceOutcome.sourceEvidence.records.map(x=>x.state),["failed","blocked"]);
      assert.equal(out.transportSimulation.shared.unitAttempts[CAP],2);
      assert.equal(out.transportSimulation.capabilities.simulatedResponses,1);
      assert.equal(out.transportSimulation.shared.unitAttempts[COURSES],0);
      assert.equal(journal(f).budgetWindow.httpAttempts,f.prepaidTotal);
    });
  }
});
test("C2C-T3 fixed facade does not expose extra functions, transport or new execution authority",async(t)=>{
  const f=fixture(t),b=bridge(f);
  assert.equal(Object.keys(b).includes("facade"),false);
  assert.equal(Object.keys(b).includes("client"),false);
  assert.equal(Object.keys(b).includes("fetchImpl"),false);
  assert.equal(Object.keys(b).includes("probe"),false);
  assert.equal(Object.isFrozen(b),true);
  assert.throws(()=>bridge(f,{fetchImpl:()=>{throw new Error("live");}}),{
    code:"offline_moodle_two_scope_binding_invalid",
  });
  assert.throws(()=>bridge(f,{requestOperationId:"moodle.assignments.read"}),{
    code:"offline_moodle_two_scope_binding_invalid",
  });
  const out=await b.runCycle();contract(out);
  assert.equal(journal(f).runs[0].state,"reserved");
  assert.equal(out.transportSimulation.shared.journalReservationHttp,f.prepaidTotal);
});
