import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const verification=path.resolve('../verification');
await fs.mkdir(verification,{recursive:true});
const fixture=await fs.mkdtemp(path.join(verification,'companion-service-'));
await build({entryPoints:['electron/companion-ai.ts'],bundle:true,platform:'node',format:'cjs',outfile:path.join(fixture,'service.cjs'),logLevel:'silent'});
const {CompanionAI}=createRequire(import.meta.url)(path.join(fixture,'service.cjs'));
const passed=[],services=[];
const check=(value,label)=>{assert.ok(value,label);passed.push(label);};
const rejects=async(operation,pattern,label)=>{await assert.rejects(operation,pattern);passed.push(label);};
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const pause=()=>new Promise(resolve=>setTimeout(resolve,10));
async function wait(test,label){for(let n=0;n<300;n++){if(test())return;await pause();}throw Error(label);}
async function setup(name,{installed=true,context=()=>({})}={}){
 const directory=path.join(fixture,name);await fs.mkdir(directory);const records=[],control={installed,reply:JSON.stringify({reply:'A validated local test reply.',action:'wave'}),hold:undefined,verify:undefined,installHold:undefined};
 const factory=(folder,quality)=>{const runtime={folder,quality,modelName:'Controlled '+quality,stopped:0,closed:0,calls:[],installed:async()=>{if(control.verify)await control.verify.promise;return control.installed;},install:async(signal,progress)=>{progress({received:12,total:24,phase:'Controlled download'});if(control.installHold)await Promise.race([control.installHold.promise,new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('Runtime download aborted')),{once:true}))]);signal.throwIfAborted();control.installed=true;},complete:async(messages,schema,signal)=>{runtime.calls.push({messages,schema,signal});if(control.hold)await Promise.race([control.hold.promise,new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(Error('Runtime inference aborted')),{once:true}))]);signal.throwIfAborted();return control.reply;},stop(){runtime.stopped++;},close(){runtime.closed++;}};records.push(runtime);return runtime;};
 const service=new CompanionAI(directory,context,()=>{},factory);services.push(service);await service.initialize();return {service,directory,records,control,factory};
}
try{
 const one=await setup('validation',{context:()=>({profile:{name:'Selected profile',version:'1.21.11',loader:'fabric',directory:'SECRET_PRIVATE_PATH',token:'SECRET_TOKEN'},locale:'en',account:'SECRET_ACCOUNT'})});
 const first=one.service.status();check(first.ready&&first.settings.quality==='balanced'&&first.settings.muted&&!first.settings.remember&&first.turns.length===0,'A verified model starts with balanced quality, quiet optional memory and no invented dialogue');
 first.settings.name='Renderer mutation';first.turns.push({text:'Injected'});check(one.service.status().settings.name!=='Renderer mutation'&&one.service.status().turns.length===0,'Returned settings and transcripts cannot mutate backend state');
 for(const input of [{unknown:true},{name:''},{name:'x'.repeat(25)},{name:'bad\u0000name'},{size:'giant'},{behavior:'execute'},{quality:'cloud'},{remember:'yes'}])await rejects(one.service.update(input),/Choose|Use a companion/,'Unsupported settings reject before commit: '+Object.keys(input)[0]+'='+JSON.stringify(Object.values(input)[0]));
 for(const input of [{text:''},{text:'x'.repeat(801)},{text:'界'.repeat(700)},{text:'bad\u0000text'},{text:'hello',execute:'shell'}])await rejects(one.service.chat(input),/short message/,'Invalid or oversized chat is refused before inference: '+JSON.stringify(input).slice(0,45));
 check(one.records.at(-1).calls.length===0,'Rejected chat does not reach the inference runtime');
 const reply=await one.service.chat({text:'Hello'});const request=one.records.at(-1).calls.at(-1);
 check(reply.role==='assistant'&&reply.action.type==='wave'&&one.service.replyText(reply.id)===reply.text,'A completed local inference yields only its validated text, action and stored voice identity');
 check(request.messages[0].content.includes('Selected profile')&&!request.messages[0].content.includes('SECRET_')&&request.messages.at(-1).content==='Hello','Only bounded selected profile facts and the user message enter model context');
 check(request.schema.additionalProperties===false&&request.schema.properties.action.enum.includes('tiny')&&!request.schema.properties.action.enum.includes('execute'),'The model output schema limits actions to the character movement vocabulary');
 await rejects(Promise.resolve().then(()=>one.service.replyText('arbitrary-path')),/no longer available/,'Voice lookup cannot speak renderer supplied text or a file path');
 const emptyHistory=JSON.parse(await fs.readFile(path.join(one.directory,'companion-history.json'),'utf8').catch(error=>{if(error.code==='ENOENT')return '{"turns":[]}';throw error;}));
 check(emptyHistory.turns.length===0,'Default session-only chat does not persist conversation text');
 one.control.reply='{"reply":"bad action","action":"execute"}';await rejects(one.service.chat({text:'Invalid controlled output'}),/incomplete reply/,'Unrecognized model actions produce an error rather than an executable or invented action');
 check(one.service.status().turns.at(-1).role==='user','A rejected model output leaves no fabricated assistant turn');
 one.control.reply='not JSON';await rejects(one.service.chat({text:'Malformed output'}),/JSON|Unexpected/,'Malformed model output is surfaced as a recoverable response error');
 check(!one.service.isBusy(),'Failed model output releases the single active-operation gate');

 const concurrent=await setup('concurrent');concurrent.control.verify=deferred();
 const quality=concurrent.service.update({quality:'compact'});await wait(()=>concurrent.records.length===3,'Quality candidate not created');
 const rename=concurrent.service.update({name:'Pip'}),size=concurrent.service.update({size:'tiny'});check(concurrent.service.isBusy(),'Queued settings and model verification make relocation aware of the pending writer');
 concurrent.control.verify.resolve();await Promise.all([quality,rename,size]);
 const saved=JSON.parse(await fs.readFile(path.join(concurrent.directory,'companion-settings.json'),'utf8'));
 check(saved.settings.quality==='compact'&&saved.settings.name==='Pip'&&saved.settings.size==='tiny'&&concurrent.service.status().modelName==='Controlled compact','Concurrent independent settings merge in call order without losing quality, name or size');
 await rejects(concurrent.service.update({quality:'invalid'}),/local AI model/,'An invalid queued model selection rejects');await concurrent.service.update({personality:'calm'});
 check(concurrent.service.status().settings.personality==='calm'&&!concurrent.service.isBusy(),'A failed queued setting does not poison subsequent settings or leave a busy lock');
 const settingsPath=path.join(concurrent.directory,'companion-settings.json'),savedText=await fs.readFile(settingsPath,'utf8');await fs.unlink(settingsPath);await fs.mkdir(settingsPath);
 const before=concurrent.service.status(),oldRuntime=concurrent.records.at(-1),oldClosed=oldRuntime.closed;
 await rejects(concurrent.service.chooseStorage(path.join(fixture,'other-storage')),/settings file changed/,'A changed settings destination rejects storage selection');
 check(concurrent.service.status().storageLabel===before.storageLabel&&concurrent.service.status().modelName===before.modelName&&oldRuntime.closed===oldClosed,'Failed storage persistence retains the previous engine, model and location');
 await fs.rmdir(settingsPath);await fs.writeFile(settingsPath,savedText);

 const cancel=await setup('cancellation');cancel.control.hold=deferred();const pending=cancel.service.chat({text:'Think until cancelled'});await wait(()=>cancel.records.at(-1).calls.length===1,'Held inference missing');
 await rejects(cancel.service.chat({text:'Second parallel request'}),/Wait for this reply/,'Only one inference can run at a time');
 await rejects(cancel.service.update({quality:'compact'}),/Finish or cancel/,'A model switch cannot replace an engine in use');
 cancel.service.cancel();await rejects(pending,/canceled/,'Cancel aborts the exact controlled inference');check(cancel.service.status().turns.every(turn=>turn.role==='user')&&!cancel.service.isBusy(),'Cancellation adds no assistant text and releases the operation gate');
 cancel.control.hold=deferred();const away=cancel.service.chat({text:'Pause on focus loss'});await wait(()=>cancel.records.at(-1).calls.length===2,'Away inference missing');cancel.service.setAway(true);await rejects(away,/canceled/,'Going away aborts response generation');
 await rejects(cancel.service.chat({text:'Hidden chat'}),/focus the launcher/,'A hidden or unfocused launcher cannot start inference');check(cancel.service.status().runtimeState==='paused','Away status truthfully reports the paused local model');cancel.service.setAway(false);

 const memory=await setup('memory');await memory.service.update({remember:true});await memory.service.chat({text:'My test name is Kiran'});const history=JSON.parse(await fs.readFile(path.join(memory.directory,'companion-history.json'),'utf8'));
 check(history.turns.length===2&&history.turns[0].text==='My test name is Kiran','Explicit local memory writes validated user and assistant turns');
 const restored=new CompanionAI(memory.directory,()=>({}),()=>{},memory.factory);services.push(restored);await restored.initialize();check(restored.status().turns.length===2,'An explicitly remembered local conversation loads after restart');
 await memory.service.update({remember:false});check(JSON.parse(await fs.readFile(path.join(memory.directory,'companion-history.json'),'utf8')).turns.length===0,'Turning off memory clears persisted conversation while keeping current session text');
 await memory.service.clearMemory();check(memory.service.status().turns.length===0,'Clear local conversation removes session and saved transcript');
 await memory.service.chat({text:'Session text before a queued clear'});memory.control.verify=deferred();const pendingQuality=memory.service.update({quality:'compact'});await wait(()=>memory.records.at(-1).quality==='compact','Queued-clear quality candidate missing');let clearFinished=false;const queuedClear=memory.service.clearMemory().then(()=>clearFinished=true);await pause();check(!clearFinished&&memory.service.status().turns.length===2,'Clear conversation waits behind model/settings verification rather than racing the selected runtime');memory.control.verify.resolve();await Promise.all([pendingQuality,queuedClear]);check(memory.service.status().turns.length===0&&memory.service.status().modelName==='Controlled compact','A queued clear operates on the committed selected model and leaves no previous transcript');
 await memory.service.update({remember:true});memory.control.reply=JSON.stringify({reply:'x'.repeat(400),action:'rest'});
 for(let n=0;n<15;n++)await memory.service.chat({text:'y'.repeat(700)+n});
 const last=memory.records.flatMap(runtime=>runtime.calls).at(-1),contextTurns=last.messages.slice(1,-1);check(memory.service.status().turns.length===24&&contextTurns.length<=8&&contextTurns.reduce((sum,row)=>sum+Buffer.byteLength(row.content,'utf8'),0)<=1800,'Long local sessions retain at most 24 turns and send only bounded recent context');

 const download=await setup('download',{installed:false});download.control.installHold=deferred();const installation=await download.service.install();check(installation.runtimeState==='downloading'&&download.service.isBusy(),'Setup returns live download state without pretending the model is ready');
 await download.service.update({name:'During setup',enabled:false});await wait(()=>!download.service.isBusy(),'Canceled setup did not settle');check(!download.service.status().settings.enabled&&download.service.status().settings.name==='During setup'&&!download.service.status().ready,'Disabling during setup cancels it without overwriting concurrent settings or enabling a missing model');
 const complete=await setup('install-commit',{installed:false});complete.control.installHold=deferred();await complete.service.install();const renameDuringDownload=complete.service.update({name:'Completed name',size:'tiny'});complete.control.installHold.resolve();await renameDuringDownload;await wait(()=>!complete.service.isBusy(),'Completed setup did not settle');const committed=JSON.parse(await fs.readFile(path.join(complete.directory,'companion-settings.json'),'utf8'));check(complete.service.status().ready&&committed.settings.enabled&&committed.settings.name==='Completed name'&&committed.settings.size==='tiny','Successful setup commits the verified ready state while retaining settings changed during download');

 const malformed=path.join(fixture,'malformed');await fs.mkdir(malformed);await fs.writeFile(path.join(malformed,'companion-settings.json'),'{malformed and preserved');const failed=new CompanionAI(malformed,()=>({}),()=>{},memory.factory);services.push(failed);const failedStatus=await failed.initialize();check(failedStatus.runtimeState==='error'&&await fs.readFile(path.join(malformed,'companion-settings.json'),'utf8')==='{malformed and preserved','Invalid optional companion settings report an error and preserve the existing bytes');
 const report={result:'PASS',checks:passed.length,passed,fixtureDirectory:fixture,timestamp:new Date().toISOString(),scope:'Real CompanionAI with real isolated filesystem persistence and controlled runtime replies. Checks validation, closed actions, bounded facts/history, opt-in memory, concurrent settings, transactional storage failures, cancellation and focus. This does not certify download hashes, a real model or WebGL rendering.'};
 await fs.writeFile(path.join(fixture,'report.json'),JSON.stringify(report,null,2));await fs.writeFile(path.join(verification,'companion-service.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}catch(error){const report={result:'FAIL',checks:passed.length,passed,error:error.stack,fixtureDirectory:fixture,timestamp:new Date().toISOString()};await fs.writeFile(path.join(fixture,'report.json'),JSON.stringify(report,null,2));await fs.writeFile(path.join(verification,'companion-service.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));process.exitCode=1;}finally{for(const service of services)service.close();}
