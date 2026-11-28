import {build} from 'esbuild';import {promises as fs} from 'node:fs';import path from 'node:path';import {spawn} from 'node:child_process';import {pathToFileURL} from 'node:url';
const fixture=await fs.mkdtemp(path.resolve('../verification/profile-reader-contention-'));
const module=path.join(fixture,'bridge.mjs');await build({entryPoints:['electron/profile-handoff.ts'],bundle:true,platform:'node',format:'esm',outfile:module,logLevel:'silent'});
const {ProfileHandoff}=await import(pathToFileURL(module).href);const checks=[];
const assert=(value,label)=>{if(!value)throw Error(label);checks.push(label);};
async function run(hold,recover){
 let now=Date.now();const notices=[];const profile={id:'owned',name:'Owned reader fixture',client:true,gameDirectory:fixture,version:'1.21.11',loader:'fabric'},session={id:'owned-'+hold,profileId:'owned',pid:12,state:'running'};
 const bridge=new ProfileHandoff(path.join(fixture,'bridge-'+hold),{profiles:()=>[profile],sessions:()=>[session],busy:()=>true,review:()=>{},start:()=>{},notice:message=>notices.push(message),now:()=>now});
 const file=await bridge.prepare(profile,session,'FixturePlayer'),before=await fs.readFile(file,'utf8');
 const command="$ErrorActionPreference='Stop';$stream=[IO.File]::Open($env:RAICHI_LOCK_FILE,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read);try{[Console]::Out.WriteLine('LOCKED');[Console]::Out.Flush();Start-Sleep -Milliseconds "+hold+"}finally{$stream.Dispose()}";
 const child=spawn('powershell.exe',['-NoProfile','-NonInteractive','-EncodedCommand',Buffer.from(command,'utf16le').toString('base64')],{windowsHide:true,env:{...process.env,RAICHI_LOCK_FILE:file},stdio:['ignore','pipe','pipe']});
 let output='',errors='';const exit=new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',code=>code===0?resolve():reject(Error(errors)));});
 child.stdout.on('data',chunk=>output+=chunk);child.stderr.on('data',chunk=>errors+=chunk);
 const deadline=Date.now()+15000;while(!output.includes('LOCKED')){if(Date.now()>deadline)throw Error('Private lock helper did not start: '+errors);await new Promise(resolve=>setTimeout(resolve,10));}
 now+=3000;await bridge.heartbeat();const after=await fs.readFile(file,'utf8');
 if(recover){assert(notices.length===0,'A brief actual Windows reader lock does not disconnect the game');assert(JSON.parse(after).updated===now,'The queued heartbeat is published after the actual reader releases');}
 else{assert(notices.length===1&&notices[0].includes('paused'),'A persistent reader lock ends bounded retries with a visible connection notice');assert(after===before,'A persistent lock preserves the previous complete context bytes');}
 assert(!(await fs.readdir(path.dirname(file))).some(name=>name.endsWith('.pending')),'Temporary heartbeat files are cleaned for '+hold+'ms contention');
 await exit;bridge.close();await new Promise(resolve=>setTimeout(resolve,100));
}
await run(180,true);await run(1200,false);
const report={status:'PASS',checks:checks.length,passed:checks,fixture,scope:'Actual Windows reader handles deny delete sharing in isolated context files; no personal game or launcher changed.',checkedAt:new Date().toISOString()};
await fs.writeFile(path.join(fixture,'report.json'),JSON.stringify(report,null,2));await fs.writeFile(path.resolve('../verification/profile-reader-contention.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
