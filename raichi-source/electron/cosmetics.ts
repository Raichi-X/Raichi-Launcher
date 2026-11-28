import {promises as fs,constants} from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {clientBuildFor} from '../src/shared/client-builds';
import {cosmeticDesigns,cosmeticHeads,defaultCosmetics,type CosmeticLoadout} from '../src/shared/cosmetics';
import type {Profile} from '../src/shared/contracts';

const fields={design:'cosmeticsDesign',head:'cosmeticsHead',cape:'cosmeticsCape',replaceCape:'cosmeticsReplaceCape',wings:'cosmeticsWings',backpack:'cosmeticsBackpack',hideWithElytra:'cosmeticsHideWithElytra',animate:'cosmeticsAnimate',emotes:'cosmeticsEmotes',scale:'cosmeticsScale'} as const;
async function read(profile:Profile):Promise<Record<string,any>>{
 const file=path.join(profile.gameDirectory,'config','raichi-client.json');
 try{const stat=await fs.stat(file);if(stat.size>1024*1024)throw new Error('The client settings file is too large.');const data=JSON.parse(await fs.readFile(file,'utf8'));if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Invalid client settings.');return data;}
 catch(error:any){if(error.code==='ENOENT')return {};throw error;}
}
export async function cosmeticLoadout(profile:Profile):Promise<CosmeticLoadout>{
 const data=await read(profile),out={...defaultCosmetics};
 for(const [key,field] of Object.entries(fields))if(typeof data[field]===typeof out[key as keyof CosmeticLoadout])(out as any)[key]=data[field];
 out.enabled=data.launcherCosmeticsPending===true?data.launcherCosmeticsEnabled===true:data.modules?.cosmetics===true;
 if(!cosmeticDesigns.includes(out.design))out.design=defaultCosmetics.design;if(!cosmeticHeads.includes(out.head))out.head='NONE';if(!Number.isFinite(out.scale)||out.scale<.65||out.scale>1.4)out.scale=1;
 return out;
}
export async function equipCosmetics(profile:Profile,input:any,options:{backup?:boolean}={}){
 if(!profile.client||!clientBuildFor(profile))throw new Error('Enable a compiled Raichi client for this profile first.');
 if(!input||!cosmeticDesigns.includes(input.design)||!cosmeticHeads.includes(input.head)||!Number.isFinite(input.scale)||input.scale<.65||input.scale>1.4)throw new Error('Choose a valid cosmetic collection and size.');
 for(const key of ['enabled','cape','replaceCape','wings','backpack','hideWithElytra','animate','emotes'])if(typeof input[key]!=='boolean')throw new Error('Invalid cosmetic setting.');
 const config=await read(profile);for(const [key,field] of Object.entries(fields))config[field]=input[key];
 if(config.modules!==undefined&&(!config.modules||typeof config.modules!=='object'||Array.isArray(config.modules)))throw new Error('Client module settings need repair before equipping.');
 if(!config.modules||Object.keys(config.modules).length===0){
  config.launcherCosmeticsPending=true;config.launcherCosmeticsEnabled=input.enabled;
 }else{
  config.modules={...config.modules,cosmetics:input.enabled};
  config.launcherCosmeticsPending=false;config.launcherCosmeticsEnabled=false;
 }
 const folder=path.join(profile.gameDirectory,'config');await fs.mkdir(folder,{recursive:true});const file=path.join(folder,'raichi-client.json'),temporary=path.join(folder,`raichi-cosmetics-${randomUUID()}.tmp`);
 if(options.backup!==false)try{await fs.copyFile(file,`${file}.cosmetic-backup-${Date.now()}-${randomUUID()}`,constants.COPYFILE_EXCL);}catch(error:any){if(error.code!=='ENOENT')throw error;}
 try{await fs.writeFile(temporary,JSON.stringify(config,null,2)+'\n',{flag:'wx'});await fs.rename(temporary,file);}catch(error){await fs.rm(temporary,{force:true});throw error;}
 return cosmeticLoadout(profile);
}
