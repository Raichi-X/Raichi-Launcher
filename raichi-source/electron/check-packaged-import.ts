import type {BrowserWindow} from 'electron';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';

/** Exercise the renderer drop handlers with files backed by real Windows paths. */
export async function checkPackagedImports(window:BrowserWindow,fixture:string,gameDirectory:string){
  const inputs=path.join(fixture,'import-inputs');
  const world=path.join(inputs,'Fixture Drop World');
  await fs.mkdir(world,{recursive:true});
  const worldName=Buffer.from('Fixture Drop World','utf8');
  const nbt=gzipSync(Buffer.concat([
    Buffer.from([10,0,0,10,0,4]),Buffer.from('Data'),Buffer.from([8,0,9]),Buffer.from('LevelName'),
    Buffer.from([0,worldName.length]),worldName,Buffer.from([0,0]),
  ]));
  const emptyZip=Buffer.from('504b0506000000000000000000000000000000000000','hex');
  const cases=[
    {tab:'Mods',directory:'mods',file:'fixture.jar',bytes:emptyZip},
    {tab:'Resource packs',directory:'resourcepacks',file:'fixture-pack.zip',bytes:emptyZip},
    {tab:'Shaders',directory:'shaderpacks',file:'fixture-shader.zip',bytes:emptyZip},
    {tab:'Schematics',directory:'schematics',file:'fixture.nbt',bytes:nbt},
    {tab:'Configuration',directory:'config',file:'fixture.json',bytes:Buffer.from('{"example":true}\n')},
    {tab:'Worlds',directory:'saves',file:'Fixture Drop World/level.dat',bytes:nbt},
  ];
  const relativeGamePath=path.relative(fixture,gameDirectory);
  if(!relativeGamePath||path.isAbsolute(relativeGamePath)||relativeGamePath==='..'||relativeGamePath.startsWith('..'+path.sep))throw Error('Import verification requires a disposable instance.');
  const evaluate=(source:string)=>window.webContents.executeJavaScript(source);
  const bridge=window.webContents.debugger;
  const checked=[];
  bridge.attach('1.3');
  try{
    for(const test of cases){
      const source=path.join(inputs,test.file),destination=path.join(gameDirectory,test.directory,test.file);
      await fs.writeFile(source,test.bytes,{flag:'wx'});
      await evaluate(`(()=>{
        const tab=[...document.querySelectorAll('[aria-label="Profile sections"] button')].find(row=>row.textContent.trim()===${JSON.stringify(test.tab)});
        if(!tab)throw Error('Content tab missing');
        tab.click();
        const file=document.createElement('input');file.type='file';file.id='raichi-import-fixture';file.hidden=true;document.body.append(file);
      })()`);
      const tree=await bridge.sendCommand('DOM.getDocument');
      const input=await bridge.sendCommand('DOM.querySelector',{nodeId:tree.root.nodeId,selector:'#raichi-import-fixture'});
      await bridge.sendCommand('DOM.setFileInputFiles',{nodeId:input.nodeId,files:[source]});
      await evaluate(`(()=>{
        const file=document.getElementById('raichi-import-fixture'),target=document.querySelector('.tab-page');
        if(file.files.length!==1||!target)throw Error('The fixture file did not reach the production tab');
        const transfer=new DataTransfer();transfer.items.add(file.files[0]);
        target.dispatchEvent(new DragEvent('dragenter',{dataTransfer:transfer,bubbles:true,cancelable:true}));
        target.dispatchEvent(new DragEvent('drop',{dataTransfer:transfer,bubbles:true,cancelable:true}));
        file.remove();
      })()`);
      const deadline=Date.now()+4500;
      let copied:Buffer|undefined;
      while(Date.now()<deadline){
        copied=await fs.readFile(destination).catch(error=>{if(!['ENOENT','EBUSY'].includes(error.code))throw error;return undefined;});
        if(copied?.equals(test.bytes))break;
        await new Promise(resolve=>setTimeout(resolve,120));
      }
      if(!copied?.equals(test.bytes)||!(await fs.readFile(source)).equals(test.bytes)){
        const detail=await evaluate("document.querySelector('.toast')?.textContent");
        throw Error('The packaged '+test.tab+' drop did not preserve the file bytes: '+detail);
      }
      checked.push(test.tab);
    }
  }finally{
    await evaluate("document.getElementById('raichi-import-fixture')?.remove()").catch(()=>{});
    bridge.detach();
  }
  return checked;
}
