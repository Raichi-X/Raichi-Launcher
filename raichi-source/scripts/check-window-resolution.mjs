import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const project=path.resolve(import.meta.dirname,'..'),verification=path.resolve(project,'../verification');await fs.mkdir(verification,{recursive:true});const fixture=await fs.mkdtemp(path.join(verification,'window-resolution-')),checks=[];const check=(value,message)=>{assert.ok(value,message);checks.push(message);};
try{
  await build({absWorkingDir:project,entryPoints:['src/shared/window-resolution.ts','electron/game/launch.ts'],bundle:true,platform:'node',format:'cjs',outdir:path.join(fixture,'built'),outbase:'.',outExtension:{'.js':'.cjs'},logLevel:'silent'});
  const require=createRequire(import.meta.url),{windowRatio,lockedWindowSize}=require(path.join(fixture,'built/src/shared/window-resolution.cjs')),{validSettings,defaultLaunchSettings}=require(path.join(fixture,'built/electron/game/launch.cjs'));
  assert.deepEqual(windowRatio(1920,1080),{width:16,height:9});assert.deepEqual(windowRatio(1024,768),{width:4,height:3});assert.deepEqual(windowRatio(2560,1080),{width:64,height:27});checks.push('Actual preset pixel proportions reduce correctly, including the precise ultrawide ratio');
  for(const value of [[0,0],[0,720],[640,0],[639,480],[640,479],[7681,4320],[7680,4321],[NaN,720],[1280.5,720]])assert.equal(windowRatio(...value),undefined);checks.push('Default, invalid, incomplete and unsupported dimensions cannot establish a lock');
  const ratio=windowRatio(1920,1080);assert.deepEqual(lockedWindowSize(ratio,'width',1600),{width:1600,height:900});assert.deepEqual(lockedWindowSize(ratio,'height',720),{width:1280,height:720});checks.push('Editing either dimension preserves the captured16:9 proportions');
  assert.deepEqual(lockedWindowSize(ratio,'width',1500),{width:1500,height:844});assert.deepEqual(lockedWindowSize(ratio,'width',1920),{width:1920,height:1080});checks.push('One rounded intermediate result cannot drift the next resize away from the original ratio');
  for(const [name,width,height]of [['16:9',1920,1080],['4:3',1024,768],['ultrawide',2560,1080],['square',1000,1000],['narrowest supported',640,4320],['widest supported',7680,480]]){
    const ratio=windowRatio(width,height);for(const axis of ['width','height'])for(const request of [-100,1,640,1500.4,99999]){const result=lockedWindowSize(ratio,axis,request);validSettings({...defaultLaunchSettings,playerName:'FixturePlayer',...result});const expected=axis==='width'?result.width*ratio.height/ratio.width:result.height*ratio.width/ratio.height,actual=axis==='width'?result.height:result.width;assert.ok(Math.abs(expected-actual)<=.500001);}
    checks.push(name+' resizes from either side remain inside actual launch validation with at most half-pixel rounding');
  }
  for(const invalid of [null,{width:0,height:1},{width:16.5,height:9},{width:1,height:99999},{width:99999,height:1}])assert.throws(()=>lockedWindowSize(invalid,'width',1280));assert.throws(()=>lockedWindowSize({width:16,height:9},'depth',1280));assert.throws(()=>lockedWindowSize({width:16,height:9},'width',Infinity));checks.push('Malformed ratio, axis and non-finite requests are refused');
  const portrait=lockedWindowSize(windowRatio(640,4320),'width',2000);check(portrait.width===640&&portrait.height===4320,'A ratio at a hard display limit stays valid instead of creating an unsupported paired dimension');
  const report={result:'PASS',checks:checks.length,passed:checks,scope:'Pure editor sizing plus real launch-settings validation; no GUI, game or user profile touched.',timestamp:new Date().toISOString()};await fs.writeFile(path.join(verification,'window-resolution.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}finally{if(path.dirname(fixture)!==verification||!path.basename(fixture).startsWith('window-resolution-'))throw Error('Unsafe sizing fixture cleanup');await fs.rm(fixture,{recursive:true,force:true});}
