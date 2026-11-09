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

test('G2-A S0 fence uses SQLite DELETE/EXTRA, without unsupported parent-directory fsync',async t=>{
  await withSession(t,async session=>{
    const original=fs.fsyncSync;
    let calls=0;
    fs.fsyncSync=function rejectAllDirectorySync(fd){
      if(fs.fstatSync(fd).isDirectory()) {calls++;throw new Error('S0 Windows EPERM');}
      return original(fd);
    };
    let first;
    try {first=await runG2AOfflineSimulation({session,nowUnix:NOW});}
    finally {fs.fsyncSync=original;}
    assert.equal(first.status,'completed_simulation',first.reason);
    assert.equal(calls,0,'SQLite fence must not depend on directory fsync');
    assert.equal(first.httpAttempts,1);
    const retry=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(retry.status,'no_op');assert.equal(retry.httpAttempts,0);
  });
});

// S0 SQLite fence adversarial matrix. These are entirely synthetic, local-only.
import {DatabaseSync} from 'node:sqlite';
import {spawn} from 'node:child_process';
import {inspectG2AOfflineSimulationWorkspace,assertG2ASqliteFenceForScheduler,
  readScheduledAcquisitionJournal} from '../src/academic/scheduled-acquisition-journal.js';

function sqliteFixture(ws,fn){
  const db=new DatabaseSync(ws.noncePath);
  try{
    db.exec('PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA');
    assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'delete');
    assert.equal(db.prepare('PRAGMA synchronous').get().synchronous,3);
    return fn(db);
  }finally{db.close();}
}

test('S0: pre-provisioned isolated fence is immutable identity + DELETE/EXTRA + starts unspent',async t=>{
  await withSession(t,async session=>{
    const ws=inspectG2AOfflineSimulationWorkspace(session);
    assert.equal(fs.existsSync(ws.noncePath),true);
    sqliteFixture(ws,db=>{
      const row=db.prepare('SELECT * FROM fence_identity').get();
      assert.equal(row.version,'g2a-sqlite-attempt-fence-v1');
      assert.equal(row.installation_id,'g2a.isolated.install');
      assert.equal(row.database_identity,'g2a.isolated.db');
      assert.equal(row.source_account,'emokymai.vu.lt');
      assert.equal(db.prepare('SELECT COUNT(*) AS count FROM spent_permit').get().count,0);
    });
    assert.equal((await runG2AOfflineSimulation({session,nowUnix:NOW})).status,'completed_simulation');
    sqliteFixture(ws,db=>{
      const rows=db.prepare('SELECT * FROM spent_permit').all();
      assert.equal(rows.length,1);
      assert.equal(rows[0].phase,'completed_simulation');
      assert.equal(rows[0].http_charged,1);
      assert.equal(rows[0].oauth_charged,0);
      assert.equal(rows[0].credential_generation,'G2A_TEST_1');
      assert.equal(rows[0].unit_id,'moodle:capabilities');
      assert.equal(rows[0].max_http_attempts,1);
      assert.equal(rows[0].operation_id,'moodle.capabilities.read');
    });
  });
});

test('S0: missing or corrupt or replaced SQLite fence fails closed before any mock request',async t=>{
  for(const mode of ['missing','corrupt','replaced']){
    await withSession(t,async session=>{
      const ws=inspectG2AOfflineSimulationWorkspace(session);
      if(mode==='missing')fs.unlinkSync(ws.noncePath);
      if(mode==='corrupt')fs.writeFileSync(ws.noncePath,'not sqlite');
      if(mode==='replaced'){
        const copied=ws.noncePath+'.replacement';
        fs.copyFileSync(ws.noncePath,copied);
        fs.renameSync(copied,ws.noncePath);
      }
      const result=await runG2AOfflineSimulation({session,nowUnix:NOW});
      assert.equal(result.status,'recovery_required',mode);
      assert.equal(result.httpAttempts,0,mode);
      assert.equal(result.reason,'g2a_storage_durability_unverified',mode);
    });
  }
});

test('S0: WAL/OFF storage mode drift is rejected; never silently reset to DELETE',async t=>{
  await withSession(t,async session=>{
    const ws=inspectG2AOfflineSimulationWorkspace(session);
    sqliteFixture(ws,db=>db.exec('PRAGMA journal_mode=WAL'));
    const result=await runG2AOfflineSimulation({session,nowUnix:NOW});
    assert.equal(result.status,'recovery_required');
    assert.equal(result.reason,'g2a_storage_durability_unverified');
    assert.equal(result.httpAttempts,0);
    // Even though the opened fence was inspected, the wrong mode persists.
    const db=new DatabaseSync(ws.noncePath,{readOnly:true});
    try{assert.equal(db.prepare('PRAGMA journal_mode').get().journal_mode,'wal');}
    finally{db.close();}
  });
});

test('S0: charged SQLite fence overrules fresh JSON no-op after terminal phase rollback',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW});
    assert.equal(first.status,'completed_simulation');
    const ws=inspectG2AOfflineSimulationWorkspace(session);
    sqliteFixture(ws,db=>db.exec("UPDATE spent_permit SET phase='released_unresolved'"));
    const old=readScheduledAcquisitionJournal({journalPath:ws.journalPath,maxBytes:1048576});
    const next=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(next.status,'recovery_required',next.reason);
    assert.equal(next.httpAttempts,0);
    const current=readScheduledAcquisitionJournal({journalPath:ws.journalPath,maxBytes:1048576});
    assert.deepEqual(current.receipts,old.receipts);
    assert.equal(current.budgetWindow.httpAttempts,1);
    assert.throws(()=>assertG2ASqliteFenceForScheduler({journalPath:ws.journalPath,journal:current,allowFreshNoop:true}),
      e=>e.code==='g2a_fence_unresolved');
  });
});

test('S0: missing/altered fence metadata denies fresh no-op even after completed JSON',async t=>{
  for(const alter of ['delete','account']){
    await withSession(t,async session=>{
      const first=await runG2AOfflineSimulation({session,nowUnix:NOW});
      assert.equal(first.status,'completed_simulation');
      const ws=inspectG2AOfflineSimulationWorkspace(session);
      sqliteFixture(ws,db=>{
        if(alter==='delete')db.exec('DELETE FROM fence_identity');
        else db.exec("UPDATE fence_identity SET installation_id='foreign'");
      });
      const second=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
      assert.equal(second.status,'recovery_required');
      assert.equal(second.httpAttempts,0);
    });
  }
});

test('S0: independent restarted process reads the same charged attempt fence and rejects no-op',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW,stopAfter:'after_release'});
    assert.equal(first.status,'recovery_required');
    const code=`import {readScheduledAcquisitionJournal,assertG2ASqliteFenceForScheduler} from ${JSON.stringify(new URL('../src/academic/scheduled-acquisition-journal.js',import.meta.url).href)};
      const p=process.argv[1],j=readScheduledAcquisitionJournal({journalPath:p,maxBytes:1048576});
      try {assertG2ASqliteFenceForScheduler({journalPath:p,journal:j,allowFreshNoop:true});process.exitCode=91;}
      catch(e){process.stdout.write(e.code);process.exitCode=e.code==='g2a_fence_unresolved'?0:92;}`;
    const child=spawnSync(process.execPath,['--input-type=module','-e',code,first.journalPath],{
      env:{...process.env,JARVIS_OPERATION_MODE:'halt',JARVIS_ALLOW_NETWORK:'false'},encoding:'utf8',timeout:10000});
    assert.equal(child.status,0,child.stderr);
    assert.equal(child.stdout,'g2a_fence_unresolved');
  });
});

function runFenceChild(ws,nonce,ms){
  const code=`import {DatabaseSync} from 'node:sqlite';
    const [file,nonce,wait]=process.argv.slice(1);const db=new DatabaseSync(file,{timeout:2000});
    try{db.exec('PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA; BEGIN IMMEDIATE');
      db.prepare("INSERT INTO spent_permit(nonce,permit_digest,run_id,epoch,grant_ref,db_hash,journal_hash,installation_id,database_identity,source_account,unit_id,operation_id,function_name,max_http_attempts,max_oauth_attempts,credential_ref,credential_generation,code_identity,config_identity,policy_identity,http_charged,oauth_charged,phase) VALUES(?,?,'isolated-run','g2a.epoch','isolated-grant',?,?,'g2a.isolated.install','g2a.isolated.db','emokymai.vu.lt','moodle:capabilities','moodle.capabilities.read','core_webservice_get_site_info',1,0,'G2A_TEST_ONLY','G2A_TEST_1','g2a.test.code','g2a.test.config','scheduled-acquisition-policy-v1',1,0,'charged_unresolved')")
        .run(nonce,'a'.repeat(64),'b'.repeat(64),'c'.repeat(64));
      await new Promise(r=>setTimeout(r,Number(wait)));db.exec('COMMIT');process.stdout.write('WIN');}
    catch(e){try{db.exec('ROLLBACK')}catch{}process.stdout.write('LOSE');process.exitCode=3;}
    finally{db.close()}`;
  return spawn(process.execPath,['--input-type=module','-e',code,ws.noncePath,nonce,String(ms)],
    {env:{...process.env,JARVIS_OPERATION_MODE:'halt',JARVIS_ALLOW_NETWORK:'false'}});
}
function settled(child){return new Promise(resolve=>{
  let stdout='',stderr='';child.stdout.on('data',b=>stdout+=b);child.stderr.on('data',b=>stderr+=b);
  child.once('exit',(code,signal)=>resolve({code,signal,stdout,stderr}));
});}

test('S0: two independent processes compete for the same nonce; exactly one COMMIT',async t=>{
  await withSession(t,async session=>{
    const ws=inspectG2AOfflineSimulationWorkspace(session),nonce='1'.repeat(64);
    const a=runFenceChild(ws,nonce,130),b=runFenceChild(ws,nonce,130);
    const [one,two]=await Promise.all([settled(a),settled(b)]);
    assert.equal([one,two].filter(x=>x.code===0&&x.stdout==='WIN').length,1,JSON.stringify([one,two]));
    assert.equal([one,two].filter(x=>x.code===3&&x.stdout==='LOSE').length,1,JSON.stringify([one,two]));
    sqliteFixture(ws,db=>assert.equal(db.prepare('SELECT COUNT(*) AS count FROM spent_permit').get().count,1));
  });
});

test('S0: SIGKILL before COMMIT rolls back fence charge; kill after COMMIT retains spent row',async t=>{
  await withSession(t,async session=>{
    const ws=inspectG2AOfflineSimulationWorkspace(session);
    const code=`import {DatabaseSync} from 'node:sqlite';
      const [file,nonce,mode]=process.argv.slice(1);
      const db=new DatabaseSync(file,{timeout:2000});
      db.exec('PRAGMA journal_mode=DELETE; PRAGMA synchronous=EXTRA; BEGIN IMMEDIATE');
      db.prepare("INSERT INTO spent_permit(nonce,permit_digest,run_id,epoch,grant_ref,db_hash,journal_hash,installation_id,database_identity,source_account,unit_id,operation_id,function_name,max_http_attempts,max_oauth_attempts,credential_ref,credential_generation,code_identity,config_identity,policy_identity,http_charged,oauth_charged,phase) VALUES(?,?,'kill-run','g2a.epoch','kill-grant',?,?,'g2a.isolated.install','g2a.isolated.db','emokymai.vu.lt','moodle:capabilities','moodle.capabilities.read','core_webservice_get_site_info',1,0,'G2A_TEST_ONLY','G2A_TEST_1','g2a.test.code','g2a.test.config','scheduled-acquisition-policy-v1',1,0,'charged_unresolved')")
        .run(nonce,'a'.repeat(64),'b'.repeat(64),'c'.repeat(64));
      if(mode==='after')db.exec('COMMIT');
      process.stdout.write('READY\\n');
      await new Promise(()=>{});`;
    async function killAt(phase,nonce){
      const child=spawn(process.execPath,['--input-type=module','-e',code,ws.noncePath,nonce,phase],
        {env:{...process.env,JARVIS_OPERATION_MODE:'halt',JARVIS_ALLOW_NETWORK:'false'}});
      const done=settled(child);
      const ready=new Promise((resolve,reject)=>{
        let buffer='';const timeout=setTimeout(()=>reject(new Error('child did not reach COMMIT marker')),5000);
        child.stdout.on('data',data=>{buffer+=data;if(buffer.includes('READY')){clearTimeout(timeout);resolve();}});
        child.once('exit',()=>{clearTimeout(timeout);reject(new Error('child exited before marker'));});
      });
      try{await ready;}finally{child.kill('SIGKILL');}
      return done;
    }
    await killAt('before','2'.repeat(64));
    sqliteFixture(ws,db=>assert.equal(db.prepare('SELECT COUNT(*) AS count FROM spent_permit').get().count,0));
    await killAt('after','3'.repeat(64));
    sqliteFixture(ws,db=>{
      assert.equal(db.prepare('SELECT COUNT(*) AS count FROM spent_permit').get().count,1);
      assert.equal(db.prepare('SELECT nonce FROM spent_permit').get().nonce,'3'.repeat(64));
    });
  });
});

test('S0: restarted independent ACQ-2A reconciliation cannot mint a fresh no-op against an unresolved fence',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW,stopAfter:'after_release'});
    assert.equal(first.status,'recovery_required');
    const code=`import {randomUUID} from 'node:crypto';
      import {createScheduledAcquisitionGrant,scheduledAcquisitionUnitDescriptor,SCHEDULED_ACQUISITION_POLICY_VERSION} from ${JSON.stringify(new URL('../src/academic/scheduled-acquisition-grant.js',import.meta.url).href)};
      import {reconcileScheduledAcquisitionTick,SCHEDULED_ACQUISITION_WORLD_STATE_SAFETY_VERSION} from ${JSON.stringify(new URL('../src/academic/scheduled-acquisition-reconciliation.js',import.meta.url).href)};
      import {buildCurrentAcademicAcquisitionPlan} from ${JSON.stringify(new URL('../src/academic/supervised-acquisition-existing-sources.js',import.meta.url).href)};
      import {buildSupervisedAcademicAcquisitionPlan} from ${JSON.stringify(new URL('../src/academic/supervised-acquisition-cycle.js',import.meta.url).href)};
      import {verifyReplay} from ${JSON.stringify(new URL('../src/replay.js',import.meta.url).href)};
      import {computeWorldStateDurableFingerprint} from ${JSON.stringify(new URL('../src/world-state-durable-fingerprint.js',import.meta.url).href)};
      import {inspectWorldStateAccess} from ${JSON.stringify(new URL('../src/world-state-access-ownership.js',import.meta.url).href)};
      const [dbPath,journalPath,unix]=process.argv.slice(1),NOW=Number(unix), UNIT='moodle:capabilities';
      const desc=scheduledAcquisitionUnitDescriptor(UNIT);
      const grant=createScheduledAcquisitionGrant({installationId:'g2a.isolated.install',databaseIdentity:'g2a.isolated.db',
        accounts:{moodle:'emokymai.vu.lt',calendar:'g2a.isolated.calendar',gmail:'g2a.isolated.gmail'},
        admittedUnits:[UNIT],allowedOperationIds:[desc.operationId],allowedQueryIds:[desc.queryId],allowedDependencyIds:[],
        codeIdentity:'g2a.test.code',configIdentity:'g2a.test.config',policyIdentity:SCHEDULED_ACQUISITION_POLICY_VERSION,
        refreshMode:'on_nonfresh',activeFromUnix:NOW-62,expiresAtUnix:NOW+1798,paused:false,revoked:false,
        unitBudgets:{[UNIT]:{attemptLimit:2,httpAttemptLimit:1,oauthAttemptLimit:0,runtimeMsLimit:10000}},
        rollingBudget:{windowSeconds:86400,attemptLimit:2,httpAttemptLimit:2,oauthAttemptLimit:0,runtimeMsLimit:20000},
        journalPolicy:{maxBytes:1048576,maxRuns:16,maxNoopReceipts:8}});
      const replay=verifyReplay(dbPath),initial={replayDigest:replay.actualDigest,
        durableFingerprint:computeWorldStateDurableFingerprint(dbPath)};
      const original=buildCurrentAcademicAcquisitionPlan({dbPath,moodleAccount:grant.accounts.moodle,
        calendarAccount:grant.accounts.calendar,gmailAccount:grant.accounts.gmail,nowUnix:NOW});
      const due=original.evidence.moodle.capabilities.due;
      const plan=buildSupervisedAcademicAcquisitionPlan({moodleRefreshSources:due?['capabilities']:[]});
      const candidatePlan={version:original.version,plan:structuredClone(plan),
        initialReplayDigest:initial.replayDigest,initialDurableFingerprint:initial.durableFingerprint,
        evidence:{evaluatedAtUnix:NOW,providerContentUsedAsAuthority:false,
          sourceFreshness:original.evidence.moodle.capabilities.state}};
      const a=inspectWorldStateAccess(dbPath);
      const safety={version:SCHEDULED_ACQUISITION_WORLD_STATE_SAFETY_VERSION,integrityOk:true,replayMatched:replay.matched,
        replayDigest:initial.replayDigest,durableFingerprint:initial.durableFingerprint,
        ownerPresent:a.owner!==null,publicationPresent:a.publication!==null,
        writeLeasePresent:a.leases.some(l=>l.kind==='write'),recoveryRequired:false};
      const tick=reconcileScheduledAcquisitionTick({journalPath,candidatePlan,grant,
        schedulerRunId:randomUUID(),runtimeIdentity:'g2a.isolated.runtime',runtimeEpoch:'g2a.epoch',
        installationId:grant.installationId,databaseIdentity:grant.databaseIdentity,accounts:grant.accounts,
        codeIdentity:grant.codeIdentity,configIdentity:grant.configIdentity,policyIdentity:grant.policyIdentity,
        initialStateBinding:initial,worldStateSafety:safety,wallNowUnix:NOW,monotonicNowMs:performance.now(),
        globalStop:false,wake:{kind:'scheduled',missedTickCount:0}});
      process.stdout.write(JSON.stringify({status:tick.status,reason:tick.reason,hasCapability:tick.invocationCapability!==null}));`;
    const child=spawnSync(process.execPath,['--input-type=module','-e',code,
      first.dbPath,first.journalPath,String(NOW+2)],{
      env:{...process.env,JARVIS_OPERATION_MODE:'halt',JARVIS_ALLOW_NETWORK:'false'},
      encoding:'utf8',timeout:15000});
    assert.equal(child.status,0,child.stderr);
    const output=JSON.parse(child.stdout);
    assert.equal(output.status,'recovery_required',JSON.stringify(output));
    assert.equal(output.reason,'g2a_fence_unresolved');
    assert.equal(output.hasCapability,false);
    const journal=inspectG2AOfflineSimulationJournal(session);
    assert.equal(journal.receipts.length,0);
    assert.equal(journal.budgetWindow.httpAttempts,1);
  });
});

test('S0: tampered unit, credential generation or attempt binding prevents false fresh no-op',async t=>{
  for(const [column,value] of [['unit_id','calendar:grouped'],
    ['credential_generation','foreign-generation'],['operation_id','moodle.other.read']]){
    await withSession(t,async session=>{
      const result=await runG2AOfflineSimulation({session,nowUnix:NOW});
      assert.equal(result.status,'completed_simulation');
      const ws=inspectG2AOfflineSimulationWorkspace(session);
      sqliteFixture(ws,db=>db.prepare(`UPDATE spent_permit SET ${column}=?`).run(value));
      const next=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
      assert.equal(next.status,'recovery_required',column);
      assert.equal(next.reason,'g2a_storage_durability_unverified',column);
      assert.equal(next.httpAttempts,0,column);
      const old=inspectG2AOfflineSimulationJournal(session);
      assert.equal(old.budgetWindow.httpAttempts,1);
      assert.equal(old.receipts.length,0);
    });
  }
});

// Main HQ 8: G2-A fence ownership must not depend on mutable JSON runtimeEpoch.
import {randomUUID as g2aTestUUID} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {createScheduledAcquisitionGrant,scheduledAcquisitionUnitDescriptor,
  SCHEDULED_ACQUISITION_POLICY_VERSION} from '../src/academic/scheduled-acquisition-grant.js';
import {initializeScheduledAcquisitionReconciliationJournal} from '../src/academic/scheduled-acquisition-reconciliation.js';
import {recordScheduledAcquisitionNoopReceipt,reserveScheduledAcquisitionRun}
  from '../src/academic/scheduled-acquisition-journal.js';

function epochDriftGrant(unix=NOW){
  const UNIT='moodle:capabilities',desc=scheduledAcquisitionUnitDescriptor(UNIT);
  return createScheduledAcquisitionGrant({installationId:'g2a.isolated.install',databaseIdentity:'g2a.isolated.db',
    accounts:{moodle:'emokymai.vu.lt',calendar:'g2a.isolated.calendar',gmail:'g2a.isolated.gmail'},
    admittedUnits:[UNIT],allowedOperationIds:[desc.operationId],allowedQueryIds:[desc.queryId],allowedDependencyIds:[],
    codeIdentity:'g2a.test.code',configIdentity:'g2a.test.config',policyIdentity:SCHEDULED_ACQUISITION_POLICY_VERSION,
    refreshMode:'on_nonfresh',activeFromUnix:unix-60,expiresAtUnix:unix+1800,paused:false,revoked:false,
    unitBudgets:{[UNIT]:{attemptLimit:2,httpAttemptLimit:1,oauthAttemptLimit:0,runtimeMsLimit:10000}},
    rollingBudget:{windowSeconds:86400,attemptLimit:2,httpAttemptLimit:2,oauthAttemptLimit:0,runtimeMsLimit:20000},
    journalPolicy:{maxBytes:1048576,maxRuns:16,maxNoopReceipts:8}});
}
function driftG2AJsonEpoch(journalPath,epoch='foreign.epoch'){
  const json=JSON.parse(fs.readFileSync(journalPath,'utf8'));
  json.runtimeEpoch=epoch;
  fs.writeFileSync(journalPath,JSON.stringify(json,null,2)+'\n');
}
function directG2ANoop(journalPath,grant=epochDriftGrant()){
  return recordScheduledAcquisitionNoopReceipt({journalPath,grant,runId:g2aTestUUID(),
    candidatePlanDigest:'a'.repeat(64),effectivePlanDigest:'b'.repeat(64),
    reason:'all_sources_fresh',nowUnix:NOW+2});
}
function directG2AReserve(journalPath,initialStateBinding,grant=epochDriftGrant()){
  return reserveScheduledAcquisitionRun({journalPath,grant,runId:g2aTestUUID(),runtimeEpoch:'g2a.epoch',
    unitIds:['moodle:capabilities'],candidatePlanDigest:'a'.repeat(64),
    effectivePlanDigest:'b'.repeat(64),initialStateBinding,nowUnix:NOW+2});
}

test('HQ epoch drift: completed simulation -> released_unresolved fence -> foreign JSON epoch -> fresh scheduler recovery',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW});
    assert.equal(first.status,'completed_simulation');
    const ws=inspectG2AOfflineSimulationWorkspace(session);
    sqliteFixture(ws,db=>db.exec("UPDATE spent_permit SET phase='released_unresolved'"));
    driftG2AJsonEpoch(ws.journalPath);
    const before=fs.readFileSync(ws.journalPath);
    const earlier=readScheduledAcquisitionJournal({journalPath:ws.journalPath,maxBytes:1048576});
    assert.equal(earlier.runs[0].runtimeEpoch,'g2a.epoch');
    assert.equal(earlier.runtimeEpoch,'foreign.epoch');
    const next=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(next.status,'recovery_required',JSON.stringify(next));
    assert.equal(next.reason,'g2a_fence_binding_mismatch');
    assert.equal(next.httpAttempts,0);assert.equal(next.oauthAttempts,0);
    assert.deepEqual(fs.readFileSync(ws.journalPath),before,'freshness must not mint a no-op receipt');
    assert.equal(earlier.receipts.length,0);
    assert.equal(earlier.budgetWindow.httpAttempts,1);
    sqliteFixture(ws,db=>assert.equal(db.prepare('SELECT phase FROM spent_permit').get().phase,'released_unresolved'));
  });
});

test('HQ epoch drift: even completed fence cannot be unmanaged; direct no-op and reserve both deny without mutations',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW});
    assert.equal(first.status,'completed_simulation');
    const ws=inspectG2AOfflineSimulationWorkspace(session);
    driftG2AJsonEpoch(ws.journalPath);
    const before=fs.readFileSync(ws.journalPath);
    const observed=readScheduledAcquisitionJournal({journalPath:ws.journalPath,maxBytes:1048576});
    assert.throws(()=>assertG2ASqliteFenceForScheduler({journalPath:ws.journalPath,journal:observed,allowFreshNoop:true}),
      e=>e.code==='g2a_fence_binding_mismatch');
    assert.throws(()=>directG2ANoop(ws.journalPath),e=>e.code==='g2a_fence_binding_mismatch');
    assert.throws(()=>directG2AReserve(ws.journalPath,observed.runs[0].finalStateBinding),
      e=>e.code==='g2a_fence_binding_mismatch');
    assert.deepEqual(fs.readFileSync(ws.journalPath),before);
    sqliteFixture(ws,db=>assert.equal(db.prepare('SELECT phase FROM spent_permit').get().phase,'completed_simulation'));
  });
});

test('HQ epoch drift: missing fence with G2-A journal run history must refuse direct no-op/reserve and scheduler',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW});
    assert.equal(first.status,'completed_simulation');
    const ws=inspectG2AOfflineSimulationWorkspace(session);
    driftG2AJsonEpoch(ws.journalPath);
    fs.unlinkSync(ws.noncePath);
    const before=fs.readFileSync(ws.journalPath);
    const journal=readScheduledAcquisitionJournal({journalPath:ws.journalPath,maxBytes:1048576});
    assert.throws(()=>assertG2ASqliteFenceForScheduler({journalPath:ws.journalPath,journal,allowFreshNoop:true}),
      e=>e.code==='g2a_fence_binding_mismatch');
    assert.throws(()=>directG2ANoop(ws.journalPath),e=>e.code==='g2a_fence_binding_mismatch');
    assert.throws(()=>directG2AReserve(ws.journalPath,journal.runs[0].finalStateBinding),
      e=>e.code==='g2a_fence_binding_mismatch');
    const retry=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(retry.status,'recovery_required');assert.equal(retry.httpAttempts,0);
    assert.deepEqual(fs.readFileSync(ws.journalPath),before);
  });
});

test('HQ epoch drift: journal history itself is authoritative when fence disappears but JSON current epoch is unchanged',async t=>{
  await withSession(t,async session=>{
    const first=await runG2AOfflineSimulation({session,nowUnix:NOW});
    assert.equal(first.status,'completed_simulation');
    const ws=inspectG2AOfflineSimulationWorkspace(session);
    fs.unlinkSync(ws.noncePath);
    const before=fs.readFileSync(ws.journalPath);
    const journal=readScheduledAcquisitionJournal({journalPath:ws.journalPath,maxBytes:1048576});
    assert.equal(journal.runtimeEpoch,'g2a.epoch');
    assert.throws(()=>assertG2ASqliteFenceForScheduler({journalPath:ws.journalPath,journal,allowFreshNoop:true}),
      e=>e.code==='g2a_storage_durability_unverified');
    const next=await runG2AOfflineSimulation({session,nowUnix:NOW+2});
    assert.equal(next.status,'recovery_required');assert.equal(next.httpAttempts,0);
    assert.deepEqual(fs.readFileSync(ws.journalPath),before);
  });
});

test('HQ epoch drift: untouched legacy journal without a G2-A fence retains its direct no-op semantics',t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'jarvis-g2a-legacy-epoch-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const journalPath=path.join(root,'journal.json'),grant=epochDriftGrant();
  initializeScheduledAcquisitionReconciliationJournal({journalPath,grant,nowUnix:NOW-1,runtimeEpoch:'legacy.epoch'});
  const before=readScheduledAcquisitionJournal({journalPath,maxBytes:1048576});
  assert.deepEqual(assertG2ASqliteFenceForScheduler({journalPath,journal:before,allowFreshNoop:true}),{managed:false});
  assert.equal(directG2ANoop(journalPath,grant).recorded,true);
  const after=readScheduledAcquisitionJournal({journalPath,maxBytes:1048576});
  assert.equal(after.receipts.length,1);
  assert.equal(after.budgetWindow.httpAttempts,0);
  assert.equal(after.runs.length,0);
});
