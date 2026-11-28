import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Resolver} from 'node:dns/promises';
await build({entryPoints:['electron/minecraft/nbt.ts','electron/minecraft/status.ts'],bundle:true,platform:'node',format:'cjs',outdir:'dist-electron/live-server-v68',outExtension:{'.js':'.cjs'}});
const require=createRequire(import.meta.url),{decodeNbt,serverList,textValue}=require('../dist-electron/live-server-v68/nbt.cjs'),{ping,parseAddress}=require('../dist-electron/live-server-v68/status.cjs');
const file=path.join(process.env.APPDATA,'.minecraft/servers.dat'),bytes=await fs.readFile(file);
const rows=serverList(decodeNbt(bytes)).items??[],selected=rows.filter(row=>/raichi/i.test(textValue(row,'name')));
const report={scope:'Read-only live status check of saved servers whose display name contains Raichi; no login or joining a server, no saved-file changes. Addresses and MOTD omitted.',checked:new Date().toISOString(),matched:selected.length,servers:[]};
for(const row of selected.slice(0,3)){
  const address=textValue(row,'ip'),parsed=parseAddress(address),resolver=new Resolver({timeout:1500,tries:1});
  const dns={};for(const [label,method] of [['ipv4','resolve4'],['ipv6','resolve6'],['srv','resolveSrv']]){try{dns[label]=(await resolver[method](label==='srv'?`_minecraft._tcp.${parsed.host}`:parsed.host)).length;}catch(error){dns[label]=error.code??'failed';}}resolver.cancel();
  const status=await ping(address);report.servers.push({addressSha256:createHash('sha256').update(address).digest('hex'),dns,online:status.online,players:status.players,maxPlayers:status.maxPlayers,latency:status.latency,version:status.version,error:status.error});
}
if(!bytes.equals(await fs.readFile(file)))throw new Error('Saved server list changed during the check.');
await fs.writeFile(path.resolve('../verification/live-raichi-server-v68.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
