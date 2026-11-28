import type {BrowserWindow} from 'electron';
import {promises as fs} from 'node:fs';
import path from 'node:path';
/** Normal desktop/GPU startup using only the caller's isolated workspace. */
export async function checkVisibleStartup(window:BrowserWindow,directory:string,version:string,offscreen:boolean){
  if(offscreen)throw new Error('Visible startup must use the normal desktop renderer.');
  const deadline=Date.now()+20000;let renderer:any;
  while(Date.now()<deadline){
    renderer=await window.webContents.executeJavaScript(`(async()=>{if(!document.querySelector('h1')||!window.raichi)return {ready:false};const reply=await window.raichi.request('workspace:get');return {ready:reply.ok,heading:document.querySelector('h1')?.textContent,logoOnly:document.querySelector('.brand')?.textContent?.trim()==='R',runtimeVersion:reply.value?.runtime?.version}})()`);
    if(renderer?.ready)break;await new Promise(resolve=>setTimeout(resolve,100));
  }
  if(!renderer?.ready||renderer.runtimeVersion!==version||!renderer.logoOnly)throw new Error('Normal visible renderer did not initialize.');
  await window.webContents.executeJavaScript('Promise.race([document.fonts.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error("Fonts timed out")),10000))])');
  await new Promise(resolve=>setTimeout(resolve,900));
  const visible=window.isVisible(),minimized=window.isMinimized(),bounds=window.getBounds();
  if(!visible||minimized||bounds.width<400||bounds.height<300)throw new Error('Normal launcher window is not visible.');
  const capture=await window.webContents.capturePage();if(capture.isEmpty())throw new Error('Normal window capture is empty.');
  await fs.writeFile(path.join(directory,'normal-visible-startup.png'),capture.toPNG());
  await fs.writeFile(path.join(directory,'normal-visible-startup.json'),JSON.stringify({status:'PASS',version,offscreen:false,visible,minimized,bounds,renderer,scope:'Actual normal desktop/GPU window with isolated data; page, IPC, fonts, version and visible capture. No game launch.'},null,2)+'\n');
  if(process.argv.includes('--check-trial-features')){const {checkTrialFeatures}=await import('./check-trial-features');await checkTrialFeatures(window,directory);}
}
