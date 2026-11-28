import {build} from 'esbuild';import {promises as fs} from 'node:fs';import path from 'node:path';import {createRequire} from 'node:module';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const fixture=await fs.mkdtemp(path.resolve('../verification/bedrock-skin-pocket-')),require=createRequire(import.meta.url),bundle=path.join(fixture,'phase1.cjs');
await build({stdin:{contents:"export {SkinsService} from './electron/skins';export {createBedrockSkinPack} from './electron/bedrock-skin-pack';export {zipEntries,zipRead} from './electron/game/zip';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',plugins:[{name:'unused-electron-storage',setup(b){b.onResolve({filter:/^electron$/},()=>({path:'electron',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const safeStorage={};',loader:'js'}));}}],outfile:bundle,logLevel:'silent'});
const {SkinsService,createBedrockSkinPack,zipEntries,zipRead}=require(bundle),passed=[],check=(v,m)=>{assert.ok(v,m);passed.push(m);},hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const original=await fs.readFile('public/skinviewer/default-skin.png'),input=path.join(fixture,'Steve.png');await fs.writeFile(input,original);const service=new SkinsService(path.join(fixture,'data'),path.join(fixture,'local'),new Map());await service.initialize();await service.import([input]);const row=(await service.list())[0],before=hash(await fs.readFile(input));
for(const model of ['classic','slim']){
 await service.update({id:row.id,model});const output=path.join(fixture,model+'.mcpack'),result=await service.exportBedrock(row.id,output),entries=await zipEntries(output),read=async name=>zipRead(output,entries.find(row=>row.name===name));
 check(result.saved&&result.model===model,model+' export returns the actual selected model');
 check(entries.length===5&&entries.every(row=>['manifest.json','skins.json','skin.png','texts/en_US.lang','texts/languages.json'].includes(row.name)),model+' pack contains only fixed safe official-format paths');
 const manifest=JSON.parse(await read('manifest.json')),skins=JSON.parse(await read('skins.json')),language=(await read('texts/en_US.lang')).toString();
 check(manifest.format_version===1&&manifest.modules[0].type==='skin_pack'&&manifest.header.uuid!==manifest.modules[0].uuid,model+' pack declares a skin pack with distinct UUIDs');
 check(skins.skins[0].geometry===(model==='slim'?'geometry.humanoid.customSlim':'geometry.humanoid.custom'),model+' pack uses the correct built-in Bedrock rig');
 check((await read('skin.png')).equals(original),model+' Java skin texture survives the Bedrock archive byte-for-byte');
 check(language.includes('pack.name=Steve')&&language.includes(`skin.${skins.localization_name}.skin=Steve`),model+' pack display names resolve through its localization keys');
 check(JSON.parse(await read('texts/languages.json'))[0]==='en_US',model+' pack declares its actual language file');
}
check(before===hash(await fs.readFile(input)),'Export leaves the source/library PNG untouched');
await assert.rejects(()=>service.exportBedrock(row.id,path.join(fixture,'bad.png')),/mcpack/);passed.push('A wrong export extension is rejected');
await assert.rejects(()=>service.exportBedrock('not-a-skin',path.join(fixture,'bad.mcpack')),/not found/);passed.push('An unknown library skin cannot create an archive');
assert.throws(()=>createBedrockSkinPack(Buffer.from('not png'),'classic','Bad'),/64/);passed.push('Malformed PNG input cannot be packaged');
const report={status:'PASS',checks:passed.length,passed,fixture,scope:'Actual Java PNG/library to Bedrock mcpack ZIP/model/localization roundtrip. No account/ownership changes or Minecraft game imported/launched.',checkedAt:new Date().toISOString()};await fs.writeFile(path.join(fixture,'report.json'),JSON.stringify(report,null,2));await fs.writeFile(path.resolve('../verification/bedrock-skin-pocket-phase1.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
