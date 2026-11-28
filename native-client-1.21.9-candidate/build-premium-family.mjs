/** Compile the complete premium source, preserving its module catalog, for an exact neighboring release. */
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {adaptPremiumInputTree} from './compat/pre1219/input-adapter.mjs';
import {adaptPremiumSkinTree} from './compat/pre1219/skin-adapter.mjs';
import {adaptPremiumGuiTree} from './compat/pre1219/gui-adapter.mjs';
import {adaptPremiumRenderTree} from './compat/pre1219/render-adapter.mjs';
const [minecraft,api,loader,gradle,gradleHome,javaHome,output]=process.argv.slice(2);
assert.match(minecraft??'',/^1\.21\.(?:6|7|8)$/);
assert.ok(typeof api==='string'&&api.endsWith('+'+minecraft)&&/^\d+\.\d+\.\d+\+/.test(api));
assert.match(loader??'',/^\d+\.\d+\.\d+$/);
assert.ok([gradle,gradleHome,javaHome,output].every(value=>value&&path.isAbsolute(value)));
const java=path.join(javaHome,'bin','java.exe'),launcher=path.join(gradle,'lib','gradle-gradle-cli-main-9.2.1.jar');
for(const file of [java,launcher])assert.ok((await fs.stat(file)).isFile());
await fs.mkdir(output);
const project=path.join(output,'source');await fs.mkdir(project);
for(const file of ['build.gradle','settings.gradle','gradle.properties'])await fs.copyFile(path.join(import.meta.dirname,file),path.join(project,file));
for(const folder of ['src','tools'])await fs.cp(path.join(import.meta.dirname,folder),path.join(project,folder),{recursive:true,force:false,errorOnExist:true});
const adapted=await adaptPremiumInputTree(project);
await fs.writeFile(path.join(output,'input-adapter-report.json'),JSON.stringify({minecraft,changed:adapted},null,2));
const skinAdapted=await adaptPremiumSkinTree(project);
await fs.writeFile(path.join(output,'skin-adapter-report.json'),JSON.stringify({minecraft,changed:skinAdapted},null,2));
const guiAdapted=await adaptPremiumGuiTree(project,minecraft);
await fs.writeFile(path.join(output,'gui-adapter-report.json'),JSON.stringify({minecraft,changed:guiAdapted},null,2));
const renderAdapted=await adaptPremiumRenderTree(project);
await fs.writeFile(path.join(output,'render-adapter-report.json'),JSON.stringify({minecraft,changed:renderAdapted},null,2));
const temp=path.join(output,'temp');await fs.mkdir(temp);
const env={...process.env,JAVA_HOME:javaHome,GRADLE_USER_HOME:gradleHome,TEMP:temp,TMP:temp};
try{
  const result=await promisify(execFile)(java,['-Xmx160m','-XX:ActiveProcessorCount=2','-jar',launcher,'--no-daemon','--console=plain','--max-workers=1','--project-cache-dir',path.join(output,'project-cache'),'-Dorg.gradle.jvmargs=-Xmx512m -XX:ActiveProcessorCount=2 -XX:CICompilerCount=2 -XX:+UseSerialGC','-Pminecraft_version='+minecraft,'-Pfabric_version='+api,'-Ploader_version='+loader,'-Pmod_version=0.7.0-premium-preview.18-mc'+minecraft,'remapJar'],{cwd:project,env,windowsHide:true,timeout:600000,maxBuffer:8*1024*1024});
  await fs.writeFile(path.join(output,'gradle.log'),result.stdout+'\n'+result.stderr);
}catch(error){await fs.writeFile(path.join(output,'gradle.log'),[error.stdout,error.stderr,error.message].filter(Boolean).join('\n'));throw error;}
const libs=path.join(project,'build','libs'),files=(await fs.readdir(libs)).filter(name=>name.endsWith('.jar')&&!/-dev\.jar$|-sources\.jar$/.test(name));
assert.equal(files.length,1,'Expected one remapped full client artifact.');
// Audit the compiled mixins against the exact mapped game before exposing an
// artifact to the gameplay queue. This catches API breaks compilation misses.
const mappedRoot=path.join(gradleHome,'caches','fabric-loom','minecraftMaven','net','minecraft','minecraft-merged');
const matching=(await fs.readdir(mappedRoot,{withFileTypes:true})).filter(row=>row.isDirectory()&&row.name.startsWith(minecraft+'-loom.mappings.'));
assert.equal(matching.length,1,'Expected one exact mapped game for the Mixin audit.');
const mappedGame=path.join(mappedRoot,matching[0].name,'minecraft-merged-'+matching[0].name+'.jar');
const devRoot=path.join(project,'build','devlibs'),devJars=(await fs.readdir(devRoot)).filter(name=>name.endsWith('-dev.jar'));
assert.equal(devJars.length,1,'Expected one compiled development JAR.');
const gradleLib=path.join(gradle,'lib'),asmJars=(await fs.readdir(gradleLib)).filter(name=>/^asm-(?:tree-)?\d[\d.]*\.jar$/.test(name));
assert.equal(asmJars.length,2,'Gradle must provide ASM and ASM Tree for the Mixin audit.');
const audit=async(game,artifact,report)=>{
  try{
    const result=await promisify(execFile)(java,['-Xmx180m','-cp',asmJars.map(name=>path.join(gradleLib,name)).join(path.delimiter),path.join(project,'tools','Pre1219MixinAudit.java'),game,artifact],{cwd:project,env,windowsHide:true,timeout:60000,maxBuffer:2*1024*1024});
    await fs.writeFile(path.join(output,report),result.stdout+'\n'+result.stderr);
  }catch(error){await fs.writeFile(path.join(output,report),[error.stdout,error.stderr,error.message].filter(Boolean).join('\n'));throw Error('Static Mixin compatibility review found issues; the artifact was not exported.');}
};
await audit(mappedGame,path.join(devRoot,devJars[0]),'static-mixin-audit.txt');
const intermediaryGame=path.join(path.dirname(mappedRoot),'minecraft-merged-intermediary',matching[0].name,'minecraft-merged-intermediary-'+matching[0].name+'.jar');
await audit(intermediaryGame,path.join(libs,files[0]),'static-intermediary-mixin-audit.txt');
await fs.copyFile(path.join(libs,files[0]),path.join(output,`raichi-client-${minecraft}.jar`));
console.log(JSON.stringify({minecraft,api,loader,status:'compiled-premium-needs-gameplay-verification'}));
