import {createHash,randomUUID} from 'node:crypto';
import {createWriteStream,promises as fs} from 'node:fs';
import path from 'node:path';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {hashFile,type Fetcher} from './game/files';

// Asset sizes and digests from the maintainer's GitHub release metadata.
export const toolscreenRelease={
  version:'1.5.2',
  url:'https://github.com/jojoe77777/Toolscreen/releases/tag/v1.5.2',
  assets:{
    '.exe':{bytes:33032032,sha256:'488c93ab87b7c2809cb9d631951e61b55218852928b3c538498d3b1aa5823005'},
    '.jar':{bytes:16575341,sha256:'8d279168e5a7daaa3beb21b1ea1adbb7f0552ceacbdfa45ba778cc9a96298295'},
  },
} as const;

export type ToolscreenAssetKind=keyof typeof toolscreenRelease.assets;

/** Download the official asset and publish it only after verifying its bytes. */
export async function downloadToolscreenInstaller(destination:string,kind:ToolscreenAssetKind,fetcher:Fetcher){
  const asset=toolscreenRelease.assets[kind];
  if(!asset||path.extname(destination).toLowerCase()!==kind)throw Error('Choose the matching Toolscreen installer file type.');
  const filename=`Toolscreen-${toolscreenRelease.version}-double-click-me${kind}`;
  const releasePath=`https://github.com/jojoe77777/Toolscreen/releases/download/v${toolscreenRelease.version}/${filename}`;
  const signal=AbortSignal.timeout(120000);
  const response=await fetcher(releasePath,{signal,redirect:'follow'});
  const final=new URL(response.url||releasePath);
  const officialHosts=['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'];
  if(final.protocol!=='https:'||!officialHosts.includes(final.hostname)||!response.ok||!response.body){
    await response.body?.cancel().catch(()=>{});
    throw Error('The official Toolscreen download did not open. Try again from its release page.');
  }
  const temp=path.join(path.dirname(destination),'.raichi-toolscreen-'+randomUUID()+'.download');
  const digest=createHash('sha256');
  let received=0;
  const measure=new Transform({transform(chunk:Buffer,_encoding,done){
    received+=chunk.length;
    if(received>asset.bytes){done(Error('The Toolscreen download exceeded its published size.'));return;}
    digest.update(chunk);
    done(null,chunk);
  }});
  try{
    await pipeline(Readable.from(response.body),measure,createWriteStream(temp,{flags:'wx'}),{signal});
    const sha256=digest.digest('hex');
    if(received!==asset.bytes||sha256!==asset.sha256)throw Error('The Toolscreen download failed verification.');
    await fs.link(temp,destination).catch((error:NodeJS.ErrnoException)=>{
      if(error.code==='EEXIST')throw Error('A file with that name already exists. Choose a different name to keep it.');
      throw error;
    });
    return {version:toolscreenRelease.version,fileName:path.basename(destination),sha256};
  }finally{await fs.unlink(temp).catch(()=>{});}
}

export async function verifyToolscreenInstaller(file:string){
  const extension=path.extname(file).toLowerCase();
  const asset=toolscreenRelease.assets[extension as keyof typeof toolscreenRelease.assets];
  if(!asset)throw Error('Choose a Toolscreen 1.5.2 installer (.exe or .jar).');
  const before=await fs.lstat(file,{bigint:true});
  if(!before.isFile()||before.isSymbolicLink()||before.size!==BigInt(asset.bytes))throw Error('This file does not match the published Toolscreen 1.5.2 installer size.');
  const sha256=await hashFile(file,'sha256',AbortSignal.timeout(10000));
  const after=await fs.lstat(file,{bigint:true});
  if(after.dev!==before.dev||after.ino!==before.ino||after.size!==before.size||after.mtimeNs!==before.mtimeNs||sha256!==asset.sha256)throw Error('This file does not match the official Toolscreen 1.5.2 download.');
  return{version:toolscreenRelease.version,fileName:path.basename(file),sha256};
}
