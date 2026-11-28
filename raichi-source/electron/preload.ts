import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { Bridge, Channel, RequestMap } from '../src/shared/contracts';
// A saved video can be relinked only through the native picker and an exact source hash.
// Media projects keep original files intact; video tools and files are chosen by native pickers.
  const allowed = new Set<Channel>(['cosmetics:loadout','cosmetics:equip','bedrock:status','bedrock:launch','bedrock:help','bedrock:store','bedrock:updates','bedrock:entries','bedrock:icons','bedrock:skins','bedrock:linkFolder','bedrock:openRoot','bedrock:open','bedrock:import','bedrock:servers','bedrock:serverChange','bedrock:serverOpen','launch:list','launch:start','launch:cancel','launch:settings','launch:client','launch:java','launch:chooseJava','launch:importClient','launch:log','workspace:get','profiles:create','catalog:versions','catalog:refresh','versions:checkSupport','setup:get','setup:clientId','setup:skinNetworkOrigin','setup:deploySkinNetwork','setup:skinNetworkProgress','setup:openHelp','profiles:favorite','profiles:rename','profiles:avatar','profiles:reorder','profiles:remove','profiles:inspectArchive','profiles:importArchive','profiles:exportArchive','content:list','content:launchCheck','content:icons','content:open','content:toggle','content:disableAllMods','content:enableAllMods','content:versionPlan','content:versionApply','content:updatePlan','content:updateApply','worldDataPacks:list','worldDataPacks:setEnabled','worldDataPacks:import','content:import','content:importDropped','preferences:set','preferences:chooseDirectory','discover:search','discover:project','discover:versions','discover:plan','downloads:list','downloads:install','downloads:cancel','downloads:retry','downloads:clear','logs:read','logs:export','worldBackups:list','worldBackups:create','worldBackups:restore','notes:list','notes:save','notes:delete','skins:list','skins:applied','skins:exportPng','skins:openOfficial','skins:import','skins:searchOnline','skins:browseOnline','skins:saveOnline','skins:update','skins:delete','skins:apply','skins:share','servers:list','servers:change','servers:favorite','servers:status','window:control']);
allowed.add('mediaProjects:relinkVideo');
allowed.add('skins:exportBedrock');
allowed.add('companion:awareness');
for(const channel of ['worldBackups:automation','worldBackups:configure','worldBackups:delete'] as const)allowed.add(channel);
for(const channel of ['profileGroups:list','profileGroups:create','profileGroups:rename','profileGroups:delete','profileGroups:moveProfiles','profileGroups:reorder','modpacks:inspect','modpacks:import','modpacks:status','modpacks:cancel','modpacks:export','resourcePacks:order','resourcePacks:saveOrder'] as const)allowed.add(channel);
for(const channel of ['looks:list','looks:save','looks:update','looks:delete','looks:history','looks:apply','looks:restore','looks:deleteHistory','media:open','media:preview','media:export','media:close','launch:chooseHook','launchPresets:list','launchPresets:save','launchPresets:rename','launchPresets:delete','launchPresets:setDefault'] as const)allowed.add(channel);
for(const channel of ['mediaProjects:list','mediaProjects:saveImage','mediaProjects:saveVideo','mediaProjects:open','mediaProjects:rename','mediaProjects:remove','video:tools','video:detectTools','video:chooseTools','video:pick','video:export','video:exportStatus','video:cancel','video:close'] as const)allowed.add(channel);
for(const channel of ['launch:gcSupport','launch:chooseWrapper'] as const)allowed.add(channel);
for(const channel of ['storage:scan','storage:cleanup','worlds:inspectExport','worlds:export','worlds:closeExport','launch:worldSupport','launch:createAlternate','launch:prepareExisting'] as const)allowed.add(channel);
for(const channel of ['worldCreation:support','worldCreation:start'] as const)allowed.add(channel);
for(const channel of ['worlds:reviewRemoval','worlds:remove','worlds:recovery','worlds:restoreRemoved','worlds:closeRemoval','worldDataPacks:reviewRemoval','worldDataPacks:remove','worldDataPacks:recovery','worldDataPacks:restoreRemoved','worldDataPacks:closeRemoval'] as const)allowed.add(channel);
for(const channel of ['music:list','music:import','music:addRadio','music:rename','music:remove','music:setQueue','music:settings'] as const)allowed.add(channel);
for(const channel of ['window:lifecycleStatus','window:setLoginStartup'] as const)allowed.add(channel);
for(const channel of ['artwork:list','artwork:image','artwork:import','artwork:update','artwork:assign','artwork:remove'] as const)allowed.add(channel);
for(const channel of ['notifications:list','notifications:test','character:greeting'] as const)allowed.add(channel);
for(const channel of ['companion:status','companion:install','companion:cancel','companion:chat','companion:greet','companion:settings','companion:clearMemory','companion:chooseStorage','companion:speak'] as const)allowed.add(channel);
for(const channel of ['modpacks:inspectRemote','modpacks:release','catalogDataPacks:plan','catalogDataPacks:install','catalogDataPacks:cancel'] as const)allowed.add(channel);
for(const channel of ['profileDirectory:review','profileDirectory:apply','profileDirectory:close','syncSets:list','syncSets:save','syncSets:remove','syncSets:review','syncSets:apply','syncSets:close','syncSets:openBackups','dataLocation:status','dataLocation:review','dataLocation:copy','dataLocation:activate','dataLocation:close'] as const)allowed.add(channel);
for(const channel of ['profileDuplication:review','profileDuplication:apply','profileDuplication:close','profiles:independentControls','profiles:shareSavedKeybinds','profiles:keybindBackups','profiles:restoreKeybinds'] as const)allowed.add(channel);
for(const channel of ['playstyles:create','playstyles:select','playstyles:reviewInstall','playstyles:install','playstyles:finish','playstyles:openFolder'] as const)allowed.add(channel);
for(const channel of ['externalTools:verifyToolscreen','externalTools:downloadToolscreen','externalTools:toolScreenRelease','externalTools:openProjector'] as const)allowed.add(channel);
for(const channel of ['legacyMigration:review','legacyMigration:apply','legacyMigration:close'] as const)allowed.add(channel);
for(const channel of ['externalImport:review','externalImport:apply','externalImport:close'] as const)allowed.add(channel);
for(const channel of ['contentTransfer:review','contentTransfer:apply','contentTransfer:close'] as const)allowed.add(channel);
for(const channel of ['performance:analyze','performance:applyRam','performance:undoRam','discover:openSource'] as const)allowed.add(channel);
for(const channel of ['curseforge:status','curseforge:setKey','curseforge:clearKey','curseforge:search','curseforge:project','curseforge:files','curseforge:plan','curseforge:install','curseforge:cancel','curseforge:job','curseforge:help'] as const)allowed.add(channel);
for(const channel of ['components:list','components:review','components:install','components:setEnabled','components:remove','components:close'] as const)allowed.add(channel);
const bridge: Bridge = {
  importDroppedFiles(profileId,kind,files){const paths=files.map(file=>{try{return webUtils.getPathForFile(file);}catch{return '';}});return ipcRenderer.invoke('raichi:request','content:importDropped',{profileId,kind,paths});},
  request: <K extends Channel>(channel: K, input: RequestMap[K]['input']) => {
    if (!allowed.has(channel)) return Promise.resolve({ ok: false as const, error: { code: 'UNKNOWN_ACTION', message: 'This action is unavailable.' } });
    return ipcRenderer.invoke('raichi:request', channel, input);
  },
  onNotificationsChanged(listener){const handler=()=>listener();ipcRenderer.on('raichi:notifications-changed',handler);return()=>ipcRenderer.removeListener('raichi:notifications-changed',handler);},
  onCompanionChanged(listener){const handler=()=>listener();ipcRenderer.on('raichi:companion-changed',handler);return()=>ipcRenderer.removeListener('raichi:companion-changed',handler);},
  onNotificationOpen(listener){const handler=(_event:unknown,profileId:unknown)=>{if(typeof profileId==='string'&&profileId.length<=100)listener(profileId);};ipcRenderer.on('raichi:notification-open',handler);return()=>ipcRenderer.removeListener('raichi:notification-open',handler);},
  onLaunchChanged(listener) {
    const handler = () => listener();
    ipcRenderer.on('raichi:launch-changed', handler);
    return () => ipcRenderer.removeListener('raichi:launch-changed', handler);
  },
  onWorkspaceChanged(listener) {
    const handler = () => listener();
    ipcRenderer.on('raichi:workspace-changed', handler);
    return () => ipcRenderer.removeListener('raichi:workspace-changed', handler);
  }
};
contextBridge.exposeInMainWorld('raichi', Object.freeze(bridge));

