import {build} from 'esbuild';
import {API} from 'typescript/unstable/sync';
import {isInterfaceDeclaration,isCaseClause,isStringLiteral} from 'typescript/unstable/ast';
import vm from 'node:vm';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const api=new API({cwd:process.cwd()}),handlers=new Set();let channels;
try{const snapshot=api.updateSnapshot({openProjects:[path.resolve('tsconfig.json')]}),project=snapshot.getProject(path.resolve('tsconfig.json')),contracts=project.program.getSourceFile(path.resolve('src/shared/contracts.ts'));
const declaration=contracts.statements.find(statement=>isInterfaceDeclaration(statement)&&statement.name.text==='RequestMap');
channels=project.checker.getPropertiesOfType(project.checker.getTypeAtLocation(declaration.name)).map(symbol=>symbol.name).sort();
const main=project.program.getSourceFile(path.resolve('electron/main.ts'));
function visit(node){if(isCaseClause(node)&&isStringLiteral(node.expression)&&node.expression.text.includes(':'))handlers.add(node.expression.text);node.forEachChild(visit);}visit(main);
}finally{api.close();}
assert.ok(channels.length>200,'The contract must enumerate the complete renderer bridge, including inherited feature requests.');
let bridge;const invocations=[],electron={contextBridge:{exposeInMainWorld(name,value){assert.equal(name,'raichi');bridge=value;}},ipcRenderer:{invoke(...args){invocations.push(args);return Promise.resolve({ok:true,value:'fixture'});}},webUtils:{getPathForFile(){return'C:\\fixture\\content.jar';}}};
const output=await build({entryPoints:['electron/preload.ts'],bundle:true,platform:'node',format:'cjs',external:['electron'],write:false,logLevel:'silent'});
vm.runInNewContext(output.outputFiles[0].text,{require(name){assert.equal(name,'electron');return electron;},exports:{},module:{exports:{}},console},{filename:'real-bundled-preload.cjs'});
assert.ok(Object.isFrozen(bridge));
const missing=[];for(const channel of channels){const before=invocations.length;const result=await bridge.request(channel,undefined);if(!result.ok||invocations.length!==before+1)missing.push(channel);else assert.deepEqual(invocations.at(-1),['raichi:request',channel,undefined]);}
assert.deepEqual(missing,[],'Every declared renderer action must pass through the actual preload bridge.');
for(const channel of ['unknown:action','profiles:delete','externalImport:erase','contentTransfer:copySource']){const count=invocations.length;assert.equal((await bridge.request(channel,{})).error.code,'UNKNOWN_ACTION');assert.equal(invocations.length,count);}
assert.deepEqual(channels.filter(channel=>!handlers.has(channel)),[],'Every renderer contract action must have a main-process handler.');
assert.deepEqual([...handlers].filter(channel=>!channels.includes(channel)),[],'Main-process actions must remain declared in the typed renderer contract.');
const report={result:'PASS',channels:channels.length,checks:['Every typed request (including interface extensions) reaches IPC through the bundled production preload.','Undeclared and removed requests are rejected without invoking IPC.','The production main-process switch and renderer contract have identical action coverage.']};
await fs.mkdir('../verification',{recursive:true});await fs.writeFile('../verification/preload-contract.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
