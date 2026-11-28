import {promises as fs} from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';
const families=[['poppins','Poppins'],['firasans','FiraSans'],['barlow','Barlow'],['ibmplexsanscondensed','IBMPlexSansCondensed']];
const weights=['Regular','Medium','SemiBold','Bold'];const root=path.resolve('public/fonts'),native=path.resolve('../native-client/src/client/resources/assets/raichi/font');
const receipts=[];await fs.mkdir(root,{recursive:true});
async function get(url){const r=await fetch(url,{headers:{'User-Agent':'Raichi-font-provenance/1.0'}});if(!r.ok)throw Error(r.status+' '+url);return Buffer.from(await r.arrayBuffer());}
for(const[slug,name]of families){const commits=JSON.parse((await get('https://api.github.com/repos/google/fonts/commits?path=ofl/'+slug+'&per_page=1')).toString());const revision=commits[0]?.sha;if(!/^[a-f0-9]{40}$/.test(revision))throw Error('Missing official revision');
  const base='https://raw.githubusercontent.com/google/fonts/'+revision+'/ofl/'+slug+'/';const license=await get(base+'OFL.txt');if(!license.toString().includes('SIL OPEN FONT LICENSE'))throw Error('License missing');await fs.writeFile(path.join(root,name+'-OFL.txt'),license);await fs.writeFile(path.join(native,slug+'-ofl.txt'),license);
  for(const weight of weights){const file=name+'-'+weight+'.ttf',data=await get(base+file);if(data.readUInt32BE(0)!==0x00010000)throw Error('Expected unmodified static TrueType: '+file);await fs.writeFile(path.join(root,file),data);const nativeName=slug+'_'+weight.toLowerCase()+'.ttf';await fs.writeFile(path.join(native,nativeName),data);
    await fs.writeFile(path.join(native,slug+'_'+weight.toLowerCase()+'.json'),JSON.stringify({providers:[{type:'ttf',file:'raichi:'+nativeName,shift:[0,0],size:9,oversample:6},{type:'reference',id:'minecraft:default'}]},null,2)+'\n');
    receipts.push({family:name,weight,file,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),source:base+file,license:name+'-OFL.txt',nativeName});
  }
}await fs.writeFile(path.join(root,'appearance-fonts.provenance.json'),JSON.stringify({source:'Unmodified Google Fonts static TrueType files; SIL Open Font License 1.1',files:receipts},null,2)+'\n');console.log(JSON.stringify({families:families.length,files:receipts.length,bytes:receipts.reduce((n,x)=>n+x.bytes,0)}));
