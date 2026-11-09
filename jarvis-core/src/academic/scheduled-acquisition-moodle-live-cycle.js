/** G2-A offline-only future live-boundary proof. Never touches real Moodle. */
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { openStore } from "../store.js";
import { openReadOnlyStore } from "../read-only-store.js";
import { inspectWorldStateAccess } from "../world-state-access-ownership.js";
import { verifyReplay } from "../replay.js";
import { computeWorldStateDurableFingerprint } from "../world-state-durable-fingerprint.js";
import { sha256 } from "../canonical.js";
import { createEphemeralG2AOperatorTestIssuer } from "./scheduled-acquisition-moodle-live-operator-authority.js";
import { createG2AOfflineMockedMoodleTransport } from "./scheduled-acquisition-moodle-live-transport.js";
import { createScheduledAcquisitionGrant, SCHEDULED_ACQUISITION_POLICY_VERSION, scheduledAcquisitionUnitDescriptor } from "./scheduled-acquisition-grant.js";
import { initializeScheduledAcquisitionReconciliationJournal, reconcileScheduledAcquisitionTick,
  SCHEDULED_ACQUISITION_WORLD_STATE_SAFETY_VERSION } from "./scheduled-acquisition-reconciliation.js";
import { consumeScheduledAcquisitionInvocationCapability } from "./scheduled-acquisition-admission.js";
import { buildCurrentAcademicAcquisitionPlan, createExistingAcademicSourceOperations } from "./supervised-acquisition-existing-sources.js";
import { buildSupervisedAcademicAcquisitionPlan, createSupervisedAcquisitionAuthority,
  runSupervisedAcademicAcquisitionCycle } from "./supervised-acquisition-cycle.js";
import { executeAcademicRefreshRuntimeV2 } from "../mcp/academic-refresh-runtime.js";
import {
  createG2AOfflineSimulationWorkspace, inspectG2AOfflineSimulationWorkspace,
  disposeG2AOfflineSimulationWorkspace, readScheduledAcquisitionJournal,
  markScheduledAcquisitionRunStarted, releaseScheduledAcquisitionSingleFlight,
  redeemG2AOfflineOperatorNonce, captureG2AOfflineSourceBoundary,
  prepareG2AOfflineRelease, releaseG2AOfflinePreparedSingleFlight, finalizeG2AOfflineSimulation,
} from "./scheduled-acquisition-journal.js";

const UNIT="moodle:capabilities",ACCOUNT="emokymai.vu.lt",ORIGIN="https://moodle.invalid";
const grants=new WeakMap(),testIssuers=new WeakMap(),lifecycleRecovery=new WeakSet();
const quiet=Object.freeze({info(){},warn(){},error(){}});
const crashes=new Set(["after_admission","after_start","after_nonce","after_acq1","after_preparation","after_release","after_terminal"]);
const simulatedScenarios=new Set(["success","redirect","http_401","http_403","http_429","http_503","network_error","timeout","malformed","wrong_site","wrong_user","revoke_before_fetch"]);
function deny(code="g2a_simulation_denied") {const error=new Error("G2-A offline-only cycle refused");error.code=code;throw error;}
function requireOffline(){if(process.env.JARVIS_OPERATION_MODE!=="halt"||process.env.JARVIS_ALLOW_NETWORK!=="false")deny("g2a_simulation_only");}
function freshBinding(dbPath){const replay=verifyReplay(dbPath);if(!replay.matched)deny("g2a_replay_unmatched");
  return Object.freeze({replayDigest:replay.actualDigest,durableFingerprint:computeWorldStateDurableFingerprint(dbPath)});}
function makeGrant(nowUnix){const desc=scheduledAcquisitionUnitDescriptor(UNIT);
  return createScheduledAcquisitionGrant({installationId:"g2a.isolated.install",databaseIdentity:"g2a.isolated.db",
    accounts:{moodle:ACCOUNT,calendar:"g2a.isolated.calendar",gmail:"g2a.isolated.gmail"},
    admittedUnits:[UNIT],allowedOperationIds:[desc.operationId],allowedQueryIds:[desc.queryId],allowedDependencyIds:[],
    codeIdentity:"g2a.test.code",configIdentity:"g2a.test.config",policyIdentity:SCHEDULED_ACQUISITION_POLICY_VERSION,
    refreshMode:"on_nonfresh",activeFromUnix:nowUnix-60,expiresAtUnix:nowUnix+1800,paused:false,revoked:false,
    unitBudgets:{[UNIT]:{attemptLimit:2,httpAttemptLimit:1,oauthAttemptLimit:0,runtimeMsLimit:10000}},
    rollingBudget:{windowSeconds:86400,attemptLimit:2,httpAttemptLimit:2,oauthAttemptLimit:0,runtimeMsLimit:20000},
    journalPolicy:{maxBytes:1048576,maxRuns:16,maxNoopReceipts:8}});}
function safety(dbPath,expected){const access=inspectWorldStateAccess(dbPath),store=openReadOnlyStore(dbPath);
  try {if(store.integrityCheck()!=="ok"||store.getStatus().activeLocks!==0)deny("g2a_world_state_unsafe");}
  finally{store.close();}
  const current=freshBinding(dbPath);
  if(current.replayDigest!==expected.replayDigest||current.durableFingerprint!==expected.durableFingerprint)deny("g2a_initial_drift");
  return Object.freeze({version:SCHEDULED_ACQUISITION_WORLD_STATE_SAFETY_VERSION,
    integrityOk:true,replayMatched:true,replayDigest:expected.replayDigest,durableFingerprint:expected.durableFingerprint,
    ownerPresent:access.owner!==null,publicationPresent:access.publication!==null,
    writeLeasePresent:access.leases.some(l=>l.kind==="write"),recoveryRequired:false});}
function academicRead(dbPath,nowUnix){return executeAcademicRefreshRuntimeV2({
  config:{dbPath,moodleAccount:ACCOUNT,calendarMode:"disabled",calendarAccount:null,
    gmailMode:"disabled",gmailAccount:null,storeRole:"test",runningSha:"unknown",
    instanceId:"g2a",bindingSetId:"0123456789abcdef01234567",horizonDays:14},nowUnix,
});}
export function createG2AOfflineSimulationSession(){requireOffline();
  const session=createG2AOfflineSimulationWorkspace();
  testIssuers.set(session,createEphemeralG2AOperatorTestIssuer());
  return session;}
export function disposeG2AOfflineSimulationSession(session){grants.delete(session);testIssuers.delete(session);
  return disposeG2AOfflineSimulationWorkspace(session);}
export function inspectG2AOfflineSimulationJournal(session){const ws=inspectG2AOfflineSimulationWorkspace(session);
  return Object.freeze({...readScheduledAcquisitionJournal({journalPath:ws.journalPath,maxBytes:1048576}),
    simulationOnly:true,trust:"simulation_only"});}

export async function runG2AOfflineSimulation(input={}){
  requireOffline();
  const keys=["session","scenario","nowUnix","stopAfter","beforeJournal","afterJournal"];
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||
    Reflect.ownKeys(input).some(k=>!keys.includes(k)||!Object.hasOwn(Object.getOwnPropertyDescriptor(input,k),"value")))deny();
  const {session,scenario="success",nowUnix=Math.floor(Date.now()/1000),
    stopAfter=null,beforeJournal=null,afterJournal=null}=input;
  if(!Number.isSafeInteger(nowUnix)||nowUnix<1||!simulatedScenarios.has(scenario)||
    (stopAfter!==null&&!crashes.has(stopAfter))||
    (beforeJournal!==null&&typeof beforeJournal!=="function")||
    (afterJournal!==null&&typeof afterJournal!=="function"))deny();
  const ws=inspectG2AOfflineSimulationWorkspace(session);
  if(lifecycleRecovery.has(session))return Object.freeze({simulationOnly:true,trust:"simulation_only",
    status:"recovery_required",reason:"scheduler_single_flight_release_uncertain",httpAttempts:0,oauthAttempts:0});
  if(!fs.existsSync(ws.dbPath)){const store=openStore(ws.dbPath);store.close();}
  let grant=grants.get(session);
  if(!grant){grant=makeGrant(nowUnix);grants.set(session,grant);}
  const initial=freshBinding(ws.dbPath);
  const original=buildCurrentAcademicAcquisitionPlan({dbPath:ws.dbPath,moodleAccount:ACCOUNT,
    calendarAccount:grant.accounts.calendar,gmailAccount:grant.accounts.gmail,nowUnix});
  const due=original.evidence.moodle.capabilities.due;
  const plan=buildSupervisedAcademicAcquisitionPlan({moodleRefreshSources:due?["capabilities"]:[]});
  const candidatePlan={version:original.version,plan:structuredClone(plan),
    initialReplayDigest:initial.replayDigest,initialDurableFingerprint:initial.durableFingerprint,
    evidence:{evaluatedAtUnix:nowUnix,providerContentUsedAsAuthority:false,
      sourceFreshness:original.evidence.moodle.capabilities.state}};
  if(!fs.existsSync(ws.journalPath)){
    initializeScheduledAcquisitionReconciliationJournal({journalPath:ws.journalPath,grant,
      nowUnix:nowUnix-1,runtimeEpoch:"g2a.epoch"});
  }
  const previous=readScheduledAcquisitionJournal({journalPath:ws.journalPath,maxBytes:grant.journalPolicy.maxBytes});
  if(previous.runs.some(r=>r.state==="started"||r.state==="reserved")||
    fs.existsSync(`${ws.journalPath}.scheduler-lock`)||fs.existsSync(`${ws.journalPath}.write-lock`)) {
    return Object.freeze({simulationOnly:true,trust:"simulation_only",status:"recovery_required",
      reason:"scheduler_attempt_or_single_flight_unresolved",httpAttempts:0,oauthAttempts:0,
      journalPath:ws.journalPath,dbPath:ws.dbPath});
  }
  const runId=randomUUID(),runtimeEpoch="g2a.epoch",runtimeIdentity="g2a.isolated.runtime";
  const admittedMonotonicMs=performance.now();
  const tick=reconcileScheduledAcquisitionTick({journalPath:ws.journalPath,candidatePlan,grant,
    schedulerRunId:runId,runtimeIdentity,runtimeEpoch,installationId:grant.installationId,
    databaseIdentity:grant.databaseIdentity,accounts:grant.accounts,codeIdentity:grant.codeIdentity,
    configIdentity:grant.configIdentity,policyIdentity:grant.policyIdentity,initialStateBinding:initial,
    worldStateSafety:safety(ws.dbPath,initial),wallNowUnix:nowUnix,monotonicNowMs:admittedMonotonicMs,
    globalStop:false,wake:{kind:"scheduled",missedTickCount:0}});
  if(tick.status!=="admitted")return Object.freeze({simulationOnly:true,trust:"simulation_only",
    status:tick.status,reason:tick.reason,httpAttempts:0,oauthAttempts:0,
    runId,dbPath:ws.dbPath,journalPath:ws.journalPath});
  let released=false,releaseError=null,transport=null,terminal=null,started=false;
  const lease=tick.singleFlightLease;
  const execute=async()=>{
    try {
      if(stopAfter==="after_admission")deny("g2a_simulated_crash_after_admission");
      markScheduledAcquisitionRunStarted({journalPath:ws.journalPath,grant,runId,runtimeEpoch,nowUnix});started=true;
      const admission=consumeScheduledAcquisitionInvocationCapability({capability:tick.invocationCapability,
        grant,runtimeIdentity,installationId:grant.installationId,databaseIdentity:grant.databaseIdentity,
        accounts:grant.accounts,candidatePlanDigest:tick.candidatePlanDigest,
        effectivePlanDigest:tick.effectivePlanDigest,initialStateBinding:initial,
        policyIdentity:grant.policyIdentity,wallNowUnix:nowUnix,monotonicNowMs:performance.now()});
      if(admission.providerReadAuthorized!==true||admission.selectedUnits.join()!==UNIT||
        admission.selectedOperations[0].operationId!=="moodle.capabilities.read")deny("g2a_admission_invalid");
      if(stopAfter==="after_start")deny("g2a_simulated_crash_after_start");
      const witness=captureG2AOfflineSourceBoundary({session,grant,runId,runtimeEpoch,sourceAccount:ACCOUNT,
        initialStateBinding:initial,nowUnix,candidatePlanDigest:tick.candidatePlanDigest,
        effectivePlanDigest:tick.effectivePlanDigest});
      // Simulation issuer is private to this isolated workspace. This is NOT
      // a human authorization and cannot be carried into the production CLI.
      const issuer=testIssuers.get(session);
      if(!issuer)deny("g2a_test_issuer_missing");
      const signed=issuer.issue({unitId:UNIT,operationId:"moodle.capabilities.read",
        functionName:"core_webservice_get_site_info",restPath:"/webservice/rest/server.php",approvalId:"G2A_EPHEMERAL_TEST_APPROVAL",installationId:grant.installationId,
        databaseIdentity:grant.databaseIdentity,dbPathHash:sha256(ws.dbPath),
        journalPathHash:sha256(ws.journalPath),sourceAccount:ACCOUNT,origin:ORIGIN,siteUrl:ORIGIN,userId:17,
        credentialRef:"G2A_TEST_ONLY",credentialGeneration:"G2A_TEST_1",codeIdentity:grant.codeIdentity,
        configIdentity:grant.configIdentity,policyIdentity:grant.policyIdentity,grantRef:grant.grantRef,
        runId,runtimeEpoch,notBeforeUnix:nowUnix,expiresAtUnix:nowUnix+30,maxHttpAttempts:1,maxOauthAttempts:0});
      const operatorProof=issuer.verify(signed,nowUnix);
      const nonceReceipt=redeemG2AOfflineOperatorNonce({session,operatorProof,grant,runId,runtimeEpoch,nowUnix});
      if(stopAfter==="after_nonce")deny("g2a_simulated_crash_after_nonce");
      transport=createG2AOfflineMockedMoodleTransport({session,grant,runId,runtimeEpoch,account:ACCOUNT,
        nonceReceipt,singleFlightLease:lease,initialStateBinding:initial,nowUnix,
        admittedMonotonicMs,monotonicDeadlineMs:admission.monotonicDeadlineMs,scenario});
      const cycle=await runSupervisedAcademicAcquisitionCycle({dbPath:ws.dbPath,cycleId:runId,
        initialReplayDigest:initial.replayDigest,plan,
        executionAuthority:createSupervisedAcquisitionAuthority({approved:true}),
        operations:createExistingAcademicSourceOperations({moodle:{account:ACCOUNT,client:transport.facade,
          logger:quiet,sourceEvidence:true}}),nowUnix,publicationMaxWaitMs:0,
        includeMoodleSourceEvidence:true,moodleSourceAccount:ACCOUNT,completionNowUnix:()=>nowUnix+1});
      if(cycle.status!=="completed"||cycle.recoveryRequired||cycle.moodleSourceEvidence?.status!=="verified") {
        deny("g2a_acq1_source_not_verified");
      }
      if(stopAfter==="after_acq1")deny("g2a_simulated_crash_after_acq1");
      if(beforeJournal)await beforeJournal(Object.freeze({dbPath:ws.dbPath,journalPath:ws.journalPath,runId}));
      const prepare=prepareG2AOfflineRelease({session,witness,nonceReceipt,transportReceipt:transport.receipt,
        grant,cycle,singleFlightLease:lease,nowUnix:nowUnix+1});
      if(stopAfter==="after_preparation")deny("g2a_simulated_crash_after_preparation");
      const releasedReceipt=releaseG2AOfflinePreparedSingleFlight({session,ticket:prepare});released=true;
      if(stopAfter==="after_release")deny("g2a_simulated_crash_after_release");
      terminal=finalizeG2AOfflineSimulation({session,ticket:prepare,releaseReceipt:releasedReceipt,
        grant,nowUnix:nowUnix+1});
      if(afterJournal)await afterJournal(Object.freeze({dbPath:ws.dbPath,journalPath:ws.journalPath,runId}));
      if(stopAfter==="after_terminal")deny("g2a_simulated_crash_after_terminal");
      const readSide=academicRead(ws.dbPath,nowUnix+1);
      return Object.freeze({simulationOnly:true,trust:"simulation_only",status:"completed_simulation",
        runId,dbPath:ws.dbPath,journalPath:ws.journalPath,httpAttempts:transport.snapshot().httpAttempts,
        oauthAttempts:0,terminal,readSide,sourceEvidence:cycle.moodleSourceEvidence});
    } catch(cause) {
      return Object.freeze({simulationOnly:true,trust:"simulation_only",status:"recovery_required",
        reason:typeof cause?.code==="string"?cause.code:"g2a_simulation_recovery_required",
        runId,dbPath:ws.dbPath,journalPath:ws.journalPath,
        httpAttempts:transport?.snapshot().httpAttempts??0,oauthAttempts:0,
        reservationCharged:true,started,terminalCommitted:terminal!==null});
    }
  };
  let result;
  try {result=await execute();}
  finally {
    if(!released){try{releaseScheduledAcquisitionSingleFlight(lease);}catch(cause){releaseError=cause;}}
  }
  if(releaseError){lifecycleRecovery.add(session);
    return Object.freeze({...result,status:"recovery_required",reason:"scheduler_single_flight_release_uncertain",
      lifecycleRecoveryRequired:true});}
  return result;
}
