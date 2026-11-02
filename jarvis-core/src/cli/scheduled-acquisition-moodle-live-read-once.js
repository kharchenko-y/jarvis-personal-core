#!/usr/bin/env node
/** G2-A binary: offline simulation only; production one-shot remains disabled. */
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import {createG2AOfflineSimulationSession,runG2AOfflineSimulation,
  disposeG2AOfflineSimulationSession} from '../academic/scheduled-acquisition-moodle-live-cycle.js';
export async function main(args=process.argv.slice(2)) {
  if(process.env.JARVIS_OPERATION_MODE!=='halt'||process.env.JARVIS_ALLOW_NETWORK!=='false'||
    !Array.isArray(args)||args.length!==1||args[0]!=='--offline-simulation') {
    return Object.freeze({simulationOnly:true,trust:'simulation_only',status:'blocked',
      reason:'g2a_no_production_operator_authority'});
  }
  let session;
  try {
    session=createG2AOfflineSimulationSession();
    const result=await runG2AOfflineSimulation({session});
    return Object.freeze({simulationOnly:true,trust:'simulation_only',status:result.status,
      reason:result.reason??null,provenance:result.terminal?.outcomeProvenance??null,
      httpAttempts:result.httpAttempts,oauthAttempts:0});
  } catch {
    return Object.freeze({simulationOnly:true,trust:'simulation_only',status:'recovery_required',
      reason:'g2a_simulation_failed',httpAttempts:null,oauthAttempts:0});
  } finally {if(session)disposeG2AOfflineSimulationSession(session);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  const result=await main();process.stdout.write(JSON.stringify(result)+'\n');
  if(result.status==='blocked'||result.status==='recovery_required')process.exitCode=2;
}
