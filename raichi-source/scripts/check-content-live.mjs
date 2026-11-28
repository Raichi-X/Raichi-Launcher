import {createRequire} from 'node:module';
import {promises as fs} from 'node:fs';
import assert from 'node:assert/strict';
const {Modrinth}=createRequire(import.meta.url)('../dist-electron/content-check/content/modrinth.cjs');
const provider=new Modrinth(fetch);const project=await provider.project('sodium');const versions=await provider.versions(project.id,'1.21.11','fabric');
assert.equal(project.title,'Sodium');assert.equal(versions.length>0,true);const selected=versions[0];const version=await provider.version(selected.id);assert.equal(version.projectId,project.id);assert.equal(version.gameVersions.includes('1.21.11'),true);assert.equal(version.files.some(f=>f.sha512.length===128),true);
const known=await provider.hashes([version.files[0].sha512]);assert.equal(known[version.files[0].sha512]?.projectId,project.id);
const report={result:'PASS',time:new Date().toISOString(),provider:'Modrinth public API',project:{id:project.id,title:project.title},compatibleFabricVersions:versions.length,selected:{id:version.id,number:version.number,loaders:version.loaders,gameVersions:version.gameVersions},hashIdentification:true,scope:'Read-only project/version/hash metadata. No downloads, player-directory writes, authentication or live Minecraft claims.'};await fs.writeFile('docs/CONTENT_LIVE_CHECK.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
