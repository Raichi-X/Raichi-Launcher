import manifest from './client-builds.json';

export interface ClientBuild {
  minecraft:string;loader:string;file:string;filename:string;sha256:string;
  clientVersion:string;minimumLoader:string;javaMajor:number;status:string;
  capabilities?:readonly 'create-world'[];
}
/** Exact verified artifacts; planned ports never masquerade as playable builds. */
export const clientBuilds:readonly ClientBuild[]=validateClientBuilds(manifest);
export function validateClientBuilds(value:unknown):readonly ClientBuild[]{
  const registry=value as {schema?:unknown;builds?:unknown};
  if(registry?.schema!==1||!Array.isArray(registry.builds))throw new Error('The bundled client registry has an invalid schema.');
  const seen=new Set<string>();
  return registry.builds.map((row:unknown)=>{
    const b=row as ClientBuild;
    if(!b||typeof b!=='object'||['minecraft','loader','file','filename','sha256','clientVersion','minimumLoader','status'].some(key=>typeof (b as any)[key]!=='string'||!(b as any)[key]||(b as any)[key].length>400)
      ||!/^[\w.+-]{1,80}$/.test(b.minecraft)||b.loader!=='fabric'||!/^raichi-client[\w.+-]*\.jar$/i.test(b.filename)
      ||b.file!==`${b.loader}/${b.minecraft}/${b.filename}`||b.status!=='startup-verified'||!/^[a-f\d]{64}$/i.test(b.sha256)||!Number.isInteger(b.javaMajor)||b.javaMajor<8||b.javaMajor>99||!loaderAtLeast(b.minimumLoader,b.minimumLoader))throw new Error('The bundled client registry contains an invalid build.');
    if(b.capabilities!==undefined&&(!Array.isArray(b.capabilities)||b.capabilities.some(capability=>capability!=='create-world')||new Set(b.capabilities).size!==b.capabilities.length))throw new Error('The bundled client registry contains unsupported capabilities.');
    const key=`${b.loader}/${b.minecraft}`;if(seen.has(key))throw new Error('The bundled client registry contains duplicate targets.');seen.add(key);
    return Object.freeze({...b,sha256:b.sha256.toLowerCase(),...(b.capabilities?{capabilities:Object.freeze([...b.capabilities])}:{})});
  });
}
export function clientBuildFor(profile:{version:string;loader:string}):ClientBuild|undefined {
  return clientBuilds.find(build=>build.minecraft===profile.version&&build.loader===profile.loader);
}
/** Exact client versions with a verified local-skin renderer. */
export function supportsLocalSkinRenderer(profile:{version:string;loader:string}):boolean {
  return (profile.version==='1.21.10'||profile.version==='1.21.11')&&profile.loader==='fabric'&&Boolean(clientBuildFor(profile));
}
export function clientBuildMessage(profile:{version:string;loader:string}):string {
  const build=clientBuildFor(profile);
  return build?`Raichi ${build.clientVersion} · ${profile.version} · ${profile.loader}`
    :`This launcher build has no Raichi in-game client for Minecraft ${profile.version} on ${profile.loader}.`;
}
export function loaderAtLeast(version:string,minimum:string):boolean {
  const parse=(input:string)=>{
    const normalized=input.trim().replace(/^v/i,'').split('+',1)[0];
    const match=/^(\d+(?:\.\d+)*)(?:-([0-9A-Za-z.-]+))?$/.exec(normalized);
    if(!match)return undefined;
    const core=match[1].split('.').map(Number);
    if(core.some(part=>!Number.isSafeInteger(part)||part<0))return undefined;
    const prerelease=match[2]?.split('.').map(part=>/^\d+$/.test(part)?Number(part):part.toLowerCase());
    if(prerelease?.some(part=>typeof part==='number'&&!Number.isSafeInteger(part)))return undefined;
    return {core,prerelease};
  };
  const compareIdentifiers=(left:string|number,right:string|number)=>{
    if(left===right)return 0;
    if(typeof left==='number'&&typeof right==='number')return left<right?-1:1;
    if(typeof left==='number')return -1;
    if(typeof right==='number')return 1;
    return left<right?-1:1;
  };
  const compare=(left:string,right:string)=>{
    const a=parse(left),b=parse(right);if(!a||!b)return undefined;
    for(let i=0;i<Math.max(a.core.length,b.core.length);i++){
      const x=a.core[i]??0,y=b.core[i]??0;if(x!==y)return x<y?-1:1;
    }
    if(!a.prerelease&&!b.prerelease)return 0;
    if(!a.prerelease)return 1;
    if(!b.prerelease)return -1;
    for(let i=0;i<Math.max(a.prerelease.length,b.prerelease.length);i++){
      const x=a.prerelease[i],y=b.prerelease[i];if(x===undefined)return -1;if(y===undefined)return 1;
      const result=compareIdentifiers(x,y);if(result!==0)return result;
    }
    return 0;
  };
  const result=compare(version,minimum);return result!==undefined&&result>=0;
}
