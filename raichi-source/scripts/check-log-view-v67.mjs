import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const verification=path.resolve('../verification');
await fs.mkdir(verification,{recursive:true});
const bundle=path.join(verification,'log-view-v67-fixture.mjs');
await build({entryPoints:['src/shared/log-view.ts'],bundle:true,format:'esm',platform:'node',outfile:bundle});
const {redactLog,parseLog,selectLogLines,createLogPoller,MAX_DIAGNOSTIC_CHARS}=await import(pathToFileURL(bundle));
const passed=[];
function check(name,operation){operation();passed.push(name);}

const secrets=[
  ['--accessToken abcd-secret-value','abcd-secret-value'],
  ['"refresh_token": "refresh with spaces"','refresh with spaces'],
  ['password = "secret phrase with spaces"','secret phrase with spaces'],
  ["client-secret='private-secret'",'private-secret'],
  ['Authorization: Bearer bearer-secret','bearer-secret'],
  ['token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature','eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature'],
  ['UUID = 12345678-1234-1234-1234-123456789abc','12345678-1234-1234-1234-123456789abc'],
  ['--uuid 12345678123412341234123456789abc','12345678123412341234123456789abc'],
  ['Loaded from C:\\Users\\Fixture Person\\AppData\\Roaming\\.minecraft\\mods\\private.jar','Fixture Person'],
  ['From /home/private-user/.minecraft/mods/private.jar','private-user'],
  ['From \\\\private-host\\Users\\private-user\\worlds','private-host'],
  ['Connecting to play.secret.example, 25565','play.secret.example'],
  ['Joined 192.168.1.12:25565','192.168.1.12'],
  ['Connecting to [2001:db8::1234]:25565','2001:db8::1234'],
  ['Connected 2001:db8:0:0:0:0:0:1234','2001:db8:0:0:0:0:0:1234'],
  ['Connected 2001:db8::1234','2001:db8::1234'],
  ['Connected ::1','::1'],
  ['Connect https://private.example/secret?access_token=secret-value','private.example'],
  ['Server play.private.net:25565','play.private.net']
];
for(const [raw,sensitive] of secrets)check('Redacts '+sensitive,()=>assert.ok(!redactLog(raw).includes(sensitive),redactLog(raw)));
const privateLog=secrets.map(([raw])=>raw).join('\n');
check('Redaction is stable when both renderer and backend apply it',()=>assert.equal(redactLog(redactLog(privateLog)),redactLog(privateLog)));
check('Redaction preserves timestamps, severity and Java class names',()=>assert.equal(redactLog('[12:24:00] [Render thread/ERROR]: java.lang.IllegalStateException'), '[12:24:00] [Render thread/ERROR]: java.lang.IllegalStateException'));
check('Empty logs remain empty',()=>assert.equal(redactLog(''),''));
check('Diagnostic redaction bounds arbitrary input to the latest 2 MB',()=>assert.ok(redactLog('x'.repeat(MAX_DIAGNOSTIC_CHARS+10)).length<=MAX_DIAGNOSTIC_CHARS));

const example='[12:24:00] [Render thread/INFO]: Starting game\r\n[12:24:01] [Render thread/WARN]: Mod warning\r\n[12:24:02] [Render thread/ERROR]: Mod failed\r\n    at example.Mod.open(Mod.java:12)\r\nCaused by: java.lang.IllegalStateException\r\n[main/DEBUG] Details\r\nOther message\r\n';
const lines=parseLog(example);
check('Minecraft severities and stack trace context are detected',()=>assert.deepEqual(lines.map(line=>line.level),['info','warn','error','error','error','debug','other']));
check('Source line numbers survive filtering',()=>assert.deepEqual(selectLogLines(lines,'','error').rows.map(line=>line.number),[3,4,5]));
check('Text and severity filters combine case-insensitively',()=>assert.deepEqual(selectLogLines(lines,'MOD','warn').rows.map(line=>line.number),[2]));
check('No-match filters produce a truthful empty count',()=>assert.equal(selectLogLines(lines,'never found','all').matched,0));
check('Long views keep the latest matching lines without losing total count',()=>{const result=selectLogLines(lines,'','all',3);assert.equal(result.matched,7);assert.equal(result.omitted,4);assert.deepEqual(result.rows.map(row=>row.number),[5,6,7]);});
check('Blank final newline does not create a phantom line',()=>assert.equal(lines.length,7));

const flush=async()=>{await Promise.resolve();await Promise.resolve();await Promise.resolve();};
const pending=[],values=[],errors=[],busy=[],timers=new Map();let timerId=0,concurrent=0,maxConcurrent=0;
const poller=createLogPoller({
  read:profileId=>{concurrent++;maxConcurrent=Math.max(maxConcurrent,concurrent);return new Promise((resolve,reject)=>pending.push({profileId,resolve:value=>{concurrent--;resolve(value);},reject:error=>{concurrent--;reject(error);}}));},
  onValue:(value,profileId)=>values.push({value,profileId}),onError:error=>errors.push(error),onBusy:value=>busy.push(value),
  schedule:callback=>{const id=++timerId;timers.set(id,callback);return id;},unschedule:id=>timers.delete(id)
});
poller.configure({profileId:'first',live:true,active:true});
poller.refresh();poller.refresh();poller.configure({profileId:'second',live:true,active:true});
check('Rapid refresh and profile switch never overlap reads',()=>{assert.equal(pending.length,1);assert.equal(maxConcurrent,1);});
pending.shift().resolve('old private profile log');await flush();
check('A stale profile response is discarded and the latest profile is queued',()=>{assert.equal(values.length,0);assert.equal(pending[0].profileId,'second');});
pending.shift().resolve('current log');await flush();
check('The current profile log is delivered with its owner',()=>assert.deepEqual(values,[{value:'current log',profileId:'second'}]));
check('Live refresh waits until the previous request has completed',()=>{assert.equal(pending.length,0);assert.equal(timers.size,1);});
const runTimer=()=>{const [id,callback]=timers.entries().next().value;timers.delete(id);callback();};
runTimer();pending.shift().reject(new Error('Temporary read problem'));await flush();
check('Live read failures are reported and schedule a retry',()=>{assert.deepEqual(errors,['Temporary read problem']);assert.equal(timers.size,1);});
runTimer();pending.shift().resolve('recovered');await flush();
check('Live polling recovers after a read failure',()=>assert.equal(values.at(-1).value,'recovered'));
poller.configure({profileId:'second',live:false,active:false});
check('Leaving the console clears pending timers',()=>assert.equal(timers.size,0));
poller.refresh();
check('Manual refresh does nothing while the console is inactive',()=>assert.equal(pending.length,0));
poller.configure({profileId:'third',live:false,active:true});
poller.dispose();pending.shift().resolve('late unmounted log');await flush();
check('Unmounting ignores in-flight responses and stops future work',()=>{assert.equal(values.at(-1).value,'recovered');assert.equal(timers.size,0);assert.equal(maxConcurrent,1);});

const report={result:'PASS',checks:passed.length,passed,scope:'Pure diagnostic privacy/filter tests plus deferred real Promise reads and a deterministic timer. No user data read, no game launched.'};
await fs.writeFile(path.join(verification,'log-view-v67.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
