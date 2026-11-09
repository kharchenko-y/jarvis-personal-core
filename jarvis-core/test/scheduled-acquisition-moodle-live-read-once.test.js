import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {main} from '../src/cli/scheduled-acquisition-moodle-live-read-once.js';

test('G2-A live-named CLI is closed to production and permits no host/token/function overrides',async()=>{
  for(const args of [[],['--live'],['--approved'],['--offline-fixture'],['--offline-simulation','--token=secret'],
    ['--offline-simulation','--url=https://moodle.example'],['--mode=read_only']]) {
    const result=await main(args);assert.equal(result.status,'blocked');
    assert.equal(result.simulationOnly,true);assert.equal(result.trust,'simulation_only');
  }
});

test('G2-A CLI runs only a disposable one-shot offline simulation',async()=>{
  const result=await main(['--offline-simulation']);
  assert.equal(result.status,'completed_simulation');
  assert.equal(result.provenance,'g2a_moodle_simulated');
  assert.equal(result.httpAttempts,1);assert.equal(result.oauthAttempts,0);
  assert.equal(result.simulationOnly,true);
});

test('G2-A independent CLI process refuses read_only/true even with offline-simulation flag',()=>{
  const entry=fileURLToPath(new URL('../src/cli/scheduled-acquisition-moodle-live-read-once.js',import.meta.url));
  const child=spawnSync(process.execPath,[entry,'--offline-simulation'],{
    encoding:'utf8',timeout:10000,
    env:{...process.env,JARVIS_OPERATION_MODE:'read_only',JARVIS_ALLOW_NETWORK:'true'},
  });
  assert.equal(child.status,2,child.stderr);
  const result=JSON.parse(child.stdout);
  assert.equal(result.status,'blocked');assert.equal(result.simulationOnly,true);
  assert.equal(result.reason,'g2a_no_production_operator_authority');
});
