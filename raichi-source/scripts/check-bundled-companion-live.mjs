import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const bundle=process.env.RAICHI_COMPANION_BUNDLE;
if(!bundle||!path.isAbsolute(bundle))throw Error('Choose the verified included AI bundle first.');
const compiled=path.resolve('../checks/bundled-companion-live.cjs');
await fs.mkdir(path.dirname(compiled),{recursive:true});
await build({stdin:{contents:"export * from './electron/companion-ai';export * from './electron/companion-runtime';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:compiled});
const {CompanionAI,CompanionRuntime}=createRequire(import.meta.url)(compiled);
const fixture=await fs.mkdtemp(path.join(path.dirname(bundle),'bundled-companion-live-'));
const results=[];let localRequests=0;
const localFetch=(url,init)=>{const address=new URL(url);assert.equal(address.protocol,'http:');assert.equal(address.hostname,'127.0.0.1');localRequests++;return fetch(url,init);};
for(const quality of ['compact','balanced']){
  const service=new CompanionAI(path.join(fixture,quality),()=>({profile:{name:'Local survival',version:'1.21.11',loader:'fabric'},locale:'en'}),()=>{},folder=>new CompanionRuntime(folder,localFetch,()=>{},quality,bundle));
  try{
    const status=await service.initialize();assert.equal(status.ready,true);assert.equal(status.bundled,true);assert.equal(status.settings.enabled,true);
    const began=Date.now(),first=await service.chat({text:'My name is Kiran. Say a short friendly hello and wave.'});assert.ok(first.text.trim().length>3);assert.ok(first.action);
    const second=await service.chat({text:'What name did I just tell you? Please sit down.'});assert.match(second.text,/Kiran/i);assert.ok(second.action);
    await service.clearMemory();assert.equal(service.status().turns.length,0);
    results.push({quality,status:'PASS',milliseconds:Date.now()-began,replies:[first.text,second.text],actions:[first.action.type,second.action.type]});
    console.log(JSON.stringify(results.at(-1)));
  }finally{service.close();}
}
const report={status:'PASS',models:results,localRequests,network:'Only loopback engine requests permitted; remote requests throw.',fixture,scope:'Real CPU inference from both shipped models, conversational context, structured actions and cleared memory. No game or audible voice playback.'};
await fs.writeFile('docs/BUNDLED_AI_LIVE_CHECK.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({status:report.status,models:results.length,localRequests,fixture}));
