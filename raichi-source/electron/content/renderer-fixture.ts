import {createHash} from 'node:crypto';
import type {Fetcher} from './modrinth';
// Used only by --verify-renderer in an unpackaged development application.
export function rendererContentFixture():Fetcher {
  const data=new Map<string,Buffer>();
  const project=(id:string)=>({id,slug:id,title:id==='fixturehud'?'Raichi Widget Example':'Example API',description:'A deterministic content fixture for the Raichi renderer checks.',body:'# Make it yours\nA fixture description with **bold typography**, a clean layout and safe remote text.\n\n## Compatibility\n- Fabric 1.21.11\n- Independent HUD modules\n\n<script>window.shouldNotExecute=true</script>',project_type:'mod',status:'approved',gallery:[],game_versions:['1.21.11'],loaders:['fabric'],license:{name:'Fixture license'},updated:'2026-10-07T00:00:00Z',client_side:'required',environment:['client_and_server'],downloads:14400,followers:120});
  const version=(id:string,projectId:string)=>{const bytes=Buffer.from('Renderer fixture only '+id);const url=`https://cdn.modrinth.com/data/${projectId}/versions/${id}/${id}.jar`;data.set(url,bytes);return {id,project_id:projectId,name:id==='widget1'?'Widget Example 1.0':'Example API 1.0',version_number:'1.0.0',changelog:'## First release\n**Checked fixture** with an example required dependency.',date_published:'2026-10-07T00:00:00Z',version_type:'release',game_versions:['1.21.11'],loaders:['fabric'],status:'listed',environment:'client_and_server',files:[{filename:id+'.jar',url,size:bytes.length,primary:true,hashes:{sha512:createHash('sha512').update(bytes).digest('hex')}}],dependencies:id==='widget1'?[{dependency_type:'required',project_id:'fixtureapi',version_id:'api1'}]:[]};};
  const versions=[version('widget1','fixturehud'),version('api1','fixtureapi')];
  return async(url,init)=>{const u=new URL(url);if(u.hostname==='cdn.modrinth.com'){const bytes=data.get(url);return bytes?new Response(new Uint8Array(bytes),{headers:{'content-length':String(bytes.length)}}):new Response('',{status:404});}const route=u.pathname.replace('/v2','');let body:unknown;
    if(route==='/search')body={total_hits:1,hits:[{project_id:'fixturehud',slug:'fixturehud',title:'Raichi Widget Example',description:'Renderer fixture · no real mod downloaded',author:'Raichi test fixture',downloads:14400,follows:120,categories:['utility'],versions:['1.21.11'],project_type:'mod'}]};
    else if(route==='/version_files'){body={};for(const h of JSON.parse(String(init?.body)).hashes){const v=versions.find(v=>v.files[0].hashes.sha512===h);if(v)(body as any)[h]=v;}}
    else if(route.startsWith('/version/'))body=versions.find(v=>v.id===route.split('/')[2]);
    else if(route.startsWith('/project/')&&route.endsWith('/version'))body=versions.filter(v=>v.project_id===route.split('/')[2]);
    else if(route.startsWith('/project/'))body=project(route.split('/')[2]);
    return body?new Response(JSON.stringify(body)):new Response('',{status:404});
  };
}
