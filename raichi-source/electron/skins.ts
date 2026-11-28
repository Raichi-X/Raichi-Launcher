import { constants, promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID,createHash } from 'node:crypto';
import { safeStorage } from 'electron';
import { deflateSync, inflateSync } from 'node:zlib';
import type { OnlineSkin, Skin, AppliedSkinSnapshot, Profile } from '../src/shared/contracts';
import { safeDirectory } from './game/files';
import {createBedrockSkinPack} from './bedrock-skin-pack';
import {appliedSkinBinding} from '../src/shared/applied-skin';
import {withLocalSkinCommit,readCommittedSkinFiles,writeAppearanceFile,afterLocalSkinCommit} from './local-skin-state';
interface StoredSkin extends Omit<Skin,'preview'> { file: string }
type SkinNetworkResult = { skinNetworkStatus: 'published'|'removed'|'not-configured'|'failed'; skinNetworkMessage: string };

function skinNetworkAddress(value:string) {
  if (!value.trim()) return '';
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || url.port) {
    throw new Error('The Raichi skin network must use a configured HTTPS origin.');
  }
  return url.origin;
}

type DecodedPng={width:number;height:number;pixels:Buffer};
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);
const paeth=(a:number,b:number,c:number)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
function decodeSkinPng(data:Buffer):DecodedPng {
  if(data.length<33||!data.subarray(0,8).equals(pngSignature))throw new Error('The file is not a valid PNG.');
  let width=0,height=0,bitDepth=0,colorType=-1,interlace=0,palette:Buffer|undefined,transparency:Buffer|undefined,ended=false;
  const imageData:Buffer[]=[];
  for(let offset=8;offset+12<=data.length;){
    const length=data.readUInt32BE(offset);if(length>2_000_000||offset+12+length>data.length)throw new Error('The PNG contains an invalid chunk.');
    const kind=data.toString('ascii',offset+4,offset+8),chunk=data.subarray(offset+8,offset+8+length);
    if(kind==='IHDR'){if(length!==13)throw new Error('The PNG header is invalid.');width=chunk.readUInt32BE(0);height=chunk.readUInt32BE(4);bitDepth=chunk[8];colorType=chunk[9];if(chunk[10]!==0||chunk[11]!==0)throw new Error('The PNG uses unsupported compression.');interlace=chunk[12];}
    else if(kind==='PLTE')palette=Buffer.from(chunk);
    else if(kind==='tRNS')transparency=Buffer.from(chunk);
    else if(kind==='IDAT')imageData.push(Buffer.from(chunk));
    else if(kind==='IEND'){ended=true;break;}
    offset+=12+length;
  }
  if(!ended||width!==64||![32,64].includes(height)||bitDepth!==8||interlace!==0)throw new Error('Use a non-interlaced 64×64 or legacy 64×32 PNG skin.');
  const channels=({0:1,2:3,3:1,4:2,6:4} as Record<number,number>)[colorType];if(!channels||!imageData.length)throw new Error('The PNG color format is not supported.');
  const rowBytes=width*channels,expected=(rowBytes+1)*height;
  const raw=inflateSync(Buffer.concat(imageData),{maxOutputLength:expected+1});if(raw.length!==expected)throw new Error('The PNG pixel data is incomplete.');
  const decoded=Buffer.alloc(rowBytes*height);
  for(let y=0;y<height;y++){
    const filter=raw[y*(rowBytes+1)],scan=raw.subarray(y*(rowBytes+1)+1,(y+1)*(rowBytes+1));if(filter>4)throw new Error('The PNG uses an unknown row filter.');
    const row=decoded.subarray(y*rowBytes,(y+1)*rowBytes),previous=y?decoded.subarray((y-1)*rowBytes,y*rowBytes):undefined;
    for(let i=0;i<rowBytes;i++){const left=i>=channels?row[i-channels]:0,up=previous?.[i]??0,upperLeft=previous&&i>=channels?previous[i-channels]:0;const predictor=filter===1?left:filter===2?up:filter===3?Math.floor((left+up)/2):filter===4?paeth(left,up,upperLeft):0;row[i]=(scan[i]+predictor)&255;}
  }
  const pixels=Buffer.alloc(width*height*4);
  for(let i=0,p=0;i<width*height;i++,p+=channels){const out=i*4;
    if(colorType===6){decoded.copy(pixels,out,p,p+4);}
    else if(colorType===2){pixels[out]=decoded[p];pixels[out+1]=decoded[p+1];pixels[out+2]=decoded[p+2];pixels[out+3]=transparency?.length===6&&decoded[p]===transparency.readUInt16BE(0)&&decoded[p+1]===transparency.readUInt16BE(2)&&decoded[p+2]===transparency.readUInt16BE(4)?0:255;}
    else if(colorType===0){pixels[out]=pixels[out+1]=pixels[out+2]=decoded[p];pixels[out+3]=transparency?.length===2&&decoded[p]===transparency.readUInt16BE(0)?0:255;}
    else if(colorType===4){pixels[out]=pixels[out+1]=pixels[out+2]=decoded[p];pixels[out+3]=decoded[p+1];}
    else {const index=decoded[p],paletteOffset=index*3;if(!palette||paletteOffset+2>=palette.length)throw new Error('The PNG palette is invalid.');pixels[out]=palette[paletteOffset];pixels[out+1]=palette[paletteOffset+1];pixels[out+2]=palette[paletteOffset+2];pixels[out+3]=transparency&&index<transparency.length?transparency[index]:255;}
  }
  return {width,height,pixels};
}
let crcTable:Uint32Array|undefined;
function pngCrc(data:Buffer){if(!crcTable){crcTable=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;crcTable[n]=c>>>0;}}let crc=0xffffffff;for(const byte of data)crc=crcTable[(crc^byte)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
function pngChunk(kind:string,body:Buffer){const type=Buffer.from(kind,'ascii'),chunk=Buffer.alloc(12+body.length);chunk.writeUInt32BE(body.length,0);type.copy(chunk,4);body.copy(chunk,8);chunk.writeUInt32BE(pngCrc(Buffer.concat([type,body])),8+body.length);return chunk;}
function encodeRgbaPng(pixels:Buffer){const header=Buffer.alloc(13);header.writeUInt32BE(64,0);header.writeUInt32BE(64,4);header[8]=8;header[9]=6;const raw=Buffer.alloc((64*4+1)*64);for(let y=0;y<64;y++){const row=y*(64*4+1);raw[row]=0;pixels.copy(raw,row+1,y*64*4,(y+1)*64*4);}return Buffer.concat([pngSignature,pngChunk('IHDR',header),pngChunk('IDAT',deflateSync(raw)),pngChunk('IEND',Buffer.alloc(0))]);}
function copyFace(source:Buffer,destination:Buffer,sourceRect:[number,number,number,number],destinationRect:[number,number,number,number]){const [sx,sy,sw,sh]=sourceRect,[dx,dy,dw,dh]=destinationRect;if(sw!==dw||sh!==dh)return;for(let y=0;y<sh;y++)for(let x=0;x<sw;x++){const from=((sy+y)*64+sx+x)*4,to=((dy+y)*64+dx+(sw-1-x))*4;source.copy(destination,to,from,from+4);}}
function normalizeSkinPng(data:Buffer){const image=decodeSkinPng(data);if(image.height===64)return data;const output=Buffer.alloc(64*64*4);image.pixels.copy(output,0,0,64*32*4);
  // Build left-limb base UV faces by mirroring each right-limb face into its
  // modern atlas location. New overlay areas intentionally stay transparent.
  const limb=(arm:boolean)=>{const sx=arm?40:0,tx=arm?32:16,srcTop=arm?44:4,dstTop=arm?36:20;
    copyFace(image.pixels,output,[srcTop,16,4,4],[dstTop,48,4,4]);copyFace(image.pixels,output,[srcTop+4,16,4,4],[dstTop+4,48,4,4]);
    copyFace(image.pixels,output,[sx+8,20,4,12],[tx,52,4,12]);copyFace(image.pixels,output,[sx+4,20,4,12],[tx+4,52,4,12]);
    copyFace(image.pixels,output,[sx,20,4,12],[tx+8,52,4,12]);copyFace(image.pixels,output,[sx+12,20,4,12],[tx+12,52,4,12]);
  };limb(false);limb(true);return encodeRgbaPng(output);}
/** Validated local bytes shared by the saved-look workflow; never performs a network request. */
export function localSkinSnapshot(png:Buffer,model:'classic'|'slim'){
  if(!Buffer.isBuffer(png)||png.length>2_000_000||!['classic','slim'].includes(model))throw new Error('Choose a valid saved Minecraft skin.');
  return {png:Buffer.from(normalizeSkinPng(png)),model};
}
export class SkinsService {
  private rows:StoredSkin[]|undefined;
  private serial:Promise<unknown>=Promise.resolve();
  private networkWrites:Promise<unknown>=Promise.resolve();
  private grants=new Map<string,{file:string;token:string}>();
  private onlineMetadata=new Map<string,{value:any;expires:number}>();
  private skinNetworkTokens:Record<string,string>|undefined;
  constructor(readonly directory:string,readonly local:string,readonly media:Map<string,string>,private fetcher:(url:string,init?:RequestInit)=>Promise<Response>=fetch,private committed:()=>void=()=>{}){}
  private file(){return path.join(this.directory,'skins-v1.json');}
  async initialize(){
    if(this.rows)return;
    try{this.rows=JSON.parse(await fs.readFile(this.file(),'utf8'));return;}catch(error:any){if(error.code!=='ENOENT')throw new Error('The skin library could not be read. Its original file has been preserved.');}
    let original:any[]=[];try{original=JSON.parse(await fs.readFile(path.join(this.local,'RaichiLauncher','data','skins.json'),'utf8'));}catch(error:any){if(error.code!=='ENOENT')throw new Error('The existing skin library could not be read.');}
    const get=(o:any,key:string)=>o[key]??o[key[0].toLowerCase()+key.slice(1)];
    this.rows=original.map(o=>{const filename=path.basename(String(get(o,'FileName')??''));return {id:String(get(o,'Id')),name:String(get(o,'Name')??'Imported skin'),model:get(o,'Model')===1||get(o,'Model')==='Slim'?'slim':'classic',favorite:!!get(o,'IsFavorite'),source:'Existing library',file:path.join(this.local,'RaichiLauncher','skins',filename)} as StoredSkin;});
    await this.persist();
  }
  private async persist(rows=this.rows){await fs.mkdir(this.directory,{recursive:true});const temp=path.join(this.directory,`skins-${randomUUID()}.tmp`);await fs.writeFile(temp,JSON.stringify(rows,null,2),{flag:'wx'});await fs.rename(temp,this.file());}
  private skinTokenFile(){return path.join(this.directory,'skin-network-tokens-v1.bin');}
  private async readSkinNetworkTokens():Promise<Record<string,string>>{
    if(this.skinNetworkTokens)return this.skinNetworkTokens;
    if(!safeStorage.isEncryptionAvailable())throw new Error('Windows secure storage is unavailable; the skin-network token was not saved.');
    try{
      const file=this.skinTokenFile(),info=await fs.lstat(file);
      if(!info.isFile()||info.isSymbolicLink()||info.size>256_000)throw new Error('The encrypted skin-network token file is invalid.');
      const value=JSON.parse(safeStorage.decryptString(await fs.readFile(file)));
      if(value?.schema!==1||!value.tokens||typeof value.tokens!=='object'||Array.isArray(value.tokens))throw new Error('The encrypted skin-network token file is invalid.');
      const decoded:Record<string,string>={};for(const [key,token] of Object.entries(value.tokens) as [string,unknown][])if(typeof token==='string'&&token.length<=256)decoded[key]=token;this.skinNetworkTokens=decoded;
    }catch(error:any){if(error?.code==='ENOENT')this.skinNetworkTokens={};else throw error;}
    return this.skinNetworkTokens!;
  }
  private async saveSkinNetworkTokens(tokens:Record<string,string>){
    if(!safeStorage.isEncryptionAvailable())throw new Error('Windows secure storage is unavailable; the skin-network token was not saved.');
    await fs.mkdir(this.directory,{recursive:true});const file=this.skinTokenFile(),temp=path.join(this.directory,`skin-network-tokens-${randomUUID()}.tmp`);
    try{await fs.writeFile(temp,safeStorage.encryptString(JSON.stringify({schema:1,tokens})),{flag:'wx',mode:0o600});await fs.rename(temp,file);this.skinNetworkTokens=tokens;}
    finally{await fs.rm(temp,{force:true});}
  }
  private async skinNetworkToken(origin:string,username:string){
    const tokens=await this.readSkinNetworkTokens(),key=`${origin.toLowerCase()}|${username.toLowerCase()}`;
    if(tokens[key])return tokens[key];
    const response=await this.fetcher(`${origin}/v1/link/claim`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded','Accept':'application/json','User-Agent':'Raichi/2.0.0-preview.29'},body:new URLSearchParams({username}).toString(),redirect:'error',signal:AbortSignal.timeout(12000)});
    const raw=await response.text();if(raw.length>16_384)throw new Error('The skin network returned an oversized response.');
    let value:any;try{value=JSON.parse(raw);}catch{throw new Error('The skin network returned an unreadable response.');}
    if(response.status===409)throw new Error('This offline username is already linked to another skin-network key. Use the original Raichi installation or ask the service owner to recover the name.');
    if(!response.ok||typeof value?.token!=='string'||value.token.length<32||value.token.length>256)throw new Error(`Skin-network name linking failed (${response.status}).`);
    const next={...tokens,[key]:value.token};await this.saveSkinNetworkTokens(next);return value.token;
  }
  private async publishSkin(origin:string,username:string,png:Buffer,model:'classic'|'slim'){
    const token=await this.skinNetworkToken(origin,username);
    const response=await this.fetcher(`${origin}/v1/activate/global`,{method:'POST',headers:{'Authorization':`Bearer ${token}`,'X-Raichi-Username':username,'X-Raichi-Model':model,'Content-Type':'image/png','Accept':'application/json','User-Agent':'Raichi/2.0.0-preview.29'},body:png as unknown as BodyInit,redirect:'error',signal:AbortSignal.timeout(15000)});
    if(response.status===401)throw new Error('The skin-network key was rejected. Re-link this offline name before publishing again.');
    if(!response.ok)throw new Error(`Skin-network publish failed (${response.status}).`);
  }
  private async unpublishSkin(origin:string,username:string){
    const tokens=await this.readSkinNetworkTokens(),token=tokens[`${origin.toLowerCase()}|${username.toLowerCase()}`];
    if(!token)return;
    const response=await this.fetcher(`${origin}/v1/activate/global`,{method:'DELETE',headers:{'Authorization':`Bearer ${token}`,'X-Raichi-Username':username,'Accept':'application/json','User-Agent':'Raichi/2.0.0-preview.29'},redirect:'error',signal:AbortSignal.timeout(12000)});
    if(response.status===401)throw new Error(`The saved skin-network key for ${username} was rejected.`);
    if(!response.ok)throw new Error(`Skin-network removal failed (${response.status}).`);
  }
  private updatePublishedSkins(origin:string,names:string[],skin?:{png:Buffer;model:'classic'|'slim'}):Promise<SkinNetworkResult>{
    const operation=this.networkWrites.then(async ():Promise<SkinNetworkResult>=>{
      if(!origin)return {skinNetworkStatus:'not-configured',skinNetworkMessage:'Set up or connect to a shared Raichi skin network first.'};
      const validNames=[...new Set(names.map(value=>value.trim()).filter(value=>/^[A-Za-z0-9_]{3,16}$/.test(value)))];
      if(!validNames.length)return {skinNetworkStatus:'failed',skinNetworkMessage:'Set a valid local player name before sharing a skin.'};
      let completed=0;
      const failures:string[]=[];
      for(const name of validNames){
        try{
          if(skin)await this.publishSkin(origin,name,skin.png,skin.model);
          else await this.unpublishSkin(origin,name);
          completed++;
        }catch(error){failures.push(`${name}: ${error instanceof Error?error.message:'The shared skin could not be updated.'}`);}
      }
      if(failures.length)return {skinNetworkStatus:'failed',skinNetworkMessage:[completed?`${completed} player name${completed===1?'':'s'} updated.`:'',...failures].filter(Boolean).join(' ')};
      return skin
        ? {skinNetworkStatus:'published',skinNetworkMessage:`Published for ${validNames.join(', ')}. Players connected to this network can see the shared skin.`}
        : {skinNetworkStatus:'removed',skinNetworkMessage:`Cleared the shared skin for ${validNames.join(', ')}.`};
    });
    this.networkWrites=operation.catch(()=>{});
    return operation;
  }
  async shareSkin(origin:string,names:string[],skinId:string|null){
    const address=skinNetworkAddress(origin);
    if(!address)return this.updatePublishedSkins(address,names);
    return this.updatePublishedSkins(address,names,skinId===null?undefined:await this.readSnapshot(skinId));
  }
  private async writeSkinLoaderExtraList(gameDirectory:string,origin:string){
    if(!origin)return;
    const directory=await safeDirectory(path.join(path.resolve(gameDirectory),'CustomSkinLoader','ExtraList'));
    const file=path.join(directory,'RaichiSkinNetwork.json');
    try{const info=await fs.lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.size>16_384)throw new Error('The existing Raichi CustomSkinLoader entry is not a regular file.');
      let previous:any;try{previous=JSON.parse(await fs.readFile(file,'utf8'));}catch{throw new Error('The existing Raichi CustomSkinLoader entry is not valid JSON; it was left unchanged.');}
      if(previous?.name!=='Raichi Skin Network'||previous?.type!=='CustomSkinAPI')throw new Error('A different file already uses the Raichi CustomSkinLoader entry name; it was left unchanged.');
    }catch(error:any){if(error?.code!=='ENOENT')throw error;}
    const temp=path.join(directory,`RaichiSkinNetwork-${randomUUID()}.tmp`);
    try{await fs.writeFile(temp,JSON.stringify({name:'Raichi Skin Network',type:'CustomSkinAPI',root:`${origin}/csl/global/`},null,2),{flag:'wx'});await fs.rename(temp,file);}
    finally{await fs.rm(temp,{force:true});}
  }
  private expose(row:StoredSkin):Skin {let grant=this.grants.get(row.id);if(!grant||grant.file!==row.file){grant={file:row.file,token:randomUUID()};this.grants.set(row.id,grant);}this.media.set(grant.token,row.file);const {file,...skin}=row;return {...skin,preview:`raichi://media/${grant.token}`};}
  private async craftdexJson(url:string,maxBytes=3_000_000){
    let response:Response;try{response=await this.fetcher(url,{headers:{'User-Agent':'Raichi/2.0.0-preview.29','Accept':'application/json'},signal:AbortSignal.timeout(12000)});}catch(error){const reason=error instanceof Error?error.message:'Network request failed.';throw new Error(`Could not reach the online skin catalog. Check your connection and try again. (${reason})`);}
    if(!response.ok)throw new Error(response.status===404?'No online skins matched that search.':`The skin catalog returned ${response.status}.`);
    const raw=await response.text();if(raw.length>maxBytes)throw new Error('The online skin catalog response was unexpectedly large.');try{return JSON.parse(raw);}catch{throw new Error('The online skin catalog returned unreadable data.');}
  }
  private async craftdexSkin(id:string){
    if(!/^[a-f\d-]{36}$/i.test(id))throw new Error('Choose a valid catalog skin.');
    const cached=this.onlineMetadata.get(id);if(cached&&cached.expires>Date.now())return cached.value;
    const value=await this.craftdexJson(`https://craftdex.net/skins/${encodeURIComponent(id)}.json`,256_000);
    if(value?.id!==id||typeof value.texture!=='string'||value.texture.length>64_000)throw new Error('That catalog item does not contain a supported Minecraft skin.');
    this.onlineMetadata.set(id,{value,expires:Date.now()+10*60*1000});return value;
  }
  async browseOnline(query='',offset=0):Promise<OnlineSkin[]>{
    const trimmed=query.trim();if(trimmed.length>40||trimmed&&!/^[\p{L}\p{N} _-]{2,40}$/u.test(trimmed))throw new Error('Search skin tags with 2–40 letters, numbers, spaces or hyphens.');
    if(!Number.isSafeInteger(offset)||offset<0||offset>100_000)throw new Error('The online skin result page is invalid.');
    const encoded=encodeURIComponent(trimmed.toLowerCase().replace(/\s+/g,'-'));
    const url=trimmed?`https://craftdex.net/skins/tag/${encoded}.json`:'https://craftdex.net/skins/trending.json';
    const catalog=await this.craftdexJson(url);if(!Array.isArray(catalog))throw new Error('The online skin catalog returned an invalid list.');
    const entries=catalog.filter((row:any)=>row&&typeof row.id==='string'&&/^[a-f\d-]{36}$/i.test(row.id)&&!row.banned&&!row.deleted_at).slice(offset,offset+24);
    return Promise.all(entries.map(async(row:any):Promise<OnlineSkin|undefined>=>{
      try{const detail=await this.craftdexSkin(row.id);const texture=detail.texture;
        // Validate the texture before exposing it to the renderer; only PNG data from Craftdex is accepted.
        const image=Buffer.from(texture,'base64');if(image.length>2_000_000)return undefined;decodeSkinPng(image);
        const player=typeof detail.first_player?.username==='string'?detail.first_player.username:typeof row.first_player?.username==='string'?row.first_player.username:`Skin ${String(row.id).slice(0,8)}`;
        return {id:row.id,name:player,model:detail.slim?'slim':'classic',preview:`data:image/png;base64,${texture}`,wearers:Number(detail.players_count??row.players_count)||0,views:Number(detail.views_lifetime??row.views_lifetime)||0,firstSeen:typeof detail.created_at==='string'?detail.created_at:undefined};
      }catch{return undefined;}
    })).then(rows=>rows.filter((row):row is OnlineSkin=>Boolean(row)));
  }
  saveOnline(id:string){const operation=this.serial.then(async()=>{
    await this.initialize();const detail=await this.craftdexSkin(id);let data:Buffer;try{data=normalizeSkinPng(Buffer.from(detail.texture,'base64'));}catch{throw new Error('The selected online item is not a supported Minecraft skin PNG.');}
    await fs.mkdir(path.join(this.directory,'skins'),{recursive:true});const file=path.join(this.directory,'skins',`${randomUUID()}.png`);await fs.writeFile(file,data,{flag:'wx'});
    const name=typeof detail.first_player?.username==='string'?detail.first_player.username:`Online skin ${id.slice(0,8)}`;
    const row:StoredSkin={id:randomUUID(),name,model:detail.slim?'slim':'classic',favorite:false,source:'Craftdex skin catalog',file};const next=structuredClone(this.rows!);next.push(row);await this.persist(next);this.rows=next;return this.expose(row);
  });this.serial=operation.catch(()=>{});return operation;}
  async list(){await this.initialize();const available:Skin[]=[];for(const row of this.rows!){try{const info=await fs.lstat(row.file);if(info.isFile()&&!info.isSymbolicLink())available.push(this.expose(row));}catch{/* Missing source files remain recorded; no unrelated data is deleted. */}}return available;}
  async readSnapshot(id:string){
    await this.initialize();if(typeof id!=='string'||id.length>80)throw new Error('Choose a saved skin.');
    const row=this.rows!.find(value=>value.id===id);if(!row)throw new Error('Skin not found.');
    await safeDirectory(path.dirname(row.file));const before=await fs.lstat(row.file);
    if(!before.isFile()||before.isSymbolicLink()||before.size>2_000_000)throw new Error('The saved skin file is unavailable or too large.');
    const value=localSkinSnapshot(await fs.readFile(row.file),row.model),after=await fs.lstat(row.file);
    if(!after.isFile()||after.isSymbolicLink()||before.dev!==after.dev||before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs)throw new Error('The saved skin changed. Select it again.');
    return {...value,name:row.name};
  }
  async applySnapshot(gameDirectory:string,png:Buffer,model:'classic'|'slim'){
    const value=localSkinSnapshot(png,model);
    return withLocalSkinCommit(gameDirectory,async()=>{
      await writeAppearanceFile(gameDirectory,'config/raichi-client/local-skin.png',value.png);
      await writeAppearanceFile(gameDirectory,'config/raichi-client/local-skin.json',Buffer.from(JSON.stringify({schema:3,enabled:true,model:value.model,target:'profile',serverAddresses:[],pngSha256:createHash('sha256').update(value.png).digest('hex'),revision:randomUUID()},null,2)));
      afterLocalSkinCommit(gameDirectory,this.committed);
    });
  }
  exportPng(id:string,destination:string){const operation=this.serial.then(async()=>{
    await this.initialize();
    if(typeof id!=='string'||id.length>80)throw new Error('Choose a saved skin.');
    const row=this.rows!.find(s=>s.id===id);if(!row)throw new Error('Skin not found.');
    if(typeof destination!=='string'||!path.isAbsolute(destination)||path.extname(destination).toLowerCase()!=='.png')throw new Error('Save the skin as a PNG file.');
    if(path.resolve(row.file).toLowerCase()===path.resolve(destination).toLowerCase())throw new Error('Choose a destination outside the saved library image.');
    await safeDirectory(path.dirname(row.file));
    const before=await fs.lstat(row.file);if(!before.isFile()||before.isSymbolicLink()||before.size>2_000_000)throw new Error('The saved skin is not a supported PNG.');
    const bytes=await fs.readFile(row.file);if(bytes.length>2_000_000)throw new Error('The saved skin is too large.');
    const image=decodeSkinPng(normalizeSkinPng(bytes)),png=encodeRgbaPng(image.pixels);
    const after=await fs.lstat(row.file);if(!after.isFile()||after.isSymbolicLink()||before.dev!==after.dev||before.ino!==after.ino||before.size!==after.size||before.mtimeMs!==after.mtimeMs)throw new Error('The saved skin changed. Try exporting again.');
    await safeDirectory(path.dirname(destination));
    const existing=await fs.lstat(destination).catch(error=>{if(error.code==='ENOENT')return undefined;throw error;});
    if(existing&&(!existing.isFile()||existing.isSymbolicLink()))throw new Error('Choose a regular PNG destination.');
    const temporary=path.join(path.dirname(destination),`.raichi-skin-export-${randomUUID()}.tmp`);
    try{await fs.writeFile(temporary,png,{flag:'wx'});await fs.rename(temporary,destination);}finally{await fs.rm(temporary,{force:true});}
    return {saved:true as const,name:path.basename(destination),model:row.model};
  });this.serial=operation.catch(()=>{});return operation;}
  exportBedrock(id:string,destination:string){const operation=this.serial.then(async()=>{
    if(typeof destination!=='string'||!path.isAbsolute(destination)||path.extname(destination).toLowerCase()!=='.mcpack')throw Error('Save the Bedrock skin pack as a .mcpack file.');
    const snapshot=await this.readSnapshot(id),pack=createBedrockSkinPack(snapshot.png,snapshot.model,snapshot.name);
    await safeDirectory(path.dirname(destination));const existing=await fs.lstat(destination).catch(error=>{if(error.code==='ENOENT')return undefined;throw error;});
    if(existing&&(!existing.isFile()||existing.isSymbolicLink()||existing.nlink!==1))throw Error('Choose a regular skin-pack destination.');
    const temporary=path.join(path.dirname(destination),`.raichi-bedrock-skin-${randomUUID()}.pending`);
    try{await fs.writeFile(temporary,pack.bytes,{flag:'wx'});await fs.rename(temporary,destination);}finally{await fs.rm(temporary,{force:true});}
    return {saved:true as const,name:path.basename(destination),model:pack.model};
  });this.serial=operation.catch(()=>{});return operation;}
  delete(id:string){const operation=this.serial.then(async()=>{await this.initialize();if(typeof id!=='string'||id.length>80)throw new Error('Choose a saved skin.');const row=this.rows!.find(s=>s.id===id);if(!row)throw new Error('Skin not found.');const next=this.rows!.filter(s=>s.id!==id);await this.persist(next);this.rows=next;const grant=this.grants.get(id);if(grant)this.media.delete(grant.token);this.grants.delete(id);return;});this.serial=operation.catch(()=>{});return operation;}
  private async resolvedSkin(gameDirectory:string){
    const files=await readCommittedSkinFiles(gameDirectory),revision=createHash('sha256').update(files.metadata??'missing').update(files.png??'missing').digest('hex');
    if(!files.metadata)return {revision,enabled:false,model:'classic' as const,target:'profile' as const,serverAddresses:[] as string[]};
    let metadata:any;try{metadata=JSON.parse(files.metadata.toString('utf8').replace(/^\uFEFF/,''));}catch{throw Error('The local skin settings are not valid JSON.');}
    if(![2,3].includes(metadata?.schema)||typeof metadata.enabled!=='boolean'||!['classic','slim'].includes(metadata.model)||!['profile','singleplayer','servers','global'].includes(metadata.target)||!Array.isArray(metadata.serverAddresses)||metadata.serverAddresses.length>64||metadata.serverAddresses.some((value:unknown)=>typeof value!=='string'||value.length>253||!/^[A-Za-z0-9.:[\]\-]+$/.test(value)))throw Error('The local skin settings are invalid.');
    if(metadata.schema===3&&(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(metadata.revision)||metadata.enabled&&!/^[a-f0-9]{64}$/.test(metadata.pngSha256)))throw Error('The committed local skin identity is invalid.');
    const fields={revision,enabled:metadata.enabled as boolean,model:metadata.model as 'classic'|'slim',target:metadata.target as 'profile'|'singleplayer'|'servers'|'global',serverAddresses:metadata.target==='servers'?metadata.serverAddresses.map((value:string)=>value.toLowerCase()):[] as string[]};
    if(!metadata.enabled)return fields;
    if(!files.png)throw Error('The enabled local skin image is missing.');
    if(metadata.schema===3&&createHash('sha256').update(files.png).digest('hex')!==metadata.pngSha256)throw Error('The local skin image and settings belong to different updates.');
    return {...fields,png:Buffer.from(normalizeSkinPng(files.png))};
  }
  async appliedSnapshot(profile:Pick<Profile,'id'|'gameDirectory'>):Promise<AppliedSkinSnapshot>{
    const resolved=await this.resolvedSkin(profile.gameDirectory),{png,...state}=resolved as typeof resolved&{png?:Buffer};
    const skin:Skin|undefined=png?{id:'applied-'+state.revision,name:'Applied skin',model:state.model,favorite:false,source:'Current profile',preview:'data:image/png;base64,'+png.toString('base64')}:undefined;
    return {profileId:profile.id,binding:appliedSkinBinding(profile),...state,source:skin?'local-override':'none',...(skin?{skin}:{})};
  }
  async appliedSkin(gameDirectory:string):Promise<{png:Buffer;model:'classic'|'slim';target:'profile'|'singleplayer'|'servers'|'global'}|undefined>{
    const value=await this.resolvedSkin(gameDirectory);if(!('png' in value)||!value.png)return;
    return {png:value.png,model:value.model,target:value.target};
  }
  import(files:string[]){const operation=this.serial.then(async()=>{await this.initialize();await fs.mkdir(path.join(this.directory,'skins'),{recursive:true});const next=structuredClone(this.rows!);let imported=0,skipped=0;
    for(const file of files){const stat=await fs.lstat(file);if(!stat.isFile()||stat.isSymbolicLink()||stat.size>2_000_000){skipped++;continue;}let data:Buffer;try{data=normalizeSkinPng(await fs.readFile(file));}catch{skipped++;continue;}
      const id=randomUUID(),destination=path.join(this.directory,'skins',id+'.png');await fs.writeFile(destination,data,{flag:'wx'});next.push({id,name:path.basename(file,'.png'),model:'classic',favorite:false,source:'Imported',file:destination});imported++;
    }await this.persist(next);this.rows=next;return {imported,skipped};});this.serial=operation.catch(()=>{});return operation;}
  searchOnline(username:string){const operation=this.serial.then(async()=>{
    await this.initialize();
    if(typeof username!=='string'||!/^[A-Za-z0-9_]{3,16}$/.test(username))throw new Error('Enter a Minecraft username with 3–16 letters, numbers or underscores.');
    const json=async(url:string)=>{let response:Response;try{response=await this.fetcher(url,{headers:{'User-Agent':'Raichi/2.0.0-preview.29','Accept':'application/json'},signal:AbortSignal.timeout(12000)});}catch(error){const reason=error instanceof Error?error.message:'Network request failed.';throw new Error(`Could not reach Minecraft’s skin service. Check your connection and try again. (${reason})`);}if(!response.ok)throw new Error(response.status===404?'That Minecraft username was not found.':`Minecraft skin lookup returned ${response.status}.`);const raw=await response.text();if(raw.length>256_000)throw new Error('The online skin profile was unexpectedly large.');try{return JSON.parse(raw);}catch{throw new Error('Minecraft returned an unreadable public skin profile.');}};
    const account=await json(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(username)}`);
    if(typeof account?.id!=='string'||!/^[a-f\d]{32}$/i.test(account.id)||typeof account?.name!=='string')throw new Error('Minecraft did not return a valid public player profile.');
    const profile=await json(`https://sessionserver.mojang.com/session/minecraft/profile/${account.id}`);
    const property=Array.isArray(profile?.properties)?profile.properties.find((row:any)=>row?.name==='textures'&&typeof row.value==='string'&&row.value.length<100_000):undefined;
    if(!property)throw new Error('That player has no public skin to import.');
    let textures:any;try{textures=JSON.parse(Buffer.from(property.value,'base64').toString('utf8'));}catch{throw new Error('Minecraft returned invalid skin metadata.');}
    const rawUrl=textures?.textures?.SKIN?.url;if(typeof rawUrl!=='string')throw new Error('That player has no public skin to import.');
    const skinUrl=new URL(rawUrl);if(!['http:','https:'].includes(skinUrl.protocol)||skinUrl.hostname!=='textures.minecraft.net'||skinUrl.username||skinUrl.password||skinUrl.port)throw new Error('Minecraft returned an unexpected skin image location.');
    // Mojang's texture property commonly advertises this public, hash-addressed texture over
    // HTTP. Upgrade it before fetching rather than rejecting every normal public skin URL.
    skinUrl.protocol='https:';
    const image=await this.fetcher(skinUrl.href,{headers:{'User-Agent':'Raichi/2.0.0-preview.29'},signal:AbortSignal.timeout(12000)});if(!image.ok)throw new Error(`Minecraft skin image returned ${image.status}.`);
    const length=Number(image.headers.get('content-length')??0);if(length>2_000_000)throw new Error('That skin image is larger than the 2 MB limit.');
    const rawImage=Buffer.from(await image.arrayBuffer());if(rawImage.length>2_000_000)throw new Error('That skin image is larger than the 2 MB limit.');let data:Buffer;try{data=normalizeSkinPng(rawImage);}catch{throw new Error('The online skin is not a supported 64×64 or legacy 64×32 Minecraft PNG.');}
    await fs.mkdir(path.join(this.directory,'skins'),{recursive:true});const id=randomUUID(),destination=path.join(this.directory,'skins',id+'.png');await fs.writeFile(destination,data,{flag:'wx'});
    const row:StoredSkin={id,name:account.name,model:textures?.textures?.SKIN?.metadata?.model==='slim'?'slim':'classic',favorite:false,source:'Mojang public profile',file:destination};const next=structuredClone(this.rows!);next.push(row);await this.persist(next);this.rows=next;return this.expose(row);
  });this.serial=operation.catch(()=>{});return operation;}
  update(input:{id:string;name?:string;model?:'classic'|'slim';favorite?:boolean}){const operation=this.serial.then(async()=>{await this.initialize();const next=structuredClone(this.rows!);const row=next.find(s=>s.id===input?.id);if(!row)throw new Error('Skin not found.');if(input.name!==undefined){if(typeof input.name!=='string'||!input.name.trim()||input.name.length>100)throw new Error('Enter a skin name.');row.name=input.name.trim();}if(input.model!==undefined){if(!['classic','slim'].includes(input.model))throw new Error('Choose Classic or Slim.');row.model=input.model;}if(input.favorite!==undefined){if(typeof input.favorite!=='boolean')throw new Error('Invalid favorite choice.');row.favorite=input.favorite;}await this.persist(next);this.rows=next;return this.expose(row);});this.serial=operation.catch(()=>{});return operation;}
  async configureNetworkViewer(gameDirectory:string,origin:string){
    if(typeof gameDirectory!=='string'||!path.isAbsolute(gameDirectory))throw new Error('Choose a valid Minecraft profile folder.');
    const safeOrigin=skinNetworkAddress(origin);
    await withLocalSkinCommit(gameDirectory,async()=>{await writeAppearanceFile(gameDirectory,'config/raichi-client/skin-network.json',Buffer.from(JSON.stringify({schema:1,origin:safeOrigin},null,2)));});
  }
  async apply(gameDirectory:string,skinId:string|null,target:'profile'|'singleplayer'|'servers'|'global'='profile',serverAddresses:string[]=[],skinNetworkOrigin='',playerNames:string[]=[]){
    await this.initialize();
    if(typeof gameDirectory!=='string'||!path.isAbsolute(gameDirectory))throw new Error('Choose a valid Minecraft profile folder.');
    if(!['profile','singleplayer','servers','global'].includes(target))throw new Error('Choose a valid skin target.');
    if(!Array.isArray(serverAddresses)||serverAddresses.length>64||serverAddresses.some(address=>typeof address!=='string'||address.length>253||!/^[A-Za-z0-9.:[\]-]+$/.test(address.trim())))throw new Error('Choose valid saved server addresses.');
    if(target==='servers'&&serverAddresses.length===0&&skinId!==null)throw new Error('Select at least one saved server for this skin.');
    const folder=await safeDirectory(path.join(path.resolve(gameDirectory),'config','raichi-client'));
    const image=path.join(folder,'local-skin.png'),metadata=path.join(folder,'local-skin.json');
    let model:'classic'|'slim'='classic',data:Buffer|undefined;
    if(skinId!==null){
      if(typeof skinId!=='string'||skinId.length>80)throw new Error('Choose a saved skin.');
      const row=this.rows!.find(s=>s.id===skinId);if(!row)throw new Error('Skin not found.');
      const snapshot=await this.readSnapshot(skinId);data=snapshot.png;model=snapshot.model;
    }
    const enabled=skinId!==null;
    const payload=JSON.stringify({schema:3,enabled,model,target,serverAddresses:target==='servers'?serverAddresses.map(value=>value.trim().toLowerCase()):[],pngSha256:data?createHash('sha256').update(data).digest('hex'):null,revision:randomUUID()},null,2);
    const networkOrigin=skinNetworkAddress(skinNetworkOrigin);
    await withLocalSkinCommit(gameDirectory,async()=>{
      if(data){try{const existing=await fs.lstat(image);if(!existing.isFile()||existing.isSymbolicLink()||existing.nlink!==1)throw Error('The existing local skin path is not a regular file.');const backupFolder=await safeDirectory(path.join(this.directory,'skin-backups',randomUUID()));await fs.copyFile(image,path.join(backupFolder,'local-skin.png'),constants.COPYFILE_EXCL);try{const oldMetadata=await fs.lstat(metadata);if(oldMetadata.isFile()&&!oldMetadata.isSymbolicLink()&&oldMetadata.nlink===1)await fs.copyFile(metadata,path.join(backupFolder,'local-skin.json'),constants.COPYFILE_EXCL);}catch(error:any){if(error.code!=='ENOENT')throw error;}}catch(error:any){if(error.code!=='ENOENT')throw error;}}
      if(data)await writeAppearanceFile(gameDirectory,'config/raichi-client/local-skin.png',data);
      await writeAppearanceFile(gameDirectory,'config/raichi-client/local-skin.json',Buffer.from(payload));
      await writeAppearanceFile(gameDirectory,'config/raichi-client/skin-network.json',Buffer.from(JSON.stringify({schema:1,origin:networkOrigin},null,2)));
      afterLocalSkinCommit(gameDirectory,this.committed);
    });
    let network:SkinNetworkResult={skinNetworkStatus:'not-configured',skinNetworkMessage:''};
    if(networkOrigin){
      try{
        await this.writeSkinLoaderExtraList(gameDirectory,networkOrigin);
        if(target==='global'&&playerNames.length)network=await this.updatePublishedSkins(networkOrigin,playerNames,data?{png:data,model}:undefined);
      }catch(error){network={skinNetworkStatus:'failed',skinNetworkMessage:error instanceof Error?error.message:'Could not configure skin-network compatibility.'};}
    }else if(target==='global'&&data){network.skinNetworkMessage='Applied locally. Connect to a shared Raichi skin network to publish this skin.';}
    return {enabled,model,...network};
  }
}
