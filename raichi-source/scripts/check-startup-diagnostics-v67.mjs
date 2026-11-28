import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(import.meta.dirname,'..');
const scratch=path.resolve(root,'../verification');
await fs.mkdir(scratch,{recursive:true});
const work=await fs.mkdtemp(path.join(scratch,'startup-v67-'));
if(path.dirname(path.resolve(work))!==scratch)throw new Error('Diagnostic fixture escaped its workspace.');
const require=createRequire(import.meta.url);
let checks=0;
const equal=(actual,expected,message)=>{assert.deepEqual(actual,expected,message);checks++;};
const truth=(value,message)=>{assert.ok(value,message);checks++;};
const lines=async(file)=>(await fs.readFile(file,'utf8')).trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
try{
  const built=path.join(work,'diagnostics.cjs');
  await build({entryPoints:[path.join(root,'electron/startup-diagnostics.ts')],bundle:true,platform:'node',format:'cjs',outfile:built,logLevel:'silent'});
  const {StartupDiagnostics,startupErrorSummary}=require(built);
  const version='2.0.0-preview.67';
  const service=new StartupDiagnostics(path.join(work,'normal'),version,{now:()=>new Date('2026-10-23T00:00:00Z')});
  equal(service.phase('workspace-initializing'),true,'A lifecycle phase persists synchronously.');
  equal(service.failure('initialization',Object.assign(new Error('EACCES C:\\Users\\PrivatePlayer\\secrets.json bearer SECRET_TOKEN https://private.invalid/profile'),{code:'EACCES'})),true);
  equal(service.pageLoadFailed(-6),true);
  equal(service.rendererGone('crashed',-1073741819),true);
  equal(service.childProcessGone('GPU','oom',9),true);
  const saved=await lines(service.file);
  equal(saved.length,5);
  equal(saved[0],{schema:1,at:'2026-10-23T00:00:00.000Z',version,pid:process.pid,event:'phase',phase:'workspace-initializing'});
  equal(saved[1].phase,'workspace-initializing','Failures retain the last completed startup position.');
  equal(saved[1].error,{name:'Error',code:'EACCES',summary:'Access was denied.'});
  equal(saved[2].code,-6);
  equal(saved[3].reason,'crashed');
  equal(saved[3].exitCode,-1073741819);
  equal(saved[4].type,'GPU');
  equal(saved[4].reason,'oom');
  truth(saved.every(row=>row.version===version&&row.schema===1),'Every line identifies the release and diagnostic schema.');
  const privateText='SECRET_TOKEN PrivatePlayer https://private.invalid C:\\Users\\PrivatePlayer';
  const secretError=Object.assign(new Error(privateText),{name:privateText,code:'SECRET_TOKEN',stack:privateText});
  equal(startupErrorSummary(secretError),{name:'Error',summary:'The operation failed; private error details were omitted.'});
  service.failure('unhandled',secretError);
  service.failure('process',privateText);
  service.rendererGone(privateText,Infinity);
  service.childProcessGone(privateText,privateText,privateText);
  const all=await fs.readFile(service.file,'utf8');
  for(const secret of ['SECRET_TOKEN','PrivatePlayer','private.invalid','C:\\Users'])equal(all.includes(secret),false,'Arbitrary messages, paths, URLs, stacks and custom fields cannot enter diagnostics.');
  const unknownRows=await lines(service.file);
  equal(unknownRows.at(-2).reason,'unknown');
  equal(Object.hasOwn(unknownRows.at(-2),'exitCode'),false,'Invalid numeric exit codes are omitted.');
  equal(unknownRows.at(-1).type,'unknown');
  equal(unknownRows.at(-1).reason,'unknown');
  const previousBytes=(await fs.stat(service.file)).size;
  equal(service.phase(privateText),false,'Unrecognized phases cannot log arbitrary strings.');
  equal(service.failure(privateText,Error(privateText)),false);
  equal(service.pageLoadFailed(-6,false),false,'Subframe loads do not masquerade as launcher page failures.');
  equal((await fs.stat(service.file)).size,previousBytes,'Rejected records leave existing logs untouched.');
  const hostile={get name(){throw Error(privateText);}};
  equal(startupErrorSummary(hostile),{name:'Error',summary:'The operation failed; private error details were omitted.'},'Error getters cannot break the logger.');
  equal(startupErrorSummary(Error('Unsupported workspace version. Migration is required before opening it.')).summary,'The saved workspace needs migration.');
  equal(startupErrorSummary(Error('Recovery journal target changed.')).summary,'An interrupted installation requires review.');
  equal(startupErrorSummary(Error('Cannot read workspace-v1.json. The original file has been preserved.')).summary,'A saved settings file could not be read; its original was preserved.');
  equal(startupErrorSummary(new SyntaxError(privateText)).summary,'Saved data or application code could not be parsed.');

  const rotated=new StartupDiagnostics(path.join(work,'rotation'),version,{maxBytes:512});
  for(let index=0;index<80;index++)truth(rotated.phase(index%2?'page-loaded':'window-shown'),'Repeated opening records continue to succeed across rotations.');
  const rotationNames=await fs.readdir(rotated.directory);
  equal(rotationNames.sort(),['startup.log','startup.log.1','startup.log.2']);
  for(const name of rotationNames){
    const file=path.join(rotated.directory,name);
    truth((await fs.stat(file)).size<=512,'Current and archive files each stay inside the byte budget.');
    truth((await lines(file)).every(row=>row.version===version),'Rotation preserves complete JSON lines.');
  }
  for(const name of rotationNames)await fs.writeFile(path.join(rotated.directory,name),'x'.repeat(1200));
  truth(rotated.phase('process-started'),'Older oversized logs cannot exhaust the new retention budget.');
  for(const name of await fs.readdir(rotated.directory))truth((await fs.stat(path.join(rotated.directory,name))).size<=512);

  const blockedRoot=path.join(work,'blocked');await fs.writeFile(blockedRoot,'existing file');
  equal(new StartupDiagnostics(blockedRoot,version).phase('application-ready'),false,'An unwritable diagnostic location never prevents startup.');
  equal(await fs.readFile(blockedRoot,'utf8'),'existing file','Logging preserves unrelated files.');
  equal(new StartupDiagnostics(path.join(work,'bad-clock'),version,{now:()=>{throw Error(privateText);}}).phase('application-ready'),false,'Clock failures are also best effort.');
  const invalidVersion=new StartupDiagnostics(path.join(work,'version'),privateText);
  truth(invalidVersion.phase('application-ready'));
  equal((await lines(invalidVersion.file))[0].version,'unknown','Only a release version can enter the version field.');

  // Directory junctions work without developer mode on Windows; no real user data is involved.
  const linkedRoot=path.join(work,'linked'),linkTarget=path.join(work,'external');
  await fs.mkdir(linkedRoot);await fs.mkdir(linkTarget);
  await fs.symlink(linkTarget,path.join(linkedRoot,'diagnostics'),process.platform==='win32'?'junction':'dir');
  equal(new StartupDiagnostics(linkedRoot,version).phase('application-ready'),false,'A redirected diagnostics directory is rejected.');
  equal(await fs.readdir(linkTarget),[],'Rejected links cannot create or overwrite external files.');
  const fileBlocked=new StartupDiagnostics(path.join(work,'file-blocked'),version);await fs.mkdir(fileBlocked.directory,{recursive:true});await fs.mkdir(fileBlocked.file);
  equal(fileBlocked.phase('application-ready'),false,'A non-file log target is preserved.');
  truth((await fs.stat(fileBlocked.file)).isDirectory());
  console.log(JSON.stringify({result:'PASS',checks,scope:'Synchronous lifecycle/failure records, fixed privacy-preserving summaries, invalid event rejection, renderer/process numeric fields, byte/rotation retention including oversized old files, unwritable targets, hostile errors and directory junction preservation.'},null,2));
}finally{await fs.rm(work,{recursive:true,force:true});}
