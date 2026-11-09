import assert from 'node:assert/strict';
import test from 'node:test';
import {createG2AOfflineMockedMoodleTransport,consumeG2AOfflineTransportReceipt}
  from '../src/academic/scheduled-acquisition-moodle-live-transport.js';
import {createG2AOfflineSimulationSession,runG2AOfflineSimulation,
  disposeG2AOfflineSimulationSession} from '../src/academic/scheduled-acquisition-moodle-live-cycle.js';

const NOW=Math.floor(Date.now()/1000);

test('G2-A transport cannot accept any injected fetch, guard, token, origin or foreign endpoint',()=>{
  for(const key of ['fetchImpl','beforeHttpAttempt','nativeFetch','token','baseUrl','origin','endpoint','url','redirect']){
    assert.throws(()=>createG2AOfflineMockedMoodleTransport({[key]:{}}),e=>e.code==='g2a_transport_denied');
  }
});

test('G2-A canned Moodle mock uses sealed fetch and never global native fetch',async()=>{
  const native=globalThis.fetch;
  let nativeCalls=0;
  globalThis.fetch=async()=>{nativeCalls++;throw new Error('NATIVE NETWORK MUST NEVER BE ACCESSED');};
  const session=createG2AOfflineSimulationSession();
  try{
    const result=await runG2AOfflineSimulation({session,nowUnix:NOW});
    assert.equal(result.status,'completed_simulation',result.reason);
    assert.equal(result.httpAttempts,1);assert.equal(nativeCalls,0);
    assert.equal(result.terminal.outcomeProvenance,'g2a_moodle_simulated');
  }finally{disposeG2AOfflineSimulationSession(session);globalThis.fetch=native;}
});

test('G2-A transport request has no implicit redirect/retry on any 3xx/429/5xx',async t=>{
  for(const scenario of ['redirect','http_429','http_503']){
    const session=createG2AOfflineSimulationSession();
    try{
      const outcome=await runG2AOfflineSimulation({session,nowUnix:NOW,scenario});
      assert.equal(outcome.status,'recovery_required');
      assert.equal(outcome.httpAttempts,1);
      const next=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
      assert.equal(next.httpAttempts,0);
    }finally{disposeG2AOfflineSimulationSession(session);}
  }
});

test('G2-A fixture receipt is not caller-constructible or a live authority',()=>{
  assert.throws(()=>consumeG2AOfflineTransportReceipt(Object.freeze({}),{
    session:{},runId:'forged',account:'emokymai.vu.lt'
  }),e=>e.code==='g2a_transport_receipt_invalid');
});

test('G2-A transport cannot run when HALT/false boundary is relaxed',()=>{
  const mode=process.env.JARVIS_OPERATION_MODE,net=process.env.JARVIS_ALLOW_NETWORK;
  try{
    process.env.JARVIS_OPERATION_MODE='read_only';
    assert.throws(()=>createG2AOfflineMockedMoodleTransport({}),e=>e.code==='g2a_simulation_only');
    process.env.JARVIS_OPERATION_MODE='halt';process.env.JARVIS_ALLOW_NETWORK='true';
    assert.throws(()=>createG2AOfflineMockedMoodleTransport({}),e=>e.code==='g2a_simulation_only');
  }finally{process.env.JARVIS_OPERATION_MODE=mode;process.env.JARVIS_ALLOW_NETWORK=net;}
});
