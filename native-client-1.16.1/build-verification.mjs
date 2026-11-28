/** Pair an immutable exact legacy candidate with a disposable-only verifier JAR. */
import assert from 'node:assert/strict';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
const [minecraft,yarn,loader,gradle,gradleHome,javaHome,output,candidate,clientVersion]=process.argv.slice(2);
assert.match(minecraft??'',/^1\.16(?:\.[1-5])?$/);
assert.match(yarn??'',/^1\.16(?:\.[1-5])?\+build\.\d+$/);
assert.ok(yarn.startsWith(minecraft+'+build.'));
assert.match(loader??'',/^\d+\.\d+\.\d+$/);
assert.match(clientVersion??'',/^0\.1\.0-legacy\.1(?:-mc1\.16(?:\.[1-5])?)?$/);
assert.ok([gradle,gradleHome,javaHome,output,candidate].every(value=>value&&path.isAbsolute(value)));
const java=path.join(javaHome,'bin','java.exe'),launcher=path.join(gradle,'lib','gradle-gradle-cli-main-9.2.1.jar');
for(const file of [java,launcher,candidate])assert.ok((await fs.stat(file)).isFile());
await fs.mkdir(output);
const project=path.join(output,'verifier-source'),temp=path.join(output,'temp');await fs.mkdir(project);await fs.mkdir(temp);
for(const file of ['build.gradle','settings.gradle','gradle.properties'])await fs.copyFile(path.join(import.meta.dirname,file),path.join(project,file));
await fs.cp(path.join(import.meta.dirname,'verification/src'),path.join(project,'src'),{recursive:true,force:false,errorOnExist:true});
const env={...process.env,JAVA_HOME:javaHome,GRADLE_USER_HOME:gradleHome,TEMP:temp,TMP:temp};
const run=promisify(execFile);
try{
  const result=await run(java,['-Xmx192m','-XX:ActiveProcessorCount=2','-jar',launcher,'--no-daemon','--console=plain','--max-workers=1','--project-cache-dir',path.join(output,'project-cache'),'-Dorg.gradle.jvmargs=-Xmx512m -XX:ActiveProcessorCount=2 -XX:CICompilerCount=2 -XX:+UseSerialGC','-Pminecraft_version='+minecraft,'-Pyarn_mappings='+yarn,'-Ploader_version='+loader,'-Pmod_version=1.0.0','-Pverification_client_version='+clientVersion,'remapJar'],{cwd:project,env,windowsHide:true,timeout:300000,maxBuffer:4*1024*1024});
  await fs.writeFile(path.join(output,'gradle.log'),result.stdout+'\n'+result.stderr);
}catch(error){await fs.writeFile(path.join(output,'gradle.log'),[error.stdout,error.stderr,error.message].filter(Boolean).join('\n'));throw error;}
const libs=path.join(project,'build','libs'),jars=(await fs.readdir(libs)).filter(file=>/^raichi-verification-.*\.jar$/.test(file)&&!/-dev\.jar$|-sources\.jar$/.test(file));
assert.equal(jars.length,1,'Expected one remapped verification JAR');
const artifact=path.join(output,`raichi-client-${minecraft}.jar`),verifier=path.join(output,'verification.jar');
await fs.copyFile(candidate,artifact);await fs.copyFile(path.join(libs,jars[0]),verifier);
const hash=async name=>createHash('sha256').update(await fs.readFile(name)).digest('hex');
const result={status:'compiled-verifier-needs-gameplay',minecraft,clientVersion,artifact,sha256:await hash(artifact),verifier,verifierSha256:await hash(verifier)};
await fs.writeFile(path.join(output,'verification-build.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
