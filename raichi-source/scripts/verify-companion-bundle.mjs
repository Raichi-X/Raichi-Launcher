import {openSync,readSync,closeSync,lstatSync,fstatSync,readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export const companionBundlePins=Object.freeze({
  runtime:{tag:'b11981',file:'llama-b11981-bin-win-cpu-x64.zip',bytes:24408914,sha256:'626dd4136947fb9cdf755523fefcad3d414858a4beca06ce424fcd3ee0a948c9'},
  models:[
    {quality:'compact',file:'qwen2.5-0.5b-instruct-q4_k_m.gguf',bytes:491400032,sha256:'74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db',revision:'9217f5db79a29953eb74d5343926648285ec7e67'},
    {quality:'balanced',file:'qwen2.5-1.5b-instruct-q4_k_m.gguf',bytes:1117320736,sha256:'6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e',revision:'91cad51170dc346986eccefdc2dd33a9da36ead9'},
  ],
  licenses:[
    {file:'LICENSE-llama.txt',bytes:1078,sha256:'94f29bbed6a22c35b992c5c6ebf0e7c92f13b836b90f36f461c9cf2f0f1d010d',source:'https://raw.githubusercontent.com/ggml-org/llama.cpp/b11981/LICENSE'},
    {file:'LICENSE-Qwen-Apache-2.0.txt',bytes:11358,sha256:'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30',source:'https://www.apache.org/licenses/LICENSE-2.0.txt'},
  ],
});
const marker='Raichi owned local companion runtime and model cache v1\n';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.nlink===b.nlink;
function directory(file){const stat=lstatSync(file);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('AI bundle contains a linked or invalid directory: '+file);}
function normalFile(file,bytes){const stat=lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.nlink!==1||bytes!==undefined&&stat.size!==bytes)throw Error('AI bundle file is missing, linked, or has an unexpected size: '+file);return stat;}
function hashFile(file,bytes){const before=normalFile(file,bytes),fd=openSync(file,'r'),digest=createHash('sha256'),buffer=Buffer.alloc(1024*1024);let position=0;try{if(!same(before,fstatSync(fd)))throw Error('AI bundle file changed before verification: '+file);while(position<before.size){const wanted=Math.min(buffer.length,before.size-position),read=readSync(fd,buffer,0,wanted,position);if(read!==wanted)throw Error('Incomplete AI bundle file: '+file);digest.update(buffer.subarray(0,read));position+=read;}if(!same(before,fstatSync(fd))||!same(before,lstatSync(file)))throw Error('AI bundle file changed during verification: '+file);return digest.digest('hex');}finally{closeSync(fd);}}
function pinnedFile(folder,pin){const file=path.join(folder,pin.file);if(hashFile(file,pin.bytes)!==pin.sha256)throw Error('AI bundle checksum mismatch: '+pin.file);return file;}
function jsonFile(file,max=100000){const stat=normalFile(file);if(stat.size>max)throw Error('AI bundle metadata is too large: '+file);return JSON.parse(readFileSync(file,'utf8'));}

/** Parse only the checksum-pinned engine archive; extracted receipts are not a trust anchor. */
export function expectedEngineFilesFromArchive(archive){
  const pin=companionBundlePins.runtime;if(hashFile(archive,pin.bytes)!==pin.sha256)throw Error('AI engine archive does not match its pinned official release.');
  const bytes=readFileSync(archive);let end=-1;
  for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(bytes.readUInt32LE(i)===0x06054b50&&i+22+bytes.readUInt16LE(i+20)===bytes.length){end=i;break;}
  if(end<0||bytes.readUInt16LE(end+4)||bytes.readUInt16LE(end+6))throw Error('AI engine archive has an invalid or split ZIP directory.');
  const count=bytes.readUInt16LE(end+10),centralSize=bytes.readUInt32LE(end+12),centralOffset=bytes.readUInt32LE(end+16);
  if(count!==bytes.readUInt16LE(end+8)||count>1000||centralOffset+centralSize!==end)throw Error('AI engine archive exceeds the bounded ZIP format.');
  const expected={},seen=new Set();let cursor=centralOffset,total=0;
  for(let i=0;i<count;i++){
    if(cursor+46>end||bytes.readUInt32LE(cursor)!==0x02014b50)throw Error('Invalid AI engine ZIP entry.');
    const flags=bytes.readUInt16LE(cursor+8),method=bytes.readUInt16LE(cursor+10),compressed=bytes.readUInt32LE(cursor+20),size=bytes.readUInt32LE(cursor+24),nameLength=bytes.readUInt16LE(cursor+28),extraLength=bytes.readUInt16LE(cursor+30),commentLength=bytes.readUInt16LE(cursor+32),attributes=bytes.readUInt32LE(cursor+38),offset=bytes.readUInt32LE(cursor+42);
    if(cursor+46+nameLength+extraLength+commentLength>end||flags&1||![0,8].includes(method)||compressed===0xffffffff||size===0xffffffff||offset===0xffffffff)throw Error('Unsupported AI engine ZIP record.');
    const name=bytes.subarray(cursor+46,cursor+46+nameLength).toString('utf8').replaceAll('\\','/');cursor+=46+nameLength+extraLength+commentLength;
    if(name.endsWith('/'))continue;
    const parts=name.split('/'),leaf=parts.at(-1);
    if(parts.some(p=>!p||p==='.'||p==='..'||/[:\x00-\x1f]/.test(p)||/[. ]$/.test(p))||((attributes>>>16)&0xf000)===0xa000)throw Error('Invalid AI engine archive path.');
    if(!(leaf==='llama-server.exe'||leaf.endsWith('.dll')||/^(LICENSE|COPYING)/i.test(leaf)))continue;
    if(seen.has(name.toLowerCase())||size>80000000||(total+=size)>250000000)throw Error('AI engine archive entries exceed their limits.');seen.add(name.toLowerCase());
    if(offset+30>centralOffset||bytes.readUInt32LE(offset)!==0x04034b50)throw Error('Invalid AI engine local ZIP record.');
    const localNameLength=bytes.readUInt16LE(offset+26),localExtraLength=bytes.readUInt16LE(offset+28),start=offset+30+localNameLength+localExtraLength;
    if(start+compressed>centralOffset||bytes.readUInt16LE(offset+8)!==method||bytes.subarray(offset+30,offset+30+localNameLength).toString('utf8').replaceAll('\\','/')!==name)throw Error('AI engine local and central ZIP records differ.');
    const compressedBytes=bytes.subarray(start,start+compressed),data=method===0?compressedBytes:inflateRawSync(compressedBytes,{maxOutputLength:80000000});
    if(data.length!==size)throw Error('AI engine entry has an unexpected expanded size.');
    expected[name]={sha256:hash(data),bytes:size};
  }
  if(cursor!==end||!Object.hasOwn(expected,'llama-server.exe')&&!Object.keys(expected).some(name=>path.posix.basename(name)==='llama-server.exe'))throw Error('AI engine ZIP directory is incomplete.');
  return expected;
}

export function verifyCompanionBundle(input){
  if(typeof input!=='string'||!path.isAbsolute(input))throw Error('AI bundle must be an absolute folder path.');
  const folder=path.resolve(input);for(let current=folder;;current=path.dirname(current)){directory(current);if(path.dirname(current)===current)break;}
  const markerFile=path.join(folder,'RAICHI_OWNED_COMPANION_MODELS');normalFile(markerFile,Buffer.byteLength(marker));if(readFileSync(markerFile,'utf8')!==marker)throw Error('AI bundle ownership marker is invalid.');
  const receipt=jsonFile(path.join(folder,'installed.json')),pins=companionBundlePins,modelHashes=pins.models.map(model=>model.sha256),selected=pins.models.find(model=>model.sha256===receipt.model);
  if(receipt.schema!==1||receipt.runtime!==pins.runtime.sha256||!selected||receipt.modelRevision!==selected.revision||!Array.isArray(receipt.models)||receipt.models.length!==modelHashes.length||new Set(receipt.models).size!==modelHashes.length||modelHashes.some(value=>!receipt.models.includes(value)))throw Error('AI bundle receipt does not register both pinned models and engine.');
  if(!Array.isArray(receipt.licenses)||receipt.licenses.length!==pins.licenses.length||pins.licenses.some(pin=>!receipt.licenses.some(row=>row.file===pin.file&&row.source===pin.source)))throw Error('AI bundle license attribution is incomplete.');
  const expectedTop=new Set(['RAICHI_OWNED_COMPANION_MODELS','installed.json','engine-'+pins.runtime.tag,pins.runtime.file,...pins.models.map(row=>row.file),...pins.licenses.map(row=>row.file)]);
  if(readdirSync(folder).some(name=>!expectedTop.has(name)))throw Error('AI bundle contains unexpected files or incomplete downloads.');
  for(const pin of pins.licenses)pinnedFile(folder,pin);
  const expected=expectedEngineFilesFromArchive(path.join(folder,pins.runtime.file)),engine=path.join(folder,'engine-'+pins.runtime.tag);directory(engine);
  const engineReceipt=jsonFile(path.join(engine,'files.json'));
  if(Object.keys(engineReceipt).length!==Object.keys(expected).length||Object.entries(expected).some(([name,pin])=>engineReceipt[name]!==pin.sha256))throw Error('Extracted AI engine receipt differs from the pinned ZIP.');
  const found=[];function walk(base,prefix=''){directory(base);for(const entry of readdirSync(base,{withFileTypes:true})){const name=prefix?prefix+'/'+entry.name:entry.name,file=path.join(base,entry.name);if(entry.isDirectory()){walk(file,name);continue;}normalFile(file);found.push(name);}}
  walk(engine);
  if(found.some(name=>name!=='files.json'&&!Object.hasOwn(expected,name)))throw Error('Extracted AI engine contains an unexpected executable or file.');
  for(const [name,pin]of Object.entries(expected)){const file=path.join(engine,...name.split('/'));if(hashFile(file,pin.bytes)!==pin.sha256)throw Error('Extracted AI engine differs from the pinned official ZIP: '+name);}
  for(const pin of pins.models)pinnedFile(folder,pin);
  return {status:'PASS',models:pins.models.map(({quality,bytes,sha256})=>({quality,bytes,sha256})),runtimeTag:pins.runtime.tag,runtimeSha256:pins.runtime.sha256,engineFilesVerified:Object.keys(expected).length,licensesVerified:pins.licenses.length,modelDownloadRequired:false,scope:'Both model and runtime archive bytes match pinned hashes; extracted engine bytes are derived from the pinned ZIP, not trusted from editable receipts. No AI inference is exercised.'};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(verifyCompanionBundle(path.resolve(process.argv[2]??'')),null,2));
