import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {Profile} from '../src/shared/contracts';
import {inheritedMinecraftOptions} from './game/shared-controls';
import {directoryAbsent,inspectCopyFile,sameCopyFile,type FileSnapshot} from './directory-copy';
import {plainWorldPath,savedWorldName} from './world-paths';

const configExtension=/\.(json5?|toml|ya?ml|properties|txt|cfg|conf|ini)$/i;
const maxEntries=1024;
const maxBytes=24*1024*1024;

/** Copies into an unregistered, empty profile folder. Existing profiles are read-only. */
type SettingsSource=Pick<Profile,'gameDirectory'|'version'|'loader'>;
export async function copyNewProfileSettings(source:SettingsSource,target:Profile,copySettings:boolean,options:{allowEmpty?:boolean;includeControls?:boolean}={}){
  const sameGame=source.version===target.version&&source.loader===target.loader;
  const entries:{relative:string;bytes:Buffer}[]=[];
  const configuration:FileSnapshot[]=[];
  const optionsFile=path.join(source.gameDirectory,'options.txt');
  const savedOptions=await inspectCopyFile(optionsFile);
  if(savedOptions){
    const text=inheritedMinecraftOptions(source,target,savedOptions.bytes.toString('utf8'),copySettings,options.includeControls);
    if(text)entries.push({relative:'options.txt',bytes:Buffer.from(text)});
  }
  let total=entries[0]?.bytes.length??0;
  let visited=0;
  async function readConfig(relative:string,depth:number){
    if(depth>12)throw Error('The source mod configuration has too many nested folders.');
    const folder=path.join(source.gameDirectory,relative);
    if(!(await plainWorldPath(folder)).isDirectory())throw Error('The source config folder is unavailable.');
    for(const item of await fs.readdir(folder,{withFileTypes:true})){
      if(++visited>maxEntries)throw Error('The source mod configuration contains too many files to copy.');
      savedWorldName(item.name);
      if(item.isSymbolicLink())continue;
      const child=path.join(relative,item.name);
      if(item.isDirectory()){
        await readConfig(child,depth+1);
      }else if(item.isFile()&&configExtension.test(item.name)){
        const file=await inspectCopyFile(path.join(source.gameDirectory,child));
        if(!file)throw Error('Mod settings changed while reading them. Close Minecraft and try again.');
        total+=file.bytes.length;
        if(total>maxBytes)throw Error('The source mod configuration exceeds 24 MB.');
        entries.push({relative:child,bytes:file.bytes});
        configuration.push(file);
      }
    }
  }
  if(copySettings&&sameGame)for(const folder of ['config','defaultconfigs']){
    if(!await directoryAbsent(path.join(source.gameDirectory,folder)))await readConfig(folder,0);
  }
  if(!sameCopyFile(savedOptions,await inspectCopyFile(optionsFile)))throw Error('Minecraft settings changed while reading them. Close Minecraft and try again.');
  for(const file of configuration)if(!sameCopyFile(file,await inspectCopyFile(file.file)))throw Error('Mod settings changed while reading them. Close Minecraft and try again.');
  if(!entries.length&&!options.allowEmpty)throw Error('The selected profile has no saved keybinds or compatible settings to copy.');
  for(const entry of entries){
    const file=path.join(target.gameDirectory,entry.relative);
    await fs.mkdir(path.dirname(file),{recursive:true});
    await fs.writeFile(file,entry.bytes,{flag:'wx'});
  }
}
