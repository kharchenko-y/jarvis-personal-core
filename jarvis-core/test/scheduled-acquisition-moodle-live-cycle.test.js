import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {verifyReplay} from '../src/replay.js';
import {computeWorldStateDurableFingerprint} from '../src/world-state-durable-fingerprint.js';
import {inspectWorldStateAccess} from '../src/world-state-access-ownership.js';
import {openReadOnlyStore} from '../src/read-only-store.js';
import {createG2AOfflineSimulationSession,runG2AOfflineSimulation,
  inspectG2AOfflineSimulationJournal,disposeG2AOfflineSimulationSession}
  from '../src/academic/scheduled-acquisition-moodle-live-cycle.js';

async function withSession(t,fn){const session=createG2AOfflineSimulationSession();
 t.after(()=>disposeG2AOfflineSimulationSession(session));await fn(session);}

const NOW=Math.floor(Date.now()/1000);

test('G2-A: genuine ACQ-1 disposable SQLite + source commit + replay + v2 read side, simulation terminal only',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW});
    assert.equal(first.status,'completed_simulation',first.reason);
    assert.equal(first.httpAttempts,1);assert.equal(first.oauthAttempts,0);
    assert.equal(first.simulationOnly,true);assert.equal(first.trust,'simulation_only');
    assert.equal(first.terminal.outcomeProvenance,'g2a_moodle_simulated');
    assert.equal(first.terminal.sourceRunId,first.sourceEvidence?.runId??first.terminal.sourceRunId);
    const journal=inspectG2AOfflineSimulationJournal(session);
    assert.equal(journal.budgetWindow.httpAttempts,1);
    assert.equal(journal.runs.length,1);
    assert.equal(journal.runs[0].state,'completed');
    assert.equal(journal.runs[0].uncertain,true);
    assert.equal(journal.runs[0].unitOutcomes[0].publication,'unknown');
    assert.equal(journal.runs[0].outcomeProvenance,'g2a_moodle_simulated');
    assert.equal(fs.existsSync(first.journalPath+'.scheduler-lock'),false);
    const replay=verifyReplay(first.dbPath);assert.equal(replay.matched,true);
    assert.match(computeWorldStateDurableFingerprint(first.dbPath),/^[0-9a-f]{64}$/);
    const state=inspectWorldStateAccess(first.dbPath);
    assert.equal(state.owner,null);assert.equal(state.publication,null);
    assert.equal(state.leases.filter(l=>l.kind==='write').length,0);
    const store=openReadOnlyStore(first.dbPath);
    try {
      const id={sourceType:'vu_moodle',sourceAccount:'emokymai.vu.lt',scope:'source_capabilities'};
      const latest=store.getLatestRunForScope(id);
      assert.equal(latest.status,'verified');
      assert.equal(store.getCheckpoint(id).lastCompleteRunId,latest.id);
      assert.equal(store.getProjectionScope(id).lastCompleteRunId,latest.id);
    }finally{store.close();}
    assert.ok(first.readSide);assert.equal(first.readSide.academicRefresh?.outcome,'success');
    const second=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(second.status,'no_op');assert.equal(second.reason,'all_sources_fresh');
    assert.equal(second.httpAttempts,0);assert.equal(second.oauthAttempts,0);
    assert.equal(inspectG2AOfflineSimulationJournal(session).budgetWindow.httpAttempts,1);
  });
});

test('G2-A after SQLite publication and before journal: fresh projection cannot hide a started charged attempt',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW,stopAfter:'after_acq1'});
    assert.equal(first.status,'recovery_required');
    const journal=inspectG2AOfflineSimulationJournal(session);
    assert.equal(journal.runs[0].state,'started');
    assert.equal(journal.budgetWindow.httpAttempts,1);
    assert.equal(journal.receipts.length,0);
    const before=fs.readFileSync(first.journalPath);
    const second=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(second.status,'recovery_required');
    assert.equal(second.httpAttempts,0);
    assert.deepEqual(fs.readFileSync(first.journalPath),before);
  });
});

test('G2-A after verified scheduler release but preterminal crash cannot redispatch across process boundaries',async t=>{
  await withSession(t,async session=>{
    const result=await runG2AOfflineSimulation({session,nowUnix:NOW,stopAfter:'after_release'});
    assert.equal(result.status,'recovery_required',result.reason);
    const journal=inspectG2AOfflineSimulationJournal(session);
    assert.equal(journal.runs[0].state,'started');
    assert.equal(fs.existsSync(result.journalPath+'.scheduler-lock'),false);
    const next=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(next.status,'recovery_required');assert.equal(next.httpAttempts,0);
  });
});

test('G2-A after nonce spent but before source call retains prepaid barrier and never refunds',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW,stopAfter:'after_nonce'});
    assert.equal(first.status,'recovery_required');assert.equal(first.httpAttempts,0);
    const journal=inspectG2AOfflineSimulationJournal(session);
    assert.equal(journal.runs[0].state,'started');assert.equal(journal.budgetWindow.httpAttempts,1);
    const second=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(second.status,'recovery_required');assert.equal(second.httpAttempts,0);
  });
});

test('G2-A mock denied provider outcomes cannot become a live verified journal terminal',async t=>{
  for (const scenario of ['redirect','http_401','http_403','http_429','http_503','network_error','timeout','malformed','wrong_site','wrong_user','revoke_before_fetch']) {
    await withSession(t,async session=>{
      const result=await runG2AOfflineSimulation({session,nowUnix:NOW,scenario});
      assert.equal(result.status,'recovery_required',scenario+' '+result.reason);
      const journal=inspectG2AOfflineSimulationJournal(session);
      assert.equal(journal.runs.length,1);
      assert.notEqual(journal.runs[0].outcomeProvenance,'trusted_moodle_live_verified');
      assert.notEqual(journal.runs[0].outcomeProvenance,'trusted_moodle_verified');
      assert.equal(journal.budgetWindow.httpAttempts,1);
      assert.ok(result.httpAttempts<=1);
      const next=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
      assert.equal(next.status,'recovery_required');assert.equal(next.httpAttempts,0);
    });
  }
});

test('G2-A journal independently reattests source and refuses fingerprint tampering',async t=>{
  await withSession(t,async session=>{
    const result=await runG2AOfflineSimulation({session,nowUnix:NOW,beforeJournal:({dbPath})=>{
      fs.writeFileSync(dbPath,'not-a-SQLite-database');
    }});
    assert.equal(result.status,'recovery_required');
    assert.notEqual(inspectG2AOfflineSimulationJournal(session).runs[0].outcomeProvenance,'trusted_moodle_live_verified');
  });
});

test('G2-A simulation cannot accept caller-controlled paths, token, fetch or authority flags',async t=>{
  await withSession(t,async session=>{
    for(const key of ['dbPath','journalPath','token','fetchImpl','approved','functionName','host','operatorProof']){
      await assert.rejects(()=>runG2AOfflineSimulation({session,[key]:'unauthorized'}),e=>e.code==='g2a_simulation_denied');
    }
  });
});

test('G2-A direct journal read refuses forged live provenance and simulated-flag edits',async t=>{
  await withSession(t,async session=>{
    const result=await runG2AOfflineSimulation({session,nowUnix:NOW});
    assert.equal(result.status,'completed_simulation');
    const file=JSON.parse(fs.readFileSync(result.journalPath,'utf8'));
    const run=file.runs[0];
    assert.equal(run.outcomeProvenance,'g2a_moodle_simulated');
    run.outcomeProvenance='trusted_moodle_live_verified';
    run.uncertain=false;run.outcomeCategory='completed';
    run.unitOutcomes[0].disposition='completed';
    run.unitOutcomes[0].publication='verified_published';
    run.unitOutcomes[0].errorCode=null;
    run.unitOutcomes[0].finalStateBinding=run.finalStateBinding;
    fs.writeFileSync(result.journalPath,JSON.stringify(file,null,2)+'\n');
    assert.throws(()=>inspectG2AOfflineSimulationJournal(session),e=>e.code==='scheduled_acquisition_journal_corrupt');
  });
});


test('G2-A cross-process restart observes released-lock crash residue and prepaid run',async t=>{
  await withSession(t,async session=>{
    const result=await runG2AOfflineSimulation({session,nowUnix:NOW,stopAfter:'after_release'});
    assert.equal(result.status,'recovery_required');
    const childScript=`import fs from 'node:fs';
      import {readScheduledAcquisitionJournal} from ${JSON.stringify(new URL('../src/academic/scheduled-acquisition-journal.js',import.meta.url).href)};
      const journalPath=process.argv[1];
      const journal=readScheduledAcquisitionJournal({journalPath,maxBytes:1048576});
      const okay=journal.runs.length===1&&journal.runs[0].state==='started'&&
        journal.budgetWindow.httpAttempts===1&&journal.receipts.length===0&&
        !fs.existsSync(journalPath+'.scheduler-lock');
      process.stdout.write(okay?'DURABLE_RECOVERY_BARRIER':'INVALID_STATE');
      process.exitCode=okay?0:21;`;
    const child=spawnSync(process.execPath,['--input-type=module','--eval',childScript,result.journalPath],{
      encoding:'utf8',timeout:10000,env:{...process.env,JARVIS_OPERATION_MODE:'halt',JARVIS_ALLOW_NETWORK:'false'},
    });
    assert.equal(child.status,0,child.stderr);
    assert.match(child.stdout,/DURABLE_RECOVERY_BARRIER/);
    const later=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(later.status,'recovery_required');assert.equal(later.httpAttempts,0);
  });
});

test('G2-A stage-by-stage process-crash residue never allows prepaid redispatch',async t=>{
  for(const stopAfter of ['after_admission','after_start','after_nonce','after_acq1',
    'after_preparation','after_release','after_terminal']){
    await withSession(t,async session=>{
      const first=await runG2AOfflineSimulation({session,nowUnix:NOW,stopAfter});
      assert.equal(first.status,'recovery_required',stopAfter);
      const journal=inspectG2AOfflineSimulationJournal(session);
      assert.equal(journal.budgetWindow.httpAttempts,1,stopAfter);
      assert.equal(journal.runs.length,1,stopAfter);
      assert.equal(journal.receipts.length,0,stopAfter);
      assert.notEqual(journal.runs[0].outcomeProvenance,'trusted_moodle_live_verified',stopAfter);
      const later=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
      assert.equal(later.httpAttempts,0,stopAfter);
      assert.ok(['recovery_required','no_op'].includes(later.status),stopAfter);
      if(stopAfter!=='after_terminal')assert.equal(later.status,'recovery_required',stopAfter);
    });
  }
});

test('G2-A foreign/corrupt single-flight lock forbids release preparation and trusted publication',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW,
      beforeJournal:({journalPath})=>fs.writeFileSync(journalPath+'.scheduler-lock','{invalid')});
    assert.equal(first.status,'recovery_required');
    assert.equal(inspectG2AOfflineSimulationJournal(session).runs[0].state,'started');
    assert.equal(inspectG2AOfflineSimulationJournal(session).runs[0].outcomeProvenance,null);
    const second=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(second.status,'recovery_required');assert.equal(second.httpAttempts,0);
  });
});

test('G2-A fail-closed storage: unsupported parent-directory fsync never permits mocked provider dispatch',async t=>{
  await withSession(t,async session=>{
    const original=fs.fsyncSync;
    let rejected=0;
    fs.fsyncSync=function guardedDirectorySync(fd){
      if(fs.fstatSync(fd).isDirectory()) {rejected++;const e=new Error('directory fsync unsupported');e.code='EPERM';throw e;}
      return original(fd);
    };
    let first;
    try {first=await runG2AOfflineSimulation({session,nowUnix:NOW});}
    finally {fs.fsyncSync=original;}
    assert.ok(rejected>0);
    assert.equal(first.status,'recovery_required');
    assert.equal(first.reason,'g2a_storage_durability_unverified');
    assert.equal(first.httpAttempts,0);
    const journal=inspectG2AOfflineSimulationJournal(session);
    assert.equal(journal.runs[0].state,'started');
    assert.equal(journal.budgetWindow.httpAttempts,1);
    const retry=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(retry.status,'recovery_required');assert.equal(retry.httpAttempts,0);
  });
});
