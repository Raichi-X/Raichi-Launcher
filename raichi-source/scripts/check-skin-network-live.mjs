import assert from 'node:assert/strict';
import {createHash, randomBytes, verify} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const {skinNetworkOrigin:origin}=JSON.parse(await readFile('service-config.json','utf8'));
assert.equal(new URL(origin).protocol,'https:');
const png=await readFile('public/skinviewer/default-skin.png');
const expectedHash=createHash('sha256').update(png).digest('hex');
const request=(route,options={})=>fetch(new URL(route,origin),{redirect:'error',signal:AbortSignal.timeout(15000),...options});
const metadata=await (await request('/')).json();
const health=await (await request('/health')).json();
assert.equal(health.ok,true);
assert.equal(health.protocol,2);
assert.ok(metadata.skinDomains.includes(new URL(origin).hostname));

const published=[];
async function publish(model){
  const username='RTest'+randomBytes(5).toString('hex');
  const claim=await request('/v1/link/claim',{method:'POST',body:new URLSearchParams({username})});
  assert.equal(claim.status,201);
  const {token}=await claim.json();
  assert.match(token,/^[A-Za-z0-9_-]{32,256}$/);
  const headers={authorization:'Bearer '+token,'x-raichi-username':username,'x-raichi-model':model,'content-type':'image/png'};
  published.push({headers,username});
  const applied=await request('/v1/activate/global',{method:'POST',headers,body:png});
  assert.equal(applied.status,200);
  assert.equal((await applied.json()).hash,expectedHash);
  const uuid=createHash('md5').update('OfflinePlayer:'+username).digest();
  uuid[6]=(uuid[6]&15)|48;
  uuid[8]=(uuid[8]&63)|128;
  return {username,uuid:uuid.toString('hex'),model};
}

try{
  const publisherA=await publish('slim');
  const publisherB=await publish('default');
  for(const publisher of [publisherB,publisherA]){
    const view=await request('/csl/global/'+publisher.username+'.json');
    assert.equal(view.status,200);
    assert.equal((await view.json()).textures[publisher.model],expectedHash);
    const profile=await request('/sessionserver/session/minecraft/profile/'+publisher.uuid+'?unsigned=false');
    assert.equal(profile.status,200);
    const [property]=(await profile.json()).properties;
    assert.ok(verify('RSA-SHA1',Buffer.from(property.value),metadata.signaturePublickey,Buffer.from(property.signature,'base64')));
    const texture=JSON.parse(Buffer.from(property.value,'base64')).textures.SKIN;
    assert.equal(texture.url,origin+'/csl/global/textures/'+expectedHash);
    assert.equal(texture.metadata?.model,publisher.model==='slim'?'slim':undefined);
  }
  const downloaded=await request('/csl/global/textures/'+expectedHash);
  assert.equal(downloaded.status,200);
  assert.ok(png.equals(Buffer.from(await downloaded.arrayBuffer())));
}finally{
  const cleared=await Promise.allSettled(published.map(({headers})=>request('/v1/activate/global',{method:'DELETE',headers})));
  assert.ok(cleared.every(result=>result.status==='fulfilled'&&result.value.ok),'Clear the two temporary test skin uploads.');
}

console.log(JSON.stringify({status:'PASS',origin,scope:'Two disposable local Java names published skins. Public profile lookups returned verified signatures, model and matching PNG. The test cleared both skins. Minecraft gameplay was not part of this check.'}));
