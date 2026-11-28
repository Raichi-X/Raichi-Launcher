import {lookup} from 'node:dns/promises';
import {createConnection} from 'node:net';

type Family=4|6;
type Address=Awaited<ReturnType<typeof lookup>>;

let cached:{at:number;preferIPv6:boolean}|undefined;
let pending:Promise<boolean>|undefined;

function canConnect(address:string,family:Family,port:number):Promise<boolean>{
  return new Promise(resolve=>{
    const socket=createConnection({host:address,family,port});
    let settled=false;
    const finish=(connected:boolean)=>{
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      socket.destroy();
      resolve(connected);
    };
    const timer=setTimeout(()=>finish(false),1200);
    socket.once('connect',()=>finish(true));
    socket.once('error',()=>finish(false));
  });
}

async function familyCanConnect(host:string,family:Family):Promise<boolean>{
  let addresses:Address[];
  try{addresses=await lookup(host,{all:true,verbatim:true,family}) as Address[];}
  catch{return false;}
  if(!addresses.length)return false;
  return (await Promise.all(addresses.slice(0,2).map(row=>canConnect(row.address,family,443)))).some(Boolean);
}

/** Prefer IPv6 only when Minecraft's official HTTPS endpoints prove IPv4 unavailable. */
export async function preferIPv6ForMinecraft():Promise<boolean>{
  if(cached&&Date.now()-cached.at<30_000)return cached.preferIPv6;
  if(pending)return pending;
  let timer:ReturnType<typeof setTimeout>;
  const probe=async()=>{
    const routes=await Promise.all(['api.minecraftservices.com','sessionserver.mojang.com'].map(async host=>{
      const [ipv4,ipv6]=await Promise.all([familyCanConnect(host,4),familyCanConnect(host,6)]);
      return {ipv4,ipv6};
    }));
    return routes.every(route=>!route.ipv4)&&routes.some(route=>route.ipv6);
  };
  // DNS can outlast the socket's timeout. Keep an optional routing hint off
  // the critical launch path on disconnected or slow networks.
  pending=Promise.race([probe().catch(()=>false),new Promise<boolean>(resolve=>{timer=setTimeout(()=>resolve(false),1500);})])
    .then(preferIPv6=>{cached={at:Date.now(),preferIPv6};return preferIPv6;})
    .finally(()=>{clearTimeout(timer);pending=undefined;});
  return pending;
}
