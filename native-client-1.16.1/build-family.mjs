/** Build a new exact 1.16-series candidate in a disposable project. Never install it. */
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';

const [minecraft,yarn,loader,gradle,gradleHome,javaHome,output]=process.argv.slice(2);
assert.match(minecraft??'',/^1\.16(?:\.[1-5])?$/);
assert.match(yarn??'',/^1\.16(?:\.[1-5])?\+build\.\d+$/);
assert.ok(yarn.startsWith(minecraft+'+build.'));
assert.match(loader??'',/^\d+\.\d+\.\d+$/);
assert.ok([gradle,gradleHome,javaHome,output].every(value=>value&&path.isAbsolute(value)));
const java=path.join(javaHome,'bin','java.exe'),launcher=path.join(gradle,'lib','gradle-gradle-cli-main-9.2.1.jar');
for(const file of [java,launcher])assert.ok((await fs.stat(file)).isFile());
await fs.mkdir(output);
const project=path.join(output,'source');await fs.mkdir(project);
const base=import.meta.dirname;
for(const file of ['build.gradle','settings.gradle','gradle.properties'])await fs.copyFile(path.join(base,file),path.join(project,file));
await fs.cp(path.join(base,'src'),path.join(project,'src'),{recursive:true,errorOnExist:true,force:false});
const version=`0.1.0-legacy.1-mc${minecraft}`;
const temp=path.join(output,'temp');await fs.mkdir(temp);
const env={...process.env,JAVA_HOME:javaHome,GRADLE_USER_HOME:gradleHome,TEMP:temp,TMP:temp};
const run=promisify(execFile);
try{
  const result=await run(java,['-Xmx192m','-XX:ActiveProcessorCount=2','-jar',launcher,'--no-daemon','--console=plain','--max-workers=1','--project-cache-dir',path.join(output,'project-cache'),'-Dorg.gradle.jvmargs=-Xmx512m -XX:ActiveProcessorCount=2 -XX:CICompilerCount=2 -XX:+UseSerialGC','-Pminecraft_version='+minecraft,'-Pyarn_mappings='+yarn,'-Ploader_version='+loader,'-Pmod_version='+version,'remapJar'],{cwd:project,env,windowsHide:true,timeout:480000,maxBuffer:4*1024*1024});
  await fs.writeFile(path.join(output,'gradle.log'),result.stdout+'\n'+result.stderr);
}catch(error){await fs.writeFile(path.join(output,'gradle.log'),[error.stdout,error.stderr,error.message].filter(Boolean).join('\n'));throw error;}
const libs=path.join(project,'build','libs'),files=(await fs.readdir(libs)).filter(name=>name.endsWith('.jar')&&!/-dev\.jar$|-sources\.jar$/.test(name));
assert.equal(files.length,1,'Expected exactly one remapped production JAR');
const destination=path.join(output,`raichi-client-${minecraft}.jar`);await fs.copyFile(path.join(libs,files[0]),destination);
console.log(JSON.stringify({minecraft,yarn,loader,candidate:destination,sha256:createHash('sha256').update(await fs.readFile(destination)).digest('hex'),status:'needs-gameplay-test'},null,2));
