import type { BrowserWindow } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';

// This development diagnostic runs only our own renderer in an unseen test window.
// It never sends mouse/keyboard input or controls an existing desktop application.
export async function verify(window:BrowserWindow){
  const output=path.resolve('docs/renderer-verification');await fs.mkdir(output,{recursive:true});
  const observations:unknown[]=[];
  for(const section of ['home','profiles','settings','client','mission','skins','servers']){
    await window.webContents.executeJavaScript(`location.hash=${JSON.stringify(section)}`);
    await window.webContents.executeJavaScript('document.fonts.ready');
    await new Promise(resolve=>setTimeout(resolve,700));
    // Hidden offscreen composition can postpone animation frames while Minecraft
    // is starting. This diagnostic checks the final layout, not motion smoothness.
    await window.webContents.executeJavaScript('document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).forEach(a=>a.finish())');
    await new Promise(resolve=>setTimeout(resolve,100));
    const result=await window.webContents.executeJavaScript(`(()=>{const main=document.querySelector('main'),heading=document.querySelector('h1'),page=document.querySelector('.page'),search=document.querySelector('.page .search-field input'),input=search?.getBoundingClientRect(),field=search?.closest('.search-field')?.getBoundingClientRect();return {section:${JSON.stringify(section)},heading:heading?.textContent,font:heading?getComputedStyle(heading).fontFamily:null,weight:heading?getComputedStyle(heading).fontWeight:null,pageOpacity:page?Number(getComputedStyle(page).opacity):0,selectedNavigation:document.querySelector('.rail-button[aria-current]')?.getAttribute('aria-label'),viewport:main?{width:main.clientWidth,height:main.clientHeight,overflow:getComputedStyle(main).overflowY}:null,search:input&&field?{height:input.height,fieldHeight:field.height,centerOffset:Math.abs((input.y+input.height/2)-(field.y+field.height/2))}:null,rail:document.querySelectorAll('.rail-button').length,text:page?.innerText.slice(0,800)}})()`);
    if(!result.heading||result.weight!=='700'||result.rail!==10)throw new Error(`Renderer verification failed on ${section}.`);
    if(result.search&&result.search.centerOffset>1)throw new Error(`Search text box is misaligned on ${section}.`);
    if(result.pageOpacity<0.99)throw new Error(`The page transition has not completed on ${section}.`);
    if(section==='home'){
      await window.webContents.executeJavaScript("document.querySelector('dialog:has(.launcher-guide) footer button')?.click()");
      await new Promise(r=>setTimeout(r,160));
      await window.webContents.executeJavaScript("document.querySelector('.launch-control .primary').click()");await new Promise(r=>setTimeout(r,300));
      const launch=await window.webContents.executeJavaScript("(()=>{const d=document.querySelector('dialog');return {title:d?.querySelector('h2')?.textContent,explicitLocal:d?.textContent.includes('Start local session'),name:d?.querySelector('input')?.value,available:!!window.raichi.onLaunchChanged}})()");
      if(launch.title!=='Play Minecraft'||!launch.explicitLocal||!launch.available)throw new Error(`Local launch dialog failed: ${JSON.stringify(launch)}`);
      await window.webContents.executeJavaScript("document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).forEach(a=>a.finish())");await fs.writeFile(path.join(output,'launch-dialog.png'),(await window.webContents.capturePage()).toPNG());await window.webContents.executeJavaScript("document.querySelector('dialog header button').click()");result.launchDialog=launch;
    }
    if(section==='settings'){
      const appearanceImage=await window.webContents.capturePage();await fs.writeFile(path.join(output,'settings.png'),appearanceImage.toPNG());
      await window.webContents.executeJavaScript("Array.from(document.querySelectorAll('.settings-nav button')).find(b=>b.textContent==='Online setup').click()");
      for(let attempt=0;attempt<20;attempt++){if(await window.webContents.executeJavaScript("!!document.querySelector('.setup-id-form input')"))break;await new Promise(resolve=>setTimeout(resolve,150));}
      const setup=await window.webContents.executeJavaScript("window.raichi.request('setup:get',undefined)");
      if(setup.value?.signIn!=='not-configured')throw new Error('Renderer setup fixture should not contain a Microsoft registration.');
      await window.webContents.executeJavaScript("(()=>{const i=document.querySelector('.setup-id-form input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'not-an-id');i.dispatchEvent(new Event('input',{bubbles:true}));})()");
      await new Promise(resolve=>setTimeout(resolve,100));await window.webContents.executeJavaScript("document.querySelector('.setup-id-form button').click()");
      await new Promise(resolve=>setTimeout(resolve,250));
      if(!await window.webContents.executeJavaScript("document.querySelector('.setup-error')?.textContent.includes('Application (client) ID')"))throw new Error('Invalid public ID did not show a useful inline error.');
      await window.webContents.executeJavaScript("(()=>{const i=document.querySelector('.setup-id-form input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'12345678-1234-1234-1234-123456789abc');i.dispatchEvent(new Event('input',{bubbles:true}));})()");
      await new Promise(resolve=>setTimeout(resolve,100));await window.webContents.executeJavaScript("document.querySelector('.setup-id-form button').click()");
      await new Promise(resolve=>setTimeout(resolve,300));const saved=await window.webContents.executeJavaScript("window.raichi.request('setup:get',undefined)");
      if(saved.value?.clientIdSource!=='local'||saved.value.microsoftClientId!=='12345678-1234-1234-1234-123456789abc')throw new Error('Public ID did not persist through the setup form.');
      await window.webContents.executeJavaScript("(()=>{const i=document.querySelector('.setup-id-form input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'');i.dispatchEvent(new Event('input',{bubbles:true}));})()");
      await new Promise(resolve=>setTimeout(resolve,100));await window.webContents.executeJavaScript("document.querySelector('.setup-id-form button').click()");
      await new Promise(resolve=>setTimeout(resolve,300));const cleared=await window.webContents.executeJavaScript("window.raichi.request('setup:get',undefined)");
      if(cleared.value?.signIn!=='not-configured')throw new Error('The fixture ID was not cleared.');
      await window.webContents.executeJavaScript("document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).forEach(a=>a.finish())");
      await new Promise(resolve=>setTimeout(resolve,350));
      const setupLayout=await window.webContents.executeJavaScript("(()=>{const i=document.querySelector('.setup-id-form input'),b=document.querySelector('.setup-id-form button');return {inputHeight:i?.getBoundingClientRect().height,buttonHeight:b?.getBoundingClientRect().height,steps:document.querySelectorAll('.setup-steps li').length}})()");
      if(setupLayout.inputHeight!==42||setupLayout.buttonHeight!==42||setupLayout.steps!==3)throw new Error(`Setup layout failed: ${JSON.stringify(setupLayout)}`);
      const setupImage=await window.webContents.capturePage();await fs.writeFile(path.join(output,'online-setup.png'),setupImage.toPNG());
      result.onlineSetup={initial:'not-configured',invalidIdRejected:true,save:true,clear:true,...setupLayout};observations.push(result);continue;
    }
    if(section==='profiles'){
      const originalImage=await window.webContents.capturePage();await fs.writeFile(path.join(output,'profiles.png'),originalImage.toPNG());
      await window.webContents.executeJavaScript("document.querySelector('.heading-actions button').click()");
      await new Promise(resolve=>setTimeout(resolve,300));
      await window.webContents.executeJavaScript("(()=>{const i=document.querySelector('dialog .field-label input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Renderer verification profile');i.dispatchEvent(new Event('input',{bubbles:true}));})()");
      await new Promise(resolve=>setTimeout(resolve,150));
      await window.webContents.executeJavaScript("document.querySelector('dialog footer .primary').click()");
      await new Promise(resolve=>setTimeout(resolve,400));
      await window.webContents.executeJavaScript("document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).forEach(a=>a.finish())");
      const wizard=await window.webContents.executeJavaScript("(()=>{const picker=document.querySelector('.version-picker');return {step:document.querySelector('.wizard-steps [aria-current] strong')?.textContent,cards:picker?.querySelectorAll('button').length,columns:picker?getComputedStyle(picker).gridTemplateColumns:null}})()");
      if(wizard.step!=='Minecraft version'||wizard.cards!==8||wizard.columns.split(' ').length!==4)throw new Error(`Version wizard failed: ${JSON.stringify(wizard)}`);
      await new Promise(resolve=>setTimeout(resolve,350));const versionImage=await window.webContents.capturePage();await fs.writeFile(path.join(output,'profile-versions.png'),versionImage.toPNG());
      await window.webContents.executeJavaScript("document.querySelector('dialog footer .primary').click()");
      await new Promise(resolve=>setTimeout(resolve,300));
      await window.webContents.executeJavaScript("document.querySelector('.loader-picker button:nth-child(2)').click()");
      await new Promise(resolve=>setTimeout(resolve,150));
      await window.webContents.executeJavaScript("document.querySelector('dialog footer .primary').click()");
      for(let attempt=0;attempt<40;attempt++){const ready=await window.webContents.executeJavaScript("document.querySelector('.profile-detail-hero h1')?.textContent==='Renderer verification profile'");if(ready)break;await new Promise(resolve=>setTimeout(resolve,150));}
      const created=await window.webContents.executeJavaScript("window.raichi.request('workspace:get',undefined)");
      const profile=created.value?.profiles.find((p:any)=>p.name==='Renderer verification profile');
      if(!profile||profile.loader!=='fabric'||profile.version!=='1.21.11')throw new Error('The wizard did not persist the selected profile through the real IPC service.');
      result.creationWizard={...wizard,created:true,loader:profile.loader,version:profile.version};
      observations.push(result);continue;
    }
    if(section==='servers'){
      const entries=await window.webContents.executeJavaScript("document.querySelectorAll('.server-card').length");
      if(entries!==3)throw new Error(`Expected three fixture servers, got ${entries}.`);
      await window.webContents.executeJavaScript("document.querySelector('.heading-actions button').click()");
      await new Promise(resolve=>setTimeout(resolve,350));
      // An unseen offscreen window can defer compositor animation frames. Finish
      // finite animations for the review image only; this does not test smoothness.
      await window.webContents.executeJavaScript("document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).forEach(a=>a.finish())");
      await new Promise(resolve=>setTimeout(resolve,350));
      const dialog=await window.webContents.executeJavaScript("(()=>{const d=document.querySelector('dialog'),i=d?.querySelector('input');return {open:d?.open,title:d?.querySelector('h2')?.textContent,inputHeight:i?.getBoundingClientRect().height,opacity:d?Number(getComputedStyle(d).opacity):0}})()");
      if(!dialog.open||dialog.title!=='Add server'||Math.abs(dialog.inputHeight-42)>.75||dialog.opacity<.99)throw new Error(`The server dialog did not open correctly: ${JSON.stringify(dialog)}`);
      const dialogImage=await window.webContents.capturePage();await fs.writeFile(path.join(output,'server-dialog.png'),dialogImage.toPNG());
      await window.webContents.executeJavaScript("document.querySelector('dialog header button').click()");
      await new Promise(resolve=>setTimeout(resolve,300));result.serverDialog=dialog;result.serverCards=entries;
    }
    if(section==='skins'){
      for(let attempt=0;attempt<30;attempt++){const ready=await window.webContents.executeJavaScript("!!document.querySelector('.player-stage canvas')&&!document.querySelector('.player-loading')");if(ready)break;await new Promise(resolve=>setTimeout(resolve,250));}
      const preview=await window.webContents.executeJavaScript("(()=>{const c=document.querySelector('.player-stage canvas');return {ready:!!c&&!document.querySelector('.player-loading'),width:c?.width,height:c?.height,cards:document.querySelectorAll('.skin-card').length,columns:getComputedStyle(document.querySelector('.skin-grid')).gridTemplateColumns}})()");
      if(!preview.ready||preview.width<100||preview.height<100||preview.cards!==4)throw new Error(`The 3D skin preview did not load: ${JSON.stringify(preview)}`);
      result.preview=preview;
      await new Promise(resolve=>setTimeout(resolve,600));
    }
    const image=await window.webContents.capturePage();await fs.writeFile(path.join(output,`${section}.png`),image.toPNG());observations.push(result);
  }
  await window.webContents.executeJavaScript("location.hash='discover'");
  for(let i=0;i<40;i++){if(await window.webContents.executeJavaScript("!!document.querySelector('.project-card')"))break;await new Promise(r=>setTimeout(r,150));}
  await window.webContents.executeJavaScript("document.querySelector('.project-card').click()");
  for(let i=0;i<40;i++){if(await window.webContents.executeJavaScript("!!document.querySelector('.project-install-card select')"))break;await new Promise(r=>setTimeout(r,150));}
  const projectDetails=await window.webContents.executeJavaScript("(()=>{const p=document.querySelector('.project-details');return {heading:p?.querySelector('h1')?.textContent,weight:p?getComputedStyle(p.querySelector('h1')).fontWeight:null,tabs:p?.querySelectorAll('.tabs button').length,unsafeExecuted:window.shouldNotExecute===true,htmlElements:p?.querySelectorAll('.project-rich-text script').length,columns:p?getComputedStyle(p.querySelector('.project-detail-grid')).gridTemplateColumns:null}})()");
  if(projectDetails.heading!=='Raichi Widget Example'||projectDetails.weight!=='700'||projectDetails.tabs!==3||projectDetails.unsafeExecuted||projectDetails.htmlElements!==0)throw new Error(`Project renderer failed: ${JSON.stringify(projectDetails)}`);
  await new Promise(r=>setTimeout(r,350));await fs.writeFile(path.join(output,'project-details.png'),(await window.webContents.capturePage()).toPNG());
  await window.webContents.executeJavaScript("Array.from(document.querySelectorAll('.project-body .tabs button')).find(b=>b.textContent.includes('Versions')).click()");
  await new Promise(r=>setTimeout(r,250));
  if(!await window.webContents.executeJavaScript("document.querySelector('.project-rich-text')?.textContent.includes('First release')"))throw new Error('Changelog did not render on the versions page.');
  await window.webContents.executeJavaScript("document.querySelector('.project-install-card .primary').click()");
  for(let i=0;i<40;i++){if(await window.webContents.executeJavaScript("!!document.querySelector('dialog .plan-files')"))break;await new Promise(r=>setTimeout(r,150));}
  await window.webContents.executeJavaScript("document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).forEach(a=>a.finish())");await new Promise(r=>setTimeout(r,300));
  const review=await window.webContents.executeJavaScript("(()=>{const d=document.querySelector('dialog');return {title:d?.querySelector('h2')?.textContent,files:d?.querySelectorAll('.plan-files>div').length,blocked:!!d?.querySelector('.compatibility-blockers'),installEnabled:d?.querySelector('footer .primary')?.disabled===false}})()");
  if(review.title!=='Review installation'||review.files!==2||review.blocked||!review.installEnabled)throw new Error(`Install review failed: ${JSON.stringify(review)}`);
  await fs.writeFile(path.join(output,'install-review.png'),(await window.webContents.capturePage()).toPNG());
  await window.webContents.executeJavaScript("document.querySelector('dialog footer .primary').click()");
  for(let i=0;i<50;i++){const jobs=await window.webContents.executeJavaScript("window.raichi.request('downloads:list',undefined)");if(jobs.value?.some((j:any)=>j.state==='successful'))break;await new Promise(r=>setTimeout(r,150));}
  const jobs=await window.webContents.executeJavaScript("window.raichi.request('downloads:list',undefined)");
  if(!jobs.value?.some((j:any)=>j.state==='successful'&&j.title==='Raichi Widget Example'))throw new Error('Fixture content did not install through the actual renderer/IPC queue.');
  for(let i=0;i<25;i++){if(await window.webContents.executeJavaScript("!!document.querySelector('.download-job[data-state=successful]')"))break;await new Promise(r=>setTimeout(r,150));}
  await window.webContents.executeJavaScript("document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).forEach(a=>a.finish())");await new Promise(r=>setTimeout(r,300));
  await fs.writeFile(path.join(output,'downloads.png'),(await window.webContents.capturePage()).toPNG());
  await window.webContents.executeJavaScript("document.querySelector('dialog header button').click()");
  observations.push({section:'discover',projectDetails,review,installedThroughIPC:true,jobState:'successful',scope:'Deterministic fake content installed only into the disposable renderer fixture.'});
  await window.webContents.executeJavaScript("location.hash='profiles'");await new Promise(r=>setTimeout(r,350));
  await window.webContents.executeJavaScript("document.querySelector('.profile-cover').click()");await new Promise(r=>setTimeout(r,250));
  await window.webContents.executeJavaScript("Array.from(document.querySelectorAll('.tabs button')).find(b=>b.textContent==='Settings').click()");await new Promise(r=>setTimeout(r,300));
  const launchSettings=await window.webContents.executeJavaScript("(()=>{const panel=document.querySelector('.launch-settings');return {panels:panel?.querySelectorAll('.panel').length,weight:panel?getComputedStyle(panel.querySelector('h2')).fontWeight:null,columns:panel?getComputedStyle(panel.querySelector('.launch-setting-grid')).gridTemplateColumns:null,play:document.querySelector('.profile-detail-hero .launch-control .primary')?.textContent}})()");
  if(launchSettings.panels!==4||launchSettings.weight!=='700'||launchSettings.play!=='Play')throw new Error(`Launch settings renderer failed: ${JSON.stringify(launchSettings)}`);
  await window.webContents.executeJavaScript("(()=>{const i=document.querySelector('.launch-settings input[type=number]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'6144');i.dispatchEvent(new Event('input',{bubbles:true}));})()");await new Promise(r=>setTimeout(r,100));
  await window.webContents.executeJavaScript("document.querySelector('.launch-settings .section-heading .primary').click()");await new Promise(r=>setTimeout(r,400));
  const savedLaunch=await window.webContents.executeJavaScript("window.raichi.request('workspace:get',undefined)");if(!savedLaunch.value.profiles.some((p:any)=>p.launch?.memoryMb===6144))throw new Error('Launch settings did not persist through their real form and IPC.');
  const retained=await window.webContents.executeJavaScript("document.querySelector('.tabs [aria-current=page]')?.textContent");if(retained!=='Settings')throw new Error('Saving launch settings reset the selected profile tab: '+retained);
  await window.webContents.executeJavaScript("document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).forEach(a=>a.finish())");window.webContents.invalidate();await new Promise(r=>setTimeout(r,800));await fs.writeFile(path.join(output,'launch-settings.png'),(await window.webContents.capturePage()).toPNG());await window.webContents.executeJavaScript("document.querySelector('.launch-settings').scrollIntoView({block:'start'})");window.webContents.invalidate();await new Promise(r=>setTimeout(r,600));await fs.writeFile(path.join(output,'launch-settings-controls.png'),(await window.webContents.capturePage()).toPNG());observations.push({section:'profile-launch-settings',...launchSettings,savedThroughIPC:true,selectedTabRetained:true});
  const report={result:'PASS',scope:'Real Electron renderer with local fixture metadata. Screenshot and DOM layout checks only; user Minecraft, live game behavior and final service parity are not tested.',observations};
  await fs.writeFile(path.join(output,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({result:'PASS',pages:observations.length,output}));
}
