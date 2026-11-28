import { createConnection, isIP } from 'node:net';
import { Resolver } from 'node:dns/promises';
import { domainToASCII } from 'node:url';
import { performance } from 'node:perf_hooks';
import type { ServerStatus } from '../../src/shared/contracts';

export function parseAddress(value:string){
  if(typeof value!=='string'||!value.trim()||value.length>255||/[\s/@?#\\\x00-\x1f]/.test(value))throw new Error('Enter a Minecraft hostname or IP, optionally with a port.');
  let host=value,port=25565,explicit=false;
  if(value.startsWith('[')){const match=/^\[([^\]]+)\](?::(\d+))?$/.exec(value);if(!match||isIP(match[1])!==6)throw new Error('Use [IPv6]:port for an IPv6 server.');host=match[1];if(match[2]){port=Number(match[2]);explicit=true;}}
  else if(!isIP(value)){const match=/^([^:]+)(?::(\d+))?$/.exec(value);if(!match)throw new Error('Invalid server address.');host=domainToASCII(match[1]);if(!host||host.length>253||!/^[a-z0-9.-]+$/i.test(host))throw new Error('Invalid server hostname.');if(match[2]){port=Number(match[2]);explicit=true;}}
  if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Server port must be between 1 and 65535.');return {host,port,explicit};
}
export function varInt(value:number){let current=value>>>0;const bytes=[];do{let next=current&127;current>>>=7;if(current)next|=128;bytes.push(next);}while(current);return Buffer.from(bytes);}
export function readVarInt(data:Buffer,start=0){let value=0;for(let i=0;i<5;i++){if(start+i>=data.length)return;const byte=data[start+i];value|=(byte&127)<<(7*i);if(!(byte&128)){if(i===4&&(byte&240))throw new Error('Invalid status integer.');return {value:value>>>0,next:start+i+1};}}throw new Error('Invalid status integer.');}
function wireString(value:string){const bytes=Buffer.from(value,'utf8');return Buffer.concat([varInt(bytes.length),bytes]);}
function packet(payload:Buffer){return Buffer.concat([varInt(payload.length),payload]);}
function description(value:any,depth=0):string{if(depth>20)return '';if(typeof value==='string')return value;if(Array.isArray(value))return value.slice(0,200).map(v=>description(v,depth+1)).join('');if(value&&typeof value==='object')return String(value.text??'')+description(value.extra,depth+1);return '';}
export async function ping(address:string):Promise<ServerStatus>{
  const parsed=parseAddress(address);let host=parsed.host,port=parsed.port;
  if(!parsed.explicit&&!isIP(host)){const resolver=new Resolver({timeout:1500,tries:1});try{const records=await resolver.resolveSrv(`_minecraft._tcp.${host}`);const row=records.filter(r=>r.port>0).sort((a,b)=>a.priority-b.priority||b.weight-a.weight)[0];if(row){host=row.name.replace(/\.$/,'');port=row.port;}}catch{/* Servers without SRV records use the original address. */}finally{resolver.cancel();}}
  return new Promise(resolve=>{
    const socket=createConnection({host,port});let buffer:Buffer=Buffer.alloc(0),result:ServerStatus|undefined,finished=false,pingAt=0,pongTimer:NodeJS.Timeout|undefined;const token=Buffer.alloc(8);token.writeBigInt64BE(BigInt(Date.now()));
    const finish=(value:ServerStatus)=>{if(finished)return;finished=true;clearTimeout(deadline);clearTimeout(pongTimer);socket.destroy();resolve(value);};
    const offline=(message:string)=>finish(result??{online:false,error:message,checked:new Date().toISOString()});
    const deadline=setTimeout(()=>offline('Server did not respond within four seconds.'),4000);
    socket.on('connect',()=>{const portBytes=Buffer.alloc(2);portBytes.writeUInt16BE(port);socket.write(packet(Buffer.concat([varInt(0),varInt(-1),wireString(parsed.host),portBytes,varInt(1)])));socket.write(packet(Buffer.from([0])));});
    socket.on('error',(error:NodeJS.ErrnoException)=>offline(error.code==='ECONNREFUSED'?'Server is offline or refusing connections.':'The server could not be reached.'));
    socket.on('end',()=>offline('The server closed the status connection.'));
    socket.on('data',incoming=>{try{
      const chunk=typeof incoming==='string'?Buffer.from(incoming):incoming;
      if(buffer.length+chunk.length>1_000_000)throw new Error('Server status response is too large.');buffer=Buffer.concat([buffer,chunk]);
      while(buffer.length){const length=readVarInt(buffer);if(!length)return;if(length.value<1||length.value>1_000_000)throw new Error('Invalid server status response.');if(buffer.length<length.next+length.value)return;const body=buffer.subarray(length.next,length.next+length.value);buffer=buffer.subarray(length.next+length.value);const id=readVarInt(body);if(!id)throw new Error('Invalid status packet.');
        if(!result&&id.value===0){const text=readVarInt(body,id.next);if(!text||text.value>131068||text.next+text.value!==body.length)throw new Error('Invalid server status text.');const value=JSON.parse(body.subarray(text.next).toString('utf8'));const number=(n:any)=>Number.isSafeInteger(n)&&n>=0?n:undefined;const favicon=typeof value.favicon==='string'&&value.favicon.length<=160000&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value.favicon)?value.favicon:undefined;result={online:true,checked:new Date().toISOString(),players:number(value.players?.online),maxPlayers:number(value.players?.max),version:typeof value.version?.name==='string'?value.version.name.slice(0,120):undefined,motd:description(value.description).replace(/§[0-9a-fk-or]/gi,'').slice(0,1000),favicon};pingAt=performance.now();socket.write(packet(Buffer.concat([Buffer.from([1]),token])));pongTimer=setTimeout(()=>finish(result!),700);}
        else if(result&&id.value===1){if(body.length!==9||!body.subarray(1).equals(token))throw new Error('The server returned a mismatched ping.');result.latency=Math.round(performance.now()-pingAt);finish(result);return;}
        else throw new Error('Unexpected server status packet.');
      }
    }catch(error){offline(error instanceof Error?error.message:'Malformed server status response.');}});
  });
}
