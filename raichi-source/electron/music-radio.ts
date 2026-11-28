import {lookup} from 'node:dns/promises';
import {request as httpsRequest} from 'node:https';
import {isIP,type LookupFunction} from 'node:net';
import {Readable} from 'node:stream';

export function radioURL(value:unknown){
  if(typeof value!=='string'||value.length>2048)throw Error('Enter an HTTPS audio stream URL.');
  let url:URL;try{url=new URL(value);}catch{throw Error('Enter an HTTPS audio stream URL.');}
  const host=url.hostname.toLowerCase();
  if(url.protocol!=='https:'||url.username||url.password||url.hash||url.port&&url.port!=='443'||isIP(host)||host.includes(':')||!host.includes('.')||host.length>253||!host.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part))||/(?:^|\.)(?:localhost|local|internal|test|invalid|example)$/.test(host))throw Error('Use a public HTTPS stream address without a login or custom port.');
  if(/\.(?:m3u8?|pls|xspf)(?:$|\?)/i.test(url.pathname))throw Error('Enter the direct audio stream, rather than a playlist file.');
  return url;
}
export function publicRadioIPv4(value:string){
  if(isIP(value)!==4)return false;const [a,b,c,d]=value.split('.').map(Number);
  return !(a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0&&[0,2].includes(c)||b===88&&c===99)||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113||a===168&&b===63&&c===129&&d===16);
}
export interface RadioNetwork {lookup:typeof lookup;request:typeof httpsRequest}
/** Each redirect is revalidated and DNS is pinned into the TLS request, preventing a second lookup. */
export async function radioResponse(value:string,signal:AbortSignal,network:RadioNetwork={lookup,request:httpsRequest}):Promise<Response>{
  let url=radioURL(value);
  for(let hop=0;hop<4;hop++){
    signal.throwIfAborted();const addresses=await network.lookup(url.hostname,{family:4,all:true,verbatim:true});signal.throwIfAborted();
    if(!addresses.length||addresses.some(row=>!publicRadioIPv4(row.address)))throw Error('This station resolves to a private or unsupported network address.');
    const address=addresses[0].address;
    const response=await new Promise<import('node:http').IncomingMessage>((resolve,reject)=>{
      const pinned:LookupFunction=(_hostname,_options,callback)=>callback(null,address,4);
      const request=network.request(url,{method:'GET',family:4,lookup:pinned,agent:false,signal,maxHeaderSize:16384,headers:{'Accept':'audio/*','User-Agent':'Raichi local music player','Icy-MetaData':'0'}},resolve);
      const timer=setTimeout(()=>request.destroy(Error('This station took too long to respond.')),15000);
      request.once('response',()=>clearTimeout(timer));request.once('error',error=>{clearTimeout(timer);reject(error);});request.setTimeout(30000,()=>request.destroy(Error('This station stopped sending audio.')));request.end();
    });
    const status=response.statusCode??502;
    if([301,302,303,307,308].includes(status)){
      const location=response.headers.location;response.destroy();if(!location||hop===3)throw Error('This station redirected too many times.');url=radioURL(new URL(location,url).href);continue;
    }
    const mime=String(response.headers['content-type']??'').split(';',1)[0].toLowerCase();
    if(status!==200||!/^audio\/(?:mpeg|mp3|aac|aacp|ogg|flac|x-flac|wav|wave|x-wav|mp4|webm)$/.test(mime)){response.destroy();throw Error('This address did not return a supported audio stream.');}
    const abort=()=>response.destroy();signal.addEventListener('abort',abort,{once:true});response.once('close',()=>signal.removeEventListener('abort',abort));
    return new Response(Readable.toWeb(response) as ReadableStream,{headers:{'Content-Type':mime,'Cache-Control':'no-store','Access-Control-Allow-Origin':'raichi://app'}});
  }
  throw Error('This station could not be opened.');
}
