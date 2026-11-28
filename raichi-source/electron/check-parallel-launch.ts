import {spawn} from 'node:child_process';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {BrowserWindow} from 'electron';
import type {GameSession} from '../src/shared/contracts';
import type {LaunchService} from './game/launch';

export async function checkParallelLaunch(window:BrowserWindow,launches:LaunchService,directory:string){
  const run=(code:string)=>window.webContents.executeJavaScript(code);
  const wait=async<T>(label:string,check:()=>T|Promise<T>,timeout=12000)=>{
    const deadline=Date.now()+timeout;
    while(Date.now()<deadline){const value=await check();if(value)return value;await new Promise(resolve=>setTimeout(resolve,250));}
    throw Error(label);
  };
  const click=(selector:string,label:string)=>run(`(()=>{
    const button=[...document.querySelectorAll(${JSON.stringify(selector)})].find(row=>row.textContent.trim()===${JSON.stringify(label)});
    if(!button||button.disabled)throw Error('Unavailable: '+${JSON.stringify(label)});
    button.click();
  })()`);
  const typeName=(value:string)=>run(`(()=>{
    const input=document.querySelector('dialog[open] input[maxlength="16"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(value)});
    input.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  const ready=(name:string)=>wait<GameSession|undefined>('Minecraft title screen not reached for '+name,()=>{
    const session=launches.list().find(row=>row.playerName===name);
    if(session?.state==='failed')throw Error(name+' failed: '+session.error);
    return session?.state==='running'&&session.stage==='Minecraft is ready'?session:undefined;
  },240000);
  const reopen=async()=>{
    await new Promise<void>((resolve,reject)=>{
      const app=spawn(process.execPath,[],{windowsHide:true,stdio:'ignore'});
      app.once('error',reject);app.once('close',code=>code===0?resolve():reject(Error('Reopening Raichi failed: '+code)));
    });
    await wait('Raichi did not restore when opened again',()=>window.isVisible()&&!window.isMinimized());
  };
  const names=['RaichiPrimary','RaichiAltOne','RaichiAltTwo'];
  const fixtureOptions='onboardAccessibility:false\npauseOnLostFocus:false\nrenderDistance:2\nmaxFps:20\n';
  const prepare=async(directory:string)=>{
    await fs.mkdir(directory,{recursive:true});
    await fs.writeFile(path.join(directory,'options.txt'),fixtureOptions,{flag:'wx'}).catch(error=>{if(error.code!=='EEXIST')throw error;});
  };
  const selectHome=(profileId:string)=>run(`(()=>{const select=document.querySelector('.home-setup-profile select');select.value=${JSON.stringify(profileId)};select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  const windowState=()=>({visible:window.isVisible(),minimized:window.isMinimized(),focused:window.isFocused()});
  window.on('minimize',()=>console.log('Window minimized '+JSON.stringify(windowState())));
  window.on('restore',()=>console.log('Window restored '+JSON.stringify(windowState())));
  try{
    const java=(await launches.java()).find(version=>version.major===21);
    const {primary,independent,shared}=await run(`(async()=>{
      const send=async(channel,input)=>{const reply=await window.raichi.request(channel,input);if(!reply.ok)throw Error(reply.error.message);return reply.value;};
      const create=async(name,shared,playerName)=>{
        const row=await send('profiles:create',{name,version:'1.21.11',loader:'fabric',shared,playerName});
        return send('launch:settings',{profileId:row.id,settings:{...row.launch,memoryMb:1280,minMemoryMb:256,width:720,height:480,javaPath:${JSON.stringify(java?.path??'')}},client:false});
      };
      const primary=await create('Parallel launch fixture',true,'RaichiPrimary');
      const independent=await create('Existing independent setup',false,'RaichiAltOne');
      const shared=await create('Existing shared setup',true,'RaichiAltTwo');
      await send('preferences:set',{homeProfileId:primary.id});return {primary,independent,shared};
    })()`);
    if(primary.gameDirectory!==shared.gameDirectory||primary.gameDirectory===independent.gameDirectory)throw Error('The fixture did not create one independent and two shared profiles.');
    await prepare(primary.gameDirectory);
    await prepare(independent.gameDirectory);
    const settingsMarker=path.join(primary.gameDirectory,'config','raichi-fixture.json');
    const worldMarker=path.join(primary.gameDirectory,'saves','Keep Original World','fixture.txt');
    await fs.mkdir(path.dirname(settingsMarker),{recursive:true});
    await fs.mkdir(path.dirname(worldMarker),{recursive:true});
    await fs.writeFile(settingsMarker,'{"fixture":true}');
    await fs.writeFile(worldMarker,'Original world data');
    const initialProfiles=launches.repository.snapshot().profiles.map(row=>row.id).sort();
    await wait('Home did not load the test profile',()=>run("Boolean(document.querySelector('.home-play-actions button.primary'))"));
    await wait('The first-launch guide did not appear',()=>run("Boolean(document.querySelector('dialog[open] .launcher-guide'))"));
    await click('dialog:has(.launcher-guide) footer button','Skip');
    await wait('Skipping the first-launch guide did not persist',()=>!launches.repository.snapshot().preferences.welcomeTutorial||launches.repository.snapshot().preferences.welcomeTutorial==='complete');
    await wait('The first-launch guide did not dismiss',()=>run("!document.querySelector('.launcher-guide')"));
    await selectHome(primary.id);
    await click('.home-play-actions button','Play');
    await click('dialog[open] footer button','Start local session');
    console.log('Primary launch requested '+JSON.stringify(windowState()));
    await wait('Raichi did not minimize while Minecraft was visible',()=>window.isMinimized(),240000);
    const first=await ready(names[0]);
    console.log('Primary reached the title screen and Raichi minimized.');
    await reopen();
    for(const {target,name,separated} of [{target:independent,name:names[1],separated:false},{target:shared,name:names[2],separated:true}]){
      await selectHome(target.id);
      await wait('The selected home profile did not render',()=>run(`document.querySelector('.home-setup-profile select')?.value===${JSON.stringify(target.id)}&&document.querySelector('.home-play-actions button.primary')?.textContent.trim()==='Play'`));
      await click('.home-play-actions button','Play');
      await wait('The normal Play dialog did not open',()=>run("Boolean(document.querySelector('dialog[open][aria-label=\"Play Minecraft\"]'))"));
      if(!await run(`document.querySelector('dialog[open] .launch-summary h3')?.textContent===${JSON.stringify(target.name)}`))throw Error('Normal Play did not retain the chosen profile.');
      if(await run("document.querySelector('dialog[open] input[maxlength=\"16\"]').value")!==name)throw Error('Normal Play did not remember this profile’s saved local player.');
      if(await run("Boolean(document.querySelector('dialog[open] .parallel-launch'))"))throw Error('Normal Play opened the alternate-profile workflow.');
      const code=await run(`window.raichi.request('launch:start',{profileId:${JSON.stringify(target.id)},mode:'local',playerName:'raichiprimary'}).then(reply=>reply.ok?'UNEXPECTED_START':reply.error.code)`);
      if(code!==(separated?'GAME_FOLDER_BUSY':'LOCAL_PLAYER_BUSY'))throw Error('Launch safeguards returned the wrong result: '+code);
      await typeName('raichiprimary');
      if(!await run("document.querySelector('dialog[open] footer button.primary')?.disabled"))throw Error('Raichi accepted a duplicate running player name.');
      await typeName(name);
      await click('dialog[open] footer button','Start local session');
      const entered=await wait('The alternate did not start preparing',()=>launches.list().find(row=>row.playerName===name));
      const alt=launches.repository.profile(entered.profileId);
      if(alt.id!==target.id||(alt.gameDirectory!==target.gameDirectory)!==separated)throw Error('Normal Play used the wrong profile or folder for '+name);
      if(JSON.stringify(launches.repository.snapshot().profiles.map(row=>row.id).sort())!==JSON.stringify(initialProfiles))throw Error('Normal Play created or removed a profile.');
      if(separated){
        if(await fs.readFile(path.join(alt.gameDirectory,'config','raichi-fixture.json'),'utf8')!=='{"fixture":true}')throw Error('The existing shared profile’s mod settings were lost.');
        if(await fs.readFile(worldMarker,'utf8')!=='Original world data')throw Error('The original shared world was changed.');
        const copiedWorld=await fs.stat(path.join(alt.gameDirectory,'saves','Keep Original World')).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;});
        if(copiedWorld)throw Error('The shared world was copied while another game was open.');
      }
      await ready(name);
      await wait('Raichi did not minimize for the next visible game',()=>window.isMinimized(),15000);
      console.log(name+' reached the title screen.');
      await reopen();
    }
    const playing=launches.list().filter(row=>names.includes(row.playerName??'')&&row.state==='running');
    if(playing.length!==3||new Set(playing.map(row=>row.pid)).size!==3||new Set(playing.map(row=>launches.repository.profile(row.profileId).gameDirectory)).size!==3||!playing.some(row=>row.id===first!.id))throw Error('Three isolated local players were not running at the same time.');
    await fs.writeFile(path.join(directory,'parallel-launch-packaged.json'),JSON.stringify({result:'PASS',minimized:true,reopened:true,normalPlay:{existingIndependent:true,sharedFolderIsolation:true,duplicateLocalNameBlocked:true,noDuplicateProfiles:true,minimizedEachLaunch:true,retainedSharedConfig:true,retainedOriginalWorld:true},players:playing.map(row=>({name:row.playerName,pid:row.pid,profileId:row.profileId})),scope:'Three existing Fabric profiles started from the regular Play dialog after reopening Raichi. Profile counts and IDs were unchanged.'},null,2));
  }catch(error){
    console.error(JSON.stringify({window:windowState(),preferences:launches.repository.snapshot().preferences.gameWindowBehavior,sessions:launches.list().map(row=>({name:row.playerName,state:row.state,stage:row.stage,pid:row.pid}))}));
    throw error;
  }finally{
    for(const row of launches.list())if(['checking','resolving','preparing','starting','running'].includes(row.state))await launches.cancel(row.id).catch(()=>{});
    await wait('Disposable game cleanup did not finish',()=>!launches.hasActiveSessions(),12000).catch(()=>{});
  }
}
