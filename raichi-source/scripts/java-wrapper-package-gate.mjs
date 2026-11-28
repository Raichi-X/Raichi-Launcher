import path from 'node:path';
import {promises as fs,createReadStream} from 'node:fs';
import {createHash} from 'node:crypto';

const digest=async file=>{const hash=createHash('sha256');for await(const bytes of createReadStream(file))hash.update(bytes);return hash.digest('hex');};
const equalPath=(a,b)=>typeof a==='string'&&typeof b==='string'&&path.resolve(a).toLowerCase()===path.resolve(b).toLowerCase();
const within=(root,file)=>{const relative=path.relative(path.resolve(root),path.resolve(file));return relative&&!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative);};

/** A source Electron run cannot accept the packaged executable's Node fuse. */
export async function verifyPackagedWrapperProof(report,binary,archive){
 if(!report||report.status!=='PASS'||report.checks!==1||report.code!==0||report.survived!==true)throw Error('The packaged wrapper parent-exit check did not PASS.');
 if(!equalPath(report.host,binary))throw Error('The wrapper proof belongs to a different executable.');
 if(report.hostSha256!==await digest(binary)||report.appArchiveSha256!==await digest(archive))throw Error('The wrapper proof differs from this executable or app archive.');
 if(typeof report.fixture!=='string'||!path.isAbsolute(report.fixture)||!report.isolated||!['RAICHI_PREVIEW_DATA','APPDATA','LOCALAPPDATA'].every(key=>typeof report.isolated[key]==='string'&&within(report.fixture,report.isolated[key])))throw Error('The wrapper proof must isolate all launcher data paths.');
 const match=/^\{"javaPid":(\d+),"brokerPid":(\d+)\}\s*$/m.exec(report.output??'');
 if(!match||Number(match[1])<1||Number(match[2])<1||match[1]===match[2])throw Error('The wrapper proof lacks distinct tracked Java and broker processes.');
 const marker=path.join(report.fixture,'survived.txt');
 if(await fs.readFile(marker,'utf8')!=='survived')throw Error('The wrapped Java completion marker is missing.');
 return{status:'PASS',hostSha256:report.hostSha256,appArchiveSha256:report.appArchiveSha256,javaPid:Number(match[1]),brokerPid:Number(match[2])};
}
