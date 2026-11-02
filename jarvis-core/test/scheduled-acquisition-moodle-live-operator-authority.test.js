import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEphemeralG2AOperatorTestIssuer, inspectVerifiedG2AOperatorProof,
  consumeVerifiedG2AOperatorProof, openProductionG2AOperatorAuthority,
} from '../src/academic/scheduled-acquisition-moodle-live-operator-authority.js';
function permit(now=1800000000) { return {
  approvalId:'g2a-human-test',installationId:'isolated.install',databaseIdentity:'isolated.db',
  dbPathHash:'a'.repeat(64),journalPathHash:'b'.repeat(64),
  sourceAccount:'emokymai.vu.lt',origin:'https://moodle.invalid',restPath:'/webservice/rest/server.php',
  unitId:'moodle:capabilities',operationId:'moodle.capabilities.read',functionName:'core_webservice_get_site_info',
  siteUrl:'https://moodle.invalid',userId:17,
  credentialRef:'TEST_ONLY_NOT_PRODUCTION',credentialGeneration:'test-generation-1',
  codeIdentity:'test-code',configIdentity:'test-config',policyIdentity:'test-policy',grantRef:'test-grant',
  runId:'test-run',runtimeEpoch:'test-epoch',notBeforeUnix:now,expiresAtUnix:now+30,
  maxHttpAttempts:1,maxOauthAttempts:0,
}; }

test('G2A ephemeral Ed25519 permit is exact, signed, independently verified and singly consumed',()=>{
  const issuer=createEphemeralG2AOperatorTestIssuer();
  const token=issuer.issue(permit());
  assert.equal(typeof token.payload.nonce,'string');
  assert.equal(token.payload.nonce.length,64);
  assert.equal(token.signature.length,86);
  const proof=issuer.verify(token,1800000010);
  const record=inspectVerifiedG2AOperatorProof(proof);
  assert.equal(record.simulationOnly,true);
  assert.equal(record.payload.runId,'test-run');
  assert.match(record.permitDigest,/^[a-f0-9]{64}$/);
  assert.deepEqual(consumeVerifiedG2AOperatorProof(proof),record);
  assert.throws(()=>consumeVerifiedG2AOperatorProof(proof),e=>e.code==='g2a_operator_permit_denied');
});

test('G2A permit rejects all unauthenticated, replayed proof and mutated signed fields',()=>{
  const issuer=createEphemeralG2AOperatorTestIssuer();
  const token=issuer.issue(permit());
  const other=createEphemeralG2AOperatorTestIssuer();
  assert.throws(()=>other.verify(token,1800000010),e=>e.code==='g2a_operator_permit_denied');
  assert.throws(()=>issuer.verify({...token,payload:{...token.payload,userId:18}},1800000010),e=>e.code==='g2a_operator_permit_denied');
  assert.throws(()=>issuer.verify({...token,payload:{...token.payload,runId:'foreign-run'}},1800000010),e=>e.code==='g2a_operator_permit_denied');
  assert.throws(()=>issuer.verify(token,1800000031),e=>e.code==='g2a_operator_permit_denied');
  assert.throws(()=>issuer.verify(token,1799999999),e=>e.code==='g2a_operator_permit_denied');
  assert.throws(()=>consumeVerifiedG2AOperatorProof(Object.freeze({})),e=>e.code==='g2a_operator_permit_denied');
  assert.throws(()=>issuer.issue({...permit(),origin:'https://evil.example'}),e=>e.code==='g2a_operator_permit_denied');
  assert.throws(()=>issuer.issue({...permit(),maxHttpAttempts:2}),e=>e.code==='g2a_operator_permit_denied');
  assert.throws(()=>issuer.issue({...permit(),signature:'user'}),e=>e.code==='g2a_operator_permit_denied');
});

test('G2A production operator authority cannot be opened by flags or imported test keys',()=>{
  assert.throws(()=>openProductionG2AOperatorAuthority(),e=>e.code==='g2a_operator_permit_denied');
});

test('G2A ephemeral issuer rejects non-HALT or network-eligible environment',()=>{
  const oldMode=process.env.JARVIS_OPERATION_MODE,oldNet=process.env.JARVIS_ALLOW_NETWORK;
  try {
    process.env.JARVIS_OPERATION_MODE='read_only';
    assert.throws(()=>createEphemeralG2AOperatorTestIssuer(),e=>e.code==='g2a_simulation_only');
    process.env.JARVIS_OPERATION_MODE='halt';process.env.JARVIS_ALLOW_NETWORK='true';
    assert.throws(()=>createEphemeralG2AOperatorTestIssuer(),e=>e.code==='g2a_simulation_only');
  } finally {process.env.JARVIS_OPERATION_MODE=oldMode;process.env.JARVIS_ALLOW_NETWORK=oldNet;}
});
