import {promises as fs} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import type {JavaRuntime} from '../../src/shared/contracts';
export async function probeJava(file:string):Promise<JavaRuntime>{
  if(typeof file!=='string'||!path.isAbsolute(file)||path.basename(file).toLowerCase()!=='java.exe')throw new Error('Choose the Java runtime’s java.exe file.');const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink())throw new Error('Choose a regular Java executable.');
  return new Promise((resolve,reject)=>{const env={...process.env};for(const k of ['JAVA_TOOL_OPTIONS','_JAVA_OPTIONS','JDK_JAVA_OPTIONS','CLASSPATH'])delete env[k];const child=spawn(file,['-XshowSettings:properties','-version'],{shell:false,windowsHide:true,env,stdio:['ignore','pipe','pipe']});let text='';const timer=setTimeout(()=>{child.kill();reject(new Error('Java did not respond within 8 seconds.'));},8000);const collect=(b:Buffer)=>{text+=b.toString();if(text.length>64000){child.kill();reject(new Error('Java returned too much output.'));}};child.stdout.on('data',collect);child.stderr.on('data',collect);child.once('error',e=>{clearTimeout(timer);reject(e);});child.once('close',code=>{clearTimeout(timer);const version=text.match(/(?:java|openjdk) version "([^"]+)"/)?.[1]??text.match(/java.version\s*=\s*(\S+)/)?.[1];const major=version?Number(version.startsWith('1.')?version.split('.')[1]:version.split(/[.+-]/)[0]):0;const arch=text.match(/os.arch\s*=\s*(\S+)/)?.[1];if(code!==0||!Number.isInteger(major)||major<8||!['amd64','x86_64'].includes(arch??'')){reject(new Error('A 64-bit Java 8 or newer runtime is required.'));return;}resolve({path:file,major,version:version!});});});
}
export async function discoverJava(roots:string[]):Promise<JavaRuntime[]>{
  const candidates=new Set<string>();if(process.env.JAVA_HOME)candidates.add(path.join(process.env.JAVA_HOME,'bin','java.exe'));
  for(const item of (process.env.PATH??'').split(path.delimiter))if(item)candidates.add(path.join(item,'java.exe'));
  const bases=[...roots,...[process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean).flatMap(p=>['Eclipse Adoptium','Microsoft','Java','BellSoft','Zulu'].map(n=>path.join(p!,n)))];let visited=0;
  const walk=async(folder:string,depth:number)=>{if(depth>6||visited++>600)return;let rows;try{rows=await fs.readdir(folder,{withFileTypes:true});}catch{return;}if(rows.some(r=>r.isFile()&&r.name==='java.exe'))candidates.add(path.join(folder,'java.exe'));for(const row of rows)if(row.isDirectory()&&!row.isSymbolicLink()&&!['legal','lib','conf','include','man','jmods','src','node_modules'].includes(row.name))await walk(path.join(folder,row.name),depth+1);};
  for(const root of bases)await walk(root,0);const rows:JavaRuntime[]=[];for(const file of [...candidates].slice(0,50)){try{const runtime=await probeJava(file);if(!rows.some(r=>path.resolve(r.path).toLowerCase()===path.resolve(runtime.path).toLowerCase()))rows.push(runtime);}catch{}}
  return rows.sort((a,b)=>b.major-a.major);
}
