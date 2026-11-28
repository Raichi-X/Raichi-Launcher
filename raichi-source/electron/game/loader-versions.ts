/** Maven coordinate families published by the loader projects, not a support promise. */
export function publishedLoaderArtifact(loader:'forge'|'neoforge',minecraft:string){
  return loader==='forge'||minecraft==='1.20.1'?'forge':'neoforge';
}

export function publishedLoaderPrefix(loader:'forge'|'neoforge',minecraft:string){
  if(loader==='forge'||minecraft==='1.20.1')return minecraft+'-';
  const old=/^1\.(\d+)(?:\.(\d+))?$/.exec(minecraft);
  if(old)return `${old[1]}.${old[2]??'0'}.`;
  const calendar=/^(\d{2})\.(\d+)(?:\.(\d+))?(?:-(?:snapshot|pre|rc)-\d+)?$/.exec(minecraft);
  return calendar?`${calendar[1]}.${calendar[2]}.${calendar[3]??'0'}.`:undefined;
}

export function publishedLoaderMatches(loader:'forge'|'neoforge',minecraft:string,version:string){
  const prefix=publishedLoaderPrefix(loader,minecraft);
  if(!prefix||!version.startsWith(prefix))return false;
  if(loader==='forge'||minecraft==='1.20.1')return true;
  const stage=/-(snapshot|pre|rc)-(\d+)$/.exec(minecraft);
  // Calendar-version prereleases encode the exact Mojang stage after '+'. A
  // release may not silently use a different patch or a snapshot's installer.
  if(stage)return version.endsWith(`+${stage[1]}-${stage[2]}`);
  return !version.includes('+');
}

export function neoForgeMetadata(metadata:{libraries?:{name:string}[]}){return metadata.libraries?.some(lib=>/^net\.neoforged(?:\.fancymodloader)?:/.test(lib.name))??false;}

export function installedNeoForgeVersion(id:string,minecraft:string,metadata?:{libraries?:{name:string}[]}){
  const match=/^neoforge[-_]([\w.+-]+)$/i.exec(id);
  if(match)return match[1];
  // The actual initial NeoForged installer retains a *-forge-* profile ID.
  // Its NeoForged dependency namespace is mandatory to distinguish it from an
  // ordinary Forge profile with that same apparent ID.
  const legacy=minecraft==='1.20.1'&&metadata&&neoForgeMetadata(metadata)?/^1\.20\.1-forge-([\w.+-]+)$/i.exec(id):undefined;
  return legacy?`${minecraft}-${legacy[1]}`:undefined;
}
