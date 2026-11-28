/** One command: discover, compile, play-test, and optionally promote one exact release. */
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';

const [outputValue,...args]=process.argv.slice(2);
assert.ok(outputValue&&path.isAbsolute(outputValue),'Provide a new absolute output folder.');
const output=path.resolve(outputValue);
const target=args.find(value=>!value.startsWith('--'));
assert.ok(!target||/^[\w.+-]{1,80}$/.test(target));
assert.ok(args.every(value=>value===target||['--promote','--discover-only','--build-only','--rebuild'].includes(value)));
assert.ok(!(args.includes('--promote')&&(args.includes('--discover-only')||args.includes('--build-only'))));
assert.ok(!(args.includes('--discover-only')&&args.includes('--build-only')));
const root=path.resolve(import.meta.dirname,'..');
const matrix=path.join(root,'scripts/client-release-matrix.mjs');
const verify=path.resolve(root,'../native-client-26.3/verification/run.mjs');
const run=async(file,parameters)=>new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[file,...parameters],{cwd:root,windowsHide:true,stdio:'inherit',shell:false});
  child.once('error',reject);child.once('close',code=>code===0?resolve():reject(Error(`${path.basename(file)} exited ${code}`)));
});
const record=async value=>{await fs.writeFile(path.join(output,'automation-report.json'),JSON.stringify(value,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(value,null,2));};
await fs.mkdir(output);
try{
  const discovery=path.join(output,'discovery');
  await run(matrix,['discover',discovery,...(target?[target]:[]),...(args.includes('--rebuild')?['--rebuild']:[])]);
  const found=JSON.parse(await fs.readFile(path.join(discovery,'report.json'),'utf8'));
  if(found.status==='already-verified'||args.includes('--discover-only')){
    await record({status:found.status,target:found.minecraft,changedRegistry:false,discovered:found});
  }else if(found.status!=='candidate-ready-to-build'||!['family','legacy-family','premium-family'].includes(found.row?.task)){
    await record({status:'needs-reviewed-adapter',target:found.minecraft,reason:found.status,changedRegistry:false});
  }else{
    const buildRoot=path.join(output,'build');
    await run(matrix,['build',buildRoot,path.join(discovery,'matrix.json')]);
    const built=JSON.parse(await fs.readFile(path.join(buildRoot,'report.json'),'utf8')).targets[0];
    assert.equal(built.status,'needs-gameplay-test');assert.equal(built.minecraft,found.minecraft);
    if(found.row.task==='premium-family'&&!args.includes('--build-only')){
      if(args.includes('--promote'))throw Error('The premium family requires actual per-feature gameplay parity before promotion.');
      await record({status:'compiled-premium-needs-feature-parity-test',target:found.minecraft,sha256:built.sha256,artifact:built.file,changedRegistry:false});
    }else if(args.includes('--build-only')){
      await record({status:'compiled-needs-gameplay-test',target:found.minecraft,sha256:built.sha256,artifact:built.file,verificationDirectory:built.verificationDirectory,changedRegistry:false});
    }else{
    const javaKey=found.row.task==='legacy-family'?'RAICHI_NATIVE_JAVA8_BIN':'RAICHI_NATIVE_JAVA25_BIN';
    const [bin,cache]=[javaKey,'RAICHI_NATIVE_GAME_CACHE'].map(key=>process.env[key]);
    assert.ok([bin,cache].every(value=>value&&path.isAbsolute(value)),`Set ${javaKey} and RAICHI_NATIVE_GAME_CACHE.`);
    const testRoot=path.join(output,'gameplay');await fs.mkdir(testRoot);
    await run(verify,[built.verificationDirectory,path.join(bin,'java.exe'),cache,testRoot,found.minecraft]);
    const artifacts=await fs.readdir(testRoot,{withFileTypes:true});
    const receipts=artifacts.filter(row=>row.isDirectory()&&!row.isSymbolicLink()&&row.name.startsWith('native-'));
    assert.equal(receipts.length,1,'Expected one owned gameplay fixture');
    const receipt=path.join(testRoot,receipts[0].name,'gameplay-receipt.json');
    const actual=JSON.parse(await fs.readFile(receipt,'utf8'));
    assert.equal(actual.status,'PASS');assert.equal(actual.minecraft,found.minecraft);assert.equal(actual.sha256,built.sha256);
    const promote=args.includes('--promote');
    await run(matrix,[promote?'promote':'stage',path.join(output,'verified'),receipt,...(args.includes('--rebuild')?['--replace-verified']:[])]);
    await record({status:promote?'promoted-verified-client':'gameplay-verified-staged',target:found.minecraft,sha256:built.sha256,receipt,changedRegistry:promote});
    }
  }
}catch(error){await record({status:'FAILED',target:target??'latest',error:error.message,changedRegistry:'Check the promotion receipt; no untested candidate is eligible.'});process.exitCode=1;}
