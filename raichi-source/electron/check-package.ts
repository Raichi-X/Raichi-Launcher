import type {BrowserWindow} from 'electron';
import {promises as fs} from 'node:fs';
import path from 'node:path';
import type {GameSession} from '../src/shared/contracts';
import {checkPackagedImports} from './check-packaged-import';

/** Exercises this application's packaged UI only, in the controlled check workspace. */
export async function checkPackage(window:BrowserWindow,directory:string,version:string,showSession:(session?:GameSession)=>void){
  const evaluate=(source:string)=>window.webContents.executeJavaScript(source);
  const frame=()=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
  async function waitFor(source:string,label:string,timeout=15000):Promise<any>{
    const deadline=Date.now()+timeout;let result:any;
    while(Date.now()<deadline){result=await evaluate(source);if(result?.ready)return result;await new Promise(resolve=>setTimeout(resolve,100));}
    throw new Error(label+': '+JSON.stringify(result));
  }
  async function capture(name:string){if(!name.endsWith('-mid.png'))await new Promise(resolve=>setTimeout(resolve,450));await frame();await fs.writeFile(path.join(directory,name),(await window.webContents.capturePage()).toPNG());}
  async function clickEdition(edition:'Java'|'Bedrock',sample=false){
    return evaluate(`(async()=>{
      const button=[...document.querySelectorAll('.edition-switch button')].find(button=>button.textContent?.trim()===${JSON.stringify(edition)});
      if(!button)throw new Error('Edition button is missing');
      button.click();
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const accent=document.querySelector('.edition-accent'),track=accent?.firstElementChild;
      if(!${sample}||matchMedia('(prefers-reduced-motion: reduce)').matches)return {accent:!!accent};
      const animation=track?.getAnimations()[0];
      if(!animation)throw new Error('Edition accent animation is missing');
      animation.pause();await animation.ready;
      const position=time=>{animation.currentTime=time;return track.getBoundingClientRect().left;};
      const travel=position(350)-position(150);
      animation.currentTime=260;
      const style=getComputedStyle(track);
      return {accent:true,target:accent.dataset.editionTarget,animation:style.animationName,duration:style.animationDuration,direction:style.animationDirection,height:accent.getBoundingClientRect().height,opacity:Number(style.opacity),travel,pointerEvents:getComputedStyle(accent).pointerEvents};
    })()`);
  }
  async function finishEdition(){
    await evaluate("document.querySelector('.edition-accent span')?.getAnimations().forEach(animation=>animation.play())");
    await waitFor("({ready:!document.querySelector('.edition-accent')})",'Edition accent did not finish',4000);
  }
  console.log('PACKAGED_CHECK: renderer loaded');
  await waitFor("({ready:Boolean(document.querySelector('h1')&&window.raichi)})",'Packaged renderer did not initialize');
  const guide=await waitFor("({ready:!!document.querySelector('dialog[open] .launcher-guide'),steps:document.querySelector('.launcher-guide progress')?.max})",'The first-launch guide did not open');
  if(guide.steps!==7)throw Error('The first-launch guide is missing steps.');
  await capture('launcher-guide.png');
  const guideAction=(label:string)=>evaluate(`[...document.querySelectorAll('.launcher-guide-actions button')].find(button=>button.textContent.trim()===${JSON.stringify(label)}).click()`);
  const guideStep=(step:number)=>waitFor(`({ready:document.querySelector('.launcher-guide progress')?.value===${step}})`,'The walkthrough did not show step '+step);
  await guideAction('Next'); await guideStep(2);
  await guideAction('Back'); await guideStep(1);
  for(let step=2;step<=guide.steps;step++){await guideAction('Next');await guideStep(step);}
  await guideAction('Finish');
  await waitFor("(async()=>({ready:!document.querySelector('.launcher-guide')&&(await window.raichi.request('workspace:get',undefined)).value?.preferences.welcomeTutorial==='complete'}))()",'Finishing the walkthrough did not persist');
  const readyAfterReload=new Promise<void>(resolve=>window.webContents.once('did-finish-load',()=>resolve()));
  window.webContents.reload();
  await readyAfterReload;
  await waitFor("({ready:!!document.querySelector('.raichi-java-home')&&!document.querySelector('.launcher-guide')&&!document.querySelector('[aria-label=\"Launcher guide\"]')})",'The walkthrough reappeared after a fresh renderer load');
  const observations=await evaluate(`(async()=>{
    await Promise.race([document.fonts.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Packaged fonts timed out')),10000))]);
    const heading=document.querySelector('h1');if(!heading||typeof window.raichi?.onLaunchChanged!=='function')throw new Error('Preload did not initialize');
    const workspaceReply=await window.raichi.request('workspace:get'),sessionsReply=await window.raichi.request('launch:list');
    if(!workspaceReply.ok||!sessionsReply.ok)throw new Error('Packaged IPC failed');
    const workspace=workspaceReply.value,style=getComputedStyle(heading);
    const bundledHeadingFont=[...document.fonts].some(face=>face.family.replace(/["']/g,'')==='DM Sans'&&face.status==='loaded');
    return {headingVisible:heading.getBoundingClientRect().height>0,font:style.fontFamily,weight:style.fontWeight,bundledHeadingFont,workspaceConnected:Boolean(workspace?.runtime),launchConnected:Array.isArray(sessionsReply.value),rendererVersion:workspace.runtime?.version,documentUrl:location.href,originalMotion:{animations:workspace.preferences.animations,reducedMotion:workspace.preferences.reducedMotion}};
  })()`);
  if(!observations.headingVisible||!observations.font.includes('DM Sans')||!observations.bundledHeadingFont||!observations.workspaceConnected||!observations.launchConnected||observations.rendererVersion!==version||observations.documentUrl!=='raichi://app/')throw new Error('Packaged startup failed: '+JSON.stringify(observations));
  const skinNetwork=await evaluate("(async()=>{const reply=await window.raichi.request('setup:get');if(!reply.ok)throw Error(reply.error.message);return {origin:reply.value.skinNetworkOrigin,bundled:!reply.value.skinNetworkEditable};})()");
  if(skinNetwork.origin&&!skinNetwork.bundled)throw Error('The Java skin network address did not load from the package.');
  const brand=await evaluate("(()=>{const brand=document.querySelector('.brand');return {label:brand?.getAttribute('aria-label'),text:brand?.textContent?.trim(),hasWordmark:!!brand?.querySelector('strong,.preview-pill'),width:brand?.getBoundingClientRect().width}})()");
  if(brand.label!=='Raichi'||brand.text!=='R'||brand.hasWordmark||brand.width>60)throw new Error('Logo-only launcher brand failed: '+JSON.stringify(brand));
  const layoutFixture=await evaluate(`(async()=>{
    const rows=[];for(const name of ['Survival','Building','Adventure','Creative']){
      const reply=await window.raichi.request('profiles:create',{name,version:'1.21.11',loader:'fabric',shared:true,playerName:'RaichiReview'});
      if(!reply.ok)throw new Error(reply.error.message);rows.push(reply.value);
    }
    const listed=await window.raichi.request('servers:list',{profileId:rows[0].id});if(!listed.ok)throw new Error(listed.error.message);
    const saved=await window.raichi.request('servers:change',{profileId:rows[0].id,revision:listed.value.revision,action:'add',name:'Raichi SMP',address:'127.0.0.1:25565'});
    if(!saved.ok)throw new Error(saved.error.message);return {profiles:rows.map(row=>row.id),serverAddress:'127.0.0.1:25565'};
  })()`);
  await waitFor("({ready:document.querySelectorAll('.home-recent-grid .profile-card').length===4})",'Recent profile fixtures did not render');
  const recentLayout=await evaluate(`(()=>{
    const rows=[...document.querySelectorAll('.home-recent-grid .profile-card')].map(element=>{const b=element.getBoundingClientRect();return {x:b.x,y:b.y,width:b.width,height:b.height,right:b.right}});
    const grid=document.querySelector('.home-recent-grid'),b=grid.getBoundingClientRect();return {rows,width:b.width,right:b.right,overflow:grid.scrollWidth>grid.clientWidth+1};
  })()`);
  if(recentLayout.rows.length!==4||recentLayout.overflow||recentLayout.rows.some((row:any)=>Math.abs(row.y-recentLayout.rows[0].y)>1||row.right>recentLayout.right+1||row.width>recentLayout.width*.27||row.height>280))throw new Error('Recent profiles are not four compact cards: '+JSON.stringify(recentLayout));
  const homeControls=await evaluate(`(()=>{
    const bounds=(element)=>{const box=element.getBoundingClientRect();return {left:box.left,right:box.right,top:box.top,bottom:box.bottom,width:box.width};};
    const hero=document.querySelector('.raichi-java-home'),controls=hero.querySelector('.home-setup-controls');
    const profile=controls.querySelector('select[aria-label="Home profile"]'),style=controls.querySelector('button[aria-label="Playstyle"]');
    const play=hero.querySelector('.home-play-actions .launch-action-row button.primary');
    const character=hero.querySelector('[data-home-companion-anchor]');
    const library=document.querySelector('.home-play-library'),extras=document.querySelector('.home-launch-extras');
    return {hero:bounds(hero),profile:bounds(profile),playstyle:bounds(style),play:bounds(play),character:bounds(character),library:bounds(library),extras:bounds(extras)};
  })()`);
  if(homeControls.playstyle.width<95||homeControls.playstyle.right>=homeControls.character.left||homeControls.play.top<homeControls.playstyle.bottom||homeControls.library.top<homeControls.hero.bottom||homeControls.extras.top<homeControls.library.bottom)throw Error('The Home profile, Playstyle, player or recent cards overlap: '+JSON.stringify(homeControls));
  const clickHome=async(selector:string,label?:string,scope='document')=>{
    await waitFor("({ready:!document.querySelector('dialog[data-dismissing]')})",'Previous dialog did not close');
    return evaluate(`(()=>{
    const root=${scope};
    const target=[...root.querySelectorAll(${JSON.stringify(selector)})].find(element=>${label===undefined?'true':`element.textContent.trim()===${JSON.stringify(label)}`});
    if(!target||target.disabled)throw Error('Home control unavailable: '+${JSON.stringify(label??selector)});
    target.scrollIntoView({block:'nearest'});
    const b=target.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
    if(!target.contains(hit))throw Error('Home control is covered: '+${JSON.stringify(label??selector)}+' '+hit?.className);
    target.focus();target.click();
  })()`);
  };
  const profilePicker="select[aria-label='Home profile']";
  async function pointerTarget(selector:string){
    const bounds=await evaluate(`(()=>{
      const control=document.querySelector(${JSON.stringify(selector)});
      control.scrollIntoView({block:'nearest'});
      const rect=control.getBoundingClientRect();
      return {x:Math.round(rect.x+rect.width/2),y:Math.round(rect.y+rect.height/2)};
    })()`);
    window.webContents.sendInputEvent({type:'mouseMove',...bounds});
    window.webContents.sendInputEvent({type:'mouseDown',button:'left',clickCount:1,...bounds});
    return ()=>window.webContents.sendInputEvent({type:'mouseUp',button:'left',clickCount:1,...bounds});
  }
  async function checkPointerPicker(selector:string,screenshot:string){
    const visual=`(()=>{
      const select=document.querySelector(${JSON.stringify(selector)});
      const shell=getComputedStyle(select.parentElement),style=getComputedStyle(select),picker=getComputedStyle(select,'::picker(select)');
      const appearance={background:shell.backgroundColor,border:shell.borderColor,shadow:shell.boxShadow,button:style.backgroundColor};
      return {ready:select.matches(':open'),appearance,selectStyle:style.appearance,pickerStyle:picker.appearance,
        outline:shell.outlineStyle,checkmark:getComputedStyle(select.selectedOptions[0],'::checkmark').color};
    })()`;
    const rest=await evaluate(visual);
    (await pointerTarget(selector))();
    const opened=await waitFor(visual,'The picker did not open on pointer input: '+selector);
    if(opened.selectStyle!=='base-select'||opened.pickerStyle!=='base-select'||opened.outline!=='none'||!opened.checkmark||
      JSON.stringify(rest.appearance)!==JSON.stringify(opened.appearance)){
      throw Error('A pointer click highlighted the picker body: '+JSON.stringify({selector,rest,opened}));
    }
    await capture(screenshot);
    window.webContents.sendInputEvent({type:'keyDown',keyCode:'Escape'});
    window.webContents.sendInputEvent({type:'keyUp',keyCode:'Escape'});
    await waitFor(`({ready:!document.querySelector(${JSON.stringify(selector)}).matches(':open')})`,'Escape did not dismiss the picker');
    return {nativePicker:opened.selectStyle,neutralSurface:true,checkmark:opened.checkmark};
  }
  const switcher=await checkPointerPicker(profilePicker,'home-profile-picker.png');

  const playButton='.home-play-actions .launch-action-row button.primary';
  const releasePlay=await pointerTarget(playButton);
  const reduced=await evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches||document.querySelector('.app-shell').classList.contains('reduce-motion')");
  const press=await waitFor(`(()=>{const s=getComputedStyle(document.querySelector(${JSON.stringify(playButton)}));return {ready:document.querySelector(${JSON.stringify(playButton)}).matches(':active'),scale:s.scale,depth:s.translate};})()`,'Play did not receive a real pointer press');
  const scaleReport=await waitFor(`(()=>{
    const scale=Number(getComputedStyle(document.querySelector(${JSON.stringify(playButton)})).scale);
    return {ready:${reduced}||Math.abs(scale-0.98)<0.002,scale};
  })()`,'Play did not show press feedback',2500);
  const settledScale=scaleReport.scale;
  releasePlay();
  const playModal='dialog[aria-label="Play Minecraft"]';
  await waitFor(`({ready:document.querySelector(${JSON.stringify(playModal)})?.open})`,'Play dialog did not open');
  const dismiss=await evaluate(`(async()=>{
    const modal=document.querySelector(${JSON.stringify(playModal)});
    await Promise.allSettled(modal.getAnimations().map(animation=>animation.finished));
    const entry=getComputedStyle(modal).transitionDuration;
    modal.querySelector('footer button').click();
    const exit=modal.getAnimations().some(animation=>animation instanceof CSSTransition&&animation.transitionProperty==='opacity');
    return {entry,exit,retainedForTransition:modal.open&&modal.hasAttribute('data-dismissing')};
  })()`);
  if(!reduced&&(!dismiss.exit||!dismiss.retainedForTransition))throw Error('Play dialog did not animate its exit: '+JSON.stringify(dismiss));
  await waitFor(`({ready:!document.querySelector(${JSON.stringify(playModal)})})`,'Play dialog stayed open');
  const interactions={switcher,press,settledScale,dismiss,reduced};
  showSession({id:'home-running-fixture',profileId:layoutFixture.profiles[0],profileName:'Survival',playerName:'RaichiReview',state:'running',stage:'Minecraft is ready',completed:0,total:0,downloadedBytes:0,started:new Date().toISOString(),updated:new Date().toISOString(),pid:4242,client:false,log:''});
  await waitFor("({ready:[...document.querySelectorAll('.home-play-actions button')].some(button=>button.textContent==='Play another profile')})",'The active Home launch controls did not render');
  await clickHome('.home-play-actions button','Play another profile');
  await waitFor("({ready:!!document.querySelector('dialog[open][aria-label=\"Play another profile\"] input')})",'Play another profile did not open');
  await clickHome('dialog[open] footer button','Cancel');
  await clickHome('.home-play-actions button','Stop game');
  await waitFor("({ready:!!document.querySelector('dialog[open][aria-label=\"Force stop Minecraft?\"]')})",'Stop confirmation did not open');
  await clickHome('dialog[open] footer button','Keep playing');
  await clickHome('.home-play-actions button','Session details');
  await waitFor("({ready:!!document.querySelector('.home-play-actions .launch-feedback')&&[...document.querySelectorAll('.home-play-actions button')].some(button=>button.textContent==='Game Projector')})",'Session details did not reveal controls');
  await clickHome('.home-play-actions button','Session details');
  const openMenu=()=>clickHome('.raichi-java-home .playstyle-options > button');
  await openMenu();await clickHome('.raichi-java-home .playstyle-options-panel button','Create setup');
  await waitFor("({ready:!!document.querySelector('dialog[open][aria-label=\"Create Playstyle setup\"]')})",'Create setup menu button did not open');
  await clickHome('dialog[open] footer button','Cancel');
  await openMenu();await clickHome('.raichi-java-home .playstyle-options-panel button','Manage setups');
  await waitFor("({ready:!!document.querySelector('dialog[open][aria-label=\"Manage Playstyles\"]')})",'Manage setups menu button did not open');
  await clickHome('dialog[open] footer button','Done');
  await openMenu();await clickHome('.raichi-java-home .playstyle-options-panel button','Duplicate setup');
  await waitFor("({ready:!!document.querySelector('dialog[open][aria-label=\"Duplicate setup\"]')})",'Duplicate setup menu button did not open');
  await clickHome('dialog[open] footer button','Cancel');
  const homeRunning=await evaluate(`(()=>{
    const hero=document.querySelector('.raichi-java-home'),right=hero.querySelector('[data-home-companion-anchor]').getBoundingClientRect().left;
    const actions=[...hero.querySelectorAll('.home-play-actions button')].map(button=>({label:button.textContent.trim(),right:button.getBoundingClientRect().right}));
    return {actions,right,covered:actions.some(button=>button.right>=right),compact:!hero.querySelector('.launch-feedback')};
  })()`);
  if(homeRunning.covered||!homeRunning.compact)throw Error('Running game actions spill into the player preview: '+JSON.stringify(homeRunning));
  await capture('home-running-game.png');
  showSession();
  await waitFor("({ready:[...document.querySelectorAll('.home-play-actions button')].some(button=>button.textContent==='Play')})",'Home did not return to Play after the game closed');
  await new Promise(resolve=>setTimeout(resolve,1400));
  await waitFor("({ready:!!document.querySelector('.home-hero-player .mode-home canvas')&&!document.querySelector('.home-hero-player .player-loading')})",'The Home avatar did not load');
  await evaluate("window.__homeAvatar=document.querySelector('.home-hero-player canvas');window.__homeViewport=document.querySelector('.raichi-java-home').closest('.viewport');window.__homeViewport.scrollTo({top:0,behavior:'instant'});");
  const dragFrame=await evaluate(`(()=>{
    const c=window.__homeAvatar,b=c.getBoundingClientRect(),x=Math.round(b.x+b.width/2),y=Math.round(b.y+b.height/2);
    const hit=document.elementFromPoint(x,y);
    return {x,y,hit:hit===c,obstruction:hit?.className,before:c.toDataURL()};
  })()`);
  if(!dragFrame.hit)throw Error('The Home avatar is covered by '+dragFrame.obstruction);
  window.webContents.sendInputEvent({type:'mouseDown',x:dragFrame.x,y:dragFrame.y,button:'left',clickCount:1});
  window.webContents.sendInputEvent({type:'mouseMove',x:dragFrame.x+65,y:dragFrame.y+6,button:'left'});
  window.webContents.sendInputEvent({type:'mouseUp',x:dragFrame.x+65,y:dragFrame.y+6,button:'left',clickCount:1});
  await frame();
  const dragged=await evaluate('window.__homeAvatar.toDataURL()')!==dragFrame.before;
  if(!dragged)throw Error('Dragging the Home avatar did not rotate its rendered scene.');
  await evaluate("const viewport=window.__homeViewport;const spacer=document.createElement('div');spacer.style.height='600px';spacer.dataset.avatarScrollFixture='';viewport.querySelector('.page').append(spacer);viewport.scrollTo({top:viewport.scrollHeight,behavior:'instant'});");await frame();
  const clipped=await evaluate(`(()=>{
    const c=window.__homeAvatar,b=c.getBoundingClientRect(),viewport=window.__homeViewport.getBoundingClientRect();
    const top=document.elementFromPoint(Math.round(b.x+b.width/2),Math.round(viewport.top-5));
    return {valid:c.isConnected&&b.top<viewport.top&&top!==c&&c.closest('.raichi-java-home')!==null,avatarTop:b.top,viewportTop:viewport.top,scrollTop:window.__homeViewport.scrollTop,hit:top?.className};
  })()`);
  if(!clipped.valid)throw Error('The Home avatar is outside its scrollable viewport: '+JSON.stringify(clipped));
  await evaluate("document.querySelector('[data-avatar-scroll-fixture]').remove();window.__homeViewport.scrollTo({top:0,behavior:'instant'});");await frame();
  const avatarKept=await evaluate("window.__homeAvatar===document.querySelector('.home-hero-player canvas')");
  if(!avatarKept)throw Error('Scrolling remounted the Home avatar.');
  const homePlayer=await evaluate(`(()=>{
    const stage=document.querySelector('.home-hero-player .player-stage'),canvas=stage?.querySelector('canvas'),box=canvas?.getBoundingClientRect(),style=canvas?getComputedStyle(canvas):null;
    return {libraryLoaded:Boolean(window.skinview3d),stage:stage?{width:Math.round(stage.getBoundingClientRect().width),height:Math.round(stage.getBoundingClientRect().height)}:null,canvas:canvas?{width:canvas.width,height:canvas.height,cssWidth:Math.round(box.width),cssHeight:Math.round(box.height),display:style.display,opacity:style.opacity}:null,loading:stage?.querySelector('.player-loading')?.textContent?.trim()||null,image:canvas?.toDataURL('image/png')||null};
  })()`);
  if(homePlayer.image){await fs.writeFile(path.join(directory,'home-player-canvas.png'),Buffer.from(String(homePlayer.image).split(',')[1],'base64'));delete homePlayer.image;}
  await capture('home-page.png');await evaluate("location.hash='skins'");
  const skinPage=await waitFor("({ready:document.querySelector('h1')?.textContent==='Skin Studio'&&!!document.querySelector('.skin-preview-world')&&!!document.querySelector('.skin-library'),preview:!!document.querySelector('.skin-preview-world'),library:!!document.querySelector('.skin-library')})",'Packaged Skin Studio failed');
  await waitFor("({ready:document.querySelectorAll('.skin-library .skin-grid>.skin-card').length===8})",'The eight local skin fixtures did not render');
  const skinLibraryFixture=await evaluate(`(async()=>{
    const reply=await window.raichi.request('skins:list');if(!reply.ok)throw new Error(reply.error.message);
    const rows=reply.value;return {items:rows.length,names:rows.map(row=>row.name),models:[...new Set(rows.map(row=>row.model))].sort(),classic:rows.filter(row=>row.model==='classic').length,slim:rows.filter(row=>row.model==='slim').length};
  })()`);
  if(skinLibraryFixture.items!==8||new Set(skinLibraryFixture.names).size!==8||skinLibraryFixture.classic!==4||skinLibraryFixture.slim!==4)throw new Error('Packaged skin fixtures are incomplete: '+JSON.stringify(skinLibraryFixture));
  await new Promise(resolve=>setTimeout(resolve,900));
  const measureSkinLayout=()=>evaluate(`(()=>{
    const stage=document.querySelector('.skin-preview-world'),character=document.querySelector('.skin-character'),apply=document.querySelector('.skin-bottom-apply'),footer=document.querySelector('.skin-apply-footer'),header=document.querySelector('.skin-character-header');
    const box=element=>{if(!element)return null;const b=element.getBoundingClientRect();return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height}};
    const body=document.querySelector('.skin-apply-body'),library=document.querySelector('.skin-library'),grid=library.querySelector('.skin-grid'),cards=[...library.querySelectorAll('.skin-grid>.skin-card')],template=grid?getComputedStyle(grid).gridTemplateColumns:'';
    const libraryGrid={columnTemplate:template,columns:template.trim().split(' ').filter(Boolean).length,items:cards.length,bounds:box(grid),overflow:!!grid&&grid.scrollWidth>grid.clientWidth+1,rows:cards.map(card=>{
      const b=card.getBoundingClientRect(),head=card.querySelector('.skin-head'),h=head?.getBoundingClientRect(),name=card.querySelector('strong');
      return {x:b.x,y:b.y,right:b.right,bottom:b.bottom,width:b.width,height:b.height,name:name?.textContent?.trim(),nameSize:name?parseFloat(getComputedStyle(name).fontSize):0,nameOverflow:!name||name.scrollWidth>name.clientWidth+1||name.scrollHeight>name.clientHeight+1,headWidth:h?.width??0,headHeight:h?.height??0,headClipped:!h||h.left<b.left||h.right>b.right||h.top<b.top||h.bottom>b.bottom,cardOverflow:card.scrollWidth>card.clientWidth+1,model:card.querySelector('small')?.textContent?.trim()};
    })};
    return {viewport:innerWidth,viewportHeight:innerHeight,stage:box(stage),character:box(character),apply:box(apply),footer:box(footer),body:box(body),bodyScrollable:body?body.scrollHeight>body.clientHeight:false,headerApply:!!header?.querySelector('.primary'),libraryClipped:document.querySelector('.skin-workspace').scrollWidth>document.querySelector('.skin-workspace').clientWidth+1||library.scrollWidth>library.clientWidth+1,libraryGrid};
  })()`);
  function assertSkinLayout(layout:any){
    if(!layout.stage||layout.stage.height<220||layout.stage.height>365||layout.stage.width<225||layout.stage.bottom>layout.viewportHeight-12||layout.libraryClipped)throw new Error('Skin Studio preview is not manageable and visible on opening: '+JSON.stringify(layout));
    if(!layout.apply||!layout.footer||layout.headerApply||layout.apply.bottom>layout.viewportHeight-8||layout.apply.right>layout.character.right+1||layout.character.bottom>layout.viewportHeight-8)throw new Error('Skin Apply is not immediately visible: '+JSON.stringify(layout));
    const grid=layout.libraryGrid,rows=grid?.rows??[];
    if(grid?.columns!==2||grid.items!==8||rows.length!==8||grid.overflow||!grid.bounds||Math.abs(rows[0].y-rows[1].y)>1||Math.abs(rows[0].x-rows[1].x)<1||rows.some((row:any)=>row.headWidth<67.5||row.headHeight<67.5||row.headClipped||row.nameSize<12||row.nameOverflow||row.cardOverflow||row.x<grid.bounds.x-1||row.right>grid.bounds.right+1))throw new Error('Skin library must show two readable 68px-head cards per row without overflow: '+JSON.stringify(grid));
  }
  const skinLayout=await measureSkinLayout();
  await capture('skin-studio-page.png');
  assertSkinLayout(skinLayout);
  const originalContentSize=window.getContentSize();window.setContentSize(1024,721);
  await new Promise(resolve=>setTimeout(resolve,500));await frame();
  const skinNarrowLayout=await measureSkinLayout();
  await capture('skin-studio-1024-page.png');assertSkinLayout(skinNarrowLayout);
  window.setContentSize(originalContentSize[0],originalContentSize[1]);await new Promise(resolve=>setTimeout(resolve,500));await frame();
  const skinRestoredLayout=await measureSkinLayout();
  await capture('skin-studio-restored-page.png');assertSkinLayout(skinRestoredLayout);
  await evaluate("[...document.querySelectorAll('[aria-label=\"Skin actions\"] button')].find(button=>button.textContent==='Player sync').click()");
  await waitFor("({ready:!!document.querySelector('[role=tabpanel][aria-label=\"Player sync\"]')&&!document.querySelector('.skin-bottom-apply')})",'Skin sync does not have its own focused panel');
  await capture('skin-player-sync-page.png');
  await evaluate("[...document.querySelectorAll('[aria-label=\"Skin actions\"] button')].find(button=>button.textContent==='Apply').click()");
  await waitFor("({ready:!!document.querySelector('.skin-bottom-apply')&&!document.querySelector('.skin-sync-card')})",'Skin Apply did not return');
  await evaluate("location.hash='servers'");
  await waitFor("({ready:!!document.querySelector('.server-card')})",'Centered server fixture did not render');
  const serverLayout=await evaluate(`(()=>{
    const card=document.querySelector('.server-card'),copy=card.querySelector('.server-description'),actions=card.querySelector('.server-actions');
    const a=card.getBoundingClientRect(),b=copy.getBoundingClientRect(),c=actions.getBoundingClientRect();
    return {centerError:Math.abs((a.left+a.right-b.left-b.right)/2),actionsWidth:c.width,cardWidth:a.width,textAlign:getComputedStyle(copy).textAlign,buttons:actions.children.length};
  })()`);
  if(serverLayout.centerError>2||serverLayout.textAlign!=='center'||serverLayout.actionsWidth<serverLayout.cardWidth*.85||serverLayout.buttons!==6)throw new Error('Server layout is not centered and full width: '+JSON.stringify(serverLayout));
  await capture('servers-page.png');
  await evaluate(`location.hash='profiles/'+${JSON.stringify(layoutFixture.profiles[0])}`);
  await waitFor("({ready:!!document.querySelector('.profile-detail-hero')})",'Profile details did not render');
  await capture('profile-detail-page.png');
  await evaluate("document.querySelector('.profile-detail-hero .launch-control button').click()");
  const playDialog=await waitFor("({ready:!!document.querySelector('.launch-summary'),hasName:!!document.querySelector('.dialog input[maxlength=\"16\"]'),restoredAppearance:!!document.querySelector('.launch-summary .profile-emblem')})",'Restored Play dialog failed');
  if(!playDialog.hasName)throw new Error('Play dialog player identity control is missing');
  await capture('play-dialog-page.png');
  await evaluate("[...document.querySelectorAll('.dialog footer button')].find(button=>button.textContent==='Cancel').click()");
  await evaluate("[...document.querySelectorAll('[aria-label=\"Profile sections\"] button')].find(button=>button.textContent==='Worlds').click()");
  const worldsPage=await waitFor("({ready:[...document.querySelectorAll('button')].some(button=>button.textContent==='Import world files'),folderAction:[...document.querySelectorAll('button')].some(button=>button.textContent==='Import folders')})",'World import controls failed');
  if(!worldsPage.folderAction)throw new Error('World folder import action is missing');
  await capture('worlds-page.png');
  await evaluate("location.hash='home'");
  await waitFor("({ready:!document.querySelector('.edition-bedrock')&&!!document.querySelector('.edition-switch button')})",'Java Home edition controls failed');
  await evaluate(`(async()=>{
    const reply=await window.raichi.request('preferences:set',{animations:true,reducedMotion:false});if(!reply.ok)throw new Error(reply.error.message);
    window.__raichiEditionAudit={osReducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,snapshotCalls:0};
    window.__raichiOriginalViewTransition=document.startViewTransition;
    if(document.startViewTransition)document.startViewTransition=function(update){window.__raichiEditionAudit.snapshotCalls++;return window.__raichiOriginalViewTransition.call(document,update);};
  })()`);
  await waitFor("({ready:!document.querySelector('.app-shell.reduce-motion')})",'Motion-enabled check preference did not apply');
  const bedrockExpression="({ready:document.querySelector('.edition-bedrock h1')?.textContent==='Bedrock Home'&&!!document.querySelector('[aria-label=\"Bedrock navigation\"]'),heading:document.querySelector('h1')?.textContent,tabs:[...document.querySelectorAll('[aria-label=\"Bedrock navigation\"] button')].map(button=>button.getAttribute('aria-label')),duplicateTabBars:document.querySelectorAll('.bedrock-tabs').length,legacyRuntime:/Pocket Edition|Android|emulator/i.test(document.querySelector('.edition-bedrock')?.innerText??''),launchActions:[...document.querySelectorAll('.bedrock-home-hero .hero-actions button')].map(button=>button.textContent?.trim()),launchAction:[...document.querySelectorAll('button')].some(button=>['Play Bedrock','Get Minecraft for Windows','Check installation'].includes(button.textContent?.trim()))})";
  async function homeSize(edition:'java'|'bedrock',compact=false){
    return waitFor(`(()=>{
      const hero=document.querySelector(${JSON.stringify(edition==='java'?'.raichi-java-home':'.bedrock-home-hero')});
      const title=hero?.querySelector('.home-hero-copy h2'),button=hero?.querySelector('.hero-actions .button.primary'),player=hero?.querySelector('.home-hero-player');
      if(!hero||!title||!button||!player||${compact}&&!matchMedia('(max-width: 900px)').matches)return {ready:false,viewport:innerWidth};
      if(${compact}&&getComputedStyle(hero).minBlockSize!=='410px')return {ready:false,viewport:innerWidth};
      const bounds=node=>{const {x,y,width,height}=node.getBoundingClientRect();return {x,y,width,height};};
      const header=document.querySelector('.edition-home-heading .page-heading');
      return {ready:true,viewport:innerWidth,hero:bounds(hero),header:bounds(header),player:bounds(player),font:getComputedStyle(title).fontSize,play:bounds(button),overflow:hero.scrollWidth>hero.clientWidth+2};
    })()`,edition+' Home did not render');
  }
  function checkHomeSizes(java:any,bedrock:any){
    const same=(a:number,b:number)=>Math.abs(a-b)<=1;
    if(java.viewport!==bedrock.viewport||!same(java.header.height,bedrock.header.height)||
       !same(java.hero.x,bedrock.hero.x)||!same(java.hero.width,bedrock.hero.width)||
       !same(java.hero.height,bedrock.hero.height)||!same(java.player.width,bedrock.player.width)||
       !same(java.player.height,bedrock.player.height)||!same(java.play.height,bedrock.play.height)||
       java.font!==bedrock.font||java.overflow||bedrock.overflow)throw Error('Edition Home layout changed size: '+JSON.stringify({java,bedrock}));
  }
  const javaHomeSize=await homeSize('java');
  const javaSceneStill=await evaluate("!!document.querySelector('.home-world-scene[role=img]')&&!document.querySelector('.home-world-scene canvas')");
  const forwardTransition=await clickEdition('Bedrock',true);
  let bedrockPage=await waitFor(bedrockExpression,'Bedrock navigation failed');
  if(bedrockPage.tabs.join(',')!=='Home,Worlds,Add-ons,Skins,Servers,Settings'||bedrockPage.duplicateTabBars!==0||!bedrockPage.launchAction||bedrockPage.legacyRuntime||bedrockPage.launchActions.length!==2)throw new Error('Bedrock navigation is incomplete or duplicated: '+JSON.stringify(bedrockPage));
  const bedrockHomeSize=await homeSize('bedrock');
  checkHomeSizes(javaHomeSize,bedrockHomeSize);
  const bedrockSceneStill=await evaluate("!!document.querySelector('.home-world-scene[role=img]')&&!document.querySelector('.home-world-scene canvas')");
  await capture('edition-java-to-bedrock-mid.png');
  await finishEdition();const reverseTransition=await clickEdition('Java',true);
  await waitFor("({ready:!document.querySelector('.edition-bedrock')&&document.querySelector('.edition-switch button[aria-pressed=\"true\"]')?.textContent?.trim()==='Java'})",'Bedrock-to-Java button failed');
  await capture('edition-bedrock-to-java-mid.png');await finishEdition();
  await evaluate("(async()=>{const reply=await window.raichi.request('preferences:set',{reducedMotion:true});if(!reply.ok)throw new Error(reply.error.message)})()");
  await waitFor("({ready:!!document.querySelector('.app-shell.reduce-motion')})",'Reduced-motion check preference did not apply');
  await clickHome('.topbar button[aria-label="Open accounts"]');
  const reducedDialog=await waitFor("(()=>{const dialog=document.querySelector('dialog[open][aria-label=Accounts]');return {ready:!!dialog,time:dialog&&getComputedStyle(dialog).transitionDuration};})()",'Reduced-motion dialog did not open');
  if(parseFloat(reducedDialog.time)>0.001)throw Error('Reduced motion left the dialog animation active.');
  await clickHome('dialog[open][aria-label=Accounts] header button');
  await waitFor("({ready:!document.querySelector('dialog[aria-label=Accounts]')})",'Reduced-motion dialog did not close');
  const reducedSwitch=await clickEdition('Bedrock');await waitFor(bedrockExpression,'Reduced-motion edition switch failed');
  const editionAudit=await evaluate(`(()=>{if(window.__raichiOriginalViewTransition)document.startViewTransition=window.__raichiOriginalViewTransition;return window.__raichiEditionAudit;})()`);
  const editionTransitions={...editionAudit,forwardTransition,reverseTransition,javaSceneStill,bedrockSceneStill,reducedMotionBypassed:!reducedSwitch.accent};
  if(editionTransitions.snapshotCalls!==0||!editionTransitions.reducedMotionBypassed||!javaSceneStill||!bedrockSceneStill)throw new Error('Edition switching rendered unnecessary effects: '+JSON.stringify(editionTransitions));
  if(!editionTransitions.osReducedMotion&&[forwardTransition,reverseTransition].some((transition,index)=>transition.animation!=='edition-wind-sweep'||transition.height<=3||transition.height>280||transition.opacity<=0||parseFloat(transition.duration)>.55||transition.pointerEvents!=='none'||transition.travel*(index?-1:1)<=0))throw new Error('Edition sweep did not progress in both directions: '+JSON.stringify(editionTransitions));
  await new Promise(resolve=>setTimeout(resolve,350));bedrockPage=await evaluate(bedrockExpression);await capture('bedrock-page.png');
  let compactHomeSizes;
  const debuggerSession=window.webContents.debugger;
  debuggerSession.attach('1.3');
  try{
    // Use Chromium's CSS viewport at both editions so zoom and the native
    // minimum window size do not apply at different times.
    await debuggerSession.sendCommand('Emulation.setDeviceMetricsOverride',{width:800,height:680,deviceScaleFactor:1,mobile:false});
    await clickEdition('Java');await frame();
    const java=await homeSize('java',true);
    await clickEdition('Bedrock');await frame();
    const bedrock=await homeSize('bedrock',true);
    checkHomeSizes(java,bedrock);
    compactHomeSizes={java,bedrock};
  }finally{
    await debuggerSession.sendCommand('Emulation.clearDeviceMetricsOverride');
    debuggerSession.detach();
  }
  const editionHomeSizes={desktop:{java:javaHomeSize,bedrock:bedrockHomeSize},compact:compactHomeSizes};
  await evaluate(`window.raichi.request('preferences:set',${JSON.stringify(observations.originalMotion)})`);
  await evaluate("location.hash='profiles'");
  const versionsPage=await waitFor("({ready:!!document.querySelector('.version-latest-entry.release')||document.querySelector('.empty h3')?.textContent==='Versions could not load',release:document.querySelector('.version-latest-entry.release strong')?.textContent,snapshot:document.querySelector('.version-latest-entry.snapshot strong')?.textContent,error:document.querySelector('.empty p')?.textContent,checkAction:[...document.querySelectorAll('.heading-actions button')].some(button=>button.textContent?.includes('Check for updates'))})",'Current version library failed',30000);
  if(!versionsPage.checkAction||!versionsPage.release)throw new Error('Latest official release controls unavailable: '+JSON.stringify(versionsPage));
  await capture('profiles-versions-page.png');
  let snapshotPage:any;
  if(versionsPage.snapshot){
    await evaluate("document.querySelector('.version-latest-entry.snapshot').click()");
    snapshotPage=await waitFor("({ready:!!document.querySelector('.version-preview-note'),heading:document.querySelector('h1')?.textContent,notice:document.querySelector('.version-preview-note')?.textContent,createAction:[...document.querySelectorAll('.heading-actions button')].some(button=>button.textContent?.includes('Create instance'))})",'Latest snapshot selection failed');
    if(!snapshotPage.heading?.includes(versionsPage.snapshot)||!snapshotPage.createAction||!snapshotPage.notice?.includes('verified version and loader'))throw new Error('Snapshot setup presentation failed: '+JSON.stringify(snapshotPage));
    const snapshotBanner=await evaluate(`(()=>{
      const banner=document.querySelector('.version-detail-banner'),copy=banner?.querySelector('.version-detail-copy');
      const box=element=>{const b=element.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,width:b.width,height:b.height}};
      if(!banner||!copy)return null;const bounds=box(banner),lines=[...copy.children].map(box);
      return {bounds,lines,overflow:banner.scrollWidth>banner.clientWidth+1};
    })()`);
    if(!snapshotBanner||snapshotBanner.overflow||snapshotBanner.lines.length!==3||snapshotBanner.lines.some((line:any,index:number)=>line.left<snapshotBanner.bounds.left||line.right>snapshotBanner.bounds.right||line.top<snapshotBanner.bounds.top||line.bottom>snapshotBanner.bounds.bottom||(index>0&&line.top<snapshotBanner.lines[index-1].bottom-1)))throw new Error('Snapshot banner text overlaps or overflows: '+JSON.stringify(snapshotBanner));
    snapshotPage.banner=snapshotBanner;
    await capture('snapshot-profiles-page.png');
  }
  const instances=await evaluate(`(async()=>{
    const request=async(channel,input)=>{const reply=await window.raichi.request(channel,input);if(!reply.ok)throw Error(reply.error.message);return reply.value;};
    const original=await request('profiles:create',{name:'Isolated instance check',version:'1.21.11',loader:'fabric',shared:false,playerName:'RaichiReview'});
    const review=await request('profileDuplication:review',{profileId:original.id,name:'Isolated copy check',groups:[]});
    const copy=await request('profileDuplication:apply',{ticket:review.ticket});
    if(original.id===copy.id||original.gameDirectory===copy.gameDirectory||original.version!==copy.version||original.loader!==copy.loader||!copy.privateContent)throw Error('The copy did not retain its version and loader in its own game folder.');
    return {original:original.id,originalFolder:original.gameDirectory,copy:copy.id,separate:true};
  })()`);
  await evaluate(`location.hash='profiles/${instances.original}'`);
  await waitFor("({ready:!!document.querySelector('.profile-detail-actions button[aria-label=Playstyle]')})",'Playstyle selector did not render');
  const basePath=await evaluate("document.querySelector('.profile-detail-hero p').textContent");
  await clickHome('.profile-detail-actions button[aria-label=Playstyle]');
  await clickHome('.playstyle-picker-panel button[data-setup="new:speedrun"]');
  await waitFor("({ready:!!document.querySelector('dialog[open][aria-label=\"Create Playstyle setup\"]')})",'Playstyle setup dialog did not open');
  await evaluate("[...document.querySelectorAll('dialog[open] footer button')].find(button=>button.textContent==='Create setup').click()");
  const variant=await waitFor(`(()=>{const selector=document.querySelector('.profile-detail-actions button[aria-label=Playstyle]');return {ready:Boolean(selector?.dataset.setup&&selector.dataset.setup!==${JSON.stringify(instances.original)}&&!document.querySelector('dialog[open]')),id:selector?.dataset.setup,label:selector?.querySelector('strong')?.textContent,folder:document.querySelector('.profile-detail-hero p')?.textContent,textWidth:selector?.querySelector('strong')?.getBoundingClientRect().width};})()`,'Playstyle did not activate');
  if(!variant.label.includes('Speedrun')||variant.folder===basePath||variant.textWidth<95)throw Error('The active Playstyle or its label did not display correctly: '+JSON.stringify(variant));
  await evaluate("[...document.querySelectorAll('.profile-detail-actions button')].find(button=>button.textContent==='Play').click()");
  const variantPlay=await waitFor("({ready:!!document.querySelector('dialog[open][aria-label=\"Play Minecraft\"]'),folder:document.querySelector('dialog[open] .path-label')?.textContent})",'Play did not open for the selected setup');
  if(!variantPlay.folder.includes(variant.folder))throw Error('Play opened with the wrong Minecraft folder.');
  await evaluate("document.querySelector('dialog[open] header button').click()");
  await capture('playstyles-active-setup.png');
  await clickHome('.profile-detail-actions button[aria-label=Playstyle]');
  await clickHome(`.playstyle-picker-panel button[data-setup="${instances.original}"]`);
  await waitFor(`({ready:document.querySelector('.profile-detail-hero p')?.textContent===${JSON.stringify(basePath)}})`,'Original profile folder was not restored');
  await clickHome('.profile-detail-actions .playstyle-options > button');
  await clickHome('.profile-detail-actions .playstyle-options-panel button','Manage setups');
  await clickHome('dialog[open] .playstyle-setups article button','Pin setup');
  await waitFor("({ready:[...document.querySelectorAll('dialog[open] .playstyle-setups article button')].some(button=>button.textContent==='Unpin setup')})",'Playstyle did not pin');
  await clickHome('dialog[open] footer button','Done');
  await clickHome('.profile-detail-actions button[aria-label=Playstyle]');
  const pinInSelector=await waitFor(`({ready:document.querySelector('.playstyle-picker-panel button[role=option]')?.dataset.setup===${JSON.stringify(variant.id)}&&document.querySelector('.playstyle-pinned')?.contains(document.querySelector('.playstyle-picker-panel button[role=option]'))})`,'Pinned setup was not first in the selector');
  await clickHome('.profile-detail-actions button[aria-label=Playstyle]');
  const playstyles={selector:true,isolatedSetup:variant.id,launchFolderMatches:true,returnedOriginal:true,pinInSelector:pinInSelector.ready};
  const droppedContent=await checkPackagedImports(window,directory,instances.originalFolder);
  await evaluate("location.hash='settings'");
  await waitFor("({ready:!!document.querySelector('.settings-nav')})",'Update settings route failed');
  await evaluate("[...document.querySelectorAll('.settings-nav button')].find(button=>button.textContent==='Updates').click()");
  const updateSettings=await waitFor("({ready:!!document.querySelector('.launcher-update-status'),launcher:document.querySelector('.launcher-update-status')?.textContent,minecraftToggle:!!document.querySelector('[role=switch][aria-label=\"Check for official Minecraft versions automatically\"]')})",'Update availability status failed');
  if(!updateSettings.minecraftToggle||!updateSettings.launcher?.includes('No release channel connected'))throw new Error('Launcher update availability is misleading: '+JSON.stringify(updateSettings));
  await capture('update-settings-page.png');
  await evaluate("location.hash='discover'");
  await waitFor("({ready:!!document.querySelector('.discover-sort select')})",'Discover sort was unavailable');
  const discoverSort=await checkPointerPicker('.discover-sort select','discover-sort-picker.png');
  const report={status:'PASS',version,...observations,brand,guide:{steps:guide.steps,firstLaunch:true,nextAndBack:true,finished:true,noReopen:true},layoutFixture,recentLayout,homeControls,interactions,homeRunning,serverLayout,homePlayer,skinPage,skinLibraryFixture,skinLayout,skinNarrowLayout,skinRestoredLayout,skinNetwork,instances,playstyles,droppedContent,playDialog,worldsPage,bedrockPage,editionTransitions,editionHomeSizes,versionsPage,snapshotPage,updateSettings,discoverSort,scope:'Actual packaged executable in isolated data with clickable Home controls and a simulated running session. Minecraft gameplay and public skin publishing are tested separately.'};
  await fs.writeFile(path.join(directory,'package-startup-check.json'),JSON.stringify(report,null,2)+'\n','utf8');
  console.log('PACKAGED_CHECK: integration, edition switching and current navigation passed');
}
