import {build} from 'esbuild';import {promises as fs} from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';
const fixture=await fs.mkdtemp(path.join(path.resolve(process.env.RAICHI_VERIFY_ROOT||'../verification'),'public-profile-handoff-')),module=path.join(fixture,'service.mjs');
await build({stdin:{contents:"export * from './electron/profile-handoff';export * from './src/shared/public-test-features';export * from './src/shared/world-creation';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:module});
const {ProfileHandoff,publicTestFeatures,defaultWorldCreation}=await import(pathToFileURL(module).href),passed=[],check=(v,label)=>{assert.ok(v,label);passed.push(label);};
let now=Date.now();const profiles=[{id:'one',name:'Current',version:'1.21.11',loader:'fabric',client:true},{id:'two',name:'Other',version:'1.20.1',loader:'forge',client:false}],session={id:'owned-session',profileId:'one',state:'running',pid:process.pid},reviews=[],starts=[],notices=[];
const withhold=process.argv.includes('--withhold');
const service=new ProfileHandoff(path.join(fixture,'profile-handoff'),{allowProfileSwitch:!withhold&&publicTestFeatures.gameProfileHandoff,profiles:()=>profiles,sessions:()=>[session],now:()=>now,busy:()=>false,review:(...args)=>reviews.push(args),start:async(...args)=>starts.push(args),notice:message=>notices.push(message)});
try{
 check(publicTestFeatures.gameProfileHandoff===true,'The public release enables the verified automatic game-profile switching');
 const payload={...defaultWorldCreation,id:'owned-world-request',folder:'Raichi-owned-world'},file=await service.prepare(profiles[0],session,'FixturePlayer',payload),directory=path.dirname(file),read=()=>fs.readFile(file,'utf8').then(JSON.parse),initial=await read();
 check(initial.totalProfiles===(withhold?1:2)&&initial.profiles.length===(withhold?1:2)&&initial.profiles.some(row=>row.id==='one'),withhold?'Withheld native context advertises only the current profile':'The released native context advertises the existing profiles');
 check(initial.active&&initial.protocol===1&&initial.pid===process.pid&&initial.sessionId===session.id&&/^[a-f0-9]{64}$/.test(initial.nonce),'The same live session, process and nonce contract remains available for skin export');
 assert.deepEqual(initial.worldCreation,payload);passed.push('The exact owned world-creation payload survives the public switch guard');
 if(withhold){for(const [index,phase] of ['prepare','commit'].entries()){
  const request={protocol:1,sessionId:session.id,nonce:initial.nonce,requestId:'crafted-'+index,target:'two',created:now,phase,ticket:'0'.repeat(64)};await fs.writeFile(path.join(directory,'request.json'),JSON.stringify(request));await service.poll();const response=JSON.parse(await fs.readFile(path.join(directory,'response.json'),'utf8'));
  check(response.state==='error'&&response.requestId===request.requestId&&response.message.includes('Save and close Minecraft')&&response.message.includes('press Play'),`A crafted ${phase} request gets explicit manual-switch guidance`);
 }
 check(reviews.length===0&&starts.length===0,'Disabled requests cannot review or start another profile');
 now+=3000;await service.heartbeat();const refreshed=await read();assert.deepEqual(refreshed.worldCreation,payload);check(refreshed.updated>initial.updated&&refreshed.active&&refreshed.nonce===initial.nonce&&refreshed.profiles.length===1,'Heartbeat retains a fresh skin/world connection without advertising other profiles');
 session.state='exited';session.exitCode=0;await service.poll();check(starts.length===0&&reviews.length===0&&!((await read()).active),'A later clean exit cannot replay a withheld switch');
 check(notices.length===0,'Withholding the feature does not create spurious connection failures');
 }else{
   const request={protocol:1,sessionId:session.id,nonce:initial.nonce,requestId:'player-choice',target:'two',created:now,phase:'prepare'};
   await fs.writeFile(path.join(directory,'request.json'),JSON.stringify(request));await service.poll();
   const ready=JSON.parse(await fs.readFile(path.join(directory,'response.json'),'utf8'));
   check(ready.state==='ready'&&ready.ticket.length===64&&reviews.length===1&&starts.length===0,'Released flow reviews the destination before offering a one-use ticket.');
   await fs.writeFile(path.join(directory,'request.json'),JSON.stringify({...request,phase:'commit',ticket:ready.ticket}));await service.poll();
   check(starts.length===0,'Commit alone never launches a second game.');
   session.state='exited';session.exitCode=0;await service.poll();
   check(starts.length===1&&starts[0][0]==='two'&&starts[0][1]==='FixturePlayer','A normal exit starts exactly the chosen profile using the local identity.');
   await service.poll();check(starts.length===1,'Repeated polling does not replay the handoff.');
 }
 const report={result:'PASS',checks:passed.length,passed,fixture,withhold,scope:'Actual ProfileHandoff filesystem publication/request/heartbeat with the production public feature flag; controlled session, actual Minecraft launch verified separately.'};await fs.writeFile(path.join(fixture,'report.json'),JSON.stringify(report,null,2));await fs.writeFile(path.resolve('../verification/public-profile-handoff'+(withhold?'-withheld':'')+'.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{service.close();}
