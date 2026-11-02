/** G2-A: closed mocked twin of a future live Moodle POST. No native socket is reachable. */
import { MoodleClient } from "../../../vu-moodle-connector/src/moodle-client.js";
import { inspectWorldStateAccess } from "../world-state-access-ownership.js";
import {
  inspectG2AOfflineSimulationWorkspace, inspectG2AOfflineRedemptionReceipt, assertG2AOfflineSingleFlight,
  readScheduledAcquisitionJournal,
} from "./scheduled-acquisition-journal.js";
import { evaluateScheduledAcquisitionGrant } from "./scheduled-acquisition-grant.js";

const receiptRecords=new WeakMap(),consumed=new WeakSet();
const ORIGIN="https://moodle.invalid", TOKEN="G2A_TEST_ONLY_NOT_A_REAL_CREDENTIAL";
const FN="core_webservice_get_site_info",UNIT="moodle:capabilities",OP="moodle.capabilities.read";
const ENDPOINT=`${ORIGIN}/webservice/rest/server.php`;
const scenarios=new Set(["success","redirect","http_401","http_403","http_429","http_503","network_error","timeout","malformed","wrong_site","wrong_user","revoke_before_fetch"]);
function deny(code="g2a_transport_denied") {const e=new Error("G2-A offline Moodle transport refused");e.code=code;throw e;}
function offline() {if(process.env.JARVIS_OPERATION_MODE!=="halt"||process.env.JARVIS_ALLOW_NETWORK!=="false")deny("g2a_simulation_only");}
export function consumeG2AOfflineTransportReceipt(receipt,{session,runId,account}={}) {
  offline();
  const value=receiptRecords.get(receipt);
  if(!value||consumed.has(receipt)||value.session!==session||value.runId!==runId||
    value.account!==account||value.attempts!==1||value.responses!==1||!value.complete||
    !value.ownerId||value.ledger.length!==1||value.ledger[0].endpoint!==ENDPOINT||
    value.ledger[0].operationId!==OP||value.ledger[0].dispatched!==true)deny("g2a_transport_receipt_invalid");
  consumed.add(receipt);
  return Object.freeze({...value,ledger:Object.freeze(value.ledger.map(e=>Object.freeze({...e})))});
}
/**
 * No caller fetch/guard/token/URL/timeout extension accepted. This factory can
 * only run under HALT/false with a private disposable session and redeemed
 * test-only Ed25519 permit. It is never production transport authority.
 */
export function createG2AOfflineMockedMoodleTransport(input={}) {
  offline();
  const keys=["session","grant","runId","runtimeEpoch","account","nonceReceipt","singleFlightLease",
    "initialStateBinding","nowUnix","admittedMonotonicMs","monotonicDeadlineMs","scenario"];
  if(!input||Object.getPrototypeOf(input)!==Object.prototype||
    Reflect.ownKeys(input).some(k=>!keys.includes(k)||!Object.hasOwn(Object.getOwnPropertyDescriptor(input,k),"value")))deny();
  const {session,grant,runId,runtimeEpoch,account,nonceReceipt,singleFlightLease,initialStateBinding,nowUnix,
    admittedMonotonicMs,monotonicDeadlineMs,scenario="success"}=input;
  const clock=()=>performance.now();
  const ws=inspectG2AOfflineSimulationWorkspace(session);
  if(!scenarios.has(scenario)||account!==grant?.accounts?.moodle||
    grant?.unitBudgets?.[UNIT]?.httpAttemptLimit!==1||grant?.unitBudgets?.[UNIT]?.oauthAttemptLimit!==0||
    !Number.isSafeInteger(nowUnix)||!Number.isFinite(admittedMonotonicMs)||!Number.isFinite(monotonicDeadlineMs)||
    !Number.isFinite(clock()))deny();
  inspectG2AOfflineRedemptionReceipt(nonceReceipt,{session,runId,grant});
  let attempts=0,responses=0,ownerId=null,pending=false,called=false;
  const ledger=[];
  const check=()=>{
    offline();
    if(process.env.JARVIS_G2A_FIXTURE_KILL==="disabled")deny("g2a_killed");
    const tick=clock(),wall=nowUnix+Math.max(0,Math.floor((tick-admittedMonotonicMs)/1000));
    if(!Number.isFinite(tick)||tick>=monotonicDeadlineMs||tick<admittedMonotonicMs)deny("g2a_deadline");
    const auth=evaluateScheduledAcquisitionGrant({grant,nowUnix:wall,installationId:grant.installationId,
      databaseIdentity:grant.databaseIdentity,accounts:grant.accounts,codeIdentity:grant.codeIdentity,
      configIdentity:grant.configIdentity,policyIdentity:grant.policyIdentity});
    if(!auth.active||grant.paused||grant.revoked)deny("g2a_grant_inactive");
    inspectG2AOfflineRedemptionReceipt(nonceReceipt,{session,runId,grant});
    assertG2AOfflineSingleFlight({session,lease:singleFlightLease,runId,runtimeEpoch});
    const journal=readScheduledAcquisitionJournal({journalPath:ws.journalPath,maxBytes:grant.journalPolicy.maxBytes});
    const run=journal.runs.find(r=>r.runId===runId);
    if(journal.grantRef!==grant.grantRef||!run||run.state!=="started"||run.runtimeEpoch!==runtimeEpoch||
      run.unitIds.length!==1||run.unitIds[0]!==UNIT||run.reservedBudget.httpAttempts!==1||
      run.reservedBudget.oauthAttempts!==0||run.initialStateBinding.replayDigest!==initialStateBinding?.replayDigest||
      run.initialStateBinding.durableFingerprint!==initialStateBinding?.durableFingerprint)deny("g2a_reservation_drift");
    const access=inspectWorldStateAccess(ws.dbPath);
    if(!access.owner||access.owner.generation!==0||access.publication!==null||
      access.owner.initialReplayDigest!==initialStateBinding.replayDigest||
      access.leases.filter(l=>l.kind==="write").length!==1||
      !access.leases.some(l=>l.kind==="write"&&l.ownerId===access.owner.ownerId))deny("g2a_world_state_drift");
    if(ownerId!==null&&ownerId!==access.owner.ownerId)deny("g2a_owner_changed");
    ownerId=access.owner.ownerId;
  };
  const guard=async descriptor=>{
    if(descriptor?.kind!=="api"||descriptor.functionName!==FN||descriptor.method!=="POST"||
      descriptor.operationId!==OP||descriptor.attemptIndex!==0||attempts!==0||pending)deny("g2a_attempt_denied");
    check();
    attempts=1;pending=true;
    ledger.push(Object.freeze({endpoint:ENDPOINT,method:"POST",operationId:OP,functionName:FN,
      preDebited:true,attemptIndex:0,dispatched:false}));
    return Object.freeze({allowed:true,maxDeferMs:0});
  };
  const mockedNativeFetch=async(target,options)=>{
    // The only possible underlying implementation is this canned mock.
    if(target!==ENDPOINT||options.redirect!=="error")deny("g2a_redirect_policy_invalid");
    if(scenario==="network_error")throw new TypeError("simulated socket interruption");
    if(scenario==="timeout")throw new DOMException("simulated deadline","TimeoutError");
    if(scenario==="redirect")return new Response("",{status:302,headers:{location:"https://foreign.invalid"}});
    if(scenario.startsWith("http_"))return new Response("{}",{status:Number(scenario.slice(5))});
    if(scenario==="malformed")return new Response("not json",{status:200});
    return new Response(JSON.stringify({userid:scenario==="wrong_user"?18:17,
      siteurl:scenario==="wrong_site"?"https://foreign.invalid":ORIGIN,
      release:"g2a-simulation",functions:[{name:FN}]}),{status:200,
      headers:{"content-type":"application/json"}});
  };
  const pairedFetch=async(target,options)=>{
    if(!pending||attempts!==1||responses!==0)deny("g2a_unpaired_fetch");
    pending=false;
    if(scenario==="revoke_before_fetch")deny("g2a_killed");
    check();
    if(target!==ENDPOINT||options?.method!=="POST"||
      !(options?.body instanceof URLSearchParams)||!(options.signal instanceof AbortSignal)||
      [...options.body.keys()].length!==3||options.body.getAll("wstoken").length!==1||
      options.body.get("wstoken")!==TOKEN||options.body.get("wsfunction")!==FN||
      options.body.get("moodlewsrestformat")!=="json"||
      options.headers?.accept!=="application/json"||
      options.headers?.["content-type"]!=="application/x-www-form-urlencoded;charset=UTF-8"||
      Reflect.ownKeys(options.headers).length!==2)deny("g2a_request_invalid");
    ledger[0]=Object.freeze({...ledger[0],dispatched:true});responses++;
    const response=await mockedNativeFetch(target,Object.freeze({...options,redirect:"error"}));
    if(response.redirected||response.status>=300&&response.status<400)deny("g2a_redirect_denied");
    return response;
  };
  const client=new MoodleClient({baseUrl:ORIGIN,token:TOKEN,fetchImpl:pairedFetch,beforeHttpAttempt:guard,
    requestOperationId:OP,maxRetries:0,cacheTtlMs:0,timeoutMs:5000,allowInsecure:false});
  for(const prop of ["baseUrl","token","timeoutMs","maxRetries","cacheTtlMs","retryBaseDelayMs"]){
    Object.defineProperty(client,prop,{writable:false,configurable:false});
  }
  const receipt=Object.freeze(Object.create(null));
  receiptRecords.set(receipt,{session,runId,account,attempts:0,responses:0,ownerId:null,complete:false,ledger:[]});
  const facade=Object.freeze({async getSiteInfo(){
    if(called)deny("g2a_facade_reused");called=true;
    const payload=await client.getSiteInfo();
    if(payload?.siteurl!==ORIGIN||payload?.userid!==17||responses!==1||attempts!==1)deny("g2a_identity_mismatch");
    receiptRecords.set(receipt,{session,runId,account,attempts,responses,ownerId,complete:true,ledger:[...ledger]});
    return payload;
  }});
  return Object.freeze({facade,receipt,snapshot:()=>Object.freeze({simulationOnly:true,trust:"simulation_only",
    httpAttempts:attempts,oauthAttempts:0,simulatedResponses:responses})});
}
