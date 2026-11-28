/** One action for multiple pinned native ports. By default it never opens a game. */
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {prepareBatch,recheckBatchEntry} from './native-batch-plan.mjs';

const [output,...args]=process.argv.slice(2);
assert.ok(output&&path.isAbsolute(output),'Provide a new absolute batch output folder.');
const flags=args.filter(value=>value.startsWith('--'));
assert.ok(flags.every(value=>['--verify','--promote','--replace-verified'].includes(value)));
assert.ok(!flags.includes('--promote')||flags.includes('--verify'),'Promotion requires actual gameplay.');
assert.ok(!flags.includes('--replace-verified')||flags.includes('--promote'));
const reports=args.filter(value=>!value.startsWith('--'));
const entries=await prepareBatch(reports);
const root=path.resolve(import.meta.dirname,'..');
const runner=path.resolve(root,'../native-client-26.3/verification/run.mjs');
const launch=async(file,parameters)=>new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[file,...parameters],{cwd:root,stdio:'inherit',shell:false,windowsHide:true});
  child.once('error',reject);
  child.once('exit',code=>code===0?resolve():reject(Error(`${path.basename(file)} exited ${code}`)));
});
await fs.mkdir(output);
await fs.writeFile(path.join(output,'plan.json'),JSON.stringify(entries,null,2));
const results=[];
let error;
try{
  if(flags.includes('--verify')){
    const cache=process.env.RAICHI_NATIVE_GAME_CACHE;
    assert.ok(cache&&path.isAbsolute(cache),'Set RAICHI_NATIVE_GAME_CACHE.');
    // One test at a time. Recheck hashes just before loading the disposable fixture.
    for(const entry of entries){
      await recheckBatchEntry(entry);
      const key=`RAICHI_NATIVE_JAVA${entry.javaMajor}_BIN`,bin=process.env[key];
      assert.ok(bin&&path.isAbsolute(bin),`Set ${key}.`);
      const folder=path.join(output,entry.minecraft);await fs.mkdir(folder);
      await launch(runner,[entry.verificationDirectory,path.join(bin,'java.exe'),cache,folder,entry.minecraft]);
      const fixtures=(await fs.readdir(folder,{withFileTypes:true})).filter(row=>row.isDirectory()&&!row.isSymbolicLink()&&row.name.startsWith('native-'));
      assert.equal(fixtures.length,1);
      const receipt=path.join(folder,fixtures[0].name,'gameplay-receipt.json');
      const actual=JSON.parse(await fs.readFile(receipt,'utf8'));
      assert.equal(actual.status,'PASS');assert.equal(actual.minecraft,entry.minecraft);assert.equal(actual.sha256,entry.sha256);
      results.push({minecraft:entry.minecraft,status:'PASS',receipt,sha256:entry.sha256});
      await fs.writeFile(path.join(output,'passed-'+entry.minecraft+'.json'),JSON.stringify(results.at(-1),null,2),{flag:'wx'});
    }
    if(flags.includes('--promote'))await launch(path.join(root,'scripts/client-release-matrix.mjs'),['promote',path.join(output,'verified'),...results.map(row=>row.receipt),...(flags.includes('--replace-verified')?['--replace-verified']:[])]);
  }
}catch(failure){error=failure.message;process.exitCode=1;}
const status=error?'FAILED':flags.includes('--promote')?'promoted-verified-batch':flags.includes('--verify')?'gameplay-verified-not-promoted':'planned-no-gameplay';
const report={status,planned:entries.length,passed:results.length,results,pending:entries.filter(row=>!results.some(item=>item.minecraft===row.minecraft)).map(row=>row.minecraft),...(error?{error}:{})};
await fs.writeFile(path.join(output,'batch-report.json'),JSON.stringify(report,null,2),{flag:'wx'});console.log(JSON.stringify(report,null,2));
