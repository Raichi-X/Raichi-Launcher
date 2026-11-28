import {promises as fs} from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {verifyPackagedWrapperProof} from './java-wrapper-package-gate.mjs';

const fixture=await fs.mkdtemp(path.resolve('../verification/java-wrapper-package-gate-')),binary=path.join(fixture,'candidate.exe'),archive=path.join(fixture,'app.asar');
await fs.writeFile(binary,'synthetic packaged binary');await fs.writeFile(archive,'synthetic packaged archive');await fs.writeFile(path.join(fixture,'survived.txt'),'survived');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),report={status:'PASS',checks:1,code:0,survived:true,host:binary,hostSha256:hash(await fs.readFile(binary)),appArchiveSha256:hash(await fs.readFile(archive)),fixture,isolated:{RAICHI_PREVIEW_DATA:path.join(fixture,'data'),APPDATA:path.join(fixture,'roaming'),LOCALAPPDATA:path.join(fixture,'local')},output:'{"javaPid":123,"brokerPid":456}\n'},names=[];
await verifyPackagedWrapperProof(report,binary,archive);names.push('Exact candidate bytes and isolated completed Java proof are accepted');
for(const[name,changed,pattern]of[
 ['Source-only Electron proof cannot accept another executable',{host:path.join(fixture,'stock-electron.exe')},/different executable/],
 ['A changed executable rejects',{hostSha256:'0'.repeat(64)},/differs/],
 ['A changed app archive rejects',{appArchiveSha256:'0'.repeat(64)},/differs/],
 ['A failed host rejects',{code:1},/did not PASS/],
 ['A live unfinished Java child rejects',{survived:false},/did not PASS/],
 ['A personal app-data directory rejects',{isolated:{...report.isolated,APPDATA:path.dirname(fixture)}},/isolate/],
 ['A substitute broker PID cannot stand in for Java',{output:'{"javaPid":123,"brokerPid":123}\n'},/distinct/],
 ['Missing exact process proof rejects',{output:''},/distinct/]
]){await assert.rejects(()=>verifyPackagedWrapperProof({...report,...changed},binary,archive),pattern);names.push(name);}
await fs.writeFile(path.join(fixture,'survived.txt'),'not finished');await assert.rejects(()=>verifyPackagedWrapperProof(report,binary,archive),/marker/);names.push('A changed private Java completion marker rejects');
const result={status:'PASS',checks:names.length,names,fixture,scope:'Synthetic rejection checks for exact packaged wrapper proof. This does not execute or accept a packaged candidate.',timestamp:new Date().toISOString()};await fs.writeFile(path.join(fixture,'report.json'),JSON.stringify(result,null,2)+'\n');await fs.writeFile(path.resolve('../verification/java-wrapper-package-gate.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
